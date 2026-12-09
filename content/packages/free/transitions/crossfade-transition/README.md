# Crossfade Transition

A one-second cross-dissolve: clip B fades in over clip A with a sine ease, so the blend starts and ends softly.

**Style reference.** Storytelling, documentary and cinematic edits, where a cut would feel too abrupt.

**Motion.** 24 frames. Clip A holds for 3 frames, the dissolve runs over 18 frames, and clip B holds for the last 3.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a** and **Input: image_b**, choose your two images. Any aspect ratio works; images are centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (24 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shots |
| `ImageScale` | fit inputs to the output size; scale each visible piece to its size on screen |
| `ImageCropV2` | the part of each image that is on screen |
| `SolidMask` | layer opacity |
| `ImageCompositeMasked` | place each layer on the frame |
| `BatchImagesNode` | collect the frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Fade length | 0.75 s | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- A straight linear-light mix. It does not darken or brighten through the middle like some film dissolves.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image names (`mtl_test_a.png`, `mtl_test_b.png`) will not exist on a fresh ComfyUI; choose your own images.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Needs an MPF 1.1 reader (SDK 0.2.0 or later).
