"""Bigger pieces, each built from kit.py parts and placed by the centre of its footprint."""
from kit import *

LINEN = (.50, .445, .36); OAT = (.40, .345, .265); MOSS = (.105, .115, .072); CLAY = (.30, .185, .125); INKC = (.075, .078, .078); CREAM = (.62, .57, .48); RUST = (.27, .125, .07); STONE = (.33, .31, .27); TOBACCO = (.19, .105, .055)

def at(objs0, x, y, rot, z=0):
    """turn and place everything made since objs0"""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z'); bpy.context.view_layer.update()
    for o in [o for o in bpy.data.objects if o not in objs0]: o.matrix_world = M @ o.matrix_world
def now(): return set(bpy.data.objects)

def sofa(x, y, w=2.1, rot=0, c=LINEN, d=.92, seats=2, pillows=((-.7, CLAY), (.72, OAT)), legs='oak', throw=None):
    """front towards -y"""
    s = now(); m = cloth(c); a = .17; hs = .42; parts = []
    parts.append(slabcushion(w - .02, d - .06, .17, (0, 0, .235), m, rad=.035, crown=0, wrinkle=.5))
    for sx in (-1, 1): parts.append(slabcushion(a, d, .46, (sx * (w / 2 - a / 2), 0, .39), m, rad=.075, crown=.012, wrinkle=1.1))
    parts.append(slabcushion(w - .02, .20, .60, (0, d / 2 - .10, .47), m, rad=.075, crown=.01, wrinkle=.9))
    iw = w - 2 * a
    for i in range(seats):
        cw = iw / seats; cx = -iw / 2 + cw * (i + .5)
        parts.append(slabcushion(cw - .006, d - .24, .17, (cx, -.10, hs - .025), m, (0, 0, R.uniform(-.008, .008)), .05, .028, 1.3))
        parts.append(slabcushion(cw - .012, .20, .47, (cx, d / 2 - .27, hs + .275), m, (-.20 + R.uniform(-.03, .03), 0, R.uniform(-.012, .012)), .085, .03, 1.7))
    g0 = GRP[0]; GRP[0] = g0 + 'P'
    for px, pc, *dent in pillows: cushion(.50, .50, .19, (px, -.02 + d / 2 - .36, hs + .285), cloth(pc), (math.pi / 2 - .36, R.uniform(-.13, .13), R.uniform(-.25, .25)), wrinkle=1.4, dent=dent[0] if dent else 0)
    for sx in (-1, 1):
        for sy in (-1, 1): leg((sx * (w / 2 - .12), sy * (d / 2 - .1), .16), (sx * (w / 2 - .10), sy * (d / 2 - .09), 0), .022, .014, wood(legs, 'z'))
    if throw: t = drape(.52, 1.35, (throw[0], -.02, 1.05), cloth(throw[1], .5, .16), parts, .06)
    GRP[0] = g0
    at(s, x, y, rot)

def jacket(chair, x, y, rot, c=(.045, .05, .058)):
    """thrown over the back of a chair and left: a back, a collar's width, two sleeves"""
    def cut(u, v): return abs(u) < .27 and not (v > .33 and abs(u) < .075) or (.14 < v + .35 * (abs(u) - .27) < .33 and abs(u) < .62)
    q = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, 'Z') @ Vector((0, .40, 1.10)); return drape(1.26, .98, q, cloth(c, .5, .08, 300), [o for o in chair if o.type == 'MESH'], rot + math.pi, 80, .009, 62, cut)

