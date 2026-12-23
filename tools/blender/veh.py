# soft vehicles: truck, jeep, half-track, Kubelwagen. Reuses the helpers and paint shaders of tank.py
import sys
src=open('/home/claude/bl/tank.py').read();exec(src[:src.index("DEC=[] #")])
DEC=[];VM={'opel':'panzer'}
_lathe=lathe
def lathe(prof,c,axis,n=16,m='paint',bev=0):   # a profile that returns to its first radius and offset is a ring: no end caps
    if m!='rubber' or abs(prof[0][1]-prof[-1][1])>1e-6:return _lathe(prof,c,axis,n,m,bev)
    a=Vector(axis).normalized();u=a.orthogonal().normalized();w=a.cross(u);c=Vector(c);k=len(prof)-1;V=[]
    for t,q in prof[:-1]:V+=[c+a*t+(u*math.cos(i/n*math.tau)+w*math.sin(i/n*math.tau))*q for i in range(n)]
    return add(V,[(j*n+i,j*n+(i+1)%n,((j+1)%k)*n+(i+1)%n,((j+1)%k)*n+i) for j in range(k) for i in range(n)],m,bev)
def loft(secs,m='paint',bev=0,cap=True):   # secs: (y,[(x,z),...]) same count
    n=len(secs[0][1]);V=[(x,y,z) for y,s in secs for x,z in s];F=[]
    for k in range(len(secs)-1):F+=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for i in range(n)]
    if cap:F+=[tuple(range(n)),tuple(range((len(secs)-1)*n,len(secs)*n))]
    return add(V,F,m,bev)
def arch(w,z0,z1,n=9,e=2.6,x=0):   # rounded-top section
    p=[(x-w,z0)]
    for i in range(n):
        a=math.pi-i/(n-1)*math.pi;c,s=math.cos(a),math.sin(a);p.append((x+w*math.copysign(abs(c)**(2/e),c),z0+(z1-z0)*(.45+.55*abs(s)**(2/e))))
    return p+[(x+w,z0)]
def fender(x0,x1,cy,cz,r,a0,a1,th=.025,n=11,m='paint',lip=.05):
    V=[];F=[]
    for i in range(n):
        a=math.radians(a0+(a1-a0)*i/(n-1));c,s=math.cos(a),math.sin(a)
        for x,q in((x0,r),(x1,r),(x1,r-lip),(x1-math.copysign(th,x1-x0),r-lip),(x1-math.copysign(th,x1-x0),r-th),(x0,r-th)):V.append((x,cy+c*q,cz+s*q))
    for k in range(n-1):F+=[(k*6+i,k*6+(i+1)%6,(k+1)*6+(i+1)%6,(k+1)*6+i) for i in range(6)]
    F+=[tuple(range(6)),tuple(range((n-1)*6,n*6))];return add(V,F,m)
def tyre(s,x,y,z,r,w,holes=6,tread=24):
    a=(s,0,0);c=(s*(x-w/2),y,z);lathe([(.12*w,.60*r),(.02*w,.74*r),(0,.86*r),(.14*w,.965*r),(.3*w,r*.985),(.7*w,r*.985),(.86*w,.965*r),(w,.86*r),(.98*w,.74*r),(.88*w,.60*r),(.12*w,.60*r)],c,a,22,'rubber')
    for i in range(tread):
        for e in(0,1):
            t=(i+.5*e)/tread*math.tau;d=Vector((0,math.cos(t),math.sin(t)));q=Vector((0,-math.sin(t),math.cos(t)));p=Vector(c)+Vector((s*w*(.27+.46*e),0,0))+d*r*.985;X=Vector((s*w*.2,0,0));h=d*r*.028;q1=q*r*.055
            add([p-X-q1,p-X+q1,p+X+q1,p+X-q1,p-X*.9-q1*.8+h,p-X*.9+q1*.8+h,p+X*.9+q1*.8+h,p+X*.9-q1*.8+h],[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],'rubber')
    lathe([(.1*w,.61*r),(.86*w,.62*r),(.90*w,.57*r),(.7*w,.53*r),(.52*w,.40*r),(.55*w,.24*r),(.8*w,.21*r),(.84*w,.10*r)],c,a,18,'paint')
    for i in range(holes):
        t=i/holes*math.tau;lathe([(0,r*.055),(.004,r*.055)],(s*(x-w/2+w*.555),y+math.cos(t)*r*.44,z+math.sin(t)*r*.44),a,8,'bore')
    bolts([(s*(x-w/2+w*.60),y+math.cos(i/5*math.tau)*r*.31,z+math.sin(i/5*math.tau)*r*.31) for i in range(5)],a,.012,.018,'steel')
