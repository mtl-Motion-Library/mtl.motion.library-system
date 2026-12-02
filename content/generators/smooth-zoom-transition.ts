/** Regenerates comfyui/workflow_api.json for smooth-zoom-transition from motion/definition.json. */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseMotionDefinition } from "@mtl-motion/sdk";
import { buildZoomWorkflow } from "./zoom-crop-workflow.ts";

const pkg = fileURLToPath(new URL("../packages/free/transitions/smooth-zoom-transition/", import.meta.url));
const manifest = JSON.parse(await readFile(`${pkg}manifest.json`, "utf8")) as {
  motion: { resolution: { width: number; height: number } };
};
const def = parseMotionDefinition(JSON.parse(await readFile(`${pkg}motion/definition.json`, "utf8")));
const wf = buildZoomWorkflow(def, {
  width: manifest.motion.resolution.width,
  height: manifest.motion.resolution.height,
  inputImages: { image_a: "mtl_test_a.png", image_b: "mtl_test_b.png" },
  filenamePrefix: "mtl/smooth-zoom-transition",
  webpQuality: 90,
});
await writeFile(`${pkg}comfyui/workflow_api.json`, `${JSON.stringify(wf, null, 2)}\n`);
console.log(`wrote ${Object.keys(wf).length} nodes to comfyui/workflow_api.json`);
