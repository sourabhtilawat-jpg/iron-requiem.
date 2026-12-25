# distant landscape strips: 180 degrees, tiling twice round the player. Packed: R light, G distance haze, B material, A cover
import bpy,sys,math,random,time
import numpy as np
from mathutils import noise,Vector
K=sys.argv[1];W=int(sys.argv[2]);t0=time.time();rd=random.Random(5+len(K)*7+ord(K[0]));rng=np.random.default_rng(ord(K[0])*31+ord(K[1]))
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
OFF=ord(K[0])*3.7
def fb(x,y,o=5,g=.5):
    a=1;s=0;t=0
    for i in range(o):s+=a*noise.noise(Vector((x,y,OFF+i*9.1)));t+=a;a*=g;x*=2.03;y*=2.03
    return s/t
def P2(th,r): # periodic in pi: walk a circle twice
    return math.cos(2*th),math.sin(2*th)
def height(th,r):
    c,s=P2(th,r);k=r/1000;n=fb(c*2.4+k*.55,s*2.4+k*.35);m=fb(c*6+k*1.9+30,s*6-k*1.1);rm=lambda v:1-abs(v)*2
    if K=='farm':return max(0,(k-.45)*20*(1+n*1.6))+18*n*min(1,k)+6*m+(max(0,k-2.2)*46*max(0,.35+n))
    if K=='city':return max(0,(k-.9)*42*(.7+n*2.2))+5*m
    if K=='mount':return max(0,(k-.45))*165*(.62+.65*rm(fb(c*2.1+k*.35,s*2.1+k*.2,4))*.9+.25*n)+20*m*k
    if K=='desert':
        q=fb(c*2.6+k*.35,s*2.6+k*.5,4);me=min(1,max(0,(q-.10)*9))*(1 if k>1.1 else 0);return 9*n*min(1,k*1.5)+max(0,k-.8)*9+me*(70+k*28)+(6*m*me)
    if K=='italy':return max(0,(k-.5))*120*(.55+.75*rm(fb(c*1.7+k*.3,s*1.7+k*.2,5))*.85)+16*m*k
    if K=='jungle':return max(0,(k-.55))*175*(.35+1.1*rm(fb(c*2.2+k*.4,s*2.2+k*.25,4))*.8)+14*m*min(1,k)
