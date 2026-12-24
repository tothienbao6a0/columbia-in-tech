"""Who they are. Measurements first (a rig that motion.ts can walk), then clothes cut to them."""
import math, numpy as np
from clay import Loft, Piece, Plate, Raw, ball, between, join, smooth, tube

SEAT, WHEEL, WIDE, CANE = .53, .30, .29, .80  # as in motion.ts
def rig(name, H, woman=False, stride=.73, pace=1.3, share=1, **more):
    k = H / 1.78
    g = dict(name=name, height=H, hip=[(.086 if woman else .088) * k, .525 * H, 0], kneeY=.285 * H, ankleY=.039 * H + .018, heelZ=-.055 * k, ballZ=.118 * k,
             spineY=.585 * H, chestY=.69 * H, neckY=.835 * H, headY=.885 * H, arm=[(.158 if woman else .178) * k, .806 * H, -.006], upper=.178 * H, fore=.147 * H, out=18,
             hem=0, loose=.5, hair=[0, .93 * H, -.07 * k], bag=[0, .8 * H, 0], stride=stride * H, share=share, pace=pace, track=.036 if woman else .05, sway=.05 if woman else .04, left='free', right='free')
    g.update(more); return g

def noise(seed):
    r = np.random.default_rng(seed); w = [(r.normal(size=3) * f, r.uniform(0, 6.3), 1 / f ** .7) for f in (9, 14, 22, 33) for _ in range(3)]
    return lambda v: sum(np.sin(v @ d + p) * a for d, p, a in w)

