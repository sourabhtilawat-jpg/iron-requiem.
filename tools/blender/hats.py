# headgear and beards for the Indian soldiers, modelled on the game's own head and baked to one small texture each
import bpy,bmesh,sys,math,time
import numpy as np
from mathutils import Vector,noise
K=sys.argv[1];out='hd/o';RES=512;t0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.render.engine='CYCLES'
O=Vector((0,-.022,1.755))   # game attaches here (Blender axes, face looks to -Y)
bpy.ops.import_scene.gltf(filepath='hd/us_plain.glb')
hd=[o for o in S.objects if o.type=='MESH' and any(m and m.name.startswith('Skin') for m in o.data.materials)][0]
bm=bmesh.new();dg=bpy.context.evaluated_depsgraph_get();me=hd.data
bm.from_mesh(me);bm.transform(hd.matrix_world);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0002);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z<1.5],context='VERTS');bm.normal_update()
from mathutils.bvhtree import BVHTree
BV=BVHTree.FromBMesh(bm)
for o in list(S.objects):bpy.data.objects.remove(o)
HI=[];LO=[]
def mk(n,V,F,l,col,rough=.9,smooth=True,kind='cloth'):
    m=bpy.data.meshes.new(n);m.from_pydata([tuple(v) for v in V],[],F);b=bmesh.new();b.from_mesh(m);bmesh.ops.recalc_face_normals(b,faces=b.faces);
    if n=='band' and sum(f.normal.dot(f.calc_center_median()-Vector((0,-.01,1.74))) for f in b.faces)<0:bmesh.ops.reverse_faces(b,faces=b.faces)
    b.to_mesh(m);b.free();o=bpy.data.objects.new(n,m);S.collection.objects.link(o)
    if smooth:
        for p in m.polygons:p.use_smooth=True
    mt=bpy.data.materials.get(n+'M') or bpy.data.materials.new(n+'M');mt['c']=col;mt['r']=rough;mt['k']=kind;m.materials.append(mt);l.append(o);return o
def grid(f,nu,nv,wrap=True):
    V=[];F=[]
    for j in range(nv+1):
        for i in range(nu):V.append(f(i/nu if wrap else i/(nu-1),j/nv))
    for j in range(nv):
        for i in range(nu if wrap else nu-1):F.append((j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+(i+1)%nu,(j+1)*nu+i))
    return V,F
def ss(a,b,v):t=min(1,max(0,(v-a)/(b-a)));return t*t*(3-2*t)
def pagri(det):
    def f(u,v):   # u angle (0 = front), v 0 bottom .. 1 crown
        th=(u*2-1)*math.pi if True else 0;a=th;ab=abs(a)/math.pi;fr=math.cos(a)
        z0=1.700+.004*fr-.050*ss(.45,1,ab)+.016*max(0,1-ab*6) # brow, dips behind the ears
        h=.142+.034*max(0,fr)**1.5*(1-ss(.55,1,v))*1.0                                # taller at the front
        w=max(0,1-v**3.1)**.52            # bulges, then closes over the crown
        belly=1+.10*math.sin(math.pi*min(1,v*1.5))
        rx,ry=.104*belly*w,(.127-.009*ss(.5,1,ab))*belly*w
        top=1.858;z=z0+h*(1-(1-v)**1.18);z=z+(top-z)*ss(.45,1,v);tuck=.885+.115*ss(0,.16,v);rx*=tuck;ry*=tuck;r=0
        # cloth layers: a V at the brow, each turn lapping the one under it, left and right interleaved
        L=(v+.62*ab*(1-v*.35))*5.4+(.5 if a<0 else 0);s=L-math.floor(L);lay=(1-s)**.8*ss(0,.07,s);env=ss(0,.03,v)*(1-ss(.72,.97,v));am=.0115*env
        r+=am*lay
        if det:
            p=Vector((math.sin(a)*3,math.cos(a)*3,v*5));r+=.0028*noise.noise(p*1.3)*env
            r+=(.0010)*math.sin((L*5+noise.noise(p*2.1)*1.2)*math.tau)*env
        cy=-.012+.012*v;return Vector((math.sin(a)*(rx+r),cy-math.cos(a)*(ry+r),z))
    return f
