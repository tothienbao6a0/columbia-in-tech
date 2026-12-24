"""blender -b --factory-startup --python-exit-code 1 -P build.py -- <out figures.bin> [name part ...]
Everyone, cut, shaded and packed. figures.bin is gzip of: u32 header length, JSON header, vertices, indices."""
import gzip, json, os, struct, sys, time
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from clay import B, shade
from people import EVERYONE
from alumni import ALUMNI
EVERYONE = EVERYONE + ALUMNI
HEAD = 1.24  # figurines: heads a little large, so that faces read from above
args = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True)
verts, index, people = bytearray(), [], []; count = 0; SPAN = 2.5
for make in EVERYONE:
    if len(args) > 1 and not any(a in make.__name__ for a in args[1:]): continue
    t0 = time.time(); t = make(); shade(t.pieces); lods = []; tris = [0, 0]
    for lod in (0, 1):
        base, first, n = count, len(index), 0
        for p in t.pieces:
            if p.lods[lod] is None: continue
            v, f, nrm, w, ao = p.lods[lod]
            tone = np.clip(p.tone(v), .2, 1.9) if p.tone else np.ones(len(v))
            for q, m, b, a, c in zip(v, nrm, w, ao, tone):
                grow = (HEAD - 1) * sum(x for i, x in b if i in (B['head'], B['hair'])); q = [q[0] * (1 + grow), q[1] + (q[1] - t.g['headY']) * grow, q[2] * (1 + grow)]
                b = (b + [(0, 0)] * 4)[:4]; k = [round(x * 255) for _, x in b]; k[0] += 255 - sum(k)
                verts.extend(struct.pack('<3h2B3bB4B4B', *(round(float(x) / SPAN * 32767) for x in q), p.part, round(min(1, max(0, a)) * 255), *(round(float(x) * 127) for x in m), round(c * 127.5), *(i for i, _ in b), *k))
            index += (f + n).ravel().tolist(); n += len(v); tris[lod] += len(f)
        count += n; lods.append(dict(baseVertex=base, firstIndex=first, indexCount=len(index) - first))
    people.append(dict(rig=t.g, lods=lods, **({'who': t.who} if hasattr(t, 'who') else {}))); print(f"{t.g['name']}: {tris} triangles, {time.time() - t0:.1f}s", [(p.part, *(0 if l is None else len(l[1]) for l in p.lods)) for p in t.pieces])
head = json.dumps(dict(span=SPAN, vertices=count, indices=len(index), people=people), default=float, separators=(',', ':')).encode(); head += b' ' * (-(len(head) + 4) % 4)
raw = struct.pack('<I', len(head)) + head + bytes(verts) + np.array(index, '<u2').tobytes(); out = gzip.compress(raw, 9, mtime=0)
open(args[0], 'wb').write(out); print(f'{count} vertices, {len(index) // 3} triangles, {len(raw)} bytes, {len(out)} packed')
