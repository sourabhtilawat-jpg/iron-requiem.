# add real building detail to the houses: corner stones, window surrounds and casements, gutters, ridge tiles, rafters, plinth, chimney pots
import bpy,bmesh,sys,math,random
import numpy as np
from mathutils import Vector,Matrix
K=sys.argv[1];TW=len(sys.argv)>2;R=random.Random(len(K)*13)
CFG={ # material of wall, planes (x0,x1,y0,y1), eaves height, ridge axis, trim tint, flags
'farmhouse':('Fieldstone',(-5.25,5.25,-3.75,3.75),6.0,8.6,'x',(.58,.53,.43),'qwgrpc'),
'belgian_house':('Red_Brick',(-3.95,3.95,-4.2,4.2),5.8,10.4,'y',(.50,.53,.56),'qwp'),
'ruined_house_a':('Brick_Sooty',(-4.72,4.72,-3.72,3.73),6.0,8.4,'x',(.44,.41,.36),'qwp'),
'ruined_house_b':('Fieldstone_Sooty',(-4.23,4.23,-3.23,3.22),3.2,5.4,'x',(.44,.41,.36),'qwp'),
'barn':('Barn_Boards',(-4.56,4.56,-7.06,7.06),4.6,8.4,'y',(.5,.47,.4),'g'),
'church':('Church_Stone',(-5.85,5.85,-8.35,12.35),7.5,12.5,'y',(.60,.56,.47),'qwp')}
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=K+('_n' if TW else '')+'.glb');S=bpy.context.scene
wm,(x0,x1,y0,y1),EV,RD,AX,tint,FL=CFG[K] if not TW else ('Church_Stone',(-2.8,2.8,-12.9,-7.35),20.0,20.0,'x',(.60,.56,.47),'qwp')
main=max((o for o in S.objects if o.type=='MESH'),key=lambda o:len(o.data.polygons) if K!='church' else (o.name==('BellTower' if TW else 'Nave'))*1e6)
# drop the hidden wall ends that sit exactly on another wall (they flickered)
mw=main.matrix_world;bm=bmesh.new();bm.from_mesh(main.data);mi=[i for i,m in enumerate(main.data.materials) if m and m.name==wm][0];gone=[]
for f in bm.faces:
    if f.material_index!=mi:continue
    w=[mw@v.co for v in f.verts];n=(mw.to_3x3()@f.normal).normalized()
    for a,(lo,hi),(p0,p1) in((0,(x0,x1),(y0,y1)),(1,(y0,y1),(x0,x1))):
        if abs(n[a])>.99 and min(abs(w[0][a]-lo),abs(w[0][a]-hi))<.02:
            b=1-a;c0=min(v[b] for v in w);c1=max(v[b] for v in w);h=max(v.z for v in w)-min(v.z for v in w)
            if c1-c0<.72 and h>1.0 and (abs(c0-p0)<.03 or abs(c1-p1)<.03):gone.append(f)
print(K,'overlapping ends',len(gone));bmesh.ops.delete(bm,geom=gone,context='FACES_ONLY');bm.to_mesh(main.data);bm.free()
P={'Trim':([],[]),'Wood':([],[]),'Metal':([],[]),'Tile':([],[])}
def box(m,a,b,bev=0,M=None):
    V,F=P[m];x0,y0,z0=a;x1,y1,z1=b;x0,x1=sorted((x0,x1));y0,y1=sorted((y0,y1));e=min(bev,(x1-x0)*.4,(y1-y0)*.4,(z1-z0)*.4);bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts:v.co=Vector((x0+(v.co.x+.5)*(x1-x0),y0+(v.co.y+.5)*(y1-y0),z0+(v.co.z+.5)*(z1-z0)))
    if e>0:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=e,segments=1,affect='EDGES')
    if M:bm.transform(M)
    k=len(V);bm.verts.index_update();V.extend([tuple(v.co) for v in bm.verts]);F.extend([tuple(k+v.index for v in f.verts) for f in bm.faces]);bm.free()
def cyl(m,a,b,r,n=8,open_=False):
    V,F=P[m];a,b=Vector(a),Vector(b);d=(b-a).normalized();u=d.orthogonal().normalized();w=d.cross(u);k=len(V)
    for c in(a,b):V.extend([tuple(c+(u*math.cos(i/n*6.2832)+w*math.sin(i/n*6.2832))*r) for i in range(n)])
    F.extend([(k+i,k+(i+1)%n,k+n+(i+1)%n,k+n+i) for i in range(n)]);F.extend([tuple(range(k+n-1,k-1,-1)),tuple(range(k+n,k+2*n))])
