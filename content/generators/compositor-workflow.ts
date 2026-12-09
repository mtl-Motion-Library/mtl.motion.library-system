/**
 * Builds a ComfyUI API-format workflow for an MPF 1.1 motion definition (scale, position, opacity,
 * stacked layers) using only core nodes:
 *
 *   LoadImage -> ImageScale (fit to output)
 *   per layer and instant: ImageCropV2 (visible part) -> ImageScale (to its size on screen)
 *     -> ImageCompositeMasked over the layers below (SolidMask = opacity), on an EmptyImage background
 *   optional motion blur: several instants per frame averaged with ImageBlend
 *   -> BatchImagesNode (chained) -> SaveAnimatedWEBP
 *
 * Identical nodes are created once and reused (held frames, the background, static layers).
 * Rotation is not available as a core ComfyUI node, so a non-zero rotation is rejected here.
 * Node input names were checked against ComfyUI 0.47.0 /object_info.
 */
import { frameCount, frameTime, sampleLayers, type LayerSample, type MotionDefinition, type comfyui } from "@mtl-motion/sdk";
import { appendBatchAndSave, type AddNode } from "./zoom-crop-workflow.ts";

type ApiWorkflow = comfyui.ApiWorkflow;

export interface CompositorOptions {
  width: number;
  height: number;
  /** Map of motion input id -> default image filename in ComfyUI's input folder. */
  inputImages: Record<string, string>;
  filenamePrefix: string;
  webpQuality: number;
  /** Instants averaged per frame for motion blur. 1 = off. */
  motionBlurSamples?: number | undefined;
  /** Shutter angle in degrees (180 = half a frame of motion per frame). */
  shutterAngle?: number | undefined;
}

/** Where a layer lands on the canvas and which part of its (fitted) image is visible. */
export interface LayerPlacement {
  /** Destination rectangle on the canvas, integer pixels, clipped to the canvas. */
  dest: { x: number; y: number; width: number; height: number };
  /** Source crop in the fitted image (same size as the canvas), integer pixels. */
  crop: { x: number; y: number; width: number; height: number };
  /** True when the layer covers the whole canvas. */
  covers: boolean;
}

/**
 * Places a layer: its image is the input fitted to width x height, scaled by `scale` about the centre,
 * then moved by position_x * width and position_y * height. Returns undefined when nothing is visible.
 */
export function placeLayer(width: number, height: number, s: Pick<LayerSample, "scale" | "position_x" | "position_y">): LayerPlacement | undefined {
  const sw = width * s.scale;
  const sh = height * s.scale;
  const left = (width - sw) / 2 + s.position_x * width;
  const top = (height - sh) / 2 + s.position_y * height;
  const x0 = Math.max(0, Math.round(left));
  const y0 = Math.max(0, Math.round(top));
  const x1 = Math.min(width, Math.round(left + sw));
  const y1 = Math.min(height, Math.round(top + sh));
  if (x1 - x0 < 1 || y1 - y0 < 1) return undefined;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const cx = clamp(Math.round((x0 - left) / s.scale), 0, width - 1);
  const cy = clamp(Math.round((y0 - top) / s.scale), 0, height - 1);
  const cw = clamp(Math.round((x1 - x0) / s.scale), 1, width - cx);
  const ch = clamp(Math.round((y1 - y0) / s.scale), 1, height - cy);
  return {
    dest: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    crop: { x: cx, y: cy, width: cw, height: ch },
    covers: x0 === 0 && y0 === 0 && x1 === width && y1 === height,
  };
}

/** Times (seconds) averaged for one frame. Centred on the frame time, clamped to the motion. */
export function blurInstants(def: MotionDefinition, index: number, samples: number, shutterAngle: number): number[] {
  const t = frameTime(def, index);
  if (samples <= 1) return [t];
  const open = (shutterAngle / 360) / def.fps;
  const last = def.duration_seconds - 1e-6;
  return Array.from({ length: samples }, (_, j) => Math.min(last, Math.max(0, t + ((j + 0.5) / samples - 0.5) * open)));
}

const OPAQUE = 0.998;
const INVISIBLE = 0.002;

