# tileable ground materials: real scattered geometry (pebbles, clods, leaves, twigs, blades) rendered straight down
import bpy,math,random,sys,numpy as np
from mathutils import Vector,Quaternion,Matrix
K,out=sys.argv[1],sys.argv[2];RES=1024;TILE=2.0;R=random.Random(K);G=lambda a,b:R.uniform(a,b)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
def noise2(n,cells,seed,octv=6,g=.55):
    r=np.random.default_rng(seed);o=np.zeros((n,n));a=1;t=0
    for k in range(octv):
        c=cells<<k
        if c>n//2:break
        q=r.random((c,c));x=np.arange(n)/n*c;i=x.astype(int);f=x-i;f=f*f*(3-2*f);A=q[np.ix_(i%c,i%c)];B=q[np.ix_(i%c,(i+1)%c)];C=q[np.ix_((i+1)%c,i%c)];D=q[np.ix_((i+1)%c,(i+1)%c)];fy=f[:,None];fx=f[None]
        o+=a*((A*(1-fx)+B*fx)*(1-fy)+(C*(1-fx)+D*fx)*fy);t+=a;a*=g
    return o/t
N=512;yy,xx=np.mgrid[0:N,0:N]/N
amp={'grass':.05,'soil':.075,'sand':.02,'jungle':.05,'rock':.16,'snow':.045,'cobble':.02}[K]
h=(noise2(N,3,5)-.5)*amp*1.6+(noise2(N,14,8,5,.6)-.5)*amp*.7
if K=='soil':
    c=noise2(N,20,3,3,.5);h+=np.clip(c-.5,0,1)*.10
if K=='sand':
    w=noise2(N,2,4,4,.6)*.34;ph=(yy+w)*2*math.pi*8;h=h*.7+(.5+.5*np.sin(ph+.5*np.sin(ph)))**1.2*.016*np.clip(noise2(N,3,9,3)*2.4-.55,.12,1.3)
if K=='rock':
    q=np.round(noise2(N,4,21,4,.5)*9)/9;h=h*.55+(q-.5)*.34
if K=='snow':h+=(noise2(N,6,12,3,.5)-.5)*.05
z=lambda x,y:float(h[int(y/TILE*N)%N,int(x/TILE*N)%N])
def mat(n,cols,rough=.9,isl=True,sc=6):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=rough;b.inputs['Specular IOR Level'].default_value=.2;rp=t.nodes.new('ShaderNodeValToRGB');el=rp.color_ramp.elements
    while len(el)<len(cols):el.new(.5)
    for i,c in enumerate(cols):el[i].position=i/(len(cols)-1);el[i].color=(*c,1)
    if isl:x=t.nodes.new('ShaderNodeNewGeometry').outputs['Random Per Island']
    else:x=t.nodes.new('ShaderNodeVertexColor');x.layer_name='v';x=x.outputs[0]
    t.links.new(x,rp.inputs[0]);t.links.new(rp.outputs[0],b.inputs[0]);return m
C={'grass':[(.030,.022,.013),(.060,.045,.026),(.085,.065,.038)],'soil':[(.045,.031,.019),(.088,.062,.039),(.135,.099,.066)],'sand':[(.30,.215,.125),(.39,.29,.175),(.47,.36,.23)],'jungle':[(.022,.015,.009),(.045,.031,.019),(.065,.046,.028)],'rock':[(.11,.10,.088),(.19,.175,.155),(.29,.27,.24)],'snow':[(.70,.75,.82),(.80,.84,.89),(.88,.90,.93)],'cobble':[(.028,.024,.02),(.05,.043,.035),(.075,.066,.054)]}[K]
# base sheet, drawn past the edges so it tiles
P=N+N//4+1;off=N//8;V=[];
gx=(np.arange(P)-off)/N*TILE;hh=h[np.ix_((np.arange(P)-off)%N,(np.arange(P)-off)%N)]
co=np.zeros((P*P,3));co[:,0]=np.tile(gx,P);co[:,1]=np.repeat(gx,P);co[:,2]=hh.ravel();me=bpy.data.meshes.new('b');i=np.arange((P-1)*(P-1));a=i+i//(P-1);F=np.stack([a,a+1,a+P+1,a+P],1)
me.vertices.add(P*P);me.vertices.foreach_set('co',co.ravel());me.loops.add(F.size);me.loops.foreach_set('vertex_index',F.ravel());me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,F.size,4));me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));me.update()
cv=noise2(N,5,77,6,.62)*.75+(h-h.min())/(h.max()-h.min())*.25;cv=(cv-cv.min())/(cv.max()-cv.min());vc=me.color_attributes.new('v','FLOAT_COLOR','POINT');q=cv[np.ix_((np.arange(P)-off)%N,(np.arange(P)-off)%N)].ravel();vc.data.foreach_set('color',np.stack([q,q,q,np.ones_like(q)],1).ravel())
me.materials.append(mat('base',C,isl=False));o=bpy.data.objects.new('b',me);S.collection.objects.link(o)
class M:
    def __init__(s):s.V=[];s.F=[]
    def add(s,V,F,x,y):   # with wrap copies
        for ox in(-TILE,0,TILE):
            for oy in(-TILE,0,TILE):
                if -.25<x+ox<TILE+.25 and -.25<y+oy<TILE+.25:n=len(s.V);s.V+=[(v[0]+ox,v[1]+oy,v[2]) for v in V];s.F+=[tuple(i+n for i in f) for f in F]
    def done(s,m,smooth=False):
        me=bpy.data.meshes.new('x');me.from_pydata(s.V,[],s.F);me.materials.append(m)
        if smooth:me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool))
        o=bpy.data.objects.new('x',me);S.collection.objects.link(o)