def lounge(x, y, rot=0, c=TOBACCO, frame='oak', pillow=None):
    """a low armchair: a bent oak frame, two loose cushions"""
    s = now(); m = cloth(c, .3)
    for sx in (-1, 1):
        X = sx * .335; leg((X, -.32, 0), (X, -.29, .55), .013, .019, wood(frame, 'z')); leg((X, .38, 0), (X, .26, .52), .013, .019, wood(frame, 'z'))
        o = tube([(X, -.37, .555), (X, -.15, .565), (X, .12, .545), (X, .34, .50)], .02, wood(frame, 'y')); o.scale = (1.25, 1, 1); o.location.x = -X * .25
        tube([(X, -.30, .28), (X, .32, .235)], .014, wood(frame, 'y'))
    for z, yy in ((.27, -.30), (.24, .30)): box((.67, .03, .045), (0, yy, z), frame, .008)
    for k in range(5): zz = .42 + k * .10; box((.62, .014, .035), (0, .27 + (zz - .3) * .36, zz), frame, .005, (-.34, 0, 0))
    slabcushion(.60, .62, .13, (0, -.03, .355), m, (.075, 0, 0), .045, .03, 1.3); slabcushion(.58, .14, .60, (0, .30, .70), m, (-.36, 0, 0), .06, .02, 1.5)
    if pillow: g0 = GRP[0]; GRP[0] = g0 + 'P'; cushion(.42, .30, .13, (0, .15, .56), cloth(pillow), (math.pi / 2 - .45, 0, .08)); GRP[0] = g0
    at(s, x, y, rot)

def desk(x, y, w=1.5, d=.68, h=.735, rot=0, tone='oak', drawers=1):
    s = now(); box((w, d, .028), (0, 0, h - .028), tone, .004)
    for sx in (-1, 1):
        for sy in (-1, 1): leg((sx * (w / 2 - .09), sy * (d / 2 - .08), h - .03), (sx * (w / 2 - .045), sy * (d / 2 - .045), 0), .021, .013, wood(tone, 'z'))
    box((w - .18, .02, .085), (0, d / 2 - .09, h - .113), tone, .003)
    for sx in (-1, 1): box((.018, d - .16, .085), (sx * (w / 2 - .10), 0, h - .113), tone, .003)
    if drawers:
        for i in range(2): X = (i - .5) * (w / 2 - .1); box((w / 2 - .115, .018, .08), (X, -d / 2 + .075, h - .11), tone, .003, wood_axis='x'); cyl(.009, .018, (X, -d / 2 + .066, h - .07), metal(BRASS), rot=(math.pi / 2, 0, 0))
    at(s, x, y, rot)

def chair(x, y, rot=0, tone='oak', seat=OAT):
    """a plain round-backed wooden desk chair, back towards +y"""
    s = now()
    for sx in (-1, 1): leg((sx * .20, -.19, .43), (sx * .225, -.215, 0), .017, .011, wood(tone, 'z')); leg((sx * .19, .20, .43), (sx * .215, .25, 0), .017, .011, wood(tone, 'z')); leg((sx * .19, .20, .43), (sx * .225, .245, .74), .016, .012, wood(tone, 'z'))
    slabcushion(.46, .44, .05, (0, 0, .45), cloth(seat), (0, 0, 0), .022, .012, .4)
    for z in (.36,): box((.38, .018, .045), (0, -.19, z), tone, .004); box((.36, .018, .045), (0, .19, z), tone, .004)
    o = tube([(-.245, .20, .73), (-.16, .285, .755), (0, .315, .765), (.16, .285, .755), (.245, .20, .73)], .018, wood(tone, 'x')); o.scale = (1, 1, 1.9); o.location.z = -.665; at(s, x, y, rot)

