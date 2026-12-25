"""The small scenes in the pages' white: a dinner, a reunion, a hike, a talk, and a few friends making room for one more. Nothing round them but their own shadow. Name one after the size: ... W H SAMPLES dinner out.png. (The globe is earth.py's, with GLOBE=1.)"""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,WHICH,OUT=int(sys.argv[-5]),int(sys.argv[-4]),int(sys.argv[-3]),sys.argv[-2],sys.argv[-1]
sc=start(W,H,N,os.path.abspath(OUT)); sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'; R=random.Random({'dinner':21,'reunion':8,'hike':5,'talk':2,'come':12}[WHICH]); rs=np.random.default_rng(4); env=lambda k,d: float(os.environ.get(k) or d)
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=env('EXPO',.55)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.80,.86,1,1); bg.inputs[1].default_value=env('SKY',.62)
sun=bpy.data.lights.new('s','SUN'); sun.energy=env('SUN',3.6); sun.color=(1,.70,.44); sun.angle=.16; so=bpy.data.objects.new('s',sun); so.rotation_euler=(math.radians(42),0,math.radians(env('AZ',-52))); bpy.context.collection.objects.link(so)
roof=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'roof.py')).read(); part=lambda a,b: roof[roof.index(a):roof.index(b,roof.index(a))]
exec(part('# ---- materials','# ---- the deck')); exec(part('# ---- green things','planter(-4.4')); exec(part('# ---- small things','CENTRE=')); exec(part('def sofa','box(dx,dy,0')); exec(part("fruit=[mat('fig'","\n")); exec(part('def heap','for i in range(6):'))
floor=box(0,0,-.02,60,60,.02,linen,0); floor.is_shadow_catcher=True
exec(part('ANON=[(i,p[','for i,g in enumerate(G)').replace("G=plan['guests']",'')); ANON=sorted(set(ANON)); ANON=[i for i in ANON if WHICH!='hike' or not any(k in lib()[0][i]['name'] for k in ('skirt','dress'))]; R.shuffle(ANON)
def someone(x,y,h,clip='stand',z=0): i=ANON.pop(); ANON.insert(0,i); return person(i,x,y,h,clip,R.randrange(48) if clip=='walk' else R.choice([0,13,27,38]),R.randrange(14),R.uniform(.97,1.03),z)
def ring(x,y,n,r,a0,z=0):
    for i in range(n): a=a0+2*math.pi*i/n+R.uniform(-.12,.12); someone(x+r*math.sin(a),y-r*math.cos(a),a+math.pi+R.uniform(-.2,.2),'talk' if i%2==0 else 'stand',z(x+r*math.sin(a),y-r*math.cos(a)) if z else 0)
def chair(x,y,h,m=None):
    """h: which way whoever sits in it faces, 0 to us"""
    c,s=math.cos(h),math.sin(h); q=lambda a,b:(x+a*c-b*s,y+a*s+b*c)
    for a in (-1,1):
        for b in (-1,1): box(*q(a*.20,b*.20),0,.035,.035,.44 if b<0 else .86,wood,.008,h)
    box(*q(0,0),.43,.46,.46,.035,wood,.012,h); box(*q(0,-.01),.462,.42,.42,.03,m or sand,.012,h)
    for z in (.62,.74): box(*q(0,.21),z,.40,.02,.075,wood,.008,h)
def patch(rx,ry,height,m,step=.12):
    """a piece of ground with an edge no ruler made"""
    a=np.linspace(0,2*math.pi,160,endpoint=False); k=1+.07*np.sin(3*a+1)+.05*np.sin(5*a+2)+.03*np.sin(11*a); v=[(0,0,height(0,0))]; f=[]; rings=40
    for i in range(1,rings+1):
        for j in range(160): q=i/rings; x,y=rx*k[j]*q*math.cos(a[j]),ry*k[j]*q*math.sin(a[j]); v.append((x,y,height(x,y)*(1 if q<.93 else max(0,(1-q)/.07)**.5)-(.02 if i==rings else 0)))
    f=[(0,1+j,1+(j+1)%160) for j in range(160)]+[(1+(i-1)*160+j,1+i*160+j,1+i*160+(j+1)%160,1+(i-1)*160+(j+1)%160) for i in range(1,rings) for j in range(160)]
    obj('patch',v,f,m,True); return lambda x,y,least=.95: math.hypot(x/rx,y/ry)<least*float(np.interp(math.atan2(y,x)%(2*math.pi),np.append(a,2*math.pi),np.append(k,k[0])))
