"""The Earth's face and its cities' lights, as pictures for earth.py: out/earth-day.png, out/earth-land.png and out/earth-night.png. land.json is Natural Earth's coast (public domain)."""
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'out'); r = np.random.default_rng(8)
W, H = 16384, 8192
px = lambda lon, lat, w=W: ((lon + 180) / 360 * w, (90 - lat) / 180 * w / 2)
land = Image.new('L', (W, H), 0); d = ImageDraw.Draw(land)
for solid in (1, 0):
    for ring in json.load(open(os.path.join(here, 'land.json'))):
        if ring[0] != solid: continue
        lats = ring[2::2]; lons = np.degrees(np.unwrap(np.radians(ring[1::2])))  # on across the date line, not back round the world
        for shift in (-360, 0, 360):
            if lons.max() + shift > -180 and lons.min() + shift < 180: d.polygon([px(*q) for q in zip(lons + shift, lats)], fill=255 * solid)


def round_(q, times=4):
    """The same shore with its corners worn off."""
    for _ in range(times): q = [((a[0] * k + b[0] * (4 - k)) / 4, (a[1] * k + b[1] * (4 - k)) / 4) for a, b in zip(q, q[1:] + q[:1]) for k in (3, 1)]
    return q


# what 1:50m leaves out and everybody would miss: the Bay, and the lakes
for lakes in ([(-122.52, 37.81), (-122.44, 37.90), (-122.30, 37.93), (-122.15, 37.70), (-121.98, 37.47), (-122.10, 37.47), (-122.24, 37.62), (-122.38, 37.72), (-122.40, 37.80)],
              [(-92.1, 46.7), (-90.8, 46.95), (-88.4, 47.4), (-87.6, 46.5), (-85, 46.75), (-84.6, 46.5), (-84.8, 47.4), (-86.3, 48.7), (-88.6, 48.4), (-90, 47.7)],
              [(-87.9, 42), (-87.5, 41.65), (-86.8, 41.8), (-86.2, 42.7), (-86.5, 43.8), (-85.5, 45), (-85, 45.8), (-86.5, 45.9), (-87.7, 44.7), (-87.8, 43)],
              [(-84.6, 45.7), (-83.4, 45.1), (-83.4, 44.2), (-83.9, 43.7), (-82.9, 44), (-82.4, 43), (-81.7, 43.4), (-81.4, 45), (-80.2, 44.6), (-80.8, 45.8), (-83.5, 46.1)],
              [(-83.3, 41.8), (-82.6, 41.5), (-81.6, 41.55), (-79, 42.75), (-80.2, 42.7), (-81.3, 42.6), (-82.6, 42)],
              [(-79.7, 43.3), (-78.8, 43.35), (-76.6, 43.55), (-76.3, 44.1), (-77.6, 44), (-79.3, 43.75)]): d.polygon([px(*q) for q in round_(lakes)], fill=0)