Rs=[260*(1.032**i) for i in range(104)];Rs=[r for r in Rs if r<6500];NA=1800
V=[];Hh={}
for i,r in enumerate(Rs):
    for j in range(NA//2):
        th=j/NA*2*math.pi;V.append((r,th,height(th,r)))
A=np.array(V).reshape(len(Rs),NA//2,3);A2=np.concatenate([A,A],1);th=np.arange(NA)/NA*2*np.pi
X=A2[:,:,0]*np.cos(th);Y=A2[:,:,0]*np.sin(th);Z=A2[:,:,2]
me=bpy.data.meshes.new('t');vs=np.stack([X,Y,Z],-1).reshape(-1,3)
F=[(i*NA+j,i*NA+(j+1)%NA,(i+1)*NA+(j+1)%NA,(i+1)*NA+j) for i in range(len(Rs)-1) for j in range(NA)];me.from_pydata(vs.tolist(),[],F);me.shade_smooth()
T=bpy.data.objects.new('t',me);S.collection.objects.link(T)
def hz_at(th,r):return height(th%math.pi,r)
def mat(name,alb,mid,var=0,scale=.02):
    m=bpy.data.materials.new(name);m.use_nodes=True;m['a']=alb;m['m']=mid;m['v']=var;m['s']=scale;return m
M={'ground':mat('ground',.42,.0,.5,.006),'tree':mat('tree',.30,1.,.35,.05),'wall':mat('wall',.62,.35,.2,.05),'roof':mat('roof',.26,.45,.2,.05),'rock':mat('rock',.5,.2,.6,.012),'field':mat('field',.5,.62,.4,.01)}
me.materials.append(M['ground' if K!='jungle' else 'tree']);me.materials.append(M['field']);me.materials.append(M['rock'])
nf=len(F)
if K=='farm': # patchwork of fields
    idx=np.zeros(nf,int)
    for i in range(len(Rs)-1):
        for j in range(NA):
            r=Rs[i];q=(j%(NA//2));a=int(q/900*46+ (int(r/170)%2)*.5);b=int(r/170);idx[i*NA+j]=1 if ((a*7919+b*104729)%7)<3 else 0
    me.polygons.foreach_set('material_index',idx)
if K in('desert','italy','mount'):
    no=np.zeros(nf*3);me.polygons.foreach_get('normal',no);sl=no.reshape(-1,3)[:,2];me.polygons.foreach_set('material_index',np.where(sl<(.80 if K!='mount' else .72),2,0).astype(int))
def mesh(n,V,F,m):
    q=bpy.data.meshes.new(n);q.from_pydata([tuple(v) for v in V],[],F);q.materials.append(M[m]);o=bpy.data.objects.new(n,q);S.collection.objects.link(o);return o
def inst(obj,pts): # vertex instancing
    if not pts:bpy.data.objects.remove(obj);return
    q=bpy.data.meshes.new('p');q.from_pydata(pts,[],[]);o=bpy.data.objects.new('p',q);S.collection.objects.link(o);obj.parent=o;o.instance_type='VERTS'
def blob(sz,sd,kind):
    if kind=='fir':
        V=[];F=[];n=9
        for t in range(5):
            z0=sz*(.10+.17*t);r=sz*.20*(1-t/5.4);b=len(V)
            for i in range(n):V.append((math.cos(i/n*6.283+t)*r*(1+.25*((i*7+sd)%3-1)),math.sin(i/n*6.283+t)*r,z0-sz*.02*((i+sd)%2)))
            V.append((0,0,z0+sz*.30));F+=[(b+i,b+(i+1)%n,b+n) for i in range(n)]
        return mesh('fir',V,F,'tree')
    if kind=='palm':
        V=[(-.12,0,0),(.12,0,0),(.1+sz*.05,0,sz*.8),(-.1+sz*.05,0,sz*.8)];F=[(0,1,2,3)]
        for i in range(11):
            a=i/11*6.283;b=len(V);d=(math.cos(a),math.sin(a));L=sz*.36;c=(sz*.05,0,sz*.8);w=sz*.045
            for t,zz in((0,0),(.35,.10),(.7,.05),(1,-.16)):V+=[(c[0]+d[0]*L*t-d[1]*w*(1-t),c[1]+d[1]*L*t+d[0]*w*(1-t),c[2]+sz*zz),(c[0]+d[0]*L*t+d[1]*w*(1-t),c[1]+d[1]*L*t-d[0]*w*(1-t),c[2]+sz*zz)]
            F+=[(b+k*2,b+k*2+1,b+k*2+3,b+k*2+2) for k in range(3)]
        return mesh('palm',V,F,'tree')
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1);o=bpy.context.object;o.data.materials.append(M['tree']);tall=kind=='tall'
    for v in o.data.vertices:
        p=v.co.copy();d=1+.42*noise.noise(p*1.7+Vector((sd*3.1,0,0)))+.24*noise.noise(p*4.1+Vector((0,sd,0)))+.12*noise.noise(p*9);v.co=Vector((p.x*d*sz*.52,p.y*d*sz*.52,(p.z*d*(.36 if tall else .44)+(.78 if tall else .50))*sz))
    if tall:
        b=o.data;import bmesh;bm=bmesh.new();bm.from_mesh(b);r=bmesh.ops.create_cone(bm,segments=5,radius1=sz*.03,radius2=sz*.02,depth=sz*.7);[setattr(v,'co',v.co+Vector((0,0,sz*.35))) for v in r['verts']];bm.to_mesh(b);bm.free()
    return o
def scatter(kind,sizes,n,test,r0,r1,pw=1.0):
    for q,sz in enumerate(sizes):
        pts=[]
        tr=0
        while len(pts)<n and tr<n*14:
            tr+=1;th=rd.uniform(0,math.pi);r=r0*(r1/r0)**(rd.random()**pw)
            if test(th,r):
                z=hz_at(th,r)-sz*.06
                for k in(0,math.pi):pts.append((r*math.cos(th+k),r*math.sin(th+k),z))
        inst(blob(sz,q+1,kind),pts)
def wood(th,r,t,f=5):c,s=P2(th,r);return fb(c*f+r/420,s*f-r/610,3)>t
def box(V,F,cx,cy,cz,w,d,h,a,roof,MI,mans=False):
    ca,sa=math.cos(a),math.sin(a);f=lambda x,y,z:(cx+x*ca-y*sa,cy+x*sa+y*ca,cz+z);b=len(V)
    V+=[f(-w,-d,0),f(w,-d,0),f(w,d,0),f(-w,d,0),f(-w,-d,h),f(w,-d,h),f(w,d,h),f(-w,d,h)];F+=[(b,b+1,b+5,b+4),(b+1,b+2,b+6,b+5),(b+2,b+3,b+7,b+6),(b+3,b,b+4,b+7)];MI+=[0]*4
    if mans:V+=[f(-w*.8,-d*.8,h+roof),f(w*.8,-d*.8,h+roof),f(w*.8,d*.8,h+roof),f(-w*.8,d*.8,h+roof)];F+=[(b+4,b+5,b+9,b+8),(b+5,b+6,b+10,b+9),(b+6,b+7,b+11,b+10),(b+7,b+4,b+8,b+11),(b+8,b+9,b+10,b+11)];MI+=[1]*5
    else:V+=[f(-w*1.05,0,h+roof),f(w*1.05,0,h+roof)];F+=[(b+4,b+5,b+9,b+8),(b+6,b+7,b+8,b+9),(b+5,b+6,b+9),(b+7,b+4,b+8)];MI+=[1,1,0,0]
def town(items):
    V=[];F=[];MI=[]
    for it in items:
        th,r,w,d,h,ro,a,ms=it
        for k in(0,math.pi):box(V,F,r*math.cos(th+k),r*math.sin(th+k),hz_at(th,r)-1,w,d,h,a+k,ro,MI,ms)
    o=mesh('town',V,F,'wall');o.data.materials.append(M['roof']);o.data.polygons.foreach_set('material_index',MI)
def spire(th,r,h):
    V=[];F=[];MI=[]
    for k in(0,math.pi):
        cx,cy,cz=r*math.cos(th+k),r*math.sin(th+k),hz_at(th,r)-1;box(V,F,cx,cy,cz,3.2,3.2,h*.55,th,0.1,MI,True);b=len(V);V+=[(cx-3.4,cy-3.4,cz+h*.55),(cx+3.4,cy-3.4,cz+h*.55),(cx+3.4,cy+3.4,cz+h*.55),(cx-3.4,cy+3.4,cz+h*.55),(cx,cy,cz+h)];F+=[(b,b+1,b+4),(b+1,b+2,b+4),(b+2,b+3,b+4),(b+3,b,b+4)];MI+=[1]*4;box(V,F,cx+9*math.cos(th+k),cy+9*math.sin(th+k),cz,11,5.5,h*.24,th,6,MI)
    o=mesh('sp',V,F,'wall');o.data.materials.append(M['roof']);o.data.polygons.foreach_set('material_index',MI)
if K=='farm':
    hedge=lambda th,r:(abs((r/170)%1)<.055 or abs(((th/math.pi*46)+(int(r/170)%2)*.5)%1)<.045)
    scatter('round',(7,9,12),5200,lambda t,r:hedge(t,r) and r>420 and rd.random()<.9,420,3400,1.0);scatter('round',(11,14,17),5200,lambda t,r:wood(t,r,.16),420,5600)
    its=[]
    for v in range(7):
        a=(v+.3+rd.random()*.4)/7*math.pi;r=rd.uniform(620,1900);spire(a,r,rd.uniform(34,44))
        for _ in range(16):its.append((a+rd.gauss(0,.05),r+rd.gauss(0,60),rd.uniform(5,8),rd.uniform(3.5,5),rd.uniform(5,7.5),rd.uniform(3,5),rd.uniform(0,3.1),False))
    for _ in range(40):its.append((rd.uniform(0,math.pi),rd.uniform(340,1500),rd.uniform(6,11),4.5,rd.uniform(5,7),4,rd.uniform(0,3.1),False))
    town(its)
if K=='city':
    its=[]
    for _ in range(5200):
        r=430*(4200/430)**rd.random();its.append((rd.uniform(0,math.pi),r,rd.uniform(7,14),rd.uniform(6,9),rd.choice((9,13,16,17,20,23,27)),rd.uniform(3,6.5),rd.choice((0,1.57))+rd.gauss(0,.12),True))
    town(its)
    for a in(.35,1.1,1.9,2.6):spire(a,rd.uniform(600,1100),rd.uniform(58,78))
    # domes, and the iron tower on one side only
    for a,r,sz in((.8,900,13),(2.25,1300,17)):
        for k in(0,math.pi):
            cx,cy,cz=r*math.cos(a+k),r*math.sin(a+k),hz_at(a,r);V=[];F=[];MI=[];box(V,F,cx,cy,cz,sz,sz,30,a,.1,MI,True);o=mesh('d',V,F,'wall');bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=sz*.8,location=(cx,cy,cz+34));q=bpy.context.object;q.scale.z=1.35;q.data.materials.append(M['roof'])
            bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=2.2,depth=14,location=(cx,cy,cz+34+sz*1.25));bpy.context.object.data.materials.append(M['roof'])
    for k in():
        a=1.5;r=1700;cx,cy,cz=r*math.cos(a+k),r*math.sin(a+k),0;V=[];F=[]
        def bar(p,q,w):
            p,q=Vector(p),Vector(q);d=(q-p).normalized();u=d.orthogonal().normalized()*w;v=d.cross(u);b=len(V);V.extend([p+u,p+v,p-u,p-v,q+u,q+v,q-u,q-v]);F.extend([(b+i,b+(i+1)%4,b+4+(i+1)%4,b+4+i) for i in range(4)])
        W_=lambda z:62*math.exp(-z/82)+1.5;lv=[0,28,57,86,115,145,175,205,235,265,285]
        for z0,z1 in zip(lv,lv[1:]):
            for sx in(-1,1):
                for sy in(-1,1):
                    e0=.30 if z0<115 else 0;A0=(cx+sx*W_(z0),cy+sy*W_(z0),z0);A1=(cx+sx*W_(z1),cy+sy*W_(z1),z1);bar(A0,A1,2.4 if z0<115 else 1.6)
                    B0=(cx+sx*W_(z0)*.62,cy+sy*W_(z0),z0);B1=(cx+sx*W_(z1)*.62,cy+sy*W_(z1),z1)
                    if z0<115:bar(B0,B1,1.6);bar(A0,B1,.9);bar(B0,A1,.9);C0=(cx+sx*W_(z0),cy+sy*W_(z0)*.62,z0);C1=(cx+sx*W_(z1),cy+sy*W_(z1)*.62,z1);bar(C0,C1,1.6);bar(A0,C1,.9);bar(C0,A1,.9)
                    else:bar(A0,(cx-sx*W_(z1),cy+sy*W_(z1),z1),.8);bar(A0,(cx+sx*W_(z1),cy-sy*W_(z1),z1),.8)
        for z,h in():b=len(V);w=W_(z)+4;V+=[Vector((cx+x*w,cy+y*w,z+q)) for q in(0,h) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))];F+=[(b+i,b+(i+1)%4,b+4+(i+1)%4,b+4+i) for i in range(4)]+[(b+4,b+5,b+6,b+7),(b,b+1,b+2,b+3)]
        pass
    scatter('round',(9,12),900,lambda t,r:wood(t,r,.05),280,3000)