def blades(name,col,n=26,tall_=(.05,.13),spread=.10):
    v=[];f=[]
    for _ in range(n):
        a,q=rs.uniform(0,6.283),rs.uniform(0,spread); x,y=q*math.cos(a),q*math.sin(a); h_=rs.uniform(*tall_); lx,ly=rs.normal(.1*h_,.22*h_),rs.normal(0,.22*h_); b=len(v); c,s=math.cos(a)*.004,math.sin(a)*.004; v+=[(x-c,y-s,0),(x+c,y+s,0),(x+lx,y+ly,h_)]; f.append((b,b+1,b+2))
    o=obj(name,v,f,mat(name,col,.8,vary=.35,scale=2)); o.location=(0,0,-900); floor_=o; o.hide_render=False; return o
def tree_(x,y,z,s,k=0):
    for a in range(4):
        c=bpy.data.curves.new('tr','CURVE'); c.dimensions='3D'; c.bevel_depth=.07*s; sp=c.splines.new('BEZIER'); sp.bezier_points.add(2)
        for j,(px,py,pz) in enumerate([(0,0,-.1),(.05*math.cos(a*1.6),.05*math.sin(a*1.6),1.2),(.75*math.cos(a*1.6),.75*math.sin(a*1.6),2.8)]): bp=sp.bezier_points[j]; bp.co=(x+px*s,y+py*s,z+pz*s); bp.handle_left_type=bp.handle_right_type='AUTO'; bp.radius=1.25-.45*j
        c.materials.append(bark); bpy.context.collection.objects.link(bpy.data.objects.new('tr',c))
    r0=np.random.default_rng(k+3); B=[(*(d_:=r0.normal(size=3))[:2]*np.array([.62,.62]),3.35+d_[2]*.42,r0.uniform(.55,.95)) for _ in range(20)]
    def f(r): c=B[r.integers(20)]; d=r.normal(size=3); d/=np.linalg.norm(d); q=c[3]*r.uniform(.45,1)**.5; return (c[0]+d[0]*q,c[1]+d[1]*q,c[2]+d[2]*q*.85)
    o=leaves(f'crown{k}',26000,f,.085,(.12,.21,.06),k); o.location=(x,y,z); o.scale=(s,)*3
def rock(x,y,z,r,sz=.6):
    m=mat('rock',(.33,.29,.25),.9,bump=.7,scale=2.2,vary=.3); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1,location=(x,y,z+r*sz*.3)); o=bpy.context.object; o.scale=(r*1.25,r*.9,r*sz); o.rotation_euler[2]=R.uniform(0,6); o.data.materials.append(m); d=o.modifiers.new('d','DISPLACE'); tx=bpy.data.textures.new('r','VORONOI'); tx.noise_scale=.9; d.texture=tx; d.strength=-.35; d.texture_coords='LOCAL'; o.data.shade_smooth()
if WHICH=='dinner':
    lathe(0,0,[(2.75,0),(2.77,.006),(2.75,.012)],rug2,120); lathe(0,0,[(2.5,.008),(2.5,.016)],rug,120); lathe(0,0,[(1.14,.71),(1.17,.725),(1.17,.755),(1.15,.765)],oak,96); lathe(0,0,[(.42,.012),(.40,.04),(.09,.09),(.08,.71)],oak,48)
    for i in range(7):
        a=2*math.pi*(i+.5)/7; q=lambda r,b=0:(r*math.sin(a+b),-r*math.cos(a+b)); h=a+math.pi; chair(*q(1.62),h,rust if i%3==0 else sand); someone(*q(1.55),h+R.uniform(-.2,.2),'sit'); lathe(*q(.86),[(.09,.765),(.145,.775),(.15,.782),(.14,.78)],plate,40)
        x,y=q(.86)
        for _ in range(16): b,r_=R.uniform(0,6.28),.075*math.sqrt(R.random()); ball(x+r_*math.cos(b),y+r_*math.sin(b),.79+R.random()*.015,.018,fruit[i%4],12,8)
        drink(*q(.78,.24),.765,i%2)
    for x,y in ((.16,.1),(-.2,.02),(.02,-.2)): candle(x,y,.765,1.5)
    instance(OL[0],.02,.12,.55,.17); lathe(.02,.12,[(.05,.765),(.07,.80),(.055,.93),(.045,.93)],pot,32)
    camera((0,-9.4,6.0),(.05,-.12,.5),58)