def head_shell(mask,off,hi,ext=None):   # a layer lifted off the head where mask(p,n)>0
    b=bm.copy()
    if hi:bmesh.ops.subdivide_edges(b,edges=b.edges,cuts=1,use_grid_fill=True);b.normal_update()
    b.verts.ensure_lookup_table();M=[mask(v.co,v.normal) for v in b.verts];keep=[m>0 for m in M]
    pos=[]
    for v,m in zip(b.verts,M):
        t=ss(0,.35,m);d=v.normal*off(v.co)*t-v.normal*.0012*(1-t);q=v.co+d
        if ext:q=q+ext(v.co)*t
        if hi:q=q+v.normal*(noise.noise(Vector((q.x*330,q.y*330,q.z*75)))*.0016+noise.noise(q*90)*.0018)*t
        pos.append(q)
    for v,q in zip(b.verts,pos):v.co=q
    bmesh.ops.delete(b,geom=[v for v,k in zip(b.verts,keep) if not k],context='VERTS')
    V=[v.co.copy() for v in b.verts];ix={v:i for i,v in enumerate(b.verts)};F=[[ix[v] for v in f.verts] for f in b.faces];b.free();return V,F
def beard(col=(.018,.014,.012)):
    # full beard: cheeks from the ear down, chin and under-jaw, mouth left clear
    def mask(p,n):
        x,y,z=abs(p.x),p.y,p.z;line=1.622+.045*ss(.045,.085,x)      # upper edge rises to the ear
        m=min((line-z)/.012,(-.0-y+.035)/.02,(z-1.548-.040*ss(-.065,-.005,y))/.012)
        if x>.074:m=min(m,(-.022-y)/.01)
        mouth=((p.x/.027)**2+((z-1.6245)/.0095)**2);
        if y<-.08:m=min(m,(mouth-1)*1.2)
        return m
    def off(p):return .004+.012*ss(1.60,1.55,p.z)*ss(.03,-.07,p.y)+.003
    ext=lambda p:Vector((0,-.004,-.016*ss(1.585,1.545,p.z)*ss(.0,-.08,p.y)))
    for hi in(1,0):
        V,F=head_shell(mask,off,hi,ext);mk('beard',V,F,HI if hi else LO,col,.75,kind='hair')
    tache(col)
def tache(col,up=.010,w=.047,th=.0062):
    for hi in(1,0):
        for s in(-1,1):
            def f(u,v,s=s):
                x=s*(.0015+w*v);z=1.6345-.004*math.sin(v*math.pi)+up*v**2.2;h=BV.ray_cast(Vector((x,-.3,z)),Vector((0,1,0)));y=(h[0].y if h[0] else -.10)-.0022;r=th*(math.sin(math.pi*min(1,.16+v*.84))**.7+.02)*(1-.35*v);a=u*math.tau
                j=(noise.noise(Vector((x*160,math.cos(a)*3+math.sin(a)*5,z*200)))*.0012 if hi else 0);return Vector((x,y-math.sin(a)*(r*.6+j),z+math.cos(a)*(r+j)))
            nu,nv=(14,40) if hi else (7,8);V,F=grid(f,nu,nv);F+=[tuple(range(nu)),tuple(range(nu*nv,nu*nv+nu))];mk('tache',V,F,HI if hi else LO,col,.7,kind='hair')
def hair(col=(.014,.011,.010)):
    def mask(p,n):
        z,y,x=p.z,p.y,abs(p.x);ear=((y+.004)/.026)**2+((z-1.655)/.040)**2
        m=min((z-(1.700-.085*ss(-.06,.055,y)))/.012,(y+.075+.35*max(0,z-1.70))/.012)
        if x>.070:m=min(m,(ear-1)*1.5)
        return m
    for hi in(1,0):V,F=head_shell(mask,lambda p:.0042,hi);mk('hair',V,F,HI if hi else LO,col,.6,kind='hair')
if K=='pagri':
    f=pagri(1);V,F=grid(f,420,190);mk('wrap',V,F,HI,(.8,.8,.8));f=pagri(0);V,F=grid(f,52,26);mk('wrap',V,F,LO,(.8,.8,.8))
    # the small under-turban showing at the brow
    def pk(det):
        def g(u,v):a=(u*2-1)*.62;h=BV.ray_cast(Vector((math.sin(a)*.4,-.4*math.cos(a),1.700+v*.03)),Vector((-math.sin(a),math.cos(a),0)));r=(h[0] if h[0] else Vector((math.sin(a)*.09,-.1,1.7)));d=Vector((math.sin(a),-math.cos(a),0));z=1.696+.03*v-.012*abs(u*2-1)+.010*(1-abs(u*2-1));return Vector((r.x,r.y,z))+d*.0035
        return g
    pass
    beard();hair()
