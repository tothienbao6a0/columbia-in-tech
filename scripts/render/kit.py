import os, re, bpy, json, math, numpy as np, random
from mathutils import Vector, Matrix
S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','')
def start(w,h,samples,out,pct=100):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use = d.type=='METAL'
    c=sc.cycles; c.device='GPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.max_bounces=8; c.sample_clamp_indirect=6; c.use_light_tree=True
    sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.resolution_percentage=pct; sc.render.filepath=out; sc.render.image_settings.file_format='JPEG' if out.endswith('.jpg') else 'PNG'; sc.render.image_settings.quality=95
    sc.view_settings.view_transform='AgX'; return sc
def mat(name,col,rough=.6,metal=0,emit=None,strength=0,bump=0,scale=20,vary=0,trans=0,coat=0,attr=False,sss=0,sheen=0):
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if trans: b.inputs['Transmission Weight'].default_value=trans
    if coat: b.inputs['Coat Weight'].default_value=coat
    if sheen: b.inputs['Sheen Weight'].default_value=sheen
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.03,.012,.007)
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=strength
    if attr: a=t.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; t.links.new(a.outputs[0],b.inputs['Base Color'])
    if bump or vary:
        g=t.nodes.new('ShaderNodeNewGeometry'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=6; t.links.new(g.outputs['Position'],n.inputs['Vector'])
        if bump: q=t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value=bump; q.inputs['Distance'].default_value=.02; t.links.new(n.outputs[0],q.inputs['Height']); t.links.new(q.outputs[0],b.inputs['Normal'])
        if vary:
            r=t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=.3; r.inputs[2].default_value=.7; r.inputs[3].default_value=1-vary; r.inputs[4].default_value=1+vary
            x=t.nodes.new('ShaderNodeVectorMath'); x.operation='SCALE'; x.inputs[0].default_value=col; t.links.new(n.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],x.inputs['Scale']); t.links.new(x.outputs[0],b.inputs['Base Color'])
    return m
def obj(name,v,f,m,smooth=False,bevel=0,seg=3):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m)
    if smooth: me.shade_smooth()
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=seg; b.limit_method='ANGLE'; me.shade_smooth()
    return o
def box(x,y,z,w,d,h,m,bevel=.01,turn=0,seg=3):
    """centre x,y; bottom z"""
    v=[(sx*w/2,sy*d/2,k*h) for k in (0,1) for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1))]
    o=obj('box',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,bevel=min(bevel,w/2.1,d/2.1,h/2.1) if bevel else 0,seg=seg); o.location=(x,y,z); o.rotation_euler[2]=turn; return o
def ball(x,y,z,r,m,seg=32,rings=16):
    """Made here and not by bpy.ops, which looks the whole scene over again at every call: the flight took ten minutes to set up."""
    import bmesh
    me=bpy.data.meshes.new('ball'); b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=seg,v_segments=rings,radius=r); b.to_mesh(me); b.free(); me.materials.append(m); me.shade_smooth(); o=bpy.data.objects.new('ball',me); o.location=(x,y,z); bpy.context.collection.objects.link(o); return o
def lathe(x,y,pro,m,n=32):
    v=[(r*math.cos(a),r*math.sin(a),z) for r,z in pro for a in [2*math.pi*i/n for i in range(n)]]; f=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(pro)-1) for i in range(n)]
    f+= [tuple(range(n))[::-1], tuple((len(pro)-1)*n+i for i in range(n))]
    o=obj('lathe',v,f,m); o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=.7); o.location=(x,y,0); return o
def light(x,y,z,power,col=(1,.62,.3),r=.04):
    l=bpy.data.lights.new('p','POINT'); l.energy=power; l.color=col; l.shadow_soft_size=r; o=bpy.data.objects.new('p',l); o.location=(x,y,z); bpy.context.collection.objects.link(o); return o
