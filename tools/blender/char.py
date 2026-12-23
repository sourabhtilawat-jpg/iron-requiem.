import time,faulthandler
faulthandler.dump_traceback_later(60,repeat=True)
import bpy,bmesh,sys,math,numpy as np,random,os
from mathutils import Vector,noise as NZ
from skimage import measure
src,out,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]);flags=sys.argv[4].split(',') if len(sys.argv)>4 else []
R=random.Random(seed);bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;bpy.ops.import_scene.gltf(filepath=src);S.render.engine='CYCLES';S.render.bake.margin=5
def sel(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o:x.select_set(True)
    bpy.context.view_layer.objects.active=o[0]
arm=next(o for o in S.objects if o.type=='ARMATURE');O=next(o for o in S.objects if o.type=='MESH' and len(o.vertex_groups));arm.data.pose_position='REST'
for o in list(S.objects):
    if o not in(O,arm):bpy.data.objects.remove(o)
OFF=np.array(arm.data.bones['Head'].head_local)-np.array((0,-.05,.714))
# ---------- remove / split old parts ----------
me=O.data;co=np.array([v.co for v in me.vertices]);names=[m.name for m in me.materials]
par=list(range(len(co)))
def find(a):
    while par[a]!=a:par[a]=par[par[a]];a=par[a]
    return a
kk={}
for i,c in enumerate(co):
    k=tuple((c*2e4).round().astype(int));j=kk.setdefault((k),i)
matof={}
for p in me.polygons:
    v=p.vertices;[par.__setitem__(find(v[j]),find(v[0])) for j in range(1,len(v))]
    for x in v:matof[x]=p.material_index
for i,c in enumerate(co):
    j=kk[tuple((c*2e4).round().astype(int))]
    if matof.get(i)==matof.get(j):par[find(i)]=find(j)
dom=[O.vertex_groups[max(v.groups,key=lambda z:z.weight).group].name if v.groups else '' for v in me.vertices]
import collections
isl=collections.defaultdict(list);[isl[find(p.vertices[0])].append(p.index) for p in me.polygons]
CL=lambda n:any(k in n.lower() for k in('jacket','tunic','smock','coat','trouser','breech')) and 'nocloth' not in flags
kill=set();cloth={};shaft=-.726;shaftB=0
for r,ps in isl.items():
    n=names[me.polygons[ps[0]].material_index];vs={v for p in ps for v in me.polygons[p].vertices};b=collections.Counter(dom[v] for v in vs).most_common(1)[0][0];l=n.lower()
    foot=any(k in b for k in('Leg','Foot','Toe')) and 'UpLeg' not in b
    if CL(n):cloth.setdefault(n,[]).extend(ps);kill|=set(ps)
    elif 'leather' in l and foot:
        kill|=set(ps)
        if 'Leg' in b:shaft=max(shaft,max(co[v][2] for v in vs)-OFF[2])
        leaN=n
    elif l=='dark' and foot:kill|=set(ps)
    elif 'skin' in l and ('nohead' not in flags or 'Hand' in b or 'ForeArm' in b):kill|=set(ps)
    elif 'glove' in l and ('Hand' in b or 'ForeArm' in b):kill|=set(ps)
    elif l in('eyes','dark') and b=='Head' and 'nohead' not in flags:
        z=np.array([co[v] for v in vs])
        if z[:,2].max()-z[:,2].min()<.03 and abs(z[:,0]).max()<.05:kill|=set(ps)
leaN=globals().get('leaN') or next((n for n in names if 'eather' in n),names[0]);glove=next((n for n in names if 'glove' in n.lower()),None);skinN=next(n for n in names if 'skin' in n.lower())
def avgcol(n):
    m=me.materials[names.index(n)]
    for t in m.node_tree.nodes:
        if t.type=='TEX_IMAGE' and t.image.colorspace_settings.name=='sRGB':
            a=np.empty(len(t.image.pixels),np.float32);t.image.pixels.foreach_get(a);a=a.reshape(-1,4)[:,:3].mean(0);return np.where(a>.04,((a+.055)/1.055)**2.4,a/12.92)
    return np.array(m.node_tree.nodes['Principled BSDF'].inputs[0].default_value[:3])
def sub(ps,name):
    o=O.copy();o.data=O.data.copy();o.name=name;S.collection.objects.link(o);keep=set(ps);bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.index not in keep],context='FACES');bm.to_mesh(o.data);bm.free();return o
