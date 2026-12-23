import bpy,sys,math
from mathutils import Vector
a=sys.argv[1:];out=a.pop()
for i,f in enumerate(a):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    s=bpy.context.scene;ms=[o for o in s.objects if o.type=='MESH' and not o.name.startswith('Ico')]
    P=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box];lo=Vector(min(p[k] for p in P) for k in range(3));hi=Vector(max(p[k] for p in P) for k in range(3));c=(lo+hi)/2;L=max(hi-lo)
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(cam);s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=L*1.08
    d=Vector((1,-.35,.25)) if 'arms' not in f else Vector((.3,.6,1));cam.location=c+d.normalized()*L*3;cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.clip_end=1000
    sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));s.collection.objects.link(sun);sun.data.energy=3;sun.rotation_euler=(.6,.5,.4)
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.68,.8,1);w.node_tree.nodes['Background'].inputs[1].default_value=.8
    s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True;s.render.resolution_x=900;s.render.resolution_y=500 if L>2*(hi-lo).z else 900
    s.view_settings.view_transform='AgX';s.render.filepath=f'{out}/{i}.png';bpy.ops.render.render(write_still=True)
