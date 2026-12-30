"""Render the hero bike. Usage (with Blender's bpy module installed in a separate environment):

    python tools/blender/render.py side   OUT.png                   # the reference photo's framing, clear background
    python tools/blender/render.py front  OUT.png [W H SAMPLES]   # studio views: front, rear, left
    python tools/blender/render.py wide   OUT.png [W H SAMPLES]   # the hero poster, wide crop
    python tools/blender/render.py tall   OUT.png [W H SAMPLES]   # the hero poster, phone crop

    python tools/blender/render.py bake   OUTDIR [SIZE SIZE SAMPLES]   # the room's textures (bake.py)

Not part of the website build.
"""

import math
import os
import sys

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bike  # noqa: E402

mode = sys.argv[1] if len(sys.argv) > 1 else "side"
out = sys.argv[2] if len(sys.argv) > 2 else f"/tmp/{mode}.png"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1600
H = int(sys.argv[4]) if len(sys.argv) > 4 else 900
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 128

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.max_bounces = 8
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.render.resolution_x = W
scene.render.resolution_y = H
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = out

LEAN = math.radians(6.5)  # toward the stand (the bike's left, +Y)

bike_coll = bpy.data.collections.new("bike")
scene.collection.children.link(bike_coll)
M = bike.build(bike_coll)

# lean the whole bike about the line where the tyres meet the ground
HEADING = math.radians(float(os.environ.get("HEADING", "-15")))  # parked at an angle to the kerb
park = bpy.data.objects.new("park", None)
scene.collection.objects.link(park)
rig = bpy.data.objects.new("bike_rig", None)
scene.collection.objects.link(rig)
rig.parent = park
for o in list(bike_coll.objects):
    o.parent = rig
rig.rotation_euler = Euler((-LEAN, 0, 0))
before = set(bike_coll.objects)
bike.side_stand(bike_coll, -LEAN, M)
for o in set(bike_coll.objects) - before:
    o.parent = park
park.rotation_euler = Euler((0, 0, HEADING))
bpy.context.view_layer.update()


def cam(loc, target, lens):
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(c)
    c.location = loc
    d = Vector(target) - Vector(loc)
    c.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    c.data.lens = lens
    c.data.sensor_width = 36
    scene.camera = c
    return c


def world_color(col, strength):
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*col, 1)
    bg.inputs["Strength"].default_value = strength
    scene.world = w


def area(name, loc, target, size, energy, color=(1, 1, 1), shape="RECTANGLE", size_y=None):
    l = bpy.data.lights.new(name, "AREA")
    l.energy = energy
    l.color = color
    l.shape = shape
    l.size = size
    if size_y:
        l.size_y = size_y
    o = bpy.data.objects.new(name, l)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


if mode in ("side", "front", "rear", "left"):
    # studio views for checking the model; "side" is the reference photo's own framing, bike upright
    if mode == "side":
        rig.rotation_euler = park.rotation_euler = (0, 0, 0)
        for o in bike_coll.objects:
            if o.name.startswith("stand"):
                o.hide_render = True
        scene.render.resolution_x, scene.render.resolution_y = 1500, 939
        scene.render.film_transparent = True
    world_color((0.6, 0.62, 0.66), 0.35)
    if mode != "side":
        bpy.ops.mesh.primitive_plane_add(size=30)
        bpy.context.object.data.materials.append(bike.material("floor", (0.3, 0.3, 0.32), rough=0.7))
    k = -1 if mode == "side" else 1
    area("key", (1.0, k * 3, 3.2), (0, 0, 0.6), 2.5, 220)
    area("fill", (-2.5, k * -2.5, 2.2), (0, 0, 0.6), 3, 200)
    area("strip", (0.2, k * 2.4, 1.0), (0, 0, 0.6), 3.4, 30, size_y=0.3)
    area("top", (0, 0, 3.4), (0, 0, 0.6), 2.4, 160)
    if mode == "side":
        c = cam((-5 / 550, -6, (805 - 469.5) / 550), (-5 / 550, 0, (805 - 469.5) / 550), 50)
        c.data.type = "ORTHO"
        c.data.ortho_scale = 1500 / 550
    elif mode == "front":
        cam((2.5, 2.9, 1.0), (0.0, 0, 0.58), 48)
    elif mode == "rear":
        cam((-2.5, 2.7, 1.15), (0.0, 0, 0.58), 48)
    else:
        cam((0.0, 5.4, 0.75), (0.0, 0, 0.62), 60)
    bpy.ops.render.render(write_still=True)
    sys.exit(0)

# ------------------------------------------------------------------ the hero scene: the garage (garage.py)

