"""The rooms. Each function furnishes one; build() makes its shell. Metres; the viewer looks in along +y."""
from furniture import *

WARM = (.72, .69, .63); WHITE = (.80, .785, .745); PUTTY = (.50, .48, .44); OLIVE = (.22, .215, .155); SAGE = (.43, .45, .37); TERRA = (.58, .46, .385); INK = (.115, .122, .115); SAND = (.66, .60, .50); GREY = (.40, .39, .37); from people import person, STAND, TALK, DESK, KEYS, SIT, WALK, POCKETS, SOFA, V

def _wall(w): return plaster(w) if isinstance(w, tuple) else w
def shell(x0, x1, D, H, wall=WARM, back=None, left=None, right=None, ceil=WHITE, floor='oak', board=.14, skirt=WHITE, crown=False, bare=False, op=(1.5, 2.0, .45)):
    t = .12; w = x1 - x0; cx = (x0 + x1) / 2
    grp('back'); box((w + 2 * t, t, H + 2 * t), (cx, D + t / 2, -t), _wall(back or wall), 0)
    grp('left'); box((t, D + 1, H + 2 * t), (x0 - t / 2, D / 2 - .4, -t), _wall(left or wall), 0)
    grp('right'); box((t, D + 1, H + 2 * t), (x1 + t / 2, D / 2 - .4, -t), _wall(right or wall), 0)
    grp('ceil'); box((w + 2 * t, D + 1, t), (cx, D / 2 - .4, H), plaster(ceil), 0)
    grp('floor'); box((w + 2 * t, D + 1, t), (cx, D / 2 - .4, -t), floorboards(floor, board) if isinstance(floor, str) else floor, 0)
    grp('front'); pl = _wall(wall)
    ow, oh, si = op; hw = ow / 2; top = si + oh
    box((-hw - x0, .10, H), ((x0 - hw) / 2, -.05, 0), pl, 0); box((x1 - hw, .10, H), ((x1 + hw) / 2, -.05, 0), pl, 0); box((ow, .10, max(.01, si)), (0, -.05, si - max(.01, si)), pl, 0); box((ow, .10, max(.01, H - top)), (0, -.05, top), pl, 0)
    if skirt and not bare:
        m = paint(skirt, .5); h = .11
        grp('back'); box((w, .016, h), (cx, D - .008, 0), m, .004)
        for g, x in (('left', x0 + .008), ('right', x1 - .008)): grp(g); box((.016, D, h), (x, D / 2, 0), m, .004)
    if crown:
        m = paint(ceil, .6); grp('back'); box((w, .05, .07), (cx, D - .025, H - .07), m, .02)
        for g, x in (('left', x0 + .025), ('right', x1 - .025)): grp(g); box((.05, D, .07), (x, D / 2, H - .07), m, .02)

def reading():
    """a linen sofa under a lamp, a wall of books behind it"""
    x0, x1, D, H = -1.9, 2.0, 3.3, 2.85; shell(x0, x1, D, H, WARM)
    grp('back'); shelves(x0 + .02, x1 - .02, D - .002, 0, 2.62, 6, 5, .30, 'pale', holes=((1, 1), (3, 2), (0, 3), (4, 4), (2, 5)))
    grp('floor'); rug(2.7, 1.9, (.1, 1.55, 0), cloth((.46, .405, .32), .5, .2, 60), rot=.015)
    grp('sofa'); sofa(.22, 2.34, 1.9, 0, LINEN, pillows=((-.52, CLAY), (.60, OAT)), throw=(.40, (.24, .14, .09)))
    grp('lamp'); floor_lamp(-.42, 2.80, 1.66, .20, 1.5, 75); ambient(22)
    grp('table'); lowtable(.05, 1.22, 1.05, .52, .36, 'walnut', .03); grp('ontable'); s = stack(.30, 1.24, .36, 3); vase(-.15, 1.18, .36, 2, 1.1, STONE); mug(.31, 1.23, s)
    grp('plant'); fig(.98, 1.75, 0, 2.1, .30, 54)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'plant'], 'face': D - .30, 'ppm': {'back': 341}}

def piano_room():
    """an upright with a lamp on it, one large picture"""
    x0, x1, D, H = -2.0, 1.8, 3.1, 2.9; shell(x0, x1, D, H, SAGE, floor='smoked')
    grp('back'); picture(1.25, .92, -.10, 1.93, D, 'field', 1, 'black', .09)
    grp('left'); picture(.46, .60, 1.7, 1.55, x0, 'sea', 5, 'oak', .06, 'left')
    grp('right'); picture(.6, .8, 1.9, 1.6, x1, 'brush', 2, 'oak', .07, 'right')
    grp('floor'); rug(2.5, 1.7, (-.1, 1.7, 0), cloth((.36, .31, .25), .5, .22, 60), rot=-.02)
    grp('piano'); piano(-.02, D - .36)
    grp('top'); table_lamp(-.60, D - .24, 1.188, .50, .155, 1.5, 62, (.46, .41, .33), 1); ambient(44); stack(.38, D - .25, 1.188, 4); vase(.52, D - .24, 1.188, 0, .9, CREAM); branches(.52, D - .24, 1.36, .42, 5)
    grp('bench'); bench(-.02, 1.98, rot=.05); person((-.02, 1.93, 0), 0, KEYS, top=(.40, .36, .29), trousers=(.05, .05, .055), hair=(.055, .031, .018), cut='short')
    grp('chair'); lounge(.98, 1.42, -.8, MOSS, 'oak', OAT)
    grp('lamp'); floor_lamp(1.45, 2.40, 1.5, .19, 1.4, 62)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'top'], 'sky': 1}