export function buildCompositorWorkflow(def: MotionDefinition, opts: CompositorOptions): ApiWorkflow {
  const { width: W, height: H } = opts;
  const wf: ApiWorkflow = {};
  const byKey = new Map<string, string>();
  let next = 1;
  const addRaw: AddNode = (class_type, inputs, title) => {
    const id = String(next++);
    wf[id] = { class_type, inputs, _meta: { title } };
    return id;
  };
  /** Adds a node, or reuses an identical one that already exists. */
  const add: AddNode = (class_type, inputs, title) => {
    const key = `${class_type}:${JSON.stringify(inputs)}`;
    const found = byKey.get(key);
    if (found) return found;
    const id = addRaw(class_type, inputs, title);
    byKey.set(key, id);
    return id;
  };

  // one loader + fit-to-output per input, in declaration order
  const fitted = new Map<string, string>();
  for (const input of [...new Set(def.layers.map((l) => l.input))]) {
    const file = opts.inputImages[input];
    if (!file) throw new Error(`no default image for input "${input}"`);
    const load = addRaw("LoadImage", { image: file }, `Input: ${input}`);
    fitted.set(
      input,
      addRaw("ImageScale", { image: [load, 0], upscale_method: "lanczos", width: W, height: H, crop: "center" }, `Fit ${input} to ${W}x${H}`),
    );
  }
  const colour = parseInt((def.background ?? "#000000").slice(1), 16);
  const background = () => add("EmptyImage", { width: W, height: H, batch_size: 1, color: colour }, "Background");

  const renderInstant = (time: number, label: string): string => {
    let current: string | undefined;
    for (const l of sampleLayers(def, time)) {
      if (Math.abs(l.rotation) > 1e-6) {
        throw new Error(`${label}: rotation needs a custom node; the core-node compositor cannot rotate (layer ${l.layer})`);
      }
      if (l.opacity < INVISIBLE) continue;
      const place = placeLayer(W, H, l);
      if (!place) continue;
      const crop = add("ImageCropV2", { image: [fitted.get(l.input)!, 0], crop_region: place.crop }, `${label} ${l.input} crop`);
      const piece = add(
        "ImageScale",
        { image: [crop, 0], upscale_method: "lanczos", width: place.dest.width, height: place.dest.height, crop: "disabled" },
        `${label} ${l.input} scale`,
      );
      if (place.covers && l.opacity >= OPAQUE) {
        current = piece; // hides everything below
        continue;
      }
      const inputs: Record<string, unknown> = {
        destination: [current ?? background(), 0],
        source: [piece, 0],
        x: place.dest.x,
        y: place.dest.y,
        resize_source: false,
      };
      if (l.opacity < OPAQUE) {
        // 0.01 is the widget step: the editor rounds to it, so the API graph must too
        const value = Math.round(l.opacity * 100) / 100;
        inputs.mask = [add("SolidMask", { value, width: place.dest.width, height: place.dest.height }, `${label} ${l.input} opacity`), 0];
      }
      current = add("ImageCompositeMasked", inputs, `${label} ${l.input} composite`);
    }
    return current ?? background();
  };

  const samples = Math.max(1, Math.round(opts.motionBlurSamples ?? 1));
  const shutter = opts.shutterAngle ?? 180;
  const frames: string[] = [];
  for (let index = 0; index < frameCount(def); index++) {
    const label = `Frame ${String(index + 1).padStart(2, "0")}`;
    const renders = blurInstants(def, index, samples, shutter).map((t, j) => renderInstant(t, samples > 1 ? `${label}.${j + 1}` : label));
    if (new Set(renders).size === 1) {
      frames.push(renders[0]!);
      continue;
    }
    // running average: avg_j = avg_{j-1} * (1 - 1/(j+1)) + render_j * 1/(j+1)
    let avg = renders[0]!;
    renders.slice(1).forEach((r, k) => {
      const factor = Math.round((1 / (k + 2)) * 100) / 100;
      avg = add("ImageBlend", { image1: [avg, 0], image2: [r, 0], blend_factor: factor, blend_mode: "normal" }, `${label} motion blur ${k + 2}/${renders.length}`);
    });
    frames.push(avg);
  }
  appendBatchAndSave(addRaw, frames, def.fps, opts);
  return wf;
}
