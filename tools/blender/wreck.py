import bpy,bmesh,sys,math,random,time,json
from mathutils import Vector,Matrix
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
T,out,RES='sherman',sys.argv[2],int(sys.argv[3]);BAKE=len(sys.argv)<5;t0=time.time();random.seed(T);R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.render.engine='CYCLES'
P={'hull':[],'turret':[],'gun':[],'link':[]}   # part -> objects
cur='hull'
def add(V,F,m='paint',bev=0,seg=1,part=None):
    me=bpy.data.meshes.new('m');me.from_pydata([tuple(v) for v in V],[],F);o=bpy.data.objects.new('o',me);S.collection.objects.link(o);bm=bmesh.new();bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bev:
        es=[e for e in bm.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>.35];bmesh.ops.bevel(bm,geom=es,offset=bev,segments=seg,profile=.5,affect='EDGES',clamp_overlap=True)
    bm.to_mesh(me);bm.free();o['m']=m;P.setdefault(part or cur,[]).append(o);return o
def box(a,b,m='paint',bev=0,rot=None,piv=None):
    (x0,y0,z0),(x1,y1,z1)=a,b;V=[Vector((x,y,z)) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
    if rot:
        c=Vector(piv) if piv else sum(V,Vector())/8;M=Matrix.Rotation(rot[1],3,rot[0]);V=[c+M@(v-c) for v in V]
    return add(V,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,bev)
def prism(yz,x0,x1,m='paint',bev=0,taper=0):   # side profile (y,z) extruded in x; taper pulls in x for higher z
    zs=[p[1] for p in yz];zl,zh=min(zs),max(zs);n=len(yz);V=[]
    for x in(x0,x1):
        for y,z in yz:V.append((x*(1-taper*(z-zl)/(zh-zl)) if taper else x,y,z))
    return add(V,[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m,bev)
def slab(xy,z0,z1,m='paint',bev=0,inset=0,c=(0,0)):   # top-view polygon extruded up, optionally tapering in
    n=len(xy);V=[(x,y,z0) for x,y in xy]+[(c[0]+(x-c[0])*(1-inset),c[1]+(y-c[1])*(1-inset),z1) for x,y in xy]
    return add(V,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m,bev)
def lathe(prof,c,axis,n=16,m='paint',bev=0):   # prof: (along,radius)
    a=Vector(axis).normalized();u=a.orthogonal().normalized();w=a.cross(u);c=Vector(c);V=[];F=[]
    for t,r in prof:V+=[c+a*t+(u*math.cos(i/n*math.tau)+w*math.sin(i/n*math.tau))*max(r,.0005) for i in range(n)]
    for k in range(len(prof)-1):F+=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for i in range(n)]
    F+=[tuple(range(n)),tuple(range((len(prof)-1)*n,len(prof)*n))];return add(V,F,m,bev)
def cyl(a,b,r,n=10,m='steel',r2=None):
    a,b=Vector(a),Vector(b);return lathe([(0,r),((b-a).length,r2 if r2 else r)],a,b-a,n,m)
def tube(pts,r,n=6,m='cable'):
    V=[];F=[];pts=[Vector(p) for p in pts]
    for k,p in enumerate(pts):
        d=(pts[min(k+1,len(pts)-1)]-pts[max(k-1,0)]).normalized();u=d.cross(Vector((.13,.21,.97))).normalized();w=d.cross(u);V+=[p+(u*math.cos(i/n*math.tau)+w*math.sin(i/n*math.tau))*r for i in range(n)]
    for k in range(len(pts)-1):F+=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for i in range(n)]
    F+=[tuple(range(n)),tuple(range((len(pts)-1)*n,len(pts)*n))];return add(V,F,m)
def bolts(ps,axis,r=.018,h=.014,m='paint'):
    for p in ps:lathe([(0,r),(h,r*.85)],p,axis,6,m)
def row(a,b,n):a,b=Vector(a),Vector(b);return [a.lerp(b,i/(n-1)) for i in range(n)]
def hatch(c,r,part_n=16,h=.05,handle=True):
    x,y,z=c;lathe([(0,r*1.08),(h*.4,r*1.08),(h*.45,r*.98),(h,r*.9)],c,(0,0,1),part_n)
    if handle:tube([(x-r*.4,y,z+h),(x-r*.4,y,z+h+.05),(x+r*.4,y,z+h+.05),(x+r*.4,y,z+h)],.012,5,'steel')
    box((x-r*.35,y+r*.9,z),(x+r*.35,y+r*1.25,z+h*.9),'paint',.008)
def jerry(c,rz=0):
    x,y,z=c;box((x-.085,y-.17,z),(x+.085,y+.17,z+.44),'can',.03);[box((x-.012+d,y-.12,z+.44),(x+.012+d,y+.1,z+.485),'can',.006) for d in(-.045,0,.045)]
def roll(a,b,r,m='canvas'):
    a,b=Vector(a),Vector(b);d=(b-a);L=d.length;pr=[(0,r*.55),(.02,r*.92)]+[(L*t,r*(1+.05*math.sin(t*17+r*90))) for t in(.18,.3,.33,.36,.5,.64,.67,.7,.85)]+[(L-.02,r*.92),(L,r*.55)]
    lathe(pr,a,d,11,m)
    for t in(.33,.67):lathe([(0,r*1.06),(.035,r*1.06)],a+d*(t-.01),d,11,'leather')
def shovel(a,side=1):
    x,y,z=a;cyl((x,y,z),(x,y+.85,z),.017,6,'wood');box((x-.09,y-.26,z-.012),(x+.09,y,z+.012),'steel',.006);box((x-.05,y+.83,z-.015),(x+.05,y+.87,z+.015),'wood')
def axe(a):
    x,y,z=a;cyl((x,y,z),(x,y+.8,z),.016,6,'wood');box((x-.02,y+.02,z-.02),(x+.14,y+.1,z+.02),'steel',.006)
def lamp(c,m='paint'):
    x,y,z=c;lathe([(0,.03),(.05,.075),(.1,.085),(.12,.085)],(x,y,z),(0,-1,0),12,m);lathe([(0,.074),(.008,.068)],(x,y-.118,z),(0,-1,0),12,'glass');cyl((x,y-.05,z-.16),(x,y-.05,z-.06),.014,6)
def belt(circles,links,off):
    # convex loop round circles (y,z,r) in order (front going over the top to the back and under); returns evenly spaced points
    pts=[];n=len(circles)
    for i in range(n):
        y0,z0,r0=circles[i-1];y1,z1,r1=circles[i];y2,z2,r2=circles[(i+1)%n];r0+=off;r1+=off;r2+=off
        def tang(ya,za,ra,yb,zb,rb):   # outer tangent, loop runs clockwise seen from +x (y right,z up)
            d=math.hypot(yb-ya,zb-za);a=math.atan2(zb-za,yb-ya)+math.acos(max(-1,min(1,(ra-rb)/d)));return a
        a0=tang(y0,z0,r0,y1,z1,r1);a1=tang(y1,z1,r1,y2,z2,r2)
        while a1>a0+1e-6:a1-=math.tau
        if a0-a1>math.tau*.75:a0=a1
        k=max(2,int((a0-a1)/.12)+1)
        for j in range(k):a=a0+(a1-a0)*j/(k-1);pts.append((y1+math.cos(a)*r1,z1+math.sin(a)*r1))
    # sag between supports is ignored; resample
    q=[pts[0]];
    for p in pts[1:]+[pts[0]]:
        if math.dist(p,q[-1])>1e-4:q.append(p)
    if math.dist(q[0],q[-1])>1e-4:q.append(q[0])
    L=[0]
    for a,b in zip(q,q[1:]):L.append(L[-1]+math.dist(a,b))
    res=[];tot=L[-1];j=0
    for i in range(links):
        s=tot*i/links
        while L[j+1]<s:j+=1
        f=(s-L[j])/(L[j+1]-L[j]);res.append((q[j][0]+(q[j+1][0]-q[j][0])*f,q[j][1]+(q[j+1][1]-q[j][1])*f))
    return res,tot