def study():
    """a walnut desk against the wall, a brass lamp, shelves above"""
    x0, x1, D, H = -1.8, 1.9, 2.9, 2.8; shell(x0, x1, D, H, TERRA, floor='oak')
    grp('back')
    for z, a, b in ((1.62, -.95, .55), (2.02, -.95, .55)): box((b - a, .25, .03), ((a + b) / 2, D - .125, z), 'walnut', .003)
    books(-.93, -.30, D - .215, 1.65, .30, .2, lean=True); vase(-.10, D - .13, 1.65, 0, .95, CREAM); books(.10, .53, D - .215, 1.65, .29, .2)
    stack(-.72, D - .12, 2.05, 4); books(-.40, .28, D - .215, 2.05, .30, .2); vase(.42, D - .13, 2.05, 3, .8, INKC)
    picture(.50, .66, 1.02, 1.72, D, 'sea', 3, 'oak', .06)
    grp('left'); picture(.7, .5, 1.6, 1.6, x0, 'sea', 4, 'oak', .06, 'left')
    grp('floor'); rug(2.1, 1.5, (0, 1.75, 0), cloth((.42, .37, .30), .5, .2, 60), rot=.03)
    grp('desk'); desk(-.10, 2.42, 1.55, .70, .74, 0, 'walnut'); papers(-.52, 2.28, .74); grp('ondesk'); screen(-.02, 2.60, .74, .58, .335, .0, .20); box((.40, .13, .012), (.0, 2.26, .74), paint((.60, .58, .53), .5), .004); mug(.34, 2.28, .74); stack(.52, 2.55, .74, 4)
    grp('lamp'); desk_lamp(-.70, 2.55, .74, 1.0, 1, 34); 
    grp('chair'); chair(.06, 1.68, math.pi + .12, 'oak', MOSS)
    grp('plant'); olive(1.25, 1.9, 0, 1.95, .38, 60)
    ambient(34); bulb(-1.5, 1.2, 1.5, 22, .12)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'plant'], 'ppm': {'back': 341}}

def kitchen():
    """oak fronts, a stone worktop, cups on open shelves, two pendants"""
    x0, x1, D, H = -1.9, 1.9, 3.2, 2.8; shell(x0, x1, D, H, WHITE, floor='pale', board=.18)
    st = marble((.60, .57, .51))
    grp('back')
    grp('counter')
    for i in range(5): box((.735, .56, .72), (x0 + .02 + .75 * (i + .5), D - .28, .12), 'oak', .003, wood_axis='z'); box((.74, .02, .70), (x0 + .02 + .75 * (i + .5), D - .572, .13), 'oak', .003, wood_axis='x'); cyl(.005, .30, (x0 + .02 + .75 * (i + .5) - .15, D - .60, .74), metal(BRASS), rot=(0, math.pi / 2, 0))
    box((x1 - x0, .53, .12), ((x0 + x1) / 2, D - .265, 0), paint((.03, .028, .025)), 0); box((x1 - x0, .62, .035), ((x0 + x1) / 2, D - .31, .855), st, .004); grp('back'); box((x1 - x0, .02, .42), ((x0 + x1) / 2, D - .01, .89), st, .002)
    for z in (1.46, 1.84):
        box((2.3, .24, .035), (.0, D - .12, z), 'oak', .004)
        x = -1.08
        while x < 1.05:
            k = R.random(); y = D - .13
            if k < .3:
                for i in range(R.randint(3, 6)): vase(x, y, z + .035 + i * .022, 2, .72, R.choice([CREAM, STONE]) if i == 0 else CREAM)
                x += .22
            elif k < .62:
                for i in range(R.randint(2, 4)): mug(x, y + R.uniform(-.03, .03), z + .035, R.choice([CREAM, STONE, (.24, .235, .2)])); x += .105
                x += .03
            elif k < .82: vase(x, y, z + .035, 1, 1.0, R.choice([CLAY, STONE, INKC])); x += .16; vase(x, y, z + .035, 1, .7, CREAM); x += .13
            else: stack(x + .06, y, z + .035, 3); x += .30
    grp('top'); y = D - .32; tap(-.42, D - .12, .89); kettle(.30, y, .89); bowlof(-.02, y - .02, .89); grp('back'); box((.30, .02, .42), (.62, D - .05, .89), 'walnut', .008, (-.09, 0, 0)); grp('top'); vase(.95, y, .89, 1, 1.3, STONE); vase(-.80, y, .89, 0, 1.0, CREAM); branches(-.80, y, 1.1, .42, 5)
    grp('island'); box((1.75, .66, .045), (.05, 1.32, .875), 'walnut', .006); box((1.60, .56, .84), (.05, 1.34, .03), paint((.20, .21, .165), .5), .004); grp('onisland'); stack(-.42, 1.30, .92, 2); bowlof(.42, 1.32, .92, .15, CREAM, (.30, .32, .10), 7); mug(-.10, 1.22, .92)
    grp('pend'); pendant(-.36, 1.40, 1.86, H, .16, 1.4, 60, (.10, .105, .09)); pendant(.46, 1.40, 1.86, H, .16, 1.4, 60, (.10, .105, .09))
    grp('right'); picture(.5, .66, 1.9, 1.65, x1, 'field', 1, 'oak', .05, 'right')
    ambient(44); 
    for x in (-.8, .0, .8): bulb(x, D - .16, 1.42, 7, .02)
    return {'box': (x0, x1, D, H), 'flat': ['pend', 'top'], 'ppm': {'back': 341}}

