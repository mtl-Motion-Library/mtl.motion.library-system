/**
 * Produces and verifies a package's UI-format workflow.json using ComfyUI's own frontend.
 *
 *   node scripts/comfyui-ui-workflow.ts export <package-dir> [--server URL]
 *     Loads workflow_api.json into the ComfyUI editor, lays the nodes out, adds a usage note,
 *     and saves the editor's own serialisation as workflow.json.
 *
 *   node scripts/comfyui-ui-workflow.ts verify <package-dir> [--server URL] [--run]
 *     Opens workflow.json in the editor, converts it back to API format with the editor's
 *     graphToPrompt(), and checks it matches workflow_api.json. With --run it also queues the
 *     graph from the editor and waits for success.
 *
 * Needs a running ComfyUI and Playwright with Chromium (resolved from NODE_PATH, e.g.
 * NODE_PATH="$(npm root -g)"). Dev tooling only.
 */
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { comfyui, type Manifest } from "@mtl-motion/sdk";

type Browser = { newPage(): Promise<Page>; close(): Promise<void> };
type Page = {
  on(event: "pageerror", cb: (e: Error) => void): void;
  goto(url: string, opts: object): Promise<unknown>;
  waitForFunction(fn: string, arg?: unknown, opts?: object): Promise<unknown>;
  evaluate<T, A>(fn: (arg: A) => T | Promise<T>, arg: A): Promise<T>;
};
const require = createRequire(import.meta.url);
let playwright: { chromium: { launch(): Promise<Browser> } };
try {
  playwright = require("playwright") as typeof playwright;
} catch {
  throw new Error('Playwright not found. Run with NODE_PATH="$(npm root -g)" or install playwright.');
}

const [command, dirArg, ...rest] = process.argv.slice(2);
if ((command !== "export" && command !== "verify") || !dirArg) {
  console.error("usage: comfyui-ui-workflow.ts export|verify <package-dir> [--server URL] [--run]");
  process.exit(2);
}
const packageDir = path.resolve(dirArg);
const serverIdx = rest.indexOf("--server");
const server = (serverIdx >= 0 ? rest[serverIdx + 1]! : "http://127.0.0.1:8188").replace(/\/$/, "");

const manifest = JSON.parse(await readFile(path.join(packageDir, "manifest.json"), "utf8")) as Manifest;
const host = manifest.hosts.find((h) => h.adapter === "comfyui")!;
const api = JSON.parse(await readFile(path.join(packageDir, host.workflow_api!), "utf8")) as comfyui.ApiWorkflow;

const browser = await playwright.chromium.launch();
const page = await browser.newPage();
const pageErrors: string[] = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
await page.goto(server, { waitUntil: "networkidle" });
await page.waitForFunction("window.app && window.app.graph && window.app.isGraphReady !== false", null, { timeout: 60_000 });

/** Compare two API graphs node by node (class + inputs), ignoring _meta. */
function diffApi(a: comfyui.ApiWorkflow, b: comfyui.ApiWorkflow): string[] {
  const out: string[] = [];
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const id of ids) {
    const x = a[id];
    const y = b[id];
    if (!x || !y) out.push(`node ${id} only in ${x ? "expected" : "editor output"}`);
    else if (x.class_type !== y.class_type) out.push(`node ${id}: ${x.class_type} vs ${y.class_type}`);
    else if (!isDeepStrictEqual(x.inputs, y.inputs)) {
      out.push(`node ${id} (${x.class_type}) inputs differ: ${JSON.stringify(x.inputs)} vs ${JSON.stringify(y.inputs)}`);
    }
  }
  return out;
}