def axle(y,z,shape):
    global cur;n=f'Axle_{len([k for k in P if k.startswith("Axle")]):02d}';o=cur;cur=n;AX[n]=(y,z)
    for s in(-1,1):shape(s,y,z)
    cur=o
AX={}
def wheel(xs,r,w,m='rubber',disc='paint',spokes=0,n=14,dish=.05):
    def f(s,y,z):
        for x in xs:
            a=(s,0,0);c=(s*(x-w/2),y,z);lathe([(0,r*.80),(.01,r),(w-.01,r),(w,r*.80)],c,a,n,m)
            lathe([(-.004,r*.84),(w*.5-dish,r*.72),(w*.5-dish,r*.32),(w*.5+.02,r*.27),(w+.035,r*.2),(w+.045,r*.13)] if not spokes else [(0,r*.84),(w,r*.84),(w*.9,r*.7),(w*.62,r*.66),(w*.55,r*.34),(w+.03,r*.27),(w+.045,r*.15)],c,a,n,disc)
            if spokes:
                for i in range(spokes):
                    t=i/spokes*math.tau;d=Vector((0,math.cos(t),math.sin(t)));p=Vector((s*(x+w*.18),y,z));q=Vector((0,-math.sin(t),math.cos(t)))*r*.09
                    V=[p+d*r*.24+q*1.3,p+d*r*.24-q*1.3,p+d*r*.74-q,p+d*r*.74+q];V+=[v+Vector((s*w*.3,0,0)) for v in V];add(V,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],disc)
            else:0
    return f
def sprocket(xs,r,w,teeth,n=20):
    def f(s,y,z):
        a=(s,0,0)
        for x in xs:
            lathe([(0,r*.72),(0,r*.9),(w,r*.9),(w,r*.72)],(s*(x-w/2),y,z),a,n,'steel')
            for i in range(teeth):
                t=i/teeth*math.tau;d=Vector((0,math.cos(t),math.sin(t)));q=Vector((0,-math.sin(t),math.cos(t)));p=Vector((s*(x-w/2),y,z));V=[p+d*r*.88-q*.045,p+d*r*.88+q*.045,p+d*r*1.09+q*.018,p+d*r*1.09-q*.018];V+=[v+Vector((s*w,0,0)) for v in V];add(V,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],'steel')
        x=sum(xs)/len(xs);W=max(xs)-min(xs);lathe([(-W/2,r*.74),(-W*.2,r*.6),(W*.3,r*.55),(W/2+.02,r*.6),(W/2+.03,r*.3),(W/2+.09,r*.24),(W/2+.1,r*.12)],(s*x,y,z),a,n,'paint')
        bolts([(s*(x+W/2+.024),y+math.cos(i/10*math.tau)*r*.45,z+math.sin(i/10*math.tau)*r*.45) for i in range(10)],a,.013,.016,'steel')
    return f
