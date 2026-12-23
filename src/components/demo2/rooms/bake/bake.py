"""blender -b --factory-startup --python-exit-code 1 -P bake.py -- <room> look|bake <outdir> [quality]

look: one photograph through the window, by a real perspective camera, to judge the room (and the shader) against.
bake: each wall and each card on its own, lamp light and sky light apart, plus the front and back depth of every card.
Walls are seen by a camera tilted as a visitor's eye is (so reflections are right) and cards from slightly above."""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, OpenImageIO as oiio
from mathutils import Matrix, Vector
import kit, furniture, roomset

argv = sys.argv[sys.argv.index('--') + 1:]
ROOM, MODE, OUT = argv[:3]; Q = float(argv[3]) if len(argv) > 3 else 1
os.makedirs(OUT, exist_ok=True)
S = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'METAL'; P.get_devices()
for d in P.devices: d.use = d.type == 'METAL'
S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'GPU'; C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
C.max_bounces = 10; C.diffuse_bounces = 7; C.glossy_bounces = 4; C.transmission_bounces = 6; C.sample_clamp_indirect = 6; C.caustics_reflective = C.caustics_refractive = False
C.use_adaptive_sampling = True; C.adaptive_threshold = .015
S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[1].default_value = 0

spec = roomset.build(ROOM)       # {'box': (x0, x1, D, H), 'pitch': {card: deg}, 'flat': [...], 'sky': k}
x0, x1, D, H = spec['box']; OW, OH, SILL = spec.get('open', (1.5, 2.0, .45)); MID = SILL + OH / 2
# the dusk outside, as the window lets it in: soft, a little cool, stronger from above
sky = bpy.data.lights.new('sky', 'AREA'); sky.shape = 'RECTANGLE'; sky.size = OW; sky.size_y = OH; sky.color = (.95, .985, 1.0); sky.energy = 1
so = bpy.data.objects.new('sky', sky); so.location = (0, -.02, MID); so.rotation_euler = (Vector((0, 1, -.22))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(so); so.visible_camera = False; so['grp'] = '-'; so.visible_glossy = True
SKYW = spec.get('sky', 1) * 4.5 * OW * OH / 3

def light(lamp, skyk):
    for t, v in kit.LAMPS:
        if hasattr(t, 'energy'): t.energy = v * lamp
        else: t.default_value = v * lamp
    sky.energy = SKYW * skyk

def show(groups):
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVE', 'CURVES'): o.visible_camera = groups is None and o['grp'] != 'front' or groups is not None and o['grp'] in groups

cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); S.camera = co

def render(path, w, h, spp, exr=True):
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = w, h, 100; C.samples = spp
    f = S.render.image_settings; f.media_type = 'MULTI_LAYER_IMAGE' if exr == 'z' else 'IMAGE'; f.file_format = 'OPEN_EXR_MULTILAYER' if exr == 'z' else 'OPEN_EXR' if exr else 'PNG'
    f.color_mode = 'RGBA'; f.color_depth = '32' if exr == 'z' else '16' if exr else '8'
    S.render.filepath = path; bpy.ops.render.render(write_still=True)

def read(path, part=0):
    i = oiio.ImageInput.open(path); i.seek_subimage(part, 0); a = i.read_image(part, 0, 0, 4, oiio.FLOAT); i.close(); return a

def look(slx, sly, name, w=600, spp=160, dist=8.2):
    """the window as the page sees it: from a distance, at slopes (slx, sly), cropped to the opening by a shifted lens"""
    show(None); cam.type = 'PERSP'; co.rotation_euler = (math.pi / 2, 0, 0); co.location = (-slx * dist, -dist, MID - sly * dist)
    cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36 * dist / OW; cam.shift_x = slx * dist / OW; cam.shift_y = sly * dist / OW; cam.clip_start = dist - .001; cam.clip_end = 100
    light(1, 1); C.samples = spp; p = f'{OUT}/{ROOM}-{name}.exr'; render(p, w, round(w * OH / OW), spp)

if MODE == 'look':
    v = {'0': (0, 0), 'd': (.3, -.42), 'u': (-.3, .42), 'r': (.6, -.1), 'l': (-.6, .1)}
    for k in (argv[4] if len(argv) > 4 else '0'): look(*v[k], k, int(480 * Q), int(140 * Q))
    sys.exit(0)

# ---------------------------------------------------------------- frames
def rot_frame(right, d):
    r = Vector(right).normalized(); f = Vector(d).normalized(); u = r.cross(f); return r, u, f

