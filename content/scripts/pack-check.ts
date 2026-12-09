/**
 * Pack manifests (content/packs/<slug>/pack.json) group motion packages for sale or download
 * without copying them. A pack only references package ids and exact versions; each motion
 * stays self-contained in its own package folder.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export interface PackManifest {
  pack_format: "1.0";
  id: string;
  name: string;
  version: string;
  visibility: "free" | "premium";
  description: string;
  packages: { id: string; version: string }[];
}

export interface PackageInfo {
  id: string;
  version: string;
  visibility: string;
}

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const PACK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*\.pack\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Returns a list of problems; an empty list means the pack is valid for this (public) repository. */
export function checkPack(pack: PackManifest, folder: string, packages: Map<string, PackageInfo>): string[] {
  const errors: string[] = [];
  const where = `packs/${folder}`;
  if (pack.pack_format !== "1.0") errors.push(`${where}: pack_format must be "1.0"`);
  if (typeof pack.id !== "string" || !PACK_ID.test(pack.id)) {
    errors.push(`${where}: id must look like <publisher>.pack.<slug>`);
  } else if (pack.id.split(".pack.")[1] !== folder) {
    errors.push(`${where}: folder name must equal the slug after ".pack." (${pack.id})`);
  }
  if (typeof pack.name !== "string" || pack.name.trim() === "") errors.push(`${where}: name is required`);
  if (typeof pack.description !== "string" || pack.description.trim() === "") errors.push(`${where}: description is required`);
  if (typeof pack.version !== "string" || !SEMVER.test(pack.version)) errors.push(`${where}: version must be SemVer`);
  if (pack.visibility === "premium") {
    errors.push(`${where}: premium packs must not be stored in this public repository`);
  } else if (pack.visibility !== "free") {
    errors.push(`${where}: visibility must be "free" or "premium"`);
  }
  if (!Array.isArray(pack.packages) || pack.packages.length === 0) {
    errors.push(`${where}: packages must list at least one package`);
    return errors;
  }
  const seen = new Set<string>();
  for (const ref of pack.packages) {
    if (seen.has(ref.id)) errors.push(`${where}: ${ref.id} is listed twice`);
    seen.add(ref.id);
    const pkg = packages.get(ref.id);
    if (!pkg) {
      errors.push(`${where}: ${ref.id} does not exist in content/packages`);
      continue;
    }
    if (pkg.version !== ref.version) errors.push(`${where}: ${ref.id} is ${pkg.version}, pack pins ${ref.version}`);
    if (pack.visibility === "free" && pkg.visibility !== "free") errors.push(`${where}: free pack includes non-free ${ref.id}`);
  }
  if (pack.id && pack.id.split(".")[0] !== pack.packages[0]?.id.split(".")[0]) {
    errors.push(`${where}: pack publisher must match its packages' publisher`);
  }
  return errors;
}

async function findManifests(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await findManifests(full)));
    else if (entry.name === "manifest.json") out.push(full);
  }
  return out;
}

export async function loadPackages(packagesDir: string): Promise<Map<string, PackageInfo>> {
  const map = new Map<string, PackageInfo>();
  for (const file of await findManifests(packagesDir)) {
    const m = JSON.parse(await readFile(file, "utf8")) as PackageInfo;
    map.set(m.id, { id: m.id, version: m.version, visibility: m.visibility });
  }
  return map;
}

export async function checkAllPacks(packsDir: string, packagesDir: string): Promise<{ packs: PackManifest[]; errors: string[] }> {
  const packages = await loadPackages(packagesDir);
  const packs: PackManifest[] = [];
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const entry of await readdir(packsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = await readdir(path.join(packsDir, entry.name));
    const extra = files.filter((f) => f !== "pack.json" && f !== "README.md");
    if (extra.length) errors.push(`packs/${entry.name}: only pack.json and README.md belong here, found ${extra.join(", ")}`);
    let pack: PackManifest;
    try {
      pack = JSON.parse(await readFile(path.join(packsDir, entry.name, "pack.json"), "utf8")) as PackManifest;
    } catch (e) {
      errors.push(`packs/${entry.name}: cannot read pack.json (${(e as Error).message})`);
      continue;
    }
    if (ids.has(pack.id)) errors.push(`packs/${entry.name}: duplicate pack id ${pack.id}`);
    ids.add(pack.id);
    errors.push(...checkPack(pack, entry.name, packages));
    packs.push(pack);
  }
  return { packs, errors };
}