def shelves(x0, x1, y1, z0, z1, rows, cols, d=.27, tone='oak', t=.026, fill=.9, back=None, holes=(), objects=True, inks=INKS):
    """a bookcase against the back wall at y1. Rows are uneven, as built ones are. holes: (col,row) left for objects"""
    y0 = y1 - d; cw = (x1 - x0 - t) / cols
    box((x1 - x0, .012, z1 - z0), ((x0 + x1) / 2, y1 - .006, z0), back or tone, 0, wood_axis='z')
    for i in range(cols + 1): box((t, d - .012, z1 - z0), (x0 + t / 2 + i * cw, y0 + (d - .012) / 2, z0), tone, .002)
    hs = [1.12 - .04 * k + (.10 if k == 0 else 0) for k in range(rows)]; H = (z1 - z0 - t); acc = [0]
    for q in hs: acc.append(acc[-1] + q / sum(hs) * H)
    for c in range(cols):
        for r in range(rows + 1): box((cw - t, d - .016, t), (x0 + t + c * cw + (cw - t) / 2, y0 + .002 + (d - .016) / 2, z0 + acc[r]), tone, .002)
        for r in range(rows):
            a, b = x0 + t + c * cw + .004, x0 + (c + 1) * cw - .004; z = z0 + acc[r] + t; hh = acc[r + 1] - acc[r] - t; yy = y0 + .035
            if (c, r) in holes:
                k = R.randrange(4); X = (a + b) / 2 + R.uniform(-.1, .1)
                if k == 0: vase(X, yy + .09, z, 0, min(1, hh / .28), R.choice([CREAM, STONE, CLAY]))
                elif k == 1: zz = stack(X, yy + .09, z, 4); vase(X, yy + .09, zz, 2, .6, CREAM)
                elif k == 2: vase(X - .08, yy + .08, z, 3, min(.85, hh / .34), INKC); vase(X + .09, yy + .1, z, 1, .8, CREAM)
                else: books(a, a + (b - a) * .4, yy, z, hh - .04, d - .06, inks=inks); vase(b - .12, yy + .08, z, 0, min(.9, hh / .3), STONE)
                continue
            f = R.uniform(fill - .22, fill + .1); q = R.random()
            if q < .14 and objects: books(a, a + (b - a) * .55, yy, z, hh - .03, d - .06, inks=inks); stack(b - .16, yy + .09, z, R.randint(2, 5), inks=inks)
            else: books(a, b, yy, z, hh - .025, d - .06, min(1, f), inks=inks)

def sidetable(x, y, h=.50, r=.22, tone='walnut'):
    cyl(r, .022, (x, y, h - .022), wood(tone, 'x'), .006); cyl(.016, h - .03, (x, y, .01), wood(tone, 'z')); lathe([(0, 0), (.13, 0), (.13, .012), (.03, .03), (.016, .06), (0, .06)], (x, y, 0), wood(tone, 'x'))

def lowtable(x, y, w=1.0, d=.55, h=.36, tone='oak', rot=0):
    s = now(); box((w, d, .035), (0, 0, h - .035), tone, .01)
    for sx in (-1, 1): box((.035, d - .10, h - .035), (sx * (w / 2 - .14), 0, 0), tone, .004, wood_axis='z')
    box((w - .3, d - .16, .018), (0, 0, .13), tone, .003); at(s, x, y, rot)

def credenza(x, y, w=1.6, d=.42, h=.66, tone='walnut', doors=3):
    box((w, d, h - .16), (x, y, .16), tone, .004, wood_axis='x'); dw = (w - .04) / doors
    for i in range(doors): box((dw - .006, .018, h - .20), (x - w / 2 + .02 + dw * (i + .5), y - d / 2 - .006, .18), tone, .002, wood_axis='x'); cyl(.007, .016, (x - w / 2 + .02 + dw * (i + .88), y - d / 2 - .012, h * .62), metal(BRASS), rot=(math.pi / 2, 0, 0))
    for sx in (-1, 1):
        for sy in (-1, 1): leg((x + sx * (w / 2 - .12), y + sy * (d / 2 - .07), .165), (x + sx * (w / 2 - .09), y + sy * (d / 2 - .05), 0), .018, .011, wood(tone, 'z'))