def lantern_room():
    """a paper globe over a low daybed, an olive tree, one big picture"""
    x0, x1, D, H = -2.1, 1.9, 3.4, 3.0; shell(x0, x1, D, H, WHITE, floor='pale', board=.2)
    grp('back'); picture(1.05, 1.30, .02, 1.72, D, 'field', 0, 'oak', 0)
    grp('floor'); rug(2.9, 2.0, (0, 1.9, 0), cloth((.52, .47, .385), .5, .2, 60), rot=-.01)
    grp('bed'); s = now(); box((2.05, .86, .07), (0, 0, .20), 'oak', .01)
    for sx in (-1, 1):
        for sy in (-1, 1): box((.06, .06, .21), (sx * .92, sy * .34, 0), 'oak', .006)
    b = slabcushion(2.0, .84, .20, (0, 0, .37), cloth(LINEN), rad=.05, crown=.015, wrinkle=1.1); grp('bedP'); cushion(.55, .50, .20, (-.62, .20, .66), cloth(OAT), (1.25, .04, .1), wrinkle=1.4); cushion(.50, .46, .18, (.62, .22, .64), cloth(MOSS), (1.22, -.06, -.12), wrinkle=1.4); cushion(.62, .34, .15, (-.12, .20, .60), cloth(CLAY), (1.2, .02, 0), wrinkle=1.4); at(s, .0, 2.72, 0)
    grp('globe'); lantern(-.18, 2.05, 2.06, .30, H, 1.05, 105)
    grp('table'); sidetable(.42, 1.70, .42, .23, 'walnut'); grp('ontable'); z = stack(.40, 1.72, .42, 3); mug(.42, 1.70, z)
    grp('tree'); olive(1.12, 2.3, 0, 2.2, .46, 90)
    grp('left'); picture(.6, .8, 2.0, 1.6, x0, 'brush', 5, 'oak', .06, 'left')
    ambient(16)
    return {'box': (x0, x1, D, H), 'flat': ['globe', 'tree']}

def library():
    """green shelves to the ceiling, a ladder, one good chair"""
    x0, x1, D, H = -1.85, 1.85, 3.0, 3.0; g = paint((.125, .14, .10), .45); shell(x0, x1, D, H, (.155, .17, .125), floor='smoked')
    ink = [(.36, .28, .17), (.18, .13, .08), (.10, .085, .07), (.27, .11, .07), (.44, .38, .27), (.14, .15, .11), (.52, .46, .35), (.22, .17, .11), (.09, .10, .105)]
    grp('back'); shelves(x0 + .02, x1 - .02, D - .002, 0, 2.90, 7, 5, .32, g, t=.032, fill=1.0, holes=((2, 2), (1, 4)), objects=False, inks=ink)
    grp('ladder'); ladder(.52, D - .98, D - .36, 2.45)
    grp('floor'); rug(2.4, 1.7, (0, 1.6, 0), cloth((.215, .165, .125), .5, .25, 60), rot=.02)
    grp('chair'); lounge(-.12, 1.68, -.42, TOBACCO, 'walnut', CREAM)
    grp('lamp'); floor_lamp(-.56, 2.10, 1.58, .20, 1.5, 85)
    grp('side'); sidetable(.48, 1.55, .46, .2, 'walnut'); grp('onside'); stack(.46, 1.58, .46, 3); mug(.57, 1.49, .46)
    ambient(26); 
    for x in (-1.1, 0, 1.1): spot(x, D - .75, 2.92, (x, D - .3, 1.4), 38, 95, .9, .04)
    return {'box': (x0, x1, D, H), 'flat': ['lamp'], 'face': D - .32, 'ppm': {'back': 341}}