clothO={n:sub(ps,'c_'+n) for n,ps in cloth.items()}
rest=sub([p.index for p in me.polygons if p.index not in kill],'REST');O.hide_render=True
# ---------- SDF kit ----------
def smin(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k):return -smin(-a,-b,k)
def ell(P,c,r):
    q=P-np.array(c,np.float32);r=np.array(r,np.float32);k0=np.sqrt(((q/r)**2).sum(-1));k1=np.sqrt(((q/(r*r))**2).sum(-1))+1e-9;return k0*(k0-1)/k1
def cap(P,a,b,r0,r1=None):
    a,b=np.array(a,np.float32),np.array(b,np.float32);r1=r0 if r1 is None else r1;ba=b-a;h=np.clip(((P-a)@ba)/(ba@ba),0,1);return np.sqrt(((P-a-h[...,None]*ba)**2).sum(-1))-(r0+(r1-r0)*h)
def mesh(fn,lo,hi,vx,name):
    ax=[np.arange(l,h,vx,dtype=np.float32) for l,h in zip(lo,hi)];P=np.stack(np.meshgrid(*ax,indexing='ij'),-1);d=fn(P);v,f,_,_=measure.marching_cubes(d,0,spacing=(vx,)*3);v=v+np.array(lo);return v,f[:,::-1]
def obj(v,f,name):
    m=bpy.data.meshes.new(name);m.from_pydata(v.tolist(),[],f.tolist());o=bpy.data.objects.new(name,m);S.collection.objects.link(o);sel(o);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT');bpy.ops.object.shade_smooth();return o
j=lambda a:R.uniform(-a,a)
V=dict(jaw=j(.005),nose=j(.004),brow=j(.003),ch=j(.004),lip=j(.0015),w=j(.003),age=R.random(),stub=R.uniform(.25,.9))
EY=(.0305,.0765,.0645)
def head(P): # P: x, forward, up
    X=P.copy();X[...,0]=np.abs(X[...,0])
    d=ell(X,(0,-.006,.086),(.074+V['w'],.094,.081));d=smin(d,ell(X,(0,.030,.030),(.055+V['w'],.060,.077)),.03)
    d=smin(d,cap(X,(.047+V['jaw'],.010,.004),(.014,.079,-.036),.015,.013),.026);d=smin(d,ell(X,(0,.083,-.036),(.019,.015,.013)),.014)
    d=smin(d,ell(X,(.045,.062,.044+V['ch']),(.019,.022,.012)),.018);d=smax(d,-ell(X,(.063,.060,.004),(.012,.030,.022)),.03)
    d=smin(d,cap(X,(.010,.0925,.0815),(.043,.077,.0835),.0085+V['brow'],.0065),.013);d=smax(d,-ell(X,(.072,.052,.085),(.010,.030,.022)),.025)
    d=smax(d,-ell(X,(.0300,.1010,.0640),(.0190,.0170,.0125)),.012)
    n=cap(X,(0,.0930,.0740),(0,.1120+V['nose'],.0410),.0070,.0088);n=smin(n,ell(X,(0,.1120+V['nose'],.0365),(.0100,.0095,.0085)),.006);n=smin(n,ell(X,(.0105,.1010,.0335),(.0068,.0095,.0070)),.005);n=smin(n,cap(X,(0,.088,.050),(.012,.086,.036),.010),.012);d=smin(d,n,.009)
    d=smax(d,-ell(X,(.0056,.1060,.0275),(.0032,.0060,.0035)),.003)
    d=smin(d,ell(X,(0,.0760,.0110),(.030,.0235,.024)),.016)
    d=smin(d,cap(X,(0,.0985,.0105),(.0215,.0865,.0060),.0045+V['lip'],.0022),.005);d=smin(d,cap(X,(0,.0970,-.0015),(.0180,.0870,.0035),.0056+V['lip'],.0025),.005)
    d=smax(d,-cap(X,(0,.1060,.0055),(.0245,.0905,.0050),.0017,.0012),.0025);d=smax(d,-ell(X,(0,.1010,-.0145),(.018,.0060,.0045)),.007);d=smax(d,-cap(X,(.0165,.1000,.0330),(.0290,.0890,.0060),.0012),.008+.004*(1-V['age']))
    e=np.array(EY,np.float32);r=np.sqrt(((X-e)**2).sum(-1));lx=(X[...,0]-e[0])
    up=smax(r-.0142,-(X[...,2]-(e[2]+.0042-9*lx*lx-.03*lx)),.0015);lo=smax(r-.0139,(X[...,2]-(e[2]-.0044+7*lx*lx)),.0015);lid=np.maximum(np.minimum(up,lo),-(X[...,1]-.074));d=smin(d,lid,.0035);d=np.minimum(d,r-.0124)
    ea=ell(X@np.array([[1,0,0],[0,.97,.24],[0,-.24,.97]],np.float32),np.array((.0775,-.010,.050))@np.array([[1,0,0],[0,.97,.24],[0,-.24,.97]]),(.0075,.0175,.031));ea=smax(ea,-ell(X,(.0865,-.004,.053),(.0065,.0095,.019)),.004);d=smin(d,ea,.007)
    d=smin(d,cap(X,(0,-.010,-.010),(0,-.018,-.150),.050,.053),.022);d=smin(d,cap(X,(.050,-.018,.012),(.012,.026,-.120),.010,.012),.016);d=smin(d,ell(X,(0,.040,-.062),(.010,.010,.013)),.014);d=smin(d,ell(X,(0,-.022,-.165),(.105,.062,.042)),.05)
    return d
