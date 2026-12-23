import bpy,math,random,sys,numpy as np
from mathutils import Vector,Quaternion
src=open('trees.py').read()
def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True);return bpy.context.scene
R=random.Random(7)
def mat(name,cols,island=True):
    mt=bpy.data.materials.new(name);mt.use_nodes=True;n=mt.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.75;rp=n.nodes.new('ShaderNodeValToRGB');e=rp.color_ramp.elements;e[0].color=(*cols[0],1);e[1].color=(*cols[1],1)
    x=n.nodes.new('ShaderNodeNewGeometry');n.links.new(x.outputs['Random Per Island'],rp.inputs[0]);n.links.new(rp.outputs[0],b.inputs['Base Color']);return mt
def mesh(V,F,m):
    me=bpy.data.meshes.new('x');me.from_pydata([tuple(v) for v in V],[],F);me.materials.append(m);o=bpy.data.objects.new('x',me);bpy.context.scene.collection.objects.link(o);return o
def shot(out,cx,cz,w,h,rx,ry,S,sun=2.4,amb=1.2):
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=max(w,h);cam.location=(cx,-20,cz);cam.rotation_euler=(math.pi/2,0,0)
    s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));S.collection.objects.link(s);s.data.energy=sun;s.data.angle=.7;s.rotation_euler=(.6,.25,0);W=bpy.data.worlds.new('w');S.world=W;W.use_nodes=True;b=W.node_tree.nodes['Background'];b.inputs[0].default_value=(1,1,1,1);b.inputs[1].default_value=amb
    S.render.engine='CYCLES';S.cycles.samples=64;S.render.film_transparent=True;S.view_settings.view_transform='Standard';S.render.resolution_x=rx;S.render.resolution_y=ry;S.render.image_settings.color_mode='RGBA';S.render.filepath=out;bpy.ops.render.render(write_still=True)
def leafV(V,F,p,s,q):
    x,y,z=q@Vector((1,0,0)),q@Vector((0,1,0)),q@Vector((0,0,1));n=len(V);V+=[p-x*s,p-x*s*.35+y*s*.42-z*s*.1,p+x*s*.4+y*s*.36-z*s*.1,p+x*s,p+x*s*.4-y*s*.36-z*s*.1,p-x*s*.35-y*s*.42-z*s*.1];F+=[(n,n+1,n+2,n+3),(n,n+3,n+4,n+5)]
def rq():return Quaternion((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized()
def tube(V,F,a,b,r0,r1,k=5):
    d=(b-a).normalized();u=d.orthogonal().normalized();w=d.cross(u);n=len(V)
    for c,r in((a,r0),(b,r1)):V.extend(c+(u*math.cos(i/k*6.283)+w*math.sin(i/k*6.283))*r for i in range(k))
    F.extend((n+i,n+(i+1)%k,n+k+(i+1)%k,n+k+i) for i in range(k))
# leaf sprig
S=scene();V=[];F=[];TV=[];TF=[]
def twig(p,d,L,r,lv):
    for i in range(4):
        d=(d+Vector((R.gauss(0,.16),R.gauss(0,.2),R.gauss(0,.16)))).normalized();q=p+d*L/4;tube(TV,TF,p,q,r,r*.8);p=q;r*=.8
        if lv<2:
            for s in(-1,1):
                e=(d*.75+Vector((-d.z,R.gauss(0,.4),d.x))*s*.75).normalized();twig(p,e,L*.52,r*.7,lv+1)
        for _ in range(3 if lv else 1):leafV(V,F,p+Vector((R.gauss(0,.05),R.gauss(0,.06),R.gauss(0,.05))),R.uniform(.045,.075),rq())
twig(Vector((0,0,-.48)),Vector((0,0,1)),.80,.012,0)
for a in(-1,1):twig(Vector((0,0,-.45)),Vector((a*.75,0,.7)).normalized(),.62,.010,0)
mesh(V,F,mat('l',((.055,.105,.02),(.18,.235,.06))));mesh(TV,TF,mat('t',((.05,.04,.03),(.12,.1,.07))));shot('tr/sprig.png',0,.10,2.15,2.15,512,512,S)
# pine boughs (side of a drooping branch seen from above, laid flat in the image: root left)
for snow in(0,1):
    R.seed(3);S=scene();V=[];F=[];TV=[];TF=[]
    tube(TV,TF,Vector((-.5,0,0)),Vector((.47,0,0)),.012,.004)
    for i in range(26):
        t=i/26;x=-.46+t*.93
        for s in(-1,1):
            L=.25*(1-t*.82)*R.uniform(.8,1.1);d=Vector((.62,0,s*.8)).normalized();a=Vector((x,0,0));b=a+d*L;tube(TV,TF,a,b,.004,.002,4)
            for k in range(int(L*260)+6):
                p=a+d*L*R.random()**.8;q=(d*R.uniform(.3,1)+Vector((R.gauss(0,.5),R.gauss(0,.6),R.gauss(0,.5)))).normalized();u=q.orthogonal().normalized();n=len(V);l=R.uniform(.03,.05);w=.0028;V+=[p-u*w,p+u*w,p+q*l+u*w*.3,p+q*l-u*w*.3];F.append((n,n+1,n+2,n+3))
    mesh(V,F,mat('l',((.05,.09,.06),(.86,.9,.96)) if snow else ((.03,.065,.025),(.09,.135,.06))));mesh(TV,TF,mat('t',((.05,.04,.03),(.12,.1,.07))));shot('tr/bough%d.png'%snow,0,0,1.02,.51,512,256,S)
# grass tuft: neutral light tone, tinted in game
R.seed(5);S=scene();V=[];F=[]
for i in range(150):
    x=R.gauss(0,.30);x=max(-.62,min(.62,x));h=R.uniform(.28,.62)*(1.1-.8*abs(x));w=R.uniform(.004,.0085);ln=R.gauss(x*.35,.16);y=R.uniform(-.1,.1);p=[]
    for k in range(7):
        t=k/6;c=Vector((x+ln*t*t*1.0,y+R.uniform(-.0,.0),h*(t-.18*abs(ln)*t*t*2)));p.append((c,w*(1-t**2.2)+.0004))
    n=len(V)
    for c,q in p:V+=[c-Vector((q,0,0)),c+Vector((q,0,0))]
    F+=[(n+2*k,n+2*k+1,n+2*k+3,n+2*k+2) for k in range(6)]
for i in range(9): # seed heads
    x=R.gauss(0,.3);h=R.uniform(.55,.7);n=len(V);ln=R.gauss(0,.08);V+=[Vector((x-.002,0,0)),Vector((x+.002,0,0)),Vector((x+ln+.002,0,h)),Vector((x+ln-.002,0,h))];F.append((n,n+1,n+2,n+3))
    for k in range(16):leafV(V,F,Vector((x+ln*(1-.012*k)+R.gauss(0,.006),0,h-.009*k)),.011,rq())
mesh(V,F,mat('g',((.34,.40,.24),(.78,.80,.55))));shot('tr/grass.png',0,.36,1.44,.72,512,256,S,2.0,1.0)
