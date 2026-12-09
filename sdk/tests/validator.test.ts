import { cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isSafeRelativePath, updateChecksums, validateManifestSchema, validatePackage, type Manifest } from "../src/index.js";

const FIXTURE = path.resolve(import.meta.dirname, "../../content/packages/free/transitions/smooth-zoom-transition");
const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

/** Copies the reference package, applies a change, and validates the copy. */
async function validateVariant(change?: (dir: string, m: Manifest) => Promise<void> | void, opts = { rechecksum: true }) {
  const root = await mkdtemp(path.join(tmpdir(), "mpf-"));
  temps.push(root);
  const dir = path.join(root, "smooth-zoom-transition");
  await cp(FIXTURE, dir, { recursive: true });
  const m = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8")) as Manifest;
  await change?.(dir, m);
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(m, null, 2));
  if (opts.rechecksum) await updateChecksums(dir, true);
  const report = await validatePackage(dir);
  return { report, codes: report.issues.map((i) => i.code) };
}

const editJson = async (file: string, fn: (v: any) => void) => {
  const v = JSON.parse(await readFile(file, "utf8"));
  fn(v);
  await writeFile(file, JSON.stringify(v));
};

describe("reference package", () => {
  it("passes with no errors or warnings", async () => {
    const report = await validatePackage(FIXTURE);
    expect(report.issues).toEqual([]);
    expect(report.valid).toBe(true);
    expect(report.id).toBe("mtl.smooth-zoom-transition");
  });
});

describe("schema", () => {
  it("rejects unknown fields and bad ids", async () => {
    const m = JSON.parse(await readFile(path.join(FIXTURE, "manifest.json"), "utf8"));
    expect(validateManifestSchema({ ...m, surprise: 1 })[0]!.message).toMatch(/unknown property "surprise"/);
    expect(validateManifestSchema({ ...m, id: "No Publisher" }).length).toBeGreaterThan(0);
    expect(validateManifestSchema({ ...m, version: "1.0" }).length).toBeGreaterThan(0);
  });
  it("requires min/max/step for numeric parameters and bindings for host parameters", async () => {
    const m = JSON.parse(await readFile(path.join(FIXTURE, "manifest.json"), "utf8"));
    const p = structuredClone(m);
    delete p.parameters[0].step;
    expect(validateManifestSchema(p).length).toBeGreaterThan(0);
    const h = structuredClone(m);
    delete h.parameters[2].bindings;
    expect(validateManifestSchema(h).length).toBeGreaterThan(0);
  });
  it("rejects absolute and Windows paths at schema level", async () => {
    const m = JSON.parse(await readFile(path.join(FIXTURE, "manifest.json"), "utf8"));
    expect(validateManifestSchema({ ...m, preview: { thumbnail: "C:\\Users\\me\\t.webp" } }).length).toBeGreaterThan(0);
    expect(validateManifestSchema({ ...m, preview: { thumbnail: "/home/me/t.webp" } }).length).toBeGreaterThan(0);
  });
});

describe("paths", () => {
  it.each([
    ["a/b.json", true],
    ["../x", false],
    ["a/../b", false],
    ["./a", false],
    ["/abs", false],
    ["C:/x", false],
    ["a\\b", false],
    ["a//b", false],
  ])("isSafeRelativePath(%s) = %s", (p, ok) => expect(isSafeRelativePath(p)).toBe(ok));
});

describe("file checks", () => {
  it("flags missing, undeclared and tampered files", async () => {
    const missing = await validateVariant((_, m) => void m.files.push({ path: "assets/ghost.png", role: "asset" }), { rechecksum: false });
    expect(missing.codes).toContain("files.missing");

    const extra = await validateVariant((dir) => writeFile(path.join(dir, "notes.txt"), "hi"));
    expect(extra.codes).toContain("files.undeclared");

    const tampered = await validateVariant(async (dir) => {
      await updateChecksums(dir, true);
      await writeFile(path.join(dir, "README.md"), "changed");
    }, { rechecksum: false });
    expect(tampered.codes).toContain("files.checksum");
  });

  it("flags path traversal in manifest.files", async () => {
    const { codes } = await validateVariant((_, m) => void m.files.push({ path: "../escape.json", role: "other" }), { rechecksum: false });
    expect(codes).toContain("files.unsafe-path");
  });

  it.skipIf(process.platform === "win32")("rejects symlinks", async () => {
    const { codes } = await validateVariant((dir) => symlink("/etc/hostname", path.join(dir, "link")));
    expect(codes).toContain("files.symlink");
  });

  it("rejects executable files in workflow-only packages", async () => {
    const { codes } = await validateVariant(async (dir, m) => {
      await writeFile(path.join(dir, "install.py"), "print('hi')");
      m.files.push({ path: "install.py", role: "other" });
    });
    expect(codes).toContain("security.executable");
  });

  it("finds machine-specific absolute paths inside workflow JSON", async () => {
    const { codes } = await validateVariant((dir) =>
      editJson(path.join(dir, "comfyui/workflow_api.json"), (w) => (w["1"].inputs.image = "C:\\Users\\creator\\Desktop\\a.png")),
    );
    expect(codes).toContain("paths.absolute");
  });

  it("checks that a referenced file has the right role", async () => {
    const { codes } = await validateVariant((_, m) => void (m.preview.thumbnail = "README.md"));
    expect(codes).toContain("paths.role");
  });
});