DEC=[] # decals: image name, centre (y,z), half size, side axis, x min, part
if T=='sherman':
    PAL=[(.060,.066,.030),(.060,.066,.030),(.085,.088,.045)];LW,PITCH,TX=.42,None,1.09
    prism([(-2.62,1.04),(-2.52,1.17),(-1.70,1.93),(1.30,1.95),(2.62,1.80),(2.78,1.16),(2.62,1.04)],-1.31,1.31,bev=.022)
    prism([(-2.3,.46),(-2.62,.8),(-2.55,1.1),(2.55,1.1),(2.45,.62),(2.2,.44)],-.86,.86,bev=.02)
    lathe([(0,.30),(.03,.40),(.55,.43),(.56,.46),(.61,.46),(.62,.43),(1.10,.43),(1.11,.46),(1.16,.46),(1.17,.43),(1.69,.40),(1.72,.30)],(-.86,-2.45,.80),(1,0,0),22)
    for x in(-.275,.275):bolts([(x,-2.45-math.cos(a)*.455,.8+math.sin(a)*.455) for a in(-.5,-.2,.1,.4,.7,1.0)],(0,-1,0),.02,.02)
    for s in(-1,1):   # driver hoods, hatches, fenders, lights
        slab([(s*.28,-1.98),(s*.86,-1.98),(s*.9,-1.35),(s*.24,-1.35)],1.70,2.02,bev=.05,inset=.12,c=(s*.57,-1.45));hatch((s*.58,-1.62,2.01),.20,14,.045);box((s*.58-.09,-1.93,1.97),(s*.58+.09,-1.83,2.06),'steel',.01)
        box((s*.88 if s>0 else -1.36,-2.95,1.10),(1.36 if s>0 else s*.88,-2.40,1.125),'paint',.006);prism([(-2.95,1.11),(-2.98,.98),(-2.96,.98),(-2.93,1.11)],*(sorted((s*.88,s*1.36))));lamp((s*.98,-2.32,1.42))
        tube([(s*.86,-2.42,1.18),(s*.86,-2.52,1.52),(s*1.10,-2.52,1.52),(s*1.10,-2.42,1.18)],.012,5);tube([(s*.98,-2.42,1.2),(s*.98,-2.54,1.53),(s*.98,-2.2,1.56)],.012,5)
        box((s*1.02-.05,-2.86,.62),(s*1.02+.05,-2.74,.78),'steel',.02)
        for y in np.linspace(-1.5,2.4,9):box((s*1.31-.004,y-.02,1.06),(s*1.31+s*.012,y+.02,1.12),'steel')
        box((min(s*1.30,s*1.345),-2.35,1.06),(max(s*1.30,s*1.345),2.7,1.10),'paint')
    lathe([(0,.17),(.07,.15),(.13,.09)],(-.62,-2.16,1.50),(0,-.75,.66),16);cyl((-.62,-2.24,1.56),(-.62,-2.62,1.58),.02,8,'steel')
    for i in range(4):box((-.12+i*.17,-2.26-.0,1.20),(.03+i*.17,-2.20,1.46),'track',.012,('X',-.75),(0,-2.23,1.34))
    # engine deck
    for s in(-1,1):
        box((min(s*.05,s*.8),.95,1.93),(max(s*.05,s*.8),1.95,1.965),'paint',.01,('X',-.075))
        for i in range(9):box((min(s*.12,s*.72),1.06+i*.095,1.955-i*.008),(max(s*.12,s*.72),1.10+i*.095,1.985-i*.008),'steel',0,('X',.5))
        cyl((s*1.05,.65,1.95),(s*1.05,.65,1.985),.09,12,'paint');cyl((s*1.05,1.6,1.93),(s*1.05,1.6,1.965),.07,12,'paint');lathe([(0,.045),(.12,.045),(.13,.02)],(s*1.2,2.70,1.55),(0,1,0),10,'tail')
    box((-.95,2.05,1.84),(.95,2.72,2.10),'canvas',.07);box((-1.0,2.2,1.83),(-.9,2.25,2.11),'leather');box((.4,2.2,1.83),(.46,2.74,2.115),'leather');box((-.5,2.2,1.83),(-.44,2.74,2.115),'leather')
    for x in(.75,1.0):jerry((x,2.0,1.86))
    prism([(2.78,1.05),(2.98,.95),(2.95,.72),(2.6,.72)],-.62,.62,'soot',.02);box((-.3,2.85,.62),(.3,2.98,.74),'steel',.02);[cyl((s*.7,2.5,.75),(s*.7,2.78,.72),.075,10,'soot') for s in(-1,1)]
    shovel((-1.12,.55,1.965));axe((-1.0,.55,1.965));cyl((1.16,-.9,1.96),(1.16,.5,1.96),.022,6,'steel');box((.95,-.9,1.95),(1.1,-.5,2.02),'wood',.01)
    tube([(1.33,-2.0,1.3),(1.345,-1.2,1.24),(1.345,0,1.27),(1.345,1.2,1.23),(1.335,2.4,1.33)],.018,6);[lathe([(-.02,.05),(.02,.05)],(1.34,y,z),(1,0,0),10,'steel') for y,z in((-2.02,1.3),(2.43,1.33))]
    BW=[(-1.72),(-1.18),(-.32),(.22),(1.08),(1.62)]
    for s in(-1,1):
        for y in(-1.45,-.05,1.35):   # bogie brackets
            prism([(y-.17,1.02),(y-.24,.62),(y-.30,.42),(y-.12,.36),(y+.12,.36),(y+.30,.42),(y+.24,.62),(y+.17,1.02)],*sorted((s*.90,s*1.02)),'paint',.02)
            for e in(-1,1):prism([(y+e*.02,.50),(y+e*.34,.36),(y+e*.34,.24),(y+e*.02,.40)],*sorted((s*1.0,s*1.05)),'paint',.012)
            lathe([(0,.10),(.24,.10)],(s*.92,y+.30,.985),(s,0,0),12,'steel');box((min(s*.92,s*1.06),y-.12,.60),(max(s*.92,s*1.06),y+.12,.76),'steel',.03)
    for y in BW:axle(y,.30,wheel([1.09],.255,.21,'rubber','paint',5))
    axle(-2.30,.70,sprocket([.95,1.23],.31,.035,13));axle(2.20,.55,wheel([1.09],.27,.20,'steel','paint',6))
    CIR=[(-2.30,.70,.31),(-1.15,1.06,.03),(.25,1.07,.03),(1.65,1.06,.03),(2.20,.55,.27),(1.62,.30,.255),(-1.72,.30,.255)];LINKS=78;LT=.045
    cur='turret';TP=(0,-.42,1.95)
    def ring(z,w,f,b,e=2.5,n=28):
        o=[]
        for i in range(n):
            a=i/n*math.tau;c,s_=math.cos(a),math.sin(a);x=w*math.copysign(abs(s_)**(2/e),s_);y=(f if c<0 else b)*abs(c)**(2/e)*(-1 if c<0 else 1);o.append((x,TP[1]+y,z))
        return o
    RG=[ring(1.94,.93,.93,.95),ring(1.99,1.02,1.03,1.05),ring(2.16,1.07,1.08,1.35,2.7),ring(2.34,1.04,1.03,1.42,2.8),ring(2.52,.93,.9,1.36,2.8),ring(2.63,.76,.72,1.18,2.6),ring(2.68,.52,.46,.85,2.4)];n=28;V=sum(RG,[]);F=[tuple(range(n-1,-1,-1)),tuple(range(len(V)-n,len(V)))]
    for k in range(len(RG)-1):F+=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for i in range(n)]
    add(V,F)
    lathe([(0,.36),(.05,.37),(.06,.33),(.17,.31),(.2,.24)],(.42,-.12,2.60),(0,0,1),20);lathe([(0,.24),(.03,.22)],(.42,-.12,2.80),(0,0,1),18)
    for i in range(6):a=i/6*math.tau+.3;box((.42+math.cos(a)*.31-.05,-.12+math.sin(a)*.31-.03,2.68),(.42+math.cos(a)*.31+.05,-.12+math.sin(a)*.31+.03,2.755),'glass',.01,('Z',a+math.pi/2))
    hatch((-.42,-.05,2.655),.23,16,.05);lathe([(0,.14),(.05,.14),(.09,.08)],(0,-.72,2.64),(0,0,1),14);box((-.62,-.95,2.52),(-.50,-.82,2.70),'steel',.02)
    for x,y,z in((-.75,-.75,2.45),(.75,-.75,2.45),(-.7,.65,2.5),(.7,.65,2.5)):tube([(x,y-.05,z),(x*1.06,y-.05,z+.09),(x*1.06,y+.05,z+.09),(x,y+.05,z)],.014,5,'paint')
    lathe([(0,.11),(.05,.10)],(-1.03,-.2,2.28),(-1,0,.12),12);cyl((-.35,.72,2.62),(-.38,.9,4.1),.007,5,'steel',.003);cyl((-.35,.72,2.55),(-.352,.735,2.75),.03,8,'steel')
    roll((-.55,1.02,2.36),(.6,1.02,2.36),.13);roll((-.5,1.03,2.13),(.3,1.03,2.13),.11,'bag');box((.42,.95,2.04),(.72,1.13,2.24),'bag',.05)
    # .50 cal
    cyl((.42,.18,2.75),(.42,.18,3.0),.03,8);box((.36,-.05,2.99),(.48,.52,3.12),'steel',.012);cyl((.42,-.05,3.07),(.42,-.55,3.07),.034,10);cyl((.42,-.55,3.07),(.42,-1.05,3.07),.016,8);box((.48,.0,2.95),(.62,.26,3.09),'can',.01);[box((x,.5,3.0),(x+.03,.6,3.1),'steel') for x in(.37,.44)]
    cur='gun';GP=(0,-1.30,2.28)
    V=[];F=[];nn=9
    for x in(-.60,.60):V+=[(x,-1.28-.24*math.cos(a),2.28+.31*math.sin(a)) for a in np.linspace(-1.35,1.35,nn)]
    V+=[(x,-1.1,2.28+z) for x in(-.60,.60) for z in(-.30,.30)];F=[(i,i+1,nn+i+1,nn+i) for i in range(nn-1)]+[tuple(range(nn))+(2*nn+1,2*nn),tuple(range(2*nn-1,nn-1,-1))+(2*nn+2,2*nn+3),(nn-1,2*nn-1,2*nn+3,2*nn+1),(0,2*nn,2*nn+2,nn)];add(V,F,bev=.02)
    lathe([(0,.20),(.12,.19),(.2,.145),(.42,.12),(.5,.098),(1.3,.082),(2.33,.066),(2.34,.078),(2.45,.078),(2.46,.055)],(0,-1.42,2.28),(0,-1,0),18);lathe([(0,.045),(.004,.045)],(0,-3.881,2.28),(0,-1,0),14,'bore');cyl((-.36,-1.45,2.28),(-.36,-1.72,2.28),.028,8);lathe([(0,.05),(.02,.045)],(.36,-1.5,2.33),(0,-1,0),10,'bore')
    bolts([(x,-1.49,z) for x in(-.52,.52) for z in(2.12,2.44)],(0,-1,0),.022,.02)
    DEC=[('star',(.2,1.52),.26,'hull'),('star',(-.1,2.30),.17,'turret')]
