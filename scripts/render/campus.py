"""The start of About: Low Library from College Walk on a late afternoon, to its published measures (metres; the plaza is z 0)."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
W,H,N,OUT=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]; tall=H>W
sc=start(W,H,N,os.path.abspath(OUT)); R=random.Random(4); sc.cycles.max_bounces=8
sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.25
# ---- the sky: blue, paler to the horizon, with fair-weather cloud
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; t=w.node_tree; bg=t.nodes['Background']; bg.inputs[1].default_value=1.0
def node(kind,**k):
    n=t.nodes.new(kind)
    for a,b in k.items(): setattr(n,a,b)
    return n
def math_(op,a,b,clamp=False):
    n=node('ShaderNodeMath',operation=op,use_clamp=clamp)
    for i,q in enumerate((a,b)):
        if isinstance(q,(int,float)): n.inputs[i].default_value=q
        else: t.links.new(q,n.inputs[i])
    return n.outputs[0]
g=node('ShaderNodeTexCoord'); s=node('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Generated'],s.inputs[0]); up=s.outputs[2]
q=node('ShaderNodeValToRGB'); t.links.new(up,q.inputs[0]); e=q.color_ramp.elements; e[0].position=0; e[0].color=(.93,.80,.66,1); e[1].position=1; e[1].color=(.07,.19,.50,1)
for p,c in [(.06,(.80,.80,.80)),(.16,(.55,.69,.87)),(.34,(.27,.48,.84)),(.6,(.11,.29,.68))]: x=e.new(p); x.color=(*c,1)
flat=math_('ADD',math_('MAXIMUM',up,0),.16); v=node('ShaderNodeCombineXYZ'); t.links.new(math_('DIVIDE',s.outputs[0],flat),v.inputs[0]); t.links.new(math_('DIVIDE',s.outputs[1],flat),v.inputs[1])
n=node('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.15; n.inputs['Detail'].default_value=9; n.inputs['Roughness'].default_value=.55; n.inputs['Distortion'].default_value=.35; v.inputs[2].default_value=3.7; t.links.new(v.outputs[0],n.inputs['Vector'])
puff=math_('MULTIPLY',math_('SUBTRACT',n.outputs[0],.50),4.2,True); mix=node('ShaderNodeMix',data_type='RGBA'); t.links.new(math_('MULTIPLY',puff,.85),mix.inputs[0]); t.links.new(q.outputs[0],mix.inputs[6]); mix.inputs[7].default_value=(1.0,.93,.86,1); t.links.new(mix.outputs[2],bg.inputs[0])
sun=bpy.data.lights.new('s','SUN'); sun.energy=7; sun.color=(1,.71,.44); sun.angle=.012; so=bpy.data.objects.new('s',sun); so.rotation_euler=(math.radians(68),0,math.radians(-57)); bpy.context.collection.objects.link(so)
stone=mat('stone',(.50,.42,.315),.8,bump=.2,scale=5,vary=.13); stain=mat('stain',(.27,.225,.17),.85,bump=.2,scale=3,vary=.3); granite=mat('granite',(.42,.37,.31),.75,bump=.15,scale=5,vary=.14); tread=mat('tread',(.46,.39,.31),.8,bump=.1,scale=4,vary=.16); cut=mat('cut',(.17,.14,.11),.9)
brick=mat('brick',(.20,.078,.05),.9,bump=.3,scale=8,vary=.28); red=mat('red',(.25,.10,.075),.8,bump=.1,scale=5,vary=.25); pale=mat('pale',(.42,.37,.31),.75,bump=.1,scale=4,vary=.15); hexa=mat('hexa',(.20,.20,.20),.8,bump=.1,scale=2,vary=.25)
copper=mat('copper',(.21,.32,.265),.75,bump=.15,scale=3,vary=.25); verdigris=mat('verdigris',(.07,.17,.14),.55,.3,vary=.3,scale=6); bronze=mat('bronze',(.045,.05,.04),.35,.8,vary=.4,scale=5); pane=mat('pane',(.03,.045,.06),.06,coat=1); frame=mat('frame',(.05,.05,.045),.5); lit=mat('lit',(1,.7,.4),emit=(1,.55,.25),strength=.9); globe=mat('globe',(1,.95,.85),.3,emit=(1,.82,.58),strength=2.2)
lawn=mat('lawn',(.10,.17,.045),.95,bump=.6,scale=9,vary=.3); hedge=mat('hedge',(.03,.065,.02),.95,bump=1,scale=7,vary=.5); trunk=mat('trunk',(.12,.085,.06),.9)
def prism(pts,y0,y1,m):
    """an x-z outline (counter-clockwise seen from the front) pushed from y0 to y1"""
    n=len(pts); return obj('prism',[(x,y,z) for y in (y0,y1) for x,z in pts],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)],m)
def words(text,x,y,z,size,wide=None):
    c=bpy.data.curves.new('words','FONT'); c.body=text; c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=.012; c.font=FONT; o=bpy.data.objects.new('words',c); bpy.context.collection.objects.link(o); o.location=(x,y,z); o.rotation_euler[0]=math.pi/2; c.materials.append(cut); bpy.context.view_layer.update()
    if wide: o.scale=(wide/o.dimensions.x,1,1)
FONT=bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Times New Roman.ttf')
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

TERRACE,FLOOR=5.2,8.9            # the terrace; the portico, on its base
COL=10.7; ROOF=26.5; CY=29.0     # a column; the roof of the arms; the middle of the dome
C1=column(COL,.66,stone); put=lambda c,x,y,z,s=1: instance(c,x,y,z,s)
def cornice(x,y,w,d,z,m=stone,crest=True):
    """dentils under a dark, weathered shelf, and the little upright leaves along its edge"""
    box(x,y,z,w+.3,d+.3,.35,m,.03)
    for i in range(int(w/.62)+1): box(x-w/2+i*.62,y-d/2-.32,z+.35,.32,.35,.32,m,0)
    box(x,y,z+.67,w+1.5,d+1.5,.42,stain,.08); box(x,y,z+1.09,w+1.7,d+1.7,.2,stain,.05)
    if crest:
        k=int((w+1.4)/1.15)
        for i in range(k+1): lathe(x-(w+1.4)/2+i*(w+1.4)/k,y-d/2-.75,[(.24,z+1.29),(.30,z+1.55),(.05,z+1.92)],stain,8)
def window(x,y,z,w,h,m=stone,glass=pane):
    box(x,y-.10,z-.25,w+.7,.35,h+.6,m,.03); box(x,y-.16,z,w,.34,h,glass,0)
    box(x,y-.36,z,.07,.06,h,frame,0); box(x,y-.36,z+h*.5,w,.06,.07,frame,0); box(x,y-.38,z-.35,w+1.0,.5,.22,m,.03)
# ---- the library: a Greek cross, its corners filled lower
box(0,CY,TERRACE,59,31,FLOOR-TERRACE,granite,.05); box(0,CY,FLOOR,58,30,ROOF-FLOOR-1.3,stone,.03); cornice(0,CY,58,30,ROOF-1.3)
box(0,CY-1.5,TERRACE,37,49,FLOOR-TERRACE,granite,.05); box(0,CY-1,FLOOR,35.5,46,ROOF-FLOOR+.4,stone,.03); cornice(0,CY-1,35.5,46,ROOF+.4)
for s in (-1,1):
    for x in (21.0,25.6):
        for z,h in ((10.6,3.4),(16.0,3.0),(21.0,2.2)): window(s*x,CY-15,z,1.7,h)
    box(s*23.3,CY-15.1,14.9,11.6,.5,.35,stone,.04); box(s*23.3,CY-15.1,19.9,11.6,.5,.35,stone,.04)
    for x in (16.75,): box(s*x,5.1,FLOOR,1.5,1.6,COL,stone,.04); box(s*x,5.0,FLOOR+COL-.6,1.8,1.9,.6,stone,.05)
# ---- the portico: ten columns, 3.2 m apart
for i in range(10): put(C1,-14.4+i*3.2,0,FLOOR)
for s in (-1,1): put(C1,s*14.4,3.1,FLOOR)
A=FLOOR+COL
box(0,2.3,A,30.6,6.0,.85,stone,.03); box(0,2.3,A+.85,30.9,6.3,.12,stone,.02); box(0,2.3,A+.97,30.5,5.9,1.15,stone,.02); box(0,2.3,A+2.12,31.2,6.4,.3,stone,.03)
for i in range(50): box(-15.2+i*.62,-.98,A+2.42,.32,.3,.3,stone,0)
box(0,2.3,A+2.72,32.6,7.9,.5,stain,.08); box(0,2.3,A+3.22,32.9,8.2,.22,stain,.05)
box(0,2.6,A+3.44,30.4,6.0,4.0,stone,.04); box(0,2.6,A+7.44,31.2,6.7,.45,stain,.08)
words('THE LIBRARY OF COLUMBIA UNIVERSITY',0,-.67,A+1.55,.95,16.2); words('MDCCLIV',-12.3,-.67,A+1.55,.66); words('MDCCCXCVII',12.3,-.67,A+1.55,.66,2.4)
for k,l in enumerate(['KING’S COLLEGE FOUNDED IN THE PROVINCE OF NEW YORK','BY ROYAL CHARTER IN THE REIGN OF GEORGE II','PERPETUATED AS COLUMBIA COLLEGE BY THE PEOPLE OF THE STATE OF NEW YORK','WHEN THEY BECAME FREE AND INDEPENDENT · MAINTAINED AND CHERISHED FROM GENERATION TO GENERATION','FOR THE ADVANCEMENT OF THE PUBLIC GOOD AND THE GLORY OF ALMIGHTY GOD']): words(l,0,-.42,A+6.75-k*.68,.5)
for i in range(9):  # what is behind them
    x=-12.8+i*3.2
    if i==4: box(x,5.9,FLOOR,3.4,.6,7.4,stone,.05); box(x,5.6,FLOOR,2.3,.5,6.2,frame,.03); box(x,5.4,FLOOR+.2,1.7,.3,5.0,lit,0); box(x,5.3,FLOOR,.12,.3,5.4,frame,0); box(x,5.3,FLOOR+3.6,2.0,.3,.14,frame,0)
    else: window(x,5.9,FLOOR+1.2,1.35,3.5,glass=lit if i in (2,6) else pane); window(x,5.9,FLOOR+6.6,1.35,2.7)
# ---- the drum: eight sides, a half-round window in four of them; then the dome, stone, in steps
def octa(r,z,h,m,b=.05):
    v=[(r/math.cos(math.pi/8)*math.cos(math.pi/8+i*math.pi/4),r/math.cos(math.pi/8)*math.sin(math.pi/8+i*math.pi/4)) for i in range(8)]; o=obj('octa',[(x,y,k) for k in (0,h) for x,y in v],[tuple(range(8))[::-1],tuple(range(8,16))]+[(i,(i+1)%8,8+(i+1)%8,8+i) for i in range(8)],m,bevel=b); o.location=(0,CY,z); return o
DR=17.2; TOP=35.7
octa(DR,ROOF,TOP-ROOF-1.2,stone); octa(DR+.25,TOP-1.2,.5,stone); octa(DR+.95,TOP-.7,.45,stain); octa(DR+1.1,TOP-.25,.25,stain)
for a in range(8):
    an=a*math.pi/4-math.pi/2; side=2*(DR+.9)*math.tan(math.pi/8)
    for k in range(13): u=(k/12-.5)*side; lathe((DR+.85)*math.cos(an)-u*math.sin(an),CY+(DR+.85)*math.sin(an)+u*math.cos(an),[(.26,TOP),(.34,TOP+.3),(.05,TOP+.75)],stain,8)
def half(r0,r1,d0,d1,m,n=32):
    pts=[(r1*math.cos(math.pi*i/n),r1*math.sin(math.pi*i/n)) for i in range(n+1)]+([(r0*math.cos(math.pi*(n-i)/n),r0*math.sin(math.pi*(n-i)/n)) for i in range(n+1)] if r0 else []); o=prism(pts,-d1,-d0,m); o.location=(0,CY-DR,ROOF+.75); return o
half(5.9,6.7,-.2,.3,stone); half(0,5.9,-.2,.03,pane)
for k in range(-5,6): x=k*1.0; box(x,CY-DR-.08,ROOF+.75,.1 if k%2 else .22,.12,math.sqrt(5.9**2-x*x),frame if k%2 else stone,0)
for z in (1.6,3.2): h=math.sqrt(5.9**2-z*z); box(0,CY-DR-.08,ROOF+.75+z,2*h,.12,.1,frame,0)
rise,rd=46.3-TOP-1.4,15.4; Rs=(rd*rd+rise*rise)/(2*rise); pro=[(16.6,TOP-.2)]
for i in range(4): pro+=[(16.6-i*.42,TOP+.42*(i+1)-.05),(16.6-i*.42-.42,TOP+.42*(i+1))]
for a in np.linspace(math.asin(min(1,14.9/Rs)),.02,22):  # courses, each a finger's step in from the last
    r,z=Rs*math.sin(a),46.3-Rs+Rs*math.cos(a)
    if z>pro[-1][1]+.02: pro+=[(pro[-1][0]-.02,pro[-1][1]+(z-pro[-1][1])*.72),(r+.10,z)]
lathe(0,CY,pro,stone,96)
# ---- the way up: the great steps, the landing with Alma Mater, the terrace, the portico's own flight
def flight(x,w,y0,y1,z0,z1,n,m=tread):
    """n steps from y0,z0 up to y1,z1"""
    d=(y1-y0)/n; h=(z1-z0)/n
    for i in range(n): box(x,(y0+i*d+y1)/2+.01,z0+i*h,w,y1-y0-i*d+.02,h-.002,m,.012,seg=1)
flight(0,27.5,-9.4,-1.4,TERRACE,FLOOR,22); box(0,2,TERRACE,34,8,FLOOR-TERRACE,granite,.03)
for s in (-1,1):  # cheek blocks, and the bronze lamps on them
    box(s*15.6,-5.6,TERRACE-.4,3.6,8.6,FLOOR-TERRACE+.3,granite,.06); box(s*15.6,-5.6,FLOOR-.1,4.0,9.0,.3,granite,.06)
    L=(s*15.6,-8.2); z=FLOOR+.2; lathe(*L,[(.85,z),(.9,z+.3),(.55,z+.5),(.42,z+1.0),(.5,z+1.3),(.34,z+1.6),(.32,z+2.7),(.55,z+2.9),(.7,z+3.05),(.3,z+3.2)],verdigris,28)
    for k in range(6): a=k*math.pi/3; bpy.ops.mesh.primitive_uv_sphere_add(radius=.27,location=(L[0]+.62*math.cos(a),L[1]+.62*math.sin(a),z+3.35)); o=bpy.context.object; o.data.materials.append(globe); o.data.shade_smooth()
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.33,location=(*L,z+3.85)); o=bpy.context.object; o.data.materials.append(globe); o.data.shade_smooth()
box(0,14,0,110,47,TERRACE,granite,.05)
flight(0,42,-24.5,-17.5,3.4,TERRACE,11); flight(0,42,-33.5,-27.5,1.6,3.4,11); box(0,-22,0,42,11,3.4,tread,.02); box(0,-22,0,100,23,1.6,granite,.02); flight(0,100,-38.5,-33.4,0,1.6,10)
for s in (-1,1):  # the terrace wall either side, with its urns
    box(s*38,-13.2,1.6,34,8,TERRACE-1.6+.9,granite,.05); box(s*38,-13.2,TERRACE+.9,34.5,8.5,.25,granite,.05)
    lathe(s*23,-15.8,[(.7,6.35),(.75,6.6),(.35,6.8),(.3,7.1),(.8,7.6),(1.0,8.3),(1.15,8.45),(.95,8.5)],pale,32); box(s*38,-14,TERRACE+1.15,31,3,1.1,hedge,.3)
# ---- Alma Mater: enthroned, arms open, a sceptre in one hand
AY=-24.6; box(0,AY,3.0,3.6,3.6,.9,granite,.04); box(0,AY,3.9,2.9,2.9,1.5,granite,.05); words('ALMA MATER',0,AY-1.47,4.7,.36)
def blob(x,y,z,rx,ry,rz): bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=18,radius=1,location=(x,AY+y,5.4+z)); o=bpy.context.object; o.scale=(rx,ry,rz); return o
def limb(a,b,r0,r1,k=7): return [blob(*[a[i]+(b[i]-a[i])*j/k for i in range(3)],*(3*[r0+(r1-r0)*j/k])) for j in range(k+1)]
parts=[blob(0,.05,1.0,.78,.6,.45),blob(0,.25,1.75,.46,.36,.62),blob(0,.28,2.15,.58,.33,.24),blob(0,.12,2.72,.2,.23,.28),blob(0,.16,2.92,.22,.24,.12)]
for s in (-1,1): parts+=limb((s*.3,-.1,1.12),(s*.36,-.92,1.08),.33,.3)+limb((s*.36,-.92,1.05),(s*.4,-1.0,.15),.33,.42)+limb((s*.52,.25,2.12),(s*.95,-.12,1.75),.2,.16)+limb((s*.95,-.12,1.75),(s*1.28,-.5,2.2),.16,.1)
parts+=limb((0,-.95,.95),(0,-.98,.2),.3,.42)
bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join(); o=bpy.context.object; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.035; m.use_smooth_shade=True; m=o.modifiers.new('s','SMOOTH'); m.iterations=4; o.data.materials.append(bronze)
box(0,AY+.45,5.4,1.9,1.3,.95,bronze,.05); box(0,AY+.95,5.4,1.7,.3,2.5,bronze,.08)
for s in (-1,1): box(s*.95,AY+.1,5.4,.24,1.7,1.35,bronze,.05); lathe(s*.95,AY-.6,[(.16,6.7),(.1,6.9),(.09,7.2),(.17,7.35),(.05,7.5)],bronze,16)
lathe(-1.28,AY-.5,[(.035,6.6),(.035,8.5),(.11,8.6),(.09,8.8),(.02,8.95)],bronze,12)
# ---- the plaza: brick, in a grid of granite; the walk, in hexagons; the lawns this side of it
box(0,-60,-.3,130,44,.28,red,0)
for i in range(-10,11):
    box(i*5.6,-57,-.03,.9,37,.035,pale,0)
    for j in range(7):
        y=-41+(-5.4)*j; box(i*5.6,y,-.03,5.6,.9,.04,pale,0)
for s in (-1,1):  # the two fountains
    F=(s*33,-56); lathe(*F,[(4.6,0),(4.7,.55),(4.4,.6),(4.3,.35)],granite,72); lathe(*F,[(4.25,.3),(4.25,.42)],pane,64); lathe(*F,[(.7,.3),(.4,.8),(.35,1.7),(1.7,2.2),(1.85,2.35),(1.6,2.36)],granite,48)
box(0,-90,-.3,240,18,.29,hexa,0); hx=lathe(0,0,[(.30,0),(.33,.0),(.33,.02),(.31,.03)],hexa,6); hx.location=(0,0,-900)
for i in range(-70,71):
    for j in range(24):
        if abs(i*.6)<46: instance(hx,i*.6+(.3 if j%2 else 0),-97.5+j*.53,-.008,R.uniform(.96,1.0),math.pi/6)
for s in (-1,1): box(s*34,-114,-.2,52,28,.22,lawn,0); box(s*34,-99.6,0,52,1.1,1.0,hedge,.2); box(s*8.2,-113,0,.9,27,.9,hedge,.2)
box(0,-114,-.2,15,30,.2,hexa,0)
box(0,60,-1.2,900,520,.9,lawn,0)
# ---- the brick halls round it: stone below, brick above, a green copper roof
def hall(x,y,w,d,h,turn=0,floors=4):
    was=set(bpy.data.objects); box(0,0,0,w,d,h*.27,stone,.05); box(0,0,h*.27,w-.3,d-.3,h*.70,brick,.03); box(0,0,h*.27,w+.4,d+.4,.45,stone,.05); box(0,0,h*.80,w+.3,d+.3,.3,stone,.05); box(0,0,h*.965,w+1.8,d+1.8,.35,stain,.05); box(0,0,h*.965+.35,w+2.2,d+2.2,.35,copper,.05)
    a,b=w/2+1,d/2+1; k=min(a,b)*.55; z0,z1=h*.965+.7,h*.965+.7+k*.62; obj('roof',[(-a,-b,z0),(a,-b,z0),(a,b,z0),(-a,b,z0),(-a+k,-b+k,z1),(a-k,-b+k,z1),(a-k,b-k,z1),(-a+k,b-k,z1)],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],copper)
    for sx in (-1,1): box(sx*w*.36,0,z0,1.6,2.6,k*.62+2.4,brick,.05); box(sx*w*.36,0,z0+k*.62+2.4,1.9,2.9,.3,stone,.03)
    for ln,off,tn in ((w,d/2,0),(d,w/2,math.pi/2),(d,w/2,-math.pi/2)):
        n=max(2,int(ln/3.7)); before=set(bpy.data.objects)
        for i in range(n):
            u=(i-(n-1)/2)*ln/n
            for z,hh in ((h*.06,h*.15),(h*.33,h*.17),(h*.55,h*.10),(h*.68,h*.09),(h*.85,h*.075)): window(u,-off-.02,z,1.5,hh,glass=lit if R.random()<.10 else pane)
        for s in (-1,1): box(s*(ln/2-.5),-off-.02,h*.27,1.1,.4,h*.69,stone,.03)
        for o in set(bpy.data.objects)-before: o.matrix_world=Matrix.Rotation(tn,4,'Z')@Matrix.LocRotScale(o.location,o.rotation_euler,o.scale)
    M=Matrix.Translation((x,y,0))@Matrix.Rotation(turn,4,'Z'); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-was: o.matrix_world=M@o.matrix_world
def chapel(x,y,s=1):
    """St Paul's: a brick drum with a tiled green dome and a lantern"""
    box(x,y,0,20*s,24*s,15*s,brick,.05); box(x,y,15*s,21*s,25*s,.6,stone,.05); lathe(x,y,[(8.6*s,15*s),(8.6*s,23*s),(9.1*s,23.1*s),(9.1*s,23.8*s)],brick,64)
    for i in range(16): a=2*math.pi*i/16; box(x+8.62*s*math.cos(a),y+8.62*s*math.sin(a),17*s,.3,1.7*s,4.2*s,pane,0,a); a+=math.pi/16; box(x+8.6*s*math.cos(a),y+8.6*s*math.sin(a),15.5*s,.5,.6,7.6*s,stone,0,a)
    lathe(x,y,[(9.3*s,23.8*s)]+[(8.9*s*math.cos(u),23.9*s+5.6*s*math.sin(u)) for u in np.linspace(0,1.4,14)]+[(1.2*s,29.6*s),(1.1*s,31.6*s),(1.4*s,31.7*s),(.2,33.4*s)],copper,64)
