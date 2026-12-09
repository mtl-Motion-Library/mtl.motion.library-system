import { isEasingName } from "./easing.js";
import { assertKeyframes, sampleTrack, type Keyframe } from "./keyframes.js";
import { frameCount, frameTime, type Timeline } from "./timeline.js";

/**
 * Host-independent description of a motion (motion/definition.json).
 * A layer shows one declared input between `start` and `end` seconds and
 * animates properties through keyframe tracks.
 *
 * - Version 1.0: only `scale`; exactly one layer is visible per frame (the first that covers it).
 * - Version 1.1: adds `position_x`, `position_y`, `rotation` and `opacity`; every layer that covers a
 *   frame is drawn, in array order (first = bottom), over a solid background.
 */
export interface MotionDefinition extends Timeline {
  definition_version: DefinitionVersion;
  /** 1.1 only. Background colour behind all layers as "#rrggbb". Default "#000000". */
  background?: string;
  layers: MotionLayer[];
}

export type DefinitionVersion = "1.0" | "1.1";

export const LAYER_PROPERTIES = ["scale", "position_x", "position_y", "rotation", "opacity"] as const;
export type LayerProperty = (typeof LAYER_PROPERTIES)[number];

/** Value of a property when its track is absent. */
export const LAYER_DEFAULTS: Readonly<Record<LayerProperty, number>> = {
  scale: 1,
  position_x: 0,
  position_y: 0,
  rotation: 0,
  opacity: 1,
};

const PROPERTIES_BY_VERSION: Record<DefinitionVersion, readonly LayerProperty[]> = {
  "1.0": ["scale"],
  "1.1": LAYER_PROPERTIES,
};

export interface MotionLayer {
  input: string;
  start: number;
  end: number;
  tracks: Partial<Record<LayerProperty, Keyframe[]>>;
}

/** Property values of one layer at one instant. */
export interface LayerSample extends Record<LayerProperty, number> {
  /** Index of the layer in `layers`. */
  layer: number;
  input: string;
}

export interface FrameSample {
  index: number;
  time: number;
  /** Bottom-most visible layer's input (1.0: the only visible layer). */
  input: string;
  /** Bottom-most visible layer's scale (1.0: the only visible layer). */
  scale: number;
  /** Every visible layer, bottom first. Always one entry for 1.0 definitions. */
  layers: LayerSample[];
}

const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

/** Parses and checks a motion definition. Throws with a readable message on bad input. */
export function parseMotionDefinition(raw: unknown): MotionDefinition {
  const fail = (msg: string): never => {
    throw new TypeError(`motion definition: ${msg}`);
  };
  if (typeof raw !== "object" || raw === null) fail("must be an object");
  const def = raw as Record<string, unknown>;
  if (def.definition_version !== "1.0" && def.definition_version !== "1.1") fail('definition_version must be "1.0" or "1.1"');
  const version = def.definition_version as DefinitionVersion;
  const allowed = PROPERTIES_BY_VERSION[version];
  if (typeof def.duration_seconds !== "number" || def.duration_seconds <= 0) fail("duration_seconds must be > 0");
  if (typeof def.fps !== "number" || def.fps <= 0) fail("fps must be > 0");
  if (def.background !== undefined) {
    if (version === "1.0") fail('background needs definition_version "1.1"');
    if (typeof def.background !== "string" || !HEX_COLOUR.test(def.background)) fail('background must be a "#rrggbb" colour');
  }
  if (!Array.isArray(def.layers) || def.layers.length === 0) fail("layers must be a non-empty array");
  const layers = def.layers as unknown[];
  layers.forEach((l, i) => {
    const layer = l as Record<string, unknown>;
    if (typeof layer.input !== "string" || layer.input === "") fail(`layers[${i}].input must be a string`);
    if (typeof layer.start !== "number" || typeof layer.end !== "number" || layer.end <= layer.start) {
      fail(`layers[${i}] needs numeric start < end`);
    }
    const tracks = layer.tracks as Record<string, unknown> | undefined;
    if (typeof tracks !== "object" || tracks === null) fail(`layers[${i}].tracks must be an object`);
    for (const [prop, kfs] of Object.entries(tracks!)) {
      if (!(allowed as readonly string[]).includes(prop)) {
        const hint = (LAYER_PROPERTIES as readonly string[]).includes(prop) ? ` in definition_version ${version} (needs 1.1)` : "";
        fail(`layers[${i}].tracks.${prop} is not a supported property${hint}`);
      }
      if (!Array.isArray(kfs)) fail(`layers[${i}].tracks.${prop} must be an array`);
      for (const kf of kfs as Record<string, unknown>[]) {
        if (typeof kf.time !== "number" || typeof kf.value !== "number") fail(`layers[${i}].tracks.${prop} keyframes need numeric time and value`);
        if (kf.easing !== undefined && !isEasingName(kf.easing)) fail(`unknown easing "${String(kf.easing)}"`);
        const v = kf.value as number;
        if (prop === "opacity" && (v < 0 || v > 1)) fail(`layers[${i}].tracks.opacity values must be between 0 and 1`);
        if (prop === "scale" && version === "1.1" && !(v > 0)) fail(`layers[${i}].tracks.scale values must be > 0`);
      }
      try {
        assertKeyframes(kfs as Keyframe[]);
      } catch (e) {
        fail(`layers[${i}].tracks.${prop}: ${(e as Error).message}`);
      }
    }
  });
  return def as unknown as MotionDefinition;
}

function sampleLayer(def: MotionDefinition, index: number, time: number): LayerSample {
  const layer = def.layers[index]!;
  const out = { layer: index, input: layer.input } as LayerSample;
  for (const prop of LAYER_PROPERTIES) {
    const track = layer.tracks[prop];
    out[prop] = track ? sampleTrack(track, time) : LAYER_DEFAULTS[prop];
  }
  return out;
}

/**
 * Visible layers at `time`, bottom first. A layer covers [start, end); the final instant of the motion
 * belongs to layers that end at it. For 1.0 definitions only the first covering layer is returned.
 */
export function sampleLayers(def: MotionDefinition, time: number): LayerSample[] {
  let covering = def.layers.map((l, i) => ({ l, i })).filter(({ l }) => time >= l.start && time < l.end);
  if (covering.length === 0) covering = def.layers.map((l, i) => ({ l, i })).filter(({ l }) => time >= l.start && time <= l.end);
  if (def.definition_version === "1.0") covering = covering.slice(0, 1);
  return covering.map(({ i }) => sampleLayer(def, i, time));
}

/** Resolves the visible layers and their property values for every frame. */
export function sampleFrames(def: MotionDefinition): FrameSample[] {
  const n = frameCount(def);
  const samples: FrameSample[] = [];
  for (let index = 0; index < n; index++) {
    const time = frameTime(def, index);
    const layers = sampleLayers(def, time);
    if (layers.length === 0) throw new RangeError(`no layer covers t=${time.toFixed(4)}s (frame ${index})`);
    samples.push({ index, time, input: layers[0]!.input, scale: layers[0]!.scale, layers });
  }
  return samples;
}