def piano(x, y, rot=0, tone='black'):
    """an upright, keyboard towards -y, and its bench"""
    s = now(); m = gloss((.014, .012, .011), .13, .6) if tone == 'black' else wood(tone, 'x', .25); W = 1.48
    box((W, .34, 1.12), (0, .14, .04), m, .006); box((W + .02, .40, .028), (0, .13, 1.16), m, .008); box((W - .08, .02, .44), (0, -.035, .70), m, .004); box((W - .08, .02, .50), (0, -.03, .10), m, .004)
    box((W, .30, .055), (0, -.15, .60), m, .008); box((W, .03, .10), (0, -.03, .655), m, .004)
    for sx in (-1, 1): box((.055, .31, .13), (sx * (W / 2 - .0275), -.155, .635), m, .014); box((.06, .30, .60), (sx * (W / 2 - .03), -.14, 0), m, .01)
    kw = (W - .14) / 52; iv = gloss((.72, .68, .60), .2); eb = gloss((.012, .011, .01), .2)
    for i in range(52): box((kw - .0012, .145, .018), (-W / 2 + .07 + kw * (i + .5), -.205, .655), iv, .0015)
    for i in range(51):
        if i % 7 in (0, 2, 3, 5, 6): box((.011, .092, .012), (-W / 2 + .07 + kw * (i + 1), -.178, .673), eb, .002)
    o = box((.80, .012, .24), (0, -.075, .86), m, .003, (-.22, 0, 0)); pm = paint((.74, .70, .61), .9)
    for sx in (-1, 1): box((.215, .003, .29), (sx * .110, -.092, .875), pm, 0, (-.22, 0, sx * .03))
    for i in range(3): box((.02, .09, .012), ((i - 1) * .07, -.09, .06), metal(BRASS), .005)
    at(s, x, y, rot)

def bench(x, y, w=.72, d=.34, h=.48, tone='black', c=INKC, rot=0):
    s = now(); slabcushion(w, d, .065, (0, 0, h - .03), cloth(c), rad=.028, crown=.012, wrinkle=.5); box((w - .03, d - .03, .06), (0, 0, h - .12), tone, .004)
    for sx in (-1, 1):
        for sy in (-1, 1): leg((sx * (w / 2 - .05), sy * (d / 2 - .05), h - .1), (sx * (w / 2 - .035), sy * (d / 2 - .035), 0), .019, .012, wood(tone, 'z'))
    at(s, x, y, rot)

def screen(x, y, z, w=.60, h=.345, rot=0, lit=.32):
    """a monitor showing a pale, wordless page"""
    s = now(); blk = paint((.02, .02, .02), .45); box((w + .014, .022, h + .014), (0, 0, .13), blk, .006); m, n, l, e = glow((.93, .95, 1.0), lit)
    t = n.new('ShaderNodeTexCoord'); br = n.new('ShaderNodeTexBrick'); mp = n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0); l.new(t.outputs['Generated'], mp.inputs[0]); l.new(mp.outputs[0], br.inputs[0])
    for k, v in {'Scale': 1, 'Mortar Size': .012, 'Brick Width': .33, 'Row Height': .052}.items(): br.inputs[k].default_value = v
    br.inputs['Color1'].default_value = (.93, .94, .97, 1); br.inputs['Color2'].default_value = (.42, .45, .48, 1); br.inputs['Mortar'].default_value = (.93, .95, 1, 1); l.new(br.outputs[0], e.inputs[0])
    box((w, .002, h), (0, -.0115, .137), m, 0); box((.05, .012, .20), (0, .02, .01), metal(STEEL), .003, (-.1, 0, 0)); box((.22, .17, .008), (0, .02, 0), metal(STEEL), .004); at(s, x, y, rot, z)

def laptop(x, y, z, rot=0, lit=.35):
    s = now(); al = metal((.50, .50, .49), .4); box((.31, .215, .012), (0, 0, 0), al, .004); box((.27, .10, .001), (0, .035, .0122), paint((.03, .03, .03)), 0); o = box((.31, .007, .205), (0, .106, .01), al, .003, (-.32, 0, 0))
    m, *_ = glow((.93, .95, 1.0), lit); box((.292, .001, .185), (0, .1015, .021), m, 0, (-.32, 0, 0)); at(s, x, y, rot, z)

def papers(x, y, z, n=4):
    for i in range(n): box((.21, .297, .0008), (x + R.uniform(-.03, .03), y + R.uniform(-.03, .03), z + i * .0012), paint((.74, .71, .64), .9), 0, (0, 0, R.uniform(-.25, .25)))