def camera(eye,look,lens,fstop=0,focus=None):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=eye; o.rotation_euler=(Vector(look)-Vector(eye)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; bpy.context.scene.camera=o; c.clip_end=5000
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=focus or (Vector(look)-Vector(eye)).length
    return o
def instance(o,x,y,z,s=1,turn=0):
    q=bpy.data.objects.new(o.name,o.data); q.location=(x,y,z); q.scale=(s,s,s) if not isinstance(s,tuple) else s; q.rotation_euler[2]=turn; bpy.context.collection.objects.link(q)
    for md in o.modifiers:
        if md.type=='BEVEL': n=q.modifiers.new('b','BEVEL'); n.width=md.width; n.segments=md.segments; n.limit_method='ANGLE'
    return q
_lib=None
def lib():
    global _lib
    if _lib is None: _lib=(json.load(open(S+'lib.json')),np.fromfile(S+'lib.bin','<f4'))
    return _lib
# ---- time: a film is one loop of LOOP seconds, and everything that moves is a function of the time in it that comes round to where it began
LOOP=12.0; FPS=24; POSES=48; TURNS={'stand':1,'talk':2,'sit':1,'wave':3}  # whole turns of each clip in a loop
moving=[]; life=random.Random(77)  # its own chance, so that nothing moves house when something learns to move
def always(f): moving.append(f); f(0.0); return f
def ease(a,b,x): x=min(1,max(0,(x-a)/(b-a))); return x*x*(3-2*x)
def waves(n=3,least=1,most=5):
    """a gentle unrest between -1 and 1 that repeats with the loop"""
    k=[(life.randint(least,most),life.uniform(0,6.283)) for _ in range(n)]; return lambda t: sum(math.sin(2*math.pi*a*t/LOOP+b) for a,b in k)/n
def between(rows,at):
    """a clip at a fraction of its frames, the last leading to the first"""
    i=math.floor(at); u=at-i; i%=POSES; return rows[i]*(1-u)+rows[(i+1)%POSES]*u
def person(vi,x,y,heading,clip,frame,wear=0,scale=1,z=0,going=None):
    """heading 0 faces the camera (-Y). `going(t)`, for whoever goes somewhere: x, y, heading, metres walked, how much of it is walking (0-1)"""
    h,d=lib(); p=h[vi]; get=lambda k:d[k[0]:k[0]+k[1]]
    rest=get(p['rest']).reshape(-1,3); part=get(p['part']).astype(int); tone=get(p['tone']); tri=get(p['tri']).astype(int).reshape(-1,3)
    # one point where the drawn figure has several: the same place at rest is the same place always
    _,keep,to_=np.unique(np.round(rest/.0004).astype(int),axis=0,return_index=True,return_inverse=True); to_=to_.ravel(); tri=to_[tri]; tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,2]!=tri[:,0])]
    clips={}
    for c_ in {clip,'walk','stand'} if going else {clip}: q=p['poses'][c_]; clips[c_]=(get(q['pos']).reshape(POSES,-1,3)[:,keep],np.array(q['head']).reshape(POSES,12))
    rest,part,tone=rest[keep],part[keep],tone[keep]
    cols=np.array(p['wears'][wear%len(p['wears'])]).reshape(8,3); c=cols[part]*tone[:,None]**.8; who=p['who']; H=p['height']; k=H/1.78; G=1.24
    fh=lambda q:p['headY']+(.872*H+q*.228*k-p['headY'])*G
    if who and who['beard']:
        hh=(rest[:,1]-fh(0))/(.228*k*G); front=np.clip((rest[:,2]/k/G+.012)/.03,0,1); w=np.clip((.36-hh)/.08,0,1)*np.clip((hh+.06)/.06,0,1)*front*(part==0)*min(1,who['beard'])*.8; c=c*(1-w[:,None])+cols[1]*w[:,None]
    to=lambda a:np.column_stack([a[:,0],-a[:,2],a[:,1]])
    me=bpy.data.meshes.new('person'); me.from_pydata(to(clips[clip][0][0]).tolist(),[],tri.tolist())
    sl=[mat('skin',(1,1,1),.48,attr=True,sss=.12),mat('hair',(1,1,1),.42,attr=True,sheen=.2),mat('cloth',(1,1,1),.82,attr=True,sheen=.35,bump=.12,scale=260),mat('leather',(1,1,1),.35,attr=True)]
    for m in sl: me.materials.append(m)
    which=np.array([0,1,2,2,2,3,3,2])[part[tri[:,0]]]; me.polygons.foreach_set('material_index',which.astype(np.int32))
    a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.column_stack([np.clip(c,0,1),np.ones(len(c))]).astype(np.float32).ravel()); me.shade_smooth()
    o=bpy.data.objects.new('person',me); bpy.context.collection.objects.link(o)
    s=o.modifiers.new('s','SUBSURF'); s.levels=0; s.render_levels=1
    # a face, in the head's own space
    fv=[];ff=[];fm=[]
    def blob(c0,r,mi,n=8):
        base=len(fv)
        for i in range(n+1):
            for j in range(n): u=math.pi*i/n;w=2*math.pi*j/n; fv.append((c0[0]+r[0]*math.sin(u)*math.cos(w),c0[1]+r[1]*math.cos(u),c0[2]+r[2]*math.sin(u)*math.sin(w)))
        for i in range(n):
            for j in range(n): ff.append((base+i*n+j,base+i*n+(j+1)%n,base+(i+1)*n+(j+1)%n,base+(i+1)*n+j)); fm.append(mi)
    K=k*G; zf=.083*K
    for sg in (1,-1):
        blob((sg*.030*K,fh(.50),zf-.002),(.0085*K,.011*K,.008*K),0)
        blob((sg*.031*K,fh(.645),zf+.001),(.017*K,.0035*K,.007*K),1)
    if who and who['glasses']:
        for sg in (1,-1):
            for t in range(18):
                w=2*math.pi*t/18; blob((sg*.033*K+.022*K*math.cos(w),fh(.5)+.019*K*math.sin(w),zf+.012*K),(.0045*K,)*3,0,5)
    face=obj('face',fv,ff,mat('eye',(.012,.01,.01),.15)); face.data.materials.append(mat('brow%d'%vi if who else 'brow%d_%d'%(vi,wear%14),tuple(cols[1]*.7),.7)); face.data.polygons.foreach_set('material_index',np.array(fm,np.int32)); face.data.shade_smooth(); face.parent=o
    o.location=(x,y,z); o.rotation_euler[2]=heading; o.scale=(scale,)*3
    turn=waves(2,1,3) if clip in ('stand','talk') and not going else None  # they turn a little to each other
    late=frame/POSES+life.random(); turns=TURNS.get(clip,1)
    def live(t):
        at=(t/LOOP*turns+late)*POSES; pos,head=(between(q,at) for q in clips[clip])
        if going:
            X,Y,o.rotation_euler[2],far,w=going(t); o.location=(X,Y,z)
            if w>0: at=(far/(p['stride']*scale)+late)*POSES; pos,head=(q*(1-w)+between(r,at)*w for q,r in zip((pos,head),clips['walk']))
        if turn: o.rotation_euler[2]=heading+.13*turn(t)
        me.vertices.foreach_set('co',to(pos).astype(np.float32).ravel()); me.update()
        M=head.reshape(3,4); face.matrix_local=Matrix((M[0],-M[2],M[1],(0,0,0,1)))
    always(live); return o
