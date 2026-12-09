import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPack, type PackManifest, type PackageInfo } from "./pack-check.ts";

const packages = new Map<string, PackageInfo>([
  ["mtl.a", { id: "mtl.a", version: "0.1.0", visibility: "free" }],
  ["mtl.b", { id: "mtl.b", version: "1.2.0", visibility: "free" }],
  ["mtl.p", { id: "mtl.p", version: "0.1.0", visibility: "premium" }],
]);
const pack = (over: Partial<PackManifest> = {}): PackManifest => ({
  pack_format: "1.0",
  id: "mtl.pack.demo",
  name: "Demo",
  version: "0.1.0",
  visibility: "free",
  description: "Demo pack",
  packages: [{ id: "mtl.a", version: "0.1.0" }, { id: "mtl.b", version: "1.2.0" }],
  ...over,
});

test("a free pack of existing free packages is valid", () => {
  assert.deepEqual(checkPack(pack(), "demo", packages), []);
});

test("folder name must match the pack slug", () => {
  assert.match(checkPack(pack(), "other", packages).join(), /folder name/);
});

test("missing packages and version drift are reported", () => {
  const errors = checkPack(pack({ packages: [{ id: "mtl.a", version: "0.2.0" }, { id: "mtl.zzz", version: "0.1.0" }] }), "demo", packages);
  assert.equal(errors.length, 2);
  assert.match(errors.join(), /pins 0.2.0/);
  assert.match(errors.join(), /does not exist/);
});

test("premium packs and premium packages are refused in the public repo", () => {
  assert.match(checkPack(pack({ visibility: "premium" }), "demo", packages).join(), /public repository/);
  assert.match(checkPack(pack({ packages: [{ id: "mtl.p", version: "0.1.0" }] }), "demo", packages).join(), /non-free/);
});

test("duplicates and empty packs are refused", () => {
  assert.match(checkPack(pack({ packages: [{ id: "mtl.a", version: "0.1.0" }, { id: "mtl.a", version: "0.1.0" }] }), "demo", packages).join(), /twice/);
  assert.match(checkPack(pack({ packages: [] }), "demo", packages).join(), /at least one/);
});
