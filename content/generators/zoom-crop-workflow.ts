/**
 * Builds a ComfyUI API-format workflow that renders a centred zoom from a
 * motion definition using only core nodes:
 *   LoadImage -> ImageScale (fit to output) -> per frame: ImageCropV2 + ImageScale
 *   -> BatchImagesNode (chained, max 50 inputs each) -> SaveAnimatedWEBP
 * Node input names were checked against ComfyUI 0.47.0 /object_info.
 */
import { sampleFrames, type MotionDefinition, type comfyui } from "@mtl-motion/sdk";

type ApiWorkflow = comfyui.ApiWorkflow;

export interface ZoomWorkflowOptions {
  width: number;
  height: number;
  /** Map of motion input id -> default image filename in ComfyUI's input folder. */
  inputImages: Record<string, string>;
  filenamePrefix: string;
  webpQuality: number;
}

export const BATCH_LIMIT = 50;

export interface CropRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Centred crop that, scaled back up to width x height, shows the image at `scale`. */
export function centredCrop(width: number, height: number, scale: number): CropRegion {
  if (!(scale >= 1)) throw new RangeError(`zoom scale must be >= 1, got ${scale}`);
  const w = Math.max(1, Math.round(width / scale));
  const h = Math.max(1, Math.round(height / scale));
  return { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), width: w, height: h };
}

export function buildZoomWorkflow(def: MotionDefinition, opts: ZoomWorkflowOptions): ApiWorkflow {
  if (def.definition_version !== "1.0") {
    throw new Error(`the zoom generator only builds 1.0 definitions; use compositor-workflow.ts for ${def.definition_version}`);
  }
  const wf: ApiWorkflow = {};
  let next = 1;
  const add = (class_type: string, inputs: Record<string, unknown>, title: string): string => {
    const id = String(next++);
    wf[id] = { class_type, inputs, _meta: { title } };
    return id;
  };

  // one loader + fit-to-output per input, in declaration order
  const fitted = new Map<string, string>();
  for (const input of [...new Set(def.layers.map((l) => l.input))]) {
    const file = opts.inputImages[input];
    if (!file) throw new Error(`no default image for input "${input}"`);
    const load = add("LoadImage", { image: file }, `Input: ${input}`);
    const fit = add(
      "ImageScale",
      { image: [load, 0], upscale_method: "lanczos", width: opts.width, height: opts.height, crop: "center" },
      `Fit ${input} to ${opts.width}x${opts.height}`,
    );
    fitted.set(input, fit);
  }

  const frames = sampleFrames(def).map((s) => {
    const label = `Frame ${String(s.index + 1).padStart(2, "0")}`;
    const crop = add(
      "ImageCropV2",
      { image: [fitted.get(s.input)!, 0], crop_region: centredCrop(opts.width, opts.height, s.scale) },
      `${label} crop (${s.input} x${s.scale.toFixed(3)})`,
    );
    return add(
      "ImageScale",
      { image: [crop, 0], upscale_method: "lanczos", width: opts.width, height: opts.height, crop: "disabled" },
      `${label} scale`,
    );
  });

  appendBatchAndSave(add, frames, def.fps, opts);
  return wf;
}

export type AddNode = (class_type: string, inputs: Record<string, unknown>, title: string) => string;

/** Collects frame images with chained BatchImagesNode (max 50 inputs each) and saves an animated WebP. */
export function appendBatchAndSave(
  add: AddNode,
  frames: string[],
  fps: number,
  opts: { filenamePrefix: string; webpQuality: number },
): string {
  let batched: string | undefined;
  let start = 0;
  while (start < frames.length) {
    const inputs: Record<string, unknown> = {};
    let slot = 0;
    if (batched) inputs[`images.image${slot++}`] = [batched, 0];
    const chunk = frames.slice(start, start + BATCH_LIMIT - slot);
    for (const f of chunk) inputs[`images.image${slot++}`] = [f, 0];
    batched = add("BatchImagesNode", inputs, `Batch frames ${start + 1}-${start + chunk.length}`);
    start += chunk.length;
  }
  return add(
    "SaveAnimatedWEBP",
    { images: [batched!, 0], filename_prefix: opts.filenamePrefix, fps, lossless: false, quality: opts.webpQuality, method: "default" },
    "Save animated WebP",
  );
}
