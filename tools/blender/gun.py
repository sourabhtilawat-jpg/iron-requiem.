import bpy,bmesh,json,sys,math,random,time,os
from mathutils import Vector
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
gid,out,RES=sys.argv[1],sys.argv[2],int(sys.argv[3]);t0=time.time();random.seed(gid)
D=json.load(open(f'parts/{gid}.json'))
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.render.engine='CYCLES';S.cycles.device='CPU'
def sel(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o:x.select_set(True)
    bpy.context.view_layer.objects.active=o[0]
KIND={'Walnut_Stock':'wood','Walnut_Light':'woodL','Steel_Parker':'park','Steel_Blued':'blue','Steel_Black':'black','Bakelite_Grip':'bak','Brass':'brass'}
objs=[];boxes=[]
# three (x,y up,z fwd) kept as-is numerically; converted to Blender Z-up at the end so glTF export restores it: (x,-z,y)
def conv(a):return np.stack([a[:,0],-a[:,2],a[:,1]],1)
for i,p in enumerate(D['parts']):
    v=conv(np.array(p['p'],dtype=float).reshape(-1,3));me=bpy.data.meshes.new('p');me.from_pydata(v.tolist(),[],[(k,k+1,k+2) for k in range(0,len(v),3)])
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-5);bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-6)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    o=bpy.data.objects.new('p',me);S.collection.objects.link(o);k=KIND[p['m']];lo,hi=v.min(0),v.max(0);d=hi-lo
    if k in('wood','woodL') and d[1]>.07 or (k=='bak' and d[1]>.05) or (k in('wood','woodL') and d[2]>.06):
        sel(o)
        m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=.0022
        m=o.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=26 if d[1]>.12 else 14
        bpy.ops.object.convert(target='MESH')
        # swell the sides a little so the section reads oval, not slab
        co=np.array([x.co for x in o.data.vertices]);zc=(co[:,2].min()+co[:,2].max())/2
        n=len(o.data.polygons);m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,(2600 if d[1]>.35 else 1100 if d[1]>.12 else 700)/max(1,n*2));bpy.ops.object.convert(target='MESH')
        boxes.append((k,lo,hi,True))
    else:boxes.append((k,lo,hi,False))
    o.data.materials.clear();o['k']=k;objs.append((o,k))
# ---- extra modelled detail: screws on receivers and stock, sling swivel plates
def screw(x,y,z,r=.0042,k='blue'):
    s=1 if x>0 else -1
    bpy.ops.mesh.primitive_cylinder_add(vertices=14,radius=r,depth=.0022,location=(x,y,z),rotation=(0,math.pi/2,0));o=bpy.context.object;objs.append((o,k))
    b=o.modifiers.new('b','BEVEL');b.width=.0005;b.segments=1;sel(o);bpy.ops.object.convert(target='MESH')
rec=[b for b in boxes if b[0] in('park','blue','black') and (b[2]-b[1])[1]>.1 and (b[2]-b[1])[2]>.03 and (b[2]-b[1])[0]>.022]
pist=gid in('m1911','luger','webley')
for k,lo,hi,_ in rec[:2]:
    for s in(-1,1):
        x=(lo[0]+hi[0])/2+s*((hi[0]-lo[0])/2)
        for fy in(.1,.9):screw(x,lo[1]+(hi[1]-lo[1])*fy,lo[2]+(hi[2]-lo[2])*.3,.0034 if pist else .0042,'black')
# ---- join with materials
mats={}
for o,k in objs:
    if k not in mats:mats[k]=bpy.data.materials.new(k)
    o.data.materials.clear();o.data.materials.append(mats[k])