dg=bpy.context.evaluated_depsgraph_get()
def hit(o,d,L):r=S.ray_cast(dg,o,d,distance=L);return r[0],(r[1]-o).length if r[0] else 9,r[4]
WALLS=[(1,y0,-1,x0,x1),(1,y1,1,x0,x1),(0,x0,-1,y0,y1),(0,x1,1,y0,y1)]
dg.update();OP=[]
for ax,pl,sg,b0,b1 in WALLS:
    g=.1;nb=int((b1-b0)/g);nz=int((EV+ (RD-EV)*(1 if (ax==0)==(AX=='x') else 0))/g);M=np.zeros((nz,nb),bool)
    for j in range(nz):
        for i in range(nb):
            o=[0,0,0.05+j*g];o[ax]=pl+sg*.006;o[1-ax]=b0+(i+.5)*g;d=[0,0,0];d[ax]=-sg;h,l,_=hit(Vector(o),Vector(d),.05);
            M[j,i]=not h
    # outside of the gable is open sky: keep only holes enclosed on both sides
    seen=np.zeros_like(M)
    for j in range(nz):
        for i in range(nb):
            if M[j,i] and not seen[j,i]:
                st=[(j,i)];seen[j,i]=1;q=[]
                while st:
                    a,b=st.pop();q.append((a,b))
                    for da,db in((1,0),(-1,0),(0,1),(0,-1)):
                        c,e=a+da,b+db
                        if 0<=c<nz and 0<=e<nb and M[c,e] and not seen[c,e]:seen[c,e]=1;st.append((c,e))
                js=[a for a,_ in q];is_=[b for _,b in q]
                if min(is_)==0 or max(is_)==nb-1 or max(js)==nz-1:continue
                w=(max(is_)-min(is_)+1)*g;hh=(max(js)-min(js)+1)*g
                if .4<w<2.6 and .5<hh<4 and len(q)*g*g>.55*w*hh:OP.append((ax,pl,sg,b0+min(is_)*g,b0+(max(is_)+1)*g,.05+(min(js)-.5)*g,.05+(max(js)+.5)*g))
print('openings',len(OP),[(o[0],round(o[1],1),round(o[4]-o[3],1),round(o[5],1),round(o[6],1)) for o in OP][:30])
def B(m,ax,pl,sg,a0,a1,o0,o1,z0,z1,bev=.012):   # along the wall a0..a1, out from the wall o0..o1
    lo=[0,0,z0];hi=[0,0,z1];lo[ax],hi[ax]=pl+sg*o0,pl+sg*o1;lo[1-ax],hi[1-ax]=a0,a1;box(m,lo,hi,bev)
if 'q' in FL:
    for cx,sx in((x0,-1),(x1,1)):
        for cy,sy in((y0,-1),(y1,1)):
            z=.45;k=0;top=EV-.03
            while z<top-.12:
                h=min(R.uniform(.26,.34),top-z);A,C=((.58,.34) if k%2 else (.34,.58));A*=R.uniform(.93,1.06);C*=R.uniform(.93,1.06);pr=R.uniform(.035,.055)
                if K.startswith('ruin') and z>3.2 and sx*sy>0 and R.random()<.35:z+=h;k+=1;continue
                box('Trim',(cx+sx*pr,cy+sy*pr,z+.008),(cx-sx*A,cy-sy*C,z+h-.008),.018);z+=h;k+=1
