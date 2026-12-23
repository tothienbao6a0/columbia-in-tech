"""People, seen from the back or the side across a room. A pose is a few joints; the body is a distance field round them
(so a shoulder is one form, not two), and the clothes are cloth, let fall on that body by the solver so their folds are real."""
from kit import *
import kit, openvdb

VOX = .0065

class Field:
    def __init__(s, lo, hi, vox=VOX):
        s.lo = np.array(lo, np.float32); s.v = vox; s.n = n = np.ceil((np.array(hi) - lo) / vox).astype(int)
        g = np.meshgrid(*[np.arange(k, dtype=np.float32) * vox + l for k, l in zip(n, lo)], indexing='ij'); s.p = np.stack(g, -1); s.d = np.full(n, 1.0, np.float32)
    def sub(s, pts, r):
        a = np.min(pts, 0) - r; b = np.max(pts, 0) + r; i = np.clip(((a - s.lo) / s.v).astype(int), 0, s.n); j = np.clip(((b - s.lo) / s.v).astype(int) + 1, 0, s.n); return tuple(slice(x, y) for x, y in zip(i, j))
    def add(s, a, b, ra, rb, k=.02, flat=None):
        """a tapering limb from a to b; flat = (axis, ratio) narrows it along an axis"""
        a, b = np.array(a, np.float32), np.array(b, np.float32); w = s.sub([a, b], max(ra, rb) + k + .06); p = s.p[w] - a; ba = b - a; m = 1.0
        if flat is not None: n, q = np.array(flat[0], np.float32), flat[1]; n = n / np.linalg.norm(n); m = q; p = p + ((p @ n) * (1 / q - 1))[..., None] * n; ba = ba + n * (ba @ n) * (1 / q - 1)
        h = np.clip(p @ ba / max(ba @ ba, 1e-9), 0, 1); d = np.sqrt(((p - h[..., None] * ba) ** 2).sum(-1)) - (ra + (rb - ra) * h); s.blend(w, d * (m + 1) / 2, k)
    def blend(s, w, d, k):
        o = s.d[w]; h = np.clip(.5 + .5 * (o - d) / k, 0, 1); s.d[w] = o * (1 - h) + d * h - k * h * (1 - h)
    def ball(s, c, r, k=.015, scale=(1, 1, 1), R3=None):
        c = np.array(c, np.float32); r = np.array(scale, np.float32) * r; w = s.sub([c], r.max() + k + .04); p = s.p[w] - c
        if R3 is not None: p = p @ R3
        s.blend(w, (np.sqrt(((p / r) ** 2).sum(-1)) - 1) * r.min(), k)
    def mesh(s, d=None):
        g = openvdb.FloatGrid(1.0); g.copyFromArray((s.d if d is None else d).astype(np.float32)); v, q = g.convertToQuads(0.0); return v * s.v + s.lo, [tuple(map(int, a)) for a in q]

def V(*a): return np.array(a, float)
def unit(a): return a / max(np.linalg.norm(a), 1e-9)
def bend(a, c, l0, l1, pole):
    """the middle joint of a two-bone limb"""
    d = c - a; L = min(np.linalg.norm(d), (l0 + l1) * .999); u = unit(d); h = (l0 ** 2 - l1 ** 2 + L ** 2) / (2 * L); q = unit(pole - u * (pole @ u)); return a + u * h + q * math.sqrt(max(0, l0 ** 2 - h ** 2)), a + u * L

