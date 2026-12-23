"""Materials and furniture for the rooms, in metres. x right, y into the room, z up; the window opening is
x -0.75..0.75, z 0.45..2.45 at y = 0. Every object carries a group: a wall it belongs to, or a card."""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, noise

R = random.Random(1)
GRP = ['back']
LAMPS = []   # (socket or light, value at full)

def seed(n): R.seed(n)
def grp(name): GRP[0] = name

# ---------------------------------------------------------------- materials
_m = {}
def _nt(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']

def _bump(n, l, b, src, strength, dist):
    k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = strength; k.inputs['Distance'].default_value = dist
    l.new(src, k.inputs['Height']); l.new(k.outputs[0], b.inputs['Normal']); return k

def _noise(n, l, vec, scale, detail=4, rough=.55, dist=0):
    k = n.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = scale; k.inputs['Detail'].default_value = detail
    k.inputs['Roughness'].default_value = rough; k.inputs['Distortion'].default_value = dist
    if vec: l.new(vec, k.inputs['Vector'])
    return k.outputs[0]

def _ramp(n, l, fac, stops):
    k = n.new('ShaderNodeValToRGB'); l.new(fac, k.inputs[0]); e = k.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = (*c, 1)
    return k.outputs[0]

def _vec(n, l, stretch=(1, 1, 1)):
    """object coordinates, shifted by a random amount for each object, so no two boards match"""
    t = n.new('ShaderNodeTexCoord'); o = n.new('ShaderNodeObjectInfo'); mu = n.new('ShaderNodeVectorMath'); mu.operation = 'SCALE'
    mu.inputs[0].default_value = (17, 31, 23); l.new(o.outputs['Random'], mu.inputs['Scale'])
    ad = n.new('ShaderNodeVectorMath'); l.new(t.outputs['Object'], ad.inputs[0]); l.new(mu.outputs[0], ad.inputs[1])
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; l.new(ad.outputs[0], mp.inputs[0]); return mp.outputs[0]

def _shade(c, k): return tuple(min(1, x * k) for x in c)

def paint(c, rough=.6, bump=.0, key=None):
    key = key or ('paint', c, rough, bump)
    if key in _m: return _m[key]
    m, n, l, b = _nt('paint'); v = _vec(n, l)
    f = _noise(n, l, v, 2.2, 3)
    l.new(_ramp(n, l, f, [(.3, _shade(c, .965)), (.7, _shade(c, 1.03))]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    if bump: _bump(n, l, b, _noise(n, l, v, 60, 6, .7), bump, .004)
    _m[key] = m; return m

def plaster(c, key=None):
    """hand-trowelled: broad, faint tonal drift and shallow waves that catch a raking lamp"""
    key = ('plaster', c)
    if key in _m: return _m[key]
    m, n, l, b = _nt('plaster'); v = _vec(n, l)
    f = _noise(n, l, v, 1.3, 7, .62, .6)
    l.new(_ramp(n, l, f, [(.25, _shade(c, .90)), (.5, c), (.75, _shade(c, 1.05))]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .82
    _bump(n, l, b, _noise(n, l, v, 7, 5, .55, .8), .35, .01)
    _m[key] = m; return m

def wood(tone='oak', axis='x', rough=.42):
    key = ('wood', tone, axis, rough)
    if key in _m: return _m[key]
    A, B = {'oak': ((.33, .225, .14), (.50, .37, .25)), 'pale': ((.47, .37, .26), (.63, .52, .39)),
            'walnut': ((.070, .042, .027), (.165, .102, .066)), 'black': ((.012, .010, .009), (.028, .024, .021)),
            'smoked': ((.10, .066, .042), (.20, .135, .088)), 'cherry': ((.20, .088, .042), (.33, .16, .08))}[tone]
    m, n, l, b = _nt('wood')
    st = {'x': (1, 11, 11), 'y': (11, 1, 11), 'z': (11, 11, 1)}[axis]; fine = {'x': (4, 150, 150), 'y': (150, 4, 150), 'z': (150, 150, 4)}[axis]
    v = _vec(n, l, st); w = _vec(n, l, fine)
    f = _noise(n, l, v, 1.1, 6, .6, 1.4); g = _noise(n, l, w, 1, 3)
    mx = n.new('ShaderNodeMix'); mx.inputs[0].default_value = .35; l.new(f, mx.inputs[2]); l.new(g, mx.inputs[3])
    o = n.new('ShaderNodeObjectInfo'); ad = n.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'
    l.new(o.outputs['Random'], ad.inputs[0]); ad.inputs[1].default_value = .14; ad.inputs[2].default_value = -.07
    a2 = n.new('ShaderNodeMath'); l.new(ad.outputs[0], a2.inputs[0]); l.new(mx.outputs[0], a2.inputs[1])
    l.new(_ramp(n, l, a2.outputs[0], [(.33, A), (.66, B)]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; _bump(n, l, b, g, .10, .001)
    _m[key] = m; return m

def floorboards(tone='oak', width=.14, herring=False):
    key = ('boards', tone, width)
    if key in _m: return _m[key]
    A, B = {'oak': ((.27, .18, .11), (.45, .33, .22)), 'pale': ((.42, .33, .23), (.57, .47, .35)),
            'smoked': ((.085, .054, .034), (.17, .112, .07)), 'walnut': ((.066, .040, .026), (.145, .090, .058))}[tone]
    m, n, l, b = _nt('boards'); t = n.new('ShaderNodeTexCoord')
    br = n.new('ShaderNodeTexBrick'); mp = n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    l.new(t.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], br.inputs['Vector'])
    for k, x in {'Scale': 1, 'Mortar Size': .0016, 'Mortar Smooth': .2, 'Bias': 0, 'Brick Width': 1.7, 'Row Height': width}.items(): br.inputs[k].default_value = x
    br.inputs['Color1'].default_value = (0, 0, 0, 1); br.inputs['Color2'].default_value = (1, 1, 1, 1); br.inputs['Mortar'].default_value = (.5, .5, .5, 1); br.offset = .37
    sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 9; l.new(br.outputs['Color'], sc.inputs[0])
    ad = n.new('ShaderNodeVectorMath'); l.new(t.outputs['Object'], ad.inputs[0]); l.new(sc.outputs[0], ad.inputs[1])
    m2 = n.new('ShaderNodeMapping'); m2.inputs['Scale'].default_value = (13, 1.1, 13); l.new(ad.outputs[0], m2.inputs[0])
    f = _noise(n, l, m2.outputs[0], 1.2, 7, .6, 1.2)
    a2 = n.new('ShaderNodeMath'); a2.operation = 'MULTIPLY_ADD'; l.new(br.outputs['Color'], a2.inputs[0]); a2.inputs[1].default_value = .22; l.new(f, a2.inputs[2])
    c = _ramp(n, l, a2.outputs[0], [(.38, A), (.82, B)])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(br.outputs['Fac'], mx.inputs[0]); l.new(c, mx.inputs[6]); mx.inputs[7].default_value = (*_shade(A, .25), 1)
    l.new(mx.outputs[2], b.inputs['Base Color'])
    rr = n.new('ShaderNodeMapRange'); l.new(f, rr.inputs[0]); rr.inputs[3].default_value = .30; rr.inputs[4].default_value = .46; l.new(rr.outputs[0], b.inputs['Roughness'])
    inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; l.new(f, inv.inputs[0]); l.new(br.outputs['Fac'], inv.inputs[1]); _bump(n, l, b, inv.outputs[0], .25, .0012)
    _m[key] = m; return m

def cloth(c, sheen=.25, mottled=.10, weave=420, translucent=0):
    key = ('cloth', c, sheen, mottled, weave, translucent)
    if key in _m: return _m[key]
    m, n, l, b = _nt('cloth'); v = _vec(n, l)
    f = _noise(n, l, v, 26, 6, .75); g = _noise(n, l, v, weave, 2, .8)
    mx = n.new('ShaderNodeMix'); mx.inputs[0].default_value = .5; l.new(f, mx.inputs[2]); l.new(g, mx.inputs[3])
    l.new(_ramp(n, l, mx.outputs[0], [(.3, _shade(c, 1 - mottled)), (.7, _shade(c, 1 + mottled))]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .92; b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .5
    b.inputs['Specular IOR Level'].default_value = .2
    _bump(n, l, b, mx.outputs[0], .35, .0025)
    if translucent:
        tr = n.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (*c, 1); ms = n.new('ShaderNodeMixShader'); ms.inputs[0].default_value = translucent
        out = n['Material Output']; l.new(b.outputs[0], ms.inputs[1]); l.new(tr.outputs[0], ms.inputs[2]); l.new(ms.outputs[0], out.inputs[0])
    _m[key] = m; return m

def metal(c=(.62, .47, .27), rough=.28):
    key = ('metal', c, rough)
    if key in _m: return _m[key]
    m, n, l, b = _nt('metal'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = rough
    _m[key] = m; return m
BRASS = (.60, .46, .27); STEEL = (.55, .54, .52); BRONZE = (.12, .095, .07)

def gloss(c, rough=.12, coat=0):
    key = ('gloss', c, rough, coat)
    if key in _m: return _m[key]
    m, n, l, b = _nt('gloss'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    _m[key] = m; return m

def leafmat(c):
    key = ('leaf', c)
    if key in _m: return _m[key]
    m, n, l, b = _nt('leaf'); v = _vec(n, l); f = _noise(n, l, v, 5, 3)
    l.new(_ramp(n, l, f, [(.3, _shade(c, .7)), (.7, _shade(c, 1.35))]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .38
    tr = n.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (*_shade(c, 1.8), 1); ms = n.new('ShaderNodeMixShader'); ms.inputs[0].default_value = .22
    l.new(b.outputs[0], ms.inputs[1]); l.new(tr.outputs[0], ms.inputs[2]); l.new(ms.outputs[0], n['Material Output'].inputs[0]); _m[key] = m; return m

def vcol(rough=.6, key='vcol'):
    """colour from the mesh's own attribute: books"""
    if (key, rough) in _m: return _m[(key, rough)]
    m, n, l, b = _nt('vcol'); a = n.new('ShaderNodeAttribute'); a.attribute_name = 'Col'
    v = _vec(n, l); f = _noise(n, l, v, 40, 4); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .35
    l.new(a.outputs[0], mx.inputs[6]); l.new(f, mx.inputs[7]); l.new(mx.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    _m[(key, rough)] = m; return m

def glow(c, power, show=None, bump=0):
    """a lit surface: paper or a shade. `show` caps what the camera sees, so paper stays paper and never a hole of white"""
    m, n, l, b = _nt('glow'); out = n['Material Output']
    e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = power
    LAMPS.append((e.inputs[1], power)); b.inputs['Base Color'].default_value = (.80, .77, .72, 1); b.inputs['Roughness'].default_value = .9
    ad = n.new('ShaderNodeAddShader'); l.new(b.outputs[0], ad.inputs[0]); l.new(e.outputs[0], ad.inputs[1]); l.new(ad.outputs[0], out.inputs[0])
    return m, n, l, e

LAMP_C = (1.0, .875, .74)
def shade_mat(power, c=LAMP_C, top=.55, ribs=0, h=1.0):
    """fabric or paper round a bulb: brightest at the bulb's height, fading to its ends, with a faint grain"""
    m, n, l, e = glow(c, power); t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); l.new(t.outputs['Generated'], s.inputs[0])
    d = n.new('ShaderNodeMapRange'); d.interpolation_type = 'SMOOTHSTEP'; ab = n.new('ShaderNodeMath'); ab.operation = 'SUBTRACT'; ab.inputs[1].default_value = .46
    l.new(s.outputs[2], ab.inputs[0]); aa = n.new('ShaderNodeMath'); aa.operation = 'ABSOLUTE'; l.new(ab.outputs[0], aa.inputs[0])
    l.new(aa.outputs[0], d.inputs[0]); d.inputs[1].default_value = 0; d.inputs[2].default_value = .56; d.inputs[3].default_value = power; d.inputs[4].default_value = power * top
    v = _noise(n, l, t.outputs['Object'], 45, 5, .7); mp = n.new('ShaderNodeMapRange'); l.new(v, mp.inputs[0]); mp.inputs[3].default_value = .90; mp.inputs[4].default_value = 1.10
    k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; l.new(d.outputs[0], k.inputs[0]); l.new(mp.outputs[0], k.inputs[1])
    last = k.outputs[0]
    if ribs:
        w = n.new('ShaderNodeMath'); w.operation = 'MULTIPLY'; w.inputs[1].default_value = ribs * math.tau; l.new(s.outputs[2], w.inputs[0])
        si = n.new('ShaderNodeMath'); si.operation = 'SINE'; l.new(w.outputs[0], si.inputs[0]); pw = n.new('ShaderNodeMapRange'); l.new(si.outputs[0], pw.inputs[0])
        pw.inputs[1].default_value = .82; pw.inputs[2].default_value = 1; pw.inputs[3].default_value = 1; pw.inputs[4].default_value = .74
        k2 = n.new('ShaderNodeMath'); k2.operation = 'MULTIPLY'; l.new(last, k2.inputs[0]); l.new(pw.outputs[0], k2.inputs[1]); last = k2.outputs[0]
    sw = n.new('ShaderNodeMath'); sw.operation = 'MULTIPLY'; sw.inputs[1].default_value = 1.0; l.new(last, sw.inputs[0]); l.new(sw.outputs[0], e.inputs[1])
    LAMPS[-1] = (sw.inputs[1], 1.0); return m

# ---------------------------------------------------------------- shapes
def obj(name, me, mat=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if mat: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o['grp'] = GRP[0]; return o

def from_bm(name, bm, mat, **k):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, mat, **k)

def pydata(name, v, f, mat, **k):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], f); me.update(); return obj(name, me, mat, **k)

def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, b in k.items(): setattr(m, a, b)
    return m

def box(size, loc, mat, bevel=.003, rot=(0, 0, 0), wood_axis=None):
    """loc is the centre of its base. A wood material may be given as a tone name: its grain follows the longest side."""
    if isinstance(mat, str): mat = wood(mat, wood_axis or 'xyz'[max(range(3), key=lambda i: size[i])])
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], (v.co.z + .5) * size[2]))
    o = from_bm('box', bm, mat, loc=loc, rot=rot)
    if bevel: mod(o, 'BEVEL', width=min(bevel, min(size) * .45), segments=3, limit_method='ANGLE'); mod(o, 'WEIGHTED_NORMAL')
    return o

def lathe(profile, loc, mat, seg=64, rot=(0, 0, 0), thick=0):
    v = []; f = []; n = len(profile)
    for i in range(seg):
        a = i / seg * math.tau
        v += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1): f.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    o = pydata('lathe', v, f, mat, loc=loc, rot=rot)
    if thick: mod(o, 'SOLIDIFY', thickness=thick, offset=0)
    mod(o, 'WELD', merge_threshold=1e-5)
    e = mod(o, 'EDGE_SPLIT', split_angle=math.radians(40)); return o

def cyl(r, h, loc, mat, bevel=.002, seg=48, rot=(0, 0, 0)):
    b = min(bevel, r * .4, h * .4)
    return lathe([(0, 0), (r - b, 0), (r - b * .3, b * .3), (r, b), (r, h - b), (r - b * .3, h - b * .3), (r - b, h), (0, h)], loc, mat, seg, rot)

def tube(pts, r, mat, res=12, taper=None):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 5; cu.resolution_u = res; cu.use_fill_caps = True
    s = cu.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for i, (b, p) in enumerate(zip(s.bezier_points, pts)):
        b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO' if len(pts) > 2 else 'VECTOR'
        if taper: b.radius = 1 + (taper - 1) * i / (len(pts) - 1)
    o = bpy.data.objects.new('tube', cu); bpy.context.collection.objects.link(o); cu.materials.append(mat); o['grp'] = GRP[0]; return o

def leg(a, b, r0, r1, mat, seg=24):
    """a round tapered leg between two points"""
    a, b = Vector(a), Vector(b); d = b - a
    o = lathe([(0, 0), (r0, 0), (r1, d.length), (0, d.length)], a, mat, seg); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); return o

def fbm(p, o=4):
    return noise.fractal(Vector(p), .9, 2.1, o)

# ---------------------------------------------------------------- soft things
def cushion(w, d, h, loc, mat, rot=(0, 0, 0), crown=.35, puff=.7, wrinkle=1, seam=True, n=44, dent=0):
    """a filled, sewn cushion: two crowned faces meeting at a piped seam, corners drawn in, creases running from them"""
    s = R.random() * 90; g = {}; v = []; f = []
    def height(a, b):   # a,b -1..1
        ea = max(0, 1 - abs(a) ** 2.6); eb = max(0, 1 - abs(b) ** 2.6)
        return (ea * eb) ** (.5 * puff + .08)
    for side in (1, -1):
        for i in range(n + 1):
            for j in range(n + 1):
                a, b = math.sin((i / n * 2 - 1) * math.pi / 2), math.sin((j / n * 2 - 1) * math.pi / 2)
                pull = 1 - .035 * (1 - (abs(a) * abs(b)) ** 2) * (abs(a) ** 6 + abs(b) ** 6)
                e = height(a, b); z = side * h / 2 * e * (1 - crown * .4 + crown * .4 * (1 - a * a) * (1 - b * b) * 2)
                r = max(abs(a), abs(b))
                cr = fbm((a * 2.2 + s, b * 2.2, side * 3.1), 3) * .030 + noise.noise(Vector((a * 5 + s, b * 5, side))) * .018 * r
                ang = math.atan2(b, a); cr += math.sin(ang * 26 + 5 * noise.noise(Vector((a * 2, b * 2, s)))) * .010 * smooth(.55, .95, r) * (1 - smooth(.95, 1, r))
                z += cr * wrinkle * h * 1.2 * min(1, e * 1.6)
                sat = math.exp(-((a / .38) ** 2)); z -= dent * h * 1.1 * math.exp(-((a / .55) ** 2 + ((b - .15) / .6) ** 2)) * e * (side > 0)   # leant on
                v.append((a * w / 2 * pull, b * d / 2 * pull - dent * .30 * d * sat * smooth(-.3, 1, b), z))
    N = (n + 1) ** 2
    for q in (0, 1):
        for i in range(n):
            for j in range(n):
                t = [q * N + i * (n + 1) + j, q * N + (i + 1) * (n + 1) + j, q * N + (i + 1) * (n + 1) + j + 1, q * N + i * (n + 1) + j + 1]
                f.append(t if q == 0 else t[::-1])
    o = pydata('cushion', v, f, mat, loc=loc, rot=rot); mod(o, 'WELD', merge_threshold=.0008); mod(o, 'SUBSURF', levels=1, render_levels=1); return o

def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def slabcushion(w, d, h, loc, mat, rot=(0, 0, 0), rad=.05, crown=.03, wrinkle=1):
    """a boxed seat cushion: straight sides, soft edges, a crowned top that has been sat on"""
    s = R.random() * 90; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=27, use_grid_fill=True)
    for q in bm.verts:
        p = q.co * 2   # -1..1
        x, y, z = p.x * w / 2, p.y * d / 2, p.z * h / 2; r = min(rad, h * .48)
        cx, cy, cz = max(-w / 2 + r, min(w / 2 - r, x)), max(-d / 2 + r, min(d / 2 - r, y)), max(-h / 2 + r, min(h / 2 - r, z))
        dv = Vector((x - cx, y - cy, z - cz)); L = dv.length
        c = Vector((cx, cy, cz)) + (dv / L * r if L > 1e-6 else dv)
        k = (1 - p.x ** 2) * (1 - p.y ** 2)
        c.z += (crown * k - .012 * math.exp(-((p.x * 1.6) ** 2 + (p.y * 1.6) ** 2))) * (1 if p.z > 0 else .2)
        c.x += .010 * (1 - p.z ** 2) * p.x * (1 - p.y ** 2); c.y += .012 * (1 - p.z ** 2) * p.y * (1 - p.x ** 2)
        n = fbm((c.x * 5 + s, c.y * 5, c.z * 5), 4) * .007 + noise.noise(Vector((c.x * 16 + s, c.y * 9, c.z * 16))) * .0028
        q.co = c + (c.normalized() * n * wrinkle)
    bm.normal_update(); o = from_bm('slab', bm, mat, loc=loc, rot=rot); mod(o, 'SUBSURF', levels=1, render_levels=1)
    # piping along the top seam
    return o

def drape(w, d, loc, mat, over, rot=0, frames=70, thick=.006, res=46, cut=None):
    """a throw: a sheet dropped by the cloth solver on to `over` and left there"""
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=res, y_segments=int(res * d / w), size=.5)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, .01 * noise.noise(Vector((v.co.x * 9, v.co.y * 9, 3)))))
    if cut: bmesh.ops.delete(bm, geom=[f for f in bm.faces if not cut(*f.calc_center_median().xy)], context='FACES')
    o = from_bm('throw', bm, mat, loc=loc, rot=(0, 0, rot))
    for c in over:
        if not any(m.type == 'COLLISION' for m in c.modifiers): c.modifiers.new('c', 'COLLISION'); c.collision.thickness_outer = .008; c.collision.cloth_friction = 6
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = 8; s.mass = .35; s.tension_stiffness = 25; s.compression_stiffness = 25; s.bending_stiffness = 4; s.air_damping = 2
    m.collision_settings.distance_min = .008; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .004; m.point_cache.frame_end = frames
    sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); mw = o.matrix_world.copy()
    bpy.data.objects.remove(o); sc.frame_set(1)
    for c in over:
        for q in [q for q in c.modifiers if q.type == 'COLLISION']: c.modifiers.remove(q)
    p = obj('throw', me); p.matrix_world = mw; mod(p, 'SOLIDIFY', thickness=thick, offset=0); mod(p, 'SUBSURF', levels=1, render_levels=1); return p