def wax(name,y,z,f):
    global cur;o=cur;cur=name;AX[name]=(y,z)
    for s in(-1,1):f(s,y,z)
    cur=o
def ring(c,axis,R_,r,m='steel',n=20):
    a=Vector(axis).normalized();u=a.orthogonal().normalized();w=a.cross(u);c=Vector(c);tube([c+(u*math.cos(i/n*math.tau)+w*math.sin(i/n*math.tau))*R_ for i in range(n+1)],r,6,m)
def seat(x,y,z,w=.24):box((x-w,y-.24,z),(x+w,y+.24,z+.13),'canvas',.035);box((x-w,y+.22,z+.08),(x+w,y+.31,z+.56),'canvas',.035,('X',-.14))
def steer(x,y,z):ring((x,y,z),(0,.75,.66),.19,.013,'bore',16);cyl((x,y,z),(x,y-.38,z-.36),.016,6);[cyl((x,y,z),(x+math.cos(a)*.18,y-math.sin(a)*.12,z+math.sin(a)*.135),.008,4) for a in(.5,2.6,4.7)]
def pane(x0,x1,y,z0,z1,tilt=0,fr='paint',t=.03):   # framed window
    dy=(z1-z0)*tilt
    for a,b in(((x0,z0),(x1,z0)),((x0,z1),(x1,z1)),((x0,z0),(x0,z1)),((x1,z0),(x1,z1))):
        f=lambda p:(p[0],y+(p[1]-z0)*tilt,p[1]);A,B=Vector(f(a)),Vector(f(b));d=(B-A).normalized();u=Vector((0,1,0));w=d.cross(u).normalized();V=[]
        for p in(A-d*t*.5,B+d*t*.5):V+=[p+u*t*.45+w*t*.5,p+u*t*.45-w*t*.5,p-u*t*.45-w*t*.5,p-u*t*.45+w*t*.5]
        add(V,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],fr)
    add([(x0,y,z0),(x1,y,z0),(x1,y+dy,z1),(x0,y+dy,z1),(x0,y+.006,z0),(x1,y+.006,z0),(x1,y+dy+.006,z1),(x0,y+dy+.006,z1)],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(3,2,6,7)],'glass')
def lampR(c,r=.10):
    x,y,z=c;lathe([(-.02,r*.35),(.04,r*.8),(.10,r),(.13,r*1.04),(.135,r*.96)],(x,y,z),(0,-1,0),14);lathe([(0,r*.93),(.012,r*.7),(.016,.01)],(x,y-.132,z),(0,-1,0),14,'glass')