if K=='mount':scatter('fir',(13,17,22,26),15000,lambda t,r:wood(t,r,-.16,4),270,4200,.9)
if K=='desert':scatter('round',(2,3),1500,lambda t,r:wood(t,r,.1),270,1500);scatter('palm',(9,11),160,lambda t,r:wood(t,r,.27,2),600,1500)
if K=='italy':
    scatter('round',(5,7,10),9000,lambda t,r:wood(t,r,.03),270,4200);scatter('fir',(11,14),500,lambda t,r:wood(t,r,.18,7),300,1500)
    its=[]
    for v in range(5):
        a=(v+.5)/5*math.pi+rd.gauss(0,.08);r=rd.uniform(1000,2200);spire(a,r,30)
        for _ in range(40):its.append((a+rd.gauss(0,.035),r+rd.gauss(0,70),rd.uniform(4,7),rd.uniform(4,5),rd.uniform(6,11),2,rd.uniform(0,3.1),False))
    town(its)
if K=='jungle':scatter('round',(9,12,15,19),19000,lambda t,r:wood(t,r,-.3,3),430,4800,.8);scatter('tall',(24,30),1100,lambda t,r:True,430,2600);scatter('palm',(13,17),1500,lambda t,r:True,400,1700)
# render
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;c=cam.data;c.type='PANO';c.panorama_type='EQUIRECTANGULAR';LAT=(-1.5,15.0) if K!='farm' else (-1.5,9.0);c.latitude_min=math.radians(LAT[0]);c.latitude_max=math.radians(LAT[1]);c.longitude_min=0;c.longitude_max=math.pi;c.clip_end=20000;cam.location=(0,0,{'city':15,'farm':17,'jungle':14}.get(K,9));cam.rotation_euler=(math.pi/2,0,0)
S.render.engine='CYCLES';S.render.resolution_x=W;S.render.resolution_y=round(W*(LAT[1]-LAT[0])/180/4)*4;S.render.film_transparent=True;S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.view_settings.view_transform='Raw';S.cycles.use_denoising=False
s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.data.energy=2.4;s.data.angle=.12;s.rotation_euler=(math.radians(52),0,.6);S.collection.objects.link(s)
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55
def shade(p):
    for m in M.values():
        n=m.node_tree;n.nodes.clear();N=n.nodes.new;L=n.links.new;o=N('ShaderNodeOutputMaterial');g=N('ShaderNodeNewGeometry')
        nz=N('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=m['s'];nz.inputs['Detail'].default_value=8;L(g.outputs['Position'],nz.inputs['Vector']);oi=N('ShaderNodeObjectInfo')
        if p==0:
            r=N('ShaderNodeMapRange');L(nz.outputs[0],r.inputs[0]);r.inputs[1].default_value=.3;r.inputs[2].default_value=.7;r.inputs[3].default_value=m['a']*(1-m['v']);r.inputs[4].default_value=m['a']*(1+m['v']);b=N('ShaderNodeBsdfDiffuse');src=r.outputs[0]
            if K=='city' and m is M['wall']:
                sp=N('ShaderNodeSeparateXYZ');L(g.outputs['Position'],sp.inputs[0]);ma=lambda op,a,b_=0:(lambda q:([L(v,q.inputs[i]) if hasattr(v,'node') else setattr(q.inputs[i],'default_value',v) for i,v in enumerate((a,b_))],setattr(q,'operation',op),q.outputs[0])[-1])(N('ShaderNodeMath'))
                fz=ma('GREATER_THAN',ma('PINGPONG',sp.outputs[2],1.7),.75);fx=ma('GREATER_THAN',ma('PINGPONG',ma('ADD',sp.outputs[0],sp.outputs[1]),1.5),.85);src=ma('MULTIPLY',src,ma('SUBTRACT',1,ma('MULTIPLY',ma('MULTIPLY',fz,fx),.72)))
            L(src,b.inputs[0]);L(b.outputs[0],o.inputs[0])
        else:
            cd=N('ShaderNodeCameraData');q=N('ShaderNodeMath');q.operation='DIVIDE';L(cd.outputs['View Distance'],q.inputs[0]);q.inputs[1].default_value=-2300;ex=N('ShaderNodeMath');ex.operation='EXPONENT';L(q.outputs[0],ex.inputs[0]);cc=N('ShaderNodeCombineColor');L(ex.outputs[0],cc.inputs[0]);cc.inputs[1].default_value=m['m'];L(nz.outputs[0],cc.inputs[2]);e=N('ShaderNodeEmission');L(cc.outputs[0],e.inputs[0]);L(e.outputs[0],o.inputs[0])
shade(0);S.cycles.samples=40;S.render.filepath=f'/home/claude/bl/hz/{K}_0.png';bpy.ops.render.render(write_still=True)
shade(1);S.cycles.samples=16;S.cycles.max_bounces=0;s.hide_render=True;w.node_tree.nodes['Background'].inputs[1].default_value=0;S.render.filepath=f'/home/claude/bl/hz/{K}_1.png';bpy.ops.render.render(write_still=True)
print('DONE',K,round(time.time()-t0),LAT)