class Tailor:
    """Cuts pieces for one rig. x and z sizes scale with height and with `wide`, `deep`."""
    def __init__(self, g, woman=False, wide=1, deep=1):
        self.g, self.woman, self.k, self.wide, self.deep, self.pieces = g, woman, g['height'] / 1.78, wide, deep, []
    def add(self, *a, **o): p = Piece(*a, **o); self.pieces.append(p); return p
    def plate(self, *a, **o): p = Plate(*a, **o); self.pieces.append(p); return p

    # ---- head -------------------------------------------------------------------------------------------------------
    SKULL = [(0, .020, .020, .056), (.07, .041, .044, .036), (.18, .054, .068, .020), (.33, .062, .082, .009), (.5, .069, .091, .003), (.65, .073, .096, -.003), (.8, .069, .091, -.006), (.93, .046, .061, -.008), (1, .012, .018, -.008)]
    def skull(self, grow=0, lift=0, back=0, top=1):
        H, k = self.g['height'], self.k * (.97 if self.woman else 1); return [((0, .872 * H + h * .228 * k * top + lift, z * k - back), a * k + grow, b * k + grow, 2.15) for h, a, b, z in self.SKULL]
    def head(self, tris=120, far=30, beard=0, stubble=0, ears=True, plain=False):
        H, k = self.g['height'], self.k; y = lambda h: .872 * H + h * .228 * k; S = {'head': 1}
        n = .046 if self.woman else .056
        neck = Loft([((0, .80 * H, -.018), n * 1.25, n * 1.2, 2), ((0, .845 * H, -.012), n, n * 1.02, 2), ((0, .90 * H, .002), n * .96, n, 2), ((0, .93 * H, .004), n * .8, n * .8, 2)], (1, 0, 0), between([(0, {'chest': 1}), (.35, {'neck': 1}), (.85, {'head': 1})]))
        nose = Loft([((0, y(.56), .087 * k), .007, .006, 2), ((0, y(.44), .096 * k), .009, .009, 2), ((0, y(.38), .098 * k), .013, .010, 2), ((0, y(.34), .088 * k), .010, .006, 2)], (1, 0, 0), S)
        ears = [ball((s * .077 * k, y(.45), -.010 * k), (.013, .031 * k, .019 * k), S) for s in (1, -1)] if ears else []
        def face(v, n):
            for s in (1, -1): d = np.linalg.norm((v - [s * .031 * k, y(.52), .083 * k]) / [.017, .011, .03], axis=1); v = v - n * (np.exp(-d * d) * .008)[:, None]
            d = np.linalg.norm((v - [0, y(.21), .09 * k]) / [.028, .006, .03], axis=1); return v - n * (np.exp(-d * d) * .004)[:, None]
        def tone(v):
            """Eyes, brows and mouth, a beard, and the shadow of hair that is shaved or gone."""
            h, x, z = (v[:, 1] - .872 * H) / (.228 * k), np.abs(v[:, 0]) / k, v[:, 2] / k; f = np.clip((z - .045) / .02, 0, 1); spot = lambda a, b, sa, sb: np.exp(-((x - a) / sa) ** 2 - ((h - b) / sb) ** 2) * f
            if plain: return 1 - .12 * np.clip((-.02 - h) / .1, 0, 1)  # paint.ts draws this one's face
            t = 1 - .36 * spot(.030, .52, .016, .05) - .25 * spot(.030, .61, .020, .04) - .22 * spot(0, .21, .024, .035) - .10 * np.clip((-.02 - h) / .1, 0, 1)
            if beard: t = t * (1 - beard * np.clip((.40 - h - .10 * np.clip((z - .07) / .02, 0, 1) * (np.abs(h - .28) > .05)) / .08, 0, 1) * np.clip((z + .012) / .02, 0, 1) * (h > -.10))
            if stubble: t = t * (1 - stubble * np.clip((.70 - h) / .08, 0, 1) * np.clip((.012 - z) / .02, 0, 1) * np.clip((h - .02) / .1, 0, 1))
            return t
        return self.add('skin', [Loft(self.skull(), (1, 0, 0), S), neck, nose, *ears], tris, far, fine=.0055, soften=2, sculpt=face, tone=tone, save=lambda v: .55 * np.exp(-((v[:, 2] - .085 * k) / .03) ** 2) * (v[:, 1] > .872 * H))
    def hair(self, style='short', tris=170, far=34, seed=1, under=9):
        """Each cut has its own mass: `sides` and `top` are how far it stands off the skull, `line` how high it starts over the brow."""
        H, k = self.g['height'], self.k; y = lambda h: .872 * H + h * .228 * k; S = {'head': 1}; rough, line_rough = noise(seed), noise(seed + 50); r = np.random.default_rng(seed)
        sides, top, low, line = dict(short=(.006, .026, .28, 0), crop=(.005, .009, .34, .012), curly=(.012, .034, .24, .004), wave=(.009, .030, .18, .004), thin=(.006, .006, .30, .030), quiff=(.006, .046, .34, .004), mop=(.015, .036, .16, 0), neat=(.007, .020, .30, 0)).get(style, (.010, .016, .16, 0)); part = {'short': .034, 'wave': -.030, 'neat': -.034}.get(style, 0); fall = between([(0, {'head': 1}), (.42, {'head': .7, 'hair': .3}), (1, {'hair': .55, 'chest': .45})])
        lofts = [Loft(self.skull(sides, .004, .004), (1, 0, 0), S)]
        if style == 'curly': lofts += [ball((x * k, y(h), z * k), (s, s, s), S, 12) for x, h, z, s in [(math.cos(a) * .058, .74 + .10 * r.uniform(-1, 1), math.sin(a) * .068 - .014, r.uniform(.030, .040)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]] + [(.02, .96, -.03, .046), (-.026, .95, .008, .040), (0, .93, -.06, .044)]]
        if style == 'long': lofts += [Loft([((s * .034 * k, y(.86), -.030 * k), .040, .044, 2.2), ((s * .050 * k, y(.55), -.034 * k), .036, .056, 2.3), ((s * .054 * k, y(.12), -.036 * k), .034, .052, 2.4), ((s * .050 * k, y(-.32), -.060 * k), .038, .036, 2.3), ((s * .046 * k, y(-.74 - .05 * s), -.088 * k), .034, .024, 2.2), ((s * .038 * k, y(-.96 - .05 * s), -.094 * k), .016, .010, 2)], (1, 0, 0), fall) for s in (1, -1)] + [Loft([((0, y(.8), -.05 * k), .05, .044, 2), ((0, y(.3), -.066 * k), .070, .036, 2.2), ((0, y(-.4), -.094 * k), .058, .026, 2.2), ((0, y(-.82), -.108 * k), .034, .014, 2)], (1, 0, 0), fall)]
        if style == 'bob': lofts += [Loft([((s * .034 * k, y(.84), -.018 * k), .044, .056, 2.2), ((s * .052 * k, y(.50), -.022 * k), .038, .070, 2.3), ((s * .056 * k, y(.18), -.020 * k), .038, .066, 2.3), ((s * .050 * k, y(-.02 - .03 * s), -.018 * k), .024, .046, 2.1)], (1, 0, 0), S) for s in (1, -1)]
        if style == 'bun': self.add('hair', [ball((0, y(.66), -.120 * k), (.036, .034, .032), S)], 36, 10, fine=.006, soften=1, tone=lambda v: 1 + .25 * np.sin(v[:, 0] * 160))
        if style == 'tail': self.add('hair', [Loft([((0, y(.62), -.085 * k), .015, .015, 2), ((0, y(.60), -.118 * k), .022, .020, 2), ((0, y(.38), -.142 * k), .029, .024, 2), ((.006, y(-.05), -.142 * k), .026, .020, 2), ((.012, y(-.42), -.136 * k), .008, .008, 2)], (1, 0, 0), between([(0, {'head': 1}), (.3, {'hair': 1})]))], 44, 10, fine=.006, soften=1, tone=lambda v: 1.05 + .2 * np.sin(v[:, 0] * 190))
        def cut(v, n):
            h, x, z = (v[:, 1] - .872 * H) / (.228 * k), v[:, 0] / k, v[:, 2] / k; up = np.clip((h - .52) / .36, 0, 1); up = up * up * (3 - 2 * up)
            lift = np.maximum(top - sides, 0) * up * (1 + .35 * np.clip((x - part) / .05, -1, 1) * (1 if part > 0 else -1 if part < 0 else 0)) * (1 - .5 * np.exp(-((x - part) / .010) ** 2) * (style in ('short', 'wave', 'long', 'bob')))
            v = v + np.column_stack([n[:, 0] * lift * .5, lift, n[:, 2] * lift * .6 + (.010 * up * (z > .03) if style in ('short', 'wave') else 0)]) * k
            h, z = (v[:, 1] - .872 * H) / (.228 * k), v[:, 2] / k
            brow = np.interp(h - line * 3, [-.2, .28, .42, .53, .61, .69, .77, .835, .87], [-.045, -.030, -.014, -.002, .012, .028, .048, .066, .2]) + line_rough(v) * .0022 - line * .4 - .030 * np.clip((np.abs(x + part * .4) - .018) / .030, 0, 1) * (style not in ('long', 'bob')) - .020 * np.clip(1 - np.abs(x - part) / .05, 0, 1) * (style in ('long', 'bob', 'wave'))
            # It starts from nothing at the brow and gains its height behind it: no brim.
            thin = (1 - np.clip((brow - z) / (.022 if style in ('curly', 'bob', 'long') else .034), 0, 1)) ** 1.5 * np.clip((h - .45) / .2, 0, 1); v = v - np.column_stack([n[:, 0] * sides * .8, lift + n[:, 1] * sides * .8, n[:, 2] * (lift * .6 + sides * .8)]) * (thin * k)[:, None]; z = v[:, 2] / k
            over = np.clip((z - brow) / .010, 0, 1)
            # The forehead: open to about four fifths of the head's height, higher at the temples; long hair falls from its parting.
            h = (v[:, 1] - .872 * H) / (.228 * k); front = np.clip((z - .030) / .012, 0, 1); from_part = np.abs(x - part)
            high = (.84 - 5.5 * np.maximum(from_part - .012, 0)) if style in ('long', 'bob') else .83 + line * 2 + .05 * np.clip((np.abs(x + part * .4) - .012) / .03, 0, 1) - (.05 if style == 'curly' else 0)
            over = np.maximum(over, np.clip((high + line_rough(v) * .012 - h) / .035, 0, 1) * front)
            if style not in ('long', 'bob'): over = np.maximum(over, np.clip((low - h + .1 * (z > -.03) + line_rough(v) * .012) / .06, 0, 1))
            if style not in ('long', 'bob', 'curly'): over = np.maximum(over, np.clip((1 - np.hypot((z + .006) / .030, (h - .42) / .19)) / .25, 0, 1))
            if style == 'thin': over = np.maximum(over, np.clip((h - .80 - np.clip(-z - .02, 0, 1) * 1.6) / .05, 0, 1))
            v = v + n * (rough(v) * (.0052 if style == 'curly' else .0030) * (1 - over))[:, None]
            inside = v.copy(); inside[:, 0] *= .72; inside[:, 2] = -.004 + (v[:, 2] + .004) * .72; inside[:, 1] = np.where(h > .8, v[:, 1] - .03 * k, v[:, 1]); return v + (inside - v) * over[:, None]
        def tone(v):
            """Locks catch the light; the parting, the crown and the nape do not all look the same."""
            h, x, z = (v[:, 1] - .872 * H) / (.228 * k), v[:, 0] / k, v[:, 2] / k; a = np.arctan2(x - part, z + .05)
            t = 1.04 + .16 * np.sin(a * 7 + seed) + .10 * np.sin(a * 17 + 2 * seed) + .10 * rough(v) - .30 * np.clip((.42 - h) / .4, 0, 1) * (z < 0) - .28 * np.exp(-(((x - part * .3) / .022) ** 2 + ((z + .058) / .022) ** 2)) * (h > .6)
            if part or style in ('long', 'bob'): t = t + .55 * np.exp(-((x - part) / .011) ** 2) * (z > -.05) * (h > .74)
            return t * (.9 if style in ('crop', 'thin') else 1)
        return self.add('hair', lofts, tris, far, fine=.006, soften=2, sculpt=cut, tone=tone, keep=lambda c: c[:, 1] < y(under), save=lambda v: .45 * np.clip((v[:, 1] - y(.55)) / (.04 * k), 0, 1))

    # ---- body -------------------------------------------------------------------------------------------------------
    def column(self, over, rows):
        H, k = self.g['height'], self.k; return [((0, y * H, z * k), (a * self.wide + over) * k, (b * self.deep + over) * k, 2.35) for y, a, b, z in rows]
    MAN = [(.872, .050, .052, -.012), (.853, .064, .062, -.012), (.838, .098, .074, -.012), (.818, .146, .090, -.010), (.785, .176, .106, -.004), (.74, .176, .118, .006), (.68, .165, .112, .004), (.62, .154, .105, .003), (.57, .160, .110, .000), (.52, .170, .122, -.006), (.485, .168, .118, -.006)]
    WOMAN = [(.872, .043, .045, -.012), (.853, .054, .054, -.012), (.838, .084, .065, -.012), (.818, .126, .079, -.010), (.785, .152, .092, -.002), (.735, .154, .116, .012), (.69, .140, .102, .006), (.63, .125, .090, .002), (.57, .150, .103, .000), (.52, .172, .118, -.008), (.485, .170, .114, -.008)]
    def torso_bones(self, k, q, p):
        y = p[1] / self.g['height']; f = [(.84, {'chest': 1}), (.72, {'chest': 1}), (.62, {'spine': 1}), (.56, {'pelvis': 1})]
        return between([(-a, b) for a, b in f])(-y)
    def skirt_bones(self, hem, hard=.07):
        def at(k, q, p):
            y = p[1]; top = self.g['hem']
            if y > top + .02: return self.torso_bones(k, q, p)
            t = smooth((top + .02 - y) / (hard * 2)); f, l = smooth(.5 + p[2] / .16), smooth(.5 + p[0] / .15); out = {'pelvis': 1 - t}
            for n, x in (('coatFL', f * l), ('coatFR', f * (1 - l)), ('coatBL', (1 - f) * l), ('coatBR', (1 - f) * (1 - l))): out[n] = t * x
            return out
        return at
    def torso(self, over=.012, hem=.485, flare=None, folds=0, seed=3, gap=0):
        """Down from the collar to `hem`; `flare` (y, half width, half depth) rows make it a coat or a dress."""
        rows = [r for r in (self.WOMAN if self.woman else self.MAN) if r[0] >= hem]
        if flare: self.g['hem'] = .545 * self.g['height']; rows += [(y, a, b, z) for y, a, b, z in flare]; bones = self.skirt_bones(flare[-1][0])
        else: bones = self.torso_bones
        rings = self.column(over, rows); c, a, b, n = rings[-1]; rings.append(((c[0], c[1] + .004, c[2]), a * .5, b * .5, n)); r = np.random.default_rng(seed); parts = [(m, r.uniform(0, 6.3), x) for m, x in ((3, .5), (5, .9), (7, 1), (9, .7), (12, .4))]; total = len(rows) - 1; flat = len(rows) - (len(flare) if flare else 0)
        def fold(k, q): t = max(0, (k * (total + 1) - flat) / max(1, total + 1 - flat)); a = (q + math.pi / 2 + math.pi) % (2 * math.pi) - math.pi; c = (q - math.pi / 2 + math.pi) % (2 * math.pi) - math.pi; return folds * min(1, t * 1.15) * sum(math.sin(q * m + p) * x for m, p, x in parts) / 2 - t * (gap * math.exp(-(a / .16) ** 2) + gap * .5 * math.exp(-(c / .12) ** 2))
        return Loft(rings, (1, 0, 0), bones, fold if folds else None, seg=72)
    def edge(self, hem):
        """Keep the triangles where an outline is made: the hem, and the shoulders."""
        H = self.g['height']; return lambda v: np.maximum(.85 * np.exp(-((v[:, 1] - hem * H) / .035) ** 2), .35 * np.exp(-((v[:, 1] - .815 * H) / .04) ** 2))
    def cloth(self, seed=1, worn=0):
        """A little unevenness, and for jeans the pale front of the thighs."""
        n, H = noise(seed), self.g['height']; return lambda v: 1 + .05 * n(v * .7) + worn * np.exp(-((v[:, 1] / H - .40) / .10) ** 2) * np.clip(v[:, 2] / .07, 0, 1) - .10 * np.clip((.07 - v[:, 1] / H) / .03, 0, 1) * (worn > 0)
    def coat(self, lofts, hem, tris, far, part='outer', seed=1, **o): return self.add(part, lofts, tris, far, **{'soften': 2, 'save': self.edge(hem), 'tone': self.cloth(seed), **o})
    def sleeve(self, s, wide=(.064, .060, .050, .041), end=.97, crease=.004):
        g, k = self.g, self.k; o = math.radians(g['out']); d = np.array([math.sin(o) * s, -math.cos(o), 0]); a = np.array([g['arm'][0] * s, *g['arm'][1:]]); L = 'L' if s > 0 else 'R'; whole = g['upper'] + g['fore']; e = g['upper'] / whole; at = lambda t: a + d * whole * t; w = [x * k * (.5 + .5 * self.wide) for x in wide]
        rings = [(a + [-.095 * s * k, .020 * k, -.004], .050 * k, .034 * k, 2), (a + [-.045 * s * k, .014 * k, 0], w[0] * .98, .050 * k, 2), (at(.02), w[0], w[0] * .92, 2), (at(.18), w[1], w[1] * .94, 2), (at(e * .8), w[1] * .5 + w[2] * .5, w[2], 2), (at(e), w[2], w[2] * .97, 2), (at(e + .15), w[2] * .97, w[2] * .92, 2), (at(end - .12), w[3] * 1.04, w[3] * .96, 2.1), (at(end), w[3], w[3] * .9, 2.1), (at(end - .004), w[3] * .5, w[3] * .5, 2)]
        n = len(rings) - 1; elbow = 5 / n; f = lambda q, t: crease * math.exp(-((t - elbow) / .10) ** 2) * math.sin(t * 95 + 1.2 * math.cos(q)) * (.6 - .4 * math.cos(q)) + crease * .6 * math.exp(-((t - .82) / .12) ** 2) * math.sin(t * 80 + math.sin(q))
        return Loft(rings, (0, 0, 1), between([(0, {'chest': 1}), (.12, {'chest': .75, 'arm' + L: .25}), (.24, {'chest': .2, 'arm' + L: .8}), (.33, {'arm' + L: 1}), (elbow - .07, {'arm' + L: 1}), (elbow + .07, {'fore' + L: 1}), (1, {'fore' + L: 1})]), lambda t, q: f(q, t), seg=32)
    def hands(self, tris=26, far=6, start=.955):
        g, k = self.g, self.k * (.88 if self.woman else 1); o = math.radians(g['out']); whole = g['upper'] + g['fore']
        for s in (1, -1):
            d = np.array([math.sin(o) * s, -math.cos(o), 0]); a = np.array([g['arm'][0] * s, *g['arm'][1:]]); L = 'L' if s > 0 else 'R'; w = a + d * whole; z = np.array([0, 0, 1]); i = np.array([-math.cos(o) * s, -math.sin(o), 0]); at = lambda l, f=0, n=0: w + (d * l + z * f + i * n) * k
            bones = between([(0, {'fore' + L: 1}), (.35, {'hand' + L: 1})])
            palm = Loft([(a + d * whole * start, .024 * k, .021 * k, 2), (at(0), .027 * k, .020 * k, 2), (at(.045, .002, .002), .036 * k, .018 * k, 2.4), (at(.085, .003, .005), .037 * k, .017 * k, 2.6), (at(.125, .006, .018), .033 * k, .015 * k, 2.6), (at(.150, .008, .036), .028 * k, .013 * k, 2.6), (at(.152, .008, .052), .020 * k, .010 * k, 2.4)], z, bones)
            thumb = Loft([(at(.02, .016, .004), .013 * k, .013 * k, 2), (at(.06, .034, .014), .012 * k, .012 * k, 2), (at(.092, .036, .026), .008 * k, .008 * k, 2)], z, {'hand' + L: 1})
            self.add('skin', [palm, thumb], tris, far, fine=.005, soften=1)
    def trousers(self, tris=170, far=56, fit=1, hem=(.052, .060), end=.030, part='lower', top=.60, seed=5, under=9, worn=.22):
        """`under`: how high they show; what a coat or a skirt always hides is not made."""
        g, H, k = self.g, self.g['height'], self.k; w, d = self.wide, self.deep; x = g['hip'][0]; hipw = (.170 if self.woman else .165) * w
        lofts = [Loft([((0, y * H, z * k), a * k, b * k * d, 2.3) for y, a, b, z in ((top, hipw * .90, .098, 0), (.56, hipw * .97, .108, -.003), (.52, hipw * 1.02, .118, -.008), (.487, hipw * .98, .112, -.010), (.468, hipw * .7, .080, -.008))], (1, 0, 0), lambda t, q, p: self.torso_bones(t, q, p))]
        for s in (1, -1):
            L = 'L' if s > 0 else 'R'; f = fit
            rows = [(.53, .080 * w, .098 * d, -.006, .000), (.47, .084 * w, .096 * d, -.004, .000), (.40, .077 * w, .085 * d, .002, .001), (.33, .064 * w, .071, .003, .002), (.285, .057, .063, .004, .002), (.22, .056, .061, -.007, .002), (.13, .052, .057, -.008, .002), (end + .015, hem[0], hem[1], .001, .002), (end, hem[0], hem[1], .004, .002), (end + .002, hem[0] * .5, hem[1] * .5, .004, .002)]
            rings = [((s * (x + dx * k), y * H, z * k), a * k * (f if .1 < y < .45 else 1), b * k * (f if .1 < y < .45 else 1), 2.15) for y, a, b, z, dx in rows]; n = len(rows) - 1
            fold = lambda t, q, s=s: .0045 * math.exp(-((t - 4 / n) / .10) ** 2) * math.sin(t * 70 + 1.4 * math.sin(q)) * (.55 - .45 * math.sin(q)) + .005 * math.exp(-((t - 7 / n) / .09) ** 2) * math.sin(t * 85 + 1.1 * math.sin(q + s)) + .0035 * math.exp(-(t / .2) ** 2) * math.sin(q * 2 + t * 50)
            lofts.append(Loft(rings, (1, 0, 0), between([(0, {'pelvis': .75, 'thigh' + L: .25}), (1 / n, {'pelvis': .3, 'thigh' + L: .7}), (2 / n, {'thigh' + L: 1}), (3.1 / n, {'thigh' + L: 1}), (4.8 / n, {'shin' + L: 1}), (1, {'shin' + L: 1})]), fold, seg=36))
        return self.add(part, lofts, tris, far, soften=2, keep=lambda c: c[:, 1] < under * H, tone=None if part == 'skin' else self.cloth(seed, worn))
    def shoes(self, tris=44, far=12, high=.085, part='shoes', heel=0, slim=1, cuff=.040):
        g, k = self.g, self.k
        for s in (1, -1):
            L = 'L' if s > 0 else 'R'; x = g['hip'][0] * s; c = lambda z, y, dx=0: (x + dx * s * k, y * k, (z * .94 if z > 0 else z) * k)
            sole = Loft([(c(-.070, .034), .018 * k, .026 * k, 2.4), (c(-.060, .038), .031 * k * slim, .037 * k, 2.6), (c(-.02, .042), .034 * k * slim, .043 * k, 2.6), (c(.03, .040), .036 * k * slim, .042 * k, 2.6), (c(.08, .032, .002), .043 * k * slim, .033 * k, 2.8), (c(.125, .025, .003), .046 * k * slim, .026 * k, 2.8), (c(.165, .022, .000), .038 * k * slim, .021 * k, 2.6), (c(.192, .019, -.003), .017 * k * slim, .014 * k, 2.3)], (1, 0, 0), lambda t, q, p, L=L: (lambda m: {'foot' + L: 1 - m, 'toe' + L: m})(smooth((p[2] / k - .088) / .05)))
            leg = Loft([(c(-.012, .03), cuff * .9 * k, .046 * k, 2), (c(-.010, high), cuff * k * slim, .044 * k, 2), (c(-.010, high + .004), cuff * .5 * k, .022 * k, 2)], (1, 0, 0), {'foot' + L: 1})
            self.add(part, [sole, leg], tris, far, fine=.006, soften=1, sculpt=lambda v, n: np.column_stack([v[:, 0], np.maximum(v[:, 1], 0), v[:, 2]]))
    def skirt(self, rows, tris=150, far=50, folds=.008, over=.012, seed=4, part='lower', tuck=False):
        """From the waist down, on its own."""
        self.g['hem'] = .575 * self.g['height']; top = [(.66, .100, .070, 0), (.60, .118, .082, 0), (.55, .140, .096, -.004)] if tuck else [(.635, .126, .090, .002), (.61, .134, .095, 0), (.565, .156, .108, -.002)]
        rings = self.column(over, top + rows); c, a, b, n = rings[-1]; rings.append(((c[0], c[1] + .004, c[2]), a * .5, b * .5, n)); r = np.random.default_rng(seed); parts = [(m, r.uniform(0, 6.3), x) for m, x in ((3, .5), (5, .9), (8, 1), (11, .8))]
        return self.add(part, [Loft(rings, (1, 0, 0), self.skirt_bones(rows[-1][0]), lambda t, q: folds * t * sum(math.sin(q * m + p) * x for m, p, x in parts) / 2, seg=72)], tris, far, soften=2, save=self.edge(rows[-1][0]), tone=self.cloth(seed))
    def legs(self, tris=84, far=28, under=.40):
        return self.trousers(tris, far, under=under, fit=.70, hem=(.030, .034), end=.045, part='skin')
    def held(self, s, l, f, n):
        """A point in the hand: along the fingers, toward the thumb, out from the palm."""
        g, k = self.g, self.k; o = math.radians(g['out']); d = np.array([math.sin(o) * s, -math.cos(o), 0]); a = np.array([g['arm'][0] * s, *g['arm'][1:]]); i = np.array([-math.cos(o) * s, -math.sin(o), 0]); return a + d * (g['upper'] + g['fore']) + d * l + np.array([0, 0, f]) + i * n
    def phone(self, s):
        c = lambda l: self.held(s, l, .004, .026); L = 'L' if s > 0 else 'R'; self.add('detail', [Loft([(c(.03), .036, .0055, 5), (c(.165), .036, .0055, 5)], (0, 0, 1), {'hand' + L: 1})], 12, 12, fine=.004, soften=0)
    def cup(self, s):
        c = lambda f: self.held(s, .078, f, .044); L = 'L' if s > 0 else 'R'; self.add('inner', [Loft([(c(-.050), .029, .029, 2), (c(.055), .038, .038, 2), (c(.066), .036, .036, 2)], (1, 0, 0), {'hand' + L: 1})], 26, 10, fine=.005, soften=0)
    def case(self, s, size=(.036, .20, .15), tris=40, drop=.0, handle=.07, part='bag'):
        """A briefcase or a handbag, hanging from the hand."""
        g = self.g; h = self.held(s, .10, 0, .018); g['bag'] = list(map(float, h)); w, l, t = size; y = h[1] - handle; box = [((h[0], y - v * t * 2, h[2]), w * a, l * b, 4) for v, a, b in ((0, .55, .96), (.06, .9, 1), (.5, 1, 1), (.95, 1, .99), (1, .6, .9))]
        self.add(part, [Loft(box, (1, 0, 0), {'bag': 1})], tris, 14, fine=.008, soften=1)
        self.add(part, [Loft([((h[0], y - .01, h[2] - .06), .007, .009, 2), ((h[0], y + handle * .8, h[2] - .05), .007, .009, 2), ((h[0], y + handle, h[2]), .007, .009, 2), ((h[0], y + handle * .8, h[2] + .05), .007, .009, 2), ((h[0], y - .01, h[2] + .06), .007, .009, 2)], (1, 0, 0), {'bag': 1})], 20, 0, fine=.0045, soften=0)
    def scarf(self, tris=46, far=14, tail=True):
        H, k = self.g['height'], self.k; C = {'chest': .75, 'neck': .25}; r = noise(8); a, b = (.078, .080) if not self.woman else (.070, .072)
        lofts = [Loft([((0, .838 * H, -.004), a * .9 * k, b * k, 2), ((0, .850 * H, -.004), a * 1.12 * k, b * 1.16 * k, 2), ((0, .868 * H, -.006), a * 1.10 * k, b * 1.14 * k, 2), ((0, .882 * H, -.012), a * .84 * k, b * .84 * k, 2)], (1, 0, 0), C)]
        if tail: lofts.append(Loft([((.03 * k, .862 * H, .085 * k), .034 * k, .014 * k, 3), ((.040 * k, .80 * H, .128 * k), .036 * k, .013 * k, 3), ((.045 * k, .70 * H, .146 * k), .038 * k, .012 * k, 3), ((.045 * k, .695 * H, .146 * k), .02 * k, .006 * k, 3)], (1, 0, 0), {'chest': 1}))
        self.add('detail', lofts, tris, far, fine=.006, soften=2, sculpt=lambda v, n: v + n * (r(v * 1.6) * .0016)[:, None])
    def backpack(self, on, tris=70, far=22):
        H, k = self.g['height'], self.k; r = noise(12); row = lambda y, a, b, z: ((0, y * H, z * k), a * k, b * k, 3.2)
        self.add('bag', [Loft([row(.815, .06, .02, -.150), row(.805, .115, .060, -.170), (row(.76, .135, .078, -.190)), row(.68, .142, .086, -.194), row(.60, .138, .080, -.180), row(.585, .10, .050, -.165)], (1, 0, 0), {'chest': .9, 'spine': .1}), Loft([row(.70, .08, .03, -.265), row(.69, .105, .042, -.268), row(.62, .105, .042, -.258), row(.61, .08, .03, -.250)], (1, 0, 0), {'chest': .9, 'spine': .1})], tris, far, soften=3, sculpt=lambda v, n: v + n * (r(v) * .002)[:, None])
        for s in (1, -1): self.plate('bag', on, [(s * x * k, y * H) for x, y in ((.072, .833), (.108, .833), (.082, .79), (.120, .79), (.092, .72), (.128, .72), (.112, .665), (.142, .665))], [(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4), (4, 5, 6), (5, 7, 6)], lift=.011, near=False)
    def cap(self, tris=60, far=20):
        H, k = self.g['height'], self.k; S = {'head': 1}; y = lambda h: .872 * H + h * .228 * k
        dome = [((0, y(h), z * k), a * k, b * k, 2.1) for h, a, b, z in ((.60, .080, .104, -.004), (.64, .082, .106, -.004), (.78, .079, .102, -.006), (.93, .062, .080, -.008), (1.03, .030, .038, -.008), (1.05, .008, .01, -.008))]
        self.add('detail', [Loft(dome[::-1], (1, 0, 0), S), Loft([((0, y(.62), .085 * k), .070 * k, .008 * k, 2.4), ((0, y(.60), .130 * k), .066 * k, .006 * k, 2.4), ((0, y(.565), .165 * k), .040 * k, .005 * k, 2.2)], (1, 0, 0), S)], tris, far, fine=.005, soften=2, tone=lambda v: 1 + .10 * np.cos(np.arctan2(v[:, 0], v[:, 2] + .006) * 6))
    def headscarf(self, tris=230, far=44):
        """Close round the face, crossed under the chin, lying on the shoulders."""
        H, k = self.g['height'], self.k; y = lambda h: .872 * H + h * .228 * k; r = noise(21); row = lambda h, a, b, z: ((0, y(h), z * k), a * k, b * k, 2.15)
        fall = between([(0, {'head': 1}), (.50, {'head': 1}), (.72, {'neck': .5, 'chest': .5}), (1, {'chest': 1})]); at = lambda v: ((v[:, 1] - .872 * H) / (.228 * k), v[:, 0] / k, v[:, 2] / k); oval = lambda h, x: np.hypot(x / .060, (h - .45) / .45)
        def face(v, n):
            h, x, z = at(v); v = v + n * (.0045 * np.sin((h * 9 + x * 34 + 1)) * (h < .1) + r(v) * .0016 + .004 * np.exp(-((oval(h, x) - 1.1) / .12) ** 2) * (z > 0))[:, None]
            o = np.clip((1 - oval(h, x)) / .10, 0, 1) * (z > .01); inside = v.copy(); inside[:, 0] *= .74; inside[:, 2] = v[:, 2] * .66; return v + (inside - v) * o[:, None]
        hood = Loft([row(1.06, .010, .014, -.012), row(1.02, .040, .052, -.012), row(.86, .076, .098, -.010), row(.60, .083, .106, -.008), row(.30, .076, .098, -.004), row(.05, .068, .088, .000), row(-.09, .082, .092, .000), row(-.22, .092, .094, .002), row(-.36, .142, .124, .002), row(-.50, .158, .138, .004), row(-.60, .156, .142, .006), row(-.605, .08, .07, .006)], (1, 0, 0), fall)
        return self.add('detail', [hood], tris, far, fine=.006, soften=2, sculpt=face, tone=lambda v: 1 + .13 * np.sin(at(v)[0] * 13 + at(v)[1] * 40) + .06 * r(v), save=lambda v: .8 * np.exp(-((oval(*at(v)[:2]) - 1.0) / .16) ** 2) * (v[:, 2] > .01))
    def chair(self):
        """A light manual wheelchair: made where it stands, then lifted to where the sitter's hips are in the standing pose."""
        g = self.g; up = np.array([0, g['hip'][1] - SEAT, .02]); lift = lambda m: ([np.array(p) + up for p in m[0]], m[1]); w = WIDE - .055
        def slab(c, h): p = [(c[0] + x * h[0], c[1] + y * h[1], c[2] + z * h[2]) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; return p, [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
        soft = [slab((0, .435, .06), (w - .01, .022, .20)), slab((0, .66, -.165), (w - .01, .16, .014))]
        side = lambda s: tube([(s * w, .90, -.235), (s * w, .88, -.165), (s * w, .42, -.15), (s * w, .42, .27), (s * w * .8, .12, .42), (s * w * .7, .10, .52)], .011)
        caster = lambda s: tube([(s * w * .95, .06 + .055 * math.cos(a), .30 + .055 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], .012, 4, True); post = lambda s: tube([(s * w * .95, .42, .27), (s * w * .95, .07, .30)], .010)
        near = join(*map(side, (1, -1)), *map(caster, (1, -1)), *map(post, (1, -1)), slab((0, .10, .49), (w * .75, .008, .075))); far = join(*map(side, (1, -1)), slab((0, .10, .49), (w * .75, .008, .075)))
        self.pieces += [Raw('bag', [(*lift(join(*soft)), 'pelvis')] * 2, .6), Raw('detail', [(*lift(near), 'pelvis'), (*lift(far), 'pelvis')])]
        def wheel(s, n, spokes):
            ring = lambda R, x, t: tube([(s * x, WHEEL + R * math.cos(a), R * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]], t, 4 if n > 12 else 3, True)
            return join(ring(WHEEL - .013, WIDE, .013), *([ring(WHEEL - .045, WIDE + .028, .006)] if spokes else []), *[tube([(s * (WIDE + .012), WHEEL - .29 * math.cos(a), -.29 * math.sin(a)), (s * (WIDE + .012), WHEEL + .29 * math.cos(a), .29 * math.sin(a))], .0035, 3) for a in np.linspace(0, math.pi, spokes + 1)[:-1]])
        self.pieces.append(Raw('detail', [(*join(wheel(1, 20, 5), wheel(-1, 20, 5)), 'extra'), (*join(wheel(1, 12, 0), wheel(-1, 12, 0)), 'extra')]))
    def cane(self):
        m = tube([(-.5, 0, 0), (-.5, .45, 0), (-.5, CANE - .02, 0)], .011, 5), tube([(-.5, CANE - .01, -.075), (-.5, CANE + .004, -.02), (-.5, CANE - .004, .035)], .014, 5); self.pieces.append(Raw('bag', [(*join(*m), 'extra')] * 2))
    def vee(self, on, deep=.71, wide=.046, tie=False, top=.866):
        """The shirt that shows where a jacket opens, with or without a tie."""
        H, k = self.g['height'], self.k; rows = [(0, 1), (.2, .92), (.45, .72), (.72, .42), (1, .04)]; y = lambda t: (top + (deep - top) * t) * H
        self.plate('inner', on, [(x * w * wide * k, y(t)) for t, w in rows for x in (-1, 0, 1)], [f for i in range(4) for a in (i * 3, i * 3 + 1) for f in ((a, a + 3, a + 1), (a + 1, a + 3, a + 4))], lift=.006)
        if tie: self.plate('detail', on, [(x * w * k, y(t)) for t, w in ((.02, .016), (.25, .014), (.6, .019), (.93, .021)) for x in (-1, 1)], [f for i in (0, 2, 4) for f in ((i, i + 2, i + 1), (i + 1, i + 2, i + 3))], lift=.013, near=False)
    def collar(self, grow=.012, tris=36, part='outer', y0=.846, y1=.884):
        H, k = self.g['height'], self.k; a, b = (.050, .054) if self.woman else (.060, .062); C = {'chest': .8, 'neck': .2}
        p = self.add(part, [Loft([((0, y0 * H, -.010), (a + .020) * k + grow, (b + .012) * k + grow, 2), ((0, (y0 + y1) / 2 * H, -.012), (a + .006) * k + grow, (b + .008) * k + grow, 2), ((0, y1 * H, -.014), a * k + grow * .7, b * k + grow * .7, 2), ((0, (y1 - .001) * H, -.014), a * k * .6, b * k * .6, 2)], (1, 0, 0), C)], tris, 0, fine=.006, soften=1, sculpt=lambda v, n: v - np.array([0, 1, 0]) * np.clip((v[:, 2:3] - .01) / .06, 0, 1) * .022)
        p.dark = .5; return p  # Its buried corners see no light at all, and would stain it like a beard.

# ---- the people --------------------------------------------------------------------------------------------------------
# Their order is their number in outfit.ts and in the crowd: add at the end.
COAT = [(.46, .170, .121, -.006), (.38, .168, .122, -.007), (.31, .170, .128, -.008), (.283, .169, .127, -.008)]
WCOAT = [(.46, .170, .118, -.008), (.38, .164, .120, -.008), (.30, .164, .124, -.008), (.27, .162, .123, -.008)]
def coat_man():
    t = Tailor(rig('long coat', 1.80, stride=0.740, pace=1.36)); t.head(beard=.45); t.hair('short', seed=2); w = (.071, .067, .057, .048)
    coat = t.coat([t.torso(.018, .52, COAT, folds=.007), t.sleeve(1, w), t.sleeve(-1, w)], .283, 400, 104); t.collar(.014)
    t.vee(coat, .72); t.hands(); t.trousers(130, 40, under=.292, worn=0); t.shoes(); return t
def tote_woman():
    t = Tailor(rig('jacket, jeans, tote', 1.68, True, stride=0.735, pace=1.32, right='strap'), True); t.head(); t.hair('long', 210, 44, seed=3); w = (.058, .053, .046, .037)
    jacket = t.coat([t.torso(.014, .50), t.sleeve(1, w), t.sleeve(-1, w)], .50, 260, 78, soften=3); t.collar(.008)
    t.vee(jacket, .72, .040); t.hands(); t.trousers(190, 60, hem=(.050, .055), under=.53); t.shoes(slim=.86, cuff=.034)
    g, k = t.g, t.k; x = -.215 * k; y = .585 * g['height']; g['bag'] = [x + .02, .80 * g['height'], -.01]
    t.add('bag', [Loft([((x, y + .13, -.05), .012, .13, 3.2), ((x, y + .08, -.05), .028, .150, 3.4), ((x, y - .06, -.05), .042, .148, 3.4), ((x, y - .11, -.05), .034, .138, 3.4), ((x, y - .112, -.05), .01, .05, 3)], (1, 0, 0), {'bag': 1})], 40, 12, fine=.008)
    for z in (.03, -.12): t.add('bag', [Loft([((x, y + .10, z), .007, .011, 2), ((-.185 * k, .72 * g['height'], z * .9), .007, .011, 2), ((-.140 * k, .845 * g['height'], z * .45 - .01), .008, .013, 2), ((-.120 * k, .850 * g['height'], z * .2 - .01), .008, .013, 2)], (1, 0, 0), between([(0, {'bag': 1}), (.5, {'bag': .5, 'chest': .5}), (1, {'chest': 1})]))], 14, 0, fine=.0045, soften=0)
    return t
def backpack_man():
    t = Tailor(rig('puffer and backpack', 1.76, stride=0.730, pace=1.34), wide=.97, deep=.98); t.head(); t.hair('curly', 200, 40, seed=5); w = (.070, .067, .059, .046); r = lambda v: np.sin(v[:, 1] * 2 * math.pi / .075)
    top = t.coat([t.torso(.022, .505), t.sleeve(1, w, crease=.006), t.sleeve(-1, w, crease=.006)], .505, 300, 80, sculpt=lambda v, n: v + n * (np.abs(r(v)) ** .5 * .007 - .005)[:, None] * (np.abs(v[:, 0:1]) < .20)); t.collar(.014, 44, y1=.884)
    t.backpack(top); t.hands(); t.trousers(170, 52, fit=.94, hem=(.044, .052), under=.535); t.shoes(high=.095); return t
def dress_woman():
    t = Tailor(rig('dress and handbag', 1.70, True, stride=0.720, pace=1.24, share=.6, left='carry'), True); t.head(); t.hair('bun', 160, 30, seed=7); w = (.050, .044, .038, .030)
    t.coat([t.torso(.007, .57, [(.52, .166, .116, -.006), (.45, .168, .120, -.006), (.36, .168, .126, -.008), (.315, .167, .126, -.008)], folds=.009), t.sleeve(1, w), t.sleeve(-1, w)], .315, 380, 100)
    t.hands(); t.legs(under=.327); t.shoes(slim=.80, cuff=.030, high=.055, tris=36); t.case(1, (.030, .13, .095), 36, handle=.10); return t
def shirt_man():
    t = Tailor(rig('shirt, phone, bald', 1.82, stride=0.700, pace=1.18, right='phone'), wide=.98, deep=.98); t.head(150, 40, beard=.35, stubble=.30); w = (.060, .056, .047, .037)
    t.coat([t.torso(.009, .555), t.sleeve(1, w, .80), t.sleeve(-1, w, .80)], .555, 250, 74, 'inner'); t.collar(.004, 32, 'inner'); t.hands(44, 10, start=.76); t.phone(-1); t.trousers(200, 60, under=.59); t.shoes(); return t
def scarf_woman():
    t = Tailor(rig('coat, scarf, coffee', 1.65, True, stride=0.735, pace=1.27, left='cup'), True); t.head(); t.hair('bob', 180, 40, seed=4); w = (.064, .060, .052, .042)
    t.coat([t.torso(.017, .52, WCOAT, folds=.007), t.sleeve(1, w), t.sleeve(-1, w)], .27, 390, 100); t.scarf(); t.hands(); t.cup(1); t.trousers(110, 38, hem=(.042, .048), under=.279, worn=0); t.shoes(high=.12, slim=.88, cuff=.044); return t
def headscarf_woman():
    t = Tailor(rig('headscarf, long jacket, trousers', 1.64, True, stride=0.730, pace=1.22, share=.6), True); t.head(130, 28, ears=False); t.headscarf(); w = (.060, .055, .049, .040)
    t.coat([t.torso(.014, .52, [(.46, .172, .118, -.008), (.40, .170, .120, -.008), (.375, .169, .120, -.008)], folds=.006), t.sleeve(1, w), t.sleeve(-1, w)], .375, 330, 84); t.hands(); t.trousers(160, 48, fit=1.08, hem=(.060, .064), under=.385, worn=0); t.shoes(slim=.84, cuff=.034); return t
def suit_man():
    t = Tailor(rig('suit and briefcase', 1.77, stride=0.740, pace=1.33, share=.7, right='carry'), wide=1.0, deep=1.04); t.head(); t.hair('wave', seed=6); w = (.066, .061, .052, .043)
    jacket = t.coat([t.torso(.014, .475), t.sleeve(1, w), t.sleeve(-1, w)], .475, 280, 80); t.collar(.010, y1=.876); t.vee(jacket, .69, .050, tie=True); t.hands(); t.trousers(180, 56, under=.505, worn=0); t.shoes(slim=.94); t.case(-1, (.032, .185, .135)); return t
def cap_man():
    t = Tailor(rig('hoodie and cap', 1.73, stride=0.720, pace=1.27, share=.6, left='pocket', right='pocket')); t.head(beard=.55); t.hair('crop', 50, 14, under=.62); t.cap(); w = (.067, .064, .056, .044)
    H, k = t.g['height'], t.k; hood = Loft([((0, .872 * H, -.040 * k), .070 * k, .050 * k, 2), ((0, .855 * H, -.055 * k), .098 * k, .070 * k, 2.2), ((0, .825 * H, -.085 * k), .092 * k, .058 * k, 2.2), ((0, .79 * H, -.10 * k), .055 * k, .035 * k, 2)], (1, 0, 0), {'chest': 1})
    t.coat([t.torso(.018, .505), hood, t.sleeve(1, w, crease=.006), t.sleeve(-1, w, crease=.006)], .505, 320, 88); t.hands(20, 0); t.trousers(190, 60, fit=1.02, hem=(.052, .058), under=.535); t.shoes(high=.10); return t
def skirt_woman():
    t = Tailor(rig('blouse and skirt', 1.72, True, stride=0.725, pace=1.27, share=.6, right='cup'), True); t.head(); t.hair('tail', 160, 30, seed=9); w = (.054, .052, .046, .032)
    t.coat([t.torso(.007, .60), t.sleeve(1, w), t.sleeve(-1, w)], .60, 230, 68, 'inner'); t.collar(.002, 26, 'inner'); t.skirt([(.52, .174, .120, -.006), (.44, .174, .124, -.006), (.355, .171, .126, -.008), (.335, .170, .125, -.008)], 180, 56, folds=.008, over=.004); t.hands(); t.cup(-1); t.legs(100, 32, under=.347); t.shoes(slim=.80, cuff=.030, high=.055, tris=36); return t
def cane_man():
    t = Tailor(rig('short coat and cane', 1.71, stride=.60, pace=.92, share=.12, right='cane', extra='cane'), wide=1.0, deep=1.08); t.head(); t.hair('thin', 120, 28, seed=8); w = (.066, .062, .053, .045)
    coat = t.coat([t.torso(.018, .52, [(.46, .172, .124, -.006), (.42, .172, .125, -.006)], folds=.005), t.sleeve(1, w), t.sleeve(-1, w)], .42, 320, 88); t.collar(.012); t.vee(coat, .74, .042); t.hands(); t.trousers(170, 54, fit=1.04, under=.46, worn=0); t.shoes(); t.cane(); return t
def chair_man():
    t = Tailor(rig('wheelchair', 1.76, stride=2 * math.pi * WHEEL / 1.76, pace=1.25, share=.12, left='wheel', right='wheel', extra='chair')); t.head(beard=.4); t.hair('short', seed=11); w = (.066, .062, .053, .042)
    t.coat([t.torso(.014, .52), t.sleeve(1, w), t.sleeve(-1, w)], .52, 260, 76); t.collar(.006); t.hands(); t.trousers(190, 60, fit=.98); t.shoes(high=.095); t.chair(); return t
EVERYONE = [coat_man, tote_woman, backpack_man, dress_woman, shirt_man, scarf_woman, headscarf_woman, suit_man, cap_man, skirt_woman, cane_man, chair_man]