def curtain(x0, x1, y, z0, z1, mat, folds=9, depth=.055, gather=0):
    """hung linen: uneven folds, tight at the rail, wandering, merging and widening as they fall"""
    s = R.random() * 90; nx, nz = folds * 18, 70; v = []; f = []
    for k in range(nz + 1):
        t = k / nz
        for i in range(nx + 1):
            u = i / nx; q = u * folds; ph = (q + .55 * noise.noise(Vector((q * .8 + s, 0, 0))) + .28 * t * noise.noise(Vector((q * .6 + s, t * 1.3, 5)))) * math.tau + s
            big = 1 + .75 * noise.noise(Vector((q * .45 + s, 1, t * .8))); a = depth * (.35 + .65 * smooth(0, .25, t)) * max(.15, big)
            sh = math.sin(ph); x = x0 + (x1 - x0) * u + .016 * math.sin(ph * 2) * (.3 + t) + .035 * t * noise.noise(Vector((q * .5 + s, t * 1.5, 7)))
            v.append((x, y + a * (abs(sh) ** .75 * math.copysign(1, sh)) + a * .22 * math.sin(ph * 2.3 + t * 3) + .010 * noise.noise(Vector((q * 2, t * 6, s))) * t, z1 + (z0 - z1) * t))
    for k in range(nz):
        for i in range(nx): q = k * (nx + 1) + i; f.append((q, q + 1, q + nx + 2, q + nx + 1))
    o = pydata('curtain', v, f, mat); mod(o, 'SOLIDIFY', thickness=.0015); mod(o, 'SUBSURF', levels=1, render_levels=1); return o

