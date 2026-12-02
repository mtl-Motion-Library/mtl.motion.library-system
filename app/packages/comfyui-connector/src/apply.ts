import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { comfyui, type Manifest } from "@mtl-motion/sdk";
import type { ComfyClient } from "./client.js";
import { ConnectorError } from "./errors.js";
import { preflight, type PreflightReport } from "./preflight.js";

export interface InputImage {
  fileName: string;
  data: Uint8Array;
}

export interface ApplyOptions {
  /** Images for the package's inputs, keyed by input id. Optional: users can pick them in ComfyUI. */
  images?: Record<string, InputImage>;
  /** Check and plan only: nothing is uploaded or written. */
  dryRun?: boolean;
  /** Folder in ComfyUI's Workflows sidebar. */
  folder?: string;
  now?: () => Date;
}

export interface ApplyReceipt {
  packageId: string;
  version: string;
  server: string;
  comfyuiVersion: string;
  /** Path relative to ComfyUI's user data folder, e.g. "workflows/Motion Library/x.json". */
  workflowPath: string;
  /** SHA-256 of the exact bytes written; removal only happens if the file is unchanged. */
  sha256: string;
  appliedAt: string;
  uploadedImages: Record<string, string>;
}

export interface ApplyResult {
  status: "applied" | "already-applied" | "dry-run" | "blocked";
  report: PreflightReport;
  workflowPath?: string;
  receipt?: ApplyReceipt;
  /** Inputs still pointing at the package's sample file names. */
  inputsToChoose: string[];
}

const PROVENANCE_KEY = "mtl_motion";
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim();

/** Sets a widget value in a UI-format workflow node, using the frontend's widget-input order. */
export function setWidgetValue(wf: comfyui.UiWorkflow, nodeId: string, inputName: string, value: unknown): void {
  const node = wf.nodes.find((n) => String(n.id) === nodeId);
  if (!node) throw new ConnectorError("binding-failed", `The workflow has no node ${nodeId}. The package needs fixing.`);
  const widgetInputs = (node.inputs ?? []).filter((i) => i.widget);
  const index = widgetInputs.findIndex((i) => (i.widget?.name ?? i.name) === inputName);
  if (index < 0 || !Array.isArray(node.widgets_values) || index >= node.widgets_values.length) {
    throw new ConnectorError("binding-failed", `Node ${nodeId} (${node.type}) has no "${inputName}" setting. The package needs fixing.`);
  }
  node.widgets_values[index] = value;
}

/**
 * Applies a package to a running ComfyUI:
 * preflight → (optional) upload input images → save the workflow into the user's Workflows
 * folder under a new name. Never overwrites a file, never installs nodes, never restarts ComfyUI.
 */
export async function applyPackage(packageDir: string, client: ComfyClient, opts: ApplyOptions = {}): Promise<ApplyResult> {
  const { report, manifest, host } = await preflight(packageDir, client);
  const sampleInputs = manifest.motion.inputs.filter((i) => i.type === "image" && !opts.images?.[i.id]).map((i) => i.id);
  if (!report.ready) return { status: "blocked", report, inputsToChoose: sampleInputs };

  for (const id of Object.keys(opts.images ?? {})) {
    if (!manifest.motion.inputs.some((i) => i.id === id)) {
      throw new ConnectorError("binding-failed", `This motion has no input called "${id}". Inputs: ${manifest.motion.inputs.map((i) => i.id).join(", ")}.`);
    }
  }

  const wf = JSON.parse(await readFile(path.join(packageDir, host.workflow), "utf8")) as comfyui.UiWorkflow;
  const folder = safeName(opts.folder ?? "Motion Library");
  const base = `workflows/${folder}/${safeName(`${manifest.name} ${manifest.version}`)}`;

  // Bindings target the API ids, which the editor keeps as its node ids.
  const uploaded: Record<string, string> = {};
  for (const input of manifest.motion.inputs) {
    const image = opts.images?.[input.id];
    if (!image) continue;
    const bindings = (input.bindings ?? []).filter((b) => b.host === "comfyui");
    if (bindings.length === 0) throw new ConnectorError("binding-failed", `Input "${input.id}" can't be set automatically.`);
    const stored = opts.dryRun ? image.fileName : await client.uploadImage(image.fileName, image.data);
    uploaded[input.id] = stored;
    for (const b of bindings) setWidgetValue(wf, b.node_id, b.input, stored);
  }

  const appliedAt = (opts.now ?? (() => new Date()))().toISOString();
  wf.extra = { ...(wf.extra as object | undefined), [PROVENANCE_KEY]: { package_id: manifest.id, version: manifest.version, applied_at: appliedAt } };
  const body = JSON.stringify(wf);

  if (opts.dryRun) return { status: "dry-run", report, workflowPath: `${base}.json`, inputsToChoose: sampleInputs };

  // Find a free name. Re-applying the same version without new images is a no-op.
  for (let n = 1; n <= 50; n++) {
    const candidate = n === 1 ? `${base}.json` : `${base} (${n}).json`;
    const result = await client.createUserFile(candidate, body);
    if (result === "created") {
      const receipt: ApplyReceipt = {
        packageId: manifest.id,
        version: manifest.version,
        server: client.baseUrl,
        comfyuiVersion: report.server.comfyuiVersion,
        workflowPath: candidate,
        sha256: sha256(body),
        appliedAt,
        uploadedImages: uploaded,
      };
      return { status: "applied", report, workflowPath: candidate, receipt, inputsToChoose: sampleInputs };
    }
    if (Object.keys(uploaded).length === 0 && isSameApplied(await client.readUserFile(candidate), manifest)) {
      return { status: "already-applied", report, workflowPath: candidate, inputsToChoose: sampleInputs };
    }
  }
  throw new ConnectorError("http-error", `Too many copies of ${manifest.name} in your Workflows folder. Remove some and try again.`);
}

function isSameApplied(existing: string | null, m: Manifest): boolean {
  if (!existing) return false;
  try {
    const p = (JSON.parse(existing) as { extra?: Record<string, { package_id?: string; version?: string }> }).extra?.[PROVENANCE_KEY];
    return p?.package_id === m.id && p.version === m.version;
  } catch {
    return false;
  }
}

/**
 * Removes a workflow this app applied, only if the user hasn't changed it since.
 * Uploaded input images are left in place (they may be used elsewhere).
 */
export async function removeApplied(receipt: ApplyReceipt, client: ComfyClient, opts: { force?: boolean } = {}): Promise<"removed" | "already-gone"> {
  const current = await client.readUserFile(receipt.workflowPath);
  if (current === null) return "already-gone";
  if (!opts.force && sha256(current) !== receipt.sha256) {
    throw new ConnectorError(
      "modified",
      `"${receipt.workflowPath.replace(/^workflows\//, "")}" was changed in ComfyUI after it was applied, so it was kept. Delete it in ComfyUI if you no longer need it.`,
    );
  }
  return (await client.deleteUserFile(receipt.workflowPath)) ? "removed" : "already-gone";
}
