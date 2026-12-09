/**
 * Regenerates comfyui/workflow_api.json for any centre-zoom package from its motion/definition.json,
 * and points the manifest's input and WebP-quality bindings at the generated node ids.
 *
 *   node generators/zoom-package.ts <package-dir> [<package-dir> ...]
 *
 * Default input images are `mtl_test_<a|b|...>.png`, in input declaration order.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseMotionDefinition } from "@mtl-motion/sdk";
import { buildZoomWorkflow } from "./zoom-crop-workflow.ts";

interface Binding { host: string; node_id: string; input: string }
interface ManifestLike {
  id: string;
  motion: { resolution: { width: number; height: number }; inputs: { id: string; bindings?: Binding[] }[] };
  parameters: { id: string; bindings?: Binding[] }[];
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) throw new Error("usage: node generators/zoom-package.ts <package-dir> ...");

for (const dir of dirs) {
  const pkg = path.resolve(dir);
  const manifest = JSON.parse(await readFile(path.join(pkg, "manifest.json"), "utf8")) as ManifestLike;
  const def = parseMotionDefinition(JSON.parse(await readFile(path.join(pkg, "motion/definition.json"), "utf8")));
  const slug = manifest.id.split(".")[1]!;
  const inputImages = Object.fromEntries(
    manifest.motion.inputs.map((input, i) => [input.id, `mtl_test_${String.fromCharCode(97 + i)}.png`]),
  );
  const wf = buildZoomWorkflow(def, {
    width: manifest.motion.resolution.width,
    height: manifest.motion.resolution.height,
    inputImages,
    filenamePrefix: `mtl/${slug}`,
    webpQuality: 90,
  });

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

  await writeFile(path.join(pkg, "comfyui/workflow_api.json"), `${JSON.stringify(wf, null, 2)}\n`);
  await writeFile(path.join(pkg, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${manifest.id}: ${Object.keys(wf).length} nodes, save node ${save}`);
}