def rug(w, d, loc, mat, h=.014, rot=0, fringe=False):
    nx, ny = int(w * 60), int(d * 60); s = R.random() * 50; v = []; f = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            a, b = i / nx * 2 - 1, j / ny * 2 - 1; e = min(1, min(1 - abs(a), 1 - abs(b)) * 14)
            x = a * w / 2 + .012 * noise.noise(Vector((b * 3 + s, a, 0))); y = b * d / 2 + .012 * noise.noise(Vector((a * 3, b, s)))
            v.append((x, y, h * (math.sqrt(max(0, 1 - (1 - e) ** 2))) + .004 * fbm((x * 2 + s, y * 2, 0), 3) + .0022 * noise.noise(Vector((x * 45, y * 45, s)))))
    for j in range(ny):
        for i in range(nx): q = j * (nx + 1) + i; f.append((q, q + 1, q + nx + 2, q + nx + 1))
    return pydata('rug', v, f, mat, loc=loc, rot=(0, 0, rot))

# ---------------------------------------------------------------- books, pictures, objects
INKS = [(.42, .36, .27), (.55, .50, .41), (.20, .17, .14), (.10, .10, .095), (.30, .12, .075), (.17, .20, .16), (.33, .27, .18), (.62, .58, .50), (.09, .115, .13),
        (.24, .20, .20), (.46, .30, .16), (.13, .16, .11), (.50, .45, .38), (.26, .09, .07), (.68, .64, .57), (.36, .34, .31)]
