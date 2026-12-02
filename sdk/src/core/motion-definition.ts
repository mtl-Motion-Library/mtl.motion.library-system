import { isEasingName } from "./easing.js";
import { assertKeyframes, sampleTrack, type Keyframe } from "./keyframes.js";
import { frameCount, frameTime, type Timeline } from "./timeline.js";

/**
 * Host-independent description of a motion (motion/definition.json).
 * A layer shows one declared input between `start` and `end` seconds and
 * animates properties through keyframe tracks.
 */
export interface MotionDefinition extends Timeline {
  definition_version: "1.0";
  layers: MotionLayer[];
}

export type LayerProperty = "scale";

export interface MotionLayer {
  input: string;
  start: number;
  end: number;
  tracks: Partial<Record<LayerProperty, Keyframe[]>>;
}

export interface FrameSample {
  index: number;
  time: number;
  input: string;
  scale: number;
}

/** Parses and checks a motion definition. Throws with a readable message on bad input. */
export function parseMotionDefinition(raw: unknown): MotionDefinition {
  const fail = (msg: string): never => {
    throw new TypeError(`motion definition: ${msg}`);
  };
  if (typeof raw !== "object" || raw === null) fail("must be an object");
  const def = raw as Record<string, unknown>;
  if (def.definition_version !== "1.0") fail('definition_version must be "1.0"');
  if (typeof def.duration_seconds !== "number" || def.duration_seconds <= 0) fail("duration_seconds must be > 0");
  if (typeof def.fps !== "number" || def.fps <= 0) fail("fps must be > 0");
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
      if (prop !== "scale") fail(`layers[${i}].tracks.${prop} is not a supported property`);
      if (!Array.isArray(kfs)) fail(`layers[${i}].tracks.${prop} must be an array`);
      for (const kf of kfs as Record<string, unknown>[]) {
        if (typeof kf.time !== "number" || typeof kf.value !== "number") fail(`layers[${i}].tracks.${prop} keyframes need numeric time and value`);
        if (kf.easing !== undefined && !isEasingName(kf.easing)) fail(`unknown easing "${String(kf.easing)}"`);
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

/** Resolves which layer is visible and its property values for every frame. */
export function sampleFrames(def: MotionDefinition): FrameSample[] {
  const n = frameCount(def);
  const samples: FrameSample[] = [];
  for (let index = 0; index < n; index++) {
    const time = frameTime(def, index);
    const layer =
      def.layers.find((l) => time >= l.start && time < l.end) ??
      // the final instant belongs to the last layer that ends at the duration
      def.layers.find((l) => time >= l.start && time <= l.end);
    if (!layer) throw new RangeError(`no layer covers t=${time.toFixed(4)}s (frame ${index})`);
    const scaleTrack = layer.tracks.scale;
    samples.push({ index, time, input: layer.input, scale: scaleTrack ? sampleTrack(scaleTrack, time) : 1 });
  }
  return samples;
}
