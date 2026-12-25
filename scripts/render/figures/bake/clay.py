"""Modelling by numbers. A body is a set of pieces (a coat, the hair, a shoe). Each piece is a few lofts, tubes through
measured rings, melted into one skin a few millimetres fine, sculpted, then cut down to a handful of triangles that keep
the fine skin's light: its normals, and how much sky each point sees.
Metres; y up, the person faces +z, x is their left. The same numbers as motion.ts."""
import math, bpy, numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree

PARTS = ['skin', 'hair', 'outer', 'inner', 'lower', 'shoes', 'bag', 'detail']
B = {n: i for i, n in enumerate('pelvis spine chest neck head armL foreL handL armR foreR handR thighL shinL footL toeL thighR shinR footR toeR coatFL coatFR coatBL coatBR hair bag extra'.split())}

def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)

def curve(keys, t):
    """A smooth line through rows of numbers, eased so it never overshoots them by much."""
    n = len(keys); i = min(int(t), n - 2); f = t - i; p = [keys[min(n - 1, max(0, i + d))] for d in (-1, 0, 1, 2)]
    m1, m2 = (p[2] - p[0]) / 2, (p[3] - p[1]) / 2
    return p[1] * (2 * f**3 - 3 * f * f + 1) + m1 * (f**3 - 2 * f * f + f) + p[2] * (3 * f * f - 2 * f**3) + m2 * (f**3 - f * f)

class Loft:
    """rings: (centre xyz, half width along `across`, half depth, squareness 2..4). bones(k, angle, point) -> {bone: weight};
    k runs 0..1 down the rings. fold(k, angle) -> metres pushed out."""
    def __init__(self, rings, across, bones, fold=None, seg=44, fine=7):
        keys = np.array([[*c, a, b, n] for c, a, b, n in rings], float); steps = (len(keys) - 1) * fine
        rows = np.array([curve(keys, i / fine) for i in range(steps)] + [keys[-1]]); rows[:, 3:5] = np.maximum(rows[:, 3:5], .002)
        self.v, self.w, self.f = [], [], []; across = np.array(across, float)
        for i, row in enumerate(rows):
            t = rows[min(steps, i + 1), :3] - rows[max(0, i - 1), :3]; t /= np.linalg.norm(t) or 1
            u = across - t * across.dot(t); u /= np.linalg.norm(u); w = np.cross(u, t)
            for s in range(seg):
                q = 2 * math.pi * s / seg; c, d = math.cos(q), math.sin(q); e = 2 / row[5]; out = fold(i / steps, q) if fold else 0
                p = row[:3] + u * (row[3] + out) * math.copysign(abs(c) ** e, c) + w * (row[4] + out) * math.copysign(abs(d) ** e, d)
                self.v.append(p); self.w.append(bones(i / steps, q, p) if callable(bones) else bones)
        n = len(rows)
        for i in range(n - 1):
            for s in range(seg):
                a, b = i * seg + s, i * seg + (s + 1) % seg; self.f.append((a, b, b + seg, a + seg))
        self.f += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]

def ball(c, half, bones, seg=20):
    c = np.array(c, float); rows = []
    for i in range(9):
        a = math.pi * (i + .02) / 8.04; rows.append((c + [0, half[1] * math.cos(a), 0], half[0] * math.sin(a), half[2] * math.sin(a), 2))
    return Loft(rows, (1, 0, 0), bones, seg=seg, fine=3)

def between(keys):
    """Bones along a loft: keys (k, {bone: weight}) mixed in between."""
    def at(k, *_):
        for (a, x), (b, y) in zip(keys, keys[1:]):
            if k <= b:
                t = smooth((k - a) / max(1e-6, b - a)); out = {n: v * (1 - t) for n, v in x.items()}
                for n, v in y.items(): out[n] = out.get(n, 0) + v * t
                return out
        return keys[-1][1]
    return at

def mesh_of(verts, faces):
    m = bpy.data.meshes.new('m'); m.from_pydata([tuple(v) for v in verts], [], faces); m.validate(); o = bpy.data.objects.new('m', m); bpy.context.collection.objects.link(o); return o
def modified(o):
    m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return m