def books(x0, x1, y, z, hmax, depth=.20, fill=1, inks=INKS, lean=True, axis='x', face=-1):
    """a run of books standing on a shelf, spines to -y: heights, thicknesses, depths and tilt all vary; gaps close with a leaning book"""
    v = []; f = []; col = []; x = x0; run = R.randint(3, 8); base = R.choice(inks); hb = hmax * R.uniform(.68, .9)
    while x < x0 + (x1 - x0) * fill:
        if run <= 0: run = R.randint(2, 9); base = R.choice(inks); hb = hmax * R.uniform(.62, .95)
        run -= 1; t = R.choice([.012, .016, .02, .024, .03, .036, .045]) * R.uniform(.85, 1.15); h = min(hmax, hb * R.uniform(.93, 1.05)); d = min(depth, h * R.uniform(.62, .75))
        if x + t > x1: break
        c = base if R.random() < .45 else R.choice(inks); c = tuple(min(.8, max(.01, q * R.uniform(.94, 1.06))) for q in c)
        y0 = y + R.uniform(0, .012) + R.random() * .01; n0 = len(v); r = min(t * .28, .006); k = 0
        tilt = math.tan(math.radians(R.uniform(6, 13))) if lean and R.random() < .045 else R.uniform(-.004, .004)
        if tilt > .05: x += h * tilt * .2
        ring = [(0, r), (r * .35, r * .3), (t * .3, 0), (t * .7, 0), (t - r * .35, r * .3), (t, r), (t, d), (0, d)]
        for zz in (0, h):
            for a, b in ring: v.append((x + a + (zz * tilt if tilt > .05 else zz * tilt), y0 + b, z + zz))
        for i in range(8): j = (i + 1) % 8; f.append((n0 + i, n0 + j, n0 + 8 + j, n0 + 8 + i)); col.append(c)
        f.append(tuple(n0 + 8 + i for i in range(8))); col.append((.62, .56, .45)); f.append(tuple(n0 + i for i in reversed(range(8)))); col.append(c)
        # a title block: a paler or darker band on the spine
        if R.random() < .6:
            za, zb = h * R.uniform(.55, .7), h * R.uniform(.74, .9); q = R.choice([.35, 1.9, 2.4]); cc = tuple(min(.85, a * q + .03) for a in c); n1 = len(v)
            for zz in (za, zb):
                for a in (t * .25, t * .75): v.append((x + a + zz * tilt, y0 - .0006, z + zz))
            f.append((n1, n1 + 1, n1 + 3, n1 + 2)); col.append(cc)
        x += t + (h * tilt * .85 if tilt > .05 else 0) + R.uniform(0, .0012)
    if not f: return
    o = pydata('books', v, f, vcol()); a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); L = []
    for p, c in zip(o.data.polygons, col): L += [*c, 1] * p.loop_total
    a.data.foreach_set('color', L); o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons)); return o

