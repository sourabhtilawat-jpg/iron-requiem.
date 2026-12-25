# leafy boughs, palm fronds, banana leaf, bamboo spray: modelled leaf by leaf, rendered to cut-out textures
import bpy,math,random,sys
from mathutils import Vector,Matrix,Quaternion
K,out,W,H=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]);sd=int(sys.argv[5]);R=random.Random(sd)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
V=[];F=[];C=[];TV=[];TF=[]
def leafshape(kind):
    if kind=='oak':
        P=[];n=26
        for i in range(n+1):
            t=i/n;w=(.10+.30*math.sin(math.pi*min(1,t**.85*1.02))**.8*(.72+.42*abs(math.sin(t*math.pi*4.3)))) if 0<t<1 else .0
            P.append((t,w))
        return P,1.25
    if kind=='jung':return [(i/12,.27*math.sin(math.pi*(i/12)**.8)**.9 if 0<i<12 else 0) for i in range(13)],1.1
    if kind=='bam':return [(i/8,.075*math.sin(math.pi*(i/8)**.6)**.8 if 0<i<8 else 0) for i in range(9)],1
    return [(i/10,.2*math.sin(math.pi*i/10)) for i in range(11)],1
def leaf(p,d,n,L,kind,col):   # p base, d direction, n face normal
    P,a=leafshape(kind);d=d.normalized();s=d.cross(n).normalized();n=s.cross(d).normalized();dr=R.uniform(.05,.32);cup=R.uniform(.12,.38);b=len(V)
    for t,w in P:
        c=p+d*L*t-n*L*dr*t*t
        for q in(-1,0,1):V.append(c+s*q*w*L+n*abs(q)*w*L*cup)
    for i in range(len(P)-1):
        for q in(0,1):F.append((b+i*3+q,b+i*3+q+1,b+i*3+q+4,b+i*3+q+3));C.append(col)
def twig(a,b,r0,r1):
    d=(b-a);
    if d.length<1e-5:return
    d.normalize();u=d.orthogonal().normalized();w=d.cross(u);n=len(TV)
    for c,r in((a,r0),(b,r1)):TV.extend([c+(u*math.cos(k/5*6.283)+w*math.sin(k/5*6.283))*r for k in range(5)])
    TF.extend([(n+k,n+(k+1)%5,n+5+(k+1)%5,n+5+k) for k in range(5)])
def g(s):return R.gauss(0,s)
VIEW=(0,-1,0)
if K in('oak','jung'):
    pal=[(.060,.105,.022),(.085,.135,.030),(.115,.160,.040),(.045,.080,.018)] if K=='oak' else [(.030,.085,.022),(.045,.110,.028),(.075,.145,.035),(.022,.060,.016)]
    def grow(p,d,L,r,lv):
        n=6
        for i in range(n):
            d=(d+Vector((g(.16),g(.12),g(.12)+.03))).normalized();q=p+d*L/n;twig(p,q,r,r*.85);p=q;r*=.85
            if lv<2 and i>0:
                for sgn in(-1,1):
                    if R.random()<.9:e=(d*.75+Vector((d.z*sgn,g(.35),-d.x*sgn))*.85+Vector((0,0,.08))).normalized();grow(p,e,L*R.uniform(.50,.78)*(1-.10*i),r*.62,lv+1)
            if lv>=1 and R.random()<.62:
                for _ in range(1 if lv==1 else 2):
                    e=(d*.5+Vector((g(.7),g(.55)-.25,g(.7)))).normalized();nn=(Vector((g(.45),-.75,.55+g(.35)))).normalized();leaf(p,e,nn,R.uniform(.075,.120)*(1 if K=='oak' else 1.5),K,R.choice(pal))
        for a in range(3 if R.random()<.7 else 0):
            an=a/5*6.283+g(.3);e=(d*.45+Vector((math.cos(an),g(.4)-.2,math.sin(an)))*.9).normalized();leaf(p,e,Vector((g(.4),-.7,.6+g(.3))).normalized(),R.uniform(.085,.130)*(1 if K=='oak' else 1.5),K,R.choice(pal))
    grow(Vector((0,0,-.62)),Vector((0,0,1)),.98,.016,0);grow(Vector((0,0,-.62)),Vector((-.60,-.1,.75)).normalized(),.86,.012,0);grow(Vector((0,0,-.62)),Vector((.62,-.1,.72)).normalized(),.86,.012,0)
    box=(-1.06,1.06,-.80,1.32)
if K=='palm':  # frond, stem at the bottom
    pal=[(.055,.105,.022),(.075,.130,.028),(.100,.150,.036)];twig(Vector((0,0,0)),Vector((0,0,1.95)),.018,.004)
    for i in range(74):
        t=i/74;z=.10+1.86*t;L=.50*math.sin(math.pi*(.12+.80*t))**.7+.05
        for s in(-1,1):
            d=Vector((s,g(.12),.55+.55*t+g(.06))).normalized();p=Vector((0,0,z));b=len(V);n=Vector((0,-1,0));w=.0135;sg=5;sag=R.uniform(.05,.22);col=R.choice(pal) if R.random()<.93 else (.20,.16,.07);side=d.cross(n).normalized()
            for k in range(sg+1):u=k/sg;c=p+d*L*u+Vector((0,0,-sag*L*u*u));ww=w*(1-u**3)*(.5+.5*min(1,u*6));V.extend([c-side*ww,c+n*ww*.5,c+side*ww])
            for k in range(sg):
                for q in(0,1):F.append((b+k*3+q,b+k*3+q+1,b+k*3+q+4,b+k*3+q+3));C.append(col)
    box=(-.54,.54,0,2.16)