def meeting():
    """a small firm's meeting room after hours"""
    x0, x1, D, H = -2.1, 2.1, 3.9, 2.8; shell(x0, x1, D, H, WHITE, floor=cloth((.20, .19, .17), .3, .15, 90), back=GREY)
    grp('back'); display(0, 1.62, D, 1.5, .85, .8)
    grp('table'); box((1.25, 2.3, .035), (0, 2.25, .70), 'oak', .006, wood_axis='y'); box((.9, .06, .70), (0, 1.45, 0), 'oak', .006); box((.9, .06, .70), (0, 3.05, 0), 'oak', .006); papers(.22, 1.60, .735, 5); grp('ontable'); stack(-.34, 1.95, .735, 3); stack(.36, 2.7, .735, 2); mug(-.20, 2.4, .735); mug(.40, 2.05, .735); vase(0, 2.95, .735, 0, .8, CREAM)
    grp('bar'); m, *_ = glow(LAMP_C, 3.0); box((1.2, .07, .012), (0, 2.25, 1.99), m, 0); box((1.22, .085, .05), (0, 2.25, 2.0), paint((.05, .045, .04)), .004)
    for x in (-.5, .5): tube([(x, 2.25, 2.05), (x, 2.25, H)], .002, paint((.05, .045, .04)))
    for y in (1.6, 2.25, 2.9): spot(0, y, 1.97, (0, y, 0), 50, 150, .7, .06)
    ambient(60); spot(0, 3.0, 2.7, (0, D, 1.4), 60, 110, 1, .05)
    grp('plant'); fig(1.55, 3.35, 0, 2.0, .3, 48)
    return {'box': (x0, x1, D, H), 'flat': ['bar', 'plant'], 'ppm': {'back': 341}}

def drafting():
    """an architect's table under a jointed lamp, drawings pinned up"""
    x0, x1, D, H = -1.7, 1.9, 2.8, 2.9; shell(x0, x1, D, H, WHITE, floor='smoked')
    grp('back'); panelling(x0, x1, 0, H, D, 'pale', .36); sheets(-1.05, .75, 1.05, 2.25, D - .032, 5, 3)
    grp('table'); s = now(); box((1.5, .85, .03), (0, -.0, 0), 'pale', .004); o = bpy.data.objects
    for k in range(3): box((.55, .40, .001), (-.35 + .33 * k, .02 - .05 * k, .031 + .001 * k), paint((.74, .71, .64), .9), 0, (0, 0, .1 * (k - 1)))
    box((.9, .03, .006), (0, -.22, .035), 'walnut', .002); at(s, 0, 0, 0); bpy.context.view_layer.update()
    for q in [q for q in bpy.data.objects if q not in s]: q.matrix_world = Matrix.Translation((-.10, 2.15, .86)) @ Matrix.Rotation(.24, 4, 'X') @ q.matrix_world
    for sx in (-1, 1): box((.05, .60, .05), (-.10 + sx * .55, 2.15, 0), 'pale', .004); box((.05, .05, .80), (-.10 + sx * .55, 2.10, .03), 'pale', .004)
    box((1.1, .05, .05), (-.10, 2.15, .28), 'pale', .004)
    grp('lamp'); desk_lamp(-.68, 2.48, .96, 1.25, 1, 60, BRONZE, (-.05, 2.1, .9))
    grp('stool'); stool(.18, 1.45, .64, 'oak')
    grp('tubes')
    lathe([(.14, 0), (.15, .45), (.145, .45), (.135, .01), (0, .01)], (1.05, 2.2, 0), paint((.30, .22, .14), .8, .4))
    for i in range(6): a = i * 1.1; leg((1.05 + .06 * math.cos(a), 2.2 + .06 * math.sin(a), .03), (1.05 + .13 * math.cos(a), 2.2 + .11 * math.sin(a), R.uniform(.75, 1.05)), .024, .024, paint((.70, .66, .57), .9))
    grp('right'); picture(.7, .9, 1.5, 1.6, x1, 'disc', 0, 'oak', .07, 'right')
    ambient(46); spot(-.1, 1.7, 2.8, (-.1, D, 1.6), 60, 120, 1, .05)
    return {'box': (x0, x1, D, H), 'flat': ['lamp'], 'ppm': {'back': 341}}

def latedesk():
    """someone will be back in a minute: a lamp, a screen, a dark wall"""
    x0, x1, D, H = -1.7, 1.7, 2.6, 2.75; shell(x0, x1, D, H, INK, floor='smoked', skirt=(.10, .105, .10), ceil=(.55, .52, .46))
    grp('back'); picture(.95, .70, .12, 1.80, D, 'sea', 6, 'black', .08)
    grp('desk'); desk(0, 2.15, 1.7, .72, .74, 0, 'oak'); grp('ondesk'); laptop(.05, 2.05, .74, .06, .5); stack(.55, 2.25, .74, 6); mug(.33, 2.0, .74); vase(.70, 2.3, .74, 0, .8, CREAM)
    grp('lamp'); table_lamp(-.55, 2.28, .74, .56, .17, 1.4, 85, (.32, .16, .10), 0)
    grp('chair'); chair(.06, 1.42, math.pi - .25, 'walnut', TOBACCO)
    grp('right'); picture(.5, .66, 1.5, 1.6, x1, 'brush', 9, 'oak', .06, 'right')
    ambient(14)
    return {'box': (x0, x1, D, H), 'level': .55, 'flat': ['lamp']}