def stack(x, y, z, n, size=(.24, .17), inks=INKS):
    for i in range(n):
        t = R.uniform(.014, .036); w, d = size[0] * R.uniform(.8, 1.05), size[1] * R.uniform(.8, 1.05); r = R.uniform(-.16, .16); c = R.choice(inks)
        box((w, d, t), (x + R.uniform(-.01, .01), y, z), paint(c, .55), .0015, (0, 0, r)); box((w - .006, d - .004, t - .006), (x, y - .003, z + .003), paint((.70, .64, .53), .9), 0, (0, 0, r)); z += t
    return z

def open_book(x, y, z, rot=0):
    """left open, face up: two blocks of pages, one thicker, falling away to the edges"""
    n = 14; page = paint((.70, .66, .57), .9)
    for sx, deep in ((-1, .016), (1, .024)):
        v = []; f = []
        for i in range(n + 1):
            a = i / n; top = .003 + deep * min(1, a * 9) ** .5 * (1 - .22 * a * a)
            for yy in (-.115, .115): v += [(sx * a * .162, yy, .002), (sx * a * .162, yy, top)]
        for i in range(n):
            q = 4 * i; f += [(q + 1, q + 3, q + 7, q + 5), (q, q + 4, q + 6, q + 2), (q, q + 1, q + 5, q + 4), (q + 2, q + 6, q + 7, q + 3)]
        q = 4 * n; f.append((q, q + 1, q + 3, q + 2)); pydata('page', v, f, page, loc=(x, y, z), rot=(0, 0, rot))
    box((.34, .24, .002), (x, y, z), paint((.16, .19, .17), .6), 0, (0, 0, rot))

def glass(x, y, z, r=.036, h=.085, fill=.45, c=(.42, .30, .16)):
    """a tumbler with something left in it"""
    m, n, l, b = _nt('glass'); b.inputs['Base Color'].default_value = (.96, .97, .96, 1); b.inputs['Roughness'].default_value = .03; b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.3
    lathe([(0, 0), (r * .92, 0), (r, h), (r - .002, h), (r * .92 - .002, .008), (0, .008)], (x, y, z), m)
    lathe([(0, .009), (r * .92 - .003, .009), (r * .95 - .003, h * fill), (0, h * fill)], (x, y, z), gloss(c, .08))

def sleeve(x, y, z, sd=4, lean=.16, turn=0):
    """a record sleeve stood against something behind it"""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(-lean, 4, 'X')
    for o, zz in ((box((.312, .005, .312), (0, 0, 0), paint((.66, .62, .54), .7), .001), 0), (box((.30, .0012, .30), (0, -.0032, 0), print_mat('arc', sd), 0), .006)): o.matrix_world = M @ Matrix.Translation((0, o.location.y, zz))

def textile(w, h, x, ztop, y, c=(.46, .40, .31), band=(.22, .17, .115)):
    """a wide plain weave hung from a rod, two darker bands near its foot"""
    m, n, l, b = _nt('textile'); t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); l.new(t.outputs['Object'], s.inputs[0]); b.inputs['Roughness'].default_value = .95; b.inputs['Sheen Weight'].default_value = .25
    mp = n.new('ShaderNodeMapping'); l.new(t.outputs['Object'], mp.inputs[0]); mp.inputs['Scale'].default_value = (3, 1, 90); slub = _noise(n, l, mp.outputs[0], 2, 5)
    q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; l.new(s.outputs[2], q.inputs[0]); q.inputs[1].default_value = 1 / h; q.inputs[2].default_value = 1
    e = .0015; stops = [(0, c)]
    for a, z in ((.13, .20), (.235, .255)): stops += [(a, c), (a + e, band), (z, band), (z + e, c)]
    r = _ramp(n, l, q.outputs[0], stops); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .55; l.new(r, mx.inputs[6]); l.new(_ramp(n, l, slub, [(.3, (.62, .62, .62)), (.7, (1, 1, 1))]), mx.inputs[7]); l.new(mx.outputs[2], b.inputs['Base Color']); _bump(n, l, b, slub, .5, .004)
    nx, nz = 120, 60; v = []; f = []
    for k in range(nz + 1):
        for i in range(nx + 1):
            u, t1 = i / nx - .5, k / nz; v.append((u * w, -.012 * math.sin(u * 19 + 1.2 * math.sin(u * 7)) * (.35 + .65 * t1) - .010 * noise.noise(Vector((u * 5, t1 * 2, 2))), -t1 * h))
    for k in range(nz):
        for i in range(nx): a = k * (nx + 1) + i; f.append((a, a + nx + 1, a + nx + 2, a + 1))
    o = pydata('textile', v, f, m, loc=(x, y - .035, ztop)); mod(o, 'SOLIDIFY', thickness=.004)
    tube([(x - w / 2 - .06, y - .035, ztop + .008), (x + w / 2 + .06, y - .035, ztop + .008)], .013, wood('oak', 'x'))

