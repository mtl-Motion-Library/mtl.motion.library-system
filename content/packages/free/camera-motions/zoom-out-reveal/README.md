# Zoom-Out Reveal

Starts tight at 1.8x on the centre of the image and pulls back to the full frame over 1.5 seconds with a cubic ease-out. Used to open a scene or reveal context after a detail.

**Style reference.** Travel, product and vlog intros: start on a detail, then pull out to show where you are. Also common as the first shot of a Reel to make the viewer look for the subject.

**Motion.** 36 frames. Fast at the start, settling gently at 1.00x so the last frame can hold or cut cleanly.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a**, choose your image. Any aspect ratio works; it is centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (36 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shot |
| `ImageScale` | fit the input to the output size; scale each cropped frame back up |
| `ImageCropV2` | per-frame centred crop that creates the zoom |
| `BatchImagesNode` | collect the 36 frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Start zoom | 1.8× | baked into the frame nodes at build time |
| Easing | cubic-out | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- The first frames are an upscaled 1.8x crop, so they are softer than the source. Use a high-resolution input.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image name (`mtl_test_a.png`) will not exist on a fresh ComfyUI; choose your own image.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Centre zoom only. The crop cannot follow a subject that is off-centre.
