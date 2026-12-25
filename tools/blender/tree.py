# trees grown toward light (space colonisation), dressed with the leafy boughs; near model + rendered far views
import bpy,math,random,sys
import numpy as np
from mathutils import Vector
from scipy.spatial import cKDTree
K,sd=sys.argv[1],int(sys.argv[2]);rng=np.random.default_rng(sd);R=random.Random(sd);out='/home/claude/bl/tree/'
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
def lobes(L,n):
    P=[]
    for (x,y,z,a,b) in L:
        d=rng.normal(size=(n,3));d/=np.linalg.norm(d,axis=1)[:,None];r=rng.random(n)**(1/2.2);P.append(np.array([x,y,z])+d*r[:,None]*np.array([a,a,b]))
    return np.concatenate(P)
if K=='oak':
    L=[(0,0,8.4,2.6,1.9)]+[(math.cos(a)*r,math.sin(a)*r,z,q,q*.72) for a,r,z,q in((.3,2.9,6.3,2.1),(1.5,2.6,7.2,2.0),(2.7,3.1,5.9,2.2),(3.8,2.5,7.4,2.0),(4.9,3.0,6.4,2.1),(5.7,2.2,8.4,1.7),(2.1,3.9,4.7,1.4),(5.2,4.1,4.9,1.4))];tr=2.5;R0=.36;NC=330;CS=(1.08,1.5);cells=(0,1)
else:
    L=[(0,0,17.6,2.6,1.3)]+[(math.cos(a)*r,math.sin(a)*r,z,q,q*.52) for a,r,z,q in((.2,3.6,16.4,2.4),(1.2,4.4,15.2,2.2),(2.3,3.4,16.9,2.3),(3.4,4.6,15.6,2.4),(4.4,3.5,14.6,2.1),(5.4,4.2,16.6,2.3),(1.8,5.8,13.6,1.4),(4.9,5.9,14.2,1.5))];tr=9.5;R0=.50;NC=360;CS=(1.3,1.8);cells=(2,3)
A=lobes(L,420);nodes=[np.array([0,0,-.3])];par=[-1];d=np.array([0,0,1.]);step=.38
while nodes[-1][2]<tr:
    d=d+rng.normal(size=3)*np.array([.05,.05,0])*(1 if K=='oak' else .4);d/=np.linalg.norm(d);nodes.append(nodes[-1]+d*step);par.append(len(nodes)-2)
for it in range(170):
    T=cKDTree(np.array(nodes));ds,ix=T.query(A);
    if len(A)==0:break
    m=ds<60;pull={}
    for a,i in zip(A[m],ix[m]):v=a-nodes[i];pull.setdefault(i,[]).append(v/np.linalg.norm(v))
    add=0
    for i,vs in pull.items():
        v=np.sum(vs,0)+rng.normal(size=3)*.12+np.array([0,0,.10]);n=np.linalg.norm(v)
        if n<.05:continue
        p=nodes[i]+v/n*step
        if T.query(p)[0]<step*.45:continue
        nodes.append(p);par.append(i);add+=1
    if not add:break
    A=A[cKDTree(np.array(nodes)).query(A)[0]>.62]
N=np.array(nodes);par=np.array(par);ch=[[] for _ in N]
for i,p in enumerate(par):
    if p>=0:ch[p].append(i)
rad=np.zeros(len(N))
for i in range(len(N)-1,-1,-1):rad[i]=.012 if not ch[i] else sum(rad[c]**2.25 for c in ch[i])**(1/2.25)
rad*=R0/rad[2]
for i in range(len(N)):
    if par[i]<0 or N[i][2]<.8:rad[i]=max(rad[i],R0)
# bark tubes along each branch, thin twigs dropped (the boughs cover them)
V=[];F=[];UV=[]
def tube(ch_):
    pts=[Vector(N[i]) for i in ch_];rs=[rad[i] for i in ch_];m=max(3,min(9,int(2.6+rs[0]*17)));keep=[0];
    for k in range(1,len(pts)-1):
        if (k-keep[-1])>=(1 if rs[k]>.12 and pts[k].z<2 else 2 if rs[k]>.06 else 3):keep.append(k)
    keep.append(len(pts)-1);prev=None;v=0;L0=0
    for q,k in enumerate(keep):
        d=(pts[min(k+1,len(pts)-1)]-pts[max(k-1,0)]).normalized();u=Vector((1,0,0)) if prev is None else prev;u=(u-d*u.dot(d)).normalized();prev=u;w=d.cross(u);b=len(V)
        if q:L0+=(pts[k]-pts[keep[q-1]]).length
        for i in range(m+1):
            a=i/m*2*math.pi;r=rs[k];z=pts[k].z
            if z<2.2:fl=math.exp(-max(0,z)*(1.5 if K=='oak' else .8));r*=1+fl*((.55+.35*math.cos(a*5+1)) if K=='oak' else (.5+1.15*max(0,math.cos(a*4+.5))**1.5))
            V.append(pts[k]+(u*math.cos(a)+w*math.sin(a))*r);UV.append((i/m*max(1,round(rs[0]*5)),L0*.42))
        if q:
            for i in range(m):F.append((b-m-1+i,b-m+i,b+i+1,b+i))
