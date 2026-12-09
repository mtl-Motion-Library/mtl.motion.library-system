# Slow Push-In

A 4-second, 1.00x to 1.12x centre push-in with a sine ease in and out. The Ken Burns move documentary and video-essay channels put on still photos and archive images.

**Style reference.** Documentary and video-essay channels (Johnny Harris, Vox-style explainers): slow, barely noticeable movement on stills so a photo never sits dead on screen.

**Motion.** 96 frames. Sine ease in and out, so the move starts and stops without a jolt and can be cut anywhere.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a**, choose your image. Any aspect ratio works; it is centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (96 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shot |
| `ImageScale` | fit the input to the output size; scale each cropped frame back up |
| `ImageCropV2` | per-frame centred crop that creates the zoom |
| `BatchImagesNode` | collect the 96 frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| End zoom | 1.12× | baked into the frame nodes at build time |
| Easing | sine | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- Push-in only. A drifting pan (the other half of the Ken Burns move) needs position keyframes, which MPF 1.0 motion definitions do not support yet.
- 96 frames make a large workflow (about 200 nodes). It opens and runs, but the canvas is busy.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image name (`mtl_test_a.png`) will not exist on a fresh ComfyUI; choose your own image.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Centre zoom only. The crop cannot follow a subject that is off-centre.
