# Smooth Zoom Transition

A 1-second punch-in transition for vertical video (1080 × 1920, 24 fps).
Clip A eases into a 2× centre zoom, the cut lands at peak zoom, and clip B
eases back out to 1×. The speed at the cut hides the edit.

## Use it in ComfyUI

1. Open `comfyui/workflow.json` in ComfyUI (drag it onto the canvas).
2. In **Input: image_a** and **Input: image_b**, choose your two images.
   Any aspect ratio works; each is centre-cropped to 1080 × 1920.
3. Click **Run**. An animated WebP (24 frames) is saved to `output/mtl/`.

Only core ComfyUI nodes are used. Nothing needs to be installed.

| Node | Purpose |
|---|---|
| `LoadImage` | the two input shots |
| `ImageScale` | fit inputs to the output size; scale each cropped frame back up |
| `ImageCropV2` | per-frame centred crop that creates the zoom |
| `BatchImagesNode` | collect the 24 frames |
| `SaveAnimatedWEBP` | write the result |

## Parameters

| Parameter | Default | Where it applies |
|---|---|---|
| Peak zoom | 2.0× | baked into the frame nodes at build time |
| Easing | cubic in / out | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.60.3 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- Peak zoom and easing are baked in. Changing them in ComfyUI means editing 24 crop nodes.
- The default image names (`mtl_test_a.png`, `mtl_test_b.png`) will not exist on a fresh ComfyUI; choose your own images.
- Output is an animated WebP, not MP4. Many editors import WebP poorly; convert with ffmpeg or add a video save node.
- In ComfyUI's classic (non-"Nodes 2.0") canvas, the crop-region widget shows a "Node 2.0 only" label. The x/y/width/height values remain visible and the workflow runs.
- The output is a hard cut with no motion blur.