def arrays(m):
    v = np.empty(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', v); m.calc_loop_triangles(); t = np.empty(len(m.loop_triangles) * 3, 'i'); m.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3).astype(float), t.reshape(-1, 3)
def normals(v, t):
    n = np.zeros_like(v); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

class Piece:
    """A finished piece: the fine skin and the cut-down ones."""
    def __init__(self, part, lofts, tris, far, fine=.007, soften=4, sculpt=None, keep=None, tone=None, save=None):
        self.tone, self.save = tone, save; self.dark = {'bag': .72, 'detail': .7}.get(part, .12); self.part = PARTS.index(part); vs, fs, self.src, self.sw = [], [], [], []
        for l in lofts:
            o = len(vs); vs += list(l.v); fs += [tuple(i + o for i in f) for f in l.f]; self.src += list(l.v); self.sw += list(l.w)
        o = mesh_of(vs, fs); r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = fine; r.adaptivity = 0
        if soften: s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = soften
        v, t = arrays(modified(o))
        if sculpt: v = sculpt(v, normals(v, t))
        if keep is not None: t = t[keep(v[t].mean(1))]
        self.hv, self.ht, self.hn = v, t, normals(v, t); self.tree = BVHTree.FromPolygons([Vector(p) for p in v], t.tolist())
        self.kd = kdtree.KDTree(len(self.src))
        for i, p in enumerate(self.src): self.kd.insert(p, i)
        self.kd.balance(); self.lods = [self.cut(tris), self.cut(far)]
    def cut(self, tris):
        if not tris: return None
        o = mesh_of(self.hv, self.ht.tolist()); d = o.modifiers.new('d', 'DECIMATE')
        if self.save is not None:
            g = o.vertex_groups.new(name='less'); w = np.clip(self.save(self.hv), 0, 1)
            for i, x in enumerate(w): g.add([i], float(1 - x * .93), 'REPLACE')
            d.vertex_group = 'less'; d.vertex_group_factor = 1.0
        d.ratio = tris / len(self.ht); d.use_collapse_triangulate = True
        v, t = arrays(modified(o)); used = np.unique(t); back = np.zeros(len(v), int); back[used] = np.arange(len(used)); v, t = v[used], back[t]
        n = np.array([self.normal(p) for p in v]); return v, t, n, [self.weights(p) for p in v]
    def normal(self, p):
        q, _, f, _ = self.tree.find_nearest(Vector(p)); a = self.ht[f]; k = np.array([1 / (np.linalg.norm(self.hv[i] - np.array(q)) + 1e-5) for i in a]); n = (self.hn[a] * k[:, None]).sum(0); return n / np.linalg.norm(n)
    def weights(self, p):
        w = {}
        for _, i, d in self.kd.find_n(Vector(p), 14):
            for b, x in self.sw[i].items(): w[b] = w.get(b, 0) + x / (d + .006) ** 2
        top = sorted(((x, b) for b, x in w.items() if x > 0), reverse=True)[:4]; s = sum(x for x, _ in top); return [(B[b], x / s) for x, b in top]

class Plate:
    """A thin patch laid on another piece as seen from the front (or the back): a shirt's V, a tie, a strap."""
    def __init__(self, part, on, points, faces, lift=.007, back=False, near=True):
        self.part = PARTS.index(part); s = -1 if back else 1; self.lods = []
        self.hv, self.dark, self.tone = None, .35, None
        for lod in (0, 1):
            if lod and not near: self.lods.append(None); continue
            v0, t0, *_ = on.lods[lod]; low = BVHTree.FromPolygons([Vector(p) for p in v0], t0.tolist()); out = []
            for x, y in points:
                hits = [h[0].z * s for tr in (low, on.tree) for dx, dy in ((0, 0), (.012, 0), (-.012, 0), (0, .014), (0, -.014)) if (h := tr.ray_cast(Vector((x + dx, y + dy, s)), Vector((0, 0, -s))))[0]]
                out.append((x, y, s * (max(hits) + lift)) if hits else (x, y, s * .05))
            v = np.array(out); t = np.array([f if s > 0 else f[::-1] for f in faces]); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t[f[:, 2] * s < 0] = t[f[:, 2] * s < 0][:, ::-1]
            self.lods.append((v, t, np.array([on.normal(p) for p in v]), [on.weights(p) for p in v]))

def shade(pieces, rays=160):
    """How much open sky and lit ground each corner sees past the rest of the body, 0 to 1."""
    vs, ts = [], []; o = 0
    for p in pieces:
        if p.hv is None: continue
        vs += [Vector(v) for v in p.hv]; ts += (p.ht + o).tolist(); o += len(p.hv)
    tree = BVHTree.FromPolygons(vs, ts); g = math.pi * (3 - 5 ** .5); dirs = []
    for i in range(rays): r = math.sqrt((i + .5) / rays); dirs.append((r * math.cos(g * i), r * math.sin(g * i), math.sqrt(1 - r * r)))
    for p in pieces:
        for k, lod in enumerate(p.lods):
            if lod is None: continue
            v, t, n, w = lod; ao = []
            for q, m in zip(v, n):
                m = Vector(m); a = m.orthogonal().normalized(); b = m.cross(a); start = Vector(q) + m * .012; hit = 0
                for x, y, z in dirs:
                    h = tree.ray_cast(start, a * x + b * y + m * z, .7)
                    if h[0] is not None: hit += 1 - h[3] / .7 * .6
                ao.append(1 - hit / rays)
            p.lods[k] = (v, t, n, w, [max(a, p.dark) for a in ao])

class Raw:
    """Plain geometry that is already as light as it should be: a wheel, a cane. lods: (points, triangles, bone) each."""
    def __init__(self, part, lods, ao=.85):
        self.part, self.hv, self.dark, self.tone, self.lods = PARTS.index(part), None, ao, None, []
        for l in lods:
            if l is None: self.lods.append(None); continue
            v, t, bone = np.array(l[0], float), np.array(l[1]), l[2]; self.lods.append((v, t, normals(v, t), [[(B[bone], 1)]] * len(v)))
def tube(points, thick, sides=4, closed=False):
    """A bent rod through points."""
    p = np.array(points, float); n = len(p); v, t = [], []
    for i in range(n):
        d = p[(i + 1) % n if closed else min(n - 1, i + 1)] - p[(i - 1) % n if closed else max(0, i - 1)]; d /= np.linalg.norm(d); a = np.cross(d, [1, 0, 0] if abs(d[0]) < .8 else [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(d, a)
        for k in range(sides): q = 2 * math.pi * (k + .5) / sides; v.append(p[i] + (a * math.cos(q) + b * math.sin(q)) * thick)
    for i in range(n if closed else n - 1):
        for k in range(sides): a, b = i * sides + k, i * sides + (k + 1) % sides; c, d = (a + sides) % len(v), (b + sides) % len(v); t += [(a, b, d), (a, d, c)]
    if not closed: t += [(0, k + 1, k) for k in range(1, sides - 1)] + [((n - 1) * sides, (n - 1) * sides + k, (n - 1) * sides + k + 1) for k in range(1, sides - 1)]
    return v, t
def join(*parts):
    v, t = [], []
    for a, b in parts: o = len(v); v += list(a); t += [tuple(i + o for i in f) for f in b]
    return v, t