GEAR=[]
if T=='opel':
    PAL=[(.195,.158,.088),(.10,.105,.06),(.085,.05,.028)]
    for s in(-1,1):box((s*.42-.05,-2.75,.60),(s*.42+.05,3.0,.78),'steel')
    # bonnet, grille, cab
    loft([(-2.62,arch(.33,.80,1.42)),(-2.55,arch(.37,.78,1.50)),(-1.9,arch(.47,.78,1.56)),(-1.30,arch(.60,.78,1.60))],bev=.006)
    loft([(-2.68,arch(.27,.80,1.38,9,2.2)),(-2.60,arch(.355,.74,1.50,9,2.2))],'paint');[box((x-.009,-2.705,.84),(x+.009,-2.64,1.36-abs(x)*.5),'steel') for x in np.linspace(-.22,.22,11)]
    tube([(0,-2.6,1.502),(0,-1.9,1.562),(0,-1.3,1.602)],.012,5,'steel')
    for s in(-1,1):
        for i in range(9):y=-2.32+i*.105;box((s*.445-.012+i*s*.0125,y,1.02),(s*.445+.012+i*s*.0125,y+.03,1.34),'steel',0,('Z',s*.35))
        xs=sorted((s*.40,s*.98));fender(s*.42,s*.99,-2.22,.52,.62,18,196,lip=.09);prism([(-1.62,.72),(-1.62,.76),(-.25,.70),(-.25,.64)],*sorted((s*.62,s*.99)),'paint',.006);lampR((s*.62,-2.62,1.12),.115);cyl((s*.62,-2.55,.95),(s*.62,-2.55,1.02),.02,6)
        lathe([(0,.035),(.09,.035)],(s*.93,-2.55,1.0),(0,-1,0),8,'steel')
    prism([(-1.32,.78),(-1.30,1.62),(-1.02,2.16),(-.94,2.24),(-.02,2.24),(.03,2.18),(.03,.78)],-.86,.86,bev=.05)
    pane(-.74,-.03,-1.315,1.60,2.02,.50,'steel',.03);pane(.03,.74,-1.315,1.60,2.02,.50,'steel',.03)
    for s in(-1,1):
        x=s*.862;[box((min(x,x+s*.012),a,b),(max(x,x+s*.012),c,d),'steel') for a,b,c,d in((-1.06,.86,-1.045,1.62),(-.16,.86,-.145,2.08),(-1.06,.86,-.15,.875))];box((min(x,x+s*.01),-.98,1.58),(max(x,x+s*.01),-.24,2.02),'glass');[box((min(x,x+s*.018),a,b),(max(x,x+s*.018),c,d),'paint') for a,b,c,d in((-1.0,1.56,-.22,1.585),(-1.0,2.015,-.22,2.04),(-1.01,1.56,-.98,2.04),(-.24,1.56,-.21,2.04))]
        box((min(x,x+s*.045),-.30,1.36),(max(x,x+s*.045),-.18,1.385),'steel');cyl((s*.84,-1.2,1.75),(s*1.06,-1.32,1.80),.009,5);lathe([(0,.075),(.012,.075)],(s*1.06,-1.32,1.85),(0,1,0),12,'steel')
    box((-.95,-2.98,.60),(.95,-2.90,.74),'steel',.012);box((-.3,-2.995,.52),(.3,-2.98,.60),'can');[box((s*.42-.04,-2.92,.60),(s*.42+.04,-2.7,.74),'steel') for s in(-1,1)]
    # bed: planked sides, posts, tilt on hoops
    box((-1.08,.10,.98),(1.08,3.02,1.04),'wood');[box((-1.08,y-.05,.86),(1.08,y+.05,.98),'steel') for y in(.35,1.1,1.85,2.7)]
    for s in(-1,1):
        for i in range(4):box((s*1.07-.018,.10,1.05+i*.165),(s*1.07+.018,3.02,1.20+i*.165),'wood',.006)
        for y in(.18,.88,1.58,2.28,2.94):box((min(s*1.09,s*1.12),y-.035,.92),(max(s*1.09,s*1.12),y+.035,1.72),'steel',.004);bolts([(s*1.12,y,1.12+k*.165) for k in range(4)],(s,0,0),.012,.01,'steel')
    for y in(.10,3.02):
        for i in range(4):box((-1.07,y-.018,1.05+i*.165),(1.07,y+.018,1.20+i*.165),'wood',.006)
    S_=[];yy=np.linspace(.08,3.04,17)
    for k,y in enumerate(yy):
        sag=.045*math.sin((k%4)/4*math.pi);S_.append((float(y),[(-1.10,1.45)]+[(x*(1-sag*.35),z-sag) for x,z in arch(1.10,1.55,2.70,13,2.7)[1:-1]]+[(1.10,1.45)]))
    loft(S_,'canvas');[tube([(x*1.012,float(y),z+.008) for x,z in arch(1.10,1.55,2.70,13,2.7)[1:-1]],.014,5,'cable') for y in(yy[4],yy[8],yy[12])]
    add([(x*.86,3.052,1.72+(z-1.55)*.80) for x,z in arch(1.10,1.55,2.70,13,2.7)[1:-1]]+[(x*.86,3.046,1.72+(z-1.55)*.80) for x,z in arch(1.10,1.55,2.70,13,2.7)[1:-1]],[tuple(range(13)),tuple(range(25,12,-1))],'bore')
    for s in(-1,1):fender(s*.62,s*1.10,1.55,.51,.62,25,155,lip=.05);cyl((s*.6,.25,.66),(s*.6,.95,.66),.16,12,'can') if s>0 else jerry((-.95,.45,.52))
    lathe([(0,.05),(.05,.05)],(-.8,3.04,.92),(0,1,0),8,'tail');shovel((-.80,-2.2,1.62-.99+.12)) if 0 else 0
    wax('Axle_Front',-2.25,.51,lambda s,y,z:tyre(s,.81,y,z,.51,.22));wax('Axle_Rear',1.55,.51,lambda s,y,z:[tyre(s,.68,y,z,.51,.20),tyre(s,.95,y,z,.51,.20)] and 0)
