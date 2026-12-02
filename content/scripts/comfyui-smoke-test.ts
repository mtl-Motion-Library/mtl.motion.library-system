/**
 * Runs a package's workflow_api.json on a live ComfyUI server and records evidence.
 *
 *   node scripts/comfyui-smoke-test.ts <package-dir> [--server http://127.0.0.1:8188]
 *        [--image input_id=path ...] [--write-evidence] [--save-output <dir>]
 *
 * - Checks every node type and required input against GET /object_info first.
 * - Uploads the given test images and points the input bindings at them.
 * - Never installs anything or restarts the server.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { comfyui, type Manifest } from "@mtl-motion/sdk";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const packageDir = path.resolve(args[0] ?? "");
const server = (option("--server") ?? "http://127.0.0.1:8188").replace(/\/$/, "");
const images = new Map<string, string>();
args.forEach((a, i) => {
  if (a === "--image") {
    const [id, file] = (args[i + 1] ?? "").split("=");
    if (id && file) images.set(id, file);
  }
});

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

const manifest = JSON.parse(await readFile(path.join(packageDir, "manifest.json"), "utf8")) as Manifest;
const host = manifest.hosts.find((h) => h.adapter === "comfyui");
if (!host?.workflow_api) throw new Error("package has no ComfyUI workflow_api");
const apiBytes = await readFile(path.join(packageDir, host.workflow_api));
const workflow = JSON.parse(apiBytes.toString("utf8")) as comfyui.ApiWorkflow;

const stats = await getJson<{ system: Record<string, unknown>; devices: { name: string; type: string }[] }>(`${server}/system_stats`);
const comfyVersion = String(stats.system.comfyui_version);
console.log(`ComfyUI ${comfyVersion} on ${String(stats.system.os)} (${stats.devices.map((d) => d.type).join(", ")})`);

const info = await getJson<comfyui.ObjectInfo>(`${server}/object_info`);
const serverCheck = comfyui.checkAgainstObjectInfo(workflow, info);
if (serverCheck.issues.length > 0) {
  for (const i of serverCheck.issues) console.error(`  ${i.code}: ${i.message}`);
  throw new Error("workflow does not match this server; nothing was queued");
}

for (const input of manifest.motion.inputs) {
  const file = images.get(input.id);
  if (!file) {
    if (input.required) throw new Error(`pass --image ${input.id}=<path> for required input "${input.id}"`);
    continue;
  }
  const form = new FormData();
  form.append("image", new Blob([await readFile(file)]), path.basename(file));
  form.append("overwrite", "true");
  const res = await fetch(`${server}/upload/image`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`upload ${file} -> ${res.status}`);
  const uploaded = (await res.json()) as { name: string; subfolder: string };
  const name = uploaded.subfolder ? `${uploaded.subfolder}/${uploaded.name}` : uploaded.name;
  for (const b of input.bindings ?? []) workflow[b.node_id]!.inputs[b.input] = name;
}

const started = Date.now();
const queued = await fetch(`${server}/prompt`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ prompt: workflow }),
});
const queuedBody = (await queued.json()) as { prompt_id?: string; error?: unknown; node_errors?: unknown };
if (!queued.ok || !queuedBody.prompt_id) throw new Error(`queue failed: ${JSON.stringify(queuedBody)}`);
const promptId = queuedBody.prompt_id;
console.log(`queued ${promptId}`);

type History = Record<string, { status: { status_str: string; completed: boolean; messages: unknown[] }; outputs: Record<string, { images?: { filename: string; subfolder: string; type: string }[] }> }>;
let entry: History[string] | undefined;
const timeoutMs = Number(option("--timeout") ?? 600_000);
while (Date.now() - started < timeoutMs) {
  entry = (await getJson<History>(`${server}/history/${promptId}`))[promptId];
  if (entry?.status.completed || entry?.status.status_str === "error") break;
  await new Promise((r) => setTimeout(r, 1000));
}
if (!entry) throw new Error(`no result after ${timeoutMs} ms`);
const elapsed = Date.now() - started;
console.log(`status ${entry.status.status_str} in ${(elapsed / 1000).toFixed(1)}s`);

const outputs = [];
const saveDir = option("--save-output");
for (const [nodeId, out] of Object.entries(entry.outputs)) {
  for (const img of out.images ?? []) {
    if (img.type !== "output") continue;
    const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder, type: img.type });
    const res = await fetch(`${server}/view?${q}`);
    const data = Buffer.from(await res.arrayBuffer());
    outputs.push({ node_id: nodeId, class_type: workflow[nodeId]?.class_type, filename: img.filename, bytes: data.length, sha256: sha(data) });
    if (saveDir) {
      await mkdir(saveDir, { recursive: true });
      await writeFile(path.join(saveDir, img.filename), data);
    }
  }
}

const passed = entry.status.status_str === "success" && outputs.length > 0;
const evidence = {
  package: manifest.id,
  version: manifest.version,
  result: passed ? "pass" : "fail",
  date: new Date().toISOString().slice(0, 10),
  comfyui_version: comfyVersion,
  os: stats.system.os,
  python_version: String(stats.system.python_version).split(" ")[0],
  pytorch_version: stats.system.pytorch_version,
  devices: stats.devices.map((d) => ({ name: d.name, type: d.type })),
  workflow_api_sha256: sha(apiBytes),
  inputs: Object.fromEntries([...images].map(([id, f]) => [id, path.basename(f)])),
  duration_ms: elapsed,
  outputs,
};
console.log(JSON.stringify(evidence, null, 2));
if (flag("--write-evidence")) {
  const file = path.join(packageDir, "tests", `comfyui-${comfyVersion}-${String(stats.devices[0]?.type ?? "unknown")}.json`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(`evidence written to ${path.relative(packageDir, file)}`);
}
process.exit(passed ? 0 : 1);