if T=='panzer':
    PAL=[(.36,.255,.105),(.062,.078,.032),(.115,.045,.022)];TX=1.18
    prism([(-2.35,.44),(-2.72,.74),(-2.62,1.10),(-1.72,1.26),(2.55,1.26),(2.72,1.1),(2.66,.6),(2.4,.44)],-.94,.94,bev=.018)
    prism([(-1.62,1.20),(-1.60,1.76),(1.02,1.78),(1.02,1.2)],-1.30,1.30,bev=.016);prism([(1.0,1.2),(1.0,1.74),(2.45,1.62),(2.62,1.2)],-1.22,1.22,bev=.016)
    for s in(-1,1):
        x0,x1=sorted((s*.94,s*1.42));box((x0,-2.72,1.165),(x1,2.72,1.185),'paint');prism([(-2.72,1.175),(-2.95,1.02),(-2.94,1.0),(-2.70,1.155)],x0,x1);prism([(2.72,1.175),(2.95,1.0),(2.94,.98),(2.70,1.155)],x0,x1)
        for i in range(26):box((x0+.05,-2.6+i*.2,1.185),(x1-.05,-2.585+i*.2,1.193),'paint')
        box((min(s*1.30,s*1.34),-1.3,1.55),(max(s*1.30,s*1.34),-1.05,1.68),'paint',.012);hatch((s*.62,-1.28,1.755),.22,4,.035)
        # schurzen rail + plates (one lost on the left)
        cyl((s*1.60,-2.1,1.66),(s*1.60,2.2,1.66),.014,6);[cyl((s*1.25,y,1.60),(s*1.60,y,1.66),.014,6) for y in(-1.4,-.4,.6,1.6)]
        for i in range(5):
            if s<0 and i==3:continue
            y=-2.12+i*.87;t=R(-.03,.03);box((s*1.61-.005,y,.80+t),(s*1.61+.005,y+.85,1.72+t),'paint',0,('X',R(-.025,.025)));bolts([(s*1.615,y+.08,1.62),(s*1.615,y+.77,1.62)],(s,0,0),.02,.012,'steel')
        lathe([(0,.05),(.1,.05)],(s*1.2,2.7,1.32),(0,1,0),10,'tail')
        for y in(-1.75,-.75,.25,1.25):prism([(y-.32,.56),(y-.1,.72),(y+.1,.72),(y+.32,.56),(y+.30,.46),(y,.58),(y-.30,.46)],*sorted((s*.93,s*1.03)),'paint',.012);box((min(s*.94,s*1.07),y-.33,.62),(max(s*.94,s*1.07),y+.33,.665),'steel')
    box((-.95,-1.68,1.50),(-.35,-1.60,1.66),'paint',.02);box((-.86,-1.70,1.555),(-.44,-1.66,1.59),'bore');lathe([(0,.17),(.05,.16),(.10,.10)],(.62,-1.62,1.55),(0,-1,0),16);cyl((.62,-1.7,1.55),(.62,-2.0,1.56),.018,8);lamp((-1.18,-2.35,1.36))
    for i in range(7):box((-.62+i*.18,-2.79,.80),(-.47+i*.18,-2.71,1.05),'track',.012,('X',-.28),(0,-2.75,.92))
    for x in(-.78,.78):cyl((x,-2.5,1.12),(x,-2.52,1.19),.16,14,'paint')
    for x in(-.6,.6):
        box((x-.42,1.12,1.70),(x+.42,2.3,1.735),'paint',.01,('X',-.082));[box((x-.34,1.25+i*.11,1.735-i*.009),(x+.34,1.30+i*.11,1.765-i*.009),'steel',0,('X',.5)) for i in range(8)]
    lathe([(0,.17),(.02,.20),(1.28,.20),(1.30,.17)],(-.75,2.84,.96),(1,0,0),14,'soot');cyl((.35,2.9,1.1),(.35,2.96,1.3),.045,10,'soot');box((-.12,2.7,.5),(.12,2.92,.62),'steel',.02)
    shovel((-1.18,-.9,1.20));axe((1.1,-.6,1.20));box((1.0,.6,1.19),(1.34,1.0,1.42),'wood',.012);jerry((-1.12,.9,1.19));roll((-.9,2.35,1.78),(.7,2.35,1.78),.12)
    tube([(-.5,2.2,1.74),(-.8,1.9,1.77),(-.4,1.6,1.79),(.3,1.62,1.79),(.7,1.95,1.77),(.4,2.2,1.74)],.018,6)
    for y in np.linspace(-1.98,1.62,8):axle(float(y),.265,wheel([1.115,1.245],.225,.085,'rubber','paint',0,14,.02))
    axle(-2.42,.68,sprocket([1.04,1.32],.30,.035,14));axle(2.30,.60,wheel([1.18],.285,.16,'steel','paint',7))
    for y in(-1.45,-.45,.55,1.5):
        for s in(-1,1):lathe([(0,.10),(.2,.10)],(s*1.06,y,.97),(s,0,0),12,'rubber')
    CIR=[(-2.42,.68,.30),(-1.45,.97,.10),(-.45,.97,.10),(.55,.97,.10),(1.5,.97,.10),(2.30,.60,.285),(1.62,.265,.225),(-1.98,.265,.225)];LINKS=92;LT=.04
    cur='turret';TP=(0,-.18,1.78)
    pl=[(-.62,-1.08),(.62,-1.08),(1.02,-.45),(1.02,.55),(.66,1.0),(-.66,1.0),(-1.02,.55),(-1.02,-.45)];pl=[(x,y-.1) for x,y in pl];lathe([(0,.98),(.05,.98)],(0,-.18,1.76),(0,0,1),24);slab(pl,1.81,2.34,bev=.014,inset=.16,c=(0,-.1))
    slab([(x*.84,y*.84) for x,y in pl],2.335,2.36,bev=.008,inset=.02)
    lathe([(0,.31),(.27,.31),(.28,.34),(.33,.34),(.34,.28)],(0,.45,2.34),(0,0,1),20)
    for i in range(5):a=i/5*math.tau-math.pi/2;box((math.cos(a)*.31-.10,.45+math.sin(a)*.31-.035,2.45),(math.cos(a)*.31+.10,.45+math.sin(a)*.31+.035,2.57),'paint',.012,('Z',a+math.pi/2));box((math.cos(a)*.35-.06,.45+math.sin(a)*.35-.006,2.49),(math.cos(a)*.35+.06,.45+math.sin(a)*.35+.006,2.52),'bore',0,('Z',a+math.pi/2))
    hatch((0,.45,2.67),.24,18,.035);cyl((.45,-.5,2.36),(.45,-.5,2.42),.13,14,'paint');box((-.6,-.62,2.355),(-.3,-.3,2.385),'paint',.01)
    prism([(.93,1.88),(.95,2.26),(1.36,2.20),(1.38,1.92)],-.62,.62,bev=.025);box((-.5,1.3,2.215),(.5,1.36,2.235),'steel')
    for s in(-1,1):
        box((s*.985-.03,-.32,1.93),(s*.985+.03,.18,2.24),'paint',.012,('Y',-s*.27));arc=[(s*1.30,-.75),(s*1.38,-.2),(s*1.38,.5),(s*1.22,1.05),(s*.85,1.5)]
        for (xa,ya),(xb,yb) in zip(arc,arc[1:]):add([(xa,ya,1.86),(xb,yb,1.86),(xb,yb,2.42),(xa,ya,2.42),(xa-s*.01,ya-.004,1.86),(xb-s*.01,yb-.004,1.86),(xb-s*.01,yb-.004,2.42),(xa-s*.01,ya-.004,2.42)],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(3,2,6,7),(0,3,7,4),(1,5,6,2)])
        [cyl((s*.86,y,2.30),(s*1.37,y,2.30),.013,6) for y in(-.15,.45)];bolts([(s*1.39,y,z) for y in(-.12,.42) for z in(1.95,2.32)],(s,0,0),.018,.012,'steel');box((-.85+.01,1.51,1.86),(.85-.01,1.52,2.42),'paint') if s>0 else 0
    cyl((.15,.45,2.72),(.15,.45,2.86),.02,8);box((.11,.2,2.86),(.19,.62,2.94),'steel',.01);cyl((.15,.2,2.9),(.15,-.35,2.9),.026,8)
    cur='gun';GP=(0,-1.05,2.07)
    prism([(-1.0,1.88),(-1.25,1.92),(-1.30,2.07),(-1.25,2.23),(-1.0,2.27)],-.42,.42,bev=.02);lathe([(0,.185),(.12,.185),(.14,.15),(.48,.14),(.5,.09),(2.75,.065),(2.76,.082),(2.80,.10),(2.86,.10),(2.87,.062),(2.96,.062),(2.97,.10),(3.05,.10),(3.06,.062),(3.12,.062),(3.13,.095),(3.17,.085)],(0,-1.27,2.07),(0,-1,0),16)
    lathe([(0,.04),(.004,.04)],(0,-4.441,2.07),(0,-1,0),12,'bore');[box((s*.075-.03,-4.33,2.03),(s*.075+.03,-4.25,2.11),'bore') for s in(-1,1)];cyl((.27,-1.28,2.07),(.27,-1.6,2.07),.022,8);cyl((-.28,-1.29,2.12),(-.28,-1.31,2.12),.03,10,'bore')
    DEC=[('cross',(.05,1.28),.20,'hull'),('num432',(.15,2.16),.20,'turret')]