if T=='jeep':
    PAL=[(.074,.080,.036),(.074,.080,.036),(.10,.10,.05)]
    side=[(-1.02,.56),(-1.02,.98),(-.62,1.02),(-.50,.98),(-.42,.74),(-.30,.62),(.18,.62),(.30,.70),(.40,.94),(.55,1.02),(1.74,1.02),(1.74,.60),(1.46,.58),(1.40,.80),(1.28,.88),(.80,.88),(.68,.80),(.60,.56)]
    for s in(-1,1):prism(side,*sorted((s*.745,s*.775)),'paint',.006);tube([(s*.76,y,z+.008) for y,z in side[1:11]],.013,5,'paint')
    box((-.75,-1.02,.54),(.75,1.74,.58));box((-.75,1.71,.58),(.75,1.745,1.02),'paint',.006);box((-.75,.72,.58),(.75,1.72,.80),'paint');box((-.75,-1.03,.56),(.75,-.98,1.02))
    loft([(-1.72,[(-.50,.68),(-.50,.98),(-.44,1.02),(.44,1.02),(.50,.98),(.50,.68)]),(-1.0,[(-.62,.68),(-.62,1.03),(-.55,1.075),(.55,1.075),(.62,1.03),(.62,.68)])],bev=.012)
    # grille with slots and lamps
    slab([(-.70,-1.745),(.70,-1.745),(.70,-1.725),(-.70,-1.725)],.52,1.01,bev=.006)
    [box((x-.026,-1.752,.66),(x+.026,-1.738,.94),'bore') for x in np.linspace(-.27,.27,7)]
    for s in(-1,1):
        lathe([(0,.115),(.018,.118),(.02,.10)],(s*.49,-1.745,.80),(0,-1,0),16);lathe([(0,.098),(.014,.07),(.018,.01)],(s*.49,-1.76,.80),(0,-1,0),16,'glass');lathe([(0,.035),(.02,.03)],(s*.61,-1.745,.93),(0,-1,0),8,'glass')
        V=sorted((s*.52,s*.79));prism([(-1.70,.86),(-1.72,.82),(-1.70,.815),(-1.66,.845),(-.92,.86),(-.72,.62),(-.70,.62),(-.90,.885),(-1.66,.885)],*V,'paint',.004)
        box((min(s*.80,s*.775),-1.0,1.0),(max(s*.80,s*.775),-.95,1.05),'steel');tube([(s*.78,.62,.84),(s*.83,.66,.86),(s*.83,1.0,.86),(s*.78,1.04,.84)],.011,5,'steel');lathe([(0,.04),(.03,.04)],(s*.62,1.745,.88),(0,1,0),8,'tail')
    box((-.72,-1.90,.44),(.72,-1.83,.56),'steel',.01);[box((s*.36-.03,-1.86,.46),(s*.36+.03,1.7,.54),'steel') for s in(-1,1)]
    pane(-.70,-.012,-.86,1.06,1.50,.16,'paint',.035);pane(.012,.70,-.86,1.06,1.50,.16,'paint',.035);roll((-.62,-.70,1.565),(.62,-.70,1.565),.05,'canvas');[box((s*.72-.02,-.92,.98),(s*.72+.02,-.82,1.12),'steel') for s in(-1,1)]
    steer(-.36,-.42,1.06);seat(-.36,.10,.62);seat(.36,.10,.62);box((-.42,1.05,.80),(.42,1.35,.92),'canvas',.04);box((-.42,1.34,.86),(.42,1.42,1.22),'canvas',.035)
    cyl((.05,-.45,.58),(.10,-.28,.92),.012,5);lathe([(0,.025),(.03,.025)],(.10,-.28,.92),(0,0,1),6,'bore')
    roll((-.60,1.60,1.06),(.60,1.60,1.06),.075,'canvas');tube([(-.70,1.50,1.0),(-.70,1.62,1.16),(.70,1.62,1.16),(.70,1.50,1.0)],.014,6,'paint')
    cur='hull';o=[lathe([(0,.24),(.02,.33),(.04,.38),(.12,.39),(.16,.37),(.18,.24),(0,.24)],(.18,1.76,.83),(0,1,0),22,'rubber'),lathe([(.03,.24),(.12,.24),(.11,.14),(.17,.08)],(.18,1.76,.83),(0,1,0),16)];jerry((-.42,1.86,.58));shovel((-.80,-.30,.60)) if 0 else 0
    cyl((-.80,.50,.71),(-.80,1.35,.71),.015,6,'wood');box((-.815,.34,.63),(-.785,.52,.79),'steel',.01);cyl((-.62,1.6,1.0),(-.63,1.66,2.6),.006,5,'steel',.002)
    star=[(math.sin(i*math.pi/5)*(.27 if i%2==0 else .105),-1.36-math.cos(i*math.pi/5)*(.27 if i%2==0 else .105)) for i in range(10)];z=lambda y:1.024+(y+1.72)*.0765
    add([(x,y,z(y)+.004) for x,y in star]+[(x,y,z(y)-.004) for x,y in star],[tuple(range(10)),tuple(range(19,9,-1))]+[(i,(i+1)%10,10+(i+1)%10,10+i) for i in range(10)],'white')
    DEC=[('star',(1.12,.97),.0001,'jeep')][:0]
    wax('Axle_Front',-1.04,.39,lambda s,y,z:tyre(s,.62,y,z,.385,.17,0,26));wax('Axle_Rear',1.04,.39,lambda s,y,z:tyre(s,.62,y,z,.385,.17,0,26))
