import assert from "node:assert/strict";
import { test } from "node:test";
import { comfyui, parseMotionDefinition } from "@mtl-motion/sdk";
import { BATCH_LIMIT, buildZoomWorkflow, centredCrop } from "./zoom-crop-workflow.ts";

const opts = { width: 1080, height: 1920, inputImages: { a: "a.png", b: "b.png" }, filenamePrefix: "t", webpQuality: 90 };
const def = (seconds: number, fps = 24) =>
  parseMotionDefinition({
    definition_version: "1.0",
    duration_seconds: seconds,
    fps,
    layers: [
      { input: "a", start: 0, end: seconds / 2, tracks: { scale: [{ time: 0, value: 1 }, { time: seconds / 2, value: 2, easing: "easeInCubic" }] } },
      { input: "b", start: seconds / 2, end: seconds, tracks: { scale: [{ time: seconds / 2, value: 2 }, { time: seconds, value: 1, easing: "easeOutCubic" }] } },
    ],
  });

test("centredCrop keeps the crop centred and inside the frame", () => {
  assert.deepEqual(centredCrop(1080, 1920, 1), { x: 0, y: 0, width: 1080, height: 1920 });
  assert.deepEqual(centredCrop(1080, 1920, 2), { x: 270, y: 480, width: 540, height: 960 });
  assert.throws(() => centredCrop(100, 100, 0.5));
});

test("1s at 24fps builds 24 crop/scale pairs and a valid API graph", () => {
  const wf = buildZoomWorkflow(def(1), opts);
  const check = comfyui.checkApiWorkflow(wf);
  assert.deepEqual(check.issues, []);
  const crops = Object.values(wf).filter((n) => n.class_type === "ImageCropV2");
  assert.equal(crops.length, 24);
  assert.deepEqual(crops[0]!.inputs.crop_region, { x: 0, y: 0, width: 1080, height: 1920 });
  const save = Object.values(wf).find((n) => n.class_type === "SaveAnimatedWEBP")!;
  assert.equal(save.inputs.fps, 24);
});

test("long motions chain batch nodes without exceeding the 50-input limit", () => {
  const wf = buildZoomWorkflow(def(5), opts); // 120 frames
  const batches = Object.values(wf).filter((n) => n.class_type === "BatchImagesNode");
  assert.ok(batches.length >= 3);
  for (const b of batches) assert.ok(Object.keys(b.inputs).length <= BATCH_LIMIT);
  const frameInputs = batches.reduce((n, b) => n + Object.keys(b.inputs).length, 0) - (batches.length - 1);
  assert.equal(frameInputs, 120);
  assert.deepEqual(comfyui.checkApiWorkflow(wf).issues, []);
});
