"""Sunlight through the tumbler, photon by photon, onto whatever stands beneath it.
blender -b -P photons.py -- <set> <millions> <seed> <work folder>, any number of seeds, then with 'join' for millions to add them up."""
import glob, math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shared import *  # noqa: E402,F403

SET, MILLIONS, SEED, WORK = sys.argv[sys.argv.index('--') + 1:][:4]
x0, y0, wide, deep = SPILL[SET]
PER = 40  # photons are counted in squares this many to the cm

if MILLIONS == 'join':
    K = np.mean([np.load(p) for p in glob.glob(os.path.join(WORK, f'{SET}-photons-*.npy'))], 0)
    g = np.exp(-np.arange(-3, 4) ** 2 / 1.62)
    for axis in (0, 1):
        K = np.apply_along_axis(lambda v: np.convolve(v, g / g.sum(), 'same'), axis, K)
    edge = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 80, 0, 1)
    K *= (edge(K.shape[0])[:, None] * edge(K.shape[1])[None])[..., None]
    np.save(os.path.join(WORK, SET + '-spill.npy'), K.astype(np.float32))
    sys.exit()

from mathutils import Vector, noise  # noqa: E402

rng = np.random.default_rng(int(SEED))
at = np.array(GLASS[SET])
# How far from the glass wall any point is, seen side on: worked out once, on a grid.
G = .01
R, Z = np.meshgrid(np.arange(0, 5, G), np.arange(-.6, 9.4, G))
Q = np.stack([R, Z], -1).reshape(-1, 2)
best, within, wall = np.full(len(Q), 1e9), np.zeros(len(Q), bool), spline(TUMBLER)
for a, b in zip(wall, np.roll(wall, -1, 0)):
    ab = b - a
    if not (ab ** 2).sum():
        continue
    t = np.clip(((Q - a) @ ab) / (ab ** 2).sum(), 0, 1)
    if a[0] > 1e-6 or b[0] > 1e-6:  # the axis is not a wall
        best = np.minimum(best, ((Q - a - t[:, None] * ab) ** 2).sum(1))
    if ab[1]:
        within ^= ((a[1] > Q[:, 1]) != (b[1] > Q[:, 1])) & (Q[:, 0] < a[0] + (Q[:, 1] - a[1]) / ab[1] * ab[0])
FIELD = (np.sqrt(best) * np.where(within, -1, 1)).reshape(R.shape).astype(np.float32)
NA, NZ = 360, 64
UNEVEN = np.array([[1 + WOBBLE * noise.noise(Vector((math.cos(2 * math.pi * i / NA) * 1.1 + 5, math.sin(2 * math.pi * i / NA) * 1.1, (-.6 + k * 10 / (NZ - 1)) * .12)))
                    for i in range(NA + 1)] for k in range(NZ)], np.float32)
below = os.path.join(WORK, SET + '-height.npy')
GROUND = np.load(below)[::-1, :, 1] * 12 if os.path.exists(below) else np.zeros((2, 2))


def read(T, x, y):
    x, y = np.clip(x, 0, T.shape[1] - 1.001), np.clip(y, 0, T.shape[0] - 1.001)
    i, j = x.astype(np.int32), y.astype(np.int32)
    u, v = x - i, y - j
    return (T[j, i] * (1 - u) + T[j, i + 1] * u) * (1 - v) + (T[j + 1, i] * (1 - u) + T[j + 1, i + 1] * u) * v


def far(p):
    """Distance to the glass; negative inside it."""
    a, r, z = np.arctan2(p[:, 1], p[:, 0]), np.hypot(p[:, 0], p[:, 1]), p[:, 2]
    r = r / read(UNEVEN, (a / (2 * math.pi)) % 1 * NA, (z + .6) / 10 * (NZ - 1))
    m = midwall(z)
    r = r - flute(a, z) * (1 - smooth(m - .08, m + .08, r))
    return read(FIELD, r / G, (z + .6) / G) + np.maximum(np.maximum(r - 4.9, z - 9.3), 0)