def records():
    """a long low cabinet, a turntable, two speakers"""
    x0, x1, D, H = -2.0, 1.9, 3.0, 2.8; shell(x0, x1, D, H, WARM, floor='oak')
    grp('back'); panelling(x0, x1, 0, H, D, 'walnut', .42); picture(.80, .80, .16, 1.62, D - .032, 'brush', 3, 'walnut', .08)
    grp('cab'); credenza(.0, D - .25, 1.9, .44, .66, 'walnut', 4)
    grp('on'); speaker(-.78, D - .24, .66, rot=.12); speaker(.78, D - .24, .66, rot=-.12); turntable(.16, D - .26, .66); stack(.50, D - .22, .66, 2)
    grp('lamp'); table_lamp(-.42, D - .22, .66, .54, .165, 1.5, 80, (.50, .46, .38), 1)
    grp('floor'); rug(2.6, 1.8, (0, 1.6, 0), cloth((.50, .44, .35), .5, .2, 60), rot=.02)
    grp('chair'); lounge(.42, 1.45, 2.75, OAT, 'walnut')
    grp('crate'); box((.42, .36, .32), (-.62, 1.95, 0), 'pale', .006); books(-.80, -.44, 1.83, .06, .315, .3, 1, lean=False)
    grp('plant'); trailing(1.28, D - .3, 1.5, .8, 12); box((.3, .24, .03), (1.28, D - .2, 1.47), 'walnut', .003)
    ambient(30)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'plant']}

def bedroom():
    """linen bed, two small lamps"""
    x0, x1, D, H = -1.9, 1.9, 3.3, 2.75; shell(x0, x1, D, H, SAND, floor='pale')
    grp('back'); picture(1.0, .62, 0, 1.75, D, 'hills', 8, 'oak', .07)
    grp('floor'); rug(2.6, 1.9, (0, 1.6, 0), cloth((.52, .47, .39), .5, .2, 60))
    grp('bed'); bed(0, 2.24, 1.25, 1.95, 0, (.64, .60, .52), MOSS)
    grp('lamps')
    for sx in (-1, 1): sidetable(sx * .98, 3.0, .50, .2, 'oak')
    table_lamp(-.95, 3.0, .50, .46, .145, 1.5, 60, (.45, .40, .32), 1); table_lamp(.95, 3.0, .50, .46, .145, 1.5, 60, (.45, .40, .32), 1)
    ambient(34)
    return {'box': (x0, x1, D, H), 'flat': ['lamps']}

def drawn():
    """linen drawn across, and the lamp behind it"""
    x0, x1, D, H = -1.8, 1.8, 2.8, 2.75; shell(x0, x1, D, H, WARM, floor='oak')
    c = cloth((.66, .62, .54), .1, .05, 300, .6)
    grp('curtain'); curtain(-1.25, -.13, .17, .02, 2.7, c, 8, .055); curtain(.10, 1.25, .17, .02, 2.7, c, 8, .055)
    grp('back'); picture(.9, .7, .1, 1.7, D, 'sea', 2, 'oak', .07)
    grp('cab'); credenza(.0, D - .25, 1.5, .42, .7, 'oak', 3); vase(.42, D - .25, .7, 0, 1, CREAM); branches(.42, D - .25, .92, .5, 6); stack(-.1, D - .25, .7, 3)
    grp('lamp'); table_lamp(-.42, 2.45, .70, .54, .17, 1.6, 120, (.45, .40, .32), 1)
    ambient(80); bulb(.25, 1.1, 1.5, 70, .15)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'cab', 'curtain'], 'sway': {'curtain': [.03, 1]}}

def greenroom():
    """a potting bench and more plants than sense"""
    x0, x1, D, H = -1.8, 1.8, 2.8, 2.85; shell(x0, x1, D, H, (.60, .58, .49), floor='pale')
    grp('back')
    for z in (1.42, 1.86): box((2.5, .24, .035), (0, D - .12, z), 'oak', .004)
    for z in (1.455, 1.895):
        x = -1.1
        while x < 1.1:
            if R.random() < .55: trailing(x, D - .13, z, R.uniform(.2, .55), 9, r=R.uniform(.055, .075), pc=R.choice([CLAY, CREAM, STONE]))
            else: pot(x, D - .13, z, .06, .10, R.choice([CLAY, STONE])); branches(x, D - .13, z + .07, .30, 6, (.09, .13, .055))
            x += R.uniform(.24, .36)
    grp('bench'); desk(0, 2.38, 1.7, .6, .82, 0, 'pale', 0); grp('onbench'); stack(.52, 2.4, .82, 3); vase(-.15, 2.4, .82, 1, 1.2, CLAY); pot(.12, 2.3, .82, .09, .13, CLAY); vase(.26, 2.42, .82, 1, .9, CLAY)
    grp('lamp'); table_lamp(-.50, 2.42, .82, .50, .16, 1.5, 75, (.30, .33, .25), 1)
    grp('big'); fig(.85, 1.55, 0, 2.05, .34, 56); 
    grp('fern'); olive(-1.05, 1.7, 0, 1.75, .42, 80)
    grp('stool'); stool(.10, 1.72, .6, 'oak')
    ambient(44); spot(0, 1.8, 2.8, (0, D, 1.5), 60, 120, 1, .05)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'big', 'fern'], 'ppm': {'back': 341}}