hall(-72,14,44,22,21); hall(-60,66,30,24,24); hall(72,10,46,24,23); chapel(50,40,.98); hall(-104,-26,30,60,24)
for x,y,ww,dd,h in ((-20,120,46,24,30),(34,125,50,24,31),(-95,130,60,26,38),(110,120,60,26,36)): hall(x,y,ww,dd,h)
# ---- trees
def crown(name,rx,rz,z,n,col,sz,seed):
    """leaves in clumps along the ends of boughs, so sky shows between them"""
    r0=np.random.default_rng(seed); blobs=[]
    for k in range(26):
        a,u=r0.uniform(0,6.28),r0.uniform(-.55,1); q=math.sqrt(max(0,1-u*u))*r0.uniform(.55,1.05); blobs.append((q*rx*math.cos(a),q*rx*math.sin(a),z+u*rz,r0.uniform(.24,.44)))
    def f(r):
        b=blobs[r.integers(len(blobs))]; d=r.normal(size=3); d/=np.linalg.norm(d); q=r.uniform(.2,1)**.5*b[3]; return (b[0]+d[0]*q*rx,b[1]+d[1]*q*rx,b[2]+d[2]*q*rz*.8)
    o=leaves(name,n,f,sz,col,seed); o.location=(0,0,-900); return o
