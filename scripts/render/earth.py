"""The globe of the small scenes: America at dusk, both shores lit. Everything glows by its own arithmetic, so it needs few samples. The maps are earth_maps.py's. One unit is ten kilometres."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]
sc=start(W,H,N,os.path.abspath(OUT)); sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.cycles.max_bounces=2; sc.cycles.transparent_max_bounces=8
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.35
ER=637.1; at=lambda lat,lon,alt=0: Vector((math.cos(math.radians(lat))*math.sin(math.radians(lon)),-math.cos(math.radians(lat))*math.cos(math.radians(lon)),math.sin(math.radians(lat))))*(ER+alt/10)
SUN=at(9,155).normalized()  # to the sun: it has just gone from the plains, and is still on the Pacific
# ---- the shader's small words
def words_(t):
    L=t.links.new
    def put(x,i): 
        if isinstance(x,(int,float)): i.default_value=x
        elif isinstance(x,tuple): i.default_value=(*x,1) if len(i.default_value)==4 else x
        else: L(x,i)
    def nd(k,**kw):
        n=t.nodes.new(k)
        for a,b in kw.items(): setattr(n,a,b)
        return n
    def m(op,a,b=0,clamp=False): n=nd('ShaderNodeMath',operation=op,use_clamp=clamp); put(a,n.inputs[0]); put(b,n.inputs[1]); return n.outputs[0]
    def ss(x,a,b,lo=0,hi=1): n=nd('ShaderNodeMapRange'); n.interpolation_type='SMOOTHSTEP'; put(x,n.inputs[0]); put(a,n.inputs[1]); put(b,n.inputs[2]); put(lo,n.inputs[3]); put(hi,n.inputs[4]); return n.outputs[0]
    def mix(f,a,b,how='MIX'): n=nd('ShaderNodeMix',data_type='RGBA',blend_type=how); put(f,n.inputs[0]); put(a,n.inputs[6]); put(b,n.inputs[7]); return n.outputs[2]
    def dot(a,b): n=nd('ShaderNodeVectorMath',operation='DOT_PRODUCT'); L(a,n.inputs[0]); put(tuple(b) if isinstance(b,Vector) else b,n.inputs[1]); return n.outputs['Value']
    def noise(p,scale,detail=8,rough=.55,dist=0): n=nd('ShaderNodeTexNoise'); L(p,n.inputs['Vector']); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough; n.inputs['Distortion'].default_value=dist; return n.outputs[0]
    return L,nd,m,ss,mix,dot,noise
# ---- space
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; t=w.node_tree; L,nd,m,ss,mix,dot,noise=words_(t); g=nd('ShaderNodeTexCoord'); v=nd('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=150; L(g.outputs['Generated'],v.inputs['Vector']); c=nd('ShaderNodeSeparateColor'); L(v.outputs['Color'],c.inputs[0]); bg=t.nodes['Background']; bg.inputs[0].default_value=(.75,.85,1,1)
L(m('ADD',m('MULTIPLY',m('MULTIPLY',m('POWER',c.outputs[0],9),ss(v.outputs['Distance'],0,.075,1,0)),2.2),.0015),bg.inputs[1])
# ---- the globe, laid out in longitude and latitude so the maps fit it
nu,nv=720,360; vs=[tuple(at(90-180*j/nv,-180+360*i/nu)) for j in range(nv+1) for i in range(nu+1)]; fs=[(j*(nu+1)+i,(j+1)*(nu+1)+i,(j+1)*(nu+1)+i+1,j*(nu+1)+i+1) for j in range(nv) for i in range(nu)]
me=bpy.data.meshes.new('globe'); me.from_pydata(vs,[],fs); uv=me.uv_layers.new(); loop=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',loop); uv.data.foreach_set('uv',np.column_stack([(loop%(nu+1))/nu,1-(loop//(nu+1))/nv]).astype(np.float32).ravel()); me.shade_smooth(); globe=bpy.data.objects.new('globe',me); bpy.context.collection.objects.link(globe)
em=bpy.data.materials.new('earth'); em.use_nodes=True; t=em.node_tree; t.nodes.clear(); me.materials.append(em); L,nd,m,ss,mix,dot,noise=words_(t)
tc=nd('ShaderNodeTexCoord'); geo=nd('ShaderNodeNewGeometry')
def pic(name,data=True): n=nd('ShaderNodeTexImage'); n.image=bpy.data.images.load(S+name); n.interpolation='Cubic'; L(tc.outputs['UV'],n.inputs[0]); n.image.colorspace_settings.name='Non-Color' if data else 'sRGB'; return n.outputs[0]
n_=nd('ShaderNodeNewGeometry').outputs['Normal']; pos=geo.outputs['Position']; day=dot(n_,SUN); land,face,lights=pic('earth-land.png'),pic('earth-day.png',False),pic('earth-night.png')
# weather: a front across the plains, broken cloud over the seas, clear over both cities
drift=nd('ShaderNodeVectorMath',operation='ADD'); L(pos,drift.inputs[0]); big=noise(drift.outputs[0],.0048,3,.5,.8); fine=noise(drift.outputs[0],.021,14,.62,1.7); wisp=noise(drift.outputs[0],.07,10,.66,2.4)
cloud=m('MULTIPLY',ss(fine,.49,.70),ss(big,.44,.64)); cloud=m('MAXIMUM',cloud,m('MULTIPLY',ss(wisp,.55,.85,0,.5),ss(big,.40,.6)))
for lat,lon,r_ in ((40.7,-74,75),(37.8,-122.4,60),(39,-77,40),(35,-119.5,40)): d_=nd('ShaderNodeVectorMath',operation='DISTANCE'); L(pos,d_.inputs[0]); d_.inputs[1].default_value=at(lat,lon); cloud=m('MULTIPLY',cloud,ss(d_.outputs['Value'],r_*.45,r_*1.7,.10,1))
look=dot(n_,(0,0,1)); inc=geo.outputs['Incoming']; facing=dot(n_,(0,0,0)); fc=nd('ShaderNodeVectorMath',operation='DOT_PRODUCT'); L(n_,fc.inputs[0]); L(inc,fc.inputs[1]); facing=fc.outputs['Value']
# mountains, by the shadow they throw: how the height changes toward the sun. More of them in the west; the valleys between are green
def height(by): o_=nd('ShaderNodeVectorMath',operation='ADD'); L(pos,o_.inputs[0]); o_.inputs[1].default_value=by; return m('ADD',noise(o_.outputs[0],.10,12,.62,.6),m('MULTIPLY',noise(o_.outputs[0],.5,8,.6),.22))
rise=m('SUBTRACT',height((0,0,0)),height(tuple(SUN*.75))); west=ss(dot(n_,at(38,-117).normalized()),.955,.995); relief=m('MAXIMUM',m('ADD',1,m('MULTIPLY',m('MULTIPLY',rise,-10),west)),.22)
face=mix(m('MULTIPLY',ss(height((0,0,0)),.50,.66,1,0),m('MULTIPLY',west,.75)),face,(.075,.105,.040)); hs=nd('ShaderNodeVectorMath',operation='SCALE'); L(face,hs.inputs[0]); L(relief,hs.inputs['Scale']); face=hs.outputs[0]
ground=mix(land,(.006,.022,.065),face); sunlit=m('MAXIMUM',day,0); warm=mix(ss(day,.0,.30),(1.0,.40,.16),(1,.93,.84)); lit=m('MULTIPLY',ss(day,-.05,.40),2.5)
dayside=mix(1,mix(cloud,ground,(.80,.81,.82)),warm,'MULTIPLY'); scale=nd('ShaderNodeVectorMath',operation='SCALE'); L(dayside,scale.inputs[0]); L(lit,scale.inputs['Scale'])
night_=mix(cloud,mix(land,(.006,.012,.030),(.022,.032,.048)),(.075,.095,.135)); ns=nd('ShaderNodeVectorMath',operation='SCALE'); L(night_,ns.inputs[0]); ns.inputs['Scale'].default_value=1.15
tw=nd('ShaderNodeVectorMath',operation='SCALE'); L(mix(cloud,mix(land,(.02,.04,.09),(.10,.075,.07)),(.62,.36,.30)),tw.inputs[0]); L(m('MULTIPLY',ss(day,-.30,-.02),ss(day,-.02,.22,.62,0)),tw.inputs['Scale'])  # the light that is left after the sun
nearer=nd('ShaderNodeValue'); li=nd('ShaderNodeVectorMath',operation='SCALE'); L(mix(ss(lights,.35,.95),(1,.47,.14),(1,.80,.52)),li.inputs[0]); L(m('MULTIPLY',m('MULTIPLY',m('POWER',lights,1.5),nearer.outputs[0]),m('MULTIPLY',ss(day,-.02,.16,1,.0),m('SUBTRACT',1,m('MULTIPLY',cloud,.72)))),li.inputs['Scale'])
add=lambda a,b: (lambda n:(L(a,n.inputs[0]),L(b,n.inputs[1]),n.outputs[0])[2])(nd('ShaderNodeVectorMath',operation='ADD'))
haze=nd('ShaderNodeVectorMath',operation='SCALE'); L(mix(ss(day,-.15,.25),(.05,.10,.28),(.42,.55,.95)),haze.inputs[0]); L(m('MULTIPLY',ss(facing,0,.55,1,0),ss(day,-.45,.3,.35,1.3)),haze.inputs['Scale'])
e_=nd('ShaderNodeEmission'); L(add(add(add(scale.outputs[0],ns.outputs[0]),add(tw.outputs[0],li.outputs[0])),haze.outputs[0]),e_.inputs[0]); ou=nd('ShaderNodeOutputMaterial'); L(e_.outputs[0],ou.inputs[0])
# ---- the air at its edge
air=bpy.data.objects.new('air',bpy.data.meshes.new('air')); bpy.context.collection.objects.link(air); TH=1.022; air.data.from_pydata([tuple(Vector(p)*TH) for p in vs],[],fs); air.data.shade_smooth(); am=bpy.data.materials.new('air'); am.use_nodes=True; t=am.node_tree; t.nodes.clear(); air.data.materials.append(am); L,nd,m,ss,mix,dot,noise=words_(t)
geo=nd('ShaderNodeNewGeometry'); fc=nd('ShaderNodeVectorMath',operation='DOT_PRODUCT'); L(geo.outputs['Normal'],fc.inputs[0]); L(geo.outputs['Incoming'],fc.inputs[1]); f=m('ABSOLUTE',fc.outputs['Value']); edge=math.sqrt(1-1/TH**2); day=dot(geo.outputs['Normal'],SUN)
rim=m('MULTIPLY',m('POWER',ss(f,0,edge),2.2),ss(f,edge,edge*1.9,1,0)); e_=nd('ShaderNodeEmission'); L(mix(ss(day,-.22,.16),(.10,.22,.75),mix(ss(f,edge*.35,edge),(.22,.46,1),(1,.62,.36))),e_.inputs[0]); L(ss(day,-.5,.15,.28,2.3),e_.inputs[1]); tr=nd('ShaderNodeBsdfTransparent'); ms=nd('ShaderNodeMixShader'); L(m('MULTIPLY',rim,m('SUBTRACT',1,geo.outputs['Backfacing'])),ms.inputs[0]); L(tr.outputs[0],ms.inputs[1]); L(e_.outputs[0],ms.inputs[2]); ou=nd('ShaderNodeOutputMaterial'); L(ms.outputs[0],ou.inputs[0])
# ---- the whole of it, on nothing, for the page's white
nearer.outputs[0].default_value=4.72; drift.inputs[1].default_value=(1.3,-.78,0)
c=camera((0,0,0),(1,0,0),30); c.data.sensor_fit='VERTICAL'; c.data.clip_end=20000
sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'; eye=at(27,-97,29000); z=eye.normalized(); xa=Vector((0,0,1)).cross(z).normalized(); M=Matrix((xa,z.cross(xa),z)).transposed().to_4x4(); M.translation=eye; c.matrix_world=M; c.data.angle=2*math.asin(ER*1.03/eye.length); shoot(os.path.abspath(OUT))
