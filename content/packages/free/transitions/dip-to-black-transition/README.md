# Dip to Black

Clip A fades down to black, then clip B fades up from black. One second, for chapter breaks and the passage of time.

**Style reference.** Documentaries, vlogs and video essays use it to mark a new chapter, a time jump or the end of a scene.

**Motion.** 24 frames. A fades out over frames 3-12 (ease in), B fades up over frames 13-22 (ease out), black in the middle.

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
| `EmptyImage` | the solid background behind the layers |
| `SolidMask` | layer opacity |
| `ImageCompositeMasked` | place each layer on the frame |
| `BatchImagesNode` | collect the frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Dip colour | Black | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- Black only for now. A dip to white needs a rebuild with a different background colour.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image names (`mtl_test_a.png`, `mtl_test_b.png`) will not exist on a fresh ComfyUI; choose your own images.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Needs an MPF 1.1 reader (SDK 0.2.0 or later).
