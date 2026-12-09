"""Builds preview/thumbnail.webp, preview/poster.webp and preview/preview.mp4 from a rendered animated WebP.

Usage: python -I scripts/make-previews.py <rendered.webp> <package-dir> [--hold 12] [--size 540x960]
Needs Pillow and an ffmpeg binary on PATH. Dev tooling only; never shipped inside a package.
"""
import argparse, pathlib, shutil, struct, subprocess, tempfile
from PIL import Image, ImageSequence

ap = argparse.ArgumentParser()
ap.add_argument("render")
ap.add_argument("package")
ap.add_argument("--hold", type=int, default=12, help="frames to hold the first/last frame in the MP4")
ap.add_argument("--size", default="540x960", help="preview video size")
ap.add_argument("--fps", type=int, default=24)
a = ap.parse_args()

frames = [f.convert("RGB").copy() for f in ImageSequence.Iterator(Image.open(a.render))]


def anmf_durations(path):
    """Per-frame durations (ms) from the WebP ANMF chunks. Pillow does not expose them reliably."""
    data, i, out = pathlib.Path(path).read_bytes(), 12, []
    while i + 8 <= len(data):
        tag, size = data[i:i + 4], struct.unpack("<I", data[i + 4:i + 8])[0]
        if tag == b"ANMF":
            out.append(int.from_bytes(data[i + 20:i + 23], "little"))
        i += 8 + size + (size & 1)
    return out


# Encoders merge identical consecutive frames into one frame with a longer duration
# (a held zoom, a hard cut). Expand them back so the preview keeps the real timing.
durations = anmf_durations(a.render)
if len(durations) == len(frames):
    frame_ms = 1000 / a.fps
    frames = [f for f, d in zip(frames, durations) for _ in range(max(1, round(d / frame_ms)))]
print("frames after expanding held frames:", len(frames))
out = pathlib.Path(a.package) / "preview"
out.mkdir(parents=True, exist_ok=True)
w, h = (int(v) for v in a.size.split("x"))

# poster: first frame at full output size; thumbnail: same frame, small
frames[0].save(out / "poster.webp", quality=82, method=6)
frames[0].resize((270, 480), Image.LANCZOS).save(out / "thumbnail.webp", quality=80, method=6)

seq = [frames[0]] * a.hold + frames + [frames[-1]] * a.hold
with tempfile.TemporaryDirectory() as tmp:
    for i, f in enumerate(seq):
        f.resize((w, h), Image.LANCZOS).save(f"{tmp}/{i:04d}.png")
    subprocess.run([
        shutil.which("ffmpeg") or "ffmpeg", "-y", "-loglevel", "error",
        "-framerate", str(a.fps), "-i", f"{tmp}/%04d.png",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-preset", "slow",
        "-movflags", "+faststart", "-an", "-map_metadata", "-1",
        str(out / "preview.mp4"),
    ], check=True)
for p in sorted(out.iterdir()):
    print(p.name, p.stat().st_size)
