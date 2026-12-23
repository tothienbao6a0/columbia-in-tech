"""One still life under one light. blender -b -P scene.py -- <set> <sky|sun|shape|height> <samples> <pixels wide> <work folder>"""
import math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shared import *  # noqa: E402,F403

SET, LIGHT, SAMPLES, WIDE, WORK = sys.argv[sys.argv.index('--') + 1:][:5]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
to_sun = Vector(SUN)
f = float


# ── Making things ──
def solid(name, verts, faces, material, sub=0, flat=False):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    m.update()
    o = bpy.data.objects.new(name, m)
    S.collection.objects.link(o)
    m.materials.append(material)
    m.polygons.foreach_set('use_smooth', [not flat] * len(m.polygons))
    if sub:
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = sub
    return o


def turned(name, profile, material, at=(0, 0, 0), n=192, sub=2, wobble=0., seed=0., inner=None):
    """Thrown on a wheel: a profile turned round, a little uneven. `inner` moves points of the wall in or out."""
    v, q, k = [], [], len(profile)
    for i in range(n):
        a = 2 * math.pi * i / n
        for j, (r, z) in enumerate(profile):
            w = 1 + wobble * noise.noise(Vector((math.cos(a) * 1.1 + seed, math.sin(a) * 1.1, z * .12)))
            if inner and j > k * .52:
                w *= 1 + f(inner(a, z)) / max(r, .5)
            lift = wobble * .56 * r * noise.noise(Vector((math.cos(a) * .9, math.sin(a) * .9 + seed, 3.1))) if name == 'plate' and z > 1.2 else 0
            v.append((at[0] + r * w * math.cos(a), at[1] + r * w * math.sin(a), at[2] + z + lift))
    for i in range(n):
        for j in range(k - 1):
            a, b, c, d = i * k + j, i * k + j + 1, ((i + 1) % n) * k + j + 1, ((i + 1) % n) * k + j
            q.append((a, d, c, b))
    return solid(name, v, q, material, sub)


def rod(name, length, shape, material, n=220, m=22, square=.72, round_=1.):
    """shape(t) -> x of the middle, half width, height of the middle, thickness; t runs 0 to 1 along y."""
    v, q, ring = [], [], 2 * m
    for i in range(n + 1):
        t = i / n
        x0, w, z, thick = shape(t)
        for j in range(ring):
            a = 2 * math.pi * j / ring
            c, s = math.cos(a), math.sin(a)
            v.append((x0 + w * math.copysign(abs(c) ** square, c), t * length, z + thick * .5 * math.copysign(abs(s) ** round_, s)))
    for i in range(n):
        q += [(i * ring + j, i * ring + (j + 1) % ring, (i + 1) * ring + (j + 1) % ring, (i + 1) * ring + j) for j in range(ring)]
    q += [tuple(range(ring))[::-1], tuple(n * ring + j for j in range(ring))]
    return solid(name, v, q, material, 1)


def forged(name, length, half, inside, middle, thick, edge, material, step=.045):
    """Cut from sheet and forged: inside(x, y) is how far in from the outline, middle and thick shape the metal, edge is how wide it is rounded over."""
    xs, ys = np.arange(-half, half + step, step), np.arange(-step, length + 2 * step, step)
    X, Y = np.meshgrid(xs, ys)
    d = inside(X, Y)
    e = 1e-3
    for _ in range(6):  # pull the outermost points onto the outline
        gx, gy = (inside(X + e, Y) - inside(X - e, Y)) / (2 * e), (inside(X, Y + e) - inside(X, Y - e)) / (2 * e)
        g = np.maximum(gx * gx + gy * gy, .2)
        near = (d < 0) & (d > -step * 1.6)
        X, Y = np.where(near, X - gx * d / g, X), np.where(near, Y - gy * d / g, Y)
        d = inside(X, Y)
    use = d > -1e-3
    h = thick(X, Y) * .5 * np.sqrt(np.clip(1 - (1 - np.clip(d / edge(Y), 0, 1)) ** 2, 0, 1))
    z, k, w = middle(X, Y), X.size, X.shape[1]
    v = [*zip(X.ravel(), Y.ravel(), (z + h).ravel()), *zip(X.ravel(), Y.ravel(), (z - h).ravel())]
    q = []
    for j in range(X.shape[0] - 1):
        for i in range(w - 1):
            c = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
            keep = [a * w + b for a, b in c if use[a, b]]
            if len(keep) > 2:
                q += [tuple(keep), tuple(k + p for p in keep[::-1])]
    o = solid(name, v, q, material)
    m = o.modifiers.new('w', 'WELD')
    m.merge_threshold = .004
    return o


