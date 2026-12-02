import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyPackage,
  ComfyClient,
  ConnectorError,
  inspectInstall,
  normaliseServerUrl,
  preflight,
  ReceiptStore,
  removeApplied,
  setWidgetValue,
  suggestedInstallDirs,
} from "../src/index.js";
import { startFakeComfy, type FakeComfy } from "./fake-comfyui.js";

const PKG = path.resolve(import.meta.dirname, "../../../../content/packages/free/transitions/smooth-zoom-transition");
const png = (s: string) => ({ fileName: `${s}.png`, data: new Uint8Array(Buffer.from(`fake-${s}`)) });
let comfy: FakeComfy;
let client: ComfyClient;
const temps: string[] = [];
const tempDir = async () => {
  const d = await mkdtemp(path.join(tmpdir(), "cml-"));
  temps.push(d);
  return d;
};

beforeAll(async () => {
  comfy = await startFakeComfy();
});
afterAll(() => comfy.close());
beforeEach(() => {
  comfy.files.clear();
  comfy.inputs.clear();
  client = new ComfyClient(comfy.url);
});
afterEach(async () => {
  await Promise.all(temps.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe("server address", () => {
  it("accepts host:port and strips trailing slashes", () => {
    expect(normaliseServerUrl("127.0.0.1:8188")).toBe("http://127.0.0.1:8188");
    expect(normaliseServerUrl("https://comfy.example.test/")).toBe("https://comfy.example.test");
  });
  it.each(["ftp://x", "file:///etc/passwd", "http://user:pw@host", "::::"])("rejects %s", (u) => {
    expect(() => normaliseServerUrl(u)).toThrow(ConnectorError);
  });
  it("explains when nothing is listening", async () => {
    const err = await new ComfyClient("http://127.0.0.1:1").systemStats().catch((e) => e);
    expect(err).toBeInstanceOf(ConnectorError);
    expect(err.code).toBe("unreachable");
    expect(err.message).toMatch(/Check that ComfyUI is running/);
  });
  it("spots servers that are not ComfyUI", async () => {
    const saved = comfy.stats;
    comfy.stats = { hello: "world" };
    await expect(client.systemStats()).rejects.toMatchObject({ code: "not-comfyui" });
    comfy.stats = saved;
  });
});

describe("preflight", () => {
  it("is ready on the tested version", async () => {
    const { report } = await preflight(PKG, client);
    expect(report.ready).toBe(true);
    expect(report.server.comfyuiVersion).toBe("0.47.0");
    expect(report.warnings).toEqual([]);
  });
  it("blocks on an older ComfyUI and warns on an untested one", async () => {
    comfy.stats.system.comfyui_version = "0.40.0";
    const old = await preflight(PKG, client);
    expect(old.report.blockers.map((b) => b.code)).toContain("version-too-old");
    comfy.stats.system.comfyui_version = "0.48.2";
    const newer = await preflight(PKG, client);
    expect(newer.report.ready).toBe(true);
    expect(newer.report.warnings.map((w) => w.code)).toContain("untested-version");
    comfy.stats.system.comfyui_version = "0.47.0";
  });
  it("lists missing nodes before anything is applied", async () => {
    const saved = comfy.objectInfo.ImageCropV2;
    delete comfy.objectInfo.ImageCropV2;
    const result = await applyPackage(PKG, client);
    expect(result.status).toBe("blocked");
    expect(result.report.missingNodes).toEqual([{ classType: "ImageCropV2" }]);
    expect(comfy.files.size).toBe(0);
    comfy.objectInfo.ImageCropV2 = saved;
  });
  it("refuses invalid packages", async () => {
    const dir = path.join(await tempDir(), "smooth-zoom-transition");
    await cp(PKG, dir, { recursive: true });
    await writeFile(path.join(dir, "README.md"), "tampered");
    await expect(preflight(dir, client)).rejects.toMatchObject({ code: "package-invalid" });
  });
});

describe("apply", () => {
  it("saves the workflow into the Workflows folder and binds uploaded images", async () => {
    const r = await applyPackage(PKG, client, { images: { image_a: png("a"), image_b: png("b") } });
    expect(r.status).toBe("applied");
    expect(r.workflowPath).toBe("workflows/Motion Library/Smooth Zoom Transition 0.1.0.json");
    const saved = JSON.parse(comfy.files.get(r.workflowPath!)!);
    const node = (id: number) => saved.nodes.find((n: { id: number }) => n.id === id);
    expect(node(1).widgets_values[0]).toBe("a.png");
    expect(node(3).widgets_values[0]).toBe("b.png");
    expect(saved.extra.mtl_motion).toMatchObject({ package_id: "mtl.smooth-zoom-transition", version: "0.1.0" });
    expect([...comfy.inputs.keys()].sort()).toEqual(["a.png", "b.png"]);
    expect(r.inputsToChoose).toEqual([]);
  });

  it("never overwrites an existing file with the same name", async () => {
    const mine = '{"nodes":[],"note":"my own workflow"}';
    comfy.files.set("workflows/Motion Library/Smooth Zoom Transition 0.1.0.json", mine);
    const r = await applyPackage(PKG, client);
    expect(r.workflowPath).toBe("workflows/Motion Library/Smooth Zoom Transition 0.1.0 (2).json");
    expect(comfy.files.get("workflows/Motion Library/Smooth Zoom Transition 0.1.0.json")).toBe(mine);
  });

  it("does not duplicate on re-apply without new images, but keeps both when images differ", async () => {
    await applyPackage(PKG, client);
    expect((await applyPackage(PKG, client)).status).toBe("already-applied");
    const withImages = await applyPackage(PKG, client, { images: { image_a: png("a") } });
    expect(withImages.status).toBe("applied");
    expect(comfy.files.size).toBe(2);
    expect(withImages.inputsToChoose).toEqual(["image_b"]);
  });

  it("uses ComfyUI's renamed upload when an input name is taken", async () => {
    comfy.inputs.set("a.png", Buffer.from("someone else's"));
    const r = await applyPackage(PKG, client, { images: { image_a: png("a") } });
    expect(r.receipt!.uploadedImages.image_a).toBe("a (1).png");
    expect(comfy.inputs.get("a.png")!.toString()).toBe("someone else's");
  });

  it("dry run changes nothing", async () => {
    const r = await applyPackage(PKG, client, { dryRun: true, images: { image_a: png("a") } });
    expect(r.status).toBe("dry-run");
    expect(comfy.files.size + comfy.inputs.size).toBe(0);
  });

  it("rejects images for inputs the motion doesn't have", async () => {
    await expect(applyPackage(PKG, client, { images: { image_z: png("z") } })).rejects.toMatchObject({ code: "binding-failed" });
  });
});

describe("remove", () => {
  it("removes an unchanged workflow", async () => {
    const r = await applyPackage(PKG, client);
    expect(await removeApplied(r.receipt!, client)).toBe("removed");
    expect(comfy.files.size).toBe(0);
    expect(await removeApplied(r.receipt!, client)).toBe("already-gone");
  });
  it("keeps a workflow the user edited, unless forced", async () => {
    const r = await applyPackage(PKG, client);
    comfy.files.set(r.workflowPath!, comfy.files.get(r.workflowPath!)!.replace("Frame 01", "My frame"));
    await expect(removeApplied(r.receipt!, client)).rejects.toMatchObject({ code: "modified" });
    expect(comfy.files.size).toBe(1);
    expect(await removeApplied(r.receipt!, client, { force: true })).toBe("removed");
  });
});

describe("widget binding", () => {
  it("maps names to widget positions and refuses unknown inputs", () => {
    const wf = {
      nodes: [{ id: 7, type: "X", inputs: [{ name: "image", link: 1 }, { name: "w", link: null, widget: { name: "w" } }, { name: "h", link: null, widget: { name: "h" } }], widgets_values: [1, 2] }],
    };
    setWidgetValue(wf, "7", "h", 99);
    expect(wf.nodes[0]!.widgets_values).toEqual([1, 99]);
    expect(() => setWidgetValue(wf, "7", "image", 0)).toThrow(/no "image" setting/);
    expect(() => setWidgetValue(wf, "8", "h", 0)).toThrow(/no node 8/);
  });
});

describe("receipts", () => {
  it("round-trips and removes entries", async () => {
    const store = new ReceiptStore(await tempDir());
    expect(await store.list()).toEqual([]);
    const { receipt } = await applyPackage(PKG, client);
    await store.add(receipt!);
    expect(await store.list()).toEqual([receipt]);
    await store.remove(receipt!);
    expect(await store.list()).toEqual([]);
  });
});

describe("install detection", () => {
  const mk = async (root: string, files: string[]) => {
    for (const f of files) {
      const p = path.join(root, f);
      if (f.endsWith("/")) await mkdir(p, { recursive: true });
      else {
        await mkdir(path.dirname(p), { recursive: true });
        await writeFile(p, f.endsWith("comfyui_version.py") ? '__version__ = "0.47.0"\n' : "");
      }
    }
  };
  it("recognises portable from either folder", async () => {
    const root = await tempDir();
    await mk(root, ["python_embeded/", "ComfyUI/main.py", "ComfyUI/comfy/", "ComfyUI/comfyui_version.py", "ComfyUI/custom_nodes/some-nodes/", "ComfyUI/custom_nodes/__pycache__/"]);
    for (const pick of [root, path.join(root, "ComfyUI")]) {
      const info = await inspectInstall(pick);
      expect(info.kind).toBe("portable");
      expect(info.version).toBe("0.47.0");
      expect(info.workflowsDir).toBe(path.join(root, "ComfyUI", "user", "default", "workflows"));
      expect(info.customNodes).toEqual(["some-nodes"]);
    }
  });
  it("recognises manual installs, Desktop data folders and unknown folders", async () => {
    const manual = await tempDir();
    await mk(manual, ["main.py", "comfy/", "comfyui_version.py"]);
    expect((await inspectInstall(manual)).kind).toBe("manual");
    const desktop = await tempDir();
    await mk(desktop, ["user/", "models/", "input/"]);
    const d = await inspectInstall(desktop);
    expect(d.kind).toBe("desktop");
    expect(d.notes.join(" ")).toMatch(/not been checked on a real Desktop install/);
    expect((await inspectInstall(await tempDir())).kind).toBe("unknown");
  });
  it("suggests the Desktop base path from its config on Windows, and nothing elsewhere", async () => {
    const appData = await tempDir();
    await mk(appData, ["ComfyUI/"]);
    await writeFile(path.join(appData, "ComfyUI", "config.json"), JSON.stringify({ basePath: "D:\\AI\\ComfyUI" }));
    expect(await suggestedInstallDirs({ APPDATA: appData, USERPROFILE: "C:\\Users\\me" }, "win32")).toEqual(["D:\\AI\\ComfyUI", "C:\\Users\\me\\Documents\\ComfyUI"]);
    expect(await suggestedInstallDirs({}, "linux")).toEqual([]);
  });
});

describe.skipIf(!process.env.COMFYUI_URL)("live ComfyUI (COMFYUI_URL)", () => {
  it("applies, reads back and removes on a real server", async () => {
    const live = new ComfyClient(process.env.COMFYUI_URL!);
    const r = await applyPackage(PKG, live, { folder: `Motion Library test ${Date.now()}`, images: { image_a: png("live-a") } });
    expect(r.status).toBe("applied");
    expect(await live.readUserFile(r.workflowPath!)).toContain("mtl.smooth-zoom-transition");
    expect(await removeApplied(r.receipt!, live)).toBe("removed");
    expect(await live.readUserFile(r.workflowPath!)).toBeNull();
    const fixture = await readFile(path.join(import.meta.dirname, "fixtures/system_stats-0.47.0.json"), "utf8");
    expect(fixture).toContain("comfyui_version");
  });
});