def print_mat(kind, sd=0, aspect=1):
    """what hangs on the walls: pictures that could be photographs or prints, never words"""
    m, n, l, b = _nt('print'); t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); l.new(t.outputs['Generated'], s.inputs[0]); b.inputs['Roughness'].default_value = .5
    mp = n.new('ShaderNodeMapping'); l.new(t.outputs['Generated'], mp.inputs[0]); mp.inputs['Location'].default_value = (sd * 3.7, 0, sd * 1.3)
    def add(src, k, c=0):
        q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; l.new(src, q.inputs[0]); q.inputs[1].default_value = k; q.inputs[2].default_value = c; return q.outputs[0]
    def plus(a, c): q = n.new('ShaderNodeMath'); l.new(a, q.inputs[0]); l.new(c, q.inputs[1]); return q.outputs[0]
    if kind == 'sea':      # a long exposure: pale sky, horizon, darker water
        mp.inputs['Scale'].default_value = (1.2, 1, 9); f = _noise(n, l, mp.outputs[0], 2.5, 6)
        z = plus(s.outputs[2], add(f, .10, -.05)); c = _ramp(n, l, z, [(0, (.10, .105, .10)), (.38, (.24, .245, .23)), (.415, (.55, .54, .50)), (1, (.40, .395, .37))])
    elif kind == 'hills':  # ridge behind ridge, each paler
        c = None; prev = None
        for i in range(4):
            q = n.new('ShaderNodeMapping'); l.new(t.outputs['Generated'], q.inputs[0]); q.inputs['Scale'].default_value = (2.2 + i, 0, 0); q.inputs['Location'].default_value = (sd * 5 + i * 3.1, i, 0)
            f = _noise(n, l, q.outputs[0], 1.4, 7, .52); g = n.new('ShaderNodeMath'); g.operation = 'LESS_THAN'; l.new(s.outputs[2], g.inputs[0]); l.new(add(f, .42, .52 - i * .155), g.inputs[1])
            mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(g.outputs[0], mx.inputs[0])
            if prev: l.new(prev, mx.inputs[6])
            else: mx.inputs[6].default_value = (.60, .565, .50, 1)
            k = [.42, .27, .14, .05][i]; mx.inputs[7].default_value = (k, k * .985, k * .93, 1); prev = mx.outputs[2]
        c = prev
    elif kind == 'field':  # two soft fields of earth colour
        f = _noise(n, l, mp.outputs[0], 3, 8, .7); z = plus(s.outputs[2], add(f, .07, -.035))
        A, B = [((.30, .20, .13), (.66, .60, .50)), ((.13, .15, .125), (.62, .585, .50)), ((.42, .33, .22), (.13, .115, .10))][sd % 3]
        c = _ramp(n, l, z, [(.0, (.66, .61, .52)), (.075, (.66, .61, .52)), (.085, A), (.46, _shade(A, 1.2)), (.475, (.66, .61, .52)), (.505, (.66, .61, .52)), (.52, B), (.925, _shade(B, .93)), (.935, (.66, .61, .52))])
    elif kind in ('disc', 'arc'):  # cut paper: one still round shape, or bands swept round a corner
        ctr, stops = {0: ((.5, 0, .56), [(0, (.115, .125, .105)), (.300, (.115, .125, .105)), (.304, (.62, .585, .50))]), 1: ((.46, 0, .60), [(0, (.36, .20, .13)), (.255, (.36, .20, .13)), (.259, (.60, .56, .47))]),
            2: ((-.02, 0, -.04), [(0, (.30, .25, .18)), (.42, (.30, .25, .18)), (.424, (.61, .57, .48)), (.60, (.61, .57, .48)), (.604, (.12, .13, .115)), (.80, (.12, .13, .115)), (.804, (.61, .57, .48))]),
            3: ((1.05, 0, -.06), [(0, (.115, .13, .115)), (.50, (.115, .13, .115)), (.504, (.60, .555, .46)), (.70, (.60, .555, .46)), (.704, (.36, .27, .17)), (.93, (.36, .27, .17)), (.934, (.60, .555, .46))])}[sd % 2 + 2 * (kind == 'arc')]
        o2 = n.new('ShaderNodeTexCoord'); sz = n.new('ShaderNodeVectorMath'); sz.operation = 'SUBTRACT'; l.new(t.outputs['Generated'], sz.inputs[0]); sz.inputs[1].default_value = ctr
        fl = n.new('ShaderNodeVectorMath'); fl.operation = 'MULTIPLY'; l.new(sz.outputs[0], fl.inputs[0]); fl.inputs[1].default_value = (aspect, 0, 1); ln = n.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; l.new(fl.outputs[0], ln.inputs[0])
        f = _noise(n, l, mp.outputs[0], 6, 6); c = _ramp(n, l, plus(ln.outputs['Value'], add(f, .008, -.004)), stops)
    else:                  # an ink drawing: one dark brushed shape on paper
        mp.inputs['Scale'].default_value = (1.3, 1, 1.1); w = n.new('ShaderNodeTexWave'); l.new(mp.outputs[0], w.inputs[0]); w.inputs['Scale'].default_value = .9; w.inputs['Distortion'].default_value = 5.5; w.inputs['Detail'].default_value = 1.5; w.inputs['Detail Scale'].default_value = .9
        c = _ramp(n, l, w.outputs[1], [(.80, (.68, .64, .56)), (.84, (.06, .055, .05))])
    l.new(c, b.inputs['Base Color']); return m

def picture(w, h, x, z, y, kind='sea', sd=0, frame='oak', mat=.07, wall='back', tilt=0):
    """hung on a wall; (x, z) is its centre along that wall and y the wall's plane. wall 'left'/'right': x runs into the room"""
    fw, fd = .018, .028; parts = []
    parts.append(box((w, .006, h), (0, 0, 0), paint((.74, .71, .64), .9), 0))
    if mat >= 0: parts.append(box((w - 2 * mat, .002, h - 2 * mat), (0, -.0045, mat), print_mat(kind, sd, (w - 2 * mat) / (h - 2 * mat)), 0))
    for sx in (-1, 1): parts.append(box((fw, fd, h + 2 * fw), (sx * (w / 2 + fw / 2), -.006, -fw), frame, .002))
    for sz in (0, 1): parts.append(box((w, fd, fw), (0, -.006, h if sz else -fw), frame, .002))
    a = {'back': 0, 'left': math.pi / 2, 'right': -math.pi / 2}[wall]
    M = Matrix.Translation({'back': (x, y - .012, z), 'left': (y + .012, x, z), 'right': (y - .012, x, z)}[wall]) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'Y') @ Matrix.Translation((0, 0, -h / 2))
    for o in parts: o.matrix_world = M @ Matrix.Translation(o.location)
    return parts

def vase(x, y, z, kind=0, s=1, c=(.55, .50, .42)):
    P = [[(0, 0), (.045, 0), (.075, .05), (.085, .11), (.06, .18), (.028, .215), (.026, .245), (.034, .255), (.022, .24), (.0, .1)],
         [(0, 0), (.05, 0), (.058, .02), (.06, .17), (.052, .19), (.045, .185), (.045, .05), (0, .04)],
         [(0, 0), (.035, 0), (.10, .055), (.125, .085), (.118, .086), (.09, .06), (0, .02)],
         [(0, 0), (.03, 0), (.05, .06), (.048, .12), (.018, .17), (.016, .30), (.022, .31), (.012, .30), (0, .2)]][kind]
    return lathe([(a * s, b * s) for a, b in P], (x, y, z), paint(c, .55, .15))

def mug(x, y, z, c=(.62, .58, .5)):
    lathe([(0, 0), (.036, 0), (.04, .006), (.041, .088), (.037, .09), (.035, .01), (0, .01)], (x, y, z), gloss(c, .3)); a = R.uniform(-1, 1)
    tube([(x + .04 * math.cos(a), y + .04 * math.sin(a), z + .07), (x + .068 * math.cos(a), y + .068 * math.sin(a), z + .048), (x + .04 * math.cos(a), y + .04 * math.sin(a), z + .022)], .005, gloss(c, .3))

# ---------------------------------------------------------------- plants
def leafmesh(L, W, curl, fold=.25, n=9, shape=1):
    v = []; f = []
    for i in range(n + 1):
        t = i / n; w = W * (math.sin(math.pi * t ** (.75 if shape == 1 else 1.15)) ** .75 if 0 < t < 1 else .02); a = curl * t; x = L * (math.sin(a) / a if abs(curl) > .01 and t else 1) * t; z = -L * (1 - math.cos(a)) / max(.01, curl) if curl else 0
        for j in (-1, -.5, 0, .5, 1): v.append((x, j * w, z + abs(j) * fold * w + (.05 * w * math.sin(t * 17 + j * 3) if abs(j) == 1 else 0)))
    for i in range(n):
        for j in range(4): q = i * 5 + j; f.append((q, q + 5, q + 6, q + 1))
    return v, f