import bmesh
bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1);ICO=[v.co.copy() for v in bm.verts];IF=[tuple(v.index for v in f.verts) for f in bm.faces];bm.free()
def stones(n,r0,r1,cols,flat=.6,bury=.35,pw=3,smooth=True):
    m=M()
    for _ in range(n):
        r=r0+(r1-r0)*R.random()**pw;x,y=G(0,TILE),G(0,TILE);sc=Vector((G(.7,1.3),G(.7,1.2),G(.45,.8)*flat/.6));q=Quaternion((0,0,1),G(0,6.28))@Quaternion((1,0,0),G(-.4,.4));f=[Vector((G(-1,1),G(-1,1),G(-1,1))).normalized() for _ in range(4)]
        V=[]
        for v in ICO:
            w=v.copy()
            for d in f:
                t=w.dot(d)
                if t>.72:w-=d*(t-.72)
            w=q@Vector((w.x*sc.x,w.y*sc.y,w.z*sc.z))*r;V.append((x+w.x,y+w.y,z(x,y)+w.z+r*(.5-bury)*.8))
        m.add(V,IF,x,y)
    m.done(mat('st',cols,.85),smooth)
def blades(n,l0,l1,w,cols,lean=1.0,clump=None):
    m=M();cl=[(G(0,TILE),G(0,TILE)) for _ in range(clump)] if clump else None
    for _ in range(n):
        if cl:cx,cy=R.choice(cl);x,y=(cx+R.gauss(0,.07))%TILE,(cy+R.gauss(0,.07))%TILE
        else:x,y=G(0,TILE),G(0,TILE)
        a=G(0,6.283);L=G(l0,l1);d=Vector((math.cos(a),math.sin(a),0));s=Vector((-d.y,d.x,0))*w*G(.7,1.3);p=Vector((x,y,z(x,y)));up=G(.25,.9);V=[]
        for k in range(5):
            t=k/4;c=p+d*L*t*lean+Vector((0,0,L*up*(t-.62*t*t*1.3)))+s*0;wd=(1-t)**.7;V+=[tuple(c-s*wd),tuple(c+s*wd)]
        m.add(V,[(2*k,2*k+1,2*k+3,2*k+2) for k in range(4)],x,y)
    m.done(mat('bl',cols,.75))
def leaves(n,s0,s1,cols,ln=1.9):
    m=M()
    for _ in range(n):
        x,y=G(0,TILE),G(0,TILE);s=G(s0,s1);q=Quaternion((0,0,1),G(0,6.28))@Quaternion((1,0,0),G(-.5,.5))@Quaternion((0,1,0),G(-.4,.4));V=[]
        for t,w in((-1,.03),(-.6,.55),(-.1,.8),(.4,.6),(1,.02)):
            for e in(-1,0,1):v=q@Vector((t*s*ln/2,e*w*s*.5,abs(e)*s*.14+t*t*s*.2));V.append((x+v.x,y+v.y,z(x,y)+v.z+s*.12+G(0,.012)))
        m.add(V,[(3*k+j,3*k+j+1,3*k+j+4,3*k+j+3) for k in range(4) for j in(0,1)],x,y)
    m.done(mat('lf',cols,.7),True)
def twigs(n,l0,l1,r,cols):
    m=M()
    for _ in range(n):
        x,y=G(0,TILE),G(0,TILE);a=G(0,6.28);L=G(l0,l1);V=[];F=[];p=Vector((x,y,0));rr=r*G(.6,1.3)
        for k in range(7):
            d=Vector((math.cos(a),math.sin(a),0));u=Vector((-d.y,d.x,0));c=Vector((p.x,p.y,z(p.x%TILE,p.y%TILE)+rr*.8));V+=[tuple(c+(u*math.cos(i*1.2566)+Vector((0,0,1))*math.sin(i*1.2566))*rr*(1-k*.1)) for i in range(5)]
            if k:F+=[((k-1)*5+i,(k-1)*5+(i+1)%5,k*5+(i+1)%5,k*5+i) for i in range(5)]
            p+=d*L/6;a+=R.gauss(0,.25)
        m.add(V,F,x,y)
    m.done(mat('tw',cols,.9),True)
