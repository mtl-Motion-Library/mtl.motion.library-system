#!/usr/bin/env node
import { readdir } from "node:fs/promises";
import path from "node:path";
import { MANIFEST_FILENAME } from "./core/manifest.js";
import { updateChecksums } from "./package-tools/checksum.js";
import { validatePackage, type ValidationReport } from "./validator/validate-package.js";
import { SDK_VERSION } from "./version.js";

const USAGE = `mpf ${SDK_VERSION} — Motion Package Format tools

Usage:
  mpf validate <package-dir> [--json]      Validate one package
  mpf validate-all <root-dir> [--json]     Validate every package (dirs with manifest.json) under root
  mpf checksum <package-dir> [--write]     Recompute sha256/size for manifest.files
`;

function print(report: ValidationReport): void {
  const label = report.id ? `${report.id}@${report.version}` : report.packageDir;
  const errors = report.issues.filter((i) => i.level === "error");
  const warnings = report.issues.filter((i) => i.level === "warning");
  console.log(`${report.valid ? "PASS" : "FAIL"}  ${label}  (${errors.length} errors, ${warnings.length} warnings)`);
  for (const i of report.issues) {
    console.log(`  ${i.level === "error" ? "error  " : "warning"} ${i.code}${i.location ? ` [${i.location}]` : ""}: ${i.message}`);
  }
}

async function findPackages(root: string): Promise<string[]> {
  const found: string[] = [];
  const entries = await readdir(root, { withFileTypes: true });
  if (entries.some((e) => e.isFile() && e.name === MANIFEST_FILENAME)) return [root];
  for (const e of entries) {
    if (e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules") found.push(...(await findPackages(path.join(root, e.name))));
  }
  return found;
}

async function main(argv: string[]): Promise<number> {
  const [command, target, ...rest] = argv;
  const json = rest.includes("--json");
  if (!command || !target || command === "--help" || command === "-h") {
    console.log(USAGE);
    return command ? 0 : 2;
  }
  switch (command) {
    case "validate": {
      const report = await validatePackage(path.resolve(target));
      if (json) console.log(JSON.stringify(report, null, 2));
      else print(report);
      return report.valid ? 0 : 1;
    }
    case "validate-all": {
      const dirs = await findPackages(path.resolve(target));
      if (dirs.length === 0) {
        console.error(`no packages found under ${target}`);
        return 1;
      }
      const reports = [];
      for (const d of dirs) reports.push(await validatePackage(d));
      if (json) console.log(JSON.stringify(reports, null, 2));
      else reports.forEach(print);
      const failed = reports.filter((r) => !r.valid).length;
      if (!json) console.log(`\n${reports.length - failed}/${reports.length} packages valid`);
      return failed === 0 ? 0 : 1;
    }
    case "checksum": {
      const { changed } = await updateChecksums(path.resolve(target), rest.includes("--write"));
      if (changed.length === 0) console.log("checksums up to date");
      else console.log(`${rest.includes("--write") ? "updated" : "out of date"}: ${changed.join(", ")}`);
      return 0;
    }
    default:
      console.error(`unknown command "${command}"\n\n${USAGE}`);
      return 2;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
