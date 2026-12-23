# Light in a stone window reveal, two layers (dusk sky, lamp in the room), unwrapped: sill, soffit, left jamb, right jamb.
import bpy, numpy as np, math, os
OUT=os.path.dirname(os.path.abspath(__file__))
W,H=64,128
def scene(depth):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=1500; s.cycles.use_denoising=False; s.cycles.max_bounces=8; s.cycles.diffuse_bounces=6
    try:
        p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
        for d in p.devices: d.use=True
        s.cycles.device='GPU'
    except Exception as e: print(e)
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    im=bpy.data.images.new('sky',256,128,float_buffer=True); im.colorspace_settings.name='Non-Color'
    v,u=np.mgrid[0:128,0:256]; el=(v+.5)/128*math.pi-math.pi/2; az=(u+.5)/256*2*math.pi-math.pi
    dx,dy=-np.cos(el)*np.cos(az),np.cos(el)*np.sin(az)   # blender equirect
    dz=np.sin(el)
    west=np.array([-0.86,-0.5]); c=(dx*west[0]+dy*west[1])/np.maximum(np.cos(el),1e-3)
    glow=np.exp(-(1-c)*2.2)*np.exp(-np.maximum(el,0)/.42)
    L=np.where(dz>0,.55+.35*np.sqrt(np.clip(dz,0,1))+1.9*glow,.10+.12*glow)
    px=np.ones((128,256,4),np.float32); px[...,:3]=L[...,None]; im.pixels.foreach_set(px.ravel())
    n=w.node_tree.nodes; env=n.new('ShaderNodeTexEnvironment'); env.image=im; w.node_tree.links.new(env.outputs[0],n['Background'].inputs[0])
    def mat(name,col):
        m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear()
        o=t.nodes.new('ShaderNodeOutputMaterial'); d=t.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(*col,1); t.links.new(d.outputs[0],o.inputs[0]); return m
    stone=mat('stone',(.56,.55,.53)); black=mat('black',(.02,.02,.02))
    a=4/3
    def quad(name,pts,m,flip=False):
        me=bpy.data.meshes.new(name); me.from_pydata(pts,[],[(3,2,1,0) if flip else (0,1,2,3)]); ob=bpy.data.objects.new(name,me); s.collection.objects.link(ob)
        l=me.uv_layers.new()
        cs=[(0,0),(1,0),(1,1),(0,1)]
        for i,c in enumerate(cs[::-1] if flip else cs): l.data[i].uv=c
        me.materials.append(m); return ob
    d=depth; b=2.5
    surf={ # u: front to glass; v along
     'sill':quad('sill',[(0,0,0),(0,d,0),(1,d,0),(1,0,0)],stone,True),
     'soffit':quad('soffit',[(0,0,a),(0,d,a),(1,d,a),(1,0,a)],stone),
     'left':quad('left',[(0,0,0),(0,d,0),(0,d,a),(0,0,a)],stone),
     'right':quad('right',[(1,0,0),(1,d,0),(1,d,a),(1,0,a)],stone,True)}
    quad('fl',[(-b,0,-b),(0,0,-b),(0,0,a+b),(-b,0,a+b)],stone); quad('fr',[(1,0,-b),(1+b,0,-b),(1+b,0,a+b),(1,0,a+b)],stone)
    quad('fb',[(0,0,-b),(1,0,-b),(1,0,0),(0,0,0)],stone); quad('ft',[(0,0,a),(1,0,a),(1,0,a+b),(0,0,a+b)],stone)
    surf['face']=quad('face',[(3,-.02,3),(4,-.02,3),(4,-.02,4),(3,-.02,4)],stone)
    glass=quad('glass',[(0,d,0),(1,d,0),(1,d,a),(0,d,a)],black)
    quad('back',[(-b,d+.3,-b),(1+b,d+.3,-b),(1+b,d+.3,a+b),(-b,d+.3,a+b)],black)
    return s,w,surf,glass
def bake(s,ob):
    im=bpy.data.images.new('b',W,H,float_buffer=True); im.colorspace_settings.name='Non-Color'
    m=ob.data.materials[0].copy(); ob.data.materials[0]=m; t=m.node_tree; n=t.nodes.new('ShaderNodeTexImage'); n.image=im; t.nodes.active=n
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=0)
    a=np.empty(W*H*4,np.float32); im.pixels.foreach_get(a); return a.reshape(H,W,4)[...,0].copy()
res={}
for kind,d in (('small',.30),('grand',.20)):
    s,w,surf,glass=scene(d)
    for n,o in surf.items(): res[f'{kind}_{n}_sky']=bake(s,o)
    w.node_tree.nodes['Background'].inputs[1].default_value=0
    t=glass.data.materials[0].node_tree; e=t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0],[x for x in t.nodes if x.type=='OUTPUT_MATERIAL'][0].inputs[0])
    for n,o in surf.items(): res[f'{kind}_{n}_lamp']=bake(s,o)
np.savez(OUT+'/reveal.npz',**res)
for k,v in res.items(): print(k,v.mean().round(4),v[64,2].round(4),v[64,60].round(4),v[8].mean().round(4),v[120].mean().round(4))
