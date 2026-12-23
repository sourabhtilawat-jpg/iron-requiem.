import bpy,bmesh,sys,math,numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
src,out,RES=sys.argv[1],sys.argv[2],int(sys.argv[3]);winter=len(sys.argv)>4
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=src);S.render.engine='CYCLES'
def sel(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o:x.select_set(True)
    bpy.context.view_layer.objects.active=o[0]
O=next(o for o in S.objects if o.type=='MESH' and len(o.vertex_groups));arm=next(o for o in S.objects if o.type=='ARMATURE')
for o in list(S.objects):
    if o not in(O,arm):bpy.data.objects.remove(o)
print('mats',[m.name for m in O.data.materials])
arm.data.pose_position='REST'
sel(O);bpy.ops.object.duplicate();src0=bpy.context.object;src0.name='SRC';sel(O)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
P={}
for o in S.objects:
    if o.type=='MESH' and o is not src0:P[o.data.materials[o.data.polygons[0].material_index].name]=o
print(P.keys())
nail=next((o for n,o in P.items() if 'nail' in n.lower()),None);nk=None
if nail:
    co=[v.co.copy() for v in nail.data.vertices];nk=KDTree(len(co));[nk.insert(c,i) for i,c in enumerate(co)];nk.balance()
def fuse(o,vox,it,ratio):
    sel(o)
    for m in list(o.modifiers):o.modifiers.remove(m)
    o.vertex_groups.clear();o.parent=None
    m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=vox;m.adaptivity=0
    m=o.modifiers.new('s','CORRECTIVE_SMOOTH' if 0 else 'SMOOTH');m.factor=.5;m.iterations=it
    bpy.ops.object.convert(target='MESH')
    n=len(o.data.polygons)*2;m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,ratio/n);bpy.ops.object.convert(target='MESH');bpy.ops.object.shade_smooth()
skinN=next(n for n in P if 'skin' in n.lower() or 'glove' in n.lower());slvN=next(n for n in P if 'sleeve' in n.lower())
sk,sl=P[skinN],P[slvN]
def infl(o,d):
    sel(o);m=o.modifiers.new('i','DISPLACE');m.strength=d;m.mid_level=0;bpy.ops.object.modifier_apply(modifier='i')
bpy.context.view_layer.objects.active=sk
fuse(sk,.0016,7,400000)
g=sk.vertex_groups.new(name='wr');WH=[arm.matrix_world@b.head_local for b in arm.data.bones if b.name.endswith('Hand')]
for v in sk.data.vertices:
    d=min(((sk.matrix_world@v.co)-w).length for w in WH);g.add([v.index],max(0,min(1,1.35-d/.045)),'REPLACE')
m=sk.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=90;m.vertex_group='wr';m=sk.modifiers.new('d','DECIMATE');m.ratio=min(1,9000/(len(sk.data.polygons)*2));sel(sk);bpy.ops.object.convert(target='MESH');sk.vertex_groups.clear();bpy.ops.object.shade_smooth()
# sleeves: fuse, then fold cloth with stretched noise so it hangs in soft rolls
sel(sl);fuse(sl,.0035,9,24000)
from mathutils import noise as NZ
hands=[b.head_local.copy() for b in arm.data.bones if b.name.endswith('Hand')];elb=[b.head_local.copy() for b in arm.data.bones if b.name.endswith('ForeArm')]
W=arm.matrix_world;Mi=sl.matrix_world.inverted()
NR=[v.normal.copy() for v in sl.data.vertices];NC=[]
for vi,v in enumerate(sl.data.vertices):
    c=sl.matrix_world@v.co;i=0 if (c-W@hands[0]).length<(c-W@hands[1]).length else 1;h,e=W@hands[i],W@elb[i];ax=(h-e).normalized();t=(c-e).dot(ax);r=(c-e-ax*t).normalized()
    a=math.atan2(r.dot(ax.orthogonal()),r.dot(ax.cross(ax.orthogonal())))
    q=Vector((t*30+math.sin(a*1+i)*1.1,math.cos(a)*.9+i*7,math.sin(a)*.9));w=NZ.fractal(q,.9,2.0,3)
    q2=Vector((t*13+math.sin(a*2)*.8,math.cos(a)*1.3+9,math.sin(a)*1.3));w2=1-abs(NZ.noise(q2))*2
    L=(h-e).length;k=1.0+1.0*math.exp(-((t-L*.8)/.06)**2)+1.1*math.exp(-(t/.07)**2);k*=min(1,max(0,(L*.98-t)/.03))
    NC.append(v.co+NR[vi]*((w*.0036+max(0,w2)*.0026)*k))
