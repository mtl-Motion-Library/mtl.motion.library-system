import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EASINGS, ease, frameCount, parseMotionDefinition, sampleFrames, sampleTrack, SDK_VERSION } from "../src/index.js";

describe("easing", () => {
  it.each(Object.keys(EASINGS) as (keyof typeof EASINGS)[])("%s maps 0→0 and 1→1", (name) => {
    expect(ease(name, 0)).toBeCloseTo(0, 12);
    expect(ease(name, 1)).toBeCloseTo(1, 12);
  });
  it("clamps progress outside [0, 1]", () => {
    expect(ease("easeInCubic", -1)).toBe(0);
    expect(ease("easeInCubic", 2)).toBe(1);
  });
});

describe("timeline and keyframes", () => {
  it("counts frames from seconds and fps", () => {
    expect(frameCount({ duration_seconds: 1, fps: 24 })).toBe(24);
    expect(frameCount({ duration_seconds: 2.5, fps: 30 })).toBe(75);
    expect(() => frameCount({ duration_seconds: 0, fps: 24 })).toThrow();
  });
  it("interpolates with the easing of the segment's end keyframe", () => {
    const track = [{ time: 0, value: 1 }, { time: 1, value: 3, easing: "easeInQuad" as const }];
    expect(sampleTrack(track, 0.5)).toBeCloseTo(1 + 2 * 0.25);
    expect(sampleTrack(track, -1)).toBe(1);
    expect(sampleTrack(track, 5)).toBe(3);
  });
  it("rejects keyframes that are not strictly increasing", () => {
    expect(() => sampleTrack([{ time: 1, value: 0 }, { time: 1, value: 1 }], 0)).toThrow(/strictly increase/);
  });
});

describe("motion definition", () => {
  const def = {
    definition_version: "1.0",
    duration_seconds: 1,
    fps: 24,
    layers: [
      { input: "a", start: 0, end: 0.5, tracks: { scale: [{ time: 0, value: 1 }, { time: 0.5, value: 2, easing: "easeInCubic" }] } },
      { input: "b", start: 0.5, end: 1, tracks: { scale: [{ time: 0.5, value: 2 }, { time: 1, value: 1, easing: "easeOutCubic" }] } },
    ],
  };
  it("samples every frame from the covering layer", () => {
    const frames = sampleFrames(parseMotionDefinition(def));
    expect(frames).toHaveLength(24);
    expect(frames[0]).toMatchObject({ input: "a", scale: 1 });
    expect(frames[12]).toMatchObject({ input: "b", scale: 2 });
    expect(frames[23]!.input).toBe("b");
    // zoom in is monotonic, zoom out is monotonic
    for (let i = 1; i < 12; i++) expect(frames[i]!.scale).toBeGreaterThan(frames[i - 1]!.scale);
    for (let i = 13; i < 24; i++) expect(frames[i]!.scale).toBeLessThan(frames[i - 1]!.scale);
  });
  it("rejects unknown easing and unsupported properties", () => {
    const bad = structuredClone(def);
    (bad.layers[0]!.tracks.scale[1] as { easing: string }).easing = "bounce";
    expect(() => parseMotionDefinition(bad)).toThrow(/unknown easing/);
    const bad2 = structuredClone(def) as { layers: { tracks: Record<string, unknown> }[] };
    bad2.layers[0]!.tracks.rotation = [];
    expect(() => parseMotionDefinition(bad2)).toThrow(/not a supported property/);
  });
  it("keeps 1.0 meaning: rotation needs 1.1, overlapping layers show only the first", () => {
    const bad2 = structuredClone(def) as { layers: { tracks: Record<string, unknown> }[] };
    bad2.layers[0]!.tracks.opacity = [{ time: 0, value: 1 }];
    expect(() => parseMotionDefinition(bad2)).toThrow(/needs 1.1/);
    const overlap = structuredClone(def);
    overlap.layers[0]!.end = 1;
    const frames = sampleFrames(parseMotionDefinition(overlap));
    expect(frames[20]!.layers).toHaveLength(1);
    expect(frames[20]!.input).toBe("a");
  });
  it("1.1 stacks every covering layer bottom first and samples all properties", () => {
    const v11 = {
      definition_version: "1.1",
      duration_seconds: 1,
      fps: 24,
      background: "#101010",
      layers: [
        { input: "a", start: 0, end: 1, tracks: { position_x: [{ time: 0, value: 0 }, { time: 1, value: -1 }] } },
        { input: "b", start: 0.5, end: 1, tracks: { opacity: [{ time: 0.5, value: 0 }, { time: 1, value: 1 }], rotation: [{ time: 0.5, value: 90 }] } },
      ],
    };
    const frames = sampleFrames(parseMotionDefinition(v11));
    expect(frames[0]!.layers).toHaveLength(1);
    expect(frames[0]!.layers[0]).toMatchObject({ input: "a", scale: 1, position_x: 0, position_y: 0, rotation: 0, opacity: 1 });
    expect(frames[18]!.layers.map((l) => l.input)).toEqual(["a", "b"]);
    expect(frames[18]!.layers[0]!.position_x).toBeCloseTo(-0.75);
    expect(frames[18]!.layers[1]!.opacity).toBeCloseTo(0.5);
    expect(frames[18]!.layers[1]!.rotation).toBe(90);
  });
  it("1.1 rejects opacity outside 0..1, non-positive scale and bad background", () => {
    const base = { definition_version: "1.1", duration_seconds: 1, fps: 24 };
    const layer = (tracks: object) => ({ ...base, layers: [{ input: "a", start: 0, end: 1, tracks }] });
    expect(() => parseMotionDefinition(layer({ opacity: [{ time: 0, value: 1.5 }] }))).toThrow(/between 0 and 1/);
    expect(() => parseMotionDefinition(layer({ scale: [{ time: 0, value: 0 }] }))).toThrow(/> 0/);
    expect(() => parseMotionDefinition({ ...layer({}), background: "black" })).toThrow(/rrggbb/);
    expect(() => parseMotionDefinition({ ...layer({}), definition_version: "1.0", background: "#000000" })).toThrow(/needs definition_version/);
  });
  it("reports gaps between layers", () => {
    const gap = structuredClone(def);
    gap.layers[1]!.start = 0.75;
    expect(() => sampleFrames(parseMotionDefinition(gap))).toThrow(/no layer covers/);
  });
});

it("SDK_VERSION matches package.json", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  expect(SDK_VERSION).toBe(pkg.version);
});