def stool(x, y, h=.62, tone='oak', r=.17):
    cyl(r, .035, (x, y, h - .035), wood(tone, 'x'), .012)
    for i in range(4): a = i * math.pi / 2 + .5; leg((x + math.cos(a) * r * .62, y + math.sin(a) * r * .62, h - .03), (x + math.cos(a) * r * 1.05, y + math.sin(a) * r * 1.05, 0), .014, .011, wood(tone, 'z'))
    lathe([(r * .80 - .006, 0), (r * .80 + .006, 0), (r * .80 + .006, .012), (r * .80 - .006, .012), (r * .80 - .006, 0)], (x, y, h * .42), wood(tone, 'x'))

def tap(x, y, z, c=BRASS):
    m = metal(c, .22); cyl(.022, .03, (x, y, z), m); tube([(x, y, z), (x, y, z + .22), (x, y - .05, z + .31), (x, y - .13, z + .31), (x, y - .17, z + .24)], .010, m, 16); tube([(x + .012, y, z + .06), (x + .07, y - .01, z + .085)], .005, m)

def kettle(x, y, z, c=(.10, .11, .10)):
    m = gloss(c, .25); lathe([(0, 0), (.085, 0), (.095, .012), (.092, .06), (.07, .115), (.035, .135), (.032, .14), (.012, .146), (.014, .165), (0, .168)], (x, y, z), m)
    tube([(x + .08, y, z + .05), (x + .13, y, z + .085), (x + .155, y, z + .13)], .011, m, taper=.6); tube([(x - .065, y, z + .12), (x - .05, y, z + .21), (x + .05, y, z + .21), (x + .065, y, z + .12)], .006, wood('oak', 'x'))

def bowlof(x, y, z, r=.13, c=STONE, fruit=(.55, .40, .08), n=6):
    vase(x, y, z, 2, r / .125, c)
    for i in range(n): a = i * 2.4; q = r * .5 * math.sqrt((i + .3) / n); o = lathe([(0, -.036), (.008, -.033), (.026, -.018), (.030, 0), (.026, .018), (.008, .033), (0, .037)], (x + math.cos(a) * q, y + math.sin(a) * q, z + r * .55 + .022 * (i % 2)), paint(fruit, .42, .4), 24, (R.uniform(0, 3), R.uniform(0, 3), 0))

def turntable(x, y, z):
    box((.44, .35, .09), (x, y, z), 'walnut', .008); cyl(.15, .012, (x - .04, y, z + .09), metal(STEEL, .3)); lathe([(0, 0), (.148, 0), (.150, .0015), (.148, .003), (.05, .003), (0, .003)], (x - .04, y, z + .103), gloss((.012, .012, .012), .28)); cyl(.05, .0008, (x - .04, y, z + .1065), paint((.42, .20, .11)))
    cyl(.022, .04, (x + .16, y + .10, z + .09), metal(STEEL, .3)); tube([(x + .16, y + .10, z + .135), (x + .15, y - .03, z + .13), (x + .08, y - .09, z + .115)], .004, metal(STEEL, .25))

def speaker(x, y, z, w=.21, d=.24, h=.36, rot=0, tone='walnut'):
    s = now(); box((w, d, h), (0, 0, 0), tone, .004); b = paint((.02, .019, .018), .7); box((w - .02, .006, h - .02), (0, -d / 2 - .001, .01), b, .002)
    for r, zz in ((.072, .13), (.026, .275)): lathe([(r, 0), (r * .92, .004), (r * .85, -.004), (r * .35, -.018), (r * .30, -.008), (0, -.004)], (0, -d / 2 - .005, zz), gloss((.05, .048, .045), .45), 40, (math.pi / 2, 0, 0))
    at(s, x, y, rot, z)

