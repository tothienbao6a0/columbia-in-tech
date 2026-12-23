"""The cut-out people in black and white, on no background.

From the repo root (macOS, Pillow and numpy):
  swiftc -O src/components/demo4/bake/cut.swift -o /tmp/cut && mkdir -p /tmp/masks
  /tmp/cut /tmp/masks public/people/*.jpg > /tmp/masks/faces.txt
  python3 src/components/demo4/bake/grade.py /tmp/masks
Writes public/demo-4/*.webp and src/components/demo4/faces.json.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageFilter

SIZE = 560
masks = sys.argv[1]
rng = np.random.default_rng(1754)
faces = {}
for line in open(f'{masks}/faces.txt'):
    name, *at = line.split()
    x, y, h = map(float, at)
    photo = Image.open(f'public/people/{name}.jpg').convert('L').resize((SIZE, SIZE), Image.LANCZOS)
    photo = photo.filter(ImageFilter.UnsharpMask(1.6, 60, 2))
    mask = Image.open(f'{masks}/{name}.png').resize((SIZE, SIZE), Image.LANCZOS)
    v = np.asarray(photo, float) / 255
    m = np.asarray(mask, float) / 255
    m = np.clip((m - 0.18) / 0.72, 0, 1)  # pulls the edge in, past the old background's fringe
    inside = v[m > 0.9]
    lo, hi = np.percentile(inside, [1, 99.3])
    # Half way to full contrast, and nothing else: nobody's skin is made lighter or darker to match.
    v = (v + np.clip((v - lo) / max(hi - lo, 0.4), 0, 1)) / 2
    v += rng.normal(0, 0.018, v.shape)  # a little grain, so a soft photo looks printed and not blurred
    rows = (m > 0.5).mean(1)
    floor = 0.985 if rows[-6:].mean() > 0.15 else float(np.nonzero(rows > 0.3)[0].max() / SIZE)
    grey = Image.fromarray(np.uint8(np.clip(v, 0, 1) * 255))
    Image.merge('RGBA', (grey, grey, grey, Image.fromarray(np.uint8(m * 255)))).save(
        f'public/demo-4/{name}.webp', quality=78, alpha_quality=85, method=6)
    faces[name] = [x, y, h, round(floor, 3)]
json.dump(faces, open('src/components/demo4/faces.json', 'w'), separators=(',', ':'))