def mantelroom():
    """a brownstone chimneypiece, a drawing over it, a bench before it"""
    x0, x1, D, H = -1.9, 1.9, 3.1, 3.0; shell(x0, x1, D, H, GREY, floor='walnut')
    grp('back'); picture(.80, 1.02, .0, 1.86, D, 'field', 13, 'black', .10)
    grp('mantel'); mantel(0, D, 1.42, 1.14)
    grp('on'); y = D - .13; table_lamp(-.50, y, 1.14, .44, .13, 1.5, 58, (.42, .38, .30), 1); vase(.34, y, 1.14, 0, .9, CREAM); branches(.34, y, 1.34, .42, 5); stack(.56, y, 1.14, 3, (.2, .14))
    grp('seat'); bench(-.08, 1.75, 1.15, .46, .43, 'oak', MOSS, .03)
    grp('tree'); fig(-1.22, 2.55, 0, 2.05, .36, 80, big=1.15, stems=4, r=.17)
    grp('floor'); rug(2.6, 1.8, (0, 1.65, 0), cloth((.30, .265, .21), .5, .22, 60), rot=.01)
    grp('onseat'); stack(.22, 1.75, .455, 3)
    grp('lamp'); floor_lamp(1.28, 2.55, 1.6, .2, 1.5, 75)
    ambient(24)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'on', 'tree']}

LEVEL = {'library': .75, 'records': .75, 'study': .85, 'piano': .9, 'gallery': 1.15, 'mantel': .9, 'lobby': .9}
ROOMS = {'reading': reading, 'piano': piano_room, 'study': study, 'kitchen': kitchen, 'lantern': lantern_room, 'library': library, 'meeting': meeting, 'drafting': drafting,
         'latedesk': latedesk, 'records': records, 'bedroom': bedroom, 'drawn': drawn, 'greenroom': greenroom, 'mantel': mantelroom}

def casting():
    """a bare room to judge people in"""
    from people import person, STAND, TALK, DESK, KEYS
    x0, x1, D, H = -2, 2, 3, 2.8; shell(x0, x1, D, H, WHITE); grp('ppl')
    person((-.42, 1.7, 0), .5, STAND, cut='bun', hair=(.05, .025, .012), top=(.33, .29, .22)); person((.42, 1.75, 0), 2.0, TALK, top=(.07, .08, .075), skin=(.20, .11, .07), hair=(.010, .008, .007))
    ambient(60); bulb(-.9, 1.2, 1.9, 60, .15)
    return {'box': (x0, x1, D, H)}
ROOMS['casting'] = casting

def studio():
    """a small studio late: two big screens, someone still at them, the blind half down"""
    x0, x1, D, H = -1.9, 2.0, 3.0, 2.8; shell(x0, x1, D, H, WHITE, back=PUTTY, floor=cloth((.23, .22, .20), .3, .15, 90))
    grp('back'); box((2.6, .24, .035), (0, D - .12, 1.86), 'pale', .003); books(-1.2, -.45, D - .21, 1.895, .29, .2); speaker(.95, D - .13, 1.895, .16, .2, .28); stack(.1, D - .12, 1.895, 4); vase(-.28, D - .12, 1.895, 1, 1.2, CLAY); pot(.62, D - .13, 1.895, .07, .11, STONE); trailing(.62, D - .13, 1.895, .5, 10, r=.07)
    grp('desk'); box((2.5, .75, .03), (0, D - .40, .72), 'pale', .004); box((.03, .70, .72), (-1.2, D - .4, 0), 'pale', .003); box((.03, .70, .72), (1.2, D - .4, 0), 'pale', .003); papers(-.62, D - .55, .75); grp('ondesk'); screen(-.36, D - .24, .75, .70, .40, .12, .22); screen(.38, D - .24, .75, .70, .40, -.12, .22); box((.42, .13, .012), (0, D - .62, .75), paint((.62, .60, .56), .5), .004); mug(.42, D - .60, .75)
    grp('lamp'); desk_lamp(1.0, D - .25, .75, 1.0, -1, 46, (.10, .10, .095))
    grp('chair'); taskchair(.02, 1.62, math.pi + .06); person((.02, 1.60, 0), .06, dict(DESK, turn=-.25), top=(.075, .085, .095), hair=(.02, .013, .009), cut='short', skin=(.42, .26, .17))
    grp('blind'); blind(2.14, 2.62, 1.9)
    ambient(40); spot(-1.2, 1.8, 2.7, (-1.0, D, 1.5), 55, 100, 1, .05)
    return {'box': (x0, x1, D, H), 'flat': ['lamp', 'blind'], 'ppm': {'back': 341, 'blind': 200}}

