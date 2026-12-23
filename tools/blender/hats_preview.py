import bpy,math
from mathutils import Vector
ims=[]
for i,k in enumerate(('pagri','brodie','slouch')):
    bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;bpy.ops.import_scene.gltf(filepath='hd/us_plain.glb')
    for o in list(S.objects):
        if o.type=='MESH' and any(m and m.name.startswith('Helmet') for m in o.data.materials):
            for j,m in enumerate(o.data.materials):
                if m and m.name.startswith('Helmet'):
                    n=bpy.data.materials.new('t');n.use_nodes=True;n.node_tree.nodes.clear();a=n.node_tree.nodes.new('ShaderNodeBsdfTransparent');b=n.node_tree.nodes.new('ShaderNodeOutputMaterial');n.node_tree.links.new(a.outputs[0],b.inputs[0]);o.data.materials[j]=n
        if o.type=='ARMATURE':o.data.pose_position='REST'
    old=set(S.objects);bpy.ops.import_scene.gltf(filepath=f'hd/o/{k}_raw.glb')
    for o in set(S.objects)-old:o.location=Vector((0,-.022,1.755))
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.65,.72,1);w.node_tree.nodes['Background'].inputs[1].default_value=.6
    s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.data.energy=3.2;s.rotation_euler=(.9,.1,-.6);S.collection.objects.link(s)
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(cam);S.camera=cam;cam.data.lens=70
    S.render.engine='CYCLES';S.cycles.samples=24;S.cycles.use_denoising=True;S.render.resolution_x=600;S.render.resolution_y=600;S.view_settings.view_transform='AgX';c=Vector((0,-.02,1.69))
    for j,az in enumerate((18,80,200)):
        a=math.radians(az);d=Vector((math.sin(a),-math.cos(a),.12)).normalized();cam.location=c+d*1.05;cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();S.render.filepath=f'/home/claude/bl/hd/l_{k}_{j}.jpg';S.render.image_settings.file_format='JPEG';bpy.ops.render.render(write_still=True)
from PIL import Image
I=Image.new('RGB',(1800,1800))
for i,k in enumerate(('pagri','brodie','slouch')):
    for j in range(3):I.paste(Image.open(f'/home/claude/bl/hd/l_{k}_{j}.jpg'),(j*600,i*600))
I.save('/home/claude/bl/hd/l.jpg',quality=80)
