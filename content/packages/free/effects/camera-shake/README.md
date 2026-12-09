# Camera Shake

A short impact shake that hits hard and dies away over 0.75 seconds. The image is pushed in 1.08x so the edges never show.

**Style reference.** Hype edits, reveals and impact moments (bass drops, punchlines, a product landing on the table).

**Motion.** 18 frames. Offsets up to 2% of the frame width, decaying to zero, on slightly different horizontal and vertical rhythms. 3 instants per frame are averaged for motion blur.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a**, choose your image. Any aspect ratio works; images are centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (18 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shots |
| `ImageScale` | fit inputs to the output size; scale each visible piece to its size on screen |
| `ImageCropV2` | the part of each image that is on screen |
| `ImageBlend` | average instants for motion blur |
| `BatchImagesNode` | collect the frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Intensity | 0.022 | baked into the frame nodes at build time |
| Motion blur samples | 3 | baked into the frame nodes at build time |
| Shutter angle | 180° | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- Translation only. Real handheld shake also has a little rotation, which needs a custom node (see the MPF 1.1 notes).
- The 1.08x push-in softens the image slightly.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image names (`mtl_test_a.png`) will not exist on a fresh ComfyUI; choose your own images.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Needs an MPF 1.1 reader (SDK 0.2.0 or later).