if 'w' in FL:
    for ax,pl,sg,a0,a1,z0,z1 in OP:
        door=z0<.35;w=a1-a0;big=K=='church'
        if K.startswith('ruin') and R.random()<.12:continue
        B('Trim',ax,pl,sg,a0-.20,a1+.20,-.10,.045,z1-.02,z1+.22,.015)
        if w<2: # keystone and jamb stones
            m=(a0+a1)/2;B('Trim',ax,pl,sg,m-.09,m+.09,-.05,.075,z1-.03,z1+.27,0)
            for s,e in((a0,-1),(a1,1)):
                z=z0 if not door else .45;k=0
                while z<z1-.05:h=min(.26,z1-z);L=.12 if k%2 else .20;B('Trim',ax,pl,sg,s-(.0 if e>0 else L),s+(L if e>0 else .0),-.10,.03,z+.005,z+h-.005,0);z+=h;k+=1
        if not door:
            B('Trim',ax,pl,sg,a0-.16,a1+.16,-.16,.13,z0-.12,z0+.0,.018)
            if not big and w<1.7:
                f=.055;o0,o1=-.20,-.14
                for q0,q1,c0,c1 in((a0,a0+f,z0,z1),(a1-f,a1,z0,z1),(a0,a1,z0,z0+f),(a0,a1,z1-f,z1)):B('Wood',ax,pl,sg,q0,q1,o0,o1,c0,c1,0)
                if not (K.startswith('ruin') and R.random()<.5):
                    m=(a0+a1)/2;B('Wood',ax,pl,sg,m-.03,m+.03,o0,o1,z0,z1,0);zz=z0+(z1-z0)*.66;B('Wood',ax,pl,sg,a0,a1,o0+.01,o1-.01,zz-.022,zz+.022,0)
                    if R.random()<.6:zz=z0+(z1-z0)*.33;B('Wood',ax,pl,sg,a0,a1,o0+.02,o1-.02,zz-.014,zz+.014,0)
        else:B('Trim',ax,pl,sg,a0-.12,a1+.12,-.1,.34,-.12,.10,.02)
if 'p' in FL: # weathered plinth course, broken at doors
    for ax,pl,sg,b0,b1 in WALLS:
        cuts=sorted([(o[3]-.14,o[4]+.14) for o in OP if o[0]==ax and o[1]==pl and o[5]<.5]);a=b0-.05
        for c0,c1 in cuts+[(b1+.05,0)]:
            while a<c0-.05:
                L=min(R.uniform(.55,1.05),c0-a);
                if c0-a-L<.2:L=c0-a
                B('Trim',ax,pl,sg,a+.006,a+L-.006,-.05,R.uniform(.06,.085),-.75,.44+R.uniform(-.01,.01),0);a+=L
            a=max(a,c1)
# roof edge follows the real roof: probe it from above
def roofz(x,y):
    h,l,o=hit(Vector((x,y,40)),Vector((0,0,-1)),60);return 40-l if h else None
if 'r' in FL: # ridge tiles
    L0,L1=(x0-.35,x1+.35) if AX=='x' else (y0-.35,y1+.35);n=int((L1-L0)/.38)
    for i in range(n):
        c=L0+(i+.5)*(L1-L0)/n;z=roofz(*((c,0) if AX=='x' else (0,c)))
        if z is None or z<RD-.3:continue
        V,F=P['Tile'];k=len(V);hw=.22;ln=(L1-L0)/n*.54;q=[(-1,-.13),(-.75,-.02),(-.3,.05),(.3,.05),(.75,-.02),(1,-.13)]
        for s in(-1,1):
            for u,zz in q:V.append((c+s*ln,u*hw,z+zz+.03*(s<0)) if AX=='x' else (u*hw,c+s*ln,z+zz+.03*(s<0)))
        F.extend([(k+i_,k+i_+1,k+6+i_+1,k+6+i_) for i_ in range(5)]);F.extend([tuple(range(k+5,k-1,-1)),tuple(range(k+6,k+12))])
if 'g' in FL: # half-round gutters, brackets and downpipes along the eaves
    for s in(-1,1):
        w=(y1 if s>0 else -y0) if AX=='x' else (x1 if s>0 else -x0);e=None
        for t in np.arange(w,w+1.6,.02):
            z=roofz(*((.4,s*t) if AX=='x' else (s*t,.4)))
            if z is None or z<EV-1.6:break
            e=(t,z)
        if not e:continue
        t,z=e;L0,L1=(x0-.3,x1+.3) if AX=='x' else (y0-.3,y1+.3);r=.085;V,F=P['Metal'];n=7;k=len(V);cz=z-.09
        for c in(L0,L1):
            for q in(r,r-.014):
                for i in range(n):a=math.pi+i/(n-1)*math.pi;p=(s*(t+.07)+math.cos(a)*q,cz+math.sin(a)*q);V.append((c,p[0],p[1]) if AX=='x' else (p[0],c,p[1]))
        for i in range(n-1):F.extend([(k+i,k+i+1,k+2*n+i+1,k+2*n+i),(k+n+i,k+3*n+i,k+3*n+i+1,k+n+i+1)])
        for c,d in((L0+.55,1),(L1-.55,-1)):
            f=lambda a,b,zz:(a,b,zz) if AX=='x' else (b,a,zz);cyl('Metal',f(c,s*(t+.07),cz-.05),f(c,s*(t+.07),cz-.22),.045);cyl('Metal',f(c,s*(t+.07),cz-.20),f(c,s*(w+.10),cz-.62),.045);cyl('Metal',f(c,s*(w+.10),cz-.60),f(c,s*(w+.10),.14),.045);cyl('Metal',f(c,s*(w+.10),.16),f(c,s*(w+.26),.05),.045)
            for zz in(1.2,2.9,4.4):
                if zz<cz-.8:cyl('Metal',f(c,s*(w+.10),zz),f(c,s*(w+.10),zz+.05),.058)
        for i in range(int((L1-L0)/.6)): # rafter tails under the eaves
            c=L0+.35+i*.6;f=(c-.035,s*(w-.02),z-.26) if AX=='x' else (s*(w-.02),c-.035,z-.26);g_=(c+.035,s*(t-.02),z-.12) if AX=='x' else (s*(t-.02),c+.035,z-.12);box('Wood',f,g_)