def gallery():
    """white walls, one picture, a bench"""
    x0, x1, D, H = -2.2, 2.2, 3.6, 3.1; shell(x0, x1, D, H, (.84, .83, .80), floor='pale', board=.2)
    grp('back'); picture(1.55, 1.15, .06, 1.62, D, 'hills', 11, 'oak', 0)
    grp('left'); picture(.7, .9, 1.9, 1.6, x0, 'field', 1, 'oak', 0, 'left'); grp('right'); picture(.7, .9, 1.9, 1.6, x1, 'brush', 4, 'oak', .06, 'right')
    grp('bench'); box((1.3, .40, .05), (.0, 1.75, .40), 'oak', .006); box((.05, .36, .40), (-.5, 1.75, 0), 'oak', .005); box((.05, .36, .40), (.5, 1.75, 0), 'oak', .005)
    ambient(70); spot(0, 1.7, 3.0, (0.06, D, 1.6), 190, 62, 1, .05); spot(0, 1.9, 3.0, (x0, 1.9, 1.6), 90, 60, 1, .05); spot(0, 1.9, 3.0, (x1, 1.9, 1.6), 90, 60, 1, .05)
    return {'box': (x0, x1, D, H), 'flat': []}
ROOMS['studio'] = studio; ROOMS['gallery'] = gallery

def gathering():
    """a long sitting room after dark: friends have been here all evening, by the cups, the book and the jacket"""
    op = (6.4, 2.4, .35); x0, x1, D, H = -4.9, 4.9, 4.7, 3.15; shell(x0, x1, D, H, (.58, .54, .475), floor='oak', board=.17, op=op)
    grp('back'); picture(1.55, 1.10, .0, 1.86, D, 'sea', 8, 'oak', .0); shelves(-4.6, -2.1, D - .002, 0, 2.35, 6, 3, .30, 'pale', holes=((0, 3), (2, 4), (1, 1))); picture(.62, .80, 2.05, 1.75, D, 'field', 0, 'oak', 0); picture(.62, .80, 2.85, 1.75, D, 'brush', 2, 'oak', .07)
    grp('cab'); credenza(-.0, D - .25, 2.2, .44, .66, 'walnut', 4)
    grp('oncab'); table_lamp(-.98, D - .24, .66, .60, .175, 1.5, 90, (.48, .43, .35), 1); vase(.92, D - .24, .66, 0, 1.15, CREAM); branches(.92, D - .24, .90, .55, 6)
    grp('cab2'); credenza(2.45, D - .25, 1.6, .44, .56, 'oak', 3); grp('oncab2'); turntable(2.25, D - .26, .56); sleeve(2.86, D - .06, .56, 3); stack(3.12, D - .24, .56, 3)
    grp('floor'); rug(4.6, 2.9, (0, 2.45, 0), cloth((.36, .31, .245), .5, .2, 60), rot=.01)
    # the evening is still going: they have only just stepped out of the picture
    grp('sofa'); sofa(0, 3.42, 2.35, 0, MOSS_L, pillows=((-.72, OAT, .22), (.66, CLAY, .34), (.24, LINEN)), throw=(-.38, (.085, .10, .078)))
    grp('table'); lowtable(0, 2.22, 1.35, .68, .36, 'walnut'); grp('ontable'); open_book(-.36, 2.10, .36, .22); mug(-.08, 2.36, .36); mug(.50, 2.42, .36, (.12, .13, .115)); mug(-.55, 2.40, .36, (.30, .19, .13)); glass(.14, 2.05, .36); glass(.55, 2.10, .36, fill=.25); glass(-.02, 2.16, .36, fill=.12); bowlof(.30, 2.27, .36, .12)
    grp('la'); before = now(); lounge(-1.72, 2.02, 2.42, TOBACCO, 'walnut'); arm = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update(); grp('laj'); jacket(arm, -1.72, 2.02, 2.42)
    grp('lb'); lounge(1.86, 2.55, -1.15, LINEN, 'oak', CLAY); grp('side'); sidetable(2.35, 3.25, .48, .2, 'walnut'); grp('onside'); mug(2.30, 3.22, .48); stack(2.42, 3.30, .48, 2, (.2, .14))
    grp('lampa'); floor_lamp(-2.45, 2.75, 1.62, .23, 1.5, 105); grp('lampb'); floor_lamp(3.15, 3.35, 1.66, .23, 1.5, 100)
    grp('globe'); lantern(.0, 2.65, 2.30, .34, H, .95, 100)
    grp('tree'); olive(-3.95, 2.55, 0, 2.35, .5, 100); grp('fig'); fig(4.15, 2.3, 0, 2.2, .36, 66)
    ambient(38, -2.2, 2.4, 3.05, 3); ambient(38, 2.2, 2.4, 3.05, 3)
    return {'box': (x0, x1, D, H), 'open': op, 'flat': ['lampa', 'lampb', 'globe', 'tree', 'fig'],
            'ppm': {'back': 205, 'floor': 150, 'ceil': 70, 'left': 90, 'right': 90, **{k: 300 for k in ('sofa', 'cab', 'oncab', 'table', 'ontable', 'la', 'lb', 'globe', 'lampa', 'lampb', 'cab2', 'oncab2', 'laj', 'side', 'onside')}, 'tree': 220, 'fig': 220}}
MOSS_L = (.23, .235, .175)

