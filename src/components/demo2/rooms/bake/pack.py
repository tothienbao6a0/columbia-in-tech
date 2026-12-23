"""python3 pack.py <baked dir> <public dir> <atlas.json> room[*]=kind ...   (* = full size, for the grand windows)

Packs a room's walls and cards into one square, and writes three pictures: lamp light with coverage (avif), sky light
(small grey avif) and depth (small lossless webp: red front, green back; green below red is empty)."""
import sys, json, math, os
import numpy as np
from PIL import Image
BAKED, HOME, OUT = sys.argv[1:4]; PUB = HOME + '/.new'; os.makedirs(PUB, exist_ok=True)   # all or nothing: moved into place at the end
import hashlib
LUMA, VIVID = (.25, .6, .15), 1.7; LIT, SKY = 3.0, .30; G = 8; LAYER = 2048
if os.environ.get('Q'): QL, QS = map(int, os.environ['Q'].split(','))
else: QL, QS = 80, 50
enc = lambda x, r: np.clip(x / r, 0, 1) ** (1 / 2.2)

def resize(a, w, h):
    if a.ndim == 2: a = a[..., None]
    return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((w, h), Image.LANCZOS if w < a.shape[1] else Image.BICUBIC)) for i in range(a.shape[2])], -1)

def bleed(c, a, n=40):
    """push colour outwards past the edge, so a filtered edge never picks up black"""
    c = c.copy(); m = (a > .5).astype(np.float32); c = np.where(a[..., None] > .02, c / np.maximum(a, .02)[..., None], 0); c *= m[..., None]
    for _ in range(n):
        s = sum(np.roll(m, d, ax) for d in (1, -1) for ax in (0, 1)); t = sum(np.roll(c * m[..., None], d, ax) for d in (1, -1) for ax in (0, 1)); g = (m == 0) & (s > 0)
        if not g.any(): break
        c[g] = t[g] / s[g][:, None]; m[g] = 1
    if (m == 0).any() and (m > 0).any(): c[m == 0] = c[m > 0].mean(0)
    return c

def lift(c, r):
    """the wall under a lamp's foot or behind a book's edge bakes to pure black, and shows as a hole when the ray slips past the card: give it a shaded version of what is around it"""
    r = max(1, int(r))
    def blur(q):
        for ax in (0, 1): t = np.cumsum(np.pad(q, [(r + 1, r) if a == ax else (0, 0) for a in range(3)], mode='edge'), ax, dtype=np.float64); n = q.shape[ax]; q = (np.take(t, np.arange(n) + 2 * r + 1, ax) - np.take(t, np.arange(n), ax)) / (2 * r + 1)
        return q
    y = c.mean(-1, keepdims=True); m = (y > .22 * blur(blur(y))).astype(np.float32); w = blur(blur(m)); return np.where(m > 0, c, np.maximum(c, blur(blur(c * m)) / np.maximum(w, .02) * .42 * np.clip(w * 2.5, 0, 1)))

def shelfpack(items, SW, SH, k):
    """rows of falling height; returns places or None"""
    out = {}; x = y = G; row = 0
    for n, w, h in sorted(((n, max(2, round(w * k)), max(2, round(h * k))) for n, w, h in items), key=lambda t: -t[2]):
        placed = False
        for s in shelfpack.gaps:
            if w + G <= s[2] and h + G <= s[3]: out[n] = (s[0], s[1], w, h); s2 = [s[0], s[1] + h + G, w + G, s[3] - h - G]; s[0] += w + G; s[2] -= w + G; shelfpack.gaps.append(s2); placed = True; break
        if placed: continue
        if x + w + G > SW: shelfpack.gaps.append([x, y, SW - x, row + G]); x = G; y += row + G; row = 0
        if y + h + G > SH or x + w + G > SW: return None
        out[n] = (x, y, w, h); row = max(row, h); shelfpack.gaps.append([x, y + h + G, w + G, row - h]); x += w + G
    return out