if (command === "export") {
  const note = [
    `## ${manifest.name} v${manifest.version}`,
    "",
    manifest.description,
    "",
    ...manifest.motion.inputs.map((i) => `- **${i.id}**: set the image in the node titled "Input: ${i.id}". ${i.description ?? ""}`),
    "",
    `Output: ${manifest.motion.resolution.width}x${manifest.motion.resolution.height}, ${manifest.motion.fps} fps, ${manifest.motion.duration_seconds}s, saved by the last node.`,
    "Zoom amount and easing are baked into the frame nodes. Change them in the Motion Library app, not here.",
  ].join("\n");

  const workflow = await page.evaluate(
    async ({ api, name, note }) => {
      const app = (window as any).app;
      await app.loadApiJson(api, name);
      const graph = app.rootGraph ?? app.graph;
      const byId = (id: string) => graph.getNodeById(Number(id));
      const titled = (prefix: string) => Object.keys(api).filter((id) => String(api[id]!._meta?.title ?? "").startsWith(prefix));
      // layout: inputs | fit | frame grid (crop above scale) | batch | save
      const W = 320;
      let y = 0;
      for (const id of titled("Input:")) { byId(id).pos = [0, y]; y += 380; }
      y = 0;
      for (const id of titled("Fit ")) { byId(id).pos = [W + 40, y]; y += 380; }
      const crops = titled("Frame").filter((id) => api[id]!.class_type === "ImageCropV2");
      const scales = titled("Frame").filter((id) => api[id]!.class_type === "ImageScale");
      // crop and scale side by side: crop nodes grow to show a preview after a run
      const cols = 3;
      const pairW = 2 * W + 60;
      crops.forEach((id, i) => {
        const x = 2 * (W + 40) + (i % cols) * pairW;
        const y = Math.floor(i / cols) * 760;
        byId(id).pos = [x, y];
        byId(scales[i]!).pos = [x + W + 20, y];
      });
      const right = 2 * (W + 40) + cols * pairW + 60;
      titled("Batch").forEach((id, i) => { byId(id).pos = [right, i * 200]; });
      for (const id of titled("Save")) byId(id).pos = [right + W + 60, 0];
      const md = (window as any).LiteGraph.createNode("MarkdownNote");
      if (md) {
        md.pos = [0, -420];
        md.size = [2 * W + 40, 360];
        md.widgets?.[0] && (md.widgets[0].value = note);
        graph.add(md);
      }
      graph.setDirtyCanvas?.(true, true);
      return graph.serialize();
    },
    { api, name: `${manifest.id}@${manifest.version}`, note },
  );

  const check = comfyui.checkUiWorkflow(workflow);
  if (check.issues.length) throw new Error(`editor produced an invalid graph: ${JSON.stringify(check.issues)}`);
  await writeFile(path.join(packageDir, host.workflow), `${JSON.stringify(workflow, null, 2)}\n`);
  console.log(`wrote ${host.workflow}: ${(workflow as { nodes: unknown[] }).nodes.length} nodes`);
}

// verify (also run after export)
const ui = JSON.parse(await readFile(path.join(packageDir, host.workflow), "utf8")) as unknown;
const result = await page.evaluate(
  async ({ ui, run }) => {
    const app = (window as any).app;
    await app.loadGraphData(ui, true, true, "verify");
    const { output } = await app.graphToPrompt();
    let promptId: string | null = null;
    if (run) {
      const res = await (window as any).app.api.queuePrompt(0, await app.graphToPrompt());
      promptId = res?.prompt_id ?? null;
    }
    return { output, promptId };
  },
  { ui, run: rest.includes("--run") },
);

const diffs = diffApi(api, result.output as comfyui.ApiWorkflow);
let ok = diffs.length === 0;
console.log(ok ? "round-trip OK: workflow.json converts to the same API graph as workflow_api.json" : `round-trip FAILED:\n  ${diffs.slice(0, 20).join("\n  ")}`);

if (result.promptId) {
  const started = Date.now();
  let status = "pending";
  while (Date.now() - started < 600_000) {
    const h = (await (await fetch(`${server}/history/${result.promptId}`)).json()) as Record<string, { status: { status_str: string; completed: boolean } }>;
    const s = h[result.promptId]?.status;
    if (s?.completed || s?.status_str === "error") { status = s.status_str; break; }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(`queued from editor as ${result.promptId}: ${status} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  ok &&= status === "success";
}
if (pageErrors.length) console.log(`page errors:\n  ${pageErrors.slice(0, 5).join("\n  ")}`);
await browser.close();
process.exit(ok ? 0 : 1);
