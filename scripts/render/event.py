"""The home hero: last light on a New York rooftop, from above. One long table, one round bar, and people. Writes the picture, and beside it where each guest came out (.json)."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
from bpy_extras.object_utils import world_to_camera_view
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]
sc=start(W,H,N,os.path.abspath(OUT)); R=random.Random(5); rs=np.random.default_rng(4); tall=H>W
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.55
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.24,.40,.70,1); bg.inputs[1].default_value=.42
sun=bpy.data.lights.new('s','SUN'); sun.energy=3.0; sun.color=(1,.62,.36); sun.angle=.05; so=bpy.data.objects.new('s',sun); so.rotation_euler=(math.radians(68),0,math.radians(-62)); bpy.context.collection.objects.link(so)
# ---- the camera first, so guests can be put where it sees them
PITCH=math.radians(54); at,far=((0,.6),52) if not tall else ((0,1.0),58)
eye=(at[0],at[1]-far*math.cos(PITCH),far*math.sin(PITCH)); cam=camera(eye,(*at,0),62 if not tall else 47)
if tall: cam.data.sensor_fit='VERTICAL'
bpy.context.view_layer.update()
def seen(x,y): a,b=(world_to_camera_view(sc,cam,Vector((x,y,z))) for z in (0,1.8)); return all((.13 if tall else .05)<q.x<(.87 if tall else .95) and .06<q.y<.86 for q in (a,b))
EDGE=8.8 if not tall else 14.2
# ---- materials
slab=[mat(f'slab{i}',tuple(c*(.95+.035*i) for c in (.43,.385,.32)),.5,bump=.03,scale=4,vary=.05) for i in range(4)]
stone=mat('stone',(.46,.42,.37),.7,bump=.06,scale=6,vary=.05); wood=mat('wood',(.17,.085,.045),.35,bump=.05,scale=25,vary=.15,coat=.2); linen=mat('linen',(.82,.78,.72),.9,sheen=.2,bump=.05,scale=70); brass=mat('brass',(.75,.50,.24),.26,1); glass=mat('glass',(1,1,1),.02,trans=1); wine=mat('wine',(.17,.006,.014),.05); gold=mat('gold',(.8,.52,.16),.05); plate=mat('plate',(.82,.80,.76),.2,coat=.4); marble=mat('marble',(.74,.70,.64),.16,vary=.06,scale=3); pot=mat('pot',(.30,.27,.24),.8,bump=.06,scale=14,vary=.06); soil=mat('soil',(.04,.03,.02),1); bark=mat('bark',(.17,.12,.08),.9); wax=mat('wax',(1,.86,.7),emit=(1,.62,.30),strength=5); flame=mat('flame',(1,.7,.4),emit=(1,.55,.20),strength=60); glow=mat('glow',(1,.72,.45),emit=(1,.56,.25),strength=7)
# ---- the roof: large slabs, and a planted edge with the avenue far under it
S_=1.8
for i in range(-18,19):
    for j in range(-16,18):
        x,y=i*S_+(j%2)*S_/2,EDGE-.6-S_*.25-(j+16)*S_/2
        box(x,y,-.05,S_-.012,S_/2-.012,.05,slab[R.randrange(4)],0)
box(0,EDGE-20,-.2,80,42,.14,mat('joint',(.10,.09,.08),.9),0)
box(0,EDGE+.42,-125,80,1.4,125.5,stone,.04); box(0,EDGE+1.16,.5,80,.16,.14,brass,.03)
hedge=leaves('hedge',5200,lambda r:(r.uniform(-1.65,1.65),r.normal(0,.27),.48+abs(r.normal(0,.27))),.10,(.075,.115,.05),1); hedge.location=(-900,0,0)
bloom=leaves('bloom',260,lambda r:(r.uniform(-1.6,1.6),r.normal(0,.26),.78+abs(r.normal(0,.2))),.08,(.80,.74,.66),6); bloom.location=(-900,0,0)
for x in np.arange(-24,25,3.1): instance(hedge,x,EDGE+.42,0); instance(bloom,x,EDGE+.42,0)
# the avenue, a long way down: already in the shade, and out of focus
Z=-125; over=(eye[2]-1.3)/(EDGE+1.1-eye[1]); AV=eye[1]+(eye[2]-Z)/over+(6 if not tall else 9)
shade=box(0,AV,-30,600,150,1,mat('shade',(0,0,0)),0); shade.visible_camera=False; cam.data.dof.use_dof=True; cam.data.dof.focus_distance=far; cam.data.dof.aperture_fstop=.42
road=mat('road',(.045,.045,.055),.55,vary=.15,scale=.3); walk=mat('walk',(.09,.085,.09),.8,vary=.08,scale=.5); paint=mat('paint',(.42,.40,.38),.8); cab=mat('cab',(.62,.30,.03),.3,coat=.6); cars=[cab,cab,mat('car1',(.02,.02,.025),.25,coat=.7),mat('car2',(.35,.36,.38),.25,coat=.7),mat('car3',(.05,.07,.13),.25,coat=.7)]; wind=mat('wind',(.01,.012,.016),.08); head=mat('head',(1,.9,.7),emit=(1,.78,.50),strength=45); tail=mat('tail',(1,.1,.05),emit=(1,.05,.02),strength=22)
box(0,AV,Z-1,600,400,1,road,0); box(0,AV-12,Z,400,20,.2,walk,0); box(0,AV+32,Z,400,24,.2,walk,0)
for k in range(1,5):
    for x in range(-108,109,9): box(x+k,AV-2+k*4.1,Z,3.2,.18,.02,paint,0)
for k in range(5):
    x=-100+R.uniform(0,9); d=1 if k>2 else -1
    while x<100:
        y=AV+.1+k*4.1; m=cars[R.randrange(5)]; box(x,y,Z+.35,4.7,1.9,.75,m,.3); box(x-.2*d,y,Z+1.0,2.6,1.65,.62,wind,.3); box(x-.2*d,y,Z+1.6,1.7,1.45,.06,m,.02)
        for s in (-.62,.62): box(x+d*2.36,y+s,Z+.62,.08,.36,.2,head,0); box(x-d*2.36,y+s,Z+.66,.08,.4,.18,tail,0)
        x+=R.choice([8,12,17,24,33])
for x in range(-104,105,16): light(x,AV-2.5,Z+8,950,(1,.62,.32),.3)
# ---- things
occ=[]; people=[]; hits=[]
def olive(seed):
    r0=np.random.default_rng(seed); B=[(r0.normal(0,.34),r0.normal(0,.34),2.45+r0.normal(0,.24),r0.uniform(.45,.75)) for _ in range(14)]
    def f(r):
        c=B[r.integers(14)]; d=r.normal(size=3); d/=np.linalg.norm(d); k=c[3]*r.uniform(.4,1)**.5; return (c[0]+d[0]*k,c[1]+d[1]*k,c[2]+d[2]*k*.8)
    o=leaves(f'ol{seed}',14000,f,.082,(.15,.185,.105),seed); o.location=(-900,0,0); return o
OL=[olive(i) for i in (2,5)]
sprig=leaves('sprig',420,lambda r:(r.uniform(-.42,.42),r.normal(0,.055),.03+abs(r.normal(0,.035))),.075,(.12,.16,.08),3); sprig.location=(-900,0,0)
def tree(x,y,s,k=0,vase=True):
    if vase: lathe(x,y,[(.36*s,0),(.50*s,.05),(.56*s,.42),(.54*s,.45),(.50*s,.43),(.49*s,.38)],pot,64)
    lathe(x,y,[(.5*s,.34),(.5*s,.39)],soil,40)
    for a in range(3):
        c=bpy.data.curves.new('tr','CURVE'); c.dimensions='3D'; c.bevel_depth=.034*s; sp=c.splines.new('BEZIER'); sp.bezier_points.add(2)
        for j,(px,py,pz) in enumerate([(0,0,.3),(.06*math.cos(a*2.1),.06*math.sin(a*2.1),1.3),(.45*math.cos(a*2.1),.45*math.sin(a*2.1),2.4)]): bp=sp.bezier_points[j]; bp.co=(x+px*s,y+py*s,pz*s); bp.handle_left_type=bp.handle_right_type='AUTO'; bp.radius=1.2-.35*j
        c.materials.append(bark); bpy.context.collection.objects.link(bpy.data.objects.new('tr',c))
    instance(OL[k%2],x,y,0,s,k*1.7); occ.append((x,y,.8*s))
def candle(x,y,z,lit=True,h=.13): lathe(x,y,[(.024,z),(.024,z+h)],wax,14); lathe(x,y,[(.003,z+h),(.010,z+h+.016),(.002,z+h+.05)],flame,10); light(x,y,z+h+.09,4.5,(1,.55,.24),.03) if lit else None
def drink(x,y,z,red): lathe(x,y,[(.034,z),(.005,z+.006),(.005,z+.085),(.036,z+.12),(.030,z+.19)],glass,14); lathe(x,y,[(.004,z+.09),(.033,z+.12),(.032,z+.145)],wine if red else gold,14)
def lantern(x,y): lathe(x,y,[(.13,0),(.17,.02),(.17,.36),(.12,.40)],wax,24); light(x,y,.55,16,(1,.58,.27),.12); occ.append((x,y,.3))
# ---- who: the 29, and friends dressed for the evening
BODY=[(i,p['name']) for i,p in enumerate(lib()[0]) if not p['who'] and not p['extra'] and not any(k in p['name'] for k in ('puffer','scarf, coffee','cap','briefcase','backpack'))]; ANON=[i for i,n in BODY for _ in range(1 if 'headscarf' in n else 2 if 'bald' in n else 4)]
lin=lambda h:[((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
TOP=['f3efe6','ece4d4','f7f5f0','1d1e24','16171b','24304a','1f2a44','c9a988','8c6a4d','d9c7ae','6d1f2b','2f4a43']; LOW=['16171b','1f2230','24304a','d8ccb8','3a342f']
for i,_ in BODY:
    for w_ in lib()[0][i]['wears']: w_[6:9]=lin(R.choice(TOP)); w_[9:12]=lin(R.choice(LOW))
named=list(range(12,41)); R.shuffle(named)
def put(x,y,h,clip,guest=False,room=.3):
    guest=guest and named and seen(x,y); who=named.pop() if guest else R.choice(ANON)
    person(who,x,y,h,clip,R.choice([0,13,27,38]),R.randrange(14),R.uniform(.96,1.04),0); occ.append((x,y,room)); people.append(who)
    if guest: hits.append((lib()[0][who]['who']['slug'],x,y,1.32 if clip=='sit' else 1.78,clip))
front=lambda h: abs((h+math.pi)%(2*math.pi)-math.pi)<1.3
def clear(x,y,r): return all(math.hypot(x-a,y-b)>=r+c for a,b,c in occ)
def chair(x,y,h):
    c,s=math.cos(h),math.sin(h); q=lambda a,b:(x+a*c-b*s,y+a*s+b*c)
    box(*q(0,0),.42,.44,.44,.04,linen,.018,h); box(*q(0,.22),.60,.43,.03,.22,wood,.014,h)
    for a in (-.18,.18):
        for b in (-.18,.21): box(*q(a,b),0,.028,.028,.42 if b<0 else .80,wood,.006,h)
# ---- the line: one long table
def supper(tx,ty,L):
    box(tx,ty,.71,L,1.06,.045,linen,.015); box(tx,ty,.40,L-.02,1.04,.32,linen,.02)
    for i,a in enumerate(np.arange(-L/2+.45,L/2-.2,.80)):
        for sd in (1,-1):
            x=tx+a; h=0 if sd>0 else math.pi; chair(x,ty+sd*.94,h)
            if R.random()<.94: put(x,ty+sd*.97,h+R.uniform(-.4,.4),'sit',sd>0 and i%2==0)
            lathe(x,ty+sd*.35,[(.09,.757),(.132,.768),(.128,.772)],plate,28); drink(x+.18,ty+sd*.20,.757,R.random()<.5)
        candle(tx+a+.40,ty+R.uniform(-.05,.05),.757,i%2==0,R.choice([.10,.15,.2])); instance(sprig,tx+a,ty,.757,1,R.uniform(-.15,.15))
    for a in np.arange(-L/2,L/2+.1,.7): occ.append((tx+a,ty,1.4))
# ---- the circle: a round bar, an olive tree in the middle of it
def bar(bx,by,r=2.35):
    lathe(bx,by,[(r-.08,0),(r-.08,1.02)],wood,128); lathe(bx,by,[(r-.62,1.05),(r-.62,1.11),(r+.10,1.11),(r+.10,1.05),(r-.62,1.05)],marble,128); lathe(bx,by,[(r-.03,.98),(r-.03,1.015)],glow,128); lathe(bx,by,[(r+.06,.18),(r+.09,.21),(r+.06,.24)],brass,96)
    for i in range(96): a=2*math.pi*i/96; box(bx+(r-.06)*math.cos(a),by+(r-.06)*math.sin(a),0,.035,.075,.97,wood,.01,a)
    lathe(bx,by,[(.86,0),(.86,.62),(.80,.64),(.78,.60)],wood,96); tree(bx,by,1.5,0,False)
    for i in range(40):
        a=2*math.pi*i/40; c=R.choice([(.03,.10,.05),(.30,.13,.03),(.6,.55,.45),(.10,.03,.04)]); lathe(bx+.70*math.cos(a),by+.70*math.sin(a),[(.036,.6),(.036,.8),(.012,.85),(.012,.91)],mat('bot%d'%int(c[0]*100),c,.08,coat=.5),10)
    for i in range(8): a=2*math.pi*(i+.5)/8; light(bx+(r+.25)*math.cos(a),by+(r+.25)*math.sin(a),.75,5,(1,.56,.26),.08)
    for i in range(16): a=2*math.pi*i/16+R.uniform(-.1,.1); drink(bx+(r-.2)*math.cos(a),by+(r-.2)*math.sin(a),1.11,i%2)
    for i in range(6): a=2*math.pi*(i+.4)/6; candle(bx+(r-.42)*math.cos(a),by+(r-.42)*math.sin(a),1.11,i%2==0)
    for a in (-2.2,-.3,1.4): put(bx+1.35*math.cos(a),by+1.35*math.sin(a),a+math.pi/2,'talk')
    occ.append((bx,by,r+.2))
    for a in (-2.75,-2.4,-1.75,-1.35,-.62,.05,.42,1.15,1.52,2.3,2.72): px,py=bx+(r+.52)*math.cos(a),by+(r+.52)*math.sin(a); put(px,py,a-math.pi/2+R.uniform(-.35,.35),R.choice(['stand','talk']),math.sin(a)>.2)
if not tall: supper(-5.8,3.1,10.6); bar(7.4,1.6)
else: supper(-.2,.6,8.2); bar(.9,8.2)
def high(x,y): lathe(x,y,[(.27,0),(.28,.02),(.03,.04),(.03,1.04),(.38,1.05),(.39,1.08),(.38,1.095)],marble,48); candle(x+.03,y+.05,1.095); drink(x-.17,y+.05,1.095,1); drink(x+.18,y-.12,1.095,0); drink(x-.03,y-.2,1.095,R.random()<.5); occ.append((x,y,.42))
def knot(x,y,n,r):
    a0=R.uniform(-.7,.7)
    for i in range(n):
        a=a0+(i-(n-1)/2)*(2.6 if n==2 else 5.0/n); px,py=x-math.sin(a)*r,y+math.cos(a)*r; h=math.atan2(x-px,-(y-py))
        h+=R.uniform(-.15,.15)
        if clear(px,py,.14): put(px,py,h,'talk' if i%2==0 else 'stand',front(h))
for k,(x,y,s) in enumerate([(-12.9,7.3,1.25),(1.3,7.6,1.15),(12.7,7.4,1.3),(-12.4,-7.6,1.3)] if not tall else [(-5.3,12.2,1.2),(5.4,-5.2,1.25),(-5.4,-11.2,1.2)]): tree(x,y,s,k+1)
for x,y in [(-11.6,6.6),(2.6,7.0),(-10.9,-7.2),(12.6,-6.8)] if not tall else [(-4.2,11.8),(4.4,-5.9),(-4.3,-11.6)]: lantern(x,y)
for x,y in [(-9.3,-3.2),(-1.2,-2.4),(4.2,-6.4),(12.2,-2.6)] if not tall else [(-3.4,-4.6),(2.0,-8.2),(-4.6,5.4)]: high(x,y); knot(x,y,R.choice([3,4]),.82)
c=0
for _ in range(60000):
    x,y=R.uniform(-14.5,14.5) if not tall else R.uniform(-7,7),R.uniform(-10.5,EDGE-1.6) if not tall else R.uniform(-15,EDGE-1.6); n=R.choice([2,2,3,3,4])
    if clear(x,y,1.25): knot(x,y,n,{2:.46,3:.58,4:.68}[n]); occ.append((x,y,.95)); c+=1
    if c>=(17 if not tall else 15): break
for _ in range(9000):
    x,y=R.uniform(-12.5,12.5) if not tall else R.uniform(-4.6,4.6),R.uniform(-8,EDGE-1.8) if not tall else R.uniform(-12,EDGE-1.8)
    if clear(x,y,.45) and seen(x,y) and named: put(x,y,R.uniform(-.8,.8),'walk',True,.6)
print('people',len(people),'knots',c,'guests',len(hits))
if os.environ.get('CROP'):
    q=[float(v) for v in os.environ['CROP'].split(',')]; e=sc.render; e.use_border=True; e.use_crop_to_border=True; e.border_min_x,e.border_max_x,e.border_min_y,e.border_max_y=q
bpy.context.view_layer.update(); J=[]
for sl,x,y,z,clip in hits:
    a=world_to_camera_view(sc,cam,Vector((x,y,z))); b=world_to_camera_view(sc,cam,Vector((x,y,.45 if clip=='sit' else 0))); J.append(dict(slug=sl,head=[round(a.x,4),round(1-a.y,4)],foot=[round(b.x,4),round(1-b.y,4)]))
json.dump(J,open(OUT.replace('.png','.json'),'w'))
bpy.ops.render.render(write_still=True)
