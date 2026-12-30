"""Render selected-unit portraits from the shipped Hearth meshes with Blender 4.3.
Run from the repo root: blender -b -t 4 -P tools/portraits.py
Pass e.g. -- clubman to rebuild only one character.
"""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ASSETS = Path("public/assets/age1").resolve()
OUTPUT = ASSETS / "portraits"
OUTPUT.mkdir(exist_ok=True, parents=True)
# Camera azimuth, framing center, and field width in model coordinates.
CAST = {
    "civilian": (-24, 1.53, .85),
    "civilian_f": (23, 1.54, .89),
    "clubman": (21, 1.51, .90),
    "slinger": (-21, 1.53, .88),
    "scorpion": (28, 1.61, 1.21),
    "shaman": (-25, 1.59, 1.09),
    "scout": (23, 1.59, 1.06),
}

def face(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()

def lamp(location, color, size, energy):
    bpy.ops.object.light_add(type="AREA", location=location)
    light = bpy.context.object
    light.data.size = size
    light.data.color = color
    light.data.energy = energy
    face(light, (0, 0, 1.53))

def portrait(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ASSETS / "units" / ("hearth_" + name + ".glb")))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 20
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 94
    scene.render.filepath = str(OUTPUT / (name + ".webp"))
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = .38
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (.095, .115, .165)
    scene.frame_set(0)
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        bs = next((node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED"),None)
        if not bs:
            continue
        if mat.name == "team_color" and not bs.inputs["Base Color"].is_linked:
            bs.inputs["Base Color"].default_value = (.012,.063,.49,1.)
        bs.inputs["Roughness"].default_value = .77
    yaw, height, span = CAST[name]
    theta = math.radians(yaw)
    bpy.ops.object.camera_add(location=(3*math.sin(theta),-3*math.cos(theta),1.85))
    camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = span
    face(camera, (0,-.055,height))
    scene.camera = camera
    lamp((-1.4,-1.7,3.55),(1,.79,.57),1.65,109)
    lamp((1.55,-1.65,1.9),(.60,.78,1),2.2,54)
    lamp((.9,1,2.4),(1,.67,.34),.75,116)
    lamp((-.85,-.7,.76),(1,.45,.17),1.3,9)
    bpy.ops.render.render(write_still=True)

for character in (sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else CAST):
    portrait(character)
