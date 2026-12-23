import bpy,sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=sys.argv[1]);s=bpy.context.scene
arm=next(o for o in s.objects if o.type=='ARMATURE')
for o in list(s.objects):
    if o.name.startswith('Ico'):bpy.data.objects.remove(o)
if len(sys.argv)>3 and sys.argv[3]!='rest':
    a=bpy.data.actions.get(sys.argv[3]);arm.animation_data_create();arm.animation_data.action=a
    for t in arm.animation_data.nla_tracks:t.mute=True
    s.frame_set(int(sum(a.frame_range)/3))
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(cam);s.camera=cam;cam.data.clip_start=.01
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.collection.objects.link(sun);sun.data.energy=3.5;sun.rotation_euler=(.8,.2,.5)
w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.68,.8,1);w.node_tree.nodes['Background'].inputs[1].default_value=.7
s.render.engine='CYCLES';s.cycles.samples=16;s.cycles.use_denoising=True;s.render.resolution_x=450;s.render.resolution_y=700
bpy.context.view_layer.update()
B=lambda n:(arm.matrix_world@arm.pose.bones[n].head)
h=B('Head')
for i,(c,d,L) in enumerate(((Vector((h.x*.5,h.y*.5,.92)),(.6,-1,.12),3.6),(h+Vector((0,-.03,.07)),(.45,-1,.05),.75),(B('RightHand'),(-.6,-1,.5),.8),(B('LeftFoot'),(.8,-1,.45),1.1))):
    cam.location=c+Vector(d).normalized()*L;cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler();s.render.filepath=f'/tmp/s{i}.png';bpy.ops.render.render(write_still=True)
from PIL import Image
S=Image.new('RGB',(1800,700))
for i in range(4):S.paste(Image.open(f'/tmp/s{i}.png').convert('RGB'),(i*450,0))
S.save(sys.argv[2])