def lobby():
    """the building's own lobby, composed on the axis: stone, a lit coffered ceiling, a plain weaving on a walnut wall"""
    op = (8.0, 3.0, 0); x0, x1, D, H = -5.4, 5.4, 9.0, 3.5; tv = travertine(); ty = travertine(plane='yz')
    shell(x0, x1, D, H, tv, left=ty, right=ty, ceil=WHITE, floor=travertine((.30, .27, .23), (1.0, 1.0), .17, 'xy'), bare=True, op=op)
    m, *_ = glow(LAMP_C, 3.4)
    grp('ceil'); bw = .16
    for i in range(6): box((bw, D, .15), (x0 + (x1 - x0) * i / 5, D / 2, H - .15), plaster(WHITE), .004)
    for j in range(6): box((x1 - x0, bw, .15), (0, D * j / 5 + (.08 if j == 0 else -.08 if j == 5 else 0), H - .15), plaster(WHITE), .004)
    for i in range(5):
        for j in range(5):
            cx, cy = x0 + (x1 - x0) * (i + .5) / 5, D * (j + .5) / 5; box((1.5, .13, .03), (cx, cy, H - .045), m, .004); d = bpy.data.lights.new('cof', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = 1.5, .13; d.energy = 9; d.color = LAMP_C; o = bpy.data.objects.new('cof', d); o.location = (cx, cy, H - .06); bpy.context.collection.objects.link(o); o.visible_camera = False; o['grp'] = '-'; LAMPS.append((d, 9))
    grp('back'); panelling(-2.5, 2.5, 0, H, D, 'walnut', .5); textile(2.2, 1.55, 0, 2.86, D - .032, (.34, .295, .225), (.16, .12, .08))
    for sx in (-1, 1): # a pair of lifts either side
        for k in (0, 1): X = sx * (3.35 + k * 1.25); box((1.0, .05, 2.35), (X, D - .02, 0), metal(BRONZE, .45), .004); box((.88, .02, 2.26), (X, D - .05, 0), metal((.30, .235, .16), .34), .002); box((.006, .024, 2.26), (X, D - .052, 0), paint((.02, .02, .02)), 0)
    grp('left')
    for y in (3.0, 6.0): spot(x0 + .55, y, H - .2, (x0, y, .6), 130, 70, 1, .05); spot(x1 - .55, y, H - .2, (x1, y, .6), 130, 70, 1, .05)
    spot(-.55, D - 1.3, H - .2, (-.5, D, 1.8), 42, 110, 1, .12); spot(.55, D - 1.3, H - .2, (.5, D, 1.8), 42, 110, 1, .12)
    # the way in stays clear; a console and a lamp close the axis, the desk stands to the right, a bench to the left
    grp('console'); box((1.9, .36, .045), (0, D - .24, .80), 'walnut', .005); box((.05, .32, .80), (-.85, D - .24, 0), metal(BRONZE, .4), .004); box((.05, .32, .80), (.85, D - .24, 0), metal(BRONZE, .4), .004)
    grp('oncon'); table_lamp(-.62, D - .26, .845, .52, .17, 1.5, 60, (.42, .37, .30), 1); vase(.60, D - .26, .845, 0, 1.15, CREAM); branches(.60, D - .26, 1.09, .5, 7)
    grp('desk'); box((2.1, .70, 1.02), (3.05, 6.9, 0), 'walnut', .006, wood_axis='z'); box((2.18, .78, .045), (3.05, 6.9, 1.02), marble((.50, .465, .40)), .006); box((2.04, .64, .09), (3.05, 6.9, -.001), paint((.02, .018, .015)), 0)
    grp('ondesk'); table_lamp(3.72, 6.95, 1.065, .56, .18, 1.5, 70, (.42, .37, .30), 1); stack(2.62, 6.88, 1.065, 2)
    grp('bl'); box((1.75, .52, .10), (-3.05, 6.9, .30), 'walnut', .008); slabcushion(1.72, .50, .10, (-3.05, 6.9, .445), cloth(TOBACCO), rad=.035, crown=.01, wrinkle=.5)
    for x in (-3.7, -2.4): box((.08, .42, .30), (x, 6.9, 0), metal(BRONZE, .4), .004)
    grp('ta'); fig(-4.4, 3.2, 0, 2.7, .5, 130, big=1.35, stems=5, r=.24, pc=(.10, .095, .085)); grp('tb'); fig(4.4, 3.2, 0, 2.7, .5, 130, big=1.35, stems=5, r=.24, pc=(.10, .095, .085))
    ambient(22, 0, 4.5, 3.2, 5)
    return {'box': (x0, x1, D, H), 'open': op, 'flat': ['ondesk', 'oncon', 'ta', 'tb'], 'pitch': {'desk': 8, 'bl': 10, 'console': 8},
            'ppm': {'back': 185, 'floor': 160, 'ceil': 110, 'left': 130, 'right': 130, 'desk': 260, 'ondesk': 260, 'bl': 220, 'console': 240, 'oncon': 280, 'ta': 230, 'tb': 230}}
ROOMS['gathering'] = gathering; ROOMS['lobby'] = lobby
def build(name):
    """furnish a room; 'level' is how bright it should sit beside the others"""
    seed(sum(map(ord, name))); return {'level': LEVEL.get(name, 1), **ROOMS[name]()}
