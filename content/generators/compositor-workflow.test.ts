import assert from "node:assert/strict";
import { test } from "node:test";
import { comfyui, parseMotionDefinition } from "@mtl-motion/sdk";
import { blurInstants, buildCompositorWorkflow, placeLayer } from "./compositor-workflow.ts";

const opts = { width: 1080, height: 1920, inputImages: { a: "a.png", b: "b.png" }, filenamePrefix: "t", webpQuality: 90 };
const v11 = (layers: unknown[], extra: object = {}) =>
  parseMotionDefinition({ definition_version: "1.1", duration_seconds: 0.5, fps: 24, layers, ...extra });
const classes = (wf: comfyui.ApiWorkflow, c: string) => Object.values(wf).filter((n) => n.class_type === c);

test("placeLayer: centred full frame, pushed-in, shifted and off-screen layers", () => {
  const still = { scale: 1, position_x: 0, position_y: 0 };
  assert.deepEqual(placeLayer(1080, 1920, still), {
    dest: { x: 0, y: 0, width: 1080, height: 1920 },
    crop: { x: 0, y: 0, width: 1080, height: 1920 },
    covers: true,
  });
  // 2x zoom: centre quarter of the source fills the frame (same as the 1.0 zoom generator)
  assert.deepEqual(placeLayer(1080, 1920, { ...still, scale: 2 })!.crop, { x: 270, y: 480, width: 540, height: 960 });
  // half a frame to the left: the right half of the source fills the left half of the canvas
  const left = placeLayer(1080, 1920, { ...still, position_x: -0.5 })!;
  assert.deepEqual(left.dest, { x: 0, y: 0, width: 540, height: 1920 });
  assert.deepEqual(left.crop, { x: 540, y: 0, width: 540, height: 1920 });
  assert.equal(left.covers, false);
  // smaller than the frame and dropped from above
  const small = placeLayer(1000, 1000, { scale: 0.5, position_x: 0, position_y: -0.5 })!;
  assert.deepEqual(small.dest, { x: 250, y: 0, width: 500, height: 250 });
  assert.deepEqual(small.crop, { x: 0, y: 500, width: 1000, height: 500 });
  assert.equal(placeLayer(1080, 1920, { ...still, position_x: 1 }), undefined);
});

test("blurInstants centres the shutter on the frame and stays inside the motion", () => {
  const def = v11([{ input: "a", start: 0, end: 0.5, tracks: {} }]);
  assert.deepEqual(blurInstants(def, 3, 1, 180), [3 / 24]);
  const t = blurInstants(def, 6, 2, 180);
  assert.ok(Math.abs(t[0]! - (6 / 24 - 1 / 192)) < 1e-9 && Math.abs(t[1]! - (6 / 24 + 1 / 192)) < 1e-9);
  assert.equal(blurInstants(def, 0, 3, 180)[0], 0);
});

test("a whip pan composites two layers on the background and validates", () => {
  const def = v11([
    { input: "a", start: 0, end: 0.5, tracks: { position_x: [{ time: 0, value: 0 }, { time: 0.5, value: -1, easing: "easeInOutCubic" }] } },
    { input: "b", start: 0, end: 0.5, tracks: { position_x: [{ time: 0, value: 1 }, { time: 0.5, value: 0, easing: "easeInOutCubic" }] } },
  ]);
  const wf = buildCompositorWorkflow(def, { ...opts, motionBlurSamples: 3 });
  assert.deepEqual(comfyui.checkApiWorkflow(wf).issues, []);
  assert.equal(classes(wf, "EmptyImage").length, 1, "one shared background");
  assert.ok(classes(wf, "ImageCompositeMasked").length > 0);
  assert.ok(classes(wf, "ImageBlend").length > 0, "moving frames get motion blur");
  assert.equal(classes(wf, "SolidMask").length, 0, "opaque layers need no mask");
});

test("opacity uses a SolidMask, and invisible or held frames add no nodes", () => {
  const def = v11([
    { input: "a", start: 0, end: 0.5, tracks: {} },
    { input: "b", start: 0, end: 0.5, tracks: { opacity: [{ time: 0.125, value: 0 }, { time: 0.375, value: 1 }] } },
  ]);
  const wf = buildCompositorWorkflow(def, opts);
  const masks = classes(wf, "SolidMask").map((n) => n.inputs.value as number);
  assert.ok(masks.length > 0 && masks.every((v) => v > 0 && v < 1));
  // frames 0-3 show only "a" (b invisible) and frames 9-11 only "b" (opaque, covering): 2 crops + 2 scales total
  assert.equal(classes(wf, "ImageCropV2").length, 2);
  const save = classes(wf, "SaveAnimatedWEBP")[0]!;
  assert.equal(save.inputs.fps, 24);
});

test("rotation is refused by the core-node compositor", () => {
  const def = v11([{ input: "a", start: 0, end: 0.5, tracks: { rotation: [{ time: 0, value: 10 }] } }]);
  assert.throws(() => buildCompositorWorkflow(def, opts), /rotation needs a custom node/);
});