def hand(P,ix): # P: s(thumb side), d(along), n(palm)
    q=P*np.array((1,1,1),np.float32);d=ell(q,(0,.046,-.002),(.043,.056,.0155));d=smin(d,ell(q,(.022,.026,.007),(.017,.030,.014)),.012);d=smin(d,cap(q*np.array((.78,1,1),np.float32),(0,-.055,0),(0,.012,0),.0205,.0195),.02)
    for i,(s,L,c) in enumerate(((.030,(.043,.026,.021),ix),(.0100,(.047,.030,.022),(62,92,55)),(-.0100,(.043,.028,.021),(66,94,55)),(-.0285,(.034,.022,.019),(70,92,50)))):
        p=np.array((s,.084-(.004 if i in(0,2) else .012 if i==3 else 0),-.003));a=0;r=(.0098,.0098,.0092,.0082)[i];f=ell(q,p,(r*1.05,)*3)
        for l,an in zip(L,c):
            a+=math.radians(an);e=p+l*np.array((-.06*(s>0)*1,math.cos(a),math.sin(a)));f=smin(f,cap(q,p,e,r,r*.90),.0035);r*=.92;p=e
        d=smin(d,f,.0045)
    p=[np.array(x) for x in((.024,.012,.006),(.047,.040,.018),(.047,.062,.036),(.036,.074,.050))];t=cap(q,p[0],p[1],.0135,.0112);t=smin(t,cap(q,p[1],p[2],.0108,.0098),.004);t=smin(t,cap(q,p[2],p[3],.0100,.0088),.004);return smin(d,t,.010)
def boot(P,top): # P: x centred on ankle, forward, up(abs from ref frame)
    d=cap(P*np.array((1,1,.75),np.float32),(0,-.018,-.868*.75),(0,.100,-.872*.75),.036,.040);d=smin(d,ell(P,(.002,.142,-.871),(.043,.048,.031)),.02);d=smin(d,cap(P,(0,-.006,-.800),(0,.085,-.862),.040,.030),.03)
    for k in range(7):y=.050+k*.0;break
    tall=top>-.6;r1=.060 if tall else .042;d=smin(d,cap(P*np.array((1.08,.95,1),np.float32),(0,-.008 if tall else 0,-.82),(0,-.012 if tall else .003,top),.041,r1),.03);d=smax(d,(P[...,2]-top),.004)
    d=smax(d,-(P[...,2]+.8905),.003)
    pl=lambda x,y,rx,ry:(np.sqrt((x/rx)**2+(y/ry)**2)-1)*min(rx,ry)
    fp=smin(pl(P[...,0]-.002,P[...,1]-.118,.049,.078),pl(P[...,0],P[...,1]+.012,.037,.044),.035);so=smax(smax(fp,P[...,2]+.8865,.002),-(P[...,2]+.897),.002);hl=smax(smax(pl(P[...,0],P[...,1]+.014,.0375,.044),P[...,2]+.890,.002),-(P[...,2]+.9065),.002);hl=smax(hl,P[...,1]-.022,.002);fr=smax(smax(fp,-(P[...,1]-.070),.002),smax(P[...,2]+.890,-(P[...,2]+.9035),.002),.002)
    d=np.minimum(d,np.minimum(so,np.minimum(hl,fr)));w=smax(smax(np.abs(fp-(-.001))-.0022,np.abs(P[...,2]+.8875)-.0016,.001),-1e9*0-1,.001);d=smin(d,w,.002)
    if tall:
        for zc,am in((-.79,.004),(-.762,.0045),(-.735,.0035),(-.70,.002)):d=d-am*np.exp(-((P[...,2]-zc+.35*P[...,1]*.4)/.008)**2)*(P[...,2]>-.84)
    return d
