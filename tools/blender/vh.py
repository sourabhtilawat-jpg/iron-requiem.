import bpy,sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=sys.argv[1]);s=bpy.context.scene
arm=next(o for o in s.objects if o.type=='ARMATURE')
for o in list(s.objects):
    if o.name.startswith('Ico'):bpy.data.objects.remove(o)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(cam);s.camera=cam;cam.data.clip_start=.01
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.collection.objects.link(sun);sun.data.energy=3.5;sun.rotation_euler=(.5,.6,.4)
w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.68,.8,1);w.node_tree.nodes['Background'].inputs[1].default_value=.7
s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True;s.render.resolution_x=s.render.resolution_y=700
for i,(b,d) in enumerate((('RightHand',(.3,.4,1)),('LeftHand',(-.5,-.4,-.7)))):
    c=arm.matrix_world@arm.data.bones[b].tail_local;cam.location=c+Vector(d).normalized()*.42;cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler();s.render.filepath=f'/tmp/h{i}.png';bpy.ops.render.render(write_still=True)