def ground(p):
    x, y = p[:, 0] + at[0] - x0, p[:, 1] + at[1] - y0
    on = (x > 0) & (y > 0) & (x < wide) & (y < deep)
    return np.where(on, read(GROUND, x / wide * GROUND.shape[1], y / deep * GROUND.shape[0]), 0)


L = np.array(SUN)
U = np.array([-L[1], L[0], 0]) / np.hypot(L[0], L[1])
V = np.cross(L, U)
half, tall, n = 4.2, 6.6, 1_000_000
count, runs = np.zeros((int(deep * PER), int(wide * PER), 3)), math.ceil(float(MILLIONS))
for _ in range(runs):
    a, b, th, ph = rng.uniform(-half, half, n), rng.uniform(-tall, tall, n), SUN_ANGLE / 2 * np.sqrt(rng.random(n)), rng.random(n) * 2 * math.pi
    d = -L + np.outer(np.tan(th) * np.cos(ph), U) + np.outer(np.tan(th) * np.sin(ph), V)
    d /= np.linalg.norm(d, axis=1)[:, None]
    p = np.array([0, 0, 4.3]) + np.outer(a, U) + np.outer(b, V) - d * 12
    left, touched, inside, alive = np.ones((n, 3)), np.zeros(n, bool), np.zeros(n, bool), np.arange(n)
    for _ in range(460):
        if not len(alive):
            break
        q, e, s, i = p[alive], d[alive], far(p[alive]), inside[alive]
        k = np.nonzero(np.abs(s) < 8e-4)[0]
        if len(k):
            h = 4.5e-2
            g = np.stack([far(q[k] + np.eye(3)[m] * h) - far(q[k] - np.eye(3)[m] * h) for m in range(3)], 1)
            g /= np.linalg.norm(g, axis=1)[:, None] + 1e-12
            c = (e[k] * g).sum(1)
            go = np.where(i[k], c > 0, c < 0)
            k, g, c = k[go], g[go], np.abs(c[go])
            D, was = e[k], i[k]
            N = np.where(was[:, None], -g, g)
            ratio = np.where(was, IOR, 1 / IOR)
            sine = ratio ** 2 * (1 - c ** 2)
            ct = np.sqrt(np.maximum(0, 1 - sine))
            n1, n2 = np.where(was, IOR, 1.), np.where(was, 1., IOR)
            mirror = np.where(sine >= 1, 1, (((n1 * c - n2 * ct) / (n1 * c + n2 * ct)) ** 2 + ((n1 * ct - n2 * c) / (n1 * ct + n2 * c)) ** 2) / 2)
            back = rng.random(len(k)) < mirror
            new = np.where(back[:, None], D + 2 * c[:, None] * N, ratio[:, None] * D + (ratio * c - ct)[:, None] * N)
            ix = alive[k]
            d[ix], inside[ix], touched[ix] = new / np.linalg.norm(new, axis=1)[:, None], np.where(back, was, ~was), True
            e, i = d[alive], inside[alive]
        clear = (np.hypot(q[:, 0], q[:, 1]) > 4.3) & ~i
        drop = np.where(clear, q[:, 2] - ground(q), 9)
        step = np.minimum(np.maximum(np.abs(s) * .8, 1.6e-3), np.maximum(drop * .8, 4e-3))
        p[alive] = q + e * step[:, None]
        left[alive] *= np.exp(-np.outer(np.where(i, step, 0), ABSORB))
        z = p[alive, 2]
        land = (e[:, 2] < 0) & ((z <= 0) | (clear & (drop < 6e-3)))
        ix = alive[land & touched[alive]]
        gx, gy = ((p[ix, 0] + at[0] - x0) * PER).astype(int), ((p[ix, 1] + at[1] - y0) * PER).astype(int)
        ok = (gx >= 0) & (gy >= 0) & (gx < count.shape[1]) & (gy < count.shape[0])
        np.add.at(count, (gy[ok], gx[ok]), left[ix[ok]])
        alive = alive[~(land | (z > 14) | (np.hypot(p[alive, 0], p[alive, 1]) > 30))]
# light on the table, as a share of the sun met square on
np.save(os.path.join(WORK, f'{SET}-photons-{SEED}.npy'), count * (4 * half * tall / (runs * n)) * PER * PER)