sl.data.vertices.foreach_set('co',[q for c in NC for q in c]);sl.data.update()
m=sl.modifiers.new('d','DECIMATE');m.ratio=.3;sel(sl);bpy.ops.object.convert(target='MESH');bpy.ops.object.shade_smooth()
# materials
def mk(o,name,kind):
    m=bpy.data.materials.new(name+'_b');m.use_nodes=True;n=m.node_tree;n.nodes.clear();L=n.links.new
    def N(t,**k):
        x=n.nodes.new(t);[setattr(x,a,b) for a,b in k.items()];return x
    def put(v,s):
        if hasattr(v,'is_output'):L(v,s)
        else:s.default_value=v
    def F(op,a,b=0.,cl=False):
        x=N('ShaderNodeMath',operation=op,use_clamp=cl);put(a,x.inputs[0]);put(b,x.inputs[1]);return x.outputs[0]
    def R(v,a,b):
        x=N('ShaderNodeMapRange');x.interpolation_type='SMOOTHSTEP';L(v,x.inputs[0]);x.inputs[1].default_value=a;x.inputs[2].default_value=b;return x.outputs[0]
    def X(f,a,b):
        x=N('ShaderNodeMix',data_type='RGBA');put(f,x.inputs[0]);put(a if hasattr(a,'is_output') else (*a,1),x.inputs[6]);put(b if hasattr(b,'is_output') else (*b,1),x.inputs[7]);return x.outputs[2]
    tc=N('ShaderNodeTexCoord').outputs['Object']
    def nz(s,d=5,r=.6):
        x=N('ShaderNodeTexNoise');L(tc,x.inputs['Vector']);x.inputs['Scale'].default_value=s;x.inputs['Detail'].default_value=d;x.inputs['Roughness'].default_value=r;return x.outputs[0]
    def vo(s,f='DISTANCE_TO_EDGE'):
        x=N('ShaderNodeTexVoronoi',feature=f);L(tc,x.inputs['Vector']);x.inputs['Scale'].default_value=s;return x.outputs['Distance']
    ao=N('ShaderNodeAmbientOcclusion',samples=12);ao.inputs['Distance'].default_value=.012 if kind=='skin' else .03;ao.only_local=True;occ=R(ao.outputs['AO'],.25,.95)
    pt=N('ShaderNodeNewGeometry').outputs['Pointiness'];cv=R(pt,.40,.49);kn=R(pt,.515,.60)
    n1,n2,n3=nz(45),nz(190),nz(14,3)
    if kind=='skin':
        at=N('ShaderNodeAttribute',attribute_name='nail').outputs['Fac']
        c=X(R(n1,.3,.7),(.36,.185,.115),(.50,.285,.19));c=X(F('MULTIPLY',kn,.38),c,(.50,.19,.13));c=X(F('MULTIPLY',R(n3,.5,.7),.25),c,(.40,.17,.115))
        c=X(F('MULTIPLY',F('SUBTRACT',1.,cv),.55),c,(.19,.075,.045))
        d=F('MULTIPLY',R(F('ADD',F('MULTIPLY',n1,.6),F('MULTIPLY',n3,.5)),.50,.68),.42);d=F('MAXIMUM',d,F('MULTIPLY',F('SUBTRACT',1.,occ),.75));c=X(d,c,(.085,.055,.036))
        c=X(at,c,(.42,.27,.20));c=X(F('MULTIPLY',F('MULTIPLY',F('SUBTRACT',at,F('MULTIPLY',at,at)),4.),.6),c,(.10,.06,.04))
        ro=F('ADD',.50,F('MULTIPLY',F('SUBTRACT',n2,.5),.3));ro=F('ADD',ro,F('MULTIPLY',d,.25));ro=F('SUBTRACT',ro,F('MULTIPLY',at,.16),True)
        h=F('ADD',F('MULTIPLY',R(vo(520),0,.12),.35),F('MULTIPLY',nz(95,3),1.1));dist,st=.0007,.55
    elif kind=='glove':
        c=X(R(n1,.3,.7),(.05,.028,.016),(.13,.075,.042));c=X(F('MULTIPLY',kn,.6),c,(.22,.14,.085));c=X(F('MULTIPLY',F('SUBTRACT',1.,occ),.8),c,(.02,.013,.009));ro=F('ADD',.55,F('MULTIPLY',F('SUBTRACT',n2,.5),.4));h=F('ADD',R(vo(260),0,.2),nz(60));dist,st=.0009,.5
    else:
        base=((.12,.105,.06),(.19,.165,.10)) if not winter else ((.15,.125,.065),(.235,.20,.115))
        c=X(R(F('ADD',F('MULTIPLY',n2,.6),F('MULTIPLY',n1,.4)),.35,.65),*base);c=X(F('MULTIPLY',kn,.35),c,(.23,.215,.14));c=X(F('MULTIPLY',R(n3,.50,.75),.28),c,(.085,.072,.044));c=X(F('MULTIPLY',F('SUBTRACT',1.,occ),.7),c,(.03,.028,.016))
        ro=F('ADD',.9,F('MULTIPLY',F('SUBTRACT',n2,.5),.1),True)
        wv=[]
        for ax in range(2):
            w=N('ShaderNodeTexWave');w.bands_direction='XZ'[ax];L(tc,w.inputs['Vector']);w.inputs['Scale'].default_value=190;w.inputs['Distortion'].default_value=1.2;wv.append(w.outputs[1])
        h=F('ADD',F('MULTIPLY',F('MAXIMUM',*wv),.5),F('MULTIPLY',nz(70),1.6));dist,st=.0008,.6
    b=N('ShaderNodeBump');b.inputs['Strength'].default_value=st;b.inputs['Distance'].default_value=dist;L(h,b.inputs['Height'])
    cb=N('ShaderNodeCombineColor');L(R(ao.outputs['AO'],0,1),cb.inputs[0]);put(ro,cb.inputs[1]);cb.inputs[2].default_value=0
    em=N('ShaderNodeEmission');bs=N('ShaderNodeBsdfPrincipled');L(b.outputs[0],bs.inputs['Normal']);ou=N('ShaderNodeOutputMaterial')
    o.data.materials.clear();o.data.materials.append(m)
    sel(o);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.004);bpy.ops.uv.pack_islands(margin=.004,rotate=True);bpy.ops.object.mode_set(mode='OBJECT')
    ims=[]
    for nm,ty,so in(('col','EMIT',c),('orm','EMIT',cb.outputs[0]),('nrm','NORMAL',None)):
        im=bpy.data.images.new(name+nm,RES,RES);im.colorspace_settings.name='sRGB' if nm=='col' else 'Non-Color';t=N('ShaderNodeTexImage');t.image=im;n.nodes.active=t
        if so:L(so,em.inputs[0]);L(em.outputs[0],ou.inputs[0])
        else:L(bs.outputs[0],ou.inputs[0])
        S.cycles.samples=8;S.render.bake.margin=6;sel(o);bpy.ops.object.bake(type=ty);im.pack();ims.append(im)
    f=bpy.data.materials.new(name);f.use_nodes=True;q=f.node_tree;bb=q.nodes['Principled BSDF']
    def tx(i):
        x=q.nodes.new('ShaderNodeTexImage');x.image=i;return x.outputs[0]
    q.links.new(tx(ims[0]),bb.inputs['Base Color']);sp=q.nodes.new('ShaderNodeSeparateColor');q.links.new(tx(ims[1]),sp.inputs[0]);q.links.new(sp.outputs[1],bb.inputs['Roughness']);q.links.new(sp.outputs[2],bb.inputs['Metallic']);nn=q.nodes.new('ShaderNodeNormalMap');q.links.new(tx(ims[2]),nn.inputs['Color']);q.links.new(nn.outputs[0],bb.inputs['Normal'])
    o.data.materials.clear();o.data.materials.append(f)
if nk:
    a=sk.data.attributes.new('nail','FLOAT','POINT');a.data.foreach_set('value',[max(0,min(1,1-(nk.find(v.co)[2]-.0012)/.0022)) for v in sk.data.vertices])
gl=winter
mk(sk,skinN,'glove' if gl else 'skin');mk(sl,slvN,'cloth')
for o in(sk,sl):
    sel(o);m=o.modifiers.new('t','DATA_TRANSFER');m.object=src0;m.use_vert_data=True;m.data_types_verts={'VGROUP_WEIGHTS'};m.vert_mapping='POLYINTERP_NEAREST'
    bpy.ops.object.datalayout_transfer(modifier='t');bpy.ops.object.modifier_apply(modifier='t')
    bpy.ops.object.vertex_group_limit_total(limit=4);bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    if 'nail' in o.data.attributes:o.data.attributes.remove(o.data.attributes['nail'])
    m=o.modifiers.new('a','ARMATURE');m.object=arm;o.parent=arm;print(o.name,len(o.data.polygons)*1,'faces')
for o in list(S.objects):
    if o not in(sk,sl,arm):bpy.data.objects.remove(o)
arm.data.pose_position='POSE'
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_animations=False,export_skins=True)