describe("ComfyUI host checks", () => {
  it("catches swapped UI and API files", async () => {
    const { codes } = await validateVariant((_, m) => {
      const h = m.hosts[0]!;
      [h.workflow, h.workflow_api] = [h.workflow_api!, h.workflow];
      for (const f of m.files) {
        if (f.role === "workflow") f.role = "workflow-api";
        else if (f.role === "workflow-api") f.role = "workflow";
      }
    });
    expect(codes).toContain("comfyui.ui.format");
    expect(codes).toContain("comfyui.api.format");
  });

  it("requires every used node to be declared", async () => {
    const { codes } = await validateVariant((_, m) => {
      m.hosts[0]!.required_nodes = m.hosts[0]!.required_nodes.filter((n) => n.class_type !== "ImageCropV2");
    });
    expect(codes).toContain("hosts.undeclared-node");
  });

  it("forbids custom nodes in workflow-only packages and unapproved custom-node dependencies", async () => {
    const { codes } = await validateVariant((_, m) => {
      m.dependencies.push({ id: "some-nodes", type: "custom-node", name: "Some Nodes", required: true });
      m.hosts[0]!.required_nodes.push({ class_type: "FancyZoom", source: "custom", dependency: "some-nodes" });
    });
    expect(codes).toEqual(expect.arrayContaining(["hosts.workflow-only-custom", "dependencies.unapproved", "dependencies.no-source", "dependencies.unpinned"]));
  });

  it("checks bindings point at real nodes and inputs", async () => {
    const { codes } = await validateVariant((_, m) => {
      m.motion.inputs[0]!.bindings = [{ host: "comfyui", node_id: "999", input: "image" }];
      m.parameters[2]!.bindings = [{ host: "comfyui", node_id: "1", input: "nope" }];
    });
    expect(codes).toEqual(expect.arrayContaining(["hosts.binding-node", "hosts.binding-input"]));
  });

  it("warns when there is no test evidence, and errors when evidence is not declared", async () => {
    const untested = await validateVariant((_, m) => void (m.hosts[0]!.compatibility.tested = []));
    expect(untested.report.valid).toBe(true);
    expect(untested.codes).toContain("hosts.untested");

    const ghost = await validateVariant((_, m) => {
      m.hosts[0]!.compatibility.tested[0]!.evidence = "tests/not-there.json";
    });
    expect(ghost.codes).toContain("paths.undeclared");
  });
});

describe("motion definition checks", () => {
  it("requires the definition to agree with the manifest", async () => {
    const { codes } = await validateVariant((_, m) => void (m.motion.fps = 30));
    expect(codes).toContain("motion.definition-mismatch");
  });
  it("requires layers to use declared inputs", async () => {
    const { codes } = await validateVariant((dir) => editJson(path.join(dir, "motion/definition.json"), (d) => (d.layers[0].input = "image_c")));
    expect(codes).toContain("motion.definition-input");
  });
  it("requires format 1.1.0 and SDK 0.2.0 for 1.1 definitions", async () => {
    const to11 = (dir: string) => editJson(path.join(dir, "motion/definition.json"), (d) => (d.definition_version = "1.1"));
    const old = await validateVariant((dir) => to11(dir));
    expect(old.report.issues.filter((i) => i.code === "motion.definition-version")).toHaveLength(2);
    const ok = await validateVariant(async (dir, m) => {
      await to11(dir);
      m.format_version = "1.1.0";
      m.sdk.minimum_version = "0.2.0";
    });
    expect(ok.codes).not.toContain("motion.definition-version");
    expect(ok.report.valid).toBe(true);
  });
});

describe("parameter semantics", () => {
  it("checks defaults against range and options", async () => {
    const { codes } = await validateVariant((_, m) => {
      m.parameters[0]!.default = 10;
      m.parameters[1]!.default = "bounce";
    });
    expect(codes).toEqual(expect.arrayContaining(["parameters.default-range", "parameters.default-option"]));
  });
});