if 'c' in FL: # chimney pots
    zz=[(x,y,roofz(x,y)) for x in np.arange(x0,x1,.2) for y in np.arange(y0,y1,.2)];zz=[q for q in zz if q[2] and q[2]>RD+.35]
    if zz:
        cx=np.mean([q[0] for q in zz]);cy=np.mean([q[1] for q in zz]);z=max(q[2] for q in zz);hx=max(q[0] for q in zz)-cx+.12;hy=max(q[1] for q in zz)-cy+.12;box('Trim',(cx-hx-.05,cy-hy-.05,z-.16),(cx+hx+.05,cy+hy+.05,z+.02),.02)
        for s in(-1,1):p=(cx+s*hx*.45,cy) if hx>hy else (cx,cy+s*hy*.45);cyl('Tile',(p[0],p[1],z),(p[0],p[1],z+.42),.11,10);cyl('Tile',(p[0],p[1],z+.36),(p[0],p[1],z+.43),.135,10)
COL={'Trim':tint,'Wood':(.23,.17,.115),'Metal':(.17,.18,.175),'Tile':(.36,.20,.13)}
NAME='Detail_'+('T' if TW else 'A')
tex=bpy.data.images.load('/home/claude/bl/v3/trim.png');tn=bpy.data.images.load('/home/claude/bl/v3/trimn.png')
V=[];F=[];CC=[]
for m,(v,f) in P.items():
    k=len(V);V+=v;F+=[tuple(k+i for i in q) for q in f];CC+=[COL[m]]*len(v)
q=bpy.data.meshes.new('Detail'+('T' if TW else ''));q.from_pydata(V,[],F);bmx=bmesh.new();bmx.from_mesh(q);bmesh.ops.recalc_face_normals(bmx,faces=bmx.faces);bmx.to_mesh(q);bmx.free()
KS=.62;SM=set()
u=q.uv_layers.new(name='UVMap')
for p in q.polygons:
    n=p.normal;a=max(range(3),key=lambda i:abs(n[i]))
    for l in p.loop_indices:c=q.vertices[q.loops[l].vertex_index].co;uv=[c[i] for i in range(3) if i!=a];u.data[l].uv=(uv[0]*.62+p.index*.137%1,uv[1]*.62+p.index*.311%1)
ca=q.color_attributes.new('Col','FLOAT_COLOR','POINT')
for i,c in enumerate(CC):ca.data[i].color=(*c,1)
q.color_attributes.active_color=ca;q.color_attributes.render_color_index=0
o=bpy.data.objects.new(NAME,q);S.collection.objects.link(o);mt=bpy.data.materials.new(NAME);mt.use_nodes=True;n=mt.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.88;t=n.nodes.new('ShaderNodeTexImage');t.image=tex;n.links.new(t.outputs[0],b.inputs['Base Color']);t2=n.nodes.new('ShaderNodeTexImage');t2.image=tn;t2.image.colorspace_settings.name='Non-Color';nm=n.nodes.new('ShaderNodeNormalMap');n.links.new(t2.outputs[0],nm.inputs[1]);n.links.new(nm.outputs[0],b.inputs['Normal']);q.materials.append(mt)
bpy.ops.export_scene.gltf(filepath=K+'_n.glb',export_format='GLB',export_extras=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