GC=[(.036,.052,.012),(.070,.092,.022),(.105,.120,.036),(.19,.165,.075)]
if K=='grass':blades(15000,.05,.13,.0032,GC,.9);blades(5000,.10,.2,.0038,GC,.9,60);stones(120,.006,.03,[(.10,.09,.07),(.22,.2,.17)]);leaves(90,.018,.035,[(.10,.06,.025),(.2,.13,.05)])
if K=='soil':stones(2600,.004,.022,[(.035,.024,.015),(.10,.072,.046)],.8,.4,2);stones(420,.006,.045,[(.10,.09,.075),(.21,.19,.16),(.27,.24,.2)],.6,.45);blades(900,.04,.11,.0028,GC,1,16);twigs(26,.08,.25,.003,[(.05,.035,.02),(.12,.09,.06)])
if K=='sand':stones(900,.003,.012,[(.22,.16,.10),(.42,.34,.24)],.6,.35,2);stones(60,.012,.04,[(.24,.19,.13),(.40,.33,.24)],.55,.5)
if K=='jungle':leaves(1500,.025,.07,[(.045,.024,.011),(.10,.055,.022),(.16,.10,.04),(.055,.065,.02)]);leaves(260,.03,.06,[(.035,.06,.015),(.06,.09,.025)]);twigs(150,.10,.4,.0045,[(.03,.021,.013),(.09,.065,.042)]);blades(1800,.04,.13,.003,GC[:3],1,30);stones(90,.008,.03,[(.06,.055,.045),(.13,.12,.1)])
if K=='rock':stones(1500,.004,.03,[(.13,.12,.105),(.29,.27,.24)],.6,.4,2.5);stones(46,.05,.13,[(.14,.13,.112),(.25,.23,.2)],.5,.55,1,False);blades(500,.03,.08,.0026,GC,1,12)
if K=='snow':stones(500,.004,.016,[(.74,.79,.86),(.9,.92,.95)],.7,.4,2);blades(160,.05,.12,.0025,[(.16,.13,.07),(.26,.21,.12)],.8,14);twigs(9,.08,.2,.003,[(.05,.04,.03),(.1,.08,.06)])
if K=='cobble':
    m=M();rows=20;cw=TILE/rows   # staggered granite setts with worn, rounded tops
    for r in range(rows):
        n=13;xo=(r%2)*.5*TILE/n+G(-.01,.01)
        for i in range(n):
            w,d=TILE/n*G(.86,.93),cw*G(.84,.92);cx,cy=(i+.5)*TILE/n+xo+G(-.004,.004),(r+.5)*cw+G(-.003,.003);hh=G(.022,.036);tx,ty=G(-.06,.06),G(-.06,.06);V=[];g=9
            for a in range(g):
                for b in range(g):
                    u,v=a/(g-1)*2-1,b/(g-1)*2-1;e=max(abs(u),abs(v));k=(1-min(1,(abs(u)**7+abs(v)**7))**.6);rr=.985 if abs(u)>.9 and abs(v)>.9 else 1;V.append((cx+u*w/2*rr,cy+v*d/2*rr,-.012+hh*(k*.9+.1*(1-e*e))+u*tx*.03+v*ty*.03+G(-.0006,.0006)))
            cx%=TILE;m.add(V,[(a*g+b,(a+1)*g+b,(a+1)*g+b+1,a*g+b+1) for a in range(g-1) for b in range(g-1)],cx,cy)
    m.done(mat('ct',[(.085,.082,.078),(.14,.134,.125),(.19,.18,.165),(.12,.105,.09)],.6),True);stones(260,.003,.009,[(.10,.09,.08),(.2,.18,.16)],.7,.4,2);leaves(14,.014,.024,[(.10,.06,.025),(.18,.12,.05)]);blades(260,.015,.04,.0022,GC,.8,26)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=TILE;cam.location=(TILE/2,TILE/2,3);cam.data.clip_end=9
W=bpy.data.worlds.new('w');S.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
S.render.engine='CYCLES';S.cycles.samples=40;S.cycles.use_denoising=False;S.cycles.max_bounces=2;S.cycles.diffuse_bounces=1;S.cycles.filter_width=1.2;S.render.resolution_x=S.render.resolution_y=RES;S.view_settings.view_transform='Raw'
vl=S.view_layers[0];vl.use_pass_diffuse_color=True;vl.use_pass_normal=True;vl.use_pass_ambient_occlusion=True;vl.use_pass_z=True;W.light_settings.distance=.12
S.render.image_settings.media_type='MULTI_LAYER_IMAGE' if hasattr(S.render.image_settings,'media_type') else None
S.render.image_settings.file_format='OPEN_EXR_MULTILAYER';S.render.image_settings.color_depth='16';S.render.filepath=f'{out}/g_{K}.exr';bpy.ops.render.render(write_still=True);print('DONE',K)
