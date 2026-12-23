"""Turns a set's renders into what the page loads. python3 pack.py <set> <work folder>"""
import os, sys
import numpy as np
from PIL import Image
from shared import ART

SET, WORK = sys.argv[1:3]
SKY, SUN = np.array([.245, .275, .325]), np.array([.735, .648, .53])  # ../shaders.ts
MOST = {'sky': 2, 'sun': 4}  # ../paint.ts
sky, sun, shape = (np.load(os.path.join(WORK, f'{SET}-{k}.npy')) for k in ('sky', 'sun', 'shape'))
h, w, _ = sky.shape
y, x = np.linspace(0, 1, h)[:, None, None], np.linspace(0, 1, w)[None, :, None]


def share(a):
    """Of what bare linen gets, judged from the four corners."""
    k = w // 60
    c = [p.mean((0, 1)) for p in (a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:])]
    return a / ((c[0] * (1 - x) + c[1] * x) * (1 - y) + (c[2] * (1 - x) + c[3] * x) * y)


def save(name, a, **how):
    path = os.path.join(ART, f'{SET}-{name}.webp')
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')).save(path, method=6, **how)
    print(f'{SET}-{name}', os.path.getsize(path) // 1024, 'KB')


def around(a, n, pick):
    return pick(np.stack([np.roll(a, (i, j), (0, 1)) for i in range(-n, n + 1) for j in range(-n, n + 1)]), 0)


solid = shape[..., :1]
rim = (solid > .02) & (around(solid, 4, np.min) < .5) & (around(shape[..., 2:], 4, np.max) < .02)


def calm(a, bright):
    """The rounded rim of polished metal is finer than the mesh, and sparks. There nothing brighter than `bright` outshines what is round it."""
    return np.where(rim & (a > bright), np.minimum(a, np.maximum(1.2 * around(a, 3, np.median), bright * .5)), a)


sky, sun = calm(share(sky), 1.2), calm(share(sun), 1.05)
save('sky', np.sqrt(sky / MOST['sky']), quality=93)
save('sun', np.sqrt(sun / MOST['sun']), quality=93)
shape[..., 1] = np.where(shape[..., 0] > .5, shape[..., 1] / np.maximum(shape[..., 0], .5), 0)
save('shape', shape, lossless=True)
if SET != 'card':  # the same thing developed, for a page without WebGL
    fade = np.clip(np.minimum(x, 1 - x) / .05, 0, 1) * np.clip(np.minimum(y, 1 - y) / .05, 0, 1)
    c = (1 + (sky - 1) * fade) * SKY + (1 + (sun - 1) * fade) * SUN
    c = np.where(c < .6, c, .6 + .4 * (1 - np.exp(-(c - .6) / .4)))
    c = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    print('bare linen', (c[0, 0] * 255).round())
    save('still', c, quality=74)
