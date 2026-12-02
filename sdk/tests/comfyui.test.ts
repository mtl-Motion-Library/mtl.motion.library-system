import { describe, expect, it } from "vitest";
import { comfyui } from "../src/index.js";

const api: comfyui.ApiWorkflow = {
  "1": { class_type: "LoadImage", inputs: { image: "a.png" } },
  "2": { class_type: "BatchImagesNode", inputs: { "images.image0": ["1", 0] } },
  "3": { class_type: "SaveAnimatedWEBP", inputs: { images: ["2", 0], filename_prefix: "x", fps: 24, lossless: false, quality: 90, method: "default" } },
};
const ui = {
  version: 0.4,
  nodes: [
    { id: 1, type: "LoadImage", inputs: [], outputs: [{ name: "IMAGE", links: [1] }] },
    { id: 2, type: "PreviewImage", inputs: [{ name: "images", link: 1 }] },
    { id: 3, type: "MarkdownNote" },
  ],
  links: [[1, 1, 0, 2, 0, "IMAGE"]],
};

describe("format detection", () => {
  it("tells UI and API formats apart", () => {
    expect(comfyui.detectWorkflowFormat(api)).toBe("api");
    expect(comfyui.detectWorkflowFormat(ui)).toBe("ui");
    expect(comfyui.detectWorkflowFormat([])).toBe("unknown");
  });
  it("rejects the wrong format for each file", () => {
    expect(comfyui.checkApiWorkflow(ui).issues[0]!.code).toBe("comfyui.api.format");
    expect(comfyui.checkUiWorkflow(api).issues[0]!.code).toBe("comfyui.ui.format");
  });
});

describe("structure", () => {
  it("collects class types, skipping editor-only nodes", () => {
    expect([...comfyui.checkUiWorkflow(ui).classTypes].sort()).toEqual(["LoadImage", "PreviewImage"]);
    expect(comfyui.checkApiWorkflow(api).issues).toEqual([]);
  });
  it("finds dangling links", () => {
    const broken = structuredClone(api);
    broken["3"]!.inputs.images = ["99", 0];
    expect(comfyui.checkApiWorkflow(broken).issues.map((i) => i.code)).toContain("comfyui.api.dangling-link");
    const brokenUi = structuredClone(ui);
    brokenUi.links = [[1, 1, 0, 42, 0, "IMAGE"]];
    expect(comfyui.checkUiWorkflow(brokenUi).issues.map((i) => i.code)).toContain("comfyui.ui.dangling-link");
  });
  it("accepts object-style links (schema 1)", () => {
    const v1 = { ...ui, links: [{ id: 1, origin_id: 1, origin_slot: 0, target_id: 2, target_slot: 0, type: "IMAGE" }] };
    expect(comfyui.checkUiWorkflow(v1).issues).toEqual([]);
  });
});

describe("server check against /object_info", () => {
  const info: comfyui.ObjectInfo = {
    LoadImage: { input: { required: { image: [[]] } } },
    BatchImagesNode: { input: { required: { images: ["COMFY_AUTOGROW_V3", {}] } } },
  };
  it("reports node types the server lacks", () => {
    const r = comfyui.checkAgainstObjectInfo(api, info);
    expect(r.missingNodes).toEqual(["SaveAnimatedWEBP"]);
  });
  it("reports missing required inputs, including autogrow groups", () => {
    const wf = structuredClone(api);
    wf["1"]!.inputs = {};
    wf["2"]!.inputs = {};
    const codes = comfyui.checkAgainstObjectInfo(wf, info).issues.map((i) => i.message);
    expect(codes.some((m) => m.includes('"image"'))).toBe(true);
    expect(codes.some((m) => m.includes('"images.*"'))).toBe(true);
  });
});

describe("versions", () => {
  it("compares dotted versions", () => {
    expect(comfyui.compareVersions("0.47.0", "0.3.10")).toBe(1);
    expect(comfyui.compareVersions("v0.47", "0.47.0")).toBe(0);
    expect(comfyui.isVersionInRange("0.47.1", "0.47.0", "0.48.0")).toBe(true);
    expect(comfyui.isVersionInRange("0.46.9", "0.47.0")).toBe(false);
  });
});
