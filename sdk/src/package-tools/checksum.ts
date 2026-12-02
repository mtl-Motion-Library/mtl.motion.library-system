import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { MANIFEST_FILENAME, type Manifest } from "../core/manifest.js";
import { isSafeRelativePath, sha256 } from "../validator/validate-package.js";

/**
 * Recomputes sha256 and size for every entry in manifest.files.
 * With write=true the manifest is rewritten (2-space JSON, trailing newline).
 */
export async function updateChecksums(packageDir: string, write: boolean): Promise<{ changed: string[]; manifest: Manifest }> {
  const manifestPath = path.join(packageDir, MANIFEST_FILENAME);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Manifest;
  const changed: string[] = [];
  for (const file of manifest.files) {
    if (!isSafeRelativePath(file.path)) throw new Error(`unsafe path in manifest.files: ${file.path}`);
    const data = await readFile(path.join(packageDir, file.path));
    const digest = sha256(data);
    if (file.sha256 !== digest || file.size !== data.length) {
      changed.push(file.path);
      file.sha256 = digest;
      file.size = data.length;
    }
  }
  if (write && changed.length > 0) await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { changed, manifest };
}
