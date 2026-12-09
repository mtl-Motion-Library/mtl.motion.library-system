# Whip Pan Transition

Clip A whips out to the left as clip B whips in from the right, with an ease-in-out and motion blur. A half-second swipe transition built from core ComfyUI nodes.

**Style reference.** Lifestyle, fashion and travel short-form (the swipe and whip-pan transitions on CapCut's trend lists).

**Motion.** 12 frames. Both shots move together, edge to edge, so there is never a gap. Fastest in the middle, where 5 instants per frame are averaged into a motion-blur smear.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a** and **Input: image_b**, choose your two images. Any aspect ratio works; images are centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (12 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shots |
| `ImageScale` | fit inputs to the output size; scale each visible piece to its size on screen |
| `ImageCropV2` | the part of each image that is on screen |
| `EmptyImage` | the solid background behind the layers |
| `ImageCompositeMasked` | place each layer on the frame |
| `ImageBlend` | average instants for motion blur |
| `BatchImagesNode` | collect the frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Motion blur samples | 5 | baked into the frame nodes at build time |
| Shutter angle | 180° | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- Horizontal only. A vertical whip needs a rebuild with position_y keyframes.
- Motion blur is made from 5 averaged instants, so very fast frames show faint steps rather than a perfectly smooth smear.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image names (`mtl_test_a.png`, `mtl_test_b.png`) will not exist on a fresh ComfyUI; choose your own images.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Needs an MPF 1.1 reader (SDK 0.2.0 or later).