def bed(x, y, w=1.5, d=2.0, rot=0, c=(.66, .62, .54), throw=OAT, head='oak'):
    """head towards +y"""
    s = now(); box((w + .08, .05, 1.0), (0, d / 2 + .02, 0), head, .012, wood_axis='x'); box((w + .04, d, .16), (0, 0, .14), head, .01, wood_axis='x')
    for sx in (-1, 1): box((.06, .06, .15), (sx * (w / 2 - .08), -d / 2 + .1, 0), head, .01)
    base = slabcushion(w, d - .02, .24, (0, 0, .42), cloth(CREAM), rad=.05, crown=.0, wrinkle=.4)
    for sx in (-1, 1): cushion(.68, .46, .20, (sx * .36, d / 2 - .22, .74), cloth(c), (1.05, 0, sx * .03), wrinkle=1.8); cushion(.62, .42, .18, (sx * .34, d / 2 - .40, .70), cloth(_t(c, sx)), (.85, 0, -sx * .05), wrinkle=1.8)
    # the duvet: one plump sheet, turned back at the top, hanging a little over each side
    nx, ny = 110, 120; v = []; f = []; W2 = w + .46; L = d * .74; q = R.random() * 60
    for j in range(ny + 1):
        for i in range(nx + 1):
            a, b = i / nx * 2 - 1, j / ny; X = a * W2 / 2; over = max(0, abs(X) - w / 2 - .02); xx = math.copysign(min(abs(X), w / 2 + .02 + .05 * (1 - math.exp(-over * 9))), X); z = .575 - max(0, over - .02) * 1.05
            yy = -d / 2 - .03 + b * L; ov = max(0, .16 - b); yy += ov * L * .9; yy -= .03 * (1 - math.exp(-ov * 30)); z -= max(0, ov - .012) * L * 1.0; z += .055 * math.sqrt(max(0, 1 - max(0, (b - .9) / .1) ** 2)) * (1 - over * 2) + .02 * fbm((X * 2.6 + q, yy * 2.2, 0), 4) + .010 * noise.noise(Vector((X * 9 + yy * 4, yy * 7, q))) + .016 * math.sin(X * 11 + 5 * noise.noise(Vector((X, yy * 1.5, q)))) * smooth(.2, 1, 1 - b)
            v.append((xx + .015 * noise.noise(Vector((X * 3, yy * 8, q))) * (over > 0), yy, z))
    for j in range(ny):
        for i in range(nx): k = j * (nx + 1) + i; f.append((k, k + 1, k + nx + 2, k + nx + 1))
    o = pydata('duvet', v, f, cloth(c)); mod(o, 'SOLIDIFY', thickness=.03, offset=1); mod(o, 'SUBSURF', levels=1, render_levels=1)
    if throw: # folded across the foot
        v = []; f = []; m = 100
        for j in range(25):
            for i in range(m + 1):
                X = (i / m * 2 - 1) * (W2 / 2 + .06); over = max(0, abs(X) - w / 2 - .03); xx = math.copysign(min(abs(X), w / 2 + .085), X); v.append((xx, -d / 2 + .34 + j / 24 * .46 + .02 * noise.noise(Vector((X * 2, j * .1, 9))), .672 - max(0, over - .03) * 1.05 + .014 * fbm((X * 3, j * .13, 4), 3)))
        for j in range(24):
            for i in range(m): k = j * (m + 1) + i; f.append((k, k + 1, k + m + 2, k + m + 1))
        o = pydata('foot', v, f, cloth(throw, .5, .16)); mod(o, 'SOLIDIFY', thickness=.022, offset=1); mod(o, 'SUBSURF', levels=1, render_levels=1)
    at(s, x, y, rot)
def _t(c, s): return tuple(a * (.88 if s > 0 else .95) for a in c)

def ladder(x, y0, y1, h, tone='oak', w=.42):
    """a library ladder leaning from y0 at the floor to y1 at height h"""
    for sx in (-1, 1): a = Vector((x + sx * w / 2, y0, 0)); b = Vector((x + sx * w / 2, y1, h)); o = box((.028, .062, (b - a).length), a, tone, .005, (-(math.atan2(y1 - y0, h)), 0, 0), 'z')
    n = int(h / .29)
    for i in range(1, n): t = i / n; box((w - .03, .085, .022), (x, y0 + (y1 - y0) * t, h * t), tone, .004)

