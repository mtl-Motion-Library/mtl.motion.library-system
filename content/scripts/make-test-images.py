"""Synthetic, studio-owned test frames: pastel film-like gradients with grain and a target grid."""
import sys, random
from PIL import Image, ImageDraw, ImageFilter
W, H = 1080, 1920
def make(path, top, bottom, accent, seed):
    rnd = random.Random(seed)
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        f = y / (H - 1)
        c = tuple(int(top[i] * (1 - f) + bottom[i] * f) for i in range(3))
        for x in range(W):
            px[x, y] = c
    d = ImageDraw.Draw(img)
    for r in range(80, 900, 120):  # concentric rings make zoom easy to see
        d.ellipse([W/2 - r, H/2 - r, W/2 + r, H/2 + r], outline=accent, width=6)
    d.ellipse([W/2 - 30, H/2 - 30, W/2 + 30, H/2 + 30], fill=accent)
    img = img.filter(ImageFilter.GaussianBlur(1.2))
    px = img.load()
    for y in range(H):
        for x in range(W):
            n = rnd.randint(-10, 10)
            r, g, b = px[x, y]
            px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
    img.save(path)
out = sys.argv[1]
make(f"{out}/mtl_test_a.png", (198, 222, 210), (150, 180, 172), (92, 128, 120), 1)   # cool Fuji greens
make(f"{out}/mtl_test_b.png", (246, 226, 188), (226, 178, 160), (184, 112, 96), 2)  # warm Kodak yellows/reds