rooms = []
for arg in sys.argv[4:]:
    name, kind = arg.split('='); hero = name.endswith('*'); name = name.rstrip('*'); m = json.load(open(f'{BAKED}/{name}.json')); wide = name in ('gathering', 'lobby'); SW, SH = (LAYER, LAYER) if wide else (LAYER, LAYER // 2) if hero else (LAYER // 2, LAYER // 4)
    m['cards'].sort(key=lambda c: c['ymin']); parts = {**{k: v for k, v in m['faces'].items()}, **{c['name']: c for c in m['cards']}}
    items = [(n, *p['size']) for n, p in parts.items()]; k = 1.0 if hero or wide else .5
    while True:
        shelfpack.gaps = []; pl = shelfpack(items, SW, SH, k)
        if pl: break
        k *= .985
    # one exposure for the whole house: what the opening shows of the back wall, brought to the same level
    zb = np.load(f'{BAKED}/{name}.back.npz')['lit'][..., :3]; ow, oh, si = m['open']; bx = m['faces']['back']['rect']; hh, ww = zb.shape[:2]; cut = zb[int(max(0, (bx[3] - si - oh) / (bx[3] - bx[1])) * hh):int((bx[3] - si) / (bx[3] - bx[1]) * hh), int((-ow / 2 - bx[0]) / (bx[2] - bx[0]) * ww):int((ow / 2 - bx[0]) / (bx[2] - bx[0]) * ww)]
    gain = .15 * m.get('level', 1) / float(np.minimum(cut, 1.5).mean())
    lit = np.zeros((SH, SW, 4), np.float32); sky = np.zeros((SH, SW), np.float32); dep = np.zeros((SH, SW, 2), np.float32); dep[..., 0] = 1
    for n, p in parts.items():
        z = np.load(f'{BAKED}/{name}.{n}.npz'); x, y, w, h = pl[n]; face = n in m['faces']; a = np.clip(z['lit'][..., 3], 0, 1)
        L = resize(z['lit'][..., :3], w, h).clip(0) * gain; L = np.where(L > 1.2, 1.2 + (L - 1.2) * .6 / max(gain, .6), L) if gain > 1 else L; A = resize(a, w, h)[..., 0].clip(0, 1); S = resize(z['sky'][..., :3] @ np.array([.25, .6, .15], np.float32), w, h).clip(0)
        if n == 'floor': L = lift(L, .07 * w / (p['rect'][2] - p['rect'][0])); S = lift(S, .07 * w / (p['rect'][2] - p['rect'][0]))
        col = bleed(L, A); sk = bleed(S, A)[..., 0]
        if n == 'curtain': sk = np.full_like(sk, sk.mean() * .25)   # at the glass the dusk stops at the window's head in hard points
        def pad(q, g=G): return np.pad(q, ((g, g), (g, g)) + ((0, 0),) * (q.ndim - 2), mode='edge')
        big = np.concatenate([pad(col), (np.ones((h + 2 * G, w + 2 * G, 1), np.float32) if face else np.pad(A, G)[..., None])], -1)
        if name == 'lobby' and n in ('back', 'left', 'right'): j = int((p['rect'][3] - m['box'][3] + .19) / (p['rect'][3] - p['rect'][1]) * h); big[:G + j] = big[G + j] * .92; sk[:j] = sk[j]   # the coffers hang below the wall's top, which bakes black
        g2 = G // 2
        def put(dst, src, g): dst[y - g:y + h + g, x - g:x + w + g] = src[G - g:G + h + g, G - g:G + w + g]
        put(lit, big, g2); put(sky, pad(sk), g2)
        if not face and not p['flat']:
            f, b = z['front'], z['back']; w0, w1 = p['w']; ok = b >= f; f = np.where(ok, (f - w0) / (w1 - w0), 1); b = np.where(ok, (b - w0) / (w1 - w0), 0)
            iy = np.clip(((np.arange(h) + .5) * f.shape[0] / h).astype(int), 0, f.shape[0] - 1); ix = np.clip(((np.arange(w) + .5) * f.shape[1] / w).astype(int), 0, f.shape[1] - 1)
            # a pot is hollow, so the first wall the bake met is thinner than the thing, and is as deep behind its middle as in front
            if n.endswith('pot'): b = np.where(ok, np.maximum(b, 1 - f), b)
            if name == 'lobby' and n == 'desk': b = np.where(ok, 1, b)   # the slab lies on a solid block
            dep[y:y + h, x:x + w, 0] = f[iy][:, ix]; dep[y:y + h, x:x + w, 1] = b[iy][:, ix]
    f, b = dep[..., 0].copy(), dep[..., 1].copy()
    skirt = np.zeros(f.shape, bool)
    for _ in range(2):   # two texels outwards, so solidity always covers the soft edge of the picture
        emp = b < f; f0, b0 = f.copy(), b.copy()
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)): nf, nb = np.roll(f0, d, ax), np.roll(b0, d, ax); t = emp & (nb >= nf) & (b < f); f[t] = nf[t]; b[t] = nf[t]
        skirt = b == f
    D = np.zeros((SH, SW, 3), np.uint8); solid = b >= f; D[..., 0] = np.where(solid, np.round(np.clip(f, 0, 1) * 250), 255); D[..., 1] = np.where(solid, np.where(skirt, D[..., 0], np.maximum(np.round(np.clip(b, 0, 1) * 250), D[..., 0] + 1.)), 0)   # equal = a skirt: only its front counts
    Image.fromarray(D).save(f'{PUB}/{name}-d.webp', lossless=True, quality=100, method=6)
    # colour is kept 1.7 times too strong: eight bits step visibly between hues in a dark near-grey, and undoing this in the shader shrinks the steps
    c = enc(lit[..., :3], LIT); y = c @ np.array(LUMA, np.float32); rgb = np.concatenate([np.clip(y[..., None] + (c - y[..., None]) * VIVID, 0, 1), lit[..., 3:]], -1); Image.fromarray((rgb * 255 + .5).astype(np.uint8)).save(f'{PUB}/{name}.avif', quality=QL, speed=2, subsampling='4:4:4')
    s = np.asarray(Image.fromarray(sky).resize((SW // 2, SH // 2), Image.BOX)); Image.fromarray((enc(s, SKY) * 255 + .5).astype(np.uint8)).save(f'{PUB}/{name}-s.avif', quality=QS, speed=2)
    r4 = lambda t: [round(float(v), 4) for v in t]
    def rec(n, p): x, y, w, h = pl[n]; return {'at': [x, y], 'k': round(w / (p['rect'][2] - p['rect'][0]), 3), 'rect': r4(p['rect'])}
    # light leaving the window straight out: what the opening shows, averaged; the bake keeps it roughly as the whole back half of the room
    bk = np.load(f'{BAKED}/{name}.back.npz')['lit'][..., :3].reshape(-1, 3).mean(0); fl = np.load(f'{BAKED}/{name}.floor.npz')['lit'][..., :3].reshape(-1, 3).mean(0); gl = (bk * .7 + fl * .3) * gain
    v = hashlib.sha1(b''.join(open(f'{PUB}/{name}{e}', 'rb').read() for e in ('.avif', '-s.avif', '-d.webp'))).hexdigest()[:8]
    rooms.append({'file': name, 'v': v, 'kind': kind, 'hero': hero, 'people': m.get('people', name in ('piano', 'gallery', 'studio')), 'size': [SW, SH], 'layer': 0, 'x': 0, 'y': 0, 'open': r4(m['open']), 'glow': r4(gl), 'box': r4(m['box']),
                  'faces': {n: rec(n, p) for n, p in m['faces'].items()}, 'cards': [{**rec(p['name'], p), 'w': r4(p['w']), 'pitch': round(p['pitch'], 3), 'flat': p['flat'], 'thick': p['thick'], 'sway': p.get('sway', [0, 0]), 'name': p['name']} for p in m['cards']]})
    kb = [os.path.getsize(f'{PUB}/{name}{e}') // 1024 for e in ('.avif', '-s.avif', '-d.webp')]; print(name, 'gain %.2f scale %.2f' % (gain, k), 'KB', kb, sum(kb), 'glow', r4(gl), 'cards', len(m['cards']))
for f in os.listdir(PUB): os.replace(f'{PUB}/{f}', f'{HOME}/{f}')
os.rmdir(PUB); keep = {r['file'] + e for r in rooms for e in ('.avif', '-s.avif', '-d.webp')}
for f in os.listdir(HOME):
    if f.endswith(('.avif', '.webp')) and f not in keep: os.remove(f'{HOME}/{f}')
# each room's rectangle on a shared 2048 layer, largest first
layer = -1; x = y = row = LAYER
for r in sorted(rooms, key=lambda r: -r['size'][0] * r['size'][1]):
    w, h = r['size']
    if x + w > LAYER: x = 0; y += row
    if y + h > LAYER: layer += 1; x = y = 0
    r['layer'], r['x'], r['y'] = layer, x, y; x += w; row = h
json.dump({'layer': LAYER, 'layers': layer + 1, 'lit': LIT, 'sky': SKY, 'rooms': rooms}, open(OUT + '.tmp', 'w'), separators=(',', ':')); os.replace(OUT + '.tmp', OUT)