parts=[] # (high, bones->weights fn, kind, matname, tris, res)
HB=np.array((0,-.05,.714))+OFF
if 'nohead' not in flags:
    v,f=mesh(head,(-.112,-.112,-.150),(.112,.128,.176),.0016,'h');local=v.copy();w=np.stack([v[:,0],HB[1]-v[:,1],HB[2]+v[:,2]],1);h=obj(w,f,'head');parts.append((h,'head','skin',skinN,5200))
r2=math.sqrt(.5)
for sd,nm in((1,'Left'),(-1,'Right')):
    v,f=mesh(lambda P:hand(P,(48,62,40) if sd<0 else (58,88,52)),(-.055,-.058,-.045),(.072,.150,.085),.0014,'')
    W=np.array((sd*.579,-.04,.135))+OFF;s=np.array((0,-1,0.));d=np.array((sd*r2,0,-r2));n=np.array((-sd*r2,0,-r2));w=W+v[:,:1]*s+v[:,1:2]*d+v[:,2:]*n-(n*.016 if sd<0 else 0);h=obj(w,f,nm+'hand');parts.append((h,nm+'Hand','glove' if glove else 'skin',glove or skinN,1700))
for sd,nm in((1,'Left'),(-1,'Right')):
    v,f=mesh(lambda P:boot(P,shaft),(-.075,-.085,-.915),(.075,.205,shaft+.012),.0022,'');w=np.stack([sd*v[:,0]+sd*.095,-.03-v[:,1],v[:,2]],1)+OFF;h=obj(w,f,nm+'boot');parts.append((h,nm+'boot','boot',leaN,1500 if shaft<-.6 else 2000))
# ---------- cloth ----------
B={b.name:(np.array(b.head_local),np.array(b.tail_local)) for b in arm.data.bones}
SEG=[(a,np.array(arm.data.bones[a].head_local),np.array(arm.data.bones[b].head_local)) for a,b in(('LeftArm','LeftForeArm'),('LeftForeArm','LeftHand'),('RightArm','RightForeArm'),('RightForeArm','RightHand'),('LeftUpLeg','LeftLeg'),('LeftLeg','LeftFoot'),('RightUpLeg','RightLeg'),('RightLeg','RightFoot'),('Hips','Neck'))]
for n,o in clothO.items():
    sel(o);o.vertex_groups.clear();o.modifiers.clear();o.parent=None
    m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=.0042;m=o.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=5;bpy.ops.object.convert(target='MESH');leg='rous' in n.lower() or 'breech' in n.lower()
    c=np.array([v.co for v in o.data.vertices]);D=np.stack([np.linalg.norm(c-(a+np.clip(((c-a)@(b-a))/((b-a)@(b-a)),0,1)[:,None]*(b-a)),axis=1)/(1.9 if s=='Hips' else 1) for s,a,b in SEG],1);k=D.argmin(1)
    NR=np.array([v.normal for v in o.data.vertices]);dsp=np.zeros(len(c))
    for i in range(len(c)):
        s,a,b=SEG[k[i]];L=np.linalg.norm(b-a);ax=(b-a)/L;t=(c[i]-a)@ax;u=t/L;rv=c[i]-a-ax*t;an=math.atan2(rv@np.array((0,-1,0.)),rv@np.cross(ax,(0,-1,0.)))
        if s=='Hips':q=Vector((an*2.6+7,t*5.5,seed));f=(1-abs(NZ.noise(q))*2.4)*.0035+NZ.fractal(Vector((c[i][0]*14,c[i][1]*14,t*9)),.9,2,3)*.0035
        else:
            tw=t+.018*math.sin(an+k[i]);q=Vector((tw*24,math.cos(an)*.9+k[i]*5,math.sin(an)*.9+seed));f=(1-abs(NZ.noise(q))*2.6)*.0048+NZ.fractal(Vector((tw*45,math.cos(an)*1.6,math.sin(an)*1.6+k[i])),.9,2,2)*.0022
            jn=math.exp(-((u-1)/.22)**2)+math.exp(-(u/.22)**2);f*=.55+1.1*jn
        dsp[i]=f
    o.data.vertices.foreach_set('co',(c+NR*dsp[:,None]).ravel());o.data.update()
    bpy.ops.object.shade_smooth();parts.append((o,'cloth','cloth',n,7000 if not leg else 3000))