if K=='brodie':
    def shell(rim,top):
        def g(u,v):
            a=u*math.tau;c,s=math.cos(a),math.sin(a)
            if v<.62:q=v/.62;r=math.sin(q*math.pi/2)**.86;z=.076*math.cos(q*math.pi/2)**.72;X,Y=.112*r,.130*r
            else:q=(v-.62)/.38;X,Y=.112+.040*q,.130+.040*q;z=-.004*q-.010*q*q*(1+.4*s*s)
            return Vector((s*X*1.02,-.010+c*Y,1.728+z+top))
        return g
    for l,n in((HI,(96,60)),(LO,(28,14))):
        V,F=grid(shell(0,0),*n);a=len(V);V2,F2=grid(shell(0,-.0035),*n);nu=n[0];rim=[(n[1]*nu+i,n[1]*nu+(i+1)%nu,a+n[1]*nu+(i+1)%nu,a+n[1]*nu+i) for i in range(nu)]
        mk('steel',V+V2,F+[tuple(a+i for i in f[::-1]) for f in F2]+rim,l,(.8,.8,.8),.72,kind='steel')
    # leather liner band and chin strap that follows the jaw
    def strap(det):
        def g(u,v):
            a=(u*2-1);x=math.sin(a*1.57);ang=a*1.62;z=1.722-.178*math.cos(ang)**.8 if abs(a)<.97 else 1.722;d=Vector((math.sin(ang),-.42*math.cos(ang)-.02,0)).normalized()
            h=BV.ray_cast(Vector((0,-.02,z))+d*.4,-d);p=h[0] if h[0] else Vector((d.x*.085,-.02+d.y*.09,z));return p+d*.003+Vector((0,(v-.5)*.013,(.5-v)*.006*math.cos(ang)))
        return g
    for l,n in((HI,(120,3)),(LO,(30,1))):V,F=grid(strap(0),*n,wrap=False);mk('strap',V,F,l,(.20,.13,.07),kind='steel')
    hair();tache((.016,.013,.011),.004,.036,.0052)
if K=='slouch':
    tilt=.13
    def g0(off,det):
        def g(u,v):
            a=u*math.tau;c,s=math.cos(a),math.sin(a)
            if v<.62:
                q=v/.62
                if q<.5:k=q/.5;r=k;z=.094-.016*(1-k)**1.2*(1+.0*c)-.010*math.exp(-(s*k*3)**2)*(1-k*.2)
                else:k=(q-.5)/.5;r=1+.13*k;z=.094*(1-k)-.0*k
                X,Y=.090*r,.108*r
                if .4<q<.62:X*=.985;Y*=.985
            else:
                q=(v-.62)/.38;X,Y=.1017+.082*q,.122+.080*q;z=-.006*q+.018*q*q*s*s-.012*q*q*c*c
            x,y,z=s*X,c*Y,z+off
            if det:p=Vector((x*22,y*22,z*22));n=noise.noise(p)*.0016+noise.noise(p*3)*.0006;x+=s*n;y+=c*n;z+=n
            x,z=x*math.cos(tilt)+z*math.sin(tilt),z*math.cos(tilt)-x*math.sin(tilt);return Vector((x,y-.010,1.732+z))
        return g
    for l,n,d in((HI,(120,90),1),(LO,(30,17),0)):
        V,F=grid(g0(0,d),*n);a=len(V);V2,F2=grid(g0(-.003,d),*n);nu=n[0];rim=[(n[1]*nu+i,n[1]*nu+(i+1)%nu,a+n[1]*nu+(i+1)%nu,a+n[1]*nu+i) for i in range(nu)];mk('felt',V+V2,F+[tuple(a+i for i in f[::-1]) for f in F2]+rim,l,(.8,.8,.8))
        def band(u,v):
            a=u*math.tau;X,Y=.1035-.0065*v+.0035,.124-.0065*v+.0035;w=.0015*math.sin(v*math.pi*4) if d else 0;x,y,z=math.sin(a)*(X+w),math.cos(a)*(Y+w),.003+.026*v;x,z=x*math.cos(tilt)+z*math.sin(tilt),z*math.cos(tilt)-x*math.sin(tilt);return Vector((x,y-.010,1.732+z))
        V,F=grid(band,n[0],12 if d else 1);mk('band',V,F,l,(.50,.42,.28))
    hair()