stack=[(-1,0)]
while stack:
    p,i=stack.pop();c=[p] if p>=0 else [];c.append(i)
    while ch[c[-1]]:
        n=sorted(ch[c[-1]],key=lambda x:-rad[x]);
        for o in n[1:]:stack.append((c[-1],o))
        c.append(n[0])
    if len(c)>1 and rad[c[min(1,len(c)-1)]]>(.034 if K=="oak" else .05):tube(c)
print(K,'bark',len(F)*2,'nodes',len(N))
def obj(n,V,F,UV,m,nor=None,col=None):
    q=bpy.data.meshes.new(n);q.from_pydata([tuple(v) for v in V],[],F);u=q.uv_layers.new(name='UVMap')
    for l in q.loops:u.data[l.index].uv=UV[l.vertex_index]
    if col is not None:
        c=q.color_attributes.new('COLOR_0','FLOAT_COLOR','POINT')
        for i,x in enumerate(col):c.data[i].color=(x,x,x,1)
        q.color_attributes.active_color=c;q.color_attributes.render_color_index=0
    for p in q.polygons:p.use_smooth=True
    if nor is not None:q.normals_split_custom_set_from_vertices([tuple(x) for x in nor])
    o=bpy.data.objects.new(n,q);S.collection.objects.link(o);o.data.materials.append(m);return o
def img(m,path,alpha=False,vc=False):
    m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(path);b.inputs['Roughness'].default_value=.95;src=t.outputs[0]
    if vc:c=n.nodes.new('ShaderNodeVertexColor');c.layer_name='COLOR_0';x=n.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=1;n.links.new(src,x.inputs[6]);n.links.new(c.outputs[0],x.inputs[7]);src=x.outputs[2]
    n.links.new(src,b.inputs['Base Color'])
    if alpha:n.links.new(t.outputs[1],b.inputs['Alpha'])
bark=bpy.data.materials.new('Bark');img(bark,out+'bark.png');lm=bpy.data.materials.new('Leaves');img(lm,out+'atlas.png',True,True)
B=obj('Bark',V,F,UV,bark)
# leaves: ends of twigs plus fill through the crown shell
ends=[i for i in range(len(N)) if not ch[i]]+[i for i in range(len(N)) if len(ch[i])==1 and rad[i]<.03 and R.random()<.25];R.shuffle(ends);pts=[]
for i in ends:
    p=N[i]
    if all(np.linalg.norm(p-q[0])>(.30 if K=='oak' else .36) for q in pts):pts.append((p,i))
    if len(pts)>=NC:break