def foliage(items, mat, slices, ysplit, name):
    """items: (matrix, L, W, curl, shape); written as one mesh per depth slice, each its own card"""
    bins = {}
    for M, L, W, c, sh in items:
        v, f = leafmesh(L, W, c, shape=sh); mid = (M @ Vector((L * .5, 0, 0))).y; k = sum(mid > q for q in ysplit) if slices else 0
        V, F = bins.setdefault(k, ([], [])); n = len(V); V += [M @ Vector(p) for p in v]; F += [tuple(n + a for a in q) for q in f]
    base = GRP[0]
    for k, (V, F) in bins.items():
        GRP[0] = f'{base}{k}' if slices else base; o = pydata('leaves', V, F, mat); mod(o, 'SUBSURF', levels=1, render_levels=1)
    GRP[0] = base

def pot(x, y, z, r, h, c=(.50, .46, .39), kind=0):
    P = [(0, 0), (r * .74, 0), (r * .80, .01), (r, h - .01), (r, h), (r * .92, h), (r * .9, h - .035), (0, h - .04)] if kind == 0 else [(0, 0), (r * .6, 0), (r * .95, h * .3), (r, h * .55), (r * .84, h), (r * .76, h), (r * .8, h * .85), (0, h - .05)]
    lathe(P, (x, y, z), paint(c, .75, .3)); cyl(r * .88, .01, (x, y, z + h - .045), paint((.045, .032, .022), 1, .6))

def fig(x, y, z0, h, spread=.33, leaves=62, c=(.055, .095, .035), slices=True, big=1, stems=3, r=.15, pc=(.50, .46, .39)):
    """a fiddle-leaf fig: a few bare stems leaning apart, broad cupped leaves crowding the top two thirds"""
    base = GRP[0]
    if slices: GRP[0] = base + 'pot'
    pot(x, y, z0, r, r * 1.75, pc, 1)
    if slices: GRP[0] = base + '1'
    it = []; bark = paint((.17, .125, .085), .85, .4); z1 = z0 + r * 1.65
    for s in range(stems):
        a = s / stems * math.tau + .7; pts = []
        for k in range(6):
            t = k / 5; pts.append((x + math.cos(a) * spread * .55 * t ** 1.4 + .03 * noise.noise(Vector((s * 7, t * 3, 1))), y + math.sin(a) * spread * .45 * t ** 1.4, z1 + (h - z1) * t * (1 - .13 * s)))
        tube(pts, .011, bark, taper=.45); n = leaves // stems
        for i in range(n):
            t = .28 + .72 * (i + .5) / n; k = min(4, int(t * 5)); q = t * 5 - k; p = Vector(pts[k]).lerp(Vector(pts[k + 1]), q); az = i * 2.4 + s * 1.3 + R.uniform(-.4, .4); el = R.uniform(-.15, .55) + .5 * (t > .93)
            L = R.uniform(.17, .28) * big * (1.05 - .35 * abs(t - .6))
            M = Matrix.Translation(p) @ Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(-el, 4, 'Y') @ Matrix.Rotation(R.uniform(-.4, .4), 4, 'X') @ Matrix.Translation((.025, 0, 0)); it.append((M, L, L * .31, R.uniform(.35, .95), 1))
    GRP[0] = base; foliage(it, leafmat(c), slices, (y - .09, y + .10), 'fig')

def olive(x, y, z0, h, spread=.4, twigs=70, c=(.10, .125, .075), slices=True, r=.17, pc=(.45, .41, .35)):
    base = GRP[0]
    if slices: GRP[0] = base + 'pot'
    pot(x, y, z0, r, r * 1.6, pc, 0)
    if slices: GRP[0] = base + '1'
    bark = paint((.20, .165, .125), .9, .5); z1 = z0 + r * 1.5; top = Vector((x + .04, y, z0 + (h - z0) * .55)); it = []
    tube([(x, y, z1), (x - .03, y + .01, (z1 + top.z) / 2), tuple(top)], .016, bark, taper=.7)
    for i in range(twigs):
        a = i * 2.4; u = ((i + .5) / twigs); up = R.uniform(.05, 1); r0 = spread * math.sqrt(R.uniform(.15, 1)) * math.sin(math.pi * min(.93, .22 + up * .72)); e = Vector((x + math.cos(a) * r0, y + math.sin(a) * r0 * .8, top.z - .15 + (h - top.z + .1) * up)); s = top.lerp(Vector((x, y, h)), up * .5); m = s.lerp(e, .5) + Vector((0, 0, .06))
        GRP[0] = (base + str(sum(m.y > q for q in (y - .09, y + .1)))) if slices else base; tube([tuple(s), tuple(m), tuple(e)], .0035, bark, 6, .4)
        d = (e - m).normalized()
        for k in range(17):
            p = s.lerp(m, min(1, k / 6)) if k < 6 else m.lerp(e, (k - 6) / 10); az = math.atan2(d.y, d.x) + (1 if k % 2 else -1) * R.uniform(.6, 1.2)
            it.append((Matrix.Translation(p) @ Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(R.uniform(-.7, .4), 4, 'Y') @ Matrix.Rotation(R.uniform(-1, 1), 4, 'X'), R.uniform(.055, .092), .0115, .3, 2))
    GRP[0] = base; foliage(it, leafmat(c), slices, (y - .09, y + .10), 'olive')

def trailing(x, y, z, length=.5, vines=9, c=(.085, .13, .05), r=.075, pc=(.55, .5, .42)):
    pot(x, y, z, r, r * 1.5, pc, 0); it = []; g = leafmat(c); z1 = z + r * 1.5
    for i in range(vines):
        a = i / vines * math.tau * .8 - 2.6 + R.uniform(-.2, .2); L = length * R.uniform(.3, 1); o = (x + math.cos(a) * r * 1.4, y + math.sin(a) * r * 1.4); pts = [(x + math.cos(a) * r * .5, y + math.sin(a) * r * .5, z1), (*o, z1 + .04), (o[0] + math.cos(a) * .03, o[1] - .01, z1 - L * .5), (o[0] + R.uniform(-.04, .04), o[1], z1 - L)]
        tube(pts, .0022, g, 6)
        for k in range(int(6 + L * 26)):
            t = k / (6 + L * 26) * 3; j = min(2, int(t)); p = Vector(pts[j]).lerp(Vector(pts[j + 1]), t - j); it.append((Matrix.Translation(p) @ Matrix.Rotation(R.uniform(-3.1, 0), 4, 'Z') @ Matrix.Rotation(R.uniform(.1, 1.1), 4, 'Y') @ Matrix.Rotation(R.uniform(-.6, .6), 4, 'X'), R.uniform(.045, .085), R.uniform(.017, .028), .7, 1))
    foliage(it, g, False, (), 'trail')

def branches(x, y, z, h=.6, n=5, c=(.12, .13, .07)):
    """a few cut stems in a vase"""
    it = []; bark = paint((.13, .09, .06), .9)
    for i in range(n):
        a = R.uniform(0, math.tau); s = R.uniform(.12, .3); e = Vector((x + math.cos(a) * s, y + math.sin(a) * s * .5, z + h * R.uniform(.7, 1))); m = Vector((x, y, z)).lerp(e, .5) + Vector((-.04 * math.cos(a), 0, .05)); tube([(x, y, z), tuple(m), tuple(e)], .0028, bark, 8, .4)
        for k in range(16):
            t = .3 + .7 * k / 15; p = (Vector((x, y, z)).lerp(m, t * 2) if t < .5 else m.lerp(e, t * 2 - 1)); it.append((Matrix.Translation(p) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Rotation(R.uniform(-.9, .5), 4, 'Y'), R.uniform(.04, .07), R.uniform(.012, .02), .5, 1))
    foliage(it, leafmat(c), False, (), 'cut')