sel(*[o for o,_ in objs]);bpy.ops.object.join();ob=bpy.context.object;ob.name='gun_'+gid
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.quads_convert_to_tris()
bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0015,scale_to_bounds=False);bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=.0025,rotate=True);bpy.ops.object.mode_set(mode='OBJECT')
V=np.array([v.co for v in ob.data.vertices]);lo,hi=V.min(0),V.max(0)
# ---- side-projected engraving map (height: 0.5 neutral, dark = cut in)
PX=4200;W=int((hi[1]-lo[1])*PX)+40;H=int((hi[2]-lo[2])*PX)+40;im=Image.new('L',(W,H),128);dr=ImageDraw.Draw(im)
fnt=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
X=lambda y:int((y-lo[1])*PX)+20
Y=lambda z:H-20-int((z-lo[2])*PX)
for k,a,b,_ in rec:
    x0,x1,y0,y1=X(a[1]),X(b[1]),Y(b[2]),Y(a[2]);w,h=x1-x0,y1-y0
    dr.rectangle((x0+w*.04,y0+h*.12,x1-w*.04,y1-h*.12),outline=70,width=3)
    dr.line((x0+w*.62,y0,x0+w*.62,y1),fill=64,width=3)
    if not pist:dr.rounded_rectangle((x0+w*.36,y0+h*.2,x0+w*.56,y0+h*.48),radius=8,outline=40,width=5,fill=92)
    s=max(16,int(h*.16));dr.text((x0+w*.1,y0+h*.55),f'No. {random.randint(100000,999999)}',font=fnt(s),fill=50)
    for f in(.2,.5,.8):
        cx,cy=x0+w*f,y1-h*.24;dr.ellipse((cx-9,cy-9,cx+9,cy+9),outline=60,width=3)
im=im.filter(ImageFilter.GaussianBlur(.8));im.save(f'/tmp/{gid}_e.png');eng=bpy.data.images.load(f'/tmp/{gid}_e.png');eng.colorspace_settings.name='Non-Color'
# ---- shaders
CFG={ # base lo/hi colour, rough, metal, worn colour, worn rough, wear amount
 'park':((.030,.033,.030),(.075,.08,.07),.56,.82,(.42,.41,.38),.3,.95),'blue':((.012,.014,.02),(.035,.04,.052),.33,.9,(.46,.45,.42),.24,.9),'black':((.012,.012,.013),(.035,.035,.036),.42,.85,(.38,.38,.37),.28,.95),
 'brass':((.38,.24,.07),(.62,.43,.16),.32,.95,(.8,.62,.3),.2,.5),'bak':((.022,.010,.006),(.075,.028,.014),.34,0,(.16,.08,.05),.5,.5),
 'wood':((.030,.011,.005),(.145,.060,.025),.46,0,(.33,.17,.08),.62,.75),'woodL':((.042,.016,.007),(.19,.086,.036),.48,0,(.36,.2,.1),.62,.75)}
