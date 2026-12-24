"""The end of About: the campus's rotunda at the size of an idea. A dome that floats on a line of daylight, one shaft of sun, and people in it."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]
sc=start(W,H,N,os.path.abspath(OUT)); R=random.Random(11); tall=H>W; sc.cycles.volume_bounces=1; sc.cycles.max_bounces=10; sc.cycles.diffuse_bounces=6; sc.cycles.sample_clamp_indirect=4
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.9
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.42,.60,1,1); bg.inputs[1].default_value=4.2
RAD,DRUM,RISE,EYE=40.0,15.0,27.0,6.2  # the room, its wall, its dome, the opening
POOL=(-7.5,-3.0)                       # where the sun lands
top=DRUM+1+RISE*math.sqrt(1-(EYE/RAD)**2)
sun=bpy.data.lights.new('s','SUN'); sun.energy=60; sun.color=(1,.79,.56); sun.angle=.006; so=bpy.data.objects.new('s',sun); so.rotation_euler=Vector((POOL[0],POOL[1],-top)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(so)
stone=mat('stone',(.46,.44,.42),.78,bump=.05,scale=.5,vary=.05); floor=mat('floor',(.13,.125,.12),.16,bump=.006,scale=1,vary=.12); inlay=mat('inlay',(.27,.25,.23),.2,vary=.08,scale=3); bronze=mat('bronze',(.45,.28,.14),.35,1)
# ---- the dome: coffers in rows, each stepped twice, up to the opening
C,ROWS,P=44,7,20; last=math.acos(EYE/RAD); nu,nv=C*P,ROWS*P+24; v=[]; f=[]
def step(a): return 0 if a<.14 or a>.86 else (.5 if a<.24 or a>.76 else 1)
for j in range(nv+1):
    k=j/(ROWS*P); phi=last*(1-(1-min(k,nv/(ROWS*P))/(nv/(ROWS*P)))**1.15)
    for i in range(nu):
        a=2*math.pi*(i+.5)/nu; d=1.15*min(step((i%P)/P),step((j%P)/P)) if j<ROWS*P else 0; q=1+d/RAD
        v.append((RAD*math.cos(phi)*q*math.cos(a),RAD*math.cos(phi)*q*math.sin(a),DRUM+1+RISE*math.sin(phi)*q))
for j in range(nv):
    for i in range(nu): f.append((j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+(i+1)%nu,(j+1)*nu+i))
obj('dome',v,f,stone)
def ring(pro,m,n=220):
    v=[(r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z) for r,z in pro for i in range(n)]; f=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(pro)-1) for i in range(n)]; o=obj('ring',v,f,m); o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=.5); return o
ring([(EYE,top),(EYE,top+1.6),(EYE+4,top+1.6)],stone); ring([(EYE+.02,top-.1),(EYE-.12,top-.1),(EYE-.12,top+.25),(EYE+.02,top+.25)],bronze)
# ---- the wall, and the campus's columns standing in front of it
ring([(RAD+1.5,-1),(RAD+1.5,DRUM-3)],stone); ring([(RAD+1.6,DRUM-3),(35.4,DRUM-3),(35.4,DRUM-2.1),(35.2,DRUM-2.05),(35.2,DRUM-.8),(34.7,DRUM-.6),(34.6,DRUM-.1),(35.4,DRUM),(RAD+4,DRUM)],stone)
def column(x,y,r,h,m,flutes=20):
    n=flutes*8; zs=[0,.12,.3,.5,.7,.85,1]; v=[]; f=[]
    for z in zs:
        for i in range(n): a=2*math.pi*i/n; q=r*(1-.15*z**1.6)*(1-.075*abs(math.sin(a*flutes/2))**.7); v.append((q*math.cos(a),q*math.sin(a),.7+z*(h-1.7)))
    for j in range(len(zs)-1):
        for i in range(n): f.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    o=obj('col',v,f,m); o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=.5); o.location=(x,y,0)
    box(x,y,0,r*2.8,r*2.8,.28,m,.03,math.atan2(y,x)); lathe(x,y,[(r*1.34,.28),(r*1.38,.42),(r*1.2,.55),(r*1.08,.7)],m,48); lathe(x,y,[(r*.86,h-1.0),(r*.9,h-.9),(r*1.2,h-.42),(r*1.24,h-.36)],m,48); box(x,y,h-.36,r*2.6,r*2.6,.36,m,.03,math.atan2(y,x))
for i in range(32):
    a=2*math.pi*(i+.5)/32
    if math.sin(a)>-.93: column(36.9*math.cos(a),36.9*math.sin(a),1.02,DRUM-3,stone)
# ---- the floor: dark, polished, ringed
ring([(.01,0),(RAD+2,0)],floor)
for r in (7.5,15,24,32.5): ring([(r,.004),(r+.42,.004)],inlay)
for i in range(32): a=2*math.pi*(i+.5)/32; o=box(20*math.cos(a),20*math.sin(a),-.096,24.6,.16,.1,inlay,0,a)
# ---- a little dust in the air, so the light has a body
bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=RAD-.3,depth=top,location=(0,0,top/2+.02)); air=bpy.context.object; m=bpy.data.materials.new('air'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); s=t.nodes.new('ShaderNodeVolumeScatter'); s.inputs['Density'].default_value=.0022 if tall else .0032; s.inputs['Anisotropy'].default_value=.25; s.inputs['Color'].default_value=(1,.97,.93,1); t.links.new(s.outputs[0],o.inputs['Volume']); air.data.materials.append(m)
# ---- who: most in the light, some still on their way
ANON=[i for i,p in enumerate(lib()[0]) if not p['who'] and not p['extra'] and not any(k in p['name'] for k in ('briefcase','cap','puffer','scarf, coffee'))]
named=list(range(12,41)); R.shuffle(named); occ=[]
def put(x,y,h,clip): occ.append((x,y)); person(named.pop() if named and R.random()<.55 else R.choice(ANON),x,y,h,clip,R.choice([0,13,27,38]),R.randrange(14),R.uniform(.96,1.04),.005)
face=lambda x,y,X,Y: math.atan2(X-x,-(Y-y))
free=lambda x,y,r: all(math.hypot(x-a,y-b)>r for a,b in occ)
n=0
while n<13:
    a,q=R.uniform(0,6.28),EYE*.86*math.sqrt(R.random()); x,y=POOL[0]+q*math.cos(a),POOL[1]+q*math.sin(a)
    if not free(x,y,1.9): continue
    k=R.choice([2,3,3]); b=R.uniform(0,6.28); n+=1
    for i in range(k): c=b+2*math.pi*i/k; px,py=x+.55*math.cos(c),y+.55*math.sin(c); put(px,py,face(px,py,x,y)+R.uniform(-.2,.2),R.choice(['talk','stand']))
n=0
while n<30:
    a,q=R.uniform(0,6.28),R.uniform(8.5,25); x,y=POOL[0]+q*math.cos(a),POOL[1]+q*math.sin(a)
    if math.hypot(x,y)>31 or y<-26 or not free(x,y,1.5): continue
    h=face(x,y,*POOL)+R.uniform(-.2,.2); put(x,y,h,'walk'); n+=1
    if R.random()<.45: put(x+.75*math.cos(h),y+.75*math.sin(h),h+.1,'walk')
for x,y in ([(-3.2,-27.6),(-2.3,-27.2),(-11.5,-25.6)] if not tall else [(-2.6,-26),(-1.7,-25.6),(2.6,-24.5)]): put(x,y,face(x,y,*POOL),'walk')
if not tall: c=camera((0,-38.6,2.9),(0,0,2.9),19.5); c.data.shift_x=-.155; c.data.shift_y=.245
else: c=camera((-3,-38.6,2.9),(-3,0,2.9),17); c.data.sensor_fit='VERTICAL'; c.data.shift_y=.13; sc.view_settings.exposure=.6  # the words stand on the dome, not on the opening
for q in list(bpy.data.objects):  # what stands behind the camera must not stand in front of it
    if q.name.startswith('col') and q.location.y<-33: q.visible_camera=False
bpy.ops.render.render(write_still=True)