lin = lambda h: tuple(((int(h[i : i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))  # noqa: E731
env = lambda k, d: float(os.environ.get(k, d))  # noqa: E731  (tuning knobs)


def finish():
    """Render scene-referred, add photographic bloom with numpy (no GPU compositor here), save PNG."""
    import numpy as np

    exr = out + ".exr"
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.filepath = exr
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(exr)
    w_, h_ = img.size
    px = np.empty(w_ * h_ * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h_, w_, 4)
    rgb = px[..., :3]
    lum = rgb.mean(axis=2, keepdims=True)
    thr = env("GLARE_T", "1.0")
    bright = rgb * np.clip((lum - thr) / (lum + 1e-6), 0, None)
    fy = np.fft.fftfreq(h_)[:, None]
    fx = np.fft.fftfreq(w_)[None, :]

    def blur(a, sigma):
        k = np.exp(-2 * (np.pi ** 2) * (sigma ** 2) * (fx ** 2 + fy ** 2))
        return np.stack([np.real(np.fft.ifft2(np.fft.fft2(a[..., c]) * k)) for c in range(3)], axis=2)

    glow = sum(blur(bright, w_ * f * (0.17 if mode == "pano" else 1)) * wgt for f, wgt in ((0.003, 0.5), (0.012, 0.35), (0.04, 0.25)))
    px[..., :3] = rgb + glow * env("GLARE_S", "0.4")
    px[..., 3] = 1
    res = bpy.data.images.new("post", w_, h_, float_buffer=True)
    res.pixels.foreach_set(px.ravel())
    scene.render.image_settings.file_format = os.environ.get("FORMAT", "PNG")
    if scene.render.image_settings.file_format == "PNG":
        scene.render.image_settings.color_depth = "8"
    res.save_render(out, scene=scene)
    os.remove(exr)


VIEWS = {
    # name: (camera location, look-at, focal length, f-stop)
    "wide": ((2.62, 1.92, 0.95), (-0.06, -0.06, 0.66), 31.4, 5.6),
    "tall": ((3.0, 2.3, 1.0), (-0.1, -0.05, 0.72), 46.0, 5.6),
    # the empty garage as a 360 image: what the live bike reflects
    "pano": ((0.0, 0.0, 0.9), (1.0, 0.0, 0.9), 30, 2.8),
    # checks
    "bench": ((-0.6, -1.9, 1.45), (-1.8, -4.1, 1.3), 40, 11),
    "chest": ((-1.05, 1.55, 1.35), (-2.35, 0.0, 0.62), 40, 11),
    "door": ((-2.6, 1.9, 1.3), (0.6, -0.2, 0.75), 28, 11),
    "phone": ((-2.2, 1.35, 1.5), (-4.1, 0.6, 1.4), 40, 11),
}

if mode in VIEWS or mode == "bake":
    import garage

    loc, tgt, lens, fstop = VIEWS["wide" if mode == "bake" else mode]
    garage.build(scene.collection)
    world_color((0.05, 0.06, 0.09), 0.15)

    # the bike's headlamp, turned low: a soft warm pool on the floor ahead
    hl = bpy.data.lights.new("headlamp", "SPOT")
    hl.energy = env("HEADLAMP", "40" if mode in ("bake", "pano") else "16")
    hl.color = lin("FFF1DC")
    hl.spot_size = math.radians(56)
    hl.spot_blend = 0.7
    hl.shadow_soft_size = 0.05
    ho = bpy.data.objects.new("headlamp", hl)
    scene.collection.objects.link(ho)
    ho.location = rig.matrix_world @ (bike.LAMP + Vector((0.09, 0, 0)))
    aim = park.matrix_world @ Vector((2.6, 0.1, 0.0)) - ho.location
    ho.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()

    # low fills so matte black keeps its shape: cool from the camera side, warm from the sign
    if mode != "pano":
        area("fill", (3.3, 3.2, 1.9), (0, 0, 0.6), 2.2, env("FILL", "46"), lin("AFC0EC")).visible_camera = False
        area("rim", (-2.8, -2.4, 2.4), (0, 0, 0.7), 1.2, env("RIM", "60"), lin("FFD6A0")).visible_camera = False

    if mode in ("wide", "tall"):
        # one more, for the bike alone, so the engine reads in a dim room
        o = area("engine", (2.2, 2.6, 0.7), (0, 0, 0.45), 1.6, env("ENGINE", "42"), lin("FFE9D2"))
        o.light_linking.receiver_collection = bike_coll

    c = cam(loc, tgt, lens)
    c.data.dof.use_dof = mode != "pano"
    c.data.dof.focus_distance = (Vector(loc) - Vector((0.1, 0.0, 0.7))).length if mode in ("wide", "tall") else (Vector(loc) - Vector(tgt)).length
    c.data.dof.aperture_fstop = fstop
    scene.view_settings.exposure = env("EXPOSURE", "0")
    scene.cycles.use_light_tree = True
    if mode == "pano":
        c.data.type = "PANO"
        c.data.panorama_type = "EQUIRECTANGULAR"
        for o in bike_coll.objects:
            o.hide_render = True
    if mode == "bake":
        import bake

        bake.run(out, W, SAMPLES)
        sys.exit(0)
    finish()