# ---------- materials on high-res ----------
def mk(o,kind,base):
    m=bpy.data.materials.new('hi');m.use_nodes=True;n=m.node_tree;n.nodes.clear();L=n.links.new
    def N(t,**k):
        x=n.nodes.new(t);[setattr(x,a,b) for a,b in k.items()];return x
    def put(v,s):
        if hasattr(v,'is_output'):L(v,s)
        else:s.default_value=v
    def F(op,a,b=0.,cl=False):
        x=N('ShaderNodeMath',operation=op,use_clamp=cl);put(a,x.inputs[0]);put(b,x.inputs[1]);return x.outputs[0]
    def Rg(v,a,b):
        x=N('ShaderNodeMapRange');x.interpolation_type='SMOOTHSTEP';L(v,x.inputs[0]);x.inputs[1].default_value=a;x.inputs[2].default_value=b;return x.outputs[0]
    def X(f,a,b):
        x=N('ShaderNodeMix',data_type='RGBA');put(f,x.inputs[0]);put(a if hasattr(a,'is_output') else (*map(float,a),1),x.inputs[6]);put(b if hasattr(b,'is_output') else (*map(float,b),1),x.inputs[7]);return x.outputs[2]
    tc=N('ShaderNodeTexCoord').outputs['Object']
    def nz(s,d=5):
        x=N('ShaderNodeTexNoise');L(tc,x.inputs['Vector']);x.inputs['Scale'].default_value=s;x.inputs['Detail'].default_value=d;return x.outputs[0]
    ao=N('ShaderNodeAmbientOcclusion',samples=12);ao.inputs['Distance'].default_value={'skin':.02,'cloth':.06}.get(kind,.03);occ=Rg(ao.outputs['AO'],.2,.95);pt=N('ShaderNodeNewGeometry').outputs['Pointiness'];hi=Rg(pt,.51,.58);lo=F('SUBTRACT',1.,Rg(pt,.42,.49));n1,n2,n3=nz(30),nz(170),nz(8,3);sep=N('ShaderNodeSeparateXYZ');L(tc,sep.inputs[0]);z=sep.outputs[2];b=np.array(base);dirt=(.105,.075,.045)
    vor=N('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE');L(tc,vor.inputs['Vector'])
    if kind=='cloth':
        c=X(Rg(F('ADD',F('MULTIPLY',n2,.6),F('MULTIPLY',n1,.4)),.35,.65),b*.80,b*1.12);c=X(F('MULTIPLY',hi,.35),c,np.minimum(b*1.5+.02,1));c=X(F('MULTIPLY',lo,.45),c,b*.5);c=X(F('MULTIPLY',Rg(n3,.48,.68),.30),c,b*.62);c=X(F('MULTIPLY',F('SUBTRACT',1.,occ),.72),c,b*.22);c=X(F('MULTIPLY',F('MULTIPLY',F('SUBTRACT',1.,Rg(z,-.62+OFF[2],-.15+OFF[2])),Rg(n1,.35,.62)),.6),c,dirt)
        ro=.92;wv=[]
        for a in 'XZ':
            w=N('ShaderNodeTexWave');w.bands_direction=a;L(tc,w.inputs['Vector']);w.inputs['Scale'].default_value=130;w.inputs['Distortion'].default_value=1.5;wv.append(w.outputs[1])
        h=F('ADD',F('MULTIPLY',F('MAXIMUM',*wv),.4),F('MULTIPLY',nz(48),2.));dist,st=.0011,.55
    elif kind=='boot':
        vor.inputs['Scale'].default_value=170;c=X(Rg(n1,.3,.7),b*.7,b*1.35);c=X(F('MULTIPLY',hi,.55),c,b*2.4+.03);c=X(F('MULTIPLY',F('SUBTRACT',1.,occ),.7),c,b*.15);sole=F('SUBTRACT',1.,Rg(z,-.889+OFF[2],-.8855+OFF[2]));c=X(sole,c,(.018,.015,.012));c=X(F('MULTIPLY',F('MULTIPLY',F('SUBTRACT',1.,Rg(z,-.90+OFF[2],-.80+OFF[2])),Rg(n1,.32,.55)),.85),c,dirt)
        ro=F('ADD',.42,F('MULTIPLY',n1,.45));h=F('ADD',F('MULTIPLY',Rg(vor.outputs['Distance'],0,.15),.4),F('MULTIPLY',nz(40),1.6));dist,st=.0012,.6
    elif kind=='glove':
        c=X(Rg(n2,.35,.65),b*.75,b*1.2);c=X(F('MULTIPLY',F('SUBTRACT',1.,occ),.8),c,b*.2);ro=.95;w=N('ShaderNodeTexWave');L(tc,w.inputs['Vector']);w.inputs['Scale'].default_value=95;w.inputs['Distortion'].default_value=2;h=F('ADD',w.outputs[1],nz(60));dist,st=.0012,.6
    else:
        c=X(.0,(1,1,1),(1,1,1));ro=.5;vor.inputs['Scale'].default_value=420;h=F('ADD',F('MULTIPLY',Rg(vor.outputs['Distance'],0,.15),.35),F('MULTIPLY',nz(75),1.3));dist,st=.0009,.5
    bp=N('ShaderNodeBump');bp.inputs['Strength'].default_value=st;bp.inputs['Distance'].default_value=dist;L(h,bp.inputs['Height']);em=N('ShaderNodeEmission');bs=N('ShaderNodeBsdfPrincipled');L(bp.outputs[0],bs.inputs['Normal']);ou=N('ShaderNodeOutputMaterial')
    cb=N('ShaderNodeCombineColor');put(ao.outputs['AO'],cb.inputs[0]);put(ro,cb.inputs[1]);cb2=N('ShaderNodeCombineColor');put(ao.outputs['AO'],cb2.inputs[0]);put(pt,cb2.inputs[1]);put(n1,cb2.inputs[2])
    o.data.materials.clear();o.data.materials.append(m)
    def mode(k):
        if k=='nrm':L(bs.outputs[0],ou.inputs[0])
        else:put({'col':c,'orm':cb.outputs[0],'pos':tc,'aux':cb2.outputs[0]}[k],em.inputs[0]);L(em.outputs[0],ou.inputs[0])
    return mode
