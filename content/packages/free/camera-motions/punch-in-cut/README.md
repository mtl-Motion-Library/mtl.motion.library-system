# Punch-In Cut

Holds the frame for half a second, then hard-cuts to a 1.15x centre punch-in. The jump-cut zoom talking-head channels use to reset attention without a new camera angle.

**Style reference.** Talking-head and podcast clips (the Hormozi / Ali Abdaal school of short-form editing): a hard cut to a tighter crop on the same shot, used to land a key line.

**Motion.** Frames 1-12 at 1.00x, frames 13-24 at 1.15x. No easing: the change happens on the cut.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a**, choose your image. Any aspect ratio works; it is centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (24 frames, 24 fps) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the input shot |
| `ImageScale` | fit the input to the output size; scale each cropped frame back up |
| `ImageCropV2` | per-frame centred crop that creates the zoom |
| `BatchImagesNode` | collect the 24 frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Punch-in amount | 1.15× | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- On a still image the punch-in reads as a crop change. It works best when the input is a frame grab of a talking-head shot and you cut back to live footage after it.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image name (`mtl_test_a.png`) will not exist on a fresh ComfyUI; choose your own image.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Centre zoom only. The crop cannot follow a subject that is off-centre.