if T=='tiger':
    PAL=[(.62,.63,.62),(.36,.265,.12),(.60,.61,.60)];TX=1.44
    prism([(-2.35,.52),(-2.86,.86),(-2.72,1.20),(-1.58,1.34),(2.72,1.34),(2.92,.8),(2.6,.5)],-1.06,1.06,bev=.02)
    prism([(-1.66,1.24),(-1.62,1.86),(2.78,1.86),(2.90,1.24)],-1.60,1.60,bev=.018)
    for s in(-1,1):
        x0,x1=sorted((s*1.06,s*1.80));prism([(-1.66,1.30),(-2.75,1.32),(-3.05,1.12),(-3.04,1.09),(-2.74,1.29),(-1.66,1.27)],x0,x1);box((x0,2.7,1.28),(x1,3.0,1.31),'paint');prism([(3.0,1.30),(3.12,1.05),(3.1,1.05),(2.98,1.28)],x0,x1)
        for i in range(4):y=-1.55+i*1.1;box((min(s*1.60,s*1.78),y,1.235),(max(s*1.60,s*1.78),y+1.06,1.255),'paint',.004,('X',R(-.015,.015)))
        hatch((s*.98,-1.22,1.855),.26,18,.05);cyl((s*.98,-1.60,1.88),(s*.98,-1.50,1.97),.05,8,'steel')
        tube([(s*1.42,-1.4,1.875),(s*1.46,-.6,1.88),(s*1.44,.4,1.88),(s*1.46,1.4,1.88),(s*1.40,2.4,1.875)],.022,6);[lathe([(-.02,.06),(.02,.06)],(s*1.42,y,1.885),(0,0,1),10,'steel') for y in(-1.45,2.45)]
        lathe([(0,.12),(.02,.17),(.72,.17),(.76,.12)],(s*.52,3.02,1.02),(0,0,1),14,'soot');prism([(2.92,1.0),(3.24,1.02),(3.24,1.62),(2.92,1.60)],s*.52-.21,s*.52+.21,'soot',.03)
        box((s*1.15-.24,.98,1.855),(s*1.15+.24,2.55,1.885),'paint',.01);[box((s*1.15-.2,1.08+i*.12,1.885),(s*1.15+.2,1.125+i*.12,1.92),'steel',0,('X',.5)) for i in range(12)]
    box((-1.05,-1.72,1.56),(-.35,-1.64,1.74),'paint',.02);box((-.95,-1.735,1.625),(-.45,-1.70,1.665),'bore');lathe([(0,.21),(.06,.19),(.12,.11)],(.75,-1.65,1.60),(0,-1,0),18);cyl((.75,-1.75,1.6),(.75,-2.05,1.61),.02,8);lamp((0,-1.75,1.98))
    for i in range(5):box((-.62+i*.26,-2.86,.90),(-.40+i*.26,-2.76,1.14),'track',.014,('X',-.35),(0,-2.8,1.0))
    lathe([(0,.34),(.05,.32)],(0,1.75,1.86),(0,0,1),20);box((-.55,2.35,1.86),(.55,2.7,1.9),'paint',.01);jerry((-.3,2.45,1.9));roll((-.1,2.52,2.0),(.9,2.52,2.0),.12)
    shovel((.35,-2.4,1.27));axe((-.45,-2.35,1.26));box((-.14,2.9,.55),(.14,3.1,.68),'steel',.02)
    ys=np.linspace(-1.90,1.95,8)
    for i,y in enumerate(ys):axle(float(y),.44,wheel([1.26,1.60] if i%2 else [1.43],.385,.10,'rubber','paint',0,16,.03))
    axle(-2.45,.84,sprocket([1.22,1.66],.37,.04,16));axle(2.62,.70,wheel([1.44],.32,.20,'steel','paint',8))
    CIR=[(-2.45,.84,.37),(-1.35,.98,.0),(0,.95,0),(1.4,.96,0),(2.62,.70,.32),(1.95,.44,.385),(-1.90,.44,.385)];CIR=[c for c in CIR if c[2]>0];LINKS=88;LT=.05
    cur='turret';TP=(0,-.10,1.88)
    u=[(-.98,-.95),(.98,-.95)]+[(1.02*math.cos(a),.05+1.02*math.sin(a)) for a in np.linspace(0,math.pi,15)];lathe([(0,.95),(.04,.95)],(0,-.05,1.86),(0,0,1),24);slab(u,1.90,2.62,bev=.014)
    slab([(x*.97,y*.97) for x,y in u],2.615,2.645,bev=.008,inset=.01)
    lathe([(0,.36),(.24,.36),(.25,.40),(.31,.40),(.32,.34)],(-.46,.35,2.64),(0,0,1),20)
    for i in range(6):a=i/6*math.tau+.26;box((-.46+math.cos(a)*.362-.09,.35+math.sin(a)*.362-.006,2.745),(-.46+math.cos(a)*.362+.09,.35+math.sin(a)*.362+.006,2.775),'bore',0,('Z',a+math.pi/2))
    hatch((-.46,.35,2.96),.26,18,.035);box((.25,-.05,2.64),(.72,.42,2.675),'paint',.01);tube([(.35,.1,2.675),(.35,.1,2.73),(.6,.1,2.73),(.6,.1,2.675)],.012,5);lathe([(0,.16),(.05,.16),(.07,.1)],(.05,.55,2.64),(0,0,1),14);cyl((.55,-.5,2.64),(.55,-.5,2.7),.10,12,'paint')
    prism([(.98,2.0),(.98,2.48),(1.45,2.42),(1.45,2.05)],-.60,.60,bev=.03);box((-.02,1.44,2.0),(.02,1.47,2.45),'steel')
    for s in(-1,1):
        [cyl((s*1.0,-.72+i*.13,2.42),(s*1.22,-.80+i*.13,2.60),.05,10,'steel') for i in range(3)];cyl((s*1.0,.55,2.25),(s*1.05,.56,2.25),.10,14,'paint')
        for i in range(3):box((s*1.03-.03,-.25+i*.27,2.05),(s*1.03+.03,-.02+i*.27,2.32),'track',.012)
    cur='gun';GP=(0,-1.0,2.27)
    prism([(-.95,1.92),(-1.18,1.94),(-1.22,2.27),(-1.18,2.60),(-.95,2.62)],-.94,.94,bev=.025);lathe([(0,.29),(.12,.29),(.2,.20),(.55,.185),(.57,.125),(1.6,.11),(1.61,.10),(3.45,.082),(3.46,.115),(3.52,.13),(3.60,.13),(3.61,.08),(3.70,.08),(3.71,.13),(3.80,.13),(3.81,.08),(3.88,.08),(3.89,.12),(3.95,.105)],(0,-1.2,2.27),(0,-1,0),18)
    lathe([(0,.05),(.004,.05)],(0,-5.151,2.27),(0,-1,0),12,'bore');cyl((.55,-1.2,2.27),(.55,-1.42,2.27),.024,8);[cyl((-.45+i*.1,-1.21,2.33),(-.45+i*.1,-1.23,2.33),.028,10,'bore') for i in range(2)]
    DEC=[('cross',(.6,1.55),.20,'hull'),('num131',(.35,2.27),.24,'turret')]