from mathutils.bvhtree import BVHTree
def solids(groups, frame, rect, w, h, alpha):
    """where each pixel's thing begins and ends along the line of sight, by casting through every closed shape"""
    r, u, f = frame; dg = bpy.context.evaluated_depsgraph_get(); runs = {}; far = 60.0
    for o in bpy.data.objects:
        if o.get('grp') not in groups or o.type not in ('MESH', 'CURVE'): continue
        e = o.evaluated_get(dg); me = e.to_mesh(); M = o.matrix_world; vs = [M @ v.co for v in me.vertices]
        if not vs: e.to_mesh_clear(); continue
        t = BVHTree.FromPolygons(vs, [p.vertices[:] for p in me.polygons]); e.to_mesh_clear(); a = np.array(vs); U, Vv, Wm = a @ np.array(r), a @ np.array(u), (a @ np.array(f)).min() - .05
        i0, i1 = max(0, int((U.min() - rect[0]) / (rect[2] - rect[0]) * w)), min(w, int((U.max() - rect[0]) / (rect[2] - rect[0]) * w) + 1); j0, j1 = max(0, int((rect[3] - Vv.max()) / (rect[3] - rect[1]) * h)), min(h, int((rect[3] - Vv.min()) / (rect[3] - rect[1]) * h) + 1)
        for j in range(j0, j1):
            pv = u * (rect[3] - (j + .5) / h * (rect[3] - rect[1])) + f * Wm
            for i in range(i0, i1):
                p = pv + r * (rect[0] + (i + .5) / w * (rect[2] - rect[0])); hs = []; q = 0.0
                for _ in range(8):
                    c = t.ray_cast(p + f * q, f, far)[3]
                    if c is None: break
                    hs.append(Wm + q + c); q += c + 5e-4
                if hs: runs.setdefault((j, i), []).extend([(hs[k], hs[k + 1]) for k in range(0, len(hs) - 1, 2)] or [(hs[0], hs[0] + .012)])
    F = np.full((h, w), 99, np.float32); Bk = np.full((h, w), -99, np.float32)
    for (j, i), sp in runs.items():
        sp.sort(); a, b = sp[0]
        for c, d in sp[1:]:
            if c > a + .5 * (b - a): break   # joined to it, not merely behind it
            b = max(b, d)
        F[j, i] = a; Bk[j, i] = max(b, a + .008)
    # hair and frayed edges have colour but no solid under them: borrow the nearest
    for _ in range(26):
        need = (Bk < F) & (alpha > .02)
        if not need.any(): break
        done = True
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            nf, nb = np.roll(F, d, ax), np.roll(Bk, d, ax); t = need & (nb >= nf) & (Bk < F); F[t] = nf[t]; Bk[t] = nf[t] + .02; done &= not t.any()
        if done: break
    return F, Bk

def shoot(tag, groups, frame, rect, wmin, ppm, depth, sppk=1):
    """an orthographic photograph of `groups` on the rectangle (u0,v0,u1,v1) of a frame (right, up, forward)"""
    r, u, f = frame; u0, v0, u1, v1 = rect; w, h = max(2, round((u1 - u0) * ppm)), max(2, round((v1 - v0) * ppm))
    cam.type = 'ORTHO'; cam.sensor_fit = 'HORIZONTAL'; cam.shift_x = cam.shift_y = 0; cam.ortho_scale = u1 - u0; cam.clip_start = .001; cam.clip_end = 60
    S.render.pixel_aspect_x = 1; S.render.pixel_aspect_y = 1
    def aim(r, f, w0): co.matrix_world = Matrix.Translation(r * ((u0 + u1) / 2 if r is frame[0] else -(u0 + u1) / 2) + u * ((v0 + v1) / 2) + f * w0) @ Matrix((r, u, -f)).transposed().to_4x4()
    show(groups); res = {'rect': [u0, v0, u1, v1], 'size': [w, h]}
    aim(r, f, wmin - 3); p = f'{OUT}/{ROOM}.{tag}'
    light(1, 0); render(p + '.lit.exr', w, h, int(420 * Q * sppk)); light(0, 1); render(p + '.sky.exr', w, h, int(200 * Q * sppk))
    A = {'lit': read(p + '.lit.exr'), 'sky': read(p + '.sky.exr')}
    if depth: A['front'], A['back'] = solids(groups, frame, rect, w, h, A['lit'][..., 3])
    for e in ('lit.exr', 'sky.exr', 'z.exr'):
        if os.path.exists(f'{p}.{e}'): os.remove(f'{p}.{e}')
    np.savez_compressed(p + '.npz', **{k: v.astype(np.float32) for k, v in A.items()}); return res