GREENS=[(.075,.125,.03),(.10,.14,.035),(.16,.15,.035),(.09,.13,.03)]
trees=[crown(f'tr{i}',4.0,3.6,7.6,60000,GREENS[i],.22,i+5) for i in range(4)]
def cp(r):
    z=11*r.uniform(0,1)**1.15+.5; a=r.uniform(0,6.28); q=1.15*math.sin(math.pi*min(1,(z+.8)/12.4))**.7*r.uniform(.7,1.06); return (q*math.cos(a),q*math.sin(a),z)
yew=leaves('yew',15000,cp,.26,(.022,.04,.022),9); yew.location=(0,0,-900)
def tree(x,y,s,z=0): instance(trees[R.randrange(4)],x,y,z,s,R.uniform(0,6)); lathe(x,y,[(.32*s,z),(.21*s,z+1.6),(.18*s,z+6.4*s)],trunk,12)
for s in (-1,1):
    for x,y,k in ((21.5,-6,.95),(24.2,-3.5,.8)): instance(yew,s*x,y,TERRACE,k*1.0,R.uniform(0,6))
    for x,y,k in ((30.5,-5,1.25),(37,-8,1.5),(45,-5,1.6),(53,-9,1.6),(41,3,1.6),(61,-6,1.6),(70,-10,1.6)): tree(s*x,y,k,TERRACE)
    for x,y,k in ((53,-46,1.35),(58,-55,1.5),(56,-68,1.4),(64,-40,1.6),(68,-60,1.6),(74,-30,1.7)): tree(s*x,y,k)
    for x in (23,29,37,45): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1.1,location=(s*x,-18.6,2.2)); bpy.context.object.data.materials.append(hedge)
