import { readFile } from "node:fs/promises";
import path from "node:path";
import { comfyui, validatePackage, type ComfyUIHost, type Manifest } from "@mtl-motion/sdk";
import type { ComfyClient, SystemStats } from "./client.js";
import { ConnectorError } from "./errors.js";

export interface Finding {
  code: string;
  message: string;
}

export interface PreflightReport {
  packageId: string;
  version: string;
  server: { url: string } & SystemStats;
  ready: boolean;
  blockers: Finding[];
  warnings: Finding[];
  missingNodes: { classType: string; providedBy?: string }[];
}

export interface Preflight {
  report: PreflightReport;
  manifest: Manifest;
  host: ComfyUIHost;
}

/**
 * Everything checked before Apply: package validity, ComfyUI version, required nodes and
 * dependencies. Read-only: changes nothing on the server.
 */
export async function preflight(packageDir: string, client: ComfyClient): Promise<Preflight> {
  const validation = await validatePackage(packageDir);
  if (!validation.valid) {
    const errors = validation.issues.filter((i) => i.level === "error");
    throw new ConnectorError("package-invalid", `This package failed validation (${errors.length} problems) and can't be applied.`, errors);
  }
  const manifest = JSON.parse(await readFile(path.join(packageDir, "manifest.json"), "utf8")) as Manifest;
  const host = manifest.hosts.find((h) => h.adapter === "comfyui");
  if (!host) throw new ConnectorError("package-invalid", "This package has no ComfyUI workflow.");

  const blockers: Finding[] = [];
  const warnings: Finding[] = [];
  const stats = await client.systemStats();
  const info = await client.objectInfo();

  // version
  const { min_version: min, max_version: max, tested } = host.compatibility;
  if (comfyui.compareVersions(stats.comfyuiVersion, min) < 0) {
    blockers.push({ code: "version-too-old", message: `Your ComfyUI is ${stats.comfyuiVersion}. This motion needs ${min} or newer. Update ComfyUI, then try again.` });
  } else if (max && comfyui.compareVersions(stats.comfyuiVersion, max) > 0) {
    warnings.push({ code: "version-newer", message: `Your ComfyUI (${stats.comfyuiVersion}) is newer than the newest supported version (${max}). It may still work.` });
  }
  if (!tested.some((t) => comfyui.compareVersions(t.host_version, stats.comfyuiVersion) === 0)) {
    const list = [...new Set(tested.map((t) => t.host_version))].join(", ") || "none yet";
    warnings.push({ code: "untested-version", message: `Not tested on ComfyUI ${stats.comfyuiVersion} yet (tested: ${list}).` });
  }

  // nodes
  const providedBy = new Map(host.required_nodes.map((n) => [n.class_type, n.dependency]));
  let missing: string[];
  if (host.workflow_api) {
    const api = JSON.parse(await readFile(path.join(packageDir, host.workflow_api), "utf8")) as comfyui.ApiWorkflow;
    const check = comfyui.checkAgainstObjectInfo(api, info);
    missing = check.missingNodes;
    for (const i of check.issues.filter((i) => i.code !== "comfyui.server.missing-node")) {
      blockers.push({ code: "node-inputs-changed", message: `A node changed in your ComfyUI version: ${i.message}.` });
    }
  } else {
    missing = host.required_nodes.map((n) => n.class_type).filter((c) => !(c in info));
  }
  const missingNodes = missing.map((classType) => {
    const dep = providedBy.get(classType);
    return dep ? { classType, providedBy: dep } : { classType };
  });
  for (const n of missingNodes) {
    blockers.push({
      code: "missing-node",
      message: n.providedBy
        ? `Missing node "${n.classType}" from ${n.providedBy}. Install it from an approved source, restart ComfyUI, then try again.`
        : `Missing node "${n.classType}". It ships with newer ComfyUI versions; update ComfyUI, then try again.`,
    });
  }

  for (const d of manifest.dependencies.filter((d) => d.type === "model" && d.required)) {
    warnings.push({ code: "model-required", message: `Needs the model "${d.name}". The app can't check model files yet.` });
  }

  return {
    manifest,
    host,
    report: {
      packageId: manifest.id,
      version: manifest.version,
      server: { url: client.baseUrl, ...stats },
      ready: blockers.length === 0,
      blockers,
      warnings,
      missingNodes,
    },
  };
}
