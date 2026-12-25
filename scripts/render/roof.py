"""The home hero: a rooftop at the end of a summer's day, from above. The last sun comes in low, the bar and the windows round about are already lit. Who stands where is src/components/roof/plan.ts, through roof.export.ts."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]; tall=H>W
sc=start(W,H,N,os.path.abspath(OUT)); R=random.Random(5); plan=json.load(open(S+'roof.json')); view=plan['views']['tall' if tall else 'wide']; seats={q['at']:q['slug'] for q in plan['seats']['tall' if tall else 'wide']}
X,Y=plan['DECK']['x'],plan['DECK']['z']; env=lambda k,d: float(os.environ.get(k) or d)
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=env('EXPO',.66)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.20,.33,.66,1); bg.inputs[1].default_value=env('SKY',.34)
sun=bpy.data.lights.new('s','SUN'); sun.energy=env('SUN',3.3); sun.color=(1,.56,.27); sun.angle=.02; so=bpy.data.objects.new('s',sun); so.rotation_euler=(math.radians(env('LOW',74)),0,math.radians(env('AZ',-66))); bpy.context.collection.objects.link(so)
P=lambda q:(q[0],q[2],q[1])  # the plan's x, up, away
cam=camera(P(view['eye']),P(view['look']),50); cam.data.sensor_fit='VERTICAL'; cam.data.angle=math.radians(view['fov'])
# ---- materials
slab=[mat(f'slab{i}',tuple(c*(.93+.045*i) for c in (.40,.335,.265)),.62,bump=.05,scale=4,vary=.09) for i in range(5)]; joint=mat('joint',(.10,.09,.08),.9)
def bricks(name,a,b,mortar,scale=1):
    """laid brick: the courses follow the wall whichever way it faces"""
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); L=t.links.new; g=t.nodes.new('ShaderNodeNewGeometry'); p=t.nodes.new('ShaderNodeSeparateXYZ'); L(g.outputs['Position'],p.inputs[0]); s=t.nodes.new('ShaderNodeMath'); L(p.outputs[0],s.inputs[0]); L(p.outputs[1],s.inputs[1]); c=t.nodes.new('ShaderNodeCombineXYZ'); L(s.outputs[0],c.inputs[0]); L(p.outputs[2],c.inputs[1])
    k=t.nodes.new('ShaderNodeTexBrick'); k.inputs['Color1'].default_value=(*a,1); k.inputs['Color2'].default_value=(*b,1); k.inputs['Mortar'].default_value=(*mortar,1); k.inputs['Scale'].default_value=1/scale; k.inputs['Brick Width'].default_value=.22; k.inputs['Row Height'].default_value=.075; k.inputs['Mortar Size'].default_value=.006; L(c.outputs[0],k.inputs['Vector'])
    n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.6; n.inputs['Detail'].default_value=8; L(g.outputs['Position'],n.inputs['Vector']); r=t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=.3; r.inputs[2].default_value=.7; r.inputs[3].default_value=.62; r.inputs[4].default_value=1.25; L(n.outputs[0],r.inputs[0]); v=t.nodes.new('ShaderNodeVectorMath'); v.operation='SCALE'; L(k.outputs[0],v.inputs[0]); L(r.outputs[0],v.inputs['Scale']); L(v.outputs[0],bs.inputs['Base Color']); bs.inputs['Roughness'].default_value=.9
    q=t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value=.5; q.inputs['Distance'].default_value=.01; q.invert=True; L(k.outputs[1],q.inputs['Height']); L(q.outputs[0],bs.inputs['Normal']); return m
BR=[bricks('br0',(.19,.062,.036),(.27,.10,.06),(.20,.17,.14)),bricks('br1',(.12,.05,.036),(.17,.075,.05),(.13,.11,.10)),bricks('br2',(.36,.27,.18),(.43,.33,.23),(.30,.26,.21)),bricks('br3',(.22,.12,.075),(.28,.16,.10),(.22,.18,.15))]
stone=mat('stone',(.44,.39,.33),.75,bump=.12,scale=5,vary=.14); tar=mat('tar',(.055,.055,.06),.9,bump=.3,scale=2,vary=.3); silver=mat('silver',(.33,.33,.33),.55,bump=.2,scale=1.5,vary=.2); steel=mat('steel',(.03,.032,.036),.42,.6); zinc=mat('zinc',(.30,.31,.32),.4,.7,vary=.15,scale=4); wood=mat('wood',(.17,.085,.045),.35,bump=.05,scale=25,vary=.15,coat=.2); cedar=mat('cedar',(.20,.125,.075),.85,bump=.3,scale=7,vary=.35); oak=mat('oak',(.30,.165,.08),.4,bump=.04,scale=22,vary=.14,coat=.15)
linen=mat('linen',(.80,.76,.69),.9,sheen=.2,bump=.05,scale=70); blue=mat('blue',(.22,.42,.66),.9,sheen=.2,bump=.05,scale=70); brass=mat('brass',(.75,.50,.24),.26,1); glass=mat('glass',(1,1,1),.02,trans=1); wine=mat('wine',(.17,.006,.014),.05); gold=mat('gold',(.8,.52,.16),.05); plate=mat('plate',(.82,.80,.76),.2,coat=.4); marble=mat('marble',(.74,.70,.64),.16,vary=.06,scale=3); pot=mat('pot',(.16,.145,.13),.75,bump=.06,scale=14,vary=.1); soil=mat('soil',(.04,.03,.02),1); bark=mat('bark',(.17,.12,.08),.9)
glow=mat('glow',(1,.72,.45),emit=(1,.56,.25),strength=9); flame=mat('flame',(1,.7,.4),emit=(1,.50,.16),strength=45); wax=mat('wax',(1,.86,.7),.5,emit=(1,.55,.24),strength=1.6); pane=mat('pane',(.02,.03,.045),.05,coat=1); frame=mat('frame',(.035,.035,.035),.5)
rooms=[mat(f'room{i}',c,emit=c,strength=s) for i,(c,s) in enumerate([((1,.60,.27),2.2),((1,.70,.40),1.5),((1,.50,.20),1.2),((.95,.80,.58),1.7)])]
green=mat('green',(.05,.12,.085),.9,sheen=.4,bump=.05,scale=60); rust=mat('rust',(.38,.115,.05),.9,sheen=.4,bump=.05,scale=60); sand=mat('sand',(.60,.52,.41),.9,sheen=.3,bump=.05,scale=60); rug=mat('rug',(.085,.15,.25),.95,bump=.08,scale=50,vary=.14); rug2=mat('rug2',(.52,.45,.35),.95,bump=.08,scale=50)
# ---- the deck, its parapet and the house under it
k=0
for i in range(17):
    for j in range(11): box(-X+(i+.5)*1.6,-Y+(j+.5)*1.564,-.05,1.592,1.556,.05,slab[R.randrange(5)],.004)
box(0,0,-.2,2*X,2*Y,.14,joint,0); box(0,0,-27,2*X+1.2,2*Y+1.2,26.7,BR[0],0)
for s in (-1,1):
    box(0,s*(Y+.3),-.5,2*X+1.05,.45,1.45,BR[0],0); box(0,s*(Y+.3),.95,2*X+1.25,.66,.11,stone,.02)
    box(s*(X+.3),0,-.5,.45,2*Y+.15,1.45,BR[0],0); box(s*(X+.3),0,.95,.66,2*Y+1.25,.11,stone,.02)
# ---- green things
def olive(seed):
    r0=np.random.default_rng(seed); B=[(r0.normal(0,.34),r0.normal(0,.34),2.45+r0.normal(0,.24),r0.uniform(.45,.75)) for _ in range(14)]
    def f(r): c=B[r.integers(14)]; d=r.normal(size=3); d/=np.linalg.norm(d); q=c[3]*r.uniform(.4,1)**.5; return (c[0]+d[0]*q,c[1]+d[1]*q,c[2]+d[2]*q*.8)
    o=leaves(f'ol{seed}',15000,f,.082,(.13,.17,.085),seed); o.location=(-900,0,0); leaves_move(o,.018,.05); return o
OL=[olive(i) for i in (2,5,9)]
def tree(x,y,s,k=0):
    lathe(x,y,[(.38*s,0),(.52*s,.05),(.60*s,.52),(.57*s,.55),(.52*s,.53),(.51*s,.48)],pot,64); lathe(x,y,[(.5*s,.44),(.5*s,.49)],soil,40)
    for a in range(3):
        c=bpy.data.curves.new('tr','CURVE'); c.dimensions='3D'; c.bevel_depth=.034*s; sp=c.splines.new('BEZIER'); sp.bezier_points.add(2)
        for j,(px,py,pz) in enumerate([(0,0,.3),(.06*math.cos(a*2.1),.06*math.sin(a*2.1),1.3),(.45*math.cos(a*2.1),.45*math.sin(a*2.1),2.4)]): bp=sp.bezier_points[j]; bp.co=(x+px*s,y+py*s,pz*s); bp.handle_left_type=bp.handle_right_type='AUTO'; bp.radius=1.2-.35*j
        c.materials.append(bark); bpy.context.collection.objects.link(bpy.data.objects.new('tr',c))
    instance(OL[k%3],x,y,0,s,k*1.7)
hedge=leaves('hedge',4200,lambda r:(r.uniform(-1.05,1.05),r.normal(0,.2),.62+abs(r.normal(0,.27))),.085,(.085,.145,.05),1); hedge.location=(-900,0,0); leaves_move(hedge,.014,.03,1)
grass=leaves('grass',900,lambda r:(r.uniform(-1.05,1.05),r.normal(0,.2),.85+abs(r.normal(0,.28))),.07,(.62,.55,.50),6); grass.location=(-900,0,0); leaves_move(grass,.02,.05,1)
def planter(x,y,L,turn=0):
    box(x,y,0,L,.8,.6,cedar,.02,turn); box(x,y,.56,L-.1,.7,.06,soil,0,turn); n=max(1,round(L/1.9))
    for i in range(n): u=((i+.5)/n-.5)*L; q=(x+u*math.cos(turn),y+u*math.sin(turn)); instance(hedge,*q,0,(L/n/2.1,1,1+.12*math.sin(i*2.1)),turn); instance(grass,*q,0,(L/n/2.1,1,1),turn)
planter(-4.4,Y-.5,8.6); planter(2.4,Y-.5,3.6); planter(-X+.6,-3.6,6.4,math.pi/2); planter(X-.6,-1.6,9,math.pi/2)
for k,(x,y,s) in enumerate([(3.4,6.1,1.12),(-4.6,6.2,1.18),(12.2,-6.9,1.05),(-12.3,-7.4,.95)]): tree(x,y,s,k)
# ---- small things on tables
def drink(x,y,z,k):
    lathe(x,y,[(.034,z),(.005,z+.006),(.005,z+.085),(.036,z+.12),(.030,z+.19)],glass,14); lathe(x,y,[(.004,z+.09),(.033,z+.12),(.032,z+.145)],wine if k else gold,14)
def candle(x,y,z,power=3.2):
    lathe(x,y,[(.045,z),(.05,z+.10),(.047,z+.10),(.042,z+.01)],glass,20); lathe(x,y,[(.036,z+.006),(.036,z+.05)],wax,16); lathe(x,y,[(.002,z+.055),(.008,z+.07),(.002,z+.095)],flame,8); l=light(x,y,z+.17,power,(1,.52,.20),.03); flicker(l,.16)
def high(x,y):
    lathe(x,y,[(.27,0),(.27,.02),(.03,.05),(.03,1.04),(.38,1.06),(.42,1.075),(.42,1.095),(.40,1.10)],marble,56)
    for a in (.5,2.6,4.4): drink(x+.26*math.cos(a),y+.26*math.sin(a),1.10,int(a)%2)
    candle(x,y,1.10)
CENTRE=(2.05,-3.45); TALL=[(-1.6,3.9),(2.7,.2),(10.9,-.6),(-3.3,-4.1),CENTRE]
for q in TALL: high(*q)
# ---- the bar, under striped canvas
bx,by=plan['BAR']['x'],plan['BAR']['z']
box(bx,by,0,6.4,.62,1.04,wood,.02); box(bx,by-.05,1.05,6.75,.95,.07,marble,.015); box(bx,by-.33,.98,6.3,.03,.03,glow,0); box(bx,by-.38,.15,6.4,.04,.05,brass,.01)
for i in range(58): box(bx-3.14+i*.11,by-.33,.02,.06,.04,.96,wood,.012)
box(bx,by+2.4,0,6.4,.4,2.25,cedar,.02)
for z in (1.05,1.6):
    box(bx,by+2.10,z,6.1,.3,.04,oak,.01); box(bx,by+2.18,z-.03,6.0,.03,.025,glow,0)
    for i in range(34): c=R.choice([(.03,.10,.05),(.30,.13,.03),(.6,.55,.45),(.10,.03,.04),(.45,.30,.08)]); lathe(bx-2.9+i*.176,by+2.06,[(.036,z+.04),(.036,z+.23),(.012,z+.28),(.012,z+.34)],mat('bot%d'%int(c[0]*100),c,.06,coat=.6),10)
for i in range(14): box(bx-3.03+i*.466,by+1.72,2.62,.466,1.95,.025,linen if i%2 else blue,0).rotation_euler[0]=.16
for i in range(14): box(bx-3.03+i*.466,by+.76,2.27,.466,.02,.2,linen if i%2 else blue,0)
for s in (-1,1): box(bx+s*3.25,by+.76,0,.07,.07,2.48,steel,.01); box(bx+s*3.25,by+1.72,2.55,.06,1.95,.06,steel,.01).rotation_euler[0]=.16
box(bx,by+.76,2.44,6.5,.06,.06,steel,.01)
for i in range(7): drink(bx-2.7+i*.83+R.uniform(-.1,.1),by-.2,1.12,i%2)
for x in (-2.95,2.95,.05): candle(bx+x,by+.1,1.12)
for x in (-2.1,0,2.1): lathe(bx+x,by+.35,[(.02,2.45),(.02,2.12),(.11,2.05),(.13,1.94),(.12,1.94)],brass,28); light(bx+x,by+.35,1.88,38,(1,.60,.29),.09)
# ---- sofas on a rug
dx,dy=plan['DEN']['x'],plan['DEN']['z']
def sofa(x,y,h,m,L):
    c,s_=math.cos(h),math.sin(h); q=lambda a,b:(x+a*c-b*s_,y+a*s_+b*c)
    box(*q(0,0),.10,L,.95,.24,m,.05,h); box(*q(0,.40),.30,L,.22,.50,m,.07,h); n=max(1,round((L-.4)/1.0))
    for a in (-1,1): box(*q(a*(L/2-.10),0),.12,.22,.95,.48,m,.07,h)
    for i in range(n): u=((i+.5)/n-.5)*(L-.42); box(*q(u,-.06),.33,(L-.42)/n-.015,.78,.14,m,.06,h)
    box(*q(L/2-.46,.20),.46,.42,.14,.38,sand if m is not sand else rust,.07,h+.2)
    for a in (-1,1):
        for b in (-1,1): box(*q(a*(L/2-.12),b*.38),0,.05,.05,.11,wood,.01,h)
box(dx,dy,0,7.0,5.4,.014,rug2,.004); box(dx,dy,.004,6.7,5.1,.014,rug,.004); sofa(dx,dy+2,0,green,3.5); sofa(dx-2.75,dy-.1,math.pi/2,rust,2.5); sofa(dx+2.8,dy+.1,-math.pi/2,sand,1.35)
lathe(dx,dy,[(.72,.30),(.75,.31),(.75,.36),(.73,.37)],oak,64); lathe(dx,dy,[(.16,0),(.16,.30)],brass,24); candle(dx,dy,.37,4)
for a in (.6,2.0,3.9): drink(dx+.45*math.cos(a),dy+.45*math.sin(a),.37,int(a)%2)
lathe(dx+.3,dy-.38,[(.10,.37),(.15,.40),(.145,.40)],plate,28)
# ---- something to eat
fx,fy=plan['FOOD']['x'],plan['FOOD']['z']; box(fx,fy,.70,4.4,1.05,.06,oak,.015); fruit=[mat('fig',(.09,.02,.05),.5),mat('grape',(.16,.22,.05),.35,coat=.3),mat('apricot',(.65,.24,.05),.55),mat('berry',(.42,.02,.03),.35,coat=.3)]; cheese=mat('cheese',(.78,.62,.32),.55); crust=mat('crust',(.42,.21,.07),.8,bump=.3,scale=30,vary=.3)
for a in (-1.9,1.9):
    for b in (-.4,.4): box(fx+a,fy+b,0,.07,.07,.70,wood,.01)
def heap(x,y,r,n,m,s):
    for _ in range(n):
        a,q=R.uniform(0,6.283),r*math.sqrt(R.random()); ball(x+q*math.cos(a),y+q*math.sin(a),.80+s+(r-q)*.45*R.random(),s,m,12,8)
for i in range(6):
    x,y=fx-1.75+i*.7,fy+(.18 if i%2 else -.18)
    if i%2: lathe(x,y,[(.13,.76),(.10,.78),(.27,.83),(.28,.84),(.25,.82)],plate,40); heap(x,y,.2,34,fruit[i//2],.034)
    else:
        box(x,y,.76,.52,.36,.025,wood,.02,R.uniform(-.2,.2)); box(x-.12,y+.04,.785,.15,.14,.07,cheese,.02,R.uniform(-1,1))
        for k in range(6): q=lathe(0,0,[(.045,-.008),(.045,.008)],crust,16); q.location=(x+.02+k*.036,y-.07,.83); q.rotation_euler=(0,math.radians(66),0)
candle(fx-.7,fy+.33,.76); candle(fx+1.05,fy-.3,.76); instance(OL[1],fx+2.0,fy+.28,.32,.18,1)
# ---- the water tower
tx,ty=-11.2,6.3
def tower(x,y,z,s=1):
    for a in (-1,1):
        for b in (-1,1): box(x+a*s,y+b*s,z,.13*s,.13*s,2.6*s,steel,.01)
        for h in (.9,1.9): box(x,y+a*s,z+h*s,2*s,.05,.07,steel,0); box(x+a*s,y,z+h*s,.05,2*s,.07,steel,0)
        for b in (-1,1):
            for u in (-1,1): q=box(x,y+b*s,z+.4*s,.045,.03,2.35*s,steel,0); q.location=(x+u*.98*s,y+b*s,z+.12*s); q.rotation_euler=(0,-u*math.atan(1.96/2.3),0)
    for i in range(7): box(x,y-1.3*s+i*.43*s,z+2.6*s,2.9*s,.12*s,.14*s,cedar,.01)
    n=44; r=1.42*s
    for i in range(n): a=2*math.pi*i/n; o=box(x+r*math.cos(a),y+r*math.sin(a),z+2.74*s,.07*s,2*math.pi*r/n-.006,2.6*s,cedar,.008,a)
    lathe(x,y,[(r-.03,z+2.76*s),(r-.03,z+5.2*s)],soil,40)
    for h in (.12,.42,.75,1.1,1.5,1.95,2.4): lathe(x,y,[(r+.045*s,z+(2.74+h)*s),(r+.06*s,z+(2.755+h)*s),(r+.045*s,z+(2.77+h)*s)],steel,64)
    lathe(x,y,[(1.62*s,z+5.3*s),(1.63*s,z+5.34*s),(.1*s,z+6.35*s),(.1*s,z+6.45*s)],zinc,20)
tower(tx,ty,0)
# ---- the houses round about: brick, lit windows, roofs with the usual on them
W0=box(0,0,0,1.15,.05,1.9,pane,0)
def house(x,y,w_,d,top,k,floors=3.35,step=2.5,bay=0):
    b=BR[k]; box(x,y,-30,w_,d,30+top,b,0); box(x,y,top-.02,w_-.7,d-.7,.03,tar if k==0 else silver,0)
    for s in (-1,1): box(x,y+s*(d/2-.18),top-.3,w_+.2,.38,1.15,b,0); box(x,y+s*(d/2-.18),top+.85,w_+.34,.56,.13,stone,.02); box(x+s*(w_/2-.18),y,top-.3,.38,d+.1,1.15,b,0); box(x+s*(w_/2-.18),y,top+.85,.56,d+.2,.13,stone,.02)
    box(x,y-d/2-.22,top-.95,w_+.5,.55,.32,stone,.03); 
    for i in range(int(w_/.7)): box(x-w_/2+.35+i*.7,y-d/2-.2,top-1.25,.2,.4,.3,stone,.01)
    def face(ln,at,turn):
        n=max(1,int((ln-1)/step)); c,s_=math.cos(turn),math.sin(turn)
        for f in range(4):
            z=top-3.6-f*floors
            for i in range(n):
                u=(i-(n-1)/2)*ln/n; px,py=at[0]+u*c,at[1]+u*s_; off=lambda o:(px+o*s_,py-o*c); on=R.random()<.36
                box(*off(.0),z-.02,1.16,.10,1.92,R.choice(rooms) if on else pane,0,turn)
                if on and R.random()<.6: box(*off(.06),z+.9+R.random()*.4,1.12,.02,1.0-R.random()*.2,mat('blind',(.62,.50,.36),.9,emit=(1,.62,.32),strength=.35),0,turn)
                box(*off(.09),z+.92,1.16,.05,.06,frame,0,turn); box(*off(.09),z,.05,.05,1.9,frame,0,turn); box(*off(.10),z-.17,1.5,.26,.14,stone,.015,turn); box(*off(.08),z+1.9,1.5,.20,.24,stone,.015,turn)
    face(w_,(x,y-d/2),0); face(d,(x+w_/2,y),math.pi/2); face(d,(x-w_/2,y),-math.pi/2)
    # what is on the roof
    if k!=0:
        q=(x-.24*w_,y-.18*d); box(*q,top,2.6,1.7,.35,zinc,.02); box(*q,top+.35,2.4,1.5,.03,R.choice(rooms),0)
        for u in (-.6,0,.6): box(q[0]+u,q[1],top+.37,.05,1.5,.04,steel,0)
    hx,hy=x+R.uniform(-.25,.25)*w_,y+R.uniform(-.05,.25)*d; box(hx,hy,top,2.6,3.2,2.5,b,0); box(hx,hy,top+2.5,2.9,3.5,.12,zinc,.02); box(hx+.3,hy-1.62,top+.05,.9,.05,2.0,steel,.01); box(hx+.3,hy-1.66,top+2.15,.18,.08,.12,glow,.01); light(hx+.3,hy-1.95,top+2.1,14,(1,.62,.32),.05)
    for _ in range(3): ax,ay=x+R.uniform(-.38,.38)*w_,y+R.uniform(-.4,.05)*d; box(ax,ay,top+.15,1.0,.8,.75,zinc,.04); q=lathe(ax,ay,[(.32,top+.9),(.32,top+.94)],steel,24)
    for _ in range(3): lathe(x+R.uniform(-.4,.4)*w_,y+R.uniform(-.4,.4)*d,[(.09,top),(.09,top+.7),(.15,top+.72),(.15,top+.85)],zinc,14)
    return hx,hy
rows=[(-19.5,21,13,14,-3.2,1),(-5.2,22,14,15,-6.4,0),(8.4,21.5,12,14,-4.2,3),(21.5,22,13.4,15,-1.5,2),(-34,22,15,15,-.5,2),(36,22,15,15,-4.5,0),(-25.5,3.5,14,15,-5.5,3),(-26,-14,15,16,-3,0),(26.5,2,14,16,-6.2,1),(26,-16,14,16,-2,3)]
rows+=[(-28+i*13.6,42+(i%2),12.8,16,[-7,-2,-9,-4,1.5,-6][i%6],[0,2,1,3,0,2][i%6]) for i in range(6)]+[(-30+i*14.5,63,13.6,17,[-3,-8,2,-5,-10,0][i%6],[3,1,0,2,1,0][i%6]) for i in range(6)]+([(-14+i*14,85,13,18,[-6,0,-9][i],i) for i in range(3)] if tall else [])
for q in rows: house(*q)
tower(9.5,24.5,-4.2,.95); tower(-20,45,-7+.1,1.0); tower(-23,24.5,-3.2,.8)
box(0,30,-30.2,300,300,.2,tar,0)
for x in np.arange(-40,41,9): light(x,12.2,-22,260,(1,.55,.25),.3)  # the street is lit, far down
# ---- warm light over each place where people are, its lamp out of sight, so that every face is somewhere warm
LAMPS=env('LAMPS',.7)
def pool(x,y,power,spread=70,z=8.5):
    l=bpy.data.lights.new('pool','SPOT'); l.energy=power*LAMPS; l.color=(1,.66,.36); l.spot_size=math.radians(spread); l.spot_blend=1; l.shadow_soft_size=.7; o=bpy.data.objects.new('pool',l); o.location=(x,y,z); bpy.context.collection.objects.link(o)
pool(dx,dy+.4,1500,84); pool(bx,by-1.6,1500,86); pool(fx,fy,1100,78)
for x,y in TALL+[(-2,.1),(5.3,1.7),(-.4,-6.5),(-8.2,-5.2),(11.2,-3.6),(-6.9,4.9),(.6,5.9),(-11.4,-4.1),(3.6,-7.2),(-5.4,-6.9)]: pool(x,y-.4,520,56)
# ---- who
ANON=[(i,p['name']) for i,p in enumerate(lib()[0]) if not p['who'] and not p['extra'] and not any(k in p['name'] for k in ('puffer','scarf, coffee','long coat','briefcase','cane','wheelchair'))]; BODY=[i for i,_ in ANON]; ANON=[i for i,n in ANON for _ in range(1 if 'headscarf' in n else 2 if 'bald' in n else 4)]; WHO={p['who']['slug']:i for i,p in enumerate(lib()[0]) if p['who']}
lin=lambda h:[((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
TOP=['f3efe6','a9c4dc','5d86b0','2f5d8c','c98a2b','b5532f','7f9a78','3f6b57','8c2f39','e0b8a8','d9c7ae','6f7f96','24304a','e9e4d8']; LOW=['2b3a55','4a6385','7d95ae','22252c','b9a684','d8ccb8','5a5f4c']
for i in BODY:
    for w_ in lib()[0][i]['wears']: w_[6:9]=lin(R.choice(TOP)); w_[9:12]=lin(R.choice(LOW))
G=plan['guests']
for i,g in enumerate(G):
    x,y,h=g['x'],g['z'],math.pi-g['face']
    slug=seats.get(i); clip='sit' if g.get('sit') else 'talk' if g.get('talk') else 'stand'
    person(WHO[slug] if slug else R.choice(ANON),x,y,h,clip,R.choice([0,13,27,38]),R.randrange(14),R.uniform(.97,1.03),0)
# those on their way: across the deck and back while the rest talk, clear of everybody and everything
occ=[(g['x'],g['z'],.34) for g in G]+[(x,y,.5) for x,y in TALL]+[(dx+u,dy+v,1.3) for u in (-2.4,0,2.4) for v in (-1.6,.4,2)]+[(fx+u,fy,.75) for u in (-1.9,-1,0,1,1.9)]+[(bx+u,by,.7) for u in (-3,-2,-1,0,1,2,3)]+[(3.4,6.1,.8),(-4.6,6.2,.8),(12.2,-6.9,.8),(-12.3,-7.4,.8),(-11.2,6.3,1.7)]
ways=[]; clear=lambda x,y: abs(x)<X-1.5 and -Y+.6<y<Y-1.6 and all(math.hypot(x-a,y-b)>c+.32 for a,b,c in occ)
for _ in range(60000):
    if len(ways)>=6: break
    x,y,q,D=life.uniform(-X,X),life.uniform(-Y,Y),life.uniform(0,6.283),life.uniform(3.4,6); x1,y1=x+D*math.cos(q),y+D*math.sin(q); line=[(x+(x1-x)*u,y+(y1-y)*u) for u in np.linspace(0,1,14)]
    if not all(clear(*p_) for p_ in line): continue
    occ+=[(*p_,.26) for p_ in line]; ways.append(line); person(life.choice(ANON),x,y,0,'stand',0,life.randrange(14),life.uniform(.97,1.03),0,errand(x,y,x1,y1,life.uniform(0,LOOP)))
print('people',len(G),'listed',len(seats),'on their way',len(ways))
if os.environ.get('CROP'): q=[float(v) for v in os.environ['CROP'].split(',')]; e=sc.render; e.use_border=True; e.use_crop_to_border=True; e.border_min_x,e.border_max_x,e.border_min_y,e.border_max_y=q
W0.hide_render=True
shoot(os.path.abspath(OUT))
