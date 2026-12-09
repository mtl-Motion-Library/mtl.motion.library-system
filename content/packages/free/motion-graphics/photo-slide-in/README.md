# Photo Slide-In

A photo drops in from the top onto a dark background, blurred while it moves, lands, then keeps a slow push-in. 1.5 seconds.

**Style reference.** Johnny Harris-style documentary graphics, where archive photos and documents slide in with motion blur instead of cutting in.

**Motion.** 36 frames. The photo sits at 78% of the frame, lands at frame 12 with a cubic ease-out, then pushes in to 81%. 5 instants per frame are averaged for motion blur.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a**, choose your image. Any aspect ratio works; images are centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (36 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shots |
| `ImageScale` | fit inputs to the output size; scale each visible piece to its size on screen |
| `EmptyImage` | the solid background behind the layers |
| `ImageCropV2` | the part of each image that is on screen |
| `ImageCompositeMasked` | place each layer on the frame |
| `ImageBlend` | average instants for motion blur |
| `BatchImagesNode` | collect the frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Photo size | 0.78× | baked into the frame nodes at build time |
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
- The photo is fitted to the frame's 9:16 shape first, so landscape photos are centre-cropped before they shrink.
- No drop shadow or border yet. Those need overlay assets.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image names (`mtl_test_a.png`) will not exist on a fresh ComfyUI; choose your own images.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Needs an MPF 1.1 reader (SDK 0.2.0 or later).