if T=='kubel':
    PAL=[(.27,.205,.105),(.27,.205,.105),(.2,.15,.08)]
    side=[(-.92,.42),(-.95,.90),(-.80,.98),(.98,.98),(1.10,.92),(1.12,.42)]
    for s in(-1,1):
        prism(side,*sorted((s*.70,s*.73)),'paint',.006);tube([(s*.72,-.82,.985),(s*.72,.98,.985)],.016,6,'paint')
        for y0,y1 in((-.72,-.06),(.02,.70)):   # pressed ribs and door seams
            for zz in(.54,.64,.74,.84):box((min(s*.725,s*.745),y0+.05,zz),(max(s*.725,s*.745),y1-.05,zz+.035),'paint',.006)
            for y in(y0,y1):box((min(s*.728,s*.738),y-.006,.46),(max(s*.728,s*.738),y+.006,.96),'bore')
        box((min(s*.73,s*.765),-.12,.88),(max(s*.73,s*.765),-.04,.90),'steel');box((min(s*.73,s*.765),.62,.88),(max(s*.73,s*.765),.70,.90),'steel')
        fender(s*.42,s*.80,-1.20,.38,.46,10,190,lip=.05);fender(s*.42,s*.80,1.20,.38,.46,-8,172,lip=.05);prism([(-.78,.36),(-.78,.39),(.78,.39),(.78,.36)],*sorted((s*.70,s*.80)))
        lampR((s*.60,-1.42,.88),.085);cyl((s*.60,-1.38,.72),(s*.60,-1.38,.82),.016,6);lathe([(0,.035),(.03,.035)],(s*.62,1.68,.72),(0,1,0),8,'tail')
    box((-.72,-.92,.40),(.72,1.12,.44));box((-.71,1.08,.44),(.71,1.115,.97))
    loft([(-1.78,[(-.40,.42),(-.42,.52),(-.36,.60),(.36,.60),(.42,.52),(.40,.42)]),(-1.45,[(-.46,.42),(-.50,.70),(-.42,.78),(.42,.78),(.50,.70),(.46,.42)]),(-.90,[(-.62,.42),(-.70,.90),(-.62,.97),(.62,.97),(.70,.90),(.62,.42)])],bev=.012)
    loft([(1.10,[(-.62,.42),(-.68,.90),(-.60,.96),(.60,.96),(.68,.90),(.62,.42)]),(1.55,[(-.52,.42),(-.56,.78),(-.48,.86),(.48,.86),(.56,.78),(.52,.42)]),(1.78,[(-.44,.42),(-.46,.56),(-.40,.64),(.40,.64),(.46,.56),(.44,.42)])],bev=.012);[box((-.34+i*.085,1.40,.875),(-.30+i*.085,1.62,.89),'bore',0,('X',-.36)) for i in range(9)]
    n=Vector((0,-.33,.94)).normalized();c=Vector((0,-1.28,.875));lathe([(0,.22),(.01,.31),(.03,.35),(.10,.36),(.13,.33),(.15,.22),(0,.22)],c,n,22,'rubber');lathe([(.02,.23),(.12,.22),(.09,.12),(.13,.07)],c,n,16)
    pane(-.66,-.01,-.72,1.02,1.42,.10,'paint',.03);pane(.01,.66,-.72,1.02,1.42,.10,'paint',.03);steer(-.34,-.30,.98);seat(-.34,.18,.50);seat(.34,.18,.50);box((-.56,.62,.52),(.56,.98,.66),'canvas',.04);box((-.56,.95,.6),(.56,1.05,1.12),'canvas',.04)
    roll((-.66,1.12,1.06),(.66,1.12,1.06),.10,'canvas');jerry((-.0,1.30,.90)) if 0 else 0;tube([(-.62,-1.84,.40),(-.60,-1.90,.48),(.60,-1.90,.48),(.62,-1.84,.40)],.022,7,'paint');tube([(-.55,1.82,.40),(-.53,1.86,.50),(.53,1.86,.50),(.55,1.82,.40)],.022,7,'paint')
    cyl((-.735,-.5,1.0),(-.735,.45,1.0),.015,6,'wood') if 0 else 0
    wax('Axle_Front',-1.2,.36,lambda s,y,z:tyre(s,.64,y,z,.355,.15,0,24));wax('Axle_Rear',1.2,.36,lambda s,y,z:tyre(s,.64,y,z,.355,.15,0,24))
