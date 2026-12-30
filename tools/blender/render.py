"""Render the hero bike. Usage (with Blender's bpy module installed in a separate environment):

    python tools/blender/render.py side   OUT.png                   # the reference photo's framing, clear background
    python tools/blender/render.py front  OUT.png [W H SAMPLES]   # studio views: front, rear, left
    python tools/blender/render.py wide   OUT.png [W H SAMPLES]   # the hero poster, wide crop
    python tools/blender/render.py tall   OUT.png [W H SAMPLES]   # the hero poster, phone crop

Not part of the website build.
"""

import math
import os
import sys

import bpy
import bmesh  # noqa: E402  (available once bpy is imported)
from mathutils import Euler, Matrix, Vector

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

# ------------------------------------------------------------------ the hero scene
# The bike is parked at an angle to the kerb of a coast road at dusk. The road runs along X; the
# sea is on -Y, beyond a low wall and rail with warm street lamps; the sun has just set down the road.

lin = lambda h: tuple(((int(h[i : i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))  # noqa: E731
env = lambda k, d: float(os.environ.get(k, d))  # noqa: E731  (tuning knobs)


def nodes_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def plane(name, x0, x1, y0, y1, z, mat):
    b = bmesh.new()
    v = [b.verts.new(p) for p in ((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z))]
    b.faces.new(v)
    me = bpy.data.meshes.new(name)
    b.to_mesh(me)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    return o


def box(name, c, size, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c)
    o = bpy.context.object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    if bevel:
        bpy.ops.object.transform_apply(scale=True)
        m = o.modifiers.new("b", "BEVEL")
        m.width = bevel
        m.segments = 3
    return o


def cylinder_world(a, b, r, mat, r2=None):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


def simple(name, col, rough, metal=0.0, emit=None, strength=0.0):
    m, nt, p = nodes_mat(name)
    p.inputs["Base Color"].default_value = (*col, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = strength
    return m


def asphalt():
    m, nt, p = nodes_mat("asphalt")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    # damp patches: lower roughness where the noise is high, so lamps and sky reflect in streaks
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 0.35
    n.inputs["Detail"].default_value = 6
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.42
    ramp.inputs["From Max"].default_value = 0.62
    ramp.inputs["To Min"].default_value = 0.62
    ramp.inputs["To Max"].default_value = 0.22
    nt.links.new(n.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], p.inputs["Roughness"])
    # aggregate: fine voronoi bump and a little colour variation
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 260
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    fine = nt.nodes.new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = 90
    fine.inputs["Detail"].default_value = 10
    nt.links.new(tc.outputs["Object"], fine.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], p.inputs["Normal"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*lin("2A2B2E"), 1)
    mix.inputs["B"].default_value = (*lin("3A3B3F"), 1)
    nt.links.new(fine.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    return m


def concrete(name, col, scale=18):
    m, nt, p = nodes_mat(name)
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = 8
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*[c * 0.8 for c in col], 1)
    mix.inputs["B"].default_value = (*col, 1)
    nt.links.new(n.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.85
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.2
    nt.links.new(n.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m


def water():
    m, nt, p = nodes_mat("sea")
    p.inputs["Base Color"].default_value = (*lin("0A0F18"), 1)
    p.inputs["Roughness"].default_value = 0.06
    p.inputs["IOR"].default_value = 1.33
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.25, 1.0, 1.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    w = nt.nodes.new("ShaderNodeTexNoise")
    w.inputs["Scale"].default_value = 1.6
    w.inputs["Detail"].default_value = 12
    w.inputs["Roughness"].default_value = 0.6
    nt.links.new(mp.outputs["Vector"], w.inputs["Vector"])
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.3
    b.inputs["Distance"].default_value = 0.05
    nt.links.new(w.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m


def sky():
    w = bpy.data.worlds.new("dusk")
    w.use_nodes = True
    nt = w.node_tree
    sk = nt.nodes.new("ShaderNodeTexSky")
    sk.sky_type = "MULTIPLE_SCATTERING"
    sk.sun_elevation = math.radians(env("SUN_EL", "-1.0"))
    sk.sun_rotation = math.radians(env("SUN_AZ", "295"))
    sk.sun_disc = False
    sk.air_density = 1.4
    sk.aerosol_density = 3.0
    bg = nt.nodes["Background"]
    bg.inputs["Strength"].default_value = env("SKY", "0.35")
    nt.links.new(sk.outputs["Color"], bg.inputs["Color"])
    scene.world = w


def far_shore(mat_hill, mat_dot, mat_flood):
    """Low hills across the bay with town lights and a few distant floodlights (the only football nod)."""
    b = bmesh.new()
    d = 900.0
    cx, cy = -d * 0.72, -d * 0.69
    tx, ty = 0.69, -0.72  # along the shore
    prev = None
    for i in range(121):
        s = -700 + i * 1400 / 120
        h = 18 + 14 * math.sin(s * 0.011) + 8 * math.sin(s * 0.031 + 1.3) + 4 * math.sin(s * 0.07)
        top = b.verts.new((cx + tx * s, cy + ty * s, h - 2))
        bot = b.verts.new((cx + tx * s, cy + ty * s, -3))
        if prev:
            b.faces.new((prev[1], bot, top, prev[0]))
        prev = (top, bot)
    me = bpy.data.meshes.new("shore")
    b.to_mesh(me)
    o = bpy.data.objects.new("shore", me)
    scene.collection.objects.link(o)
    o.data.materials.append(mat_hill)
    for i in range(70):  # town lights near the waterline, deterministic scatter
        s = -520 + ((i * 131) % 1040)
        h = 0.5 + ((i * 37) % 11) * 0.5
        c = (cx + tx * s + 8, cy + ty * s + 8, h)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.35 + (i % 3) * 0.15, location=c, segments=8, ring_count=6)
        bpy.context.object.data.materials.append(mat_dot)
    for j, s in enumerate((18, 40, 92, 114)):  # four floodlight heads, nothing else
        c = (cx + tx * s + 10, cy + ty * s + 10, 62 + (j % 2) * 3)
        bpy.ops.mesh.primitive_cube_add(size=1, location=c)
        f = bpy.context.object
        f.scale = (2.2, 2.2, 1.4)
        cylinder_world((c[0], c[1], 0), (c[0], c[1], c[2] - 1), 0.5, mat_hill)
        f.data.materials.append(mat_flood)


def street_lamp(x, y, mat_pole, mat_head, energy, facing=1):
    h = 6.2
    cylinder_world((x, y, 0), (x, y, h), 0.07, mat_pole, r2=0.05)
    cylinder_world((x, y, h), (x, y + facing * 1.1, h + 0.25), 0.035, mat_pole)
    head = (x, y + facing * 1.25, h + 0.2)
    box("lamp_head", head, (0.55, 0.28, 0.12), mat_pole, 0.02)
    plane("lamp_glow", head[0] - 0.24, head[0] + 0.24, head[1] - 0.11, head[1] + 0.11, head[2] - 0.065, mat_head).rotation_euler = (math.pi, 0, 0)
    l = bpy.data.lights.new("street", "SPOT")
    l.energy = energy
    l.color = lin("FFC98A")
    l.spot_size = math.radians(130)
    l.spot_blend = 0.9
    l.shadow_soft_size = 0.25
    o = bpy.data.objects.new("street", l)
    scene.collection.objects.link(o)
    o.location = (head[0], head[1], head[2] - 0.1)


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
    "wide": ((2.62, 1.92, 0.8), (-0.02, -0.04, 0.61), 31.4, 4.0),
    # the empty road as a 360 image, for the live scene (centre of the image looks along +X)
    "pano": ((0.0, 0.0, 0.7), (1.0, 0.0, 0.7), 30, 2.8),
    "tall": ((3.0, 2.3, 0.86), (0.0, 0.0, 0.62), 50.1, 4.0),
}

if mode in VIEWS:
    loc, tgt, lens, fstop = VIEWS[mode]
    sky()
    road_w0, road_w1 = -6.4, 1.1  # road between the sea wall side (-Y) and the kerb (+Y)
    plane("road", -400, 60, road_w0, road_w1, 0, asphalt())
    m_paint = simple("road_paint", lin("D8D4C8"), 0.55)
    for x in range(-400, 60, 9):
        plane("dash", x, x + 4.5, -2.72, -2.58, 0.002, m_paint)
    plane("edge_line", -400, 60, 0.82, 0.94, 0.002, m_paint)
    plane("edge_line2", -400, 60, -6.2, -6.08, 0.002, m_paint)
    m_conc = concrete("kerb", lin("8A8780"))
    box("kerb", (-170, road_w1 + 0.15, 0.06), (460, 0.3, 0.12), m_conc, 0.015)
    plane("pavement", -400, 60, road_w1 + 0.3, 12, 0.12, concrete("pavement", lin("6E6B66"), 6))
    # low sea wall with a rail
    box("sea_wall", (-170, road_w0 - 0.35, 0.16), (460, 0.5, 0.32), m_conc, 0.02)
    m_rail = simple("rail", lin("2A2C30"), 0.35, 0.8)
    box("rail_top", (-170, road_w0 - 0.35, 1.05), (460, 0.05, 0.05), m_rail)
    box("rail_mid", (-170, road_w0 - 0.35, 0.68), (460, 0.03, 0.03), m_rail)
    for x in range(-400, 60, 3):
        box("rail_post", (x, road_w0 - 0.35, 0.68), (0.04, 0.04, 0.74), m_rail)
    plane("sea", -2000, 400, -2000, road_w0 - 0.6, -1.4, water())
    far_shore(simple("hills", lin("0C0E16"), 0.9), simple("town", lin("FFD8A0"), 0.5, emit=lin("FFC680"), strength=6), simple("flood", lin("FFFFFF"), 0.5, emit=lin("EEF2FF"), strength=260))
    m_pole = simple("pole", lin("1C1D21"), 0.4, 0.7)
    m_head = simple("lamp_glow", lin("FFE6C0"), 0.4, emit=lin("FFD9A6"), strength=60)
    for i, x in enumerate(range(-38, -400, -24)):
        street_lamp(x, road_w0 - 0.35, m_pole, m_head, 1400 if i < 6 else 900, facing=1)

    # the bike's headlamp: a warm-white spot, aimed down the road a few metres ahead
    hl = bpy.data.lights.new("headlamp", "SPOT")
    hl.energy = env("HEADLAMP", "260")
    hl.color = lin("FFF1DC")
    hl.spot_size = math.radians(52)
    hl.spot_blend = 0.55
    hl.shadow_soft_size = 0.05
    ho = bpy.data.objects.new("headlamp", hl)
    scene.collection.objects.link(ho)
    ho.location = rig.matrix_world @ (bike.LAMP + Vector((0.09, 0, 0)))
    aim = park.matrix_world @ Vector((5.0, 0.3, 0.0)) - ho.location
    ho.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()

    # cool fill from the camera side, warm rim from behind, big soft top light for the tank and seat
    area("fill", (3.5, 6.0, 2.2), (0, 0, 0.6), 4.0, env("FILL", "190"), lin("9FB4E8"))
    area("rim", (-3.2, -3.0, 3.0), (0, 0, 0.7), 1.5, env("RIM", "130"), lin("E8DCCB"))
    area("top", (0.3, 0.6, 3.2), (0, 0, 0.6), 3.0, env("TOP", "230"), lin("D6DEF5"))

    c = cam(loc, tgt, lens)
    c.data.dof.use_dof = mode != "pano"
    c.data.dof.focus_distance = (Vector(loc) - Vector((0.1, 0.0, 0.7))).length
    c.data.dof.aperture_fstop = fstop
    scene.view_settings.exposure = env("EXPOSURE", "0")
    scene.cycles.use_light_tree = True
    if mode == "pano":
        c.data.type = "PANO"
        c.data.panorama_type = "EQUIRECTANGULAR"
        for o in bike_coll.objects:
            o.hide_render = True
        for o in scene.objects:
            if o.type == "LIGHT":
                o.visible_camera = False
    # where the engine's fins land in the frame (for the page's "Single cyl / 350" label)
    from bpy_extras.object_utils import world_to_camera_view

    bpy.context.view_layer.update()
    p = world_to_camera_view(scene, c, rig.matrix_world @ Vector((0.13, 0.11, 0.56)))
    print(f"ANCHOR left={p.x * 100:.1f}% top={(1 - p.y) * 100:.1f}%")
    q = world_to_camera_view(scene, c, rig.matrix_world @ (bike.LAMP + Vector((0.06, 0, 0))))
    print(f"LAMP left={q.x * 100:.1f}% top={(1 - q.y) * 100:.1f}%")
    if os.environ.get("NORENDER"):
        sys.exit(0)
    scene.render.image_settings.quality = 88
    finish()