if K=='banana':
    twig(Vector((0,-.004,0)),Vector((0,-.004,1.96)),.022,.006);n=90
    for s in(-1,1):
        tear=[R.random()<.16 for _ in range(n)];off=0
        for i in range(n):
            t=i/n;w0=.45*math.sin(math.pi*min(1,.06+t*.95)**.75)**.55;t1=(i+1)/n;w1=.45*math.sin(math.pi*min(1,.06+t1*.95)**.75)**.55
            if tear[i]:off=g(.03)
            b=len(V);z0,z1=.05+1.9*t,.05+1.9*t1+.001;rib=.012*math.sin(i*1.9);e=.012 if tear[i] else 0
            V.extend([Vector((0,0,z0)),Vector((s*w0*.5,rib,z0+.06)),Vector((s*w0,rib+off,z0+.13+off+e)),Vector((s*w1,rib+off,z1+.13+off)),Vector((s*w1*.5,rib,z1+.06)),Vector((0,0,z1))]);c=(.075+.02*math.sin(i*1.9)+g(.004),.150+.02*math.sin(i*1.9),.030);ed=c if R.random()<.88 else (.17,.13,.05)
            F.extend([(b,b+1,b+4,b+5),(b+1,b+2,b+3,b+4)]);C.extend([c,ed])
    box=(-.54,.54,0,2.16)
if K=='bam':
    pal=[(.085,.130,.030),(.110,.155,.040),(.065,.100,.024)]
    for k in range(9):
        p=Vector((g(.04),0,-.9));d=Vector((g(.45),g(.1),1)).normalized()
        for i in range(9):
            q=p+d*.19;twig(p,q,.006,.005);p=q;d=(d+Vector((g(.12),0,-.07))).normalized()
            for _ in range(5):e=(d*.6+Vector((g(.8),g(.3),g(.5)-.25))).normalized();leaf(p,e,Vector((g(.5),-.8,.4)).normalized(),R.uniform(.20,.34),'bam',R.choice(pal))
    box=(-.98,.98,-.95,1.55)
m=bpy.data.meshes.new('l');m.from_pydata([tuple(v) for v in V],[],F);ca=m.color_attributes.new('c','FLOAT_COLOR','CORNER')
j=0
for f,c in zip(m.polygons,C):
    for _ in range(f.loop_total):ca.data[j].color=(*c,1);j+=1
    f.use_smooth=True
o=bpy.data.objects.new('l',m);S.collection.objects.link(o);mt=bpy.data.materials.new('l');mt.use_nodes=True;n=mt.node_tree;n.nodes.clear();N=n.nodes.new;Ln=n.links.new;at=N('ShaderNodeVertexColor');at.layer_name='c';d=N('ShaderNodeBsdfDiffuse');tr=N('ShaderNodeBsdfTranslucent');gl=N('ShaderNodeBsdfGlossy');gl.inputs['Roughness'].default_value=.45;a1=N('ShaderNodeMixShader');a1.inputs[0].default_value=.34;a2=N('ShaderNodeMixShader');a2.inputs[0].default_value=.035 if K!='jung' else .06;ou=N('ShaderNodeOutputMaterial')
for q in(d,tr):Ln(at.outputs[0],q.inputs[0])
Ln(d.outputs[0],a1.inputs[1]);Ln(tr.outputs[0],a1.inputs[2]);Ln(a1.outputs[0],a2.inputs[1]);Ln(gl.outputs[0],a2.inputs[2]);Ln(a2.outputs[0],ou.inputs[0]);m.materials.append(mt)
if TV:
    m=bpy.data.meshes.new('t');m.from_pydata([tuple(v) for v in TV],[],TF);o=bpy.data.objects.new('t',m);S.collection.objects.link(o);mt=bpy.data.materials.new('t');mt.use_nodes=True;mt.node_tree.nodes['Principled BSDF'].inputs[0].default_value=(.085,.060,.036,1) if K in('oak','jung') else (.13,.16,.05,1);m.materials.append(mt)
x0,x1,z0,z1=box;cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=max(x1-x0,z1-z0);cam.location=((x0+x1)/2,-6,(z0+z1)/2);cam.rotation_euler=(math.pi/2,0,0)
s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.data.energy=2.2;s.data.angle=.7;s.rotation_euler=(.75,.25,0);S.collection.objects.link(s);w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=1.75
S.render.engine='CYCLES';S.cycles.samples=64;S.cycles.use_denoising=False;S.render.film_transparent=True;S.view_settings.view_transform='Standard';S.render.resolution_x=W;S.render.resolution_y=H;S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.render.filepath=out;bpy.ops.render.render(write_still=True);print('DONE',K,len(F))