if T=='half':
    PAL=[(.255,.195,.098),(.075,.085,.04),(.10,.045,.022)];TX=.80
    hexs=lambda a,b,c,z0,z1,z2:[(-a,z0),(-b,z1),(-c,z2),(c,z2),(b,z1),(a,z0)]
    loft([(-2.80,hexs(.34,.44,.40,.66,.86,1.02)),(-2.62,hexs(.42,.58,.50,.58,.92,1.16)),(-1.35,hexs(.62,.92,.78,.56,1.04,1.34)),(-1.05,hexs(.66,1.02,.84,.56,1.06,1.60))],bev=.012)
    for s in(-1,1):   # sloped armour walls, open top
        def wall(pts,t=.03,m='paint'):
            V=[Vector(p) for p in pts];nn=(V[1]-V[0]).cross(V[2]-V[0]).normalized();nn=nn if nn.x*s>0 else -nn;k=len(V);add([*V,*[v-nn*t for v in V]],[tuple(range(k)),tuple(range(2*k-1,k-1,-1))]+[(i,(i+1)%k,k+(i+1)%k,k+i) for i in range(k)],m,.006)
        wall([(s*1.02,-1.09,1.06),(s*1.18,2.35,1.10),(s*1.02,2.72,1.10),(s*.90,2.62,1.72),(s*.98,2.30,1.76),(s*.86,-1.09,1.62)]);wall([(s*.66,-1.09,.58),(s*.78,2.55,.62),(s*1.02,2.72,1.10),(s*1.18,2.35,1.10),(s*1.02,-1.09,1.06)])
        box((min(s*.80,s*1.16),.05,1.10),(max(s*.80,s*1.16),1.9,1.13)) if 0 else 0
        for a,b in((.05,.80),(.88,1.65)):wall([(s*1.055,a,.98),(s*1.10,b,.98),(s*1.24,b,1.09),(s*1.20,a,1.09)][::1],.02);box((min(s*1.05,s*1.26),a,1.08),(max(s*1.05,s*1.26),b,1.30),'paint',.012);[box((min(s*1.262,s*1.27),q-.03,1.16),(max(s*1.262,s*1.27),q+.03,1.24),'steel') for q in(a+.18,b-.18)]
        fender(s*.50,s*1.02,-2.02,.50,.58,20,186,lip=.05);lampR((s*.66,-2.58,1.06),.075);cyl((s*.98,-2.5,.98),(s*1.02,-2.56,1.42),.010,5);lathe([(0,.022),(.045,.022)],(s*1.02,-2.56,1.42),(0,0,1),7,'white')
        box((s*.52-.17,-.5,.95),(s*.52+.17,2.3,1.02),'wood',.008);[box((s*.52-.16,y,1.02),(s*.52+.16,y+.05,1.24),'steel') for y in(-.45,.9,2.2)];lathe([(0,.04),(.03,.04)],(s*.95,2.74,1.0),(0,1,0),8,'tail');cyl((s*.62,.2,1.05),(s*.70,.2,1.68),.018,6,'wood');jerry((s*.60,1.7,1.03))
    box((-.92,-1.02,1.60),(.92,-.05,1.635),'paint',.008);prism([(-1.06,1.32),(-1.06,1.35),(-1.0,1.63),(-1.03,1.63)],-.84,.84);[box((x-.17,-1.075,1.44),(x+.17,-1.045,1.52),'bore') for x in(-.45,.45)];[box((x-.20,-1.10,1.54),(x+.20,-1.05,1.60),'paint',.01) for x in(-.45,.45)]
    box((-.76,-1.0,.60),(.76,2.6,.66));[add([(-a,y0,z0),(a,y0,z0),(b,y1,z1),(-b,y1,z1),(-a,y0-.03,z0),(a,y0-.03,z0),(b,y1-.03,z1),(-b,y1-.03,z1)],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]) for a,y0,z0,b,y1,z1 in((.79,2.56,.61,1.025,2.73,1.10),(1.025,2.73,1.10,.905,2.63,1.73))];box((-.02,2.74,.80),(.02,2.80,1.66),'steel',0,('X',.08));[box((-.40+i*.13,-2.86,.70),(-.32+i*.13,-2.60,.94),'steel',0,('X',-.35)) for i in range(7)] if 0 else [box((-.30,-2.70+i*.12,1.13+i*.018),(.30,-2.64+i*.12,1.15+i*.018),'steel') for i in range(5)]
    tube([(-.55,-2.92,.66),(-.5,-2.98,.72),(.5,-2.98,.72),(.55,-2.92,.66)],.05,8,'steel')
    # MG 42 behind its shield
    for s in(-1,1):add([(s*.07,-.62,1.62),(s*.40,-.42,1.62),(s*.36,-.38,2.02),(s*.07,-.56,2.06),(s*.07,-.605,1.62),(s*.40,-.405,1.62),(s*.36,-.365,2.02),(s*.07,-.545,2.06)],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)])
    cyl((0,-.45,1.60),(0,-.45,1.80),.03,8);box((-.03,-.62,1.80),(.03,-.10,1.90),'steel',.01);cyl((0,-.6,1.86),(0,-1.25,1.88),.024,8);lathe([(0,.03),(.06,.036)],(0,-1.25,1.88),(0,-1,.03),8,'steel');box((-.028,-.12,1.77),(.028,.12,1.88),'wood',.012);box((.03,-.45,1.72),(.14,-.25,1.88),'can',.01)
    roll((-.7,2.45,1.80),(.7,2.45,1.80),.10,'canvas');shovel((.0,-2.45,1.22)) if 0 else 0
    wax('Axle_Front',-2.02,.49,lambda s,y,z:tyre(s,.80,y,z,.485,.20,6,24))
    ys=np.linspace(-.02,2.30,6)
    for i,y in enumerate(ys):axle(float(y),.40,wheel([.70,.90] if i%2 else [.80],.36,.09,'rubber','paint',0,16,.02))
    axle(-.52,.52,sprocket([.68,.92],.31,.035,14));axle(2.72,.44,wheel([.80],.30,.12,'steel','paint',6))
    CIR=[(-.52,.52,.31),(1.1,.80,.02),(2.72,.44,.30),(2.30,.40,.36),(-.02,.40,.36)];LT=.045;LINKS=60
    cur='link';pts,LEN=belt(CIR,LINKS,LT*.5);pitch=LEN/LINKS;w=.28
    box((-w/2,-pitch*.44,-LT/2),(w/2,pitch*.44,LT/2-.01),'track',0);box((-w*.36,-.03,LT/2-.012),(w*.36,.03,LT/2+.02),'rubber',0);prism([(-pitch*.2,-LT/2),(-pitch*.08,-LT/2-.06),(pitch*.08,-LT/2-.06),(pitch*.2,-LT/2)],-.02,.02,'track',0)
    DEC=[('cross',(.75,1.40),.17,'half')]