# ---------- low poly, UV, bake per final material ----------
groups=collections.OrderedDict()
for p in parts:groups.setdefault(p[3],[]).append(p)
final=[]
for mname,ps in groups.items():
    kind=ps[0][2];RES=1024 if kind=='skin' or ('cloth'==kind and 'rous' not in mname.lower() and 'reech' not in mname.lower()) else 512
    his=[p[0] for p in ps];lows=[]
    for h,tag,_,_,tris in ps:
        o=h.copy();o.data=h.data.copy();S.collection.objects.link(o);sel(o);q=len(o.data.polygons)*(1 if len(o.data.polygons[0].vertices)==3 else 2);m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,tris/q);m.use_symmetry=False;bpy.ops.object.convert(target='MESH')
        gv={}
        def vg(b,w=1.):
            g=o.vertex_groups.get(b) or o.vertex_groups.new(name=b)
            return g
        P=np.array([v.co for v in o.data.vertices])
        if tag=='head':
            t=np.clip((P[:,2]-(HB[2]-.075))/.06,0,1);[ (vg('Head').add([i],float(x),'REPLACE'),vg('Neck').add([i],float(1-x),'REPLACE')) for i,x in enumerate(t)]
        elif tag.endswith('Hand'):
            W=np.array(arm.data.bones[tag].head_local);d=np.array((np.sign(W[0])*r2,0,-r2));t=np.clip(((P-W)@d+.02)/.03,0,1);[(vg(tag).add([i],float(x),'REPLACE'),vg(tag.replace('Hand','ForeArm')).add([i],float(1-x),'REPLACE')) for i,x in enumerate(t)]
        elif tag.endswith('boot'):
            s=tag[:-4];up=np.clip((P[:,2]-OFF[2]+.835)/.05,0,1);fw=np.clip((-P[:,1]+OFF[1]-.03-.095)/.05+.5,0,1)*(1-up);[(vg(s+'Leg').add([i],float(a),'REPLACE'),vg(s+'ToeBase').add([i],float(b),'REPLACE'),vg(s+'Foot').add([i],float(max(0,1-a-b)),'REPLACE')) for i,(a,b) in enumerate(zip(up,fw))]
        else:
            so=sub(cloth[mname],'ws');m=o.modifiers.new('t','DATA_TRANSFER');m.object=so;m.use_vert_data=True;m.data_types_verts={'VGROUP_WEIGHTS'};m.vert_mapping='POLYINTERP_NEAREST';sel(o);bpy.ops.object.datalayout_transfer(modifier='t');bpy.ops.object.modifier_apply(modifier='t')
            # soften shoulder / elbow / knee transitions
            bpy.ops.object.mode_set(mode='WEIGHT_PAINT');bpy.ops.object.vertex_group_smooth(group_select_mode='ALL',factor=.5,repeat=3);bpy.ops.object.mode_set(mode='OBJECT');bpy.data.objects.remove(so)
        bpy.ops.object.vertex_group_limit_total(limit=4);bpy.ops.object.vertex_group_normalize_all(lock_active=False);lows.append(o)
    sel(*lows);
    if len(lows)>1:bpy.ops.object.join()
    low=bpy.context.object;sel(low);bpy.ops.object.shade_smooth();bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.004)
    bpy.ops.uv.average_islands_scale();bpy.ops.uv.pack_islands(margin=.004,rotate=True);bpy.ops.object.mode_set(mode='OBJECT')
    if kind=='skin' and 'nohead' not in flags: # face gets more texels than hands
        uv=low.data.uv_layers.active.data
    base=avgcol(mname);modes=[mk(h,kind,base) for h in his]
    fm=bpy.data.materials.new(mname+'_B');fm.use_nodes=True;q=fm.node_tree;bb=q.nodes['Principled BSDF'];low.data.materials.clear();low.data.materials.append(fm);[setattr(p,'material_index',0) for p in low.data.polygons]
    O.hide_render=True;low.hide_render=False;ims={}
    for k in(('pos','aux','nrm') if kind=='skin' else('col','orm','nrm')):
        im=bpy.data.images.new(mname+k,RES,RES,float_buffer=k in('pos','aux'));im.colorspace_settings.name='sRGB' if k=='col' else 'Non-Color';t=q.nodes.new('ShaderNodeTexImage');t.image=im;q.nodes.active=t;[md(k) for md in modes]
        S.cycles.samples=6 if k!='pos' else 1;sel(low,*his);bpy.ops.object.bake(type='NORMAL' if k=='nrm' else 'EMIT',use_selected_to_active=True,cage_extrusion=.006,max_ray_distance=.014);ims[k]=im
    if kind=='skin':
        def arr(i):a=np.empty(RES*RES*4,np.float32);i.pixels.foreach_get(a);return a.reshape(-1,4)[:,:3]
        P,A=arr(ims['pos']),arr(ims['aux']);oc,pt,nn=A[:,0],A[:,1],A[:,2];loc=np.stack([P[:,0],HB[1]-P[:,1],P[:,2]-HB[2]],1);x=np.abs(loc[:,0]);f=loc[:,1];u=loc[:,2];H=(x<.15)&(P[:,2]>.4+OFF[2]);ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
        rng=np.random.default_rng(seed);gr=rng.random(len(P));tone=np.array((.47,.262,.172))*R.uniform(.82,1.08)
        C=np.tile(tone,(len(P),1))*(.88+.26*nn)[:,None]
        def mix(m,c,k=1.):
            global C
            C=C*(1-(m*k)[:,None])+np.array(c)*(m*k)[:,None]
        bl=lambda cx,cf,cu,r:np.exp(-(((x-cx)**2+(f-cf)**2+(u-cu)**2)/r**2))*H
        mix(bl(.042,.075,.036,.020),(.46,.17,.115),.45);mix(bl(0,.114,.038,.013),(.47,.18,.13),.5);mix(bl(.078,-.01,.05,.025),(.45,.17,.12),.4);mix(bl(.031,.088,.0575,.012),(.27,.12,.085),.5);mix(bl(.031,.088,.074,.011),(.30,.135,.09),.4)
        beard=ss(.022,.004,u-.35*(x-.02).clip(0))*ss(-.075,-.045,u)*ss(-.01,.02,f)*H;beard=np.maximum(beard,bl(0,.10,.020,.014)*.9);mix(beard*(.45+.55*gr),(.075,.058,.048),V['stub']*.62)
        lip=np.exp(-((u-.0045)/.0065)**4)*ss(.0225,.017,x)*ss(.080,.088,f)*H;mix(lip,(.32,.115,.085),.7);mix(np.exp(-((u-.0052)/.0013)**2)*ss(.0245,.021,x)*ss(.082,.088,f)*H,(.06,.02,.017),.85)
        bw=np.exp(-((u-(.0845-9*(x-.024)**2))/.0042)**4)*ss(.008,.013,x)*ss(.049,.042,x)*ss(.066,.072,f)*H;mix(bw*(.55+.45*gr),(.045,.028,.018),.9)
        hair=np.maximum(ss(.108,.120,u),ss(.030,.012,f)*ss(.045,.062,u)*ss(.060,.066,x))*H*(1-ss(.0745,.079,x)*(u<.085));hair=np.maximum(hair,ss(-.035,-.055,f)*ss(.0,.012,u)*H);mix(hair*(.65+.35*gr),(.05,.033,.022),.92)
        e=np.array(EY);r=np.sqrt((x-e[0])**2+(f-e[1])**2+(u-e[2])**2);eb=(r<.01275)&H&(f>.078);ir=np.sqrt((x-e[0])**2+(u-e[2]-.0004)**2)
        rough=np.where(H,.50,.56)+(nn-.5)*.2;rough=np.where(beard>.4,rough+.08,rough);rough=np.where(lip>.5,.38,rough)
        occ=ss(.15,.95,oc);cav=1-ss(.40,.49,pt);mix(np.where(eb,0,1-occ),tone*np.array((.22,.14,.11)),.75);mix(np.where(eb,0,cav),tone*np.array((.35,.23,.19)),.5);mix(np.where(H,0,ss(.52,.60,pt)),(.47,.20,.14),.4)
        grm=ss(.50,.68,nn)*np.where(H,.30,.45);mix(np.where(eb,0,grm),(.10,.07,.048))
        irc=[(.09,.05,.025),(.10,.15,.19),(.10,.12,.07)][seed%3];C[eb]=(.55,.50,.46);k=eb&(ir<.0058);C[k]=irc;k=eb&(ir<.0062)&(ir>.0050);C[k]=np.array(irc)*.35;C[eb&(ir<.0024)]=(.004,.004,.004);C[eb&(((loc[:,0]*np.sign(loc[:,0])-e[0]+.0022)**2+(u-e[2]-.0026)**2)<.0009**2)]=(.9,.9,.9);C[eb&(u>e[2]+.0032)]*=.45;rough[eb]=.12
        C=np.clip(C,0,1);sr=np.where(C<=.0031308,C*12.92,1.055*C**(1/2.4)-.055)
        def mkim(n,rgb,cs):
            i=bpy.data.images.new(mname+n,RES,RES);i.colorspace_settings.name=cs;i.pixels.foreach_set(np.concatenate([rgb,np.ones((len(rgb),1))],1).astype(np.float32).ravel());i.update();return i
        ims['col']=mkim('col',sr,'sRGB');ims['orm']=mkim('orm',np.stack([oc,np.clip(rough,.08,1),rough*0],1),'Non-Color')
    for t in[t for t in q.nodes if t.type=='TEX_IMAGE']:q.nodes.remove(t)
    def tx(i):
        i.pack();t=q.nodes.new('ShaderNodeTexImage');t.image=i;return t.outputs[0]
    q.links.new(tx(ims['col']),bb.inputs['Base Color']);sp=q.nodes.new('ShaderNodeSeparateColor');q.links.new(tx(ims['orm']),sp.inputs[0]);q.links.new(sp.outputs[1],bb.inputs['Roughness']);q.links.new(sp.outputs[2],bb.inputs['Metallic']);nn_=q.nodes.new('ShaderNodeNormalMap');q.links.new(tx(ims['nrm']),nn_.inputs['Color']);q.links.new(nn_.outputs[0],bb.inputs['Normal'])
    final.append(low);low.hide_render=True;print('baked',mname,len(low.data.polygons))
for o in final:
    o.hide_render=False;m=o.modifiers.new('a','ARMATURE');m.object=arm;o.parent=arm
for o in list(S.objects):
    if o not in final+[rest,arm]:bpy.data.objects.remove(o)
for v in list(rest.modifiers):pass
arm.data.pose_position='POSE';bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_skins=True)
print('DONE',out)