for i in range(26): tree(-150+i*12+R.uniform(-3,3),84+R.uniform(-6,6),R.uniform(1.5,2))
for s in (-1,1):  # lamp posts along the walk
    for x in (31,49): lathe(s*x,-81.4,[(.22,0),(.24,.4),(.1,.7),(.07,3.6),(.16,3.7),(.1,3.8)],frame,14); lathe(s*x,-81.4,[(.13,3.8),(.24,4.15),(.2,4.5),(.05,4.7)],globe,16)
# ---- people, on the steps and across the plaza
lin=lambda h:[((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
for i in (1,2,3,4,8,9):
    for w_ in lib()[0][i]['wears']: w_[6:9]=lin(R.choice(['f3efe6','20242c','2b3a55','8fb0cf','c9d8e6','b88f62','6d7f6a','35506f','8a4a3a']))
def someone(x,y,z,h,clip): person(R.randrange(12,41) if R.random()<.5 else R.choice([1,2,3,4,8,9]),x,y,h,clip,R.choice([0,13,27,38]),R.randrange(14),1,z)
def sit(x,y0,y1,z0,z1,n,i): someone(x,y0+(i+1)*(y1-y0)/n+.12,z0+(i+1)*(z1-z0)/n-.44,R.uniform(-.4,.4),'sit')
for _ in range(16): sit(R.uniform(-12.5,12.5),-9.4,-1.4,TERRACE,FLOOR,22,R.randrange(2,20))
for _ in range(34):
    x=R.uniform(-19,19)
    if abs(x)>3: sit(x,-33.5,-27.5,1.6,3.4,11,R.randrange(1,10))
for _ in range(34): sit(R.uniform(-40,30),-38.5,-33.4,0,1.6,10,R.randrange(1,9))
for _ in range(34):
    x,y,n=R.uniform(-46,34),R.uniform(-79,-41),R.choice([1,1,2,2,3])
    if math.hypot(abs(x+.6)-33,y+56)<6.5: continue  # not in the fountains
    for k in range(n): someone(x+k*.66,y+R.uniform(-.2,.2),0,R.choice([1.5,-1.5,3.1,0])+R.uniform(-.3,.3) if n==1 else (math.pi/2 if k==0 else -math.pi/2),'walk' if n==1 else R.choice(['talk','stand']))
for x,y,h,c in [(-15,-90,1.5,'walk'),(-13.8,-90.5,1.5,'walk'),(-24,-93,-1.5,'walk'),(9,-88,3.0,'walk'),(9.9,-88.3,3.0,'walk'),(2.2,-93,3.1,'walk'),(17,-94,1.4,'talk'),(18.1,-94,-1.5,'stand'),(-5,-86,3.1,'walk')]: someone(x,y,0,h,c)
c=camera((0,-118,6.2),(0,0,6.2),36)
if tall: c.data.sensor_fit='VERTICAL'; c.data.lens=30; c.data.shift_y=.265
else: c.data.shift_x=-.155; c.data.shift_y=.24
c.data.clip_end=20000
bpy.ops.render.render(write_still=True)