def build(m,k):
    m.use_nodes=True;n=m.node_tree;n.nodes.clear();L=n.links.new
    def N(t,**kw):
        x=n.nodes.new(t)
        for a,b in kw.items():setattr(x,a,b)
        return x
    def math_(op,a,b=None,cl=False):
        x=N('ShaderNodeMath',operation=op,use_clamp=cl)
        for i,v in enumerate((a,b)):
            if v is None:continue
            if hasattr(v,'links') or hasattr(v,'is_output'):L(v,x.inputs[i])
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
    tc=N('ShaderNodeTexCoord').outputs['Object']
    def noise(scale,det=6,stretch=None,rough=.6,dist=0):
        v=tc
        if stretch:
            mp=N('ShaderNodeMapping');L(tc,mp.inputs[0]);mp.inputs[3].default_value=stretch;v=mp.outputs[0]
        x=N('ShaderNodeTexNoise');L(v,x.inputs['Vector']);x.inputs['Scale'].default_value=scale;x.inputs['Detail'].default_value=det;x.inputs['Roughness'].default_value=rough;x.inputs['Distortion'].default_value=dist;return x.outputs[0]
    c0,c1,r0,me,wc,wr,wa=CFG[k];wood=k.startswith('wood')
    geo=N('ShaderNodeNewGeometry');bev=N('ShaderNodeBevel',samples=10);bev.inputs[0].default_value=.0032 if wood else .0021
    dp=N('ShaderNodeVectorMath',operation='DOT_PRODUCT');L(geo.outputs['Normal'],dp.inputs[0]);L(bev.outputs[0],dp.inputs[1])
    edge=ramp(math_('SUBTRACT',1,dp.outputs['Value']),.012,.16)
    ao=N('ShaderNodeAmbientOcclusion',samples=12);ao.inputs['Distance'].default_value=.022;aov=ao.outputs['AO']
    n1=noise(38,8);n2=noise(160,6);big=noise(9,4)
    wear=math_('MULTIPLY',math_('MULTIPLY',edge,ramp(n1,.36,.62)),wa,True)
    if wood:
        g=noise(26,9,(5.5,.13,5.5),.64,1.0);g2=noise(150,4,(2,.045,2),.6);gr=math_('ADD',math_('MULTIPLY',g,.75),math_('MULTIPLY',g2,.4))
        col=mix(ramp(gr,.36,.74),c0,c1);col=mix(math_('MULTIPLY',ramp(big,.52,.72),.45),col,tuple(x*.45 for x in c0))
        dent=ramp(noise(55,2),.67,.75);rough=math_('ADD',r0,math_('MULTIPLY',math_('SUBTRACT',g2,.5),.35))
        height=math_('SUBTRACT',math_('MULTIPLY',g2,.55),math_('MULTIPLY',dent,.9));bstr=.32
    else:
        sc=ramp(noise(120,3,(1,.06,3.0),.5),.70,.76);sc2=ramp(noise(90,3,(1,2.4,.07),.5),.72,.77);scr=math_('MULTIPLY',math_('MAXIMUM',sc,sc2),ramp(n1,.45,.65))
        wear=math_('MAXIMUM',wear,math_('MULTIPLY',scr,.55 if k!='bak' else .25))
        patch=math_('MULTIPLY',ramp(math_('ADD',math_('MULTIPLY',n1,.6),math_('MULTIPLY',big,.5)),.66,.80),.09 if me else 0);wear=math_('MAXIMUM',wear,patch)
        col=mix(ramp(math_('ADD',math_('MULTIPLY',n1,.35),math_('MULTIPLY',n2,.65)),.2,.8),c0,c1);rough=math_('ADD',r0,math_('MULTIPLY',math_('SUBTRACT',n1,.5),.5))
        height=math_('SUBTRACT',math_('MULTIPLY',n2,.35 if k=='park' else .16),math_('MULTIPLY',scr,.5));bstr=.16
    col=mix(wear,col,wc);rough=math_('ADD',rough,math_('MULTIPLY',wear,wr-r0))
    occ=ramp(aov,.25,.95);dirt=math_('MULTIPLY',math_('SUBTRACT',1,occ),ramp(n1,.3,.6),True)
    col=mix(math_('MULTIPLY',dirt,.8),col,(.045,.034,.022));rough=math_('ADD',rough,math_('MULTIPLY',dirt,.35),True)
    # engraving
    bump1=N('ShaderNodeBump');bump1.inputs['Strength'].default_value=bstr;bump1.inputs['Distance'].default_value=.0006;L(height,bump1.inputs['Height']);L(bev.outputs[0],bump1.inputs['Normal']);nor=bump1.outputs[0]
    if k in('park','blue','black'):
        sx=N('ShaderNodeSeparateXYZ');L(tc,sx.inputs[0]);cb=N('ShaderNodeCombineXYZ')
        L(math_('DIVIDE',math_('ADD',math_('SUBTRACT',sx.outputs[1],float(lo[1])),20/PX),W/PX),cb.inputs[0]);L(math_('DIVIDE',math_('ADD',math_('SUBTRACT',sx.outputs[2],float(lo[2])),20/PX),H/PX),cb.inputs[1])
        ti=N('ShaderNodeTexImage');ti.image=eng;ti.extension='EXTEND';L(cb.outputs[0],ti.inputs[0]);sn=N('ShaderNodeSeparateXYZ');L(geo.outputs['Normal'],sn.inputs[0])
        side=ramp(math_('ABSOLUTE',sn.outputs[0]),.8,.95);e=math_('MULTIPLY',math_('SUBTRACT',ti.outputs[0],.5),side)
        b2=N('ShaderNodeBump');b2.inputs['Strength'].default_value=.9;b2.inputs['Distance'].default_value=.0016;L(e,b2.inputs['Height']);L(nor,b2.inputs['Normal']);nor=b2.outputs[0]
        cut=ramp(math_('MULTIPLY',e,-1),.05,.25);col=mix(math_('MULTIPLY',cut,.75),col,(.006,.006,.006))
    met=math_('MULTIPLY',math_('SUBTRACT',1,math_('MULTIPLY',dirt,.8)),me) if me else 0.0
    # checkering on small grips
    cb=N('ShaderNodeCombineColor');L(ramp(aov,0,1),cb.inputs[0]);L(rough,cb.inputs[1])
    if me:L(met,cb.inputs[2])
    aom=mix(math_('MULTIPLY',math_('SUBTRACT',1,occ),.55),col,tuple(x*.15 for x in c0))
    em=N('ShaderNodeEmission');bs=N('ShaderNodeBsdfPrincipled');L(nor,bs.inputs['Normal']);o=N('ShaderNodeOutputMaterial');t=N('ShaderNodeTexImage')
    return dict(n=n,L=L,em=em,bs=bs,o=o,t=t,col=aom,orm=cb.outputs[0])
