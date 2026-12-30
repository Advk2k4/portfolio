"""Bake the garage's light into textures for the web page.

    python tools/blender/render.py bake OUTDIR [SIZE SIZE SAMPLES]

Writes garage.glb (one mesh per group, no materials) and floor.png, walls.png, props.png. The page shows
the pictures as they are, with no lights of its own on the room. Needs `pyoidn` for a clean result.
Then: npx @gltf-transform/cli meshopt garage.glb public/hero/garage.glb, and save the pictures as WebP.
"""

import math
import os

import bpy
import numpy as np

import garage

ATLAS = {"floor": "floor", "walls": "walls"}  # every other group shares "props"
WALLS = {"wall_bench": (0, 0, 1, 0.38), "wall_sign": (0, 0.38, 1, 0.76), "wall_rack": (0, 0.76, 0.5, 0.95), "wall_door": (0.5, 0.76, 1, 0.95), "ceiling": (0, 0.95, 1, 1)}


def clean(rgb, albedo):
    from pyoidn import denoise

    return denoise(rgb, albedo, hdr=True, clean_aux=True)


def run(outdir, size, samples):
    scene = bpy.context.scene
    os.makedirs(outdir, exist_ok=True)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    groups = {}
    for o in [o for o in scene.collection.objects if o.get("g") not in (None, "light", "sheets")]:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        me.transform(o.matrix_world)
        n = bpy.data.objects.new(o.name, me)
        g = o["g"]
        if g == "walls":  # place each wall in the shared picture
            x0, y0, x1, y1 = WALLS[o.name]
            m = 2 / size
            for l in me.uv_layers["atlas"].data:
                l.uv = (x0 + m + l.uv[0] * (x1 - x0 - 2 * m), y0 + m + l.uv[1] * (y1 - y0 - 2 * m))
        elif g != "floor":
            while me.uv_layers:
                me.uv_layers.remove(me.uv_layers[0])
            me.uv_layers.new(name="atlas")
        scene.collection.objects.link(n)
        groups.setdefault(g, []).append(n)
        bpy.data.objects.remove(o)
    done = {}
    for g, objs in groups.items():
        with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
        o = done[g] = objs[0]
        o.name = o.data.name = g
        o.data.uv_layers.active = o.data.uv_layers["atlas"]

    def select(objs):
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]

    small = [o for g, o in done.items() if g not in ATLAS]
    select(small)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0008, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    # the things a visitor gets close to deserve more of the picture than the racks behind them
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in small:
        k = {"phone": 2.2, "chest": 1.5, "sign": 1.3, "bench": 1.25, "pegboard": 0.8, "props": 0.6, "lamps": 0.5}.get(o.name, 1.5)
        uv = o.data.uv_layers["atlas"].data
        a = np.empty(len(uv) * 2, dtype=np.float32)
        uv.foreach_get("uv", a)
        uv.foreach_set("uv", a * k)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin=0.0012, margin_method="FRACTION")
    bpy.ops.object.mode_set(mode="OBJECT")

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.sample_clamp_indirect = 4
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = False
    slide = (0.3 * math.cos(garage.CHEST[2]), 0.3 * math.sin(garage.CHEST[2]))

    def bake(objs, img, kind):
        for o in objs:
            for m in {s.material for s in o.material_slots}:
                nt = m.node_tree
                t = nt.nodes.get("bake") or nt.nodes.new("ShaderNodeTexImage")
                t.name = "bake"
                t.image = img
                nt.nodes.active = t
        select(objs)
        if kind == "light":
            bpy.ops.object.bake(type="COMBINED")
        else:
            bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})

    for name in ("floor", "walls", "props"):
        if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
            continue
        layers = {}
        for kind in ("light", "colour"):
            img = bpy.data.images.new(f"{name}_{kind}", size, size, float_buffer=True, is_data=True)
            scene.cycles.samples = samples if kind == "light" else 4
            if name != "props":
                bake([done[name]], img, kind)
            else:
                drawers = [o for o in small if o.name.startswith("drawer")]
                bake([o for o in small if o not in drawers], img, kind)
                for o in drawers:  # lit the way it is seen: pulled out, on its own
                    o.location = (*slide, 0)
                    bpy.context.view_layer.update()
                    bake([o], img, kind)
                    o.location = (0, 0, 0)
            px = np.empty(size * size * 4, dtype=np.float32)
            img.pixels.foreach_get(px)
            layers[kind] = np.ascontiguousarray(px.reshape(size, size, 4)[..., :3])
        rgb = clean(layers["light"], np.clip(layers["colour"], 0, 1))
        res = bpy.data.images.new("out", size, size, float_buffer=True)
        res.pixels.foreach_set(np.dstack([rgb, np.ones((size, size), np.float32)]).astype(np.float32).ravel())
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_depth = "8"
        res.save_render(os.path.join(outdir, name + ".png"), scene=scene)
        print("BAKED", name, float(rgb.mean()), flush=True)

    # geometry only: the page pairs each mesh with its picture by name
    for g, o in done.items():
        o.data.materials.clear()
        for l in [l for l in o.data.uv_layers if l.name != "atlas"]:
            o.data.uv_layers.remove(l)
        o.name = o.data.name = f"{g}__{ATLAS.get(g, 'props')}"
    select(list(done.values()))
    bpy.ops.export_scene.gltf(filepath=os.path.join(outdir, "garage.glb"), export_format="GLB", use_selection=True, export_normals=False, export_materials="NONE", export_yup=True)
    print("TRIS", sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles)) for o in done.values()), "GROUPS", sorted(done))
