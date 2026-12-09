# Beat Bump

Two quick zoom bumps, one per beat at 120 BPM: snaps to 1.08x on the beat and eases back to 1.00x. Loops cleanly for beat-synced edits.

**Style reference.** Beat-synced Reels and TikTok montages (the trend CapCut lists as beat-synced transitions): a small scale hit on each kick drum.

**Motion.** Bumps on frames 1 and 13, each settling by frame 10 / 22 and holding until the next beat. It ends at 1.00x, so it loops straight into the next bump.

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
| Bump amount | 1.08× | baked into the frame nodes at build time |
| Tempo | 120 BPM | baked into the frame nodes at build time |
| WebP quality | 90 | `Save animated WebP` node, editable in ComfyUI |

## Tested

| ComfyUI | Frontend | OS | Device | Result |
|---|---|---|---|---|
| 0.47.0 | 1.59.15 | Linux | CPU | pass: API run, and run queued from the editor |

Evidence: `tests/comfyui-0.47.0-cpu.json`.

## Known limitations

- **Not yet tested on Windows, ComfyUI Desktop or ComfyUI Portable.** Only a Linux CPU run so far.
- Fixed at 120 BPM. Other tempos need a rebuild with new keyframe times.
- No motion blur on the bump.
- Build-time parameters are baked in. Changing them means rebuilding with `content/generators/package-workflow.ts`.
- The default image name (`mtl_test_a.png`) will not exist on a fresh ComfyUI; choose your own image.
- Output is an animated WebP, not MP4. Convert with ffmpeg or add a video save node.
- Centre zoom only. The crop cannot follow a subject that is off-centre.