cen=np.array([[l[0],l[1],l[2]] for l in L]);cr=np.array([l[3] for l in L]);PT=np.array([p for p,_ in pts]);lo,hi=PT[:,2].min(),PT[:,2].max()
V=[];F=[];UV=[];NO=[];CO=[]
for p,i in pts:
    k=np.argmin(np.linalg.norm(cen-p,axis=1)/cr);o=Vector(p-cen[k]);o.z*=1.3;q=min(1,o.length/cr[k]);oo=Vector((p[0],p[1],(p[2]-(lo+hi)/2)*1.4));nn=(o.normalized()*.75+oo.normalized()*.5+Vector((0,0,.55))).normalized()
    up=(Vector(p-N[par[i]]).normalized()*.6+Vector((0,0,.55))+Vector((R.gauss(0,.25),R.gauss(0,.25),0))).normalized();f=(nn+Vector((R.gauss(0,.45),R.gauss(0,.45),R.gauss(0,.25)))).normalized();rt=up.cross(f)
    if rt.length<.2:rt=up.orthogonal()
    rt.normalize();f=rt.cross(up).normalized();s=R.uniform(*CS);c=R.choice(cells);u0,v0=(c%2)*.5,(1-c//2)*.5;ex=min(1,Vector(p-np.array([0,0,(lo+hi)/2])).length/ (np.linalg.norm(PT-np.array([0,0,(lo+hi)/2]),axis=1).max()));ao=(.40+.60*q)*(.62+.38*ex)*(.70+.30*(p[2]-lo)/(hi-lo));fl=R.random()<.5
    c0=Vector(p)-up*s*.35
    b=len(V)
    for jy in(0,1,2):
        for jx in(0,1,2):
            x=jx-1;y=jy;pos=c0+rt*x*s*.95+up*y*s*.95-f*(abs(x)*.34+(y-1)**2*.16)*s*.8;V.append(pos);uu=(1-jx/2 if fl else jx/2);UV.append((u0+.004+uu*.492,v0+.004+jy/2*.492));NO.append((nn+(rt*x*.45+up*(y-.8)*.35)).normalized());CO.append(ao*(.80+.13*y))
    for jy in(0,1):
        for jx in(0,1):F.append((b+jy*3+jx,b+jy*3+jx+1,b+jy*3+jx+4,b+jy*3+jx+3))
LF=obj('Leaves',V,F,UV,lm,NO,CO);SUN=Vector((.38,-.42,.82)).normalized();LIT=[c*(.50+.75*max(0,n.dot(SUN))) for c,n in zip(CO,NO)];la=LF.data.color_attributes.new('lit','FLOAT_COLOR','POINT')
for i,x in enumerate(LIT):la.data[i].color=(x,x,x,1)
print('leaf cards',len(pts),'tris',len(F)*2)
bpy.ops.export_scene.gltf(filepath=out+K+'.glb',export_format='GLB',export_materials='PLACEHOLDER',export_vertex_color='ACTIVE',export_all_vertex_colors=False)
# far views: leaves shown with their own soft light
LF.data.color_attributes.remove(LF.data.color_attributes['COLOR_0'])
n=lm.node_tree;n.nodes.clear();N_=n.nodes.new;ti=N_('ShaderNodeTexImage');ti.image=bpy.data.images['atlas.png'];vc=N_('ShaderNodeVertexColor');vc.layer_name='lit';mx=N_('ShaderNodeVectorMath');mx.operation='MULTIPLY';n.links.new(ti.outputs[0],mx.inputs[0]);n.links.new(vc.outputs[0],mx.inputs[1]);em=N_('ShaderNodeEmission');n.links.new(mx.outputs[0],em.inputs[0]);tb=N_('ShaderNodeBsdfTransparent');ms=N_('ShaderNodeMixShader');n.links.new(ti.outputs[1],ms.inputs[0]);n.links.new(tb.outputs[0],ms.inputs[1]);n.links.new(em.outputs[0],ms.inputs[2]);o_=N_('ShaderNodeOutputMaterial');n.links.new(ms.outputs[0],o_.inputs[0])
P=np.array([tuple(v) for v in V]);H=P[:,2].max()+.15;W=2*max(abs(P[:,0]).max(),abs(P[:,1]).max())+.1
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;cam.data.type='ORTHO';cam.data.clip_end=200
s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.data.energy=2.4;s.data.angle=.5;s.rotation_euler=(.6,.25,0);S.collection.objects.link(s);w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.7
S.render.engine='CYCLES';S.cycles.samples=48;S.cycles.transparent_max_bounces=40;S.cycles.use_denoising=False;S.render.film_transparent=True;S.view_settings.view_transform='Standard';S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
px=512;S.render.resolution_x=int(px*W/max(W,H));S.render.resolution_y=int(px*H/max(W,H));cam.data.ortho_scale=max(W,H)
for k,a in enumerate((0,math.pi/2)):
    cam.location=(math.sin(a)*60,-math.cos(a)*60,H/2);cam.rotation_euler=(math.pi/2,0,a);S.render.filepath=out+f'{K}_far{k}.png';bpy.ops.render.render(write_still=True)
print('FAR',K,'W',round(W,2),'H',round(H,2),S.render.resolution_x,S.render.resolution_y)
cam.data.type='PERSP';cam.data.lens=40;S.view_settings.view_transform='AgX';S.render.film_transparent=False;S.render.resolution_x=640;S.render.resolution_y=640;D=1.55*max(W,H);cam.location=(D*.45,-D*.9,1.7);cam.rotation_euler=(Vector((0,0,H*.5))-cam.location).to_track_quat('-Z','Y').to_euler();w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.62,.8,1);S.render.image_settings.color_mode='RGB';S.render.filepath=out+f'{K}_p.png';bpy.ops.render.render(write_still=True)
