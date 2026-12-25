import bpy,bmesh,math,random
from mathutils import Vector,noise,Matrix,Euler
R=random.Random(4);bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
H=lambda x,y:max(-.08,(.62*math.exp(-((x/.72)**2+(y/.62)**2))+.22*math.exp(-(((x-.6)/.4)**2+((y+.3)/.4)**2)))+(noise.noise(Vector((x*2.3,y*2.3,1)))*.13+noise.noise(Vector((x*6,y*6,4)))*.055+noise.noise(Vector((x*14,y*14,7)))*.022)*min(1,max(0,1.45-math.hypot(x,y*1.15))*2.2)-.16*max(0,math.hypot(x,y*1.15)-.95))
P={'Dirt':([],[]),'Brick':([],[]),'Stone':([],[]),'Wood':([],[])}
V,F=P['Dirt'];n=22
for j in range(n+1):
    for i in range(n+1):
        u,v=i/n*2-1,j/n*2-1;d=max(abs(u),abs(v));l=math.hypot(u,v) or 1;x,y=u/l*d*1.38,v/l*d*1.2;V.append((x,y,H(x,y) if d<.99 else -.16))
F+=[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i) for j in range(n) for i in range(n)]
def chunk(m,sz,p,rot,jit=0,cut=0):
    b=bmesh.new();bmesh.ops.create_cube(b,size=1)
    if cut:bmesh.ops.subdivide_edges(b,edges=b.edges[:],cuts=cut)
    for v in b.verts:
        q=v.co
        if cut:q=q.normalized()*(.62+.22*noise.noise(q*2.1+Vector((R.random(),0,p[0]*9))))
        v.co=Vector((q.x*sz[0],q.y*sz[1],q.z*sz[2]))+Vector((R.gauss(0,jit),R.gauss(0,jit),R.gauss(0,jit)))
    if not cut:bmesh.ops.bevel(b,geom=b.edges[:],offset=min(sz)*.08,segments=1,affect='EDGES')
    b.transform(Matrix.Translation(p)@Euler(rot).to_matrix().to_4x4());V,F=P[m];k=len(V);b.verts.index_update();V.extend([tuple(v.co) for v in b.verts]);F.extend([tuple(k+v.index for v in f.verts) for f in b.faces]);b.free()
def spot(r):
    a=R.uniform(0,6.28);q=r*math.sqrt(R.random());return q*math.cos(a)*1.25,q*math.sin(a)*1.05
for i in range(46):
    x,y=spot(1.05);w=R.choice((.215,.215,.13,.10));chunk('Brick',(w,.105,.07),(x,y,H(x,y)+R.uniform(-.01,.045)),(R.gauss(0,.6),R.gauss(0,.6),R.uniform(0,3.14)),.003)
for i in range(3): # still mortared together
    x,y=spot(.7);r=(R.gauss(0,.5),R.gauss(0,.4),R.uniform(0,3));M=Matrix.Translation((x,y,H(x,y)+.09))@Euler(r).to_matrix().to_4x4()
    for a in range(3):
        for c in range(3):
            if R.random()<.85:p=M@Vector(((a-1)*.225+(.11 if c%2 else 0),0,(c-1)*.082));chunk('Brick',(.215,.105,.07),p,r)
for i in range(17):x,y=spot(1.0);s=R.uniform(.10,.28);chunk('Stone',(s*1.3,s,s*.8),(x,y,H(x,y)+s*.12),(R.uniform(0,3),R.uniform(0,3),R.uniform(0,3)),.01,1)
for i in range(4):x,y=spot(.5);L=R.uniform(.9,1.7);chunk('Wood',(L,.10,.085),(x,y,H(x,y)+R.uniform(.06,.16)),(R.gauss(0,.2),R.gauss(0,.32),R.uniform(0,3.14)),.004)
for i in range(8):x,y=spot(.9);chunk('Wood',(R.uniform(.3,.7),.07,.018),(x,y,H(x,y)+.03),(R.gauss(0,.3),R.gauss(0,.3),R.uniform(0,3.14)),.003)
C={'Dirt':(.19,.155,.115),'Brick':(.40,.17,.105),'Stone':(.46,.43,.37),'Wood':(.12,.085,.055)};tx=bpy.data.images.load('/home/claude/bl/v3/trim.png');tn=bpy.data.images.load('/home/claude/bl/v3/trimn.png');tn.colorspace_settings.name='Non-Color'
V=[];F=[];CC=[];sm=[]
for m,(v,f) in P.items():
    k=len(V);V+=v;F+=[tuple(k+i for i in q) for q in f];CC+=[C[m]]*len(v);sm+=[m=='Dirt']*len(f)
q=bpy.data.meshes.new('Rubble');q.from_pydata(V,[],F);u=q.uv_layers.new(name='UVMap')
for p in q.polygons:
    a=max(range(3),key=lambda i:abs(p.normal[i]));p.use_smooth=sm[p.index]
    for l in p.loop_indices:c=q.vertices[q.loops[l].vertex_index].co;w=[c[i] for i in range(3) if i!=a] if not sm[p.index] else [c.x,c.y];u.data[l].uv=(w[0]*1.3+(0 if sm[p.index] else p.index//6*.37%1),w[1]*1.3)
ca=q.color_attributes.new('Col','FLOAT_COLOR','POINT')
for i,c in enumerate(CC):ca.data[i].color=(*c,1)
q.color_attributes.active_color=ca;q.color_attributes.render_color_index=0
o=bpy.data.objects.new('Rubble',q);S.collection.objects.link(o);mt=bpy.data.materials.new('Rubble');mt.use_nodes=True;n=mt.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.95;t=n.nodes.new('ShaderNodeTexImage');t.image=tx;n.links.new(t.outputs[0],b.inputs['Base Color']);t2=n.nodes.new('ShaderNodeTexImage');t2.image=tn;nm=n.nodes.new('ShaderNodeNormalMap');nm.inputs[0].default_value=1.8;n.links.new(t2.outputs[0],nm.inputs[1]);n.links.new(nm.outputs[0],b.inputs['Normal']);q.materials.append(mt)
bpy.ops.export_scene.gltf(filepath='rubble_n.glb',export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=True);print('TRIS',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in S.objects))