# ---- bake high to low
for o in LO:o.hide_render=False
bpy.ops.object.select_all(action='DESELECT')
def join(l,n):
    bpy.ops.object.select_all(action='DESELECT')
    for o in l:o.select_set(True)
    bpy.context.view_layer.objects.active=l[0];bpy.ops.object.join();o=bpy.context.object;o.name=o.data.name=n;return o
hi=join(HI,'hi');lo=join(LO,'gear')
bpy.ops.object.select_all(action='DESELECT');lo.select_set(True);bpy.context.view_layer.objects.active=lo;bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.quads_convert_to_tris();bpy.ops.uv.smart_project(angle_limit=math.radians(58),island_margin=.006);bpy.ops.object.mode_set(mode='OBJECT')
SL=[]
for m in list(hi.data.materials):
    if m.name in [x[0].name for x in SL]:continue
    m.use_nodes=True;n=m.node_tree;n.nodes.clear();L=n.links.new;N=n.nodes.new
    ao=N('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.02 if m['k']!='steel' else .05;ao.samples=16;g=N('ShaderNodeNewGeometry');mp=N('ShaderNodeMapping');L(g.outputs['Position'],mp.inputs[0]);mp.inputs[3].default_value=(1,1,.25) if m['k']=='hair' else (1,1,1)
    nz=N('ShaderNodeTexNoise');L(mp.outputs[0],nz.inputs['Vector']);nz.inputs['Scale'].default_value={'hair':330,'cloth':55,'steel':38}[m['k']];nz.inputs['Detail'].default_value=8
    r=N('ShaderNodeMapRange');L(nz.outputs[0],r.inputs[0]);r.inputs[1].default_value=.3;r.inputs[2].default_value=.7;r.inputs[3].default_value=.45 if m['k']=='hair' else .80;r.inputs[4].default_value=1.9 if m['k']=='hair' else 1.08
    pw=N('ShaderNodeMath');pw.operation='POWER';L(ao.outputs['AO'],pw.inputs[0]);pw.inputs[1].default_value=1.25
    mu=N('ShaderNodeMath');mu.operation='MULTIPLY';L(pw.outputs[0],mu.inputs[0]);L(r.outputs[0],mu.inputs[1]);v=N('ShaderNodeVectorMath');v.operation='SCALE';v.inputs[0].default_value=tuple(m['c']);L(mu.outputs[0],v.inputs['Scale'])
    em=N('ShaderNodeEmission');L(v.outputs[0],em.inputs[0]);ou=N('ShaderNodeOutputMaterial');L(em.outputs[0],ou.inputs[0]);SL.append((m,))
bk=bpy.data.materials.new('Gear_'+K);bk.use_nodes=True;lo.data.materials.clear();lo.data.materials.append(bk)
for p in lo.data.polygons:p.material_index=0
nn=bk.node_tree;b=nn.nodes['Principled BSDF'];IM={}
for name,typ in(('col','EMIT'),('nrm','NORMAL')):
    im=bpy.data.images.new(f'{K}_{name}',RES,RES);im.colorspace_settings.name='sRGB' if name=='col' else 'Non-Color';t=nn.nodes.new('ShaderNodeTexImage');t.image=im;nn.nodes.active=t;IM[name]=t
    bpy.ops.object.select_all(action='DESELECT');hi.select_set(True);lo.select_set(True);bpy.context.view_layer.objects.active=lo;S.cycles.samples=24 if name=='col' else 8;S.render.bake.margin=6
    bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=.008,max_ray_distance=.022);im.filepath_raw=f'{out}/{K}_{name}.png';im.file_format='PNG';im.save()
nn.links.new(IM['col'].outputs[0],b.inputs['Base Color']);nm=nn.nodes.new('ShaderNodeNormalMap');nn.links.new(IM['nrm'].outputs[0],nm.inputs['Color']);nn.links.new(nm.outputs[0],b.inputs['Normal']);b.inputs['Roughness'].default_value=.62 if K=='brodie' else .93
bpy.data.objects.remove(hi);from mathutils import Matrix
lo.data.transform(Matrix.Translation(-O));bpy.ops.export_scene.gltf(filepath=f'{out}/{K}_raw.glb',export_format='GLB')
print('DONE',K,len(lo.data.polygons),'tris',round(time.time()-t0))