def errand(ax,ay,bx,by,start=0,wait=1.9):
    """there and back again in one loop: a stop at each end, and a turn on the spot"""
    D=math.hypot(bx-ax,by-ay); way=LOOP/2-wait; h0=math.atan2(bx-ax,-(by-ay)); turn=.8
    def go(t):
        t=(t+start)%LOOP; back=t>=LOOP/2; u=t-LOOP/2 if back else t; q=ease(0,1,(u-wait)/way)*.35+min(1,max(0,(u-wait)/way))*.65
        a,b=((bx,by),(ax,ay)) if back else ((ax,ay),(bx,by)); far=D*(q+(1 if back else 0))+.5*ease(wait-turn,wait,u)
        h=h0+(math.pi if back else 0)-math.pi*(1-ease(wait-turn,wait+.1,u)); w=ease(wait-turn,wait-turn+.3,u)*(1-ease(LOOP/2-.35,LOOP/2,u)); return (a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q,h,far,w)
    go.speed=D/way; return go
def across(x0,x1,y,start=0,k=0,times=1):
    """straight across, out of sight at both ends. One going takes `times` loops, so `times` of them are on the way at once: k is which"""
    D=x1-x0; h=math.pi/2 if D>0 else -math.pi/2
    def go(t): q=(((t+start)/LOOP)%1+k)/times; return (x0+D*q,y,h,abs(D)*q,1)
    go.speed=abs(D)/(LOOP*times); return go