def mantel(x, y, w=1.35, h=1.12, c=(.66, .63, .57)):
    """a plain marble chimneypiece round a dark, swept hearth"""
    m = marble(c); o = .22
    for sx in (-1, 1): box((.20, o, h - .09), (x + sx * (w / 2 - .10), y - o / 2, 0), m, .006); box((.23, o + .03, .12), (x + sx * (w / 2 - .10), y - o / 2 - .01, 0), m, .008); box((.12, .012, h - .42), (x + sx * (w / 2 - .10), y - o - .004, .20), m, .008)
    box((w - .38, o, .19), (x, y - o / 2, h - .28), m, .006); box((w + .14, o + .09, .045), (x, y - o / 2 - .03, h - .045), m, .012); box((w + .05, o + .04, .045), (x, y - o / 2 - .01, h - .09), m, .014)
    d = paint((.022, .02, .018), .9, .8); box((w - .38, .02, h - .28), (x, y - .015, 0), d, 0); box((w + .2, .42, .025), (x, y - o - .19, 0), marble(tuple(a * .55 for a in c)), .004)
    for i in range(7): a = R.uniform(-.25, .25); leg((x - .20 + .06 * i, y - .10 - .02 * (i % 3), .06 + .055 * (i % 3)), (x - .02 + .05 * i, y - .14, .07 + .06 * (i % 2)), .035, .03, wood('smoked', 'z'))

