#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import path from "node:path";
import { applyPackage, removeApplied, type InputImage } from "./apply.js";
import { ComfyClient } from "./client.js";
import { inspectInstall, suggestedInstallDirs } from "./detection.js";
import { ConnectorError } from "./errors.js";
import { preflight, type PreflightReport } from "./preflight.js";
import { ReceiptStore } from "./receipts.js";

const USAGE = `cml — Creative Motion Library command line (ComfyUI connector)

  cml connect <url>                               Test a ComfyUI address
  cml inspect [folder]                            Identify a ComfyUI install (no folder: list suggestions)
  cml check <package-dir> --server <url>          Preflight: version, nodes, dependencies
  cml apply <package-dir> --server <url> [--image <input>=<file>]... [--dry-run] [--folder <name>]
  cml applied                                     List workflows this tool applied
  cml remove <workflow-path> [--force]            Remove an applied workflow if it is unchanged

Nothing is installed, overwritten or restarted without you doing it.`;

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const many = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]!] : []));

function printReport(r: PreflightReport) {
  console.log(`${r.packageId}@${r.version} → ComfyUI ${r.server.comfyuiVersion} at ${r.server.url} (${r.server.os}, ${r.server.devices.map((d) => d.type).join("/") || "?"})`);
  for (const b of r.blockers) console.log(`  ✗ ${b.message}`);
  for (const w of r.warnings) console.log(`  ! ${w.message}`);
  if (r.ready) console.log("  ✓ Ready to apply");
}

async function main(): Promise<number> {
  const [cmd, target] = args;
  switch (cmd) {
    case "connect": {
      if (!target) break;
      const s = await new ComfyClient(target).systemStats();
      console.log(`Connected: ComfyUI ${s.comfyuiVersion} on ${s.os}, Python ${s.pythonVersion}, PyTorch ${s.pytorchVersion}`);
      for (const d of s.devices) console.log(`  device: ${d.name} (${d.type})`);
      return 0;
    }
    case "inspect": {
      const dirs = target ? [target] : await suggestedInstallDirs();
      if (dirs.length === 0) console.log("No suggestions on this system. Run: cml inspect <folder>");
      for (const d of dirs) {
        const info = await inspectInstall(d);
        console.log(`${info.selected}: ${info.kind}${info.version ? ` ${info.version}` : ""}`);
        if (info.workflowsDir) console.log(`  workflows: ${info.workflowsDir}`);
        if (info.customNodes.length) console.log(`  custom nodes: ${info.customNodes.join(", ")}`);
        for (const n of info.notes) console.log(`  note: ${n}`);
      }
      return 0;
    }
    case "check": {
      const server = opt("--server");
      if (!target || !server) break;
      const { report } = await preflight(path.resolve(target), new ComfyClient(server));
      printReport(report);
      return report.ready ? 0 : 1;
    }
    case "apply": {
      const server = opt("--server");
      if (!target || !server) break;
      const images: Record<string, InputImage> = {};
      for (const spec of many("--image")) {
        const eq = spec.indexOf("=");
        if (eq < 1) throw new ConnectorError("binding-failed", `Use --image <input>=<file>, got "${spec}".`);
        const file = spec.slice(eq + 1);
        images[spec.slice(0, eq)] = { fileName: path.basename(file), data: await readFile(file) };
      }
      const folder = opt("--folder");
      const result = await applyPackage(path.resolve(target), new ComfyClient(server, { timeoutMs: 60_000 }), {
        images,
        dryRun: args.includes("--dry-run"),
        ...(folder !== undefined && { folder }),
      });
      printReport(result.report);
      if (result.status === "blocked") {
        console.log("\nNot applied. Fix the items marked ✗ and try again.");
        return 1;
      }
      const where = result.workflowPath?.replace(/^workflows\//, "");
      if (result.status === "dry-run") console.log(`\nDry run: would save "${where}". Nothing was changed.`);
      if (result.status === "already-applied") console.log(`\nAlready in your Workflows: "${where}". Nothing was changed.`);
      if (result.status === "applied") {
        await new ReceiptStore().add(result.receipt!);
        console.log(`\nApplied. In ComfyUI open Workflows → "${where}".`);
        for (const [id, name] of Object.entries(result.receipt!.uploadedImages)) console.log(`  ${id} → ${name}`);
      }
      if (result.status !== "already-applied" && result.inputsToChoose.length) console.log(`  Choose images for: ${result.inputsToChoose.join(", ")} (sample names are set).`);
      return 0;
    }
    case "applied": {
      const list = await new ReceiptStore().list();
      if (list.length === 0) console.log("Nothing applied yet.");
      for (const r of list) console.log(`${r.workflowPath}  ${r.packageId}@${r.version}  ${r.server}  ${r.appliedAt}`);
      return 0;
    }
    case "remove": {
      if (!target) break;
      const store = new ReceiptStore();
      const receipt = (await store.list()).find((r) => r.workflowPath === target || r.workflowPath === `workflows/${target}`);
      if (!receipt) throw new ConnectorError("not-found", `No applied workflow "${target}". Run "cml applied" to list them.`);
      const outcome = await removeApplied(receipt, new ComfyClient(receipt.server), { force: args.includes("--force") });
      await store.remove(receipt);
      console.log(outcome === "removed" ? `Removed "${receipt.workflowPath}".` : `"${receipt.workflowPath}" was already gone.`);
      return 0;
    }
  }
  console.log(USAGE);
  return cmd ? 2 : 0;
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    if (e instanceof ConnectorError) {
      console.error(`Error: ${e.message}`);
      if (e.code === "package-invalid" && Array.isArray(e.detail)) {
        for (const i of e.detail as { code: string; message: string }[]) console.error(`  ${i.code}: ${i.message}`);
      }
    } else console.error(e);
    process.exit(1);
  },
);