# ---- one track link, modelled flat: along +y, outside face +z(up); placed later round the belt
cur='link';pts,LEN=belt(CIR,LINKS,LT*.5);pitch=LEN/LINKS;w=LW if T=='sherman' else .40 if T=='panzer' else .70;h=LT
box((-w/2,-pitch*.44,-h/2),(w/2,pitch*.44,h/2-.012),'track',0)
if T=='sherman':[box((-w/2+.03,y-.018,h/2-.014),(w/2-.03,y+.018,h/2+.012),'track',0) for y in(-pitch*.2,pitch*.2)]
else:[box((-w/2+.02,y-.014,h/2-.014),(w/2-.02,y+.014,h/2+.014),'track',0) for y in(-pitch*.3,pitch*.12)]
[box((x-.045,-pitch*.5,-h*.36),(x+.045,pitch*.5,h*.30),'steel',0) for x in((-w*.5-.01,w*.5+.01) if T=='sherman' else ())]
prism([(-pitch*.25,-h/2),(-pitch*.08,-h/2-.085),(pitch*.08,-h/2-.085),(pitch*.25,-h/2)],-.022 if T!='sherman' else -.03,.022 if T!='sherman' else .03,'track',0)
if T=='tiger':[prism([(-pitch*.2,-h/2),(-pitch*.08,-h/2-.07),(pitch*.08,-h/2-.07),(pitch*.2,-h/2)],x-.02,x+.02,'track',0) for x in(-.17,.17)]
# ---- materials
def sel(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o:x.select_set(True)
    bpy.context.view_layer.objects.active=o[0]
mats={}
OB={}
for k,l in P.items():
    for o in l:
        m=o['m']
        if m=='paint' and (k.startswith('Axle') or k=='link'):m='paintw'
        if m not in mats:mats[m]=bpy.data.materials.new(m)
        o.data.materials.append(mats[m])
    sel(*l);bpy.ops.object.join();ob=bpy.context.object;ob.name=k;ob.data.name=k;OB[k]=ob
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.quads_convert_to_tris();bpy.ops.object.mode_set(mode='OBJECT')
body=[OB['hull'],OB['turret'],OB['gun']];gear=[OB[k] for k in OB if k.startswith('Axle') or k=='link']
print(T,'tris',{k:len(o.data.polygons) for k,o in OB.items()},'links',LINKS,'pitch',round(pitch,3))
# unwrap; mirror-identical wheels share space by overlapping the same axle type
def unwrap(objs,mar):
    sel(*objs);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.001,scale_to_bounds=False);bpy.ops.uv.average_islands_scale();bpy.ops.uv.pack_islands(margin=mar,rotate=True);bpy.ops.object.mode_set(mode='OBJECT')
ax=[k for k in OB if k.startswith('Axle')];same={}
for k in ax:same.setdefault((len(OB[k].data.vertices),round(max(v.co.x for v in OB[k].data.vertices),3)),[]).append(k)
rep=[v[0] for v in same.values()];unwrap(body,.0016);unwrap([OB[k] for k in rep]+[OB['link']],.004)
for v in same.values():
    a=OB[v[0]].data.uv_layers.active.data;buf=np.zeros(len(a)*2);a.foreach_get('uv',buf)
    for k in v[1:]:
        d=OB[k].data
        if not d.uv_layers:d.uv_layers.new()
        d.uv_layers.active.data.foreach_set('uv',buf)
# ---- decals
def decal(n):
    im=Image.new('L',(512,512),0);d=ImageDraw.Draw(im)
    if n=='star':d.polygon([(256+math.sin(i*math.pi/5)*(250 if i%2==0 else 96),256-math.cos(i*math.pi/5)*(250 if i%2==0 else 96)) for i in range(10)],fill=255)
    elif n=='cross':   # plain Balkenkreuz outline
        d.rectangle((176,10,336,502),fill=255);d.rectangle((10,176,502,336),fill=255);d.rectangle((200,0,312,512),fill=90);d.rectangle((0,200,512,312),fill=90)
        for a in((0,0,170,170),(342,0,512,170),(0,342,170,512),(342,342,512,512)):d.rectangle(a,fill=0)
    else:
        f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',250);d.text((256,256),n[3:],font=f,fill=255,anchor='mm')
    a=np.asarray(im.filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32);p=f'/tmp/dec_{n}.png';Image.fromarray(a.astype(np.uint8)).save(p);i=bpy.data.images.load(p);i.colorspace_settings.name='Non-Color';return i