B=[build(m,k) for k,m in mats.items()]
S.render.bake.margin=6;S.cycles.use_denoising=False
def bake(name,typ,key,res,smp):
    img=bpy.data.images.new(name,res,res);img.colorspace_settings.name='sRGB' if name=='col' else 'Non-Color'
    for b in B:
        b['t'].image=img;b['n'].nodes.active=b['t']
        if typ=='EMIT':b['L'](b[key],b['em'].inputs[0]);b['L'](b['em'].outputs[0],b['o'].inputs[0])
        else:b['L'](b['bs'].outputs[0],b['o'].inputs[0])
    S.cycles.samples=smp;sel(ob);bpy.ops.object.bake(type=typ);img.filepath_raw=f'{out}/{gid}_{name}.png';img.file_format='PNG';img.save();return img
ic=bake('col','EMIT','col',RES,6);io=bake('orm','EMIT','orm',RES,4);inr=bake('nrm','NORMAL',None,RES,8)
# ---- final single material
fm=bpy.data.materials.new('GunBaked');fm.use_nodes=True;n=fm.node_tree;b=n.nodes['Principled BSDF']
def tx(i):
    x=n.nodes.new('ShaderNodeTexImage');x.image=i;return x
c=tx(ic);n.links.new(c.outputs[0],b.inputs['Base Color']);r=tx(io);sp=n.nodes.new('ShaderNodeSeparateColor');n.links.new(r.outputs[0],sp.inputs[0]);n.links.new(sp.outputs[1],b.inputs['Roughness']);n.links.new(sp.outputs[2],b.inputs['Metallic'])
nm=n.nodes.new('ShaderNodeNormalMap');q=tx(inr);n.links.new(q.outputs[0],nm.inputs['Color']);n.links.new(nm.outputs[0],b.inputs['Normal'])
ob.data.materials.clear();ob.data.materials.append(fm)
for p in ob.data.polygons:p.material_index=0
for nn,p in D['nodes'].items():
    e=bpy.data.objects.new(nn,None);e.location=(p['x'],-p['z'],p['y']);S.collection.objects.link(e)
bpy.ops.export_scene.gltf(filepath=f'{out}/{gid}.glb',export_format='GLB',export_apply=False)
print('DONE',gid,len(ob.data.polygons),'tris',round(time.time()-t0),'s')
