import bpy,sys,math,random,numpy as np
from mathutils import Vector,Matrix,Quaternion
kind,out,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]);R=random.Random(seed)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
segs=[];tips=[]
def grow(p,d,L,r,lv,mx):
    n=5 if lv==0 else 4
    for i in range(n):
        d=(d+Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,.6)+(.35 if lv else .1)))*(.07+.05*lv)).normalized();q=p+d*L/n;segs.append((p.copy(),q.copy(),r,r*.86));p=q;r*=.86
        if lv<mx and (i>=(2 if lv==0 else 1)):
            for _ in range(2 if lv==0 else R.choice((1,2))):
                ax=d.orthogonal().normalized();ax.rotate(Quaternion(d,R.uniform(0,6.283)));e=(d*R.uniform(.35,.8)+ax*R.uniform(.7,1.05)).normalized();grow(p,e,L*R.uniform(.5,.72),r*.62,lv+1,mx)
        if lv>=mx-1:tips.append((p.copy(),d.copy()))
leaves=[]
if kind=='oak':
    grow(Vector((0,0,0)),Vector((0,0,1)),4.6,.30,0,4)
    for p,d in tips:
        for _ in range(26):leaves.append((p+Vector((R.gauss(0,.30),R.gauss(0,.30),R.gauss(0,.24))),R.uniform(.085,.15)))
elif kind=='bush':
    for k in range(9):grow(Vector((R.uniform(-.7,.7),R.uniform(-.3,.3),0)),Vector((R.gauss(0,.35),R.gauss(0,.3),1)).normalized(),1.0,.022,2,4)
    for p,d in tips:
        for _ in range(34):leaves.append((p+Vector((R.gauss(0,.13),R.gauss(0,.13),R.gauss(0,.11))),R.uniform(.035,.06)))
    for _ in range(5000):
        x=R.uniform(-.95,.95);leaves.append((Vector((x,R.gauss(0,.25),abs(R.gauss(0,.42))*(1.15-.4*abs(x)))),R.uniform(.035,.06)))
elif kind=='pine':
    segs=[(Vector((0,0,z*.5)),Vector((0,0,z*.5+.5)),.17*(1-z/23),.17*(1-(z+1)/23)) for z in range(22)]
    z=1.7
    while z<10.8:
        L=(11.2-z)*.27*R.uniform(.75,1.1)+.12
        for k in range(R.choice((5,6,7))):
            a=R.uniform(0,6.283);d=Vector((math.cos(a),math.sin(a),-.12));p=Vector((0,0,z+R.uniform(-.12,.12)));n=int(L*9)+3
            for i in range(n):
                t=(i+1)/n;q=p+d*L*t+Vector((0,0,-.22*L*t*t+.18*L*t**4));
                for s in(-1,1):
                    w=L*.33*(1-t*.75)
                    for m in range(1,6):leaves.append((q+Vector((-d.y,d.x,0))*s*w*m/5+d*w*m/9+Vector((0,0,R.gauss(-.05*m/5,.025))),R.uniform(.05,.08)))
            segs.append((p,p+d*L*.8,.025,.008))
        z+=R.uniform(.24,.36)
# meshes
V=[];F=[]
for a,b,r0,r1 in segs:
    d=(b-a);
    if d.length<1e-5:continue
    d.normalize();u=d.orthogonal().normalized();w=d.cross(u);n=len(V)
    for c,r in((a,r0),(b,r1)):
        for k in range(7):t=k/7*6.283;V.append(c+(u*math.cos(t)+w*math.sin(t))*r)
    F+=[(n+k,n+(k+1)%7,n+7+(k+1)%7,n+7+k) for k in range(7)]
def add(V,F,name,cols):
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(v) for v in V],[],F);o=bpy.data.objects.new(name,m);S.collection.objects.link(o);mt=bpy.data.materials.new(name);mt.use_nodes=True;n=mt.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.8
    g=n.nodes.new('ShaderNodeNewGeometry');rp=n.nodes.new('ShaderNodeValToRGB');e=rp.color_ramp.elements;e[0].color=(*cols[0],1);e[1].color=(*cols[1],1)
    if name=='leaf':n.links.new(g.outputs['Random Per Island'],rp.inputs[0]);b.inputs['Transmission Weight'].default_value=0;b.inputs['Subsurface Weight'].default_value=0
    else:
        x=n.nodes.new('ShaderNodeTexNoise');x.inputs['Scale'].default_value=14;n.links.new(x.outputs[0],rp.inputs[0])
    n.links.new(rp.outputs[0],b.inputs['Base Color']);m.materials.append(mt);return o
add(V,F,'bark',((.05,.04,.028),(.16,.135,.10)))
V=[];F=[]
for p,s in leaves:
    q=Quaternion((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized();x,y=q@Vector((1,0,0)),q@Vector((0,1,0));n=len(V)
    if kind=='pine':x=x*2.2;y=y*.16;V+=[p-x*s-y*s,p+x*s-y*s,p+x*s+y*s,p-x*s+y*s];F.append((n,n+1,n+2,n+3))
    else:V+=[p-x*s,p-x*s*.3+y*s*.42,p+x*s*.45+y*s*.38,p+x*s,p+x*s*.45-y*s*.38,p-x*s*.3-y*s*.42];F.append(tuple(range(n,n+6)))
add(V,F,'leaf',((.030,.062,.022),(.075,.110,.050)) if kind=='pine' else ((.050,.095,.018),(.165,.215,.055)))
P=np.array([tuple(v) for v in V]);h=P[:,2].max()*1.01;w=max(abs(P[:,0]).max()*2.02,.1);print(kind,'W',round(w,2),'H',round(h,2),len(leaves))
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=max(w,h);cam.location=(0,-60,h/2);cam.rotation_euler=(math.pi/2,0,0)
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));S.collection.objects.link(sun);sun.data.energy=2.6;sun.data.angle=.6;sun.rotation_euler=(.55,.25,0)
W=bpy.data.worlds.new('w');S.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);W.node_tree.nodes['Background'].inputs[1].default_value=1.15
S.render.engine='CYCLES';S.cycles.samples=48;S.cycles.use_denoising=False;S.render.film_transparent=True;S.view_settings.view_transform='Standard';k=1024/max(w,h);S.render.resolution_x=int(w*k)//4*4;S.render.resolution_y=int(h*k)//4*4;S.render.image_settings.color_mode='RGBA';S.render.filepath=out;bpy.ops.render.render(write_still=True)