DI={n:decal(n) for n,*_ in DEC}
# ---- shaders
CFG={'paint':(None,.62,0,1.0),'paintw':(None,.70,0,1.0),'steel':((.055,.052,.05),.48,.75,.8),'track':((.075,.058,.045),.6,.6,1.0),'rubber':((.018,.017,.016),.86,0,.25),'canvas':((.16,.135,.075),.92,0,0),'bag':((.10,.105,.06),.92,0,0),'leather':((.07,.035,.018),.6,0,.3),'wood':((.17,.10,.05),.7,0,.2),'can':((.075,.08,.04),.6,0,.9),'glass':((.03,.035,.04),.12,0,0),'bore':((.004,.004,.004),.9,0,0),'soot':((.075,.04,.026),.88,.1,.5),'tail':((.18,.015,.01),.35,0,.2),'cable':((.06,.055,.05),.55,.7,.6)}
def build(m,k):
    m.use_nodes=True;n=m.node_tree;n.nodes.clear();L=n.links.new
    def N(t,**kw):
        x=n.nodes.new(t)
        for a,b in kw.items():setattr(x,a,b)
        return x
    def mt(op,a,b=None,cl=False):
        x=N('ShaderNodeMath',operation=op,use_clamp=cl)
        for i,v in enumerate((a,b)):
            if v is None:continue
            if hasattr(v,'is_output'):L(v,x.inputs[i])
            else:x.inputs[i].default_value=v
        return x.outputs[0]
    def ramp(v,a,b):
        x=N('ShaderNodeMapRange');x.interpolation_type='SMOOTHSTEP';L(v,x.inputs[0]);x.inputs[1].default_value=a;x.inputs[2].default_value=b;return x.outputs[0]
    def mix(f,a,b):
        x=N('ShaderNodeMix',data_type='RGBA')
        for i,v in((0,f),(6,a),(7,b)):
            if hasattr(v,'is_output'):L(v,x.inputs[i])
            else:x.inputs[i].default_value=v if i==0 else (*v,1)
        return x.outputs[2]
    geo=N('ShaderNodeNewGeometry');tc=geo.outputs['Position']
    def noise(scale,det=6,st=None,ro=.6,dist=0,off=0):
        mp=N('ShaderNodeMapping');L(tc,mp.inputs[0]);mp.inputs[3].default_value=st or (1,1,1);mp.inputs[1].default_value=(off,off*.7,off*1.3)
        x=N('ShaderNodeTexNoise');L(mp.outputs[0],x.inputs['Vector']);x.inputs['Scale'].default_value=scale;x.inputs['Detail'].default_value=det;x.inputs['Roughness'].default_value=ro;x.inputs['Distortion'].default_value=dist;return x.outputs[0]
    base,r0,me,wa=CFG[k];paint=k in('paint','paintw')
    sp=N('ShaderNodeSeparateXYZ');L(tc,sp.inputs[0]);sn=N('ShaderNodeSeparateXYZ');L(geo.outputs['Normal'],sn.inputs[0])
    bev=N('ShaderNodeBevel',samples=8);bev.inputs[0].default_value=.014 if paint else .008
    dp=N('ShaderNodeVectorMath',operation='DOT_PRODUCT');L(geo.outputs['Normal'],dp.inputs[0]);L(bev.outputs[0],dp.inputs[1]);edge=ramp(mt('SUBTRACT',1,dp.outputs['Value']),.01,.14)
    ao=N('ShaderNodeAmbientOcclusion',samples=16);ao.inputs['Distance'].default_value=.28;aov=ao.outputs['AO'];ao2=N('ShaderNodeAmbientOcclusion',samples=8);ao2.inputs['Distance'].default_value=.05
    n1=noise(5,9);n2=noise(38,7);big=noise(1.3,3,off=3);fine=noise(150,4)
    if paint:
        col=mix(ramp(n1,.3,.72),tuple(c*.82 for c in PAL[0]),tuple(c*1.18 for c in PAL[0]))
        if T=='panzer':
            for c,o,a in((PAL[1],11,.545),(PAL[2],23,.565)):
                q=ramp(mt('ADD',noise(1.55,2,(1,.75,1.5),.45,.5,o),mt('MULTIPLY',mt('SUBTRACT',n2,.5),.035)),a,a+.035);col=mix(mt('MULTIPLY',q,.92),col,c)
        if T=='sherman':col=mix(mt('MULTIPLY',ramp(big,.45,.7),.4),col,PAL[2])
        if T=='tiger':   # worn whitewash over dark yellow
            q=mt('ADD',mt('MULTIPLY',noise(9,8,(1,1,.35),.7,0,5),.75),mt('MULTIPLY',big,.35));q=mt('ADD',q,mt('MULTIPLY',edge,.12));col=mix(ramp(q,.565,.655),col,PAL[1])
        # decals
        for nm,(cy,cz),hs,part in DEC:
            if k=='paintw':break
            cb=N('ShaderNodeCombineXYZ');sg=mt('SIGN',sn.outputs[0]);L(mt('ADD',mt('MULTIPLY',mt('MULTIPLY',mt('SUBTRACT',sp.outputs[1],cy),sg),.5/hs),.5),cb.inputs[0]);L(mt('ADD',mt('MULTIPLY',mt('SUBTRACT',sp.outputs[2],cz),.5/hs),.5),cb.inputs[1])
            ti=N('ShaderNodeTexImage');ti.image=DI[nm];ti.extension='CLIP';L(cb.outputs[0],ti.inputs[0]);xmin={'hull':1.25,'turret':.86}[part];f=mt('MULTIPLY',ramp(mt('ABSOLUTE',sn.outputs[0]),.55,.75),ramp(mt('ABSOLUTE',sp.outputs[0]),xmin-.05,xmin))
            v=ti.outputs[0];chip=ramp(mt('ADD',mt('MULTIPLY',n2,.7),mt('MULTIPLY',n1,.3)),.36,.46);f=mt('MULTIPLY',f,chip)
            if nm=='cross':col=mix(mt('MULTIPLY',f,ramp(v,.2,.3)),col,(.012,.012,.012));col=mix(mt('MULTIPLY',f,ramp(v,.5,.9)),col,(.62,.61,.57))
            else:col=mix(mt('MULTIPLY',f,ramp(v,.3,.7)),col,(.62,.61,.57) if nm=='star' else (.45,.03,.02) if T=='panzer' else (.02,.02,.02))
    else:col=mix(ramp(n2,.25,.75),tuple(c*.72 for c in base),tuple(c*1.3 for c in base))
    if k in('canvas','bag'):col=mix(mt('MULTIPLY',ramp(n1,.4,.7),.5),col,tuple(c*.5 for c in base))
    rough=mt('ADD',r0,mt('MULTIPLY',mt('SUBTRACT',n1,.5),.4));metal=me
    # chips: primer ring, then bare steel
    wv=mt('ADD',mt('MULTIPLY',edge,.55),mt('MULTIPLY',mt('ADD',mt('MULTIPLY',n2,.6),mt('MULTIPLY',n1,.4)),1.0));c1=mt('MULTIPLY',ramp(wv,.76,.82),wa,True);c2=mt('MULTIPLY',ramp(wv,.835,.90),wa,True)
    if paint or k=='can':col=mix(c1,col,(.085,.032,.018));col=mix(c2,col,(.17,.165,.155));metal=mt('MULTIPLY',c2,.8);rough=mt('SUBTRACT',rough,mt('MULTIPLY',c2,.2))
    else:col=mix(mt('MULTIPLY',c2,.8),col,(.30,.29,.27) if me else tuple(min(1,c*2) for c in base))
    # rust runs + rain streaks on upright plates
    vert=mt('SUBTRACT',1,ramp(mt('ABSOLUTE',sn.outputs[2]),.35,.75));stk=ramp(noise(13,5,(1,1,.055),.65,0,2),.56,.74)
    if paint:
        col=mix(mt('MULTIPLY',mt('MULTIPLY',stk,vert),.42),col,(.10,.055,.028) if T!='tiger' else (.22,.13,.06));col=mix(mt('MULTIPLY',mt('MULTIPLY',ramp(noise(17,4,(1,1,.05),.6,0,9),.58,.75),vert),.30),col,(.025,.022,.018))
    # grime in recesses, dust on top, mud low down
    occ=ramp(aov,.2,.95);cav=ramp(ao2.outputs['AO'],.3,.95);d=mt('MULTIPLY',mt('SUBTRACT',1,cav),ramp(n1,.25,.6),True)
    if k not in('bore','glass'):
        col=mix(mt('MULTIPLY',d,.72),col,(.032,.025,.017));MUD=(.105,.076,.048) if T!='tiger' else (.13,.105,.08)
        zz=ramp(mt('ADD',sp.outputs[2],mt('MULTIPLY',mt('SUBTRACT',n1,.5),.9)),1.25 if k!='track' else 5,.35 if k!='track' else 4);sp1=ramp(noise(24,6,None,.7,0,7),.50,.62)
        mud=mt('MULTIPLY',zz,mt('ADD',mt('MULTIPLY',sp1,.75),mt('MULTIPLY',mt('SUBTRACT',1,cav),.6)),True)
        if k in('track','rubber'):mud=mt('MULTIPLY',ramp(mt('ADD',n2,mt('MULTIPLY',mt('SUBTRACT',1,cav),.35)),.42,.66),.85,True)
        top=mt('MULTIPLY',ramp(sn.outputs[2],.55,.95),mt('MULTIPLY',ramp(n1,.35,.7),.34));col=mix(top,col,(.21,.165,.105) if T!='tiger' else (.55,.55,.54));col=mix(mt('MULTIPLY',mud,.9),col,MUD)
        rough=mt('ADD',mt('ADD',rough,mt('MULTIPLY',mud,.3)),mt('MULTIPLY',top,.3),True)
        if hasattr(metal,'is_output'):metal=mt('MULTIPLY',metal,mt('SUBTRACT',1,mud))
        elif metal:metal=mt('MULTIPLY',mt('SUBTRACT',1,mt('MULTIPLY',mud,.9)),metal)
    # surface relief: cast texture, weld beads in seams, zimmerit ridges on the Tiger
    height=mt('ADD',mt('MULTIPLY',fine,.25),mt('MULTIPLY',n2,.5));dist=.004
    if k=='paint':
        weld=mt('MULTIPLY',ramp(mt('SUBTRACT',1,ao2.outputs['AO']),.28,.42),mt('ADD',.5,mt('MULTIPLY',fine,1.)));height=mt('ADD',height,mt('MULTIPLY',weld,1.2))
        if T=='tiger':
            zr=mt('ADD',mt('MULTIPLY',mt('SINE',mt('ADD',mt('MULTIPLY',sp.outputs[2],150),mt('MULTIPLY',n1,5))),.5),.5);low=mt('SUBTRACT',1,ramp(sp.outputs[2],1.95,2.0));height=mt('ADD',height,mt('MULTIPLY',mt('MULTIPLY',zr,vert),mt('ADD',mt('MULTIPLY',low,1.0),.35)));dist=.006
    if k in('canvas','bag'):height=mt('ADD',mt('MULTIPLY',noise(7,4,None,.6,.8),2.5),mt('MULTIPLY',fine,.4));dist=.02
    if k!='glass' and k!='bore':height=mt('ADD',height,mt('MULTIPLY',mt('MULTIPLY',mud,n2),2.2));height=mt('SUBTRACT',height,mt('MULTIPLY',c1,.5))
    b=N('ShaderNodeBump');b.inputs['Strength'].default_value=.75;b.inputs['Distance'].default_value=dist;L(height,b.inputs['Height']);L(bev.outputs[0],b.inputs['Normal'])
    cc=N('ShaderNodeCombineColor');L(ramp(aov,0,1),cc.inputs[0]);L(rough,cc.inputs[1])
    if hasattr(metal,'is_output'):L(metal,cc.inputs[2])
    else:cc.inputs[2].default_value=metal
    col=mix(mt('MULTIPLY',mt('SUBTRACT',1,occ),.5),col,(.012,.010,.008))
    if k not in('bore',):   # burnt out: soot, bare scale, rust bloom, pale ash
        zt=ramp(sp.outputs[2],.4,2.7);q=mt('ADD',mt('MULTIPLY',noise(1.1,4,None,.6,.6,31),.75),mt('MULTIPLY',n2,.25))
        ru=mix(ramp(n2,.35,.68),(.050,.021,.011),(.155,.062,.024));bc=mix(ramp(q,.40,.60),(.016,.014,.013),ru)
        bc=mix(mt('MULTIPLY',mt('MULTIPLY',ramp(noise(4,7,None,.7,.4,17),.55,.70),ramp(sn.outputs[2],-.2,.8)),.55),bc,(.21,.195,.18));bc=mix(mt('MULTIPLY',mt('MULTIPLY',ramp(noise(9,5,(1,1,.07),.65,0,23),.52,.72),vert),.6),bc,(.012,.011,.010));bc=mix(mt('MULTIPLY',edge,.35),bc,(.20,.10,.05))
        keep=mt('MULTIPLY',mt('SUBTRACT',1,zt),ramp(noise(1.7,3,off=41),.56,.66));col=mix(mt('SUBTRACT',1,mt('MULTIPLY',keep,.55)),col,bc);cc=N('ShaderNodeCombineColor');L(ramp(aov,0,1),cc.inputs[0]);L(mt('ADD',.74,mt('MULTIPLY',mt('SUBTRACT',n1,.5),.5),True),cc.inputs[1]);cc.inputs[2].default_value=.08
        col=mix(mt('MULTIPLY',mt('SUBTRACT',1,occ),.6),col,(.006,.005,.005))
    em=N('ShaderNodeEmission');bs=N('ShaderNodeBsdfPrincipled');L(b.outputs[0],bs.inputs['Normal']);o=N('ShaderNodeOutputMaterial');t=N('ShaderNodeTexImage');L(em.outputs[0],o.inputs[0]);L(col,em.inputs[0])
    return dict(n=n,L=L,em=em,bs=bs,o=o,t=t,col=col,orm=cc.outputs[0])
