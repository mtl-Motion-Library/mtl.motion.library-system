/** Validates every content/packs/<slug>/pack.json against the packages in content/packages. */
import { fileURLToPath } from "node:url";
import { checkAllPacks } from "./pack-check.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const { packs, errors } = await checkAllPacks(`${root}packs`, `${root}packages`);
for (const p of packs) console.log(`${p.id}@${p.version}  ${p.visibility}  ${p.packages.length} packages`);
if (errors.length) {
  for (const e of errors) console.error(`ERROR ${e}`);
  process.exit(1);
}
console.log(`\n${packs.length} packs valid`);