def marble(c):
    key = ('marble', c)
    if key in _m: return _m[key]
    from kit import _nt, _vec, _noise, _ramp, _shade
    m, n, l, b = _nt('marble'); v = _vec(n, l); f = _noise(n, l, v, 2.2, 9, .62, 1.8); l.new(_ramp(n, l, f, [(.30, _shade(c, .95)), (.47, c), (.50, _shade(c, .52)), (.53, c), (.75, _shade(c, 1.08))]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .28; _m[key] = m; return m
from kit import _m

def gloss_mirror():
    return metal((.80, .80, .78), .03)

def sheets(x0, x1, z0, z1, y, cols, rows, gap=.03):
    """drawings pinned to a wall: line work and tone, no words"""
    w, h = (x1 - x0) / cols, (z1 - z0) / rows
    for i in range(cols):
        for j in range(rows):
            if R.random() < .16: continue
            a, b = w - gap, h - gap; X, Z = x0 + w * (i + .5) + R.uniform(-.008, .008), z0 + h * j + R.uniform(-.006, .006)
            if R.random() < .4: a *= .72
            box((a, .0015, b), (X, y - .003, Z), print_mat(R.choice(['brush', 'arc', 'sea', 'field']), R.randrange(20)) if R.random() < .55 else paint((.72, .69, .62), .9), 0, (0, R.uniform(-.012, .012), 0))

def panelling(x0, x1, z0, z1, y, tone='walnut', w=.30):
    """tall boards, a shadow gap between each"""
    n = max(1, round((x1 - x0) / w)); w = (x1 - x0) / n; box((x1 - x0, .012, z1 - z0), ((x0 + x1) / 2, y - .006, z0), paint((.02, .016, .012)), 0)
    for i in range(n): box((w - .007, .02, z1 - z0), (x0 + w * (i + .5), y - .022, z0), tone, .002, wood_axis='z')

def blind(z0, z1=2.62, w=1.7, y=.09, c=(.72, .69, .62)):
    """a roller blind, partly down"""
    m = cloth(c, .1, .05, 300, .75); box((w, .002, z1 - z0), (0, y, z0), m, 0); box((w, .012, .025), (0, y, z0 - .012), 'oak', .003)

def taskchair(x, y, rot=0, c=INKC):
    """an office chair: moulded shell, gas stem, five-star foot; back towards +y"""
    s = now(); blk = paint((.03, .03, .03), .5); al = metal(STEEL, .35)
    slabcushion(.49, .47, .07, (0, -.01, .47), cloth(c), rad=.03, crown=.012, wrinkle=.4); v = []; f = []; n = 24
    for j in range(n + 1):
        for i in range(n + 1): a, t = i / n * 2 - 1, j / n; w = .225 * (1 - .14 * t ** 2) * (1 - .25 * max(0, t - .86) / .14); v.append((a * w, .215 + .05 * math.sin(t * 3.0) + .10 * t - .075 * a * a, .52 + .50 * t))
    for j in range(n):
        for i in range(n): k = j * (n + 1) + i; f.append((k, k + 1, k + n + 2, k + n + 1))
    o = pydata('shellback', v, f, cloth(c)); mod(o, 'SOLIDIFY', thickness=.028, offset=0); mod(o, 'SUBSURF', levels=1, render_levels=1); box((.05, .02, .25), (0, .26, .42), blk, .006, (-.12, 0, 0))
    cyl(.025, .30, (0, 0, .13), al); cyl(.045, .05, (0, 0, .10), blk)
    for i in range(5): a = i / 5 * math.tau + .3; leg((0, 0, .12), (.29 * math.cos(a), .29 * math.sin(a), .075), .022, .014, al); lathe([(0, -.012), (.028, -.012), (.028, .012), (0, .012)], (.29 * math.cos(a), .29 * math.sin(a), .03), blk, 20, (math.pi / 2, 0, a))
    for sx in (-1, 1): box((.05, .24, .025), (sx * .26, .02, .67), blk, .01); box((.02, .04, .20), (sx * .26, .06, .48), blk, .005)
    at(s, x, y, rot)

def display(x, z, y, w=1.3, h=.74, lit=.5):
    """a wall screen left on: a plain pale page"""
    box((w + .02, .04, h + .02), (x, y - .02, z - h / 2 - .01), paint((.02, .02, .02), .4), .005); m, n, l, e = glow((.93, .95, 1.0), lit); box((w, .002, h), (x, y - .0415, z - h / 2), m, 0)

def travertine(c=(.60, .535, .445), slab=(1.25, .85), rough=.45, plane='xz'):
    """honed travertine in large slabs: long horizontal beds, small voids, hairline joints"""
    from kit import _nt, _noise, _ramp, _shade, _bump
    key = ('trav', c, slab, plane)
    if key in _m: return _m[key]
    m, n, l, b = _nt('trav'); t = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = {'xz': (-math.pi / 2, 0, 0), 'yz': (-math.pi / 2, 0, -math.pi / 2), 'xy': (0, 0, 0)}[plane]; mp.vector_type = 'POINT'
    l.new(t.outputs['Object'], mp.inputs[0]); br = n.new('ShaderNodeTexBrick'); l.new(mp.outputs[0], br.inputs[0]); br.offset = .5 if plane != 'xy' else 0
    for k, x in {'Scale': 1, 'Mortar Size': .0022, 'Mortar Smooth': .1, 'Bias': 0, 'Brick Width': slab[0], 'Row Height': slab[1]}.items(): br.inputs[k].default_value = x
    br.inputs['Color1'].default_value = (0, 0, 0, 1); br.inputs['Color2'].default_value = (1, 1, 1, 1); br.inputs['Mortar'].default_value = (.5, .5, .5, 1)
    sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 7; l.new(br.outputs[0], sc.inputs[0]); ad = n.new('ShaderNodeVectorMath'); l.new(mp.outputs[0], ad.inputs[0]); l.new(sc.outputs[0], ad.inputs[1])
    m2 = n.new('ShaderNodeMapping'); m2.inputs['Scale'].default_value = (.9, 9, 1); l.new(ad.outputs[0], m2.inputs[0]); f = _noise(n, l, m2.outputs[0], 1.1, 9, .62, .5); col = _ramp(n, l, f, [(.28, _shade(c, .72)), (.45, _shade(c, .95)), (.58, _shade(c, 1.08)), (.75, _shade(c, .88))])
    m3 = n.new('ShaderNodeMapping'); m3.inputs['Scale'].default_value = (22, 90, 22); l.new(ad.outputs[0], m3.inputs[0]); pit = _noise(n, l, m3.outputs[0], 1, 3); pr = _ramp(n, l, pit, [(.30, (.45, .42, .38)), (.36, (1, 1, 1))])
    mu = n.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; l.new(col, mu.inputs[6]); l.new(pr, mu.inputs[7]); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(br.outputs['Fac'], mx.inputs[0]); l.new(mu.outputs[2], mx.inputs[6]); mx.inputs[7].default_value = (*_shade(c, .35), 1)
    l.new(mx.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; _m[key] = m; return m