B=[build(m,k) for k,m in mats.items()];S.render.bake.margin=8;S.cycles.use_denoising=False
def place(k,i):   # link i of the belt, side s
    pass
def bake(tag,objs,res):
    IM={}
    for name,typ,smp in(('col','EMIT',6),('orm','EMIT',5),('nrm','NORMAL',6)):
        img=bpy.data.images.new(tag+name,res,res);img.colorspace_settings.name='sRGB' if name=='col' else 'Non-Color'
        for b in B:
            b['t'].image=img;b['n'].nodes.active=b['t']
            if typ=='EMIT':b['L'](b[name],b['em'].inputs[0]);b['L'](b['em'].outputs[0],b['o'].inputs[0])
            else:b['L'](b['bs'].outputs[0],b['o'].inputs[0])
        S.cycles.samples=smp;sel(*objs);bpy.ops.object.bake(type=typ);img.filepath_raw=f'{out}/wreck_{tag}{name}.png';img.file_format='PNG';img.save();IM[name]=img;print(tag,name,round(time.time()-t0),flush=True)
    fm=bpy.data.materials.new(T+'_'+tag+'Baked');fm.use_nodes=True;n=fm.node_tree;b=n.nodes['Principled BSDF']
    def tx(i):
        x=n.nodes.new('ShaderNodeTexImage');x.image=i;return x
    n.links.new(tx(IM['col']).outputs[0],b.inputs['Base Color']);sp=n.nodes.new('ShaderNodeSeparateColor');n.links.new(tx(IM['orm']).outputs[0],sp.inputs[0]);n.links.new(sp.outputs[1],b.inputs['Roughness']);n.links.new(sp.outputs[2],b.inputs['Metallic']);nm=n.nodes.new('ShaderNodeNormalMap');n.links.new(tx(IM['nrm']).outputs[0],nm.inputs['Color']);n.links.new(nm.outputs[0],b.inputs['Normal']);return fm
if BAKE:
    OB['link'].location=(0,0,-4);bpy.context.view_layer.update()
    fb=bake('b_',body,RES)
    others=[OB[k] for k in ax if k not in rep]
    # bake each wheel type clear of the hull so occlusion is its own
    for o in body+others:o.hide_render=True
    fg=bake('g_',[OB[k] for k in rep]+[OB['link']],RES//2)
    for o in body+others:o.hide_render=False
    for o in body:o.data.materials.clear();o.data.materials.append(fb);[setattr(p,'material_index',0) for p in o.data.polygons]
    for o in gear:o.data.materials.clear();o.data.materials.append(fg);[setattr(p,'material_index',0) for p in o.data.polygons]
lk=OB['link'];lk.location=(0,0,0);bpy.context.view_layer.update();bm=bmesh.new();rnd=random.Random(5)
def put(M):me=lk.data.copy();me.transform(M);bm.from_mesh(me);bpy.data.meshes.remove(me)
def frame(p,d,x,roll=0):up=Vector((0,-d.z,d.y));return Matrix(((1,0,0,x),(0,d.y,up.y,p[0]),(0,d.z,up.z,p[1]),(0,0,0,1)))@Matrix.Rotation(roll,4,'Y')
for s in(-1,1):
    for i in range(LINKS):
        (y,z),(y2,z2)=pts[i-1],pts[(i+1)%LINKS]
        if s>0 and pts[i][1]>.30:continue
        put(frame(pts[i],Vector((0,y2-y,z2-z)).normalized(),s*TX))
# the thrown track lies curled beside the front
p=Vector((1.38,-1.55,.06));a=-1.35
for i in range(22):
    d=Vector((math.cos(a),math.sin(a),0));put(Matrix.Translation(p+Vector((0,0,rnd.uniform(0,.015))))@Matrix.Rotation(a-math.pi/2,4,'Z')@Matrix.Rotation(rnd.uniform(-.04,.04),4,'Y'));p+=d*pitch;a+=.0 if i<8 else .085
me=bpy.data.meshes.new('Tracks');bm.to_mesh(me);bm.free()
for m in lk.data.materials:me.materials.append(m)
tr=bpy.data.objects.new('Tracks',me);S.collection.objects.link(tr);bpy.data.objects.remove(lk);del OB['link']
def spin(o,c,M):o.data.transform(Matrix.Translation(c)@M.to_4x4()@Matrix.Translation(-Vector(c)))
spin(OB['gun'],GP,Matrix.Rotation(math.radians(8),3,'X'));yaw=Matrix.Rotation(math.radians(-31),3,'Z')@Matrix.Rotation(math.radians(2.5),3,'Y')
for k in('gun','turret'):spin(OB[k],TP,yaw)
sel(OB['hull'],OB['turret'],OB['gun']);bpy.ops.object.join();OB['hull'].name='Hull'
g=[OB[k] for k in ax]+[tr];sel(tr,*g);bpy.ops.object.join();tr.name='RunningGear'
bpy.ops.export_scene.gltf(filepath=f'{out}/wreck_new.glb',export_format='GLB',export_apply=False)
print('DONE wreck',round(time.time()-t0),'s')
