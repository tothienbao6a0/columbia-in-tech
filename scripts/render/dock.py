"""The end of About: the people of Columbia in Tech at a window the shape of Low Library's, and beyond it, over the Earth, the ship they are building."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]; tall=H>W
sc=start(W,H,N,os.path.abspath(OUT)); R=random.Random(11); sc.cycles.max_bounces=8; sc.cycles.transparent_max_bounces=16; sc.cycles.sample_clamp_indirect=5
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.35
SUN=Vector((-.72,.50,-.36)).normalized()  # the way the light goes: from the right, over our shoulder
sun=bpy.data.lights.new('s','SUN'); sun.energy=8.5; sun.color=(1,.95,.88); sun.angle=.009; so=bpy.data.objects.new('s',sun); so.rotation_euler=SUN.to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(so)
# ---- space: black, with stars
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; t=w.node_tree; bg=t.nodes['Background']
g=t.nodes.new('ShaderNodeTexCoord'); v=t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=150; t.links.new(g.outputs['Generated'],v.inputs['Vector']); q=t.nodes.new('ShaderNodeValToRGB'); t.links.new(v.outputs['Distance'],q.inputs[0]); e=q.color_ramp.elements; e[0].position=0; e[0].color=(1,1,1,1); e[1].position=.075; e[1].color=(0,0,0,1)
c=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(v.outputs['Color'],c.inputs[0]); p=t.nodes.new('ShaderNodeMath'); p.operation='POWER'; p.inputs[1].default_value=9; t.links.new(c.outputs[0],p.inputs[0]); m=t.nodes.new('ShaderNodeMath'); m.operation='MULTIPLY'; t.links.new(p.outputs[0],m.inputs[0]); t.links.new(q.outputs[0],m.inputs[1]); a=t.nodes.new('ShaderNodeMath'); a.operation='MULTIPLY_ADD'; a.inputs[1].default_value=2.2; a.inputs[2].default_value=.0015; t.links.new(m.outputs[0],a.inputs[0]); t.links.new(a.outputs[0],bg.inputs[1]); bg.inputs[0].default_value=(.75,.85,1,1)
# ---- the Earth, by day
ER=6000; EC=Vector((1500,6450,-4250)) if not tall else Vector((900,6500,-4000))
bpy.ops.mesh.primitive_uv_sphere_add(segments=512,ring_count=256,radius=ER,location=EC); o=bpy.context.object; o.data.shade_smooth(); em=bpy.data.materials.new('earth'); em.use_nodes=True; t=em.node_tree; b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); o.data.materials.append(em); o.rotation_euler=(.4,.2,1.1)
def nd(k,**kw):
    n=t.nodes.new(k)
    for a_,b_ in kw.items(): setattr(n,a_,b_)
    return n
def noise(scale,detail,rough,dist=0,off=0,squash=1):
    mp=nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,squash); mp.inputs['Location'].default_value=(off,off*.7,off*1.3); t.links.new(tc.outputs['Object'],mp.inputs[0]); n=nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale/ER; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough; n.inputs['Distortion'].default_value=dist; t.links.new(mp.outputs[0],n.inputs['Vector']); return n.outputs[0]
def ramp(x,*stops):
    n=nd('ShaderNodeValToRGB'); t.links.new(x,n.inputs[0]); e=n.color_ramp.elements; e[0].position,e[0].color=stops[0][0],(*stops[0][1],1); e[1].position,e[1].color=stops[-1][0],(*stops[-1][1],1)
    for p_,c_ in stops[1:-1]: z=e.new(p_); z.color=(*c_,1)
    return n.outputs[0]
def mix(f,x,y):
    n=nd('ShaderNodeMix',data_type='RGBA'); t.links.new(f,n.inputs[0]); t.links.new(x,n.inputs[6]); t.links.new(y,n.inputs[7]); return n.outputs[2]
def mul(x,y):
    n=nd('ShaderNodeMath',operation='MULTIPLY'); t.links.new(x,n.inputs[0]); t.links.new(y,n.inputs[1]); return n.outputs[0]
tc=nd('ShaderNodeTexCoord'); K=(0,0,0); I=(1,1,1)
land=ramp(noise(2.6,12,.58,.3,3),(.53,K),(.545,I)); ground=ramp(noise(9,10,.6,0,8),(.3,(.05,.10,.03)),(.5,(.16,.15,.07)),(.7,(.34,.25,.14))); sea=ramp(noise(3,6,.5,0,5),(.3,(.004,.018,.07)),(.7,(.01,.06,.16)))
cloud=mul(ramp(noise(7,15,.62,1.6,21,1.5),(.47,K),(.68,I)),ramp(noise(2.2,4,.5,1.2,31),(.36,K),(.60,I)))
wisps=ramp(noise(26,12,.66,2.2,44,2.2),(.52,K),(.80,(.55,.55,.55))); mx=nd('ShaderNodeMath',operation='MAXIMUM'); t.links.new(cloud,mx.inputs[0]); t.links.new(mul(wisps,ramp(noise(3.1,3,.5,.5,61),(.42,K),(.6,I))),mx.inputs[1]); cloud=mx.outputs[0]
white=nd('ShaderNodeRGB'); white.outputs[0].default_value=(.86,.88,.90,1); t.links.new(mix(cloud,mix(land,sea,ground),white.outputs[0]),b.inputs['Base Color']); t.links.new(ramp(land,(0,(.32,)*3),(1,(.9,)*3)),b.inputs['Roughness'])
bp=nd('ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=9; t.links.new(cloud,bp.inputs['Height']); t.links.new(bp.outputs[0],b.inputs['Normal'])
# the air: a thin blue shell, brightest where we look along it, none where it is night
bpy.ops.mesh.primitive_uv_sphere_add(segments=512,ring_count=256,radius=ER*1.017,location=EC); o=bpy.context.object; o.data.shade_smooth(); am=bpy.data.materials.new('air'); am.use_nodes=True; t=am.node_tree; t.nodes.clear(); o.data.materials.append(am); o.visible_shadow=False
# depth of air on the line of sight, from how near it passes to the ground
geo=nd('ShaderNodeNewGeometry'); d=nd('ShaderNodeVectorMath',operation='DOT_PRODUCT'); t.links.new(geo.outputs['Normal'],d.inputs[0]); t.links.new(geo.outputs['Incoming'],d.inputs[1]); ab=nd('ShaderNodeMath',operation='ABSOLUTE'); t.links.new(d.outputs['Value'],ab.inputs[0])
edge=math.sqrt(1-1/1.017**2); depth=ramp(ab.outputs[0],(0,K),(edge*.45,(.05,)*3),(edge*.8,(.32,)*3),(edge*.99,(.95,)*3),(edge*1.25,(.5,)*3),(edge*2.0,(.2,)*3),(edge*4,(.05,)*3))
dn=nd('ShaderNodeVectorMath',operation='DOT_PRODUCT'); t.links.new(geo.outputs['Normal'],dn.inputs[0]); dn.inputs[1].default_value=-SUN; day=ramp(dn.outputs['Value'],(0,K),(.4,I))
fr=nd('ShaderNodeMath',operation='SUBTRACT'); fr.inputs[0].default_value=1; t.links.new(geo.outputs['Backfacing'],fr.inputs[1])
em_=nd('ShaderNodeEmission'); t.links.new(ramp(ab.outputs[0],(0,(.10,.30,1)),(edge,(.42,.70,1)),(edge*2,(.16,.42,1))),em_.inputs[0]); em_.inputs[1].default_value=1.7; tr=nd('ShaderNodeBsdfTransparent'); ms=nd('ShaderNodeMixShader'); t.links.new(mul(mul(depth,day),fr.outputs[0]),ms.inputs[0]); t.links.new(tr.outputs[0],ms.inputs[1]); t.links.new(em_.outputs[0],ms.inputs[2]); ou=nd('ShaderNodeOutputMaterial'); t.links.new(ms.outputs[0],ou.inputs[0])
# ---- the ship, built along x, then turned and put in its place
hull=mat('hull',(.68,.67,.64),.42,.15,vary=.08,scale=.25); plate=mat('plate',(.40,.41,.43),.45,.5,vary=.15,scale=.4); gold=mat('gold',(.80,.47,.16),.28,1); black=mat('black',(.02,.022,.026),.35,.4); truss=mat('truss',(.33,.33,.34),.5,.7); blue=mat('panel',(.03,.075,.24),.2,.3,coat=1); lamp=mat('lamp',(1,.8,.5),emit=(1,.72,.38),strength=4); weld=mat('weld',(1,1,1),emit=(.75,.88,1),strength=60); amber=mat('amber',(1,.5,.1),emit=(1,.42,.08),strength=20)
was=set(bpy.data.objects)
def along(pro,m,n=64,y=0,z=0):
    """a turned shape on the x axis: (radius, x) pairs"""
    o=lathe(0,0,pro,m,n); o.rotation_euler=(0,math.pi/2,0); o.location=(0,y,z); return o
def bar(a_,b_,r,m,n=8):
    a_,b_=Vector(a_),Vector(b_); o=lathe(0,0,[(r,0),(r,(b_-a_).length)],m,n); o.rotation_mode='QUATERNION'; o.rotation_quaternion=(b_-a_).to_track_quat('Z','Y'); o.location=a_; return o
# the bow: decks behind a glass dome with a garden in it
along([(12,54),(13,58),(13,109),(14.2,110),(14.2,113),(13,114)],hull,96); along([(14.25,111),(14.45,111.3),(14.45,111.9),(14.25,112.2)],gold,96)
gl=mat('glass',(.80,.92,1),.04,trans=.9,coat=1); green=mat('green',(.10,.26,.06),.9,vary=.5,scale=.5); glow=mat('glow',(1,.8,.5),emit=(1,.78,.46),strength=2.4)
along([(12.9*math.cos(u),114+15*math.sin(u)) for u in np.linspace(0,1.5,20)],gl,96); along([(12.4,113.9),(12.4,114.4)],glow,64)
for k in range(12):
    a_=2*math.pi*k/12; q_=[(114+15.1*math.sin(u),13.0*math.cos(u)*math.cos(a_),13.0*math.cos(u)*math.sin(a_)) for u in np.linspace(0,1.45,9)]
    for a1,b1 in zip(q_,q_[1:]): bar(a1,b1,.17,truss,6)
for u in (.42,.85): along([(13.0*math.cos(u),114+15.1*math.sin(u)-.16),(13.25*math.cos(u),114+15.1*math.sin(u)),(13.0*math.cos(u),114+15.1*math.sin(u)+.16)],truss,96)
for k in range(70):
    a_,q_=R.uniform(0,6.28),11*math.sqrt(R.random()); h_=R.uniform(1,5)*(1-q_/14); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=R.uniform(.9,1.9),location=(114.8+h_,q_*math.cos(a_),q_*math.sin(a_))); bpy.context.object.data.materials.append(green)
for x_ in (60,72,84,96): along([(13.15,x_),(13.3,x_+.3),(13.3,x_+1.2),(13.15,x_+1.5)],plate,96)
for x0,x1 in ((62.5,71),(74.5,83),(86.5,95),(98.5,107)):
    for k in range(5):
        for i in range(int((x1-x0)/.9)):
            if R.random()<.8: a_=-1.05+k*.27; box(x0+i*.9,-13.02*math.cos(a_)*1,13.02*math.sin(a_)+2,.5,.12,.34,lamp,0)
# the spine: a square truss with tanks strung along it
S0,S1,B=-120,54,5
for y_ in (-B,B):
    for z_ in (-B,B): bar((S0,y_,z_),(S1,y_,z_),.55,truss)
for i in range(18):
    x0=S0+i*(S1-S0)/18; x1=x0+(S1-S0)/18
    for a_,b_ in (((x0,-B,-B),(x1,-B,B)),((x0,B,-B),(x1,B,B)),((x0,-B,B),(x1,B,B)),((x0,-B,-B),(x1,B,-B)),((x0,-B,-B),(x0,-B,B)),((x0,-B,B),(x0,B,B)),((x0,B,-B),(x0,B,B))): bar(a_,b_,.28,truss,6)
along([(1.6,S0),(1.6,S1)],plate,24)
for i in range(4):
    for s in range(4):
        a_=math.pi/4+s*math.pi/2; X=-108+i*21; L=16; r_=5.4; along([(.6,X),(3,X+.6),(4.8,X+2.2),(r_,X+4.4),(r_,X+L-4.4),(4.8,X+L-2.2),(3,X+L-.6),(.6,X+L)],hull if (i+s)%3 else gold,40,11.2*math.cos(a_),11.2*math.sin(a_))
# the ring people will live in: three quarters skinned, the rest still ribs
RR,RX,TW=62,18,8.0; NS=72; OPEN=range(47,63)
def seg(i,j,r0,r1,x0,x1,m,trim=0):
    a0,a1=2*math.pi*(i+trim)/NS,2*math.pi*(j-trim)/NS; k=max(2,(j-i)*3); v_=[];f_=[]
    for n_ in range(k+1):
        a_=a0+(a1-a0)*n_/k
        for r_,x_ in ((r0,x0),(r1,x0),(r1,x1),(r0,x1)): v_.append((x_,r_*math.cos(a_),r_*math.sin(a_)))
    for n_ in range(k): f_+=[(n_*4+q_,n_*4+(q_+1)%4,n_*4+4+(q_+1)%4,n_*4+4+q_) for q_ in range(4)]
    f_+=[(3,2,1,0),(k*4,k*4+1,k*4+2,k*4+3)]; return obj('seg',v_,f_,m,bevel=.35,seg=2)
for i in range(NS):
    if i in OPEN:
        seg(i,i+1,RR-5.4,RR-5.0,RX-TW,RX-TW+.7,truss); seg(i,i+1,RR-5.4,RR-5.0,RX+TW-.7,RX+TW,truss); seg(i,i+1,RR+4.6,RR+5.0,RX-TW,RX-TW+.7,truss); seg(i,i+1,RR+4.6,RR+5.0,RX+TW-.7,RX+TW,truss)
        a_=2*math.pi*(i+.5)/NS; P=lambda r_,x_: (x_,r_*math.cos(a_),r_*math.sin(a_))
        for u_,v_ in ((P(RR-5.2,RX-TW),P(RR+4.8,RX-TW)),(P(RR+4.8,RX-TW),P(RR+4.8,RX+TW)),(P(RR+4.8,RX+TW),P(RR-5.2,RX+TW)),(P(RR-5.2,RX+TW),P(RR-5.2,RX-TW))): bar(u_,v_,.34,gold if i%2 else truss,6)
        if i%3==0 and i>50: seg(i,i+1,RR-5.2,RR+4.8,RX-TW+1,RX-TW+1.6,hull,.06)
    else:
        seg(i,i+1,RR-5,RR+5,RX-TW,RX+TW,hull if i%6 else plate,.03); seg(i,i+1,RR+5,RR+5.5,RX-TW*.55,RX+TW*.55,black if i%2 else plate,.08)
        for s in (-1,1):
            for k in range(4):
                for lv in (-2.4,0,2.4):
                    if R.random()<.82: a_=2*math.pi*(i+.14+k*.24)/NS; q_=box(0,0,0,.14,.85,.5,lamp,0); q_.matrix_world=Matrix.Translation((RX+s*(TW+.03),(RR+lv)*math.cos(a_),(RR+lv)*math.sin(a_)))@Matrix.Rotation(a_+math.pi/2,4,'X')
for k in range(6):
    a_=2*math.pi*(k+.25)/6; c_,s_=math.cos(a_),math.sin(a_); bar((RX,9*c_,9*s_),(RX,(RR-5)*c_,(RR-5)*s_),1.7,hull,24)
    for d_ in (-4.6,4.6): bar((RX+d_*.4,10*c_,10*s_),(RX+d_,(RR-5)*c_,(RR-5)*s_),.32,truss,8)
along([(8,RX-12),(10.5,RX-10),(10.5,RX+10),(8,RX+12)],plate,64); along([(10.6,RX-3),(10.9,RX-2.6),(10.9,RX+2.6),(10.6,RX+3)],gold,64)
# radiators and engines
for s in (-1,1):
    for k in range(5): box(-104+k*17,0,s*31-14,14.5,.35,28,blue,.1); box(-104+k*17,-.25,s*31-14,.5,.3,28,gold,0); bar((-104+k*17,0,s*5),(-104+k*17,0,s*17),.4,truss)
along([(13,-134),(14,-132),(14,-122),(9,-118)],plate,80)
for k in range(5):
    a_=2*math.pi*k/5+.3; y_,z_=(8.2*math.cos(a_),8.2*math.sin(a_)); along([(6.1,-156),(5.6,-151),(4.5,-144),(2.7,-138),(1.7,-135),(2.4,-133)],black,48,y_,z_); along([(5.75,-155.6),(5.2,-150.5),(4.1,-144)],gold,48,y_,z_)
# those at work on it: tugs with lights, a bright point where something is being joined
for k in range(9):
    a_=2*math.pi*(R.uniform(47,64))/NS; r_=RR+R.uniform(9,20); x_,y_,z_=RX+R.uniform(-16,16),r_*math.cos(a_),r_*math.sin(a_); box(x_,y_,z_,3.4,2.0,1.8,hull,.4); box(x_+1.75,y_,z_+.5,.1,1.4,.7,lamp,0); box(x_-1.9,y_,z_+.6,.4,.4,.4,amber,0)
for i in (49,53,58): a_=2*math.pi*i/NS; bpy.ops.mesh.primitive_uv_sphere_add(radius=.55,location=(RX-TW,(RR+4.8)*math.cos(a_),(RR+4.8)*math.sin(a_))); bpy.context.object.data.materials.append(weld)
bpy.context.view_layer.update(); PLACE=Matrix.Translation((8,250,96) if not tall else (0,400,190))@Matrix.Rotation(math.radians(-37),4,'Z')@Matrix.Rotation(math.radians(-11),4,'Y')@Matrix.Rotation(math.radians(8),4,'X')@Matrix.Scale(.88,4)
for o in set(bpy.data.objects)-was: o.matrix_world=PLACE@o.matrix_world
# ---- the room: the half-round window of the library, grown to thirty metres, and a dark floor that gives it back
WR=27.0; steel=mat('steel',(.055,.056,.06),.38,.7); floor=mat('floor',(.035,.037,.042),.13,bump=.004,scale=.7,vary=.15); inlay=mat('inlay',(.35,.24,.13),.3,.8)
def arc(r0,r1,y0,y1,m,n=96,a0=0,a1=math.pi):
    v_=[];f_=[]
    for i in range(n+1):
        a_=a0+(a1-a0)*i/n
        for r_,y_ in ((r0,y0),(r1,y0),(r1,y1),(r0,y1)): v_.append((r_*math.cos(a_),y_,r_*math.sin(a_)))
    for i in range(n): f_+=[(i*4+k,i*4+(k+1)%4,i*4+4+(k+1)%4,i*4+4+k) for k in range(4)]
    return obj('arc',v_,f_,m,bevel=.03)
arc(WR,WR+90,-.6,1.4,steel); arc(WR-.45,WR,-1.0,1.0,steel); arc(WR-.5,WR-.42,-1.05,-.95,inlay)
box(0,-60,-.4,300,122,.4,floor,0); box(0,-.4,0,2*WR,.5,.32,steel,.04); box(0,-.7,0,2*WR,.05,.06,mat('strip',(1,.7,.4),emit=(1,.62,.30),strength=5),0)
for k in range(1,8): a_=math.pi*k/8; o=box(0,0,.002,.10,46,.006,inlay,0); d_=Vector((math.cos(a_),-math.sin(a_),0)); o.location=d_*23+Vector((0,-1,.002)); o.rotation_euler[2]=math.atan2(-d_.x,d_.y)
for r_ in (9,18): o=arc(r_,r_+.12,0,.006,inlay); o.rotation_euler[0]=math.pi/2; o.location=(0,-1,.004)
def panel(x,y,z,look,w_,h_,power,col):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=w_; l.size_y=h_; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); o.location=(x,y,z); o.rotation_euler=(Vector(look)-Vector((x,y,z))).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); o.visible_glossy=False; o.visible_camera=False
panel(-16,-30,15,(0,-9,1),10,6,2600,(1,.80,.60)); panel(4,-1.5,9,(0,-14,0),40,10,1500,(.45,.66,1))  # a warm room behind them; the Earth in front
# ---- who: at the glass, and coming to it
ANON=[i for i,p_ in enumerate(lib()[0]) if not p_['who'] and not p_['extra'] and not any(k in p_['name'] for k in ('briefcase','cap','puffer','scarf, coffee'))]
named=list(range(12,41)); R.shuffle(named); occ=[]
def put(x,y,h,clip): occ.append((x,y)); person(named.pop() if named and R.random()<.7 else R.choice(ANON),x,y,h,clip,R.choice([0,13,27,38]),R.randrange(14),R.uniform(.96,1.04),.005)
free=lambda x,y,r: all(math.hypot(x-a_,y-b_)>r for a_,b_ in occ)
n=0
while n<15:  # small groups along the window
    x,y=R.uniform(-19,17),R.uniform(-8.5,-2.4)
    if not free(x,y,2.3): continue
    n+=1; k=R.choice([1,2,2,3,3])
    for i in range(k): X,Y=x+(i-(k-1)/2)*.72,y+R.uniform(-.25,.25); put(X,Y,math.pi+R.uniform(-.25,.25)+(0 if R.random()<.7 else (1.2 if i==0 else -1.2)),R.choice(['stand','stand','talk']))
for x,y in ((-6.5,-14),(-5.6,-13.7),(5.8,-12.5),(9.5,-15.5),(10.3,-15.2),(-13,-12)): put(x,y,math.pi+R.uniform(-.2,.2),'walk')
if tall: c=camera((0,-27,1.9),(0,0,1.9),17); c.data.sensor_fit='VERTICAL'; c.data.shift_y=.26
else: c=camera((0,-25,1.9),(0,0,1.9),20); c.data.shift_x=-.155; c.data.shift_y=.25
c.data.clip_end=60000
bpy.ops.render.render(write_still=True)