# ---- paint, bake, export
VT=T;blk=src[src.index("# ---- materials\n"):src.index("def place(k,i)")]
blk=blk.replace("body=[OB['hull'],OB['turret'],OB['gun']]","body=[OB['hull']]").replace("xmin={'hull':1.25,'turret':.86}[part]","xmin=.84").replace("if T=='panzer':\n            for c","if T in('half',):\n            for c")
blk=blk.replace("'tail':((.18","'white':((.52,.51,.47),.7,0,.8),'tail':((.18").replace("+[OB['link']]","+([OB['link']] if 'link' in OB else [])").replace("'links',LINKS,'pitch',round(pitch,3)","''")
if 'link' in P and not P['link']:del P['link']
for k in [k for k in P if not P[k]]:del P[k]
blk=blk.replace("1.25 if k!='track'",".95 if k!='track'")
exec(blk);exec(src[src.index("def bake(tag"):src.index("if BAKE:\n")])
if BAKE:
    if 'link' in OB:OB['link'].location=(0,0,-4);bpy.context.view_layer.update()
    fb=bake('b_',body,RES);others=[OB[k] for k in ax if k not in rep]
    for o in body+others:o.hide_render=True
    fg=bake('g_',[OB[k] for k in rep]+([OB['link']] if 'link' in OB else []),RES//2)
    for os_,m in((body,fb),(gear,fg)):
        for o in os_:
            o.data.materials.clear();o.data.materials.append(m)
            for p in o.data.polygons:p.material_index=0
H_=bpy.data.objects.new('Wheels',None);S.collection.objects.link(H_);OB['hull'].name='Body'
if 'link' in OB:
    lk=OB['link'];lk.location=(0,0,0);bpy.context.view_layer.update();bm=bmesh.new()
    for s in(-1,1):
        for i in range(LINKS):
            (y,z),(y2,z2)=pts[i-1],pts[(i+1)%LINKS];d=Vector((0,y2-y,z2-z)).normalized();up=Vector((0,-d.z,d.y));q=pts[i];M=Matrix(((1,0,0,s*TX),(0,d.y,up.y,q[0]),(0,d.z,up.z,q[1]),(0,0,0,1)));me=lk.data.copy();me.transform(M);bm.from_mesh(me);bpy.data.meshes.remove(me)
    me=bpy.data.meshes.new('Tracks');bm.to_mesh(me);bm.free()
    for m in lk.data.materials:me.materials.append(m)
    o=bpy.data.objects.new('Tracks',me);S.collection.objects.link(o);o.parent=H_;bpy.data.objects.remove(lk);del OB['link']
for k in ax:
    OB[k].data.transform(Matrix.Translation(-Vector((0,*AX[k]))));OB[k].location=(0,*AX[k]);OB[k].parent=H_
bpy.ops.export_scene.gltf(filepath=f'{out}/{T}.glb',export_format='GLB',export_apply=False,export_extras=True)
print('DONE',T,sum(len(o.data.polygons) for o in S.objects if o.type=='MESH'),'tris',round(time.time()-t0),'s')