T = math.radians; DB = spec.get('face', D); meta = {'box': [x0, x1, DB, H], 'open': [OW, OH, SILL], 'level': spec['level'], 'people': any(o.type == 'CURVES' for o in bpy.data.objects), 'faces': {}, 'cards': [], 'glow': None}
FPPM = spec.get('ppm', {}); base = 230
X = (1, 0, 0)
p0 = T(26); F = {
    'back': (rot_frame(X, (0, 1, 0)), (x0, 0, x1, H), D - .5),
    'floor': (rot_frame(X, (0, math.cos(p0), -math.sin(p0))), (x0, 0, x1, D * math.sin(p0)), 0),
    'ceil': (rot_frame(X, (0, math.cos(p0), math.sin(p0))), (x0, H * math.cos(p0) - D * math.sin(p0), x1, H * math.cos(p0)), H * math.sin(p0))}
p1 = T(31); c1, s1 = math.cos(p1), math.sin(p1)
F['left'] = (rot_frame((c1, s1, 0), (-s1, c1, 0)), (x0 * c1, 0, x0 * c1 + D * s1, H), -x0 * s1)
F['right'] = (rot_frame((c1, -s1, 0), (s1, c1, 0)), (x1 * c1 - D * s1, 0, x1 * c1, H), x1 * s1)
only = argv[4].split(',') if len(argv) > 4 else None
for k, (fr, rect, w0) in F.items():
    if only and k not in only: continue
    meta['faces'][k] = {**shoot(k, [k], fr, rect, w0 - 1, FPPM.get(k, {'back': 300, 'ceil': 120, 'left': 190, 'right': 190}.get(k, base)), 0), 'ang': 26 if k in ('floor', 'ceil') else 31}

dg = bpy.context.evaluated_depsgraph_get(); cards = {}
for o in bpy.data.objects:
    g = o.get('grp')
    if o.type not in ('MESH', 'CURVE', 'CURVES') or g in F or g in ('front', '-', None): continue
    if o.type == 'CURVES':
        a = np.empty(len(o.data.points) * 3, np.float32); o.data.attributes['position'].data.foreach_get('vector', a); a = a.reshape(-1, 3); M = np.array(o.matrix_world); cards.setdefault(g, []).append(a @ M[:3, :3].T + M[:3, 3]); continue
    e = o.evaluated_get(dg); me = e.to_mesh(); n = len(me.vertices); a = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
    M = np.array(o.matrix_world); cards.setdefault(g, []).append(a @ M[:3, :3].T + M[:3, 3]); e.to_mesh_clear()
for g, vs in cards.items():
    if only and g not in only: continue
    v = np.concatenate(vs); flat = g in spec.get('flat', []) or g.rstrip('012') in spec.get('flat', []); th = T(0 if flat else spec.get('pitch', {}).get(g, 14))
    sway = spec.get('sway', {}).get(g, [0, 0]); fr = rot_frame(X, (0, math.cos(th), -math.sin(th))); r, u, f = [np.array(a) for a in fr]
    a, b, w = v @ r, v @ u, v @ f; ppm = FPPM.get(g, 341); pad = 3 / ppm; lo, hi = np.percentile(w, 0), np.percentile(w, 100)
    rect = (max(a.min(), x0 - .01) - pad, b.min() - pad, min(a.max(), x1 + .01) + pad, b.max() + pad)
    m = shoot(g, [g], fr, rect, float(lo), ppm, 0 if flat else float(hi)); m.update(name=g, sway=sway, w=[float(lo), float(hi)], pitch=math.degrees(th), flat=flat, y=float(np.mean(v[:, 1])), ymin=float(v[:, 1].min()), thick=spec.get('thick', {}).get(g, 9)); meta['cards'].append(m)
f = f'{OUT}/{ROOM}.json'
if only and os.path.exists(f):
    old = json.load(open(f)); old['faces'].update(meta['faces']); nn = [c['name'] for c in meta['cards']]; old['cards'] = [c for c in old['cards'] if c['name'] not in nn] + meta['cards']; meta = old
json.dump(meta, open(f, 'w'), default=float)