land.save(f'{out}/earth-land.png')
# ---- by day: forest to the east, dry to the west, tundra and ice to the north, all broken up
w, h = 8192, 4096
def noise(scale, seed, octaves=6):
    q = np.random.default_rng(seed); a = np.zeros((h, w), np.float32); amp = 1
    for o in range(octaves):
        n = max(2, int(scale * 2 ** o)); g = q.random((n // 2 + 1, n), np.float32); a += amp * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC)); amp *= .55
    a -= a.min(); return a / a.max()
lon = np.linspace(-180, 180, w)[None]; lat = np.linspace(90, -90, h)[:, None]; n1, n2 = noise(60, 1), noise(260, 2, 5)
dry = np.clip((-97 - lon + (n1 - .5) * 16) / 9, 0, 1) * np.clip((52 - lat) / 8, 0, 1) * np.clip((lat - 14) / 8, 0, 1); cold = np.clip((lat - 53 + (n1 - .5) * 14) / 12, 0, 1); ice = np.clip((lat - 66 + (n1 - .5) * 10) / 6, 0, 1)
peaks = np.clip(1 - np.abs(lon + 111 + (lat - 40) * .35) / 9, 0, 1) * np.clip((n2 - .56) * 6, 0, 1) * np.clip((lat - 33) / 6, 0, 1)
mix = lambda a, b, k: a + (np.array(b, np.float32) - a) * k[..., None]
c = np.zeros((h, w, 3), np.float32) + np.array((.085, .125, .05)); c = mix(c, (.16, .17, .075), np.clip((n1 - .45) * 3, 0, 1)); c = mix(c, (.36, .265, .165), dry); c = mix(c, (.21, .20, .14), cold); c = mix(c, (.80, .84, .88), np.maximum(ice, peaks * .45)); c *= (.72 + .56 * n2)[..., None]
Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{out}/earth-day.png')
# ---- by night: where people are, and the roads between them
CITY = '''-74.0 40.7 20;-73.6 40.75 7;-74.2 40.75 7;-118.25 34.05 13;-117.8 33.8 7;-87.65 41.85 9.5;-95.4 29.76 7;-96.8 32.8 7.6;-75.16 39.95 6.2;-77.03 38.9 6;-76.6 39.3 3.4;-80.2 25.8 5.5;-80.15 26.4 3;-84.4 33.75 6.2;-71.06 42.36 5;-122.42 37.77 6;-122.2 37.8 4;-121.9 37.33 5;-112.07 33.45 4.8;-83.05 42.33 4.3;-122.33 47.6 4;-93.27 44.98 3.7;-117.16 32.72 3.3;-82.46 27.95 3;-104.99 39.74 3.1;-90.2 38.63 2.8;-81.38 28.54 2.6;-80.84 35.23 2.6;-98.5 29.42 2.5;-122.68 45.52 2.4;-121.49 38.58 2.4;-79.99 40.44 2.3;-97.74 30.27 2.3;-115.14 36.17 2.6;-84.5 39.1 2.2;-94.58 39.1 2.2;-83 39.96 2.2;-86.16 39.77 2.1;-81.69 41.5 2.1;-86.78 36.16 2;-76.29 36.85 1.8;-71.4 41.82 1.6;-87.9 43.04 1.6;-81.66 30.33 1.6;-78.64 35.78 1.8;-90.05 35.15 1.5;-97.5 35.47 1.5;-77.44 37.54 1.4;-90.07 29.95 1.4;-85.76 38.25 1.3;-111.9 40.76 1.7;-72.68 41.76 1.4;-78.88 42.89 1.2;-86.8 33.52 1.2;-119.77 36.75 1.1;-73.75 42.65 .9;-106.65 35.08 1;-110.97 32.22 1.1;-95.99 36.15 1.1;-119.02 35.37 .8;-95.94 41.26 1;-106.49 31.76 1.3;-93.62 41.59 .8;-116.2 43.62 .8;-117.43 47.66 .7;-77.61 43.16 .9;-79.79 36.07 1.1;-82.4 34.85 1;-81.03 34 .8;-79.93 32.78 .8;-88.04 30.69 .6;-92.29 34.75 .8;-97.34 37.69 .7;-96.7 40.8 .5;-101.86 33.58 .4;-79.38 43.65 5.4;-73.57 45.5 3.8;-75.7 45.42 1.3;-123.1 49.25 2.6;-114.07 51.05 1.6;-113.49 53.54 1.5;-97.14 49.9 1;-71.2 46.8 .9;-99.13 19.43 9;-103.35 20.67 3.6;-100.3 25.67 3.4;-117.03 32.52 1.5;-98.2 19.04 1.8;-82.37 23.13 1.6;-66.1 18.45 1.4;-69.93 18.48 1.6;-90.5 14.6 1.6;-86.6 21.1 .7;-89.6 20.97 .9;-110.3 24.15 .4;-106.4 23.2 .5;-111 29.07 .7;-106.1 28.63 .8;-104.8 38.83 .7;-105.0 40.58 .5;-108.5 45.78 .3;-112 46.6 .2;-100.35 46.8 .2;-96.79 46.88 .3;-96.73 43.55 .3;-72.58 42.1 .8;-70.26 43.66 .5;-71.46 42.99 .5;-76.88 40.27 .8;-75.49 40.6 .9;-82.55 27.4 .8;-81.87 26.64 .8;-84.28 30.44 .5;-83.92 35.96 .9;-85.31 35.05 .6;-86.59 34.73 .6;-90.18 32.3 .6;-91.15 30.45 .8;-93.75 32.5 .5;-97.4 27.8 .5;-99.5 27.5 .4;-98.23 26.2 .9;-85.67 42.96 1;-84.19 39.76 .9;-83.55 41.66 .7;-85.14 41.08 .5;-89.4 43.07 .6;-89.64 39.8 .3;-94.2 36.1 .5;-119.8 39.53 .5;-122.88 42.33 .25;-123.09 44.05 .4;-120.66 35.28 .25;-119.7 34.42 .4;-121.89 36.6 .3;-121.29 37.96 .7;-122.71 38.44 .5;-124.16 40.8 .12;-122.39 40.59 .25'''
city = np.array([[float(q) for q in s.split()] for s in CITY.split(';')]); light = np.zeros((H, W), np.float32); mask = np.asarray(land) > 0
def splat(lon_, lat_, power):
    x, y = px(np.asarray(lon_), np.asarray(lat_)); x, y = np.round(x).astype(int) % W, np.clip(np.round(y).astype(int), 0, H - 1); ok = mask[y, x]; np.add.at(light, (y[ok], x[ok]), np.broadcast_to(power, x.shape)[ok])
for x, y, s in city:
    n = int(620 * s); a, q = r.uniform(0, 6.283, n), np.abs(r.normal(0, 1, n)) ** 1.5 * .115 * s ** .52; arms = np.round(a / (math.pi / 4)) * math.pi / 4; a = np.where(r.random(n) < .35, arms + r.normal(0, .05, n), a); splat(x + q * np.cos(a) / math.cos(math.radians(y)), y + q * np.sin(a), r.uniform(.2, 1, n) * (.5 + .06 * s))
for i, (x, y, s) in enumerate(city):  # the interstates
    d_ = np.hypot((city[:, 0] - x) * math.cos(math.radians(y)), city[:, 1] - y); near = [j for j in np.argsort(d_)[1:5] if d_[j] < 9 and j > i or d_[j] < 4]
    for j in near:
        n = int(d_[j] * 60); u = np.sort(r.random(n)); wob = .12 * np.sin(u * 9 + i) * np.sin(u * math.pi); splat(x + (city[j, 0] - x) * u + wob, y + (city[j, 1] - y) * u + wob, r.uniform(.02, .2, n) * r.choice([.2, 1, 3], n, p=[.7, .22, .08]))
n = 60000; tx, ty = r.uniform(-125, -67, n), r.uniform(25.5, 49, n); keep = r.random(n) < np.where(tx > -97, .62, np.where(tx < -117, .22, .07)); splat(tx[keep], ty[keep], r.random(keep.sum()) ** 4 * 1.3)
part = (slice(900, 4800), slice(1400, 6600))  # only this side of the world is seen at night
def g(s):
    a = light[part]; k = np.exp(-.5 * (np.arange(-int(3 * s) - 1, int(3 * s) + 2) / s) ** 2); k /= k.sum()
    for axis in (0, 1): a = sum(w_ * np.roll(a, j - len(k) // 2, axis) for j, w_ in enumerate(k))
    return a
glow = light * .55; round_it = g(1.1) * 1.6 + g(4) * .9 + g(14) * .45
round_it[:60] = round_it[-60:] = 0; glow[part] += round_it  # np.roll brings the far edge round to the near one
Image.fromarray((np.clip(1 - np.exp(-glow * .7), 0, 1) * 255).astype(np.uint8)).save(f'{out}/earth-night.png')
