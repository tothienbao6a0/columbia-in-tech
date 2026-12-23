"""The cloth: once folded and ironed, then thrown over a table. Writes its slopes, one repeat of 62 cm, to ../art/cloth.webp."""
import os
import numpy as np
from PIL import Image
from shared import ART

N, T = 1240, 62.
rng = np.random.default_rng(12)
c = np.arange(N) / N * T
X, Y = np.meshgrid(c, c)
near = lambda a: (a + T / 2) % T - T / 2


def rumple(low, high, fall, seed, stretch=1., turn=0.):
    f = np.fft.fftfreq(N, T / N)
    fx, fy = np.meshgrid(f, f)
    u, v = fx * np.cos(turn) + fy * np.sin(turn), -fx * np.sin(turn) + fy * np.cos(turn)
    k = np.sqrt(u * u + (v * stretch) ** 2) + 1e-9
    a = k ** -fall * np.exp(-(low / k) ** 4) * np.exp(-(k / high) ** 2)
    a[0, 0] = 0
    z = np.fft.ifft2(np.fft.fft2(np.random.default_rng(seed).standard_normal((N, N))) * a).real
    return z / z.std()


def fold(d, along, seed, up):
    """A pressed line: the cloth tilts one way up to it and the other way after it, and the edge itself is sharp."""
    r = np.random.default_rng(seed)
    n = sum(r.normal() * np.cos(2 * np.pi * k * along / T + r.uniform(0, 6.28)) / k for k in range(1, 7))
    d = d + n * .045
    q = np.sqrt(d * d + .035 ** 2)
    return up * (1 + .22 * n) * (.115 * np.exp(-q / 1.5) + .16 * np.exp(-q / 6.5))


z = rumple(.016, .07, 1.5, 1) * .115 + rumple(.05, .26, 2., 2, 2.6, .5) * .016
wx, wy = rumple(.02, .07, 2, 5) * 2.2, rumple(.02, .07, 2, 6) * 2.2
for _ in range(54):  # soft creases, mostly the way it was carried
    x, y = rng.uniform(0, T, 2)
    a = rng.choice([.55, 2.2, 1.25], p=[.5, .3, .2]) + rng.normal(0, .3)
    long, wide = rng.uniform(5, 19), rng.uniform(.35, 1.5)
    high = rng.uniform(.016, .052) * wide ** .8 * rng.choice([1, 1, -.7])
    dx, dy = near(X + wx - x), near(Y + wy - y)
    s, t = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
    e = np.clip(1 - (s / long) ** 2, 0, 1)
    t = (t - rng.normal(0, .018) * s * s) / (wide * (.45 + .55 * e))
    z += high * e ** 1.5 * (np.exp(-t * t) - .45 * np.exp(-((t - 1.7) / 1.3) ** 2))
z += fold(near(X - 21), Y, 3, -1) + fold(near(X - 52), Y, 7, 1) + fold(near(Y - 34), X, 4, 1)

step = 2 * T / N
slopes = [(np.roll(z, -1, axis) - np.roll(z, 1, axis)) / step for axis in (1, 0)]
print('steepest', [round(float(np.abs(s).max()), 3) for s in slopes], 'usual', [round(float(np.abs(s).mean()), 3) for s in slopes])
a = np.clip(np.dstack([slopes[0] * 2.5 + .5, slopes[1] * 2.5 + .5, np.full_like(z, .5)]), 0, 1)  # .4 across the range, as ../shaders.ts reads it
image = Image.fromarray((a * 255 + rng.random(a.shape) * .99).astype('uint8')).resize((1024, 1024), Image.LANCZOS)
image.save(os.path.join(ART, 'cloth.webp'), quality=90, method=6)
print('cloth', os.path.getsize(os.path.join(ART, 'cloth.webp')) // 1024, 'KB')
