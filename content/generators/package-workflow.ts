/**
 * Regenerates comfyui/workflow_api.json for a package from its motion/definition.json, and points the
 * manifest's input bindings, WebP-quality binding and required_nodes at the generated workflow.
 *
 *   node generators/package-workflow.ts <package-dir> [<package-dir> ...]
 *
 * - definition_version 1.0: centre-zoom generator (zoom-crop-workflow.ts).
 * - definition_version 1.1: layer compositor (compositor-workflow.ts). Build parameters
 *   `motion_blur_samples` and `shutter_angle` (if the manifest declares them) set motion blur.
 *
 * Default input images are `mtl_test_<a|b|...>.png`, in input declaration order.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseMotionDefinition } from "@mtl-motion/sdk";
import { buildCompositorWorkflow } from "./compositor-workflow.ts";
import { buildZoomWorkflow } from "./zoom-crop-workflow.ts";

interface Binding { host: string; node_id: string; input: string }
interface ManifestLike {
  id: string;
  motion: { resolution: { width: number; height: number }; inputs: { id: string; bindings?: Binding[] }[] };
  parameters: { id: string; default?: unknown; bindings?: Binding[] }[];
  hosts: { adapter: string; required_nodes: { class_type: string; source: string }[] }[];
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) throw new Error("usage: node generators/package-workflow.ts <package-dir> ...");

for (const dir of dirs) {
  const pkg = path.resolve(dir);
  const manifest = JSON.parse(await readFile(path.join(pkg, "manifest.json"), "utf8")) as ManifestLike;
  const def = parseMotionDefinition(JSON.parse(await readFile(path.join(pkg, "motion/definition.json"), "utf8")));
  const slug = manifest.id.split(".")[1]!;
  const inputImages = Object.fromEntries(
    manifest.motion.inputs.map((input, i) => [input.id, `mtl_test_${String.fromCharCode(97 + i)}.png`]),
  );
  const param = (id: string) => manifest.parameters.find((p) => p.id === id)?.default as number | undefined;
  const common = {
    width: manifest.motion.resolution.width,
    height: manifest.motion.resolution.height,
    inputImages,
    filenamePrefix: `mtl/${slug}`,
    webpQuality: 90,
  };
  const wf =
    def.definition_version === "1.0"
      ? buildZoomWorkflow(def, common)
      : buildCompositorWorkflow(def, { ...common, motionBlurSamples: param("motion_blur_samples"), shutterAngle: param("shutter_angle") });

  const nodeFor = (classType: string, title?: string) =>
    Object.entries(wf).find(([, n]) => n.class_type === classType && (!title || n._meta?.title === title))?.[0];
  for (const input of manifest.motion.inputs) {
    const id = nodeFor("LoadImage", `Input: ${input.id}`);
    if (!id) throw new Error(`${manifest.id}: no LoadImage node for input ${input.id}`);
    input.bindings = [{ host: "comfyui", node_id: id, input: "image" }];
  }
  const save = nodeFor("SaveAnimatedWEBP")!;
  for (const p of manifest.parameters) {
    if (p.id === "webp_quality") p.bindings = [{ host: "comfyui", node_id: save, input: "quality" }];
  }

  const comfy = manifest.hosts.find((h) => h.adapter === "comfyui")!;
  comfy.required_nodes = [...new Set(Object.values(wf).map((n) => n.class_type))].map((class_type) => ({ class_type, source: "core" }));

  await writeFile(path.join(pkg, "comfyui/workflow_api.json"), `${JSON.stringify(wf, null, 2)}\n`);
  await writeFile(path.join(pkg, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${manifest.id}: ${Object.keys(wf).length} nodes, save node ${save}`);
}
