"""Export the bike as a web model (GLB) with one mesh per clickable part and material.

    python tools/blender/export.py OUT.glb

Node names are "<part>__<material>", so the page can pick a part by its prefix.
"""

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bike  # noqa: E402

out = os.path.abspath(sys.argv[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
coll = bpy.data.collections.new("bike")
scene.collection.children.link(coll)
M = bike.build(coll)

# bake the parked pose from render.py: lean toward the stand, angled to the kerb
from mathutils import Matrix  # noqa: E402

LEAN, HEADING = math.radians(6.5), math.radians(-15)
bpy.context.view_layer.update()
turn = Matrix.Rotation(HEADING, 4, "Z")
bodywork = list(coll.objects)
for o in bodywork:
    o.matrix_world = turn @ Matrix.Rotation(-LEAN, 4, "X") @ o.matrix_world
bike.side_stand(coll, -LEAN, M)
bpy.context.view_layer.update()
for o in set(coll.objects) - set(bodywork):
    o.matrix_world = turn @ o.matrix_world

# which part of the bike an object belongs to, by the start of its name
PARTS = [
    ("headlamp", ("lamp_", "ind", "speedo")),
    ("engine", ("crankcase", "gearbox", "sump", "primary", "clutch", "timing", "barrel", "fin", "head_fin", "head", "rocker", "plug", "throttle")),
    ("exhaust", ("header", "silencer", "heat_shield")),
    ("tank", ("tank", "filler")),
    ("seat", ("seat",)),
    ("sidebox", ("airbox", "tool_box", "battery", "under_seat")),
    ("bars", ("handlebar", "riser", "grip", "switch", "lever", "mirror", "cable", "brake_line")),
    ("frontwheel", ("front_",)),
    ("rearwheel", ("rear_",)),
]
EXACT = {"header": "exhaust", "head_tube": "frame", "front_guard": "frame", "rear_guard": "frame"}


def part_of(name):
    base = name.split(".")[0]
    if base in EXACT:
        return EXACT[base]
    for part, starts in PARTS:
        if base.startswith(starts):
            return part
    return "frame"


for o in coll.objects:  # lighter curves and subdivision than the still render uses
    if o.type == "CURVE":
        o.data.bevel_resolution = 2 if "spring" not in o.name else 1
        for sp in o.data.splines:
            sp.resolution_u = min(sp.resolution_u, 8 if "spring" not in o.name else 1)
    for m in o.modifiers:
        if m.type == "SUBSURF":
            m.levels = m.render_levels = 1 if o.name != "tank" else 2
        if m.type == "BEVEL":
            m.segments = min(m.segments, 3)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()

groups = {}
for o in list(coll.objects):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    me.transform(o.matrix_world)
    if o.type == "CURVE":
        me.shade_smooth()
    n = bpy.data.objects.new("m", me)
    mat = o.data.materials[0].name if o.data.materials else "none"
    groups.setdefault(f"{part_of(o.name)}__{mat}", []).append(n)
for o in list(coll.objects):
    bpy.data.objects.remove(o)

tris = 0
for name, objs in groups.items():
    for o in objs:
        scene.collection.objects.link(o)
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.calc_loop_triangles()
    tris += len(objs[0].data.loop_triangles)

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_texcoords=False, export_yup=True)
print("MESHES", len(groups), "TRIS", tris, "KB", os.path.getsize(out) // 1024)
print("PARTS", sorted({n.split("__")[0] for n in groups}))
