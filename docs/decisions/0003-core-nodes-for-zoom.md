# ADR 0003: Build the first transition from core nodes only

Date: 2026-12-02 · Status: accepted

## Context
Core ComfyUI 0.47.0 has no zoom or keyframe-animation node. Options:
(a) a first-party custom node; (b) a video model with a camera prompt; (c) one crop + scale node pair per frame.

## Decision
Use (c) for `smooth-zoom-transition`: `ImageCropV2` + `ImageScale` per frame, collected by `BatchImagesNode`
(chained when there are more than 50 frames), saved by `SaveAnimatedWEBP`.

## Why
- Workflow-only is the MVP priority. Nothing to install and no code to review.
- Deterministic and fast (12 s for 24 frames at 1080×1920 on CPU). No GPU or models.
- Exactly matches the motion definition, so the preview and the ComfyUI output agree.

## Trade-offs
- Zoom amount and easing are baked into 24 nodes, so they are not easy to tweak inside ComfyUI.
- The graph is large (54 nodes).
- Deprecated nodes (`ImageCrop`, `ImageBatch`) were avoided in favour of their replacements.

If many packages need editable keyframes inside ComfyUI, revisit with a small first-party custom node (option a).