if WHICH=='reunion':
    lawn=mat('lawn',(.105,.185,.045),.95,bump=.3,scale=8,vary=.3); inside=patch(5.0,3.5,lambda x,y:.05,lawn); G_=[blades(f'gr{i}',c) for i,c in enumerate([(.17,.29,.06),(.13,.24,.05),(.22,.32,.09)])]
    for _ in range(9000):
        x,y=rs.uniform(-5.5,5.5),rs.uniform(-4,4)
        if inside(x,y,.99): instance(G_[rs.integers(3)],x,y,.04,float(rs.uniform(.6,1.25)),rs.uniform(0,6.28))
    tree_(2.7,1.7,.05,1.12,1); g=lambda x,y:.06
    ring(-2.7,.6,4,.75,.4,g); ring(-.1,1.5,3,.66,1.2,g); ring(1.4,-1.1,4,.74,.9,g); ring(-1.4,-1.8,3,.66,2.0,g); someone(3.6,-.2,-.7,'talk',.06); someone(4.1,-.75,2.2,'stand',.06); someone(-3.9,-.9,.3,'wave',.06)
    camera((0,-17,9.6),(.25,0,1.5),47)
if WHICH=='hike':
    top=lambda x,y: 1.5*math.exp(-((x-1.2)/2.6)**2-((y-.8)/2.0)**2)+.12+.05*math.sin(2.1*x+1)*math.cos(1.7*y); dirt=mat('dirt',(.26,.185,.10),.95,bump=.5,scale=6,vary=.35); inside=patch(4.6,3.1,top,dirt); path=lambda x: -1.55+.22*x+.35*math.sin(x*.9)
    G_=[blades(f'dry{i}',c,30,(.10,.30),.13) for i,c in enumerate([(.55,.39,.16),(.46,.33,.13),(.36,.33,.12)])]
    for _ in range(5200):
        x,y=rs.uniform(-5,5),rs.uniform(-3.6,3.6)
        if inside(x,y,.97) and abs(y-path(x))>.34+.2*rs.random() and math.hypot(x-1.2,y-.75)>.75: instance(G_[rs.integers(3)],x,y,top(x,y)-.02,float(rs.uniform(.6,1.25)),rs.uniform(0,6.28))
    rock(2.3,1.2,top(2.3,1.2),.75); rock(-.1,1.5,top(-.1,1.5)-.1,.6); rock(-3.4,.6,top(-3.4,.6),.55); rock(3.5,-.7,top(3.5,-.7),.32); rock(-1.9,-2.2,top(-1.9,-2.2)-.05,.28); tree_(-2.9,1.5,top(-2.9,1.5),.95,2)
    for x in (-3.0,-1.7,-.75): someone(x,path(x),math.pi/2-.2,'walk',top(x,path(x)))
    someone(.75,.75,-.5,'wave',top(.75,.75)); someone(1.5,.62,.5,'stand',top(1.5,.62)); someone(1.2,1.25,.1,'talk',top(1.2,1.25)); someone(2.7,-.75,-1.9,'stand',top(2.7,-.75))
    camera((-1.0,-15.5,6.6),(.1,0,1.7),48)
if WHICH=='talk':
    box(0,1.1,0,3.7,2.1,.014,rug2,.004); box(0,1.1,.004,3.4,1.8,.014,rug,.004)
    for s in (-1,1): sofa(s*.98,1.45,-s*.42,green if s<0 else rust,1.15); someone(s*.96,1.38,-s*.5,'sit').location[2]=.02
    lathe(0,1.15,[(.26,.44),(.28,.45),(.28,.48)],oak,48); lathe(0,1.15,[(.16,.018),(.03,.05),(.03,.44)],brass,24); drink(-.08,1.12,.48,1); drink(.11,1.2,.48,0)
    lathe(2.05,1.9,[(.17,0),(.17,.02),(.014,.04),(.014,1.62)],brass,24); lathe(2.05,1.9,[(.23,1.55),(.14,1.86),(.135,1.86),(.225,1.55)],linen,48); light(2.05,1.9,1.66,40,(1,.62,.3),.08); tree(-2.35,1.95,.62,1)
    # those who came sit round in a bow, turned enough that we see who they are
    for i,(a,r) in enumerate([(-78,2.55),(-58,2.75),(-36,2.75),(36,2.75),(58,2.75),(78,2.55),(-68,3.55),(-47,3.65),(47,3.65),(68,3.55)]):
        a=math.radians(a); x,y=r*math.sin(a)*1.12,1.0-r*math.cos(a)*.98; h=math.pi+a*.92; chair(x,y,h,rust if i%4==1 else sand); someone(x-.0*math.sin(h),y,h+R.uniform(-.15,.15),'sit')
    camera((0,-12.4,7.0),(.1,0,.5),51)
if WHICH=='come':
    high(0,.15); 
    for a,c in ((-1.85,'talk'),(1.95,'stand'),(2.85,'wave'),(-2.75,'talk'),(1.15,'talk')): someone(.95*math.sin(a),.15-.95*math.cos(a),a+math.pi+(0 if c!='wave' else .15)+.25*math.sin(a)*-1,c)
    tree(-1.75,.85,.62,1)
    camera((0,-9.2,3.9),(.1,.1,.85),58)
shoot(os.path.abspath(OUT))
