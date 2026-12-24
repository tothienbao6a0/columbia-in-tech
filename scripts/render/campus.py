"""The start of About: a domed library and arcades above the clouds."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]
sc=start(W,H,N,os.path.abspath(OUT)); R=random.Random(4); sc.cycles.volume_bounces=2; sc.cycles.max_bounces=10; sc.cycles.transparent_max_bounces=24
sc.view_settings.look='AgX - Medium High Contrast'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; t=w.node_tree; bg=t.nodes['Background']
if True:
    g=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); q=t.nodes.new('ShaderNodeValToRGB'); t.links.new(g.outputs['Generated'],s.inputs[0]); t.links.new(s.outputs[2],q.inputs[0]); t.links.new(q.outputs[0],bg.inputs[0]); e=q.color_ramp.elements
    e[0].position=0; e[0].color=(1.0,.80,.62,1); e[1].position=1; e[1].color=(.06,.17,.46,1)
    for p,c in [(.05,(.98,.80,.66)),(.14,(.72,.76,.84)),(.30,(.32,.50,.80)),(.55,(.13,.30,.64))]: x=e.new(p); x.color=(*c,1)
    bg.inputs[1].default_value=.9
sun=bpy.data.lights.new('s','SUN'); sun.energy=5.5; sun.color=(1,.78,.57); sun.angle=.02; so=bpy.data.objects.new('s',sun); so.rotation_euler=(math.radians(60),0,math.radians(-48)); bpy.context.collection.objects.link(so)
sc.view_settings.exposure=.3
marble=mat('marble',(.78,.745,.69),.5,bump=.10,scale=3,vary=.10); pave=mat('pave',(.66,.62,.56),.35,bump=.05,scale=2,vary=.12); bronze=mat('bronze',(.42,.24,.11),.3,1); dark=mat('dark',(.02,.025,.03),.3); warm=mat('warm',(1,.6,.3),emit=(1,.52,.20),strength=1.1); glass=mat('gl',(.9,.96,1),.03,trans=1); water=mat('water',(.015,.04,.05),.02,coat=.5,bump=.02,scale=1.5); grassm=mat('lawn',(.17,.21,.10),.9,bump=.5,scale=9,vary=.35); trunk=mat('trunk',(.12,.08,.055),.9)
def prism(pts,y0,y1,m,smooth=False):
    """an x-z outline (counter-clockwise seen from the front) pushed from y0 to y1"""
    n=len(pts); return obj('prism',[(x,y,z) for y in (y0,y1) for x,z in pts],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)],m)
# ---- one fluted column, instanced
def column(h,r,m):
    na,fl=120,20; pro=[(0,1.0),(.25,.985),(.6,.93),(1,.84)]; z0,z1=.07*h,.91*h; v=[];f=[]
    for tt,k in pro:
        for a in range(na): an=2*math.pi*a/na; q=r*k*(1-.075*abs(math.sin(an*fl/2))**.7 if False else r*0+1) ; q=r*k*(.93+.07*(1-abs(math.sin(an*fl/2)))**1.0); v.append((q*math.cos(an),q*math.sin(an),z0+(z1-z0)*tt))
    for j in range(len(pro)-1):
        for a in range(na): f.append((j*na+a,j*na+(a+1)%na,(j+1)*na+(a+1)%na,(j+1)*na+a))
    o=obj('col',v,f,m); parts=[o, box(0,0,0,2.7*r,2.7*r,.025*h,m,.01), lathe(0,0,[(1.32*r,.025*h),(1.36*r,.035*h),(1.28*r,.045*h),(1.12*r,.05*h),(1.2*r,.06*h),(1.02*r,.072*h)],m,40), lathe(0,0,[(.86*r,.905*h),(1.0*r,.925*h),(1.25*r,.945*h),(1.27*r,.955*h)],m,40), box(0,0,.955*h,2.75*r,2.6*r,.045*h,m,.012)]
    for sx in (-1,1):  # volutes
        q=lathe(0,0,[(.42*r,-1.18*r),(.46*r,-1.1*r),(.40*r,0),(.46*r,1.1*r),(.42*r,1.18*r)],m,24); q.rotation_euler=(math.pi/2,0,0); q.location=(sx*1.12*r,0,.918*h); parts.append(q)
    bpy.ops.object.select_all(action='DESELECT'); 
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    for q in parts:
        bpy.context.view_layer.objects.active=q
        for md in list(q.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join(); o=parts[0]; o.location=(0,0,-900); return o
C1=column(10.6,.82,marble); C2=column(6.2,.40,marble)
put=lambda c,x,y,z,s=1: instance(c,x,y,z,s)
# ---- the library
B=6.0  # height of the great steps
for i in range(24): box(0,-14.5-(23-i)*.62-.31+.31,i*B/24,48,.64+.02,B/24,marble,.015,seg=1)
box(0,6,0,58,41,B,marble,.05)
for s in (-1,1): box(s*26,-21,0,4,15.2,B-1.2,marble,.06); box(s*26,-28.2,0,4.8,5.6,B-2.4,marble,.06); lathe(s*26,-28.2,[(1.0,B-2.4),(1.2,B-2.2),(.5,B-1.9),(.45,B-1.4),(1.5,B-.6),(1.7,B-.4),(1.5,B-.42)],bronze,40)
for i in range(3): box(0,-7.6,B+i*.22,37-i*.9,11-i*.9,.22,marble,.015)
Z=B+.66
for i in range(10): put(C1,-15.3+i*3.4,-11.2,Z)
for y in (-7.9,): 
    for x in (-15.3,15.3): put(C1,x,y,Z)
box(0,5.2,Z-.6,38,20,13.4,marble,.05); box(0,5.2,Z,46,13,11,marble,.05)
# wall behind the columns: doors and windows alight
for i in range(9):
    x=-13.6+i*3.4; box(x,-4.86,Z+.0 if i==4 else Z+1.2,1.7,.3,7.4 if i==4 else 5.8,bronze,.03); box(x,-5.0,Z+.12 if i==4 else Z+1.35,1.45,.12,7.1 if i==4 else 5.5,warm,0)
    for k in (-.36,0,.36): box(x+k,-5.1,Z+.12 if i==4 else Z+1.35,.05,.08,7.1 if i==4 else 5.5,bronze,0)
light(0,-8.6,Z+9.6,900,(1,.58,.28),.6)
for x in (-11,11): light(x,-8.6,Z+9.4,700,(1,.58,.28),.6)
T=Z+10.6
box(0,-8.2,T,35.4,8.4,.95,marble,.03); box(0,-8.2,T+.95,35.6,8.6,.9,marble,.03)
for i in range(70): box(-17.4+i*.504,-12.62,T+1.85,.28,.28,.3,marble,.01,seg=1)
box(0,-8.3,T+2.15,37.2,10.0,.42,marble,.06); box(0,-8.2,T+2.57,35.0,8.2,1.1,marble,.04)
box(0,5.2,T+2.15,40,22,.42,marble,.06); box(0,5.2,T+.0,47,14,.5,marble,.06)
def octa(r,z,h,m,b=.05):
    v=[(r*math.cos(math.pi/8+i*math.pi/4)/math.cos(math.pi/8),r*math.sin(math.pi/8+i*math.pi/4)/math.cos(math.pi/8)) for i in range(8)]; o=obj('octa',[(x,y,k) for k in (0,h) for x,y in v],[tuple(range(8))[::-1],tuple(range(8,16))]+[(i,(i+1)%8,8+(i+1)%8,8+i) for i in range(8)],m,bevel=b); o.location=(0,4,z); return o
A=T+2.57; octa(16.4,A,7.6,marble); octa(17.2,A+7.6,.55,marble)
for a in range(8):  # half-round windows, mullioned
    an=a*math.pi/4-math.pi/2; c,s=math.cos(an),math.sin(an)
    def ring(r0,r1,d0,d1,m,arc=True):
        n=28; pts=[(r1*math.cos(math.pi*i/n),r1*math.sin(math.pi*i/n)) for i in range(n+1)]+([(r0*math.cos(math.pi*(n-i)/n),r0*math.sin(math.pi*(n-i)/n)) for i in range(n+1)] if r0 else []); o=prism(pts,-d1,-d0,m); o.location=(16.4*c,4+16.4*s,A+1.0); o.rotation_euler[2]=an+math.pi/2; return o
    ring(4.7,5.35,-.2,.28,marble); ring(0,4.7,-.2,.03,warm)
    for k in range(1,6): q=prism([(-.07,.4),(.07,.4),(.07,4.7),(-.07,4.7)],-.16,0,bronze); q.location=(16.4*c,4+16.4*s,A+1.0); q.rotation_euler=(0,-(k*math.pi/6-math.pi/2),0); q.rotation_mode='XYZ'; q.matrix_world=Matrix.Translation((16.4*c,4+16.4*s,A+1.0))@Matrix.Rotation(an+math.pi/2,4,'Z')@Matrix.Rotation(k*math.pi/6-math.pi/2,4,'Y')
    ring(2.2,2.34,0,.16,bronze)
D=A+8.15
for i in range(4): lathe(0,4,[(15.4-i*.75,D+i*.55),(15.4-i*.75,D+.52+i*.55),(15.2-i*.75,D+.55+i*.55)],marble,128)
D+=2.1; Rd=12.7; hd=6.6; Rs=(Rd*Rd+hd*hd)/(2*hd); pr=[(Rs*math.sin(a),D+hd-Rs+Rs*math.cos(a)) for a in np.linspace(math.asin(Rd/Rs),.13,26)]
# the dome: bronze ribs and glass, lit from inside
lathe(0,4,pr,mat('domeglass',(.55,.72,.80),.12,trans=.55,coat=1),128)
lathe(0,4,[(r*.97,z-.35) for r,z in pr],mat('domein',(1,.7,.45),emit=(1,.55,.24),strength=.55),96)
for i in range(36):
    a=2*math.pi*i/36; v=[];f=[]
    for j,(r,z) in enumerate(pr):
        for d,u in ((-.07,0),(.07,0),(.07,.22),(-.07,.22)): v.append(((r+u*r/Rs)*math.cos(a)-d*math.sin(a),4+(r+u*r/Rs)*math.sin(a)+d*math.cos(a),z+u))
        if j: b=(j-1)*4; f+=[(b+k,b+(k+1)%4,b+4+(k+1)%4,b+4+k) for k in range(4)]
    obj('rib',v,f,bronze)
for j in (5,11,17): r,z=pr[j]; lathe(0,4,[(r,z-.02),(r+.12,z+.03),(r-.12,z+.24)],bronze,128)
lathe(0,4,[(1.9,D+hd-.35),(2.0,D+hd+.35),(1.5,D+hd+.5)],bronze,64)
# ---- arcades down both sides: slender arches, two storeys
def arcade(x,y0,n,side,by=5.0,h=8.4,m=marble):
    hw=by/2; r=hw-.42; sp=h-1.5-r; pts=[(-hw,0),(-r,0)]+[(r*math.cos(math.pi-math.pi*i/20),sp+r*1.0*math.sin(math.pi*i/20)) for i in range(21)]+[(r,0),(hw,0),(hw,h),(-hw,h)]
    a=[p for p in pts]; o=prism(a,-.45,.45,m)
    for k in range(n):
        for lv in range(2):
            q=instance(o,x,y0+k*by,lv*(h*.98) ,(1,1,1 if lv==0 else .72),math.pi/2)
        for b in (0,): box(x+side*5.2,y0+k*by,0,.3,by,h*1.72,m,0); box(x+side*4.95,y0+k*by,.1,.2,2.2,4.6,warm,0); box(x+side*4.95,y0+k*by,h+.4,.2,2.0,3.2,warm,0)
        if k%2==0: light(x+side*2.5,y0+k*by,h-1.2,260,(1,.6,.3),.3)
    L=n*by; ym=y0+(n-1)*by/2
    box(x+side*2.6,ym,h-.45,6.0,L,.5,m,.04); box(x-side*.05,ym,h-.1,1.3,L+.6,.42,m,.06); box(x+side*5,ym,h*1.7,12,L+.8,.6,m,.08); box(x+side*5,ym,h*1.7+.6,10.6,L-.8,.9,m,.05); box(x+side*8,ym,0,6,L,h*1.7,m,.05)
    o.location=(0,0,-900)
for s in (-1,1): arcade(s*37,-78,11,s)
# ---- the court: paving, water, lawns
bs=2.0
box(0,-56,-9,118,154,8.0,mat('base',(.42,.37,.31),.8,bump=.3,scale=.8,vary=.2),.2)
for i in range(-22,23):
    for j in range(-58,4): 
        x,y=i*2.5,j*2.5+12
        if abs(x)<6.4 and -81<y<-39 or 10<abs(x)<22.5 and -82<y<-38 or y>-14 and abs(x)<28: continue
        box(x,y,-.09,2.488,2.488,.09,pave,0)
box(0,-60,-.8,11.4,41,.62,water,0)
for s in (-1,1): box(s*6.1,-60,-.3,.8,43,.62,marble,.05); box(s*16.2,-60,-.1,13,45,.2,grassm,.05); 
box(0,-81.1,-.3,13,.8,.62,marble,.05); box(0,-38.9,-.3,13,.8,.62,marble,.05)
# ---- trees
def crown(name,rx,rz,z,n,col,sz,seed):
    r0=np.random.default_rng(seed); blobs=[(r0.normal(0,rx*.34),r0.normal(0,rx*.34),z+r0.normal(0,rz*.34),r0.uniform(.40,.72)) for _ in range(9)]
    def f(r):
        b=blobs[r.integers(9)]; d=r.normal(size=3); d/=np.linalg.norm(d); q=r.uniform(.35,1)**.6*b[3]; return (b[0]+d[0]*q*rx,b[1]+d[1]*q*rx,b[2]+d[2]*q*rz)
    o=leaves(name,n,f,sz,col,seed); o.location=(0,0,-900); return o
trees=[crown(f'tr{i}',2.6,2.2,6.2,26000,(.13,.17,.085),.22,i+5) for i in range(3)]
cyp=leaves('cyp',15000,lambda r:(lambda z,a:(math.cos(a)*q(z)*r.uniform(.75,1.05),math.sin(a)*q(z)*r.uniform(.75,1.05),z))(r.uniform(.5,11),r.uniform(0,6.28)) if False else cp(r),.30,(.035,.075,.03),9) if False else None
def cp(r):
    z=11*r.uniform(0,1)**1.15+.5; a=r.uniform(0,6.28); q=1.15*math.sin(math.pi*min(1,(z+.8)/12.4))**.7*r.uniform(.7,1.06); return (q*math.cos(a),q*math.sin(a),z)
cyp=leaves('cyp',15000,cp,.28,(.035,.075,.028),9); cyp.location=(0,0,-900)
def tree(x,y,s): instance(trees[R.randrange(3)],x,y,0,s,R.uniform(0,6)); lathe(x,y,[(.30*s,0),(.2*s,1.5),(.17*s,5.6*s)],trunk,12)
for s in (-1,1):
    for k in range(5): tree(s*17+R.uniform(-.4,.4),-78+k*9.2,R.uniform(.92,1.12))
    for k in range(0): instance(cyp,s*28.6,-76+k*10,0,R.uniform(.9,1.1),R.uniform(0,6))
    for k in range(3): tree(s*(33+k*6),14+k*3,1.3)
# ---- people, on the steps and across the court
lin=lambda h:[((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
for i in (1,2,3,4,8,9):
    for w_ in lib()[0][i]['wears']: w_[6:9]=lin(R.choice(['f3efe6','20242c','2b3a55','8fb0cf','c9d8e6','b88f62','6d7f6a','35506f','8a4a3a']))
def someone(x,y,z,h,clip): person(R.randrange(12,41) if R.random()<.5 else R.choice([1,2,3,4,8,9]),x,y,h,clip,R.choice([0,13,27,38]),R.randrange(14),1,z)
for _ in range(60):
    i=R.randrange(3,20); x=R.uniform(-22,22)
    if abs(x)<3: continue
    someone(x,-14.5-(23-i)*.62-.18,(i+1)*B/24-.44+.0,R.uniform(-.4,.4),'sit')
for _ in range(44):
    x=R.choice([-1,1])*R.uniform(7.2,9.6); y=R.uniform(-80,-32); n=R.choice([1,2,2,3])
    for k in range(n): someone(x+k*.62*R.choice([-1,1]),y+R.uniform(-.4,.4),0,R.uniform(0,6.3) if n==1 else (math.pi/2 if k==0 else -math.pi/2),'walk' if n==1 else R.choice(['talk','stand']))
for _ in range(12): someone(R.uniform(-20,20),R.uniform(-37,-31),0,R.uniform(0,6.3),R.choice(['walk','talk','stand']))
for x,y,h,c in [(-9,-108,3.3,'walk'),(-7.9,-107.6,3.0,'walk'),(-15,-101,1.4,'talk'),(-13.9,-101,-1.5,'talk'),(-14.4,-100,.1,'stand'),(4.6,-106,3.1,'walk'),(12.5,-103,1.5,'talk'),(13.6,-103.1,-1.4,'stand'),(9,-97,3.2,'walk'),(-3.2,-96,3.3,'walk'),(17.5,-109,2.9,'walk'),(1,-90,3.1,'stand'),(1.8,-90,3.4,'stand'),(-20,-95,0.2,'walk'),(21,-94,-.3,'walk')]: someone(x,y,0,h,c)
# a sea of cloud, lit by the sun
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,420,-34)); cl=bpy.context.object; cl.scale=(2600,1300,46)
m=bpy.data.materials.new('cloud'); m.use_nodes=True; tn=m.node_tree; tn.nodes.clear(); o=tn.nodes.new('ShaderNodeOutputMaterial'); v=tn.nodes.new('ShaderNodeVolumePrincipled'); tn.links.new(v.outputs[0],o.inputs['Volume']); v.inputs['Color'].default_value=(.97,.96,.97,1); v.inputs['Anisotropy'].default_value=.35
g=tn.nodes.new('ShaderNodeNewGeometry'); n1=tn.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=.0135; n1.inputs['Detail'].default_value=7; n1.inputs['Roughness'].default_value=.56; tn.links.new(g.outputs['Position'],n1.inputs['Vector'])
s=tn.nodes.new('ShaderNodeSeparateXYZ'); tn.links.new(g.outputs['Position'],s.inputs[0]); hgt=tn.nodes.new('ShaderNodeMapRange'); hgt.inputs[1].default_value=-52; hgt.inputs[2].default_value=-9; hgt.inputs[3].default_value=.10; hgt.inputs[4].default_value=.70; tn.links.new(s.outputs[2],hgt.inputs[0])
sub=tn.nodes.new('ShaderNodeMath'); sub.operation='SUBTRACT'; tn.links.new(n1.outputs[0],sub.inputs[0]); tn.links.new(hgt.outputs[0],sub.inputs[1]); mul=tn.nodes.new('ShaderNodeMath'); mul.operation='MULTIPLY'; mul.inputs[1].default_value=7; mul.use_clamp=True; tn.links.new(sub.outputs[0],mul.inputs[0]); tn.links.new(mul.outputs[0],v.inputs['Density']); cl.data.materials.append(m)
sc.cycles.volume_step_rate=4 if hasattr(sc.cycles,'volume_step_rate') else 1
asp=W/H
if asp>1: camera((0,-137,12.5),(0,0,24.5),38)
if asp<1: c=camera((0,-168,15),(0,0,24.5),30); c.data.sensor_fit='VERTICAL'; c.data.shift_y=.17
else: c=sc.camera; c.data.lens=36; c.data.shift_x=-.155; c.data.shift_y=.05
sc.camera.data.clip_end=20000
for o_ in bpy.data.objects:
    if o_.type=='LIGHT' and o_.data.type=='POINT': o_.visible_glossy=False; o_.visible_camera=False
bpy.ops.render.render(write_still=True)
