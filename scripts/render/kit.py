import os, bpy, json, math, numpy as np, random
from mathutils import Vector, Matrix
S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','')
def start(w,h,samples,out,pct=100):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use = d.type=='METAL'
    c=sc.cycles; c.device='GPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.max_bounces=8; c.sample_clamp_indirect=6; c.use_light_tree=True
    sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.resolution_percentage=pct; sc.render.filepath=out; sc.render.image_settings.file_format='PNG'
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
def person(vi,x,y,heading,clip,frame,wear=0,scale=1,z=0):
    """heading 0 faces the camera (-Y)"""
    h,d=lib(); p=h[vi]; get=lambda k:d[k[0]:k[0]+k[1]]
    ps=p['poses'][f'{clip}{frame}']; pos=get(ps['pos']).reshape(-1,3); rest=get(p['rest']).reshape(-1,3); part=get(p['part']).astype(int); tone=get(p['tone']); tri=get(p['tri']).astype(int).reshape(-1,3)
    cols=np.array(p['wears'][wear%len(p['wears'])]).reshape(8,3); c=cols[part]*tone[:,None]**.8; who=p['who']; H=p['height']; k=H/1.78; G=1.24
    fh=lambda q:p['headY']+(.872*H+q*.228*k-p['headY'])*G
    if who and who['beard']:
        hh=(rest[:,1]-fh(0))/(.228*k*G); front=np.clip((rest[:,2]/k/G+.012)/.03,0,1); w=np.clip((.36-hh)/.08,0,1)*np.clip((hh+.06)/.06,0,1)*front*(part==0)*min(1,who['beard'])*.8; c=c*(1-w[:,None])+cols[1]*w[:,None]
    to=lambda a:np.column_stack([a[:,0],-a[:,2],a[:,1]])
    me=bpy.data.meshes.new('person'); me.from_pydata(to(pos).tolist(),[],tri.tolist())
    sl=[mat('skin',(1,1,1),.48,attr=True,sss=.12),mat('hair',(1,1,1),.42,attr=True,sheen=.2),mat('cloth',(1,1,1),.82,attr=True,sheen=.35,bump=.12,scale=260),mat('leather',(1,1,1),.35,attr=True)]
    for m in sl: me.materials.append(m)
    which=np.array([0,1,2,2,2,3,3,2])[part[tri[:,0]]]; me.polygons.foreach_set('material_index',which.astype(np.int32))
    a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.column_stack([np.clip(c,0,1),np.ones(len(c))]).astype(np.float32).ravel())
    import bmesh; b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=.0004); b.to_mesh(me); b.free(); me.shade_smooth()
    o=bpy.data.objects.new('person',me); bpy.context.collection.objects.link(o)
    s=o.modifiers.new('s','SUBSURF'); s.levels=0; s.render_levels=1
    # a face
    M=np.array(ps['head']).reshape(3,4); at=lambda q:M[:,:3]@np.array(q)+M[:,3]; fv=[];ff=[];fm=[]
    def blob(c0,r,mi,n=8):
        base=len(fv)
        for i in range(n+1):
            for j in range(n):
                u=math.pi*i/n;w=2*math.pi*j/n; q=at((c0[0]+r[0]*math.sin(u)*math.cos(w),c0[1]+r[1]*math.cos(u),c0[2]+r[2]*math.sin(u)*math.sin(w))); fv.append((q[0],-q[2],q[1]))
        for i in range(n):
            for j in range(n): ff.append((base+i*n+j,base+i*n+(j+1)%n,base+(i+1)*n+(j+1)%n,base+(i+1)*n+j)); fm.append(mi)
    K=k*G; zf=.083*K
    if vi!=99:
        for sg in (1,-1):
            blob((sg*.030*K,fh(.50),zf-.002),(.0085*K,.011*K,.008*K),0)
            blob((sg*.031*K,fh(.645),zf+.001),(.017*K,.0035*K,.007*K),1)
        if who and who['glasses']:
            for sg in (1,-1):
                for t in range(18):
                    w=2*math.pi*t/18; blob((sg*.033*K+.022*K*math.cos(w),fh(.5)+.019*K*math.sin(w),zf+.012*K),(.0045*K,)*3,0,5)
        fmsh=obj('face',fv,ff,mat('eye',(.012,.01,.01),.15)); fmsh.data.materials.append(mat('brow%d'%vi if who else 'brow%d_%d'%(vi,wear%14),tuple(cols[1]*.7),.7)); fmsh.data.polygons.foreach_set('material_index',np.array(fm,np.int32)); fmsh.data.shade_smooth(); fmsh.parent=o
    o.location=(x,y,z); o.rotation_euler[2]=heading; o.scale=(scale,)*3; return o
def leaves(name,n,shape,size,col,seed=0):
    r=np.random.default_rng(seed); v=[];f=[]
    for i in range(n):
        p=np.array(shape(r)); d=r.normal(size=3); d/=np.linalg.norm(d); u=np.cross(d,r.normal(size=3)); u/=np.linalg.norm(u); w=np.cross(d,u); s=size*r.uniform(.6,1.3); b=len(v)
        v+=[tuple(p),tuple(p+u*s*.5+w*s*.22+d*s*.06),tuple(p+u*s),tuple(p+u*s*.5-w*s*.22+d*s*.06)]; f+=[(b,b+1,b+2),(b,b+2,b+3)]
    m=mat(name+'m',col,.5,vary=.45,scale=3,sss=0); return obj(name,v,f,m)