def skinmat(c):
    m, n, l, b = kit._nt('skin'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .5; b.inputs['Subsurface Weight'].default_value = .15; b.inputs['Subsurface Radius'].default_value = (.01, .004, .002); return m

def hairmat(c):
    m, n, l, b = kit._nt('hair'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .62; b.inputs['Specular IOR Level'].default_value = .35; return m

def cloth_on(v, q, body, mat, pins, grow, frames, bendk):
    """let a loose skin of cloth settle on the body"""
    o = pydata('garment', v, q, mat); vg = o.vertex_groups.new(name='pin')
    for i in np.nonzero(pins > 0)[0]: vg.add([int(i)], float(pins[i]), 'REPLACE')
    if not any(m.type == 'COLLISION' for m in body.modifiers): body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .005; body.collision.cloth_friction = 30
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = .25; s.tension_stiffness = 30; s.compression_stiffness = 30; s.shear_stiffness = 12; s.bending_stiffness = bendk; s.air_damping = 3; s.vertex_group_mass = 'pin'; s.shrink_min = -grow
    m.collision_settings.distance_min = .005; m.collision_settings.use_self_collision = False; m.point_cache.frame_end = frames; sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); sc.frame_set(1); p = obj('garment', me); mod(p, 'SMOOTH', factor=.5, iterations=2); mod(p, 'SUBSURF', levels=1, render_levels=1); return p

BASE = dict(pelvis=V(0, 0, .93), lean=0, twist=0, side=0, nod=0, turn=0, lh=V(-.27, .06, .80), rh=V(.27, .06, .80), lf=V(-.11, 0, .08), rf=V(.11, .04, .08), le=V(-1, -.6, -.2), re=V(1, -.6, -.2), lk=V(-.1, 1, 0), rk=V(.1, 1, 0))
def person(place, face, pose, top=(.10, .105, .10), trousers=(.05, .052, .058), skin=(.42, .26, .17), hair=(.03, .02, .014), cut='short', long=0, scale=1.0, knit=True, shoes=(.03, .027, .024), sd=3):
    """place: a point on the floor; face: radians, 0 looks along +y (away from us), pi towards us.
    pose: hands and feet in the body's own frame: x to its right, y ahead, z up from the floor."""
    P = {**BASE, **pose}; hip = P['pelvis']; le, tw = P['lean'], P['twist']; up = unit(V(P['side'], math.sin(le), math.cos(le))); up0 = unit(V(P['side'] * .3, math.sin(le * .45), math.cos(le * .45)))
    waist = hip + up0 * .17; chest = waist + up * .19; neck = chest + unit(up + V(0, .10, 0)) * .165; ax = unit(V(math.cos(tw), math.sin(tw), P.get('drop', 0))); fw = unit(np.cross(up, ax)); hx = V(1, 0, 0)
    sh = {s: chest + up * .095 + ax * s * .175 for s in (-1, 1)}; hj = {s: hip + hx * s * .088 + V(0, 0, -.02) for s in (-1, 1)}; el, wr, kn, an = {}, {}, {}, {}
    for s, h, e, f, k in ((-1, 'lh', 'le', 'lf', 'lk'), (1, 'rh', 're', 'rf', 'rk')): el[s], wr[s] = bend(sh[s], P[h], .285, .255, P[e]); kn[s], an[s] = bend(hj[s], P[f], .43, .42, P[k])
    f0 = unit(fw * math.cos(P['turn']) + ax * math.sin(P['turn'])); hu = unit(up * .5 + V(0, 0, .8) + f0 * P['nod']); hf = unit(f0 - hu * (f0 @ hu)); hr = np.cross(hf, hu); H = np.stack([hr, hf, hu], 1).astype(np.float32); hc = neck + unit(up * .4 + hu * .6) * .160 + hf * .026
    pts = [hip, chest, neck, hc, *sh.values(), *el.values(), *wr.values(), *kn.values(), *an.values()]; lo = np.min(pts, 0) - .28; hi = np.max(pts, 0) + .28; lo[2] = max(lo[2], -.02)
    B = Field(lo, hi)
    B.add(hip - up0 * .035, hip + up0 * .05, .165, .158, .03, (fw, .72)); B.add(hip + up0 * .05, waist, .150, .134, .05, (fw, .72)); B.add(waist, chest, .134, .158, .06, (fw, .70)); B.add(chest - up * .02, chest + up * .055, .158, .150, .05, (fw, .70))
    for s in (-1, 1): B.add(neck - up * .045 - fw * .012, sh[s] + up * .012, .052, .050, .05, (fw, .85)); B.add(sh[s], el[s], .058, .044, .035); B.add(el[s], wr[s], .044, .031, .02)
    if long: B.add(hip, hip - V(0, 0, long), .165, .185, .05, (fw, .78)) # a coat's skirt
    topd = B.d.copy(); B.d[:] = 1; B.add(hip + up0 * .06, hip - up0 * .02, .152, .166, .03, (fw, .74))
    for s, k in ((-1, 'lk'), (1, 'rk')): B.add(hip - fw * .05 + hx * s * .06 - up0 * .05, hip - fw * .045 + hx * s * .07, .100, .09, .05); B.add(hj[s], kn[s], .088, .060, .05); B.add(kn[s], an[s], .060, .046, .03); B.ball(kn[s] + unit(P[k]) * .012, .05, .03)
    legd = B.d.copy()
    S = Field(lo, hi, .0045); hp = lambda x, y, z: hc + hr * x + hf * y + hu * z
    S.add(neck - up * .06, hc - hu * .06 - hf * .018, .056, .053, .02)
    S.ball(hp(0, -.014, .028), 1, .02, (.076, .097, .090), H); S.ball(hp(0, .038, -.028), 1, .035, (.060, .062, .078), H); S.ball(hp(0, .058, -.085), .026, .035)
    for s in (-1, 1): S.add(hp(s * .050, 0, -.060), hp(s * .020, .055, -.092), .016, .016, .03); S.ball(hp(s * .080, -.008, -.012), 1, .006, (.010, .018, .031), H)
    S.add(hp(0, .094, .012), hp(0, .112, -.026), .008, .013, .012); S.ball(hp(0, .083, .026), 1, .02, (.05, .014, .014), H); S.ball(hp(0, .092, -.056), 1, .012, (.022, .012, .010), H)
    for s in (-1, 1):
        hd = unit(P.get('ld' if s < 0 else 'rd', unit(wr[s] - el[s]))); pn = P.get('ln' if s < 0 else 'rn', V(0, 0, -1)); pn = unit(pn - hd * (pn @ hd) + V(1e-4, 0, 0)); sd_ = unit(np.cross(hd, pn)); c = wr[s]; cur = P.get('grip', .35); th = sd_ * (1 if sd_[0] * s < 0 else -1)
        S.add(c - hd * .06, c + hd * .02, .029, .027, .015, (pn, .8)); S.add(c + hd * .025, c + hd * .075, .036, .040, .015, (pn, .42))
        for q in range(4): b = c + hd * (.088 - .004 * abs(q - 1)) + sd_ * (q - 1.5) * .019; m = b + unit(hd + pn * cur * .7) * .036; e = m + unit(hd * (1 - cur * .7) + pn * cur * 1.3) * .032; S.add(b, m, .0095, .0085, .008); S.add(m, e, .0085, .007, .004)
        S.add(c + hd * .03 + th * .030, c + hd * .08 + th * .050 + pn * .018, .012, .009, .012)
    made = []; sk = pydata('skin', *S.mesh(), skinmat(skin)); mod(sk, 'SMOOTH', factor=.5, iterations=3); made.append(sk)
    F = Field(np.min([an[-1], an[1]], 0) - .28, np.max([an[-1], an[1]], 0) + .28, .005); z = V(0, 0, 1)
    for s in (-1, 1): fd = unit(P.get('lfd' if s < 0 else 'rfd', V(s * .16, 1, 0))); a = an[s]; F.add(a - z * .005, a - fd * .02 - z * .045, .043, .040, .02); F.add(a - fd * .035 - z * .046, a + fd * .13 - z * .052, .038, .044, .03, (z, .72)); F.add(a + fd * .10 - z * .055, a + fd * .165 - z * .060, .042, .034, .02, (z, .6))
    made.append(pydata('shoe', *F.mesh(), gloss(shoes, .4)))
    v, q = B.mesh(np.minimum(topd, legd) + .003); body = pydata('body', v, q, cloth(top)); g0 = B.p
    def ptop(v):
        w = np.zeros(len(v)); dn = (v - neck) @ up; r = np.linalg.norm((v - neck) - np.outer(dn, up), axis=1); w[(dn > -.05) & (r < .085)] = 1; hh = (v - hip) @ up0; w[hh < -.06] = .5
        for s in (-1, 1): w[np.linalg.norm(v - wr[s], axis=1) < .05] = 1
        return w
    def ptro(v):
        w = np.zeros(len(v)); w[((v - hip) @ up0) > -.045] = 1
        for s in (-1, 1): w[np.linalg.norm(v - an[s], axis=1) < .06] = .8
        return w
    u32 = up0.astype(np.float32); hem = -((g0 - (hip - up0 * (.085 + long)).astype(np.float32)) @ u32); collar = (g0 - (neck + up * .004).astype(np.float32)) @ unit(up + V(0, .25, 0)).astype(np.float32)
    v, q = B.mesh(np.maximum(legd - .008, (g0 - (hip - up0 * .015).astype(np.float32)) @ u32)); made.append(cloth_on(v, q, body, cloth(trousers, .1, .12), ptro(v), .05, 26, .5))
    for q in made[-1].data.vertices: # tuck the waistband well inside the top
        c = np.array(q.co); t = (c - hip) @ up0; k = 1 - .26 * float(np.clip((t + .12) / .06, 0, 1)); a = hip + up0 * t; q.co = a + (c - a) * k if t > -.12 else c
    v, q = B.mesh(np.maximum(topd - .017 - .010 * np.clip(-((g0 - hip.astype(np.float32)) @ u32) / .08, 0, 1), np.maximum(hem, collar))); made.append(cloth_on(v, q, body, cloth(top, .4 if knit else .1, .14 if knit else .08), ptop(v), .07, 26, 1.4 if knit else .5))
    ring = [tuple(neck + up * (.004 - .016 * math.sin(a)) + ax * math.cos(a) * .064 + fw * (math.sin(a) * .062 + .002)) for a in [i / 32 * math.tau for i in range(33)]]; made.append(tube(ring, .0095, cloth(top, .4, .14), 3))
    bpy.data.objects.remove(body); made.append(hair_on(hc, H, hair, cut, sd)); bpy.context.view_layer.update()
    M = Matrix.Translation(place) @ Matrix.Rotation(face, 4, 'Z') @ Matrix.Scale(scale, 4)
    for o in made: o.matrix_world = M @ o.matrix_world; o['grp'] = GRP[0]
    return made

def smooth_np(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rows(a): return a / np.maximum(np.linalg.norm(a, axis=1), 1e-5)[:, None]

def hair_on(hc, H, col, cut, sd):
    """combed strands laid over the skull: short back and sides, a bob, or tied up"""
    N = 26000; g = np.random.default_rng(sd); K = 9; d = rows(g.normal(size=(N * 4, 3))); r = np.array([.077, .098, .091]); c0 = np.array([0, -.014, .028]); bun = np.array([0, -.118, .055])
    x, y, z = d.T; front = smooth_np(-.1, .75, y); low = -.62 + 1.22 * front - .10 * np.abs(x) * (1 - front); side = (np.abs(x) > .72) & (y > .10) & (z < .12); d = d[(z > low + g.normal(0, .035, len(z))) & ~side][:N]; N = len(d)
    root = d * r + c0; tan = lambda t: rows(t - d * (t * d).sum(1)[:, None]); t0 = tan(bun - root) if cut == 'bun' else tan(root - np.array([.018, -.055, .125]))
    L = {'short': .024 + .040 * np.clip((d[:, 2] + .25) * 1.2, 0, 1), 'bob': .15 + .21 * np.clip(d[:, 2] + .5, 0, 1.3), 'bun': np.minimum(.17, np.linalg.norm(root - bun, axis=1) * 1.12)}[cut] * g.uniform(.60, 1.22, N) * (1 + .22 * np.sin(d @ np.array([17., 11., 23.]) + sd))
    hsh = np.sin(np.floor((root + 1) * 95) @ np.array([12.9, 78.2, 37.7])) * 43758.5; cj = np.stack([np.modf(hsh * k)[0] for k in (1, 1.7, 2.3)], 1); lift = {'short': .012, 'bob': .003, 'bun': .006}[cut]
    P = np.zeros((N, K, 3)); p = root.copy(); q = t0 * .85 + d * (.2 if cut == 'bun' else .75) + cj * .30 + g.normal(0, .11, (N, 3)); fly = g.random(N) < .05; phase = g.uniform(0, math.tau, N); wave = np.sin(np.floor(phase * 3)) * .10
    if cut == 'bob': q[:, 0] += np.where(root[:, 0] > .02, .5, -.5) * smooth_np(-.02, .06, root[:, 1])
    for k in range(K):
        P[:, k] = p; q = rows(q); p = p + q * (L / (K - 1))[:, None]; e = (p - c0) / r; m = np.linalg.norm(e, axis=1); want = 1 + (lift * (.55 + .9 * cj[:, 0]) + (.004 if cut == 'bob' else .016) * k / K + fly * .012 * (k / K) ** 2) / .088; q[:, 0] += wave * math.sin(k * 1.1)
        p = np.where((m < want)[:, None], e / np.maximum(m, 1e-4)[:, None] * want[:, None] * r + c0, p); nr = e / np.maximum(m, 1e-4)[:, None]; q = q - nr * np.maximum(0, (q * nr).sum(1))[:, None] * .7; q[:, 2] -= {'short': .10, 'bob': .42, 'bun': 0}[cut]
        if cut == 'bob': b = p[:, 2] < -.02; q[b] = q[b] * np.array([.55, .55, 1]) + np.array([0, 0, -.5])
        if cut == 'bun': q = q * .5 + rows(bun - p) * .7
    if cut == 'bun':
        n2 = 3500; a, b = g.uniform(0, math.tau, (2, n2)); Q = np.zeros((n2, K, 3))
        for k in range(K): A = a + k * .30; Bb = b + k * .12; rr = .020 + .020 * np.cos(Bb); Q[:, k] = np.stack([rr * np.cos(A), -.128 + .018 * np.sin(Bb), .062 + rr * np.sin(A)], 1)
        P = np.concatenate([P, Q]); N += n2
    W = P @ H.T.astype(float) + hc; h = bpy.data.hair_curves.new('hair'); h.add_curves([K] * N); h.attributes['position'].data.foreach_set('vector', W.reshape(-1).astype(np.float32))
    ra = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); ra.data.foreach_set('value', (np.tile(np.linspace(1, .35, K), N) * .00036).astype(np.float32))
    o = bpy.data.objects.new('hair', h); bpy.context.collection.objects.link(o); h.materials.append(hairmat(col)); return o

# poses, in the body's own frame
STAND = dict(pelvis=V(.02, 0, .94), lean=.02, side=.03, twist=.10, lh=V(-.24, .10, .84), rh=V(.10, .30, 1.10), rf=V(.13, .05, .08), lf=V(-.10, -.02, .08), re=V(1, -.5, -.6), nod=.10)
TALK = dict(pelvis=V(-.03, 0, .94), lean=-.02, side=-.03, twist=-.12, lh=V(-.16, .34, 1.08), rh=V(.23, .05, .84), rf=V(.14, .10, .08), lf=V(-.10, -.03, .08), le=V(-1, -.5, -.7), nod=.02)
DESK = dict(pelvis=V(0, 0, .55), lean=.16, lh=V(-.20, .50, .79), rh=V(.22, .46, .79), lf=V(-.15, .36, .08), rf=V(.17, .46, .08), le=V(-1, -.4, -.9), re=V(1, -.4, -.9), nod=.16)
KEYS = dict(DESK, pelvis=V(0, 0, .58), lean=.07, lh=V(-.27, .48, .73), rh=V(.23, .49, .73), rf=V(.10, .55, .08), lf=V(-.17, .38, .08), nod=.20)
SIT = dict(pelvis=V(0, 0, .53), lean=-.34, lh=V(-.13, .36, .74), rh=V(.13, .37, .74), lf=V(-.10, .60, .08), rf=V(.12, .52, .08), le=V(-1, -.3, -.8), re=V(1, -.3, -.8), nod=.42)
WALK = dict(pelvis=V(0, 0, .93), lean=.05, twist=-.10, lh=V(-.24, .20, .86), rh=V(.24, -.16, .88), lf=V(-.08, -.34, .16), rf=V(.09, .32, .10), lfd=V(-.05, 1, -.7), rfd=V(.12, 1, .25), nod=.05)
POCKETS = dict(pelvis=V(.03, 0, .94), side=.03, lh=V(-.20, .08, .92), rh=V(.20, .10, .92), le=V(-1, -.8, 0), re=V(1, -.8, 0), rf=V(.15, .06, .08), lf=V(-.09, 0, .08), nod=.02)
SOFA = dict(pelvis=V(0, 0, .53), lean=-.22, lh=V(-.18, .30, .62), rh=V(.20, .32, .62), lf=V(-.10, .62, .08), rf=V(.12, .58, .08), nod=.05)