def lay(objects, at, turn=0., z=0.):
    for o in objects if isinstance(objects, (list, tuple)) else [objects]:
        o.location, o.rotation_euler = (*at, z), (0, 0, turn)


# ── Materials ──
def matter(name, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    for k, v in inputs.items():
        p.inputs[k.replace('_', ' ')].default_value = v
    return m, p, m.node_tree


def bump(tree, p, scale, strength, depth, kind='ShaderNodeTexNoise', detail=4):
    t, c, b = tree.nodes.new(kind), tree.nodes.new('ShaderNodeTexCoord'), tree.nodes.new('ShaderNodeBump')
    t.inputs['Scale'].default_value = scale
    if 'Detail' in t.inputs:
        t.inputs['Detail'].default_value = detail
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = strength, depth
    tree.links.new(c.outputs['Object'], t.inputs['Vector'])
    tree.links.new(t.outputs[0], b.inputs['Height'])
    tree.links.new(b.outputs[0], p.inputs['Normal'])


LINEN, CLAY, PAPER = (.80, .785, .75, 1), (.85, .838, .81, 1), (.90, .862, .785, 1)
linen, linen_p, linen_t = matter('linen', Base_Color=LINEN, Roughness=1., Specular_IOR_Level=0.)
clay, clay_p, clay_t = matter('clay', Base_Color=CLAY, Roughness=.4, Coat_Weight=.6, Coat_Roughness=.09)
bump(clay_t, clay_p, .55, .5, .05, detail=2)
paper, paper_p, paper_t = matter('paper', Base_Color=PAPER, Roughness=.95, Specular_IOR_Level=.15)
bump(paper_t, paper_p, 9., .22, .03, detail=6)
steel = matter('steel', Base_Color=(.86, .83, .79, 1), Metallic=1., Roughness=.17)[0]
gold = matter('gold', Base_Color=(.93, .74, .42, 1), Metallic=1., Roughness=.16)[0]
resin = matter('resin', Base_Color=(.012, .022, .06, 1), Roughness=.22, Coat_Weight=1., Coat_Roughness=.03)[0]
fruit, fruit_p, fruit_t = matter('fruit', Base_Color=(.90, .30, .025, 1), Roughness=.42, Subsurface_Weight=.35, Subsurface_Radius=(1., .35, .08), Subsurface_Scale=.5, Coat_Weight=.15, Coat_Roughness=.25)
bump(fruit_t, fruit_p, 4.2, .28, .06, 'ShaderNodeTexVoronoi')
leaf = matter('leaf', Base_Color=(.045, .115, .03, 1), Roughness=.38, Coat_Weight=.2)[0]
stem = matter('stem', Base_Color=(.16, .13, .05, 1), Roughness=.8)[0]
glass = bpy.data.materials.new('glass')
glass.use_nodes = True
g = glass.node_tree
g.nodes.clear()
out, surface, volume = (g.nodes.new(n) for n in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfGlass', 'ShaderNodeVolumeAbsorption'))
surface.inputs['IOR'].default_value, surface.inputs['Roughness'].default_value = IOR, 0
volume.inputs['Color'].default_value, volume.inputs['Density'].default_value = (*TINT, 1), DENSITY
g.links.new(surface.outputs[0], out.inputs['Surface'])
g.links.new(volume.outputs[0], out.inputs['Volume'])


# ── Things ──
def plate(at, r=13.5, seed=2.):
    k = r / 13.5
    top = [(.001, .72), (3, .70), (6, .72), (8.6, .80), (9.7, .95), (10.6, 1.25), (11.6, 1.6), (12.7, 1.86), (13.25, 2)]
    under = [(13.5, 2.02), (13.62, 1.9), (13.5, 1.74), (12.4, 1.42), (11, 1), (9.6, .42), (8.7, .30), (8.3, .04), (7.8, .04), (7.5, .3), (3, .34), (.001, .34)]
    return turned('plate', [(a * k, b) for a, b in top + under], clay, (*at, 0), wobble=.010, seed=seed)


def tumbler(at):
    return turned('glass', [(f(r) + 1e-4, f(z)) for r, z in spline(TUMBLER)], glass, (*at, 0), 256, 0, WOBBLE, 5., flute)


def arch(y, up, over, down, high, tip):
    """The side view of cutlery: flat handle, a rise at the neck, down again, and a lift at the tip."""
    return .16 + high * smooth(up, over, y) * (1 - smooth(over + .7, down, y)) + tip * smooth(down, down + 3.3, y)


def fork(at, turn):
    L, root, tines = 20.6, 15.5, ((-.946, .178), (-.305, .148), (.305, .148), (.946, .178))  # each tine's middle and half its width where its point begins

    def width(y):
        return .43 - .17 * smooth(1.5, 9.5, y) + .945 * smooth(11.2, 14.9, y) - .10 * smooth(15.5, 20.5, y)

    def inside(x, y):
        slope = np.abs(width(y + .01) - width(y - .01)) / .02
        d = (width(y) - np.abs(x)) / np.sqrt(1 + slope ** 2)
        d = np.minimum(d, np.where(y < .43, .43 - np.hypot(x, y - .43), 9))
        for c in (-.61, 0, .61):  # the slots, round at the root and opening toward the tips
            s = .125 + .045 * np.clip((y - root) / 5, 0, 1)
            d = np.minimum(d, np.where(y > root, np.abs(x - c), np.hypot(x - c, y - root)) - s)
        tip = np.clip((y - (L - 1.5)) / 1.5, 0, 1)
        tine = np.max([half * np.sqrt(np.clip(1 - tip ** 2.2, 0, 1)) - np.abs(x - c) for c, half in tines], 0)
        return np.where(y > L - 1.5, np.minimum(d, tine), np.minimum(d, L - y))
    o = forged('fork', L, 1.4, inside,
               lambda x, y: arch(y, 6, 12.6, 17, .95, .42) + .16 * (x / 1.2) ** 2 * smooth(12, 14.8, y),
               lambda x, y: .36 - .13 * smooth(11, 15, y) - .06 * smooth(16, 20.5, y),
               lambda y: .40 - .17 * smooth(2, 9, y) - .10 * smooth(11, 14.5, y), steel, .018)
    lay(o, at, turn)


def spoon(at, turn):
    L, c, a, b = 14., 11.75, 1.40, 2.22

    def inside(x, y):
        v = (y - c) / b
        bowl = (1 - np.sqrt((x / (a * (1 - .10 * v))) ** 2 + v * v)) * a
        handle = np.minimum(.36 - .19 * smooth(1, 8, y) - np.abs(x), np.where(y < .36, .36 - np.hypot(x, y - .36), 9))
        handle = np.minimum(handle, c - y)
        k = .28
        h = np.clip(.5 + .5 * (bowl - handle) / k, 0, 1)
        return handle * (1 - h) + bowl * h + k * h * (1 - h)
    o = forged('spoon', L, 1.7, inside,
               lambda x, y: .16 + .62 * smooth(3.5, 8.8, y) - .12 * smooth(9.6, 12.5, y) - .50 * np.clip(1 - (x / a) ** 2 - ((y - c) / b) ** 2, 0, 1),
               lambda x, y: .30 - .12 * smooth(8, 10, y), lambda y: .34 - .16 * smooth(2, 8, y) - .08 * smooth(9, 10, y), steel, .04)
    lay(o, at, turn)


def clementine(at, z0, r0=2.75, turn=.4):
    n, m, v, q = 128, 80, [], []
    for i in range(m + 1):
        p = math.pi * i / m
        for j in range(n):
            a = 2 * math.pi * j / n
            d = Vector((math.sin(p) * math.cos(a), math.sin(p) * math.sin(a), math.cos(p)))
            r = r0 * (1 + .022 * noise.noise(d * 1.4 + Vector((4, 1, 7))))
            z = d.z * .86 * r - .36 * math.exp(-(p / .22) ** 2) + .18 * math.exp(-((math.pi - p) / .25) ** 2)
            z -= .07 * math.exp(-(p / .5) ** 2) * math.cos(a * 8) * (p > .05)
            v.append((d.x * r, d.y * r, z))
    for i in range(m):
        q += [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for j in range(n)]
    o = solid('fruit', v, q, fruit, 1)
    o.location, o.rotation_euler = (*at, z0 + r0 * .86 - .03), (.18, -.22, turn)
    s = rod('stem', .9, lambda t: (.1 * t, .13 - .03 * t, 0, .24), stem, 20, 8, .72, .8)
    s.parent, s.location, s.rotation_euler = o, (0, 0, r0 * .84 - .45), (math.radians(70), 0, .6)
    n, m, v, q = 40, 14, [], []
    for i in range(n + 1):
        t = i / n
        w = 1.25 * math.sin(math.pi * t ** .85) ** .8 * (1 - .25 * t) if 0 < t < 1 else .02
        for j in range(m + 1):
            u = -1 + 2 * j / m
            v.append((u * w + .25 * math.sin(t * 2.6), t * 5.2, .55 * math.sin(t * 2.5) - .7 * t * t + abs(u) * w * .32 - .025 * math.cos(t * 40) * abs(u)))
    for i in range(n):
        q += [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for j in range(m)]
    l = solid('leaf', v, q, leaf, 1)
    l.modifiers.new('t', 'SOLIDIFY').thickness = .035
    l.parent, l.location, l.rotation_euler = o, (.1, .15, r0 * .84 - .1), (.12, .1, 1.)


def cup():
    coffee, p, t = matter('coffee', Base_Color=(.03, .012, .005, 1), Roughness=.03, IOR=1.34)
    where, flat, far, speck, add, span, ramp = (t.nodes.new('ShaderNode' + n) for n in ('TexCoord', 'VectorMath', 'VectorMath', 'TexNoise', 'Math', 'MapRange', 'ValToRGB'))
    flat.operation, far.operation, add.operation = 'MULTIPLY', 'LENGTH', 'MULTIPLY_ADD'
    flat.inputs[1].default_value, add.inputs[1].default_value = (1, 1, 0), .9
    speck.inputs['Scale'].default_value, speck.inputs['Detail'].default_value = 1.3, 5
    span.inputs[1].default_value, span.inputs[2].default_value = 3.3, 4.6
    for a, b in ((where.outputs['Object'], flat.inputs[0]), (flat.outputs[0], far.inputs[0]), (where.outputs['Object'], speck.inputs['Vector']), (speck.outputs[0], add.inputs[0]),
                 (far.outputs['Value'], add.inputs[2]), (add.outputs[0], span.inputs[0]), (span.outputs[0], ramp.inputs[0]), (ramp.outputs[0], p.inputs['Base Color'])):
        t.links.new(a, b)
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = .25, (.022, .009, .004, 1), .95, (.22, .095, .032, 1)
    e.new(.62).color = (.05, .02, .008, 1)
    turned('plate', [(.001, .62), (2.2, .62), (2.75, .66), (3.1, .84), (4.2, .98), (5.6, 1.25), (6.9, 1.68), (7.5, 1.95), (7.72, 1.98), (7.78, 1.86), (7.6, 1.7), (6.6, 1.2),
                     (5.2, .72), (4.3, .42), (4.1, .04), (3.7, .04), (3.5, .3), (.001, .3)], clay, wobble=.008, seed=4)
    turned('cup', [(.001, 1.15), (1.4, 1.18), (2.4, 1.5), (3.2, 2.3), (3.75, 3.6), (4, 5), (4.12, 6.3), (4.2, 6.62), (4.3, 6.66), (4.36, 6.55), (4.3, 5.2), (4.05, 3.5), (3.5, 2.05),
                   (2.75, 1.2), (2.4, .98), (2.35, .68), (2.05, .66), (1.9, .85), (.001, .85)], clay, wobble=.008, seed=9)
    turned('coffee', [(.001, 5.35), (2, 5.35), (3.7, 5.36), (3.98, 5.42), (4.05, 5.5)], coffee, n=96)
    v, q, th, n, m = [], [], math.radians(-28), 60, 16
    for i in range(n + 1):
        a = math.radians(128 - 256 * i / n)
        r, z = 5.05 + 1.5 * math.cos(a), 4.05 + 1.45 * math.sin(a)
        for j in range(m):
            b = 2 * math.pi * j / m
            u, w = .17 * math.cos(b), .42 * math.sin(b) * (1 + .25 * abs(math.sin(a)))
            v.append(((r + u * math.cos(a)) * math.cos(th) - w * math.sin(th), (r + u * math.cos(a)) * math.sin(th) + w * math.cos(th), z + u * math.sin(a)))
    for i in range(n):
        q += [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for j in range(m)]
    solid('cup', v, q, clay, 1)


def pen(at, turn):
    """A fountain pen, open: navy, with a gold nib."""
    r = .60
    def body(t):
        y = t * 11.6
        w = r * (1 - .20 * f(smooth(3.4, 0, y))) * (math.sqrt(max(0, 1 - (1 - y / .5) ** 2)) if y < .5 else 1)
        w *= 1 - .10 * f(smooth(7.6, 8.9, y)) - .20 * f(smooth(8.9, 9.05, y)) - .10 * f(smooth(9.1, 11.2, y)) + .05 * f(smooth(11.2, 11.5, y))
        return 0, max(w, .01), r, 2 * max(w, .01)
    parts = [rod('pen', 11.6, body, resin, 420, 32, 1.)]
    def band(y0, y1, w):
        o = rod('band', y1 - y0, lambda t: (0, w * (1 - .02 * (2 * t - 1) ** 4), r, 2 * w * (1 - .02 * (2 * t - 1) ** 4)), gold, 12, 32, 1.)
        o.data.transform(Matrix.Translation((0, y0, 0)))
        parts.append(o)
    band(8.86, 9.02, r * .92)
    band(.62, .70, r * .905)
    def nib(x, y):
        w = .40 * np.sqrt(np.clip(y / .5, .3, 1)) * (1 - smooth(.9, 2.75, y) * .93)
        d = w - np.abs(x)
        slit = np.where(y > 1.15, np.abs(x) - .012, np.hypot(x, y - 1.05) - .085)
        return np.minimum(np.minimum(d, 2.75 - y), slit)
    o = forged('nib', 2.75, .5, nib, lambda x, y: r + .33 - .10 * smooth(.6, 2.7, y) - 1.0 * x * x, lambda x, y: .05 + 0 * x, lambda y: .03 + 0 * y, gold, .025)
    o.data.transform(Matrix.Translation((0, 11.35, 0)))
    parts.append(o)
    feed = rod('feed', 1.9, lambda t: (0, .22 * (1 - .75 * t), r + .10 - .05 * t, .34 * (1 - .7 * t)), resin, 30, 12)
    feed.data.transform(Matrix.Translation((0, 11.4, 0)))
    parts.append(feed)
    lay(parts, at, turn)


def ragged(x, seed):
    """The torn edge of handmade paper."""
    return .045 * noise.noise(Vector((x * 1.3, seed, 0))) + .030 * noise.noise(Vector((x * 4.1, seed, 5)))


def tent(at, turn=0., wide=8., seed=0., deep=3.45, high=.45, slant=0., curl=.14, z=0.):
    """A place card, folded: its long face leans back toward the fold, a short leg behind holds it
    up. It has been lying flat, so it hardly rises, and by `slant` more at one end than the other;
    `curl` lifts a front corner."""
    n, face, bend, leg, v, q = 90, 34, 10, 10, [], []
    rows = face + bend + leg + 1
    rise = math.atan2(high, deep)
    for i in range(n + 1):
        u = -1 + 2 * i / n
        h = high * (1 + slant * u + .035 * noise.noise(Vector((u * 1.2, seed, 9))))
        for j in range(rows):
            if j <= face:
                t = j / face
                y, zz = deep * t, h * t - .04 * math.sin(math.pi * t) * (1 + .5 * math.sin(seed * 5 + u * 2)) + curl * (1 - t) ** 3 * max(0, u * math.cos(seed * 7)) ** 2 + .035
            elif j <= face + bend:
                a = (j - face) / bend * math.radians(118)
                k = .13
                y, zz = deep + k * (math.sin(a - rise) + math.sin(rise)), h + .035 + k * (math.cos(a - rise) - math.cos(rise))
            else:
                t = (j - face - bend) / leg
                y0, z0 = deep + .13 * (math.sin(math.radians(118) - rise) + math.sin(rise)), h + .035 + .13 * (math.cos(math.radians(118) - rise) - math.cos(rise))
                y, zz = y0 + .62 * t, z0 * (1 - t) + .035 * t
            x = u * wide / 2 + (ragged(j * .11, seed + (3 if u > 0 else 8)) if i in (0, n) else 0)
            v.append((x, y + (ragged(x, seed) if j == 0 else 0), zz))
    for i in range(n):
        q += [(i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1) for j in range(rows - 1)]
    o = solid('card', v, q, paper)
    s = o.modifiers.new('t', 'SOLIDIFY')
    s.thickness, s.offset = .058, 0
    o.data.transform(Matrix.Translation((0, -deep / 2, 0)))
    lay(o, at, turn, z)
    return o


# ── The table, set ──
solid('table', [(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [(0, 1, 2, 3)], linen, flat=True)
if SET == 'open':
    plate((0, 0))
    fork((-16.6, -11.6), math.radians(-1.5))
    clementine((-4.6, -4.4), .70)
if SET == 'cup':
    cup()
    spoon((-11.1, -8.8), math.radians(-8))
if SET == 'end':  # on white china the paper has to be a shade darker to be seen
    paper_p.inputs['Base Color'].default_value = (.80, .755, .665, 1)
    plate((0, 0), seed=6.)
    tent((-1.9, -2.9), math.radians(4), 10.4, 1.7, 4.7, .48, .1, .3, .74)
    pen((-17.2, -7.2), math.radians(-5))
if SET == 'card':
    for i, (high, slant, curl) in enumerate(((.30, -.15, .1), (.44, .32, .40), (.22, .1, .26), (.36, -.05, .55))):
        tent((0, i * 7.), 0, 8., i * 1.37 + .4, 3.45, high, slant, curl)
if SET in GLASS and LIGHT != 'height':
    tumbler(GLASS[SET])

# ── Light ──
W = bpy.data.worlds.new('w')
S.world = W
W.use_nodes = True
back = W.node_tree.nodes['Background']
back.inputs[1].default_value = 0
if LIGHT == 'sky':  # the room: bright toward the window, dim behind the reader
    t = W.node_tree
    where, along, span, ramp = (t.nodes.new('ShaderNode' + n) for n in ('TexCoord', 'VectorMath', 'MapRange', 'ValToRGB'))
    along.operation = 'DOT_PRODUCT'
    along.inputs[1].default_value = (math.cos(AZ), math.sin(AZ), .15)
    span.inputs[1].default_value, span.inputs[2].default_value = -1, 1
    for a, b in ((where.outputs['Generated'], along.inputs[0]), (along.outputs['Value'], span.inputs[0]), (span.outputs[0], ramp.inputs[0]), (ramp.outputs[0], back.inputs[0])):
        t.links.new(a, b)
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = .30, (.13, .13, .14, 1), .78, (.86, .93, 1, 1)
    e.new(.52).color = (.40, .42, .46, 1)
    back.inputs[1].default_value = .85
    pane = bpy.data.materials.new('pane')
    pane.use_nodes = True
    t = pane.node_tree
    t.nodes.clear()
    o, e = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value, e.inputs[1].default_value = (.74, .86, 1, 1), 3.2
    t.links.new(e.outputs[0], o.inputs[0])
    away = Vector((math.cos(AZ), math.sin(AZ), 0))
    side, base = Vector((-away.y, away.x, 0)), away * 170
    for i in range(2):
        for j in range(3):
            a, z = (i - 1) * 62 + 4, 30 + j * 62
            solid('pane', [base + side * p + Vector((0, 0, q)) for p, q in ((a, z), (a + 54, z), (a + 54, z + 54), (a, z + 54))], [(0, 1, 2, 3)], pane, flat=True)
if LIGHT == 'sun':
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.color, l.angle = SUN_POWER, SUN_COLOR, VEILED.get(SET, SUN_ANGLE)
    o = bpy.data.objects.new('sun', l)
    S.collection.objects.link(o)
    o.rotation_euler = to_sun.to_track_quat('Z', 'Y').to_euler()
    spill = os.path.join(WORK, SET + '-spill.npy')
    if os.path.exists(spill):  # what came through the glass (photons.py), as light on whatever it fell on
        K = np.load(spill)
        im = bpy.data.images.new('spill', K.shape[1], K.shape[0], float_buffer=True, is_data=True)
        full = np.ones((*K.shape[:2], 4), np.float32)
        full[..., :3] = K
        im.pixels.foreach_set(full.ravel())
        x, y, w, h = SPILL[SET]
        for t, p, colour in ((linen_t, linen_p, LINEN), (clay_t, clay_p, CLAY), (paper_t, paper_p, PAPER)):
            tex, geo, fit, mul = (t.nodes.new('ShaderNode' + n) for n in ('TexImage', 'NewGeometry', 'Mapping', 'VectorMath'))
            tex.image, tex.extension, fit.vector_type, mul.operation = im, 'CLIP', 'POINT', 'MULTIPLY'
            fit.inputs['Scale'].default_value, fit.inputs['Location'].default_value = (1 / w, 1 / h, 1), (-x / w, -y / h, 0)
            mul.inputs[1].default_value = [c * s * SUN_POWER / math.pi for c, s in zip(colour, SUN_COLOR)]
            for a, b in ((geo.outputs['Position'], fit.inputs['Vector']), (fit.outputs[0], tex.inputs['Vector']), (tex.outputs['Color'], mul.inputs[0]), (mul.outputs[0], p.inputs['Emission Color'])):
                t.links.new(a, b)
            p.inputs['Emission Strength'].default_value = 1
if LIGHT in ('shape', 'height'):  # red: something is there; green: how high; blue: it is glass
    def shape(kind):
        m = bpy.data.materials.new('shape')
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        o, e = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission')
        t.links.new(e.outputs[0], o.inputs[0])
        e.inputs[0].default_value = (0, 0, 0, 1)
        if kind:
            geo, part, scale, join = (t.nodes.new('ShaderNode' + n) for n in ('NewGeometry', 'SeparateXYZ', 'Math', 'CombineXYZ'))
            scale.operation = 'DIVIDE'
            scale.inputs[1].default_value = 12
            join.inputs[0].default_value, join.inputs[2].default_value = 1, kind == 'glass'
            for a, b in ((geo.outputs['Position'], part.inputs[0]), (part.outputs[2], scale.inputs[0]), (scale.outputs[0], join.inputs[1]), (join.outputs[0], e.inputs[0])):
                t.links.new(a, b)
        return m
    kinds = {k: shape(k) for k in ('', 'thing', 'glass')}
    for o in S.collection.objects:
        for slot in o.material_slots:
            slot.material = kinds['' if o.name.startswith('table') else 'glass' if o.name.startswith('glass') else 'thing']

# ── Camera: no perspective, so the table keeps its measure and only what stands up shows a side ──
tilt = 0 if LIGHT == 'height' else TILT
x, y, w, h = SPILL[SET] if LIGHT == 'height' else BOX[SET]
cam = bpy.data.cameras.new('c')
cam.type, cam.clip_end, cam.sensor_fit, cam.ortho_scale = 'ORTHO', 1000, 'HORIZONTAL', w
o = bpy.data.objects.new('c', cam)
S.collection.objects.link(o)
S.camera = o
o.location, o.rotation_euler = (x + w / 2, y + h / 2 - math.sin(tilt) * 200, math.cos(tilt) * 200), (tilt, 0, 0)
r = S.render
r.resolution_x, r.resolution_y, r.resolution_percentage = int(WIDE), round(int(WIDE) * h / w), 100
r.pixel_aspect_x = 1 / math.cos(tilt)  # undoes what the tilt foreshortens
r.engine, r.image_settings.file_format, r.filepath = 'CYCLES', 'OPEN_EXR', os.path.join(WORK, f'{SET}-{LIGHT}.exr')
S.view_settings.view_transform = 'Standard'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'METAL'
c = S.cycles
c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = 'GPU', int(SAMPLES), True, .01
c.use_denoising, c.denoiser = LIGHT in ('sky', 'sun'), 'OPENIMAGEDENOISE'
c.max_bounces = c.transmission_bounces = 16
c.glossy_bounces, c.caustics_reflective, c.caustics_refractive = 6, False, LIGHT == 'sky'
c.sample_clamp_indirect = 0 if LIGHT == 'sky' else 6
bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(r.filepath)
im.colorspace_settings.name = 'Non-Color'
a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
im.pixels.foreach_get(a)
np.save(r.filepath.replace('.exr', '.npy'), a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3])