# ---------------------------------------------------------------- light
def bulb(x, y, z, watts, r=.04, c=LAMP_C):
    d = bpy.data.lights.new('bulb', 'POINT'); d.energy = watts; d.color = c; d.shadow_soft_size = r; o = bpy.data.objects.new('bulb', d); o.location = (x, y, z); bpy.context.collection.objects.link(o); o.visible_camera = False; o['grp'] = '-'; LAMPS.append((d, watts)); return o

def spot(x, y, z, to, watts, angle=70, blend=.8, r=.03, c=LAMP_C):
    d = bpy.data.lights.new('spot', 'SPOT'); d.energy = watts; d.color = c; d.shadow_soft_size = r; d.spot_size = math.radians(angle); d.spot_blend = blend; o = bpy.data.objects.new('spot', d); o.location = (x, y, z)
    o.rotation_euler = (Vector(to) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); o.visible_camera = False; o['grp'] = '-'; LAMPS.append((d, watts)); return o

def drumshade(x, y, z, r0, r1, h, power=1.6, watts=30, c=LAMP_C):
    """a fabric shade (r0 below, r1 above) that glows, and a bulb throwing its light out of the open ends"""
    o = lathe([(r0, 0), (r0 * .5 + r1 * .5, h * .5), (r1, h)], (x, y, z), shade_mat(power, c), thick=.003, seg=96)
    t = metal(BRASS, .35)
    for rr, zz in ((r0, 0), (r1, h)): lathe([(rr - .002, zz - .003), (rr + .0025, zz - .003), (rr + .0025, zz + .003), (rr - .002, zz + .003), (rr - .002, zz - .003)], (x, y, z), cloth((.62, .56, .46)), 96)
    bulb(x, y, z + h * .45, watts, .035, c); return o

def floor_lamp(x, y, h=1.55, r=.21, power=1.5, watts=26, tone=BRASS):
    m = metal(tone, .3); cyl(.13, .018, (x, y, 0), m, .006); cyl(.009, h - .12, (x, y, .01), m); drumshade(x, y, h - .28, r, r * .78, .28, power, watts)

def table_lamp(x, y, z, h=.52, r=.17, power=1.5, watts=16, base=(.42, .37, .30), kind=1):
    vase(x, y, z, [3, 0, 1][kind % 3], h * 1.15 if kind % 3 == 0 else h * 1.25, base); cyl(.006, h * .35, (x, y, z + h * .3), metal(BRASS)); drumshade(x, y, z + h * .55, r, r * .72, h * .43, power, watts)

def lantern(x, y, z, r, ztop, power=1.1, watts=24, squash=.86):
    """a washi paper globe on a cord"""
    n = 48; P = []
    for i in range(n + 1):
        a = -math.pi / 2 * .94 + math.pi * .94 * i / n; rr = r * math.cos(a) * (1 + .006 * math.sin(i * math.pi)); P.append((rr, r * squash * math.sin(a)))
    o = lathe(P, (x, y, z), shade_mat(power, (1, .885, .76), .78, 17), seg=128); o.scale = (1, 1, 1); o.rotation_euler = (.015, -.02, .3)
    tube([(x, y, z + r * squash), (x, y, ztop)], .003, paint((.05, .045, .04))); cyl(.05, .02, (x, y, ztop - .02), paint((.72, .69, .62))); o.visible_shadow = False; bulb(x, y, z, watts, r * .7, (1, .885, .76)); return o

def pendant(x, y, z, ztop, r=.2, power=2.2, watts=30, c=(.62, .57, .48), kind='dome'):
    P = [(r, 0), (r * .985, r * .12), (r * .86, r * .42), (r * .55, r * .68), (r * .2, r * .80), (.03, r * .84), (.03, r * 1.0), (0, r * 1.0)] if kind == 'dome' else [(r, 0), (r * .35, r * .95), (.03, r * 1.1), (0, r * 1.1)]
    lathe(P, (x, y, z), gloss(c, .35), thick=.003); tube([(x, y, z + r), (x, y, ztop)], .003, paint((.05, .045, .04))); cyl(.045, .02, (x, y, ztop - .02), gloss(c, .35))
    m, *_ = glow(LAMP_C, power * 2.2); s = lathe([(.0, -.045), (.03, -.037), (.045, 0), (.03, .037), (0, .045)], (x, y, z + r * .3), m, 32); s.visible_shadow = False; spot(x, y, z + r * .35, (x, y, 0), watts, 150, .5, .05); bulb(x, y, z + r * .16, watts * .12, .05)

def desk_lamp(x, y, z, s=1, face=-1, watts=9, c=BRASS, to=None):
    """a jointed lamp: weighted base, two arms, a small turned shade tipped at the page"""
    m = metal(c, .3); cyl(.08 * s, .02, (x, y, z), m, .005); a = Vector((x, y, z + .02)); b = Vector((x - face * .10 * s, y + .03, z + .27 * s)); d = Vector((x + face * .17 * s, y - .04, z + .47 * s))
    leg(a, b, .006, .006, m); leg(b, d, .0055, .0055, m)
    for p in (b, d): lathe([(0, -.012), (.011, -.008), (.013, 0), (.011, .008), (0, .012)], p, m, 24, (math.pi / 2, 0, 0))
    tip = Vector(to) if to else Vector((x + face * .32 * s, y - .12, z)); aim = (tip - d).normalized(); q = (-aim).to_track_quat('Z', 'Y').to_euler()
    lathe([(.078 * s, -.10 * s), (.074 * s, -.075 * s), (.05 * s, -.02 * s), (.03 * s, .012 * s), (.022 * s, .045 * s), (0, .05 * s)], d, m, 48, q, .002)
    g, *_ = glow(LAMP_C, 5); k = lathe([(0, -.075 * s), (.028 * s, -.066 * s), (.034 * s, -.045 * s), (.02 * s, -.02 * s), (0, -.015 * s)], d, g, 24, q); k.visible_shadow = False
    spot(*(d + aim * .055 * s), tip, watts, 118, .5, .025)

def ambient(watts, x=0, y=1.5, z=2.7, w=2.2, c=(1, .895, .78)):
    """the rest of the flat, and the light that comes back off everything we did not build: broad, weak, casts no edge"""
    d = bpy.data.lights.new('amb', 'AREA'); d.energy = watts; d.color = c; d.size = w; o = bpy.data.objects.new('amb', d); o.location = (x, y, z); bpy.context.collection.objects.link(o)
    o.visible_camera = False; o.visible_glossy = False; o['grp'] = '-'; LAMPS.append((d, watts)); return o