def leaves_move(o,much=.02,sway=.03,top=3):
    """each leaf trembles about its stalk, and the whole crown leans a little with the wind"""
    me=o.data; n=len(me.vertices); v=np.empty(n*3,np.float32); me.vertices.foreach_get('co',v); v=v.reshape(-1,4,3); r=np.random.default_rng(3); m=len(v)
    ph=r.uniform(0,6.283,(m,1,1)); k=r.integers(2,6,(m,1,1)); d=r.normal(size=(m,1,3)); d/=np.linalg.norm(d,axis=2,keepdims=True); tip=np.array([0,.5,1,.5]).reshape(1,4,1); hi=np.clip(v[:,:,2:3]/top,0,1.3)**2; w1,w2=waves(2,1,3),waves(2,1,3)
    def live(t):
        gust=.65+.35*math.sin(2*math.pi*t/LOOP+1+0); q=v+d*tip*np.sin(2*math.pi*k*t/LOOP+ph)*much*gust+hi*sway*np.array([w1(t),w2(t)*.6,0]); me.vertices.foreach_set('co',q.astype(np.float32).ravel()); me.update()
    always(live); return o
def riding(make):
    """what `make` builds, in one hand: an empty that carries it"""
    was=set(bpy.data.objects); make(); e=bpy.data.objects.new('hand',None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects)-was-{e}:
        if o.parent is None: o.parent=e
    return e
def flicker(l,much=.22):
    e,w=l.data.energy,waves(4,5,29)
    def live(t): l.data.energy=e*(1+much*w(t))
    always(live)
def shoot(out,camera_at=None):
    """The picture, or with FRAMES=from:to:step in the environment those frames of the film, as out-0000.png. Frames already there are kept. `camera_at(frame)` for a film whose camera moves."""
    want=os.environ.get('FRAMES'); sc=bpy.context.scene; sc.render.use_persistent_data=True
    if not want: bpy.ops.render.render(write_still=True); return
    a,b,c=(int(q) for q in want.split(':'))
    for f in range(a,b,c):
        to=re.sub(r'\.(png|jpg)$',f'-{f:04d}.\\1',out)
        if os.path.exists(to): continue
        for g in moving: g(f/FPS%LOOP)
        if camera_at: camera_at(f)
        bpy.context.view_layer.update(); sc.render.filepath=os.path.abspath(to); bpy.ops.render.render(write_still=True)
def leaves(name,n,shape,size,col,seed=0):
    r=np.random.default_rng(seed); v=[];f=[]
    for i in range(n):
        p=np.array(shape(r)); d=r.normal(size=3); d/=np.linalg.norm(d); u=np.cross(d,r.normal(size=3)); u/=np.linalg.norm(u); w=np.cross(d,u); s=size*r.uniform(.6,1.3); b=len(v)
        v+=[tuple(p),tuple(p+u*s*.5+w*s*.22+d*s*.06),tuple(p+u*s),tuple(p+u*s*.5-w*s*.22+d*s*.06)]; f+=[(b,b+1,b+2),(b,b+2,b+3)]
    m=mat(name+'m',col,.5,vary=.45,scale=3,sss=0); return obj(name,v,f,m)
