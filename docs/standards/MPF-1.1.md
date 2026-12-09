# Motion Package Format (MPF) 1.1

Status: **draft**, implemented by `@mtl-motion/sdk` 0.2.0. Approved by the product owner on 2026-12-09.
MPF 1.1 is a minor version: every 1.0 package keeps its meaning and stays valid. Read [MPF 1.0](MPF-1.0.md) first;
this page lists only what 1.1 adds.

## 1. Motion definition version 1.1

A definition opts in with `"definition_version": "1.1"`. Definitions that say `"1.0"` are read exactly as before
(scale only, one visible layer per frame) and may not use anything below.

### New layer properties

| Track | Unit | Default when absent | Notes |
|---|---|---|---|
| `scale` | × | 1 | In 1.1 any value > 0 (1.0 hosts expect ≥ 1). Below 1 the layer is smaller than the frame. |
| `position_x` | share of output width | 0 | 0 = centred, -1 = one full frame to the left, 1 = one full frame to the right. |
| `position_y` | share of output height | 0 | 0 = centred, -1 = one full frame up, 1 = one full frame down. |
| `rotation` | degrees, clockwise | 0 | About the layer's centre. |
| `opacity` | 0 – 1 | 1 | 0 = invisible, 1 = opaque. Values outside 0 – 1 are invalid. |

Each track is a keyframe list with the same rules as 1.0 (strictly increasing times, per-segment easing).
Position is measured as a share of the frame, so a definition works at any output resolution.

### Layer stacking

In 1.1 every layer whose `[start, end)` range covers a frame is drawn, in array order: the first layer is at the
bottom, the last on top. Opacity blends a layer over what is below it. Every frame must still be covered by at
least one layer.

### Background

Optional `"background": "#rrggbb"` (default `#000000`) fills the frame behind all layers. It shows where layers
are smaller than the frame, moved off it, or not fully opaque (for example a dip to black).

### Rendering model

A layer's input is first fitted to the output resolution (centre-cropped to the output's aspect ratio), then
scaled about its centre, rotated, moved by its position, and blended with its opacity.

## 2. Manifest rules

A package whose definition is 1.1 must declare `"format_version": "1.1.0"` (or later 1.x) and
`"sdk": { "minimum_version": "0.2.0" }` (or later). The validator reports `motion.definition-version` otherwise.
No manifest fields changed.

## 3. Host support (ComfyUI, workflow-only)

`content/generators/compositor-workflow.ts` builds 1.1 definitions from core nodes only:
`ImageCropV2` + `ImageScale` for the visible part of each layer, `ImageCompositeMasked` to place it,
`SolidMask` for opacity, `EmptyImage` for the background, and `ImageBlend` to average several instants per
frame for motion blur (build parameters `motion_blur_samples` and `shutter_angle`).

**Rotation:** ComfyUI 0.47.0 has no core node that rotates by an arbitrary angle (only 90° steps), so the
workflow-only compositor refuses a non-zero rotation. Spins and rotating shakes need either a vetted custom node
(`support_type: custom-node`, needs approval) or a different host. The format can already describe them.
