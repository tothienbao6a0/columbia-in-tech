# The light of the lobby on the pavement: 14 m along the wall, 6 m out from it.
import bpy, numpy as np, os
OUT=os.path.dirname(os.path.abspath(__file__)); W,H=256,128
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=3000; s.cycles.diffuse_bounces=4
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; s.cycles.device='GPU'
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0
def mat(col,em=0):
    m=bpy.data.materials.new('m'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial')
    d=t.nodes.new('ShaderNodeEmission' if em else 'ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(col,col,col,1)
    if em: d.inputs[1].default_value=em
    t.links.new(d.outputs[0],o.inputs[0]); return m
def quad(pts,m,flip=False):
    me=bpy.data.meshes.new('q'); me.from_pydata(pts,[],[(3,2,1,0) if flip else (0,1,2,3)]); ob=bpy.data.objects.new('q',me); s.collection.objects.link(ob); l=me.uv_layers.new()
    cs=[(0,0),(1,0),(1,1),(0,1)]
    for i,c in enumerate(cs[::-1] if flip else cs): l.data[i].uv=c
    me.materials.append(m); return ob
trav=mat(.62); black=mat(.02)
def box(x0,x1,y0,y1,z0,z1,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); o=bpy.context.object; o.scale=(x1-x0,y1-y0,z1-z0); o.data.materials.append(m)
quad([(-4,8,0),(4,8,0),(4,8,3),(-4,8,3)],trav); quad([(-4,0,0),(-4,8,0),(-4,8,3),(-4,0,3)],trav); quad([(4,0,0),(4,8,0),(4,8,3),(4,0,3)],trav)
quad([(-4,0.02,0),(4,0.02,0),(4,8,0),(-4,8,0)],mat(.45)); quad([(-4,0,3),(4,0,3),(4,8,3),(-4,8,3)],trav)
for y in (1.2,3.2,5.2,7.2): box(-3.4,3.4,y-.18,y+.18,2.95,2.98,mat(1,2.2))
box(-.3,.3,6.6,6.7,2.0,2.7,mat(1,75)) # and one low light at the far end, which throws the shape of the doorway
for x in (-1.95,-1.12,1.12,1.95): box(x-.05,x+.05,-.06,.06,0,3,black)
box(-4,4,-.06,.06,2.37,2.47,black); box(-12,-1.95,-.02,.3,0,8,black); box(1.95,12,-.02,.3,0,8,black); box(-12,12,-.02,.3,3,8,black)
g=quad([(-7,0,0),(7,0,0),(7,-6,0),(-7,-6,0)],mat(.5),True)
im=bpy.data.images.new('b',W,H,float_buffer=True); im.colorspace_settings.name='Non-Color'; t=g.data.materials[0].node_tree; n=t.nodes.new('ShaderNodeTexImage'); n.image=im; t.nodes.active=n
bpy.context.view_layer.update(); print('pool normal',g.data.polygons[0].normal)
bpy.ops.object.select_all(action='DESELECT'); g.select_set(True); bpy.context.view_layer.objects.active=g
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=0)
a=np.empty(W*H*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(H,W,4)[...,0]; np.save(OUT+'/pool.npy',a); print('pool',a.min(),a.max(),a[2,128],a[40,128],a[100,128])
