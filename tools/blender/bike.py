"""The hero bike, modelled in Blender from reference photos of Aadvik's motorcycle.

A matte black retro single-cylinder bobber: white-wall tyres on wire-spoked rims, discs front and
rear, a floating solo seat, a bobbed rear mudguard, high bars with round mirrors, a cowled
headlamp, silver cylinder fins, a long low black exhaust. Stylised from the photos, not a replica:
no badges, emblems, tank graphics, script or lettering anywhere.

Units are metres. +X is forward, +Z is up, +Y is the bike's left. The ground is z = 0.
Run through tools/blender/render.py (needs the `bpy` module; not part of the website build).
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---------------------------------------------------------------- materials

_MATS = {}


def material(name, base, rough=0.5, metal=0.0, coat=0.0, emit=None, strength=0.0, bump=None, alpha=1.0, transmission=0.0):
    if name in _MATS:
        return _MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*base, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.35
    if transmission:
        p.inputs["Transmission Weight"].default_value = transmission
        p.inputs["IOR"].default_value = 1.45
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = strength
    if bump:
        # fine surface grain (rubber, leather, cast metal) so nothing looks like plastic
        scale, amount = bump
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 8
        b = nt.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = amount
        b.inputs["Distance"].default_value = 0.002
        nt.links.new(n.outputs["Fac"], b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    _MATS[name] = m
    return m


def mats():
    lin = lambda h: tuple(((int(h[i : i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))  # noqa: E731
    return {
        "paint": material("matte_black", lin("141416"), rough=0.48, coat=0.08, bump=(900, 0.02)),
        "frame": material("satin_black", lin("121214"), rough=0.4, metal=0.3),
        "black_metal": material("black_metal", lin("1A1A1D"), rough=0.32, metal=0.9),
        "chrome": material("chrome", lin("F2F2F2"), rough=0.04, metal=1.0),
        "fins": material("brushed_alloy", lin("8C9096"), rough=0.34, metal=1.0, bump=(300, 0.04)),
        "cast": material("cast_black", lin("19191B"), rough=0.5, metal=0.6, bump=(500, 0.05)),
        "rubber": material("rubber", lin("101011"), rough=0.86, bump=(220, 0.12)),
        "whitewall": material("whitewall", lin("E9E6DE"), rough=0.6),
        "leather": material("leather", lin("19171A"), rough=0.55, bump=(140, 0.2)),
        "disc": material("brake_disc", lin("6E7176"), rough=0.22, metal=1.0, bump=(700, 0.08)),
        "lens": material("lamp_lens", lin("FFF6E6"), rough=0.02, emit=lin("FFF0D6"), strength=45.0),
        "glass": material("lamp_glass", lin("FFFFFF"), rough=0.02, transmission=1.0),
        "tail": material("tail_lens", lin("7A0A06"), rough=0.15, emit=lin("FF2010"), strength=1.5),
        "amber": material("amber_lens", lin("C26A12"), rough=0.15),
        "mirror": material("mirror", lin("DDE2E8"), rough=0.0, metal=1.0),
        "dial": material("dial", lin("1B1B1E"), rough=0.3),
    }


# ---------------------------------------------------------------- helpers

COLL = None


def link(obj, mat=None, smooth=True):
    COLL.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def mesh_from_bm(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return bpy.data.objects.new(name, me)


def cylinder(name, a, b, r, mat, segs=24, r2=None, cap=True, bevel=0.0):
    """A cylinder (or cone) from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    obj = mesh_from_bm(name, bm)
    obj.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    link(obj, mat)
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj


def tube(name, pts, r, mat, taper=None, res=24):
    """A smooth bent tube through points (a bevelled curve)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
        if taper:
            sp.points[i].radius = taper[i]
    sp.use_endpoint_u = True
    sp.order_u = 3
    sp.resolution_u = res
    obj = bpy.data.objects.new(name, cu)
    link(obj, mat, smooth=False)
    return obj


def lathe(name, profile, mat, segs=64, axis="X", center=(0, 0, 0), angle=2 * math.pi, start=0.0, solid=0.0):
    """Spin a profile [(along_axis, radius), ...] around an axis through center."""
    bm = bmesh.new()
    verts = [bm.verts.new((x, 0, r)) for x, r in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.rotate(bm, verts=verts, cent=(0, 0, 0), matrix=Matrix.Rotation(start, 3, "X"))
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(1, 0, 0), angle=angle, steps=segs, use_duplicate=False)
    if angle >= 2 * math.pi - 1e-6:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    obj = mesh_from_bm(name, bm)
    rot = {"X": Matrix(), "Y": Matrix.Rotation(math.pi / 2, 4, "Z"), "Z": Matrix.Rotation(-math.pi / 2, 4, "Y")}[axis]
    obj.matrix_world = Matrix.Translation(center) @ rot
    link(obj, mat)
    if solid:
        m = obj.modifiers.new("solid", "SOLIDIFY")
        m.thickness = solid
        m.offset = 0
    return obj


def shaped(name, center, length, profile, mat, subdiv=2, flat_bottom=0.6, tilt=0.0):
    """A sphere pushed into a teardrop or saddle: profile(t) -> (half width, half height, z offset),
    t from 0 at the front to 1 at the rear."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        t = (1 - x) / 2  # +x is the front
        w, h, dz = profile(t)
        if z < 0:
            z *= flat_bottom
        v.co = Vector((x * length / 2, y * w, z * h + dz))
    obj = mesh_from_bm(name, bm)
    obj.matrix_world = Matrix.Translation(center) @ Matrix.Rotation(tilt, 4, "Y")
    link(obj, mat)
    if subdiv:
        m = obj.modifiers.new("subd", "SUBSURF")
        m.levels = subdiv
        m.render_levels = subdiv
    return obj


def rounded_box(name, center, size, mat, bevel=0.02, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    obj = mesh_from_bm(name, bm)
    obj.matrix_world = Matrix.Translation(center) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
    link(obj, mat)
    m = obj.modifiers.new("bevel", "BEVEL")
    m.width = bevel
    m.segments = 4
    return obj


def coil(name, a, b, r, turns, wire, mat):
    a, b = Vector(a), Vector(b)
    n = turns * 24
    pts = [(math.cos(i / n * turns * 2 * math.pi) * r, math.sin(i / n * turns * 2 * math.pi) * r, i / n * (b - a).length) for i in range(n + 1)]
    obj = tube(name, pts, wire, mat, res=4)
    obj.matrix_world = Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    return obj


# ---------------------------------------------------------------- the bike
# Layout measured off the side reference photo, scaled by the front wheel diameter (0.66 m).

FRONT_AXLE = Vector((0.74, 0, 0.331))
REAR_AXLE = Vector((-0.74, 0, 0.329))
CLAMP = Vector((0.5, 0, 1.0))  # top yoke
LAMP = Vector((0.63, 0, 0.93))


def arc_point(axle, r, th, y):
    return Vector((axle.x + math.cos(th) * r, y, axle.z + math.sin(th) * r))


def wheel(name, axle, rim_r, tyre_h, tyre_w, M, disc_side=1, disc_r=0.14, hub_r=0.06):
    """Tyre with a white wall, black rim, 40 crossed spokes, hub and a brake disc."""
    ax, az = axle.x, axle.z
    prof = []
    n = 28
    for i in range(n + 1):
        a = -math.pi * 0.62 + i / n * math.pi * 1.24
        rr = rim_r + tyre_h * 0.5 + math.cos(a) * tyre_h * 0.52
        prof.append((math.sin(a) * tyre_w * 0.5, rr))
    bm = bmesh.new()
    verts = [bm.verts.new((y, 0, r)) for y, r in prof]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(1, 0, 0), angle=2 * math.pi, steps=128)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    obj = mesh_from_bm(name + "_tyre", bm)
    obj.matrix_world = Matrix.Translation((ax, 0, az)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
    link(obj, M["rubber"])
    obj.data.materials.append(M["whitewall"])
    for poly in obj.data.polygons:  # the white wall band on both sidewalls
        c = poly.center
        rad = math.hypot(c.y, c.z)
        if abs(c.x) > tyre_w * 0.28 and rim_r + tyre_h * 0.1 < rad < rim_r + tyre_h * 0.6:
            poly.material_index = 1
    lathe(name + "_rim", [(-0.028, rim_r - 0.014), (-0.027, rim_r + 0.008), (-0.012, rim_r - 0.002), (0.012, rim_r - 0.002), (0.027, rim_r + 0.008), (0.028, rim_r - 0.014)], M["black_metal"], segs=128, axis="Y", center=(ax, 0, az))
    lathe(name + "_hub", [(-0.065, 0.012), (-0.065, hub_r * 0.85), (-0.05, hub_r), (0.05, hub_r), (0.065, hub_r * 0.85), (0.065, 0.012)], M["cast"], segs=48, axis="Y", center=(ax, 0, az))
    cylinder(name + "_axle", (ax, -0.1, az), (ax, 0.1, az), 0.012, M["chrome"], segs=16)
    for i in range(40):
        side = 1 if i % 2 else -1
        a = i / 40 * 2 * math.pi
        a2 = a + (0.3 if (i // 2) % 2 else -0.3)
        hub = Vector((ax + math.cos(a) * hub_r * 0.9, side * 0.05, az + math.sin(a) * hub_r * 0.9))
        rim = Vector((ax + math.cos(a2) * (rim_r - 0.012), side * 0.01, az + math.sin(a2) * (rim_r - 0.012)))
        cylinder(f"{name}_spoke{i}", hub, rim, 0.0028, M["chrome"], segs=6, cap=False)
    y = disc_side * 0.078
    lathe(name + "_disc", [(-0.0025, disc_r * 0.8), (-0.0025, disc_r), (0.0025, disc_r), (0.0025, disc_r * 0.8)], M["disc"], segs=96, axis="Y", center=(ax, y, az))
    lathe(name + "_carrier", [(-0.004, hub_r * 0.8), (-0.004, hub_r * 1.25), (0.004, hub_r * 1.25), (0.004, hub_r * 0.8)], M["black_metal"], segs=40, axis="Y", center=(ax, y, az))
    for k in range(5):  # carrier arms
        a = k / 5 * 2 * math.pi + 0.3
        cylinder(f"{name}_arm{k}", (ax + math.cos(a) * hub_r * 1.1, y, az + math.sin(a) * hub_r * 1.1), (ax + math.cos(a) * disc_r * 0.82, y, az + math.sin(a) * disc_r * 0.82), 0.007, M["black_metal"], segs=8)


def fender(name, axle, r, width, a0, a1, M, depth=0.035, n=64):
    """A mudguard shell: an arched cross-section swept round the axle from angle a0 to a1 (0 = forward)."""
    bm = bmesh.new()
    m = 14
    grid = []
    for i in range(n + 1):
        th = a0 + (a1 - a0) * i / n
        row = []
        for j in range(m + 1):
            s = -1 + 2 * j / m
            rr = r + depth * (1 - s * s)
            row.append(bm.verts.new(arc_point(axle, rr, th, s * width / 2)))
        grid.append(row)
    for i in range(n):
        for j in range(m):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    obj = mesh_from_bm(name, bm)
    link(obj, M["paint"])
    mod = obj.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = 0.004
    mod = obj.modifiers.new("subd", "SUBSURF")
    mod.levels = mod.render_levels = 1
    return obj


def build(collection):
    global COLL
    COLL = collection
    M = mats()
    D = math.radians

    # wheels: 19" front, 18" rear, white walls
    wheel("front", FRONT_AXLE, 0.241, 0.09, 0.115, M, disc_side=1, disc_r=0.15)
    wheel("rear", REAR_AXLE, 0.229, 0.1, 0.155, M, disc_side=-1, disc_r=0.125, hub_r=0.07)

    # mudguards: short front, bobbed rear
    fender("front_guard", FRONT_AXLE, 0.355, 0.15, D(18), D(150), M, depth=0.04)
    fender("rear_guard", REAR_AXLE, 0.355, 0.2, D(50), D(196), M, depth=0.05)
    for s in (1, -1):
        y = s * 0.072
        cylinder(f"fstay_a{s}", FRONT_AXLE + Vector((0, y, 0)), arc_point(FRONT_AXLE, 0.36, D(40), y), 0.006, M["frame"], segs=10)
        cylinder(f"fstay_b{s}", FRONT_AXLE + Vector((0, y, 0)), arc_point(FRONT_AXLE, 0.36, D(128), y), 0.006, M["frame"], segs=10)
        cylinder(f"rstay{s}", REAR_AXLE + Vector((0, s * 0.1, 0)), arc_point(REAR_AXLE, 0.37, D(150), s * 0.085), 0.008, M["frame"], segs=10)

    # front fork: black covers, chrome stanchions, black sliders
    for s in (1, -1):
        off = Vector((0, s * 0.092, 0))
        top = CLAMP + off + Vector((-0.004, 0, 0.03))
        bot = FRONT_AXLE + off
        d = bot - top
        cylinder(f"fork_cover{s}", top, top + d * 0.4, 0.046, M["paint"], segs=32, bevel=0.003)
        cylinder(f"fork_tube{s}", top + d * 0.38, top + d * 0.62, 0.028, M["chrome"], segs=32)
        cylinder(f"fork_slider{s}", top + d * 0.62, bot + Vector((0.004, 0, -0.03)), 0.04, M["black_metal"], segs=32, bevel=0.004)
    fdir = (FRONT_AXLE - CLAMP).normalized()
    rake = math.atan2(fdir.x, -fdir.z)
    rounded_box("top_clamp", CLAMP + Vector((0, 0, 0.015)), (0.09, 0.25, 0.03), M["black_metal"], 0.01, rot=(0, -rake, 0))
    rounded_box("low_clamp", CLAMP + fdir * 0.2, (0.085, 0.25, 0.04), M["black_metal"], 0.012, rot=(0, -rake, 0))
    cylinder("head_tube", CLAMP + Vector((-0.04, 0, -0.01)), CLAMP + fdir * 0.22 + Vector((-0.04, 0, 0)), 0.03, M["frame"])
    rounded_box("front_caliper", arc_point(FRONT_AXLE, 0.12, D(115), 0.085), (0.06, 0.04, 0.1), M["black_metal"], 0.012, rot=(0, D(25), 0))

    # headlamp: black bucket, upper cowl, chrome bezel, glass over a hot lens
    lathe("lamp_bucket", [(-0.11, 0.0230), (-0.1, 0.0690), (-0.07, 0.0978), (-0.02, 0.1092), (0.03, 0.1115)], M["paint"], segs=64, axis="X", center=LAMP)
    lathe("lamp_bezel", [(0.025, 0.1081), (0.04, 0.1162), (0.052, 0.1127), (0.056, 0.0989)], M["chrome"], segs=64, axis="X", center=LAMP)
    lathe("lamp_lens", [(0.02, 0.0000), (0.03, 0.0517), (0.04, 0.0920), (0.045, 0.0989)], M["lens"], segs=64, axis="X", center=LAMP)
    lathe("lamp_glass", [(0.06, 0.0000), (0.058, 0.0575), (0.052, 0.0989)], M["glass"], segs=64, axis="X", center=LAMP)
    lathe("lamp_cowl", [(-0.1, 0.1265), (-0.02, 0.1357), (0.05, 0.1334), (0.075, 0.1242)], M["paint"], segs=40, axis="X", center=LAMP, angle=math.pi * 1.1, start=-math.pi * 0.55, solid=0.005)
    for s in (1, -1):  # lamp ears and round indicators
        cylinder(f"lamp_ear{s}", LAMP + Vector((-0.05, s * 0.09, 0)), CLAMP + fdir * 0.12 + Vector((0, s * 0.092, 0)), 0.009, M["black_metal"], segs=10)
        cylinder(f"ind_stalk{s}", LAMP + Vector((-0.06, s * 0.1, -0.05)), LAMP + Vector((-0.05, s * 0.2, -0.05)), 0.007, M["black_metal"], segs=10)
        c = LAMP + Vector((-0.04, s * 0.205, -0.05))
        lathe(f"ind{s}", [(-0.03, 0.0), (-0.025, 0.02), (0.005, 0.024), (0.012, 0.0)], M["black_metal"], segs=24, axis="X", center=c)
        lathe(f"ind_lens{s}", [(0.01, 0.02), (0.022, 0.012), (0.026, 0.0)], M["amber"], segs=24, axis="X", center=c)
    sp = CLAMP + Vector((0.035, 0, 0.065))
    lathe("speedo", [(-0.025, 0.0), (-0.025, 0.042), (0.018, 0.047), (0.022, 0.043)], M["black_metal"], segs=40, axis="Z", center=sp)
    lathe("speedo_face", [(0.0225, 0.0), (0.0225, 0.04)], M["dial"], segs=40, axis="Z", center=sp)

    # high bars on short risers, black grips, round chrome mirrors on tall stalks
    for s in (1, -1):
        cylinder(f"riser{s}", CLAMP + Vector((-0.02, s * 0.05, 0.02)), CLAMP + Vector((-0.035, s * 0.05, 0.1)), 0.015, M["chrome"], segs=16)
    bar = [(0.22, 0.37, 1.235), (0.28, 0.31, 1.245), (0.36, 0.24, 1.22), (0.44, 0.15, 1.13), (0.465, 0.05, 1.1), (0.465, -0.05, 1.1), (0.44, -0.15, 1.13), (0.36, -0.24, 1.22), (0.28, -0.31, 1.245), (0.22, -0.37, 1.235)]
    tube("handlebar", bar, 0.015, M["chrome"])
    for s in (1, -1):
        cylinder(f"grip{s}", (0.255, s * 0.34, 1.24), (0.175, s * 0.455, 1.225), 0.0175, M["rubber"], segs=24, bevel=0.004)
        rounded_box(f"switch{s}", (0.27, s * 0.315, 1.245), (0.045, 0.04, 0.04), M["black_metal"], 0.01)
        tube(f"lever{s}", [(0.29, s * 0.31, 1.25), (0.25, s * 0.38, 1.25), (0.2, s * 0.43, 1.235)], 0.005, M["black_metal"])
        cylinder(f"mirror_stalk{s}", (0.29, s * 0.3, 1.265), (0.28, s * 0.34, 1.34), 0.008, M["chrome"], segs=10)
        c = Vector((0.275, s * 0.35, 1.385))
        lathe(f"mirror{s}", [(-0.02, 0.0), (-0.02, 0.055), (-0.006, 0.064), (0.004, 0.06)], M["chrome"], segs=40, axis="X", center=c)
        lathe(f"mirror_glass{s}", [(-0.0205, 0.0), (-0.0205, 0.056)], M["mirror"], segs=40, axis="X", center=c)

    # control cables and brake line, drooping from the bars
    for name_, a_, b_ in (("cable_clutch", (0.44, 0.1, 1.12), (0.42, 0.04, 0.86)), ("cable_throttle", (0.44, -0.1, 1.12), (0.42, -0.04, 0.86)), ("brake_line", (0.45, 0.12, 1.11), CLAMP + Vector((0.02, 0.1, -0.25)))):
        a_, b_ = Vector(a_), Vector(b_)
        mid = (a_ + b_) / 2 + Vector((0.03, 0, 0))
        tube(name_, [a_, a_ + Vector((0.02, 0, -0.04)), mid, b_], 0.006, M["rubber"])

    # frame (satin black)
    tube("backbone", [(0.46, 0, 0.93), (0.25, 0, 0.84), (-0.05, 0, 0.78), (-0.17, 0, 0.72), (-0.24, 0, 0.5), (-0.25, 0, 0.38)], 0.03, M["frame"])
    for s in (1, -1):
        y = s * 0.07
        tube(f"downtube{s}", [(0.45, 0, 0.8), (0.42, y * 0.6, 0.6), (0.38, y, 0.3), (0.3, y, 0.15), (0.0, y, 0.13), (-0.2, y, 0.16), (-0.25, y, 0.3), (-0.24, y, 0.5), (-0.17, y * 0.5, 0.72)], 0.024, M["frame"])
        tube(f"rail{s}", [(-0.12, s * 0.05, 0.75), (-0.4, s * 0.1, 0.71), (-0.6, s * 0.11, 0.67), (-0.78, s * 0.1, 0.62)], 0.02, M["frame"])
        tube(f"strut{s}", [(-0.24, s * 0.08, 0.42), (-0.45, s * 0.1, 0.55), (-0.62, s * 0.11, 0.66)], 0.019, M["frame"])
        cylinder(f"swingarm{s}", (-0.25, s * 0.105, 0.36), REAR_AXLE + Vector((0, s * 0.105, 0)), 0.028, M["frame"], segs=20, bevel=0.003)
        lo = REAR_AXLE + Vector((0.05, s * 0.118, 0.05))
        hi = Vector((-0.6, s * 0.118, 0.7))
        cylinder(f"shock_rod{s}", lo, hi, 0.009, M["chrome"], segs=12)
        cylinder(f"shock_body{s}", lo, lo + (hi - lo) * 0.45, 0.025, M["black_metal"], segs=20)
        coil(f"shock_spring{s}", lo + (hi - lo) * 0.1, lo + (hi - lo) * 0.85, 0.038, 10, 0.0075, M["black_metal"])
        cylinder(f"shock_top{s}", lo + (hi - lo) * 0.85, hi, 0.032, M["black_metal"], segs=20, bevel=0.004)
    cylinder("pivot", (-0.25, 0.13, 0.36), (-0.25, -0.13, 0.36), 0.019, M["chrome"], segs=16)

    # engine: black crankcase and gearbox, round side covers, alloy-edged square fins, black head
    rounded_box("crankcase", (0.05, 0, 0.33), (0.46, 0.25, 0.3), M["cast"], 0.1)
    rounded_box("gearbox", (-0.15, 0, 0.36), (0.24, 0.23, 0.28), M["cast"], 0.07)
    rounded_box("sump", (0.08, 0, 0.21), (0.26, 0.16, 0.06), M["cast"], 0.025)
    # pebble-shaped engine side covers, as on the real engine (plain, no lettering)
    shaped("primary_cover", (-0.04, 0.1, 0.31), 0.5, lambda t: (0.04, 0.125 * (0.72 + 0.28 * math.sin(t * math.pi)), 0.01 * math.cos(t * math.pi)), M["cast"], subdiv=2, flat_bottom=1.0)
    lathe("clutch_boss", [(0.0, 0.0), (0.0, 0.055), (0.01, 0.05), (0.014, 0.0)], M["cast"], segs=40, axis="Y", center=(-0.08, 0.13, 0.31))
    shaped("timing_cover", (0.1, -0.1, 0.33), 0.36, lambda t: (0.035, 0.11 * (0.75 + 0.25 * math.sin(t * math.pi)), 0), M["cast"], subdiv=2, flat_bottom=1.0)
    tilt = D(10)
    up = Vector((math.sin(tilt), 0, math.cos(tilt)))
    base = Vector((0.1, 0, 0.45))
    cylinder("barrel", base, base + up * 0.22, 0.066, M["cast"], segs=32)
    for i in range(9):
        c = base + up * (0.02 + i * 0.022)
        rounded_box(f"fin{i}", c, (0.24 - i * 0.003, 0.24, 0.009), M["fins"], 0.003, rot=(0, tilt, 0))
    head = base + up * 0.255
    rounded_box("head", head, (0.23, 0.22, 0.08), M["cast"], 0.02, rot=(0, tilt, 0))
    for i in range(3):
        rounded_box(f"head_fin{i}", head + up * (-0.02 + i * 0.02), (0.24, 0.23, 0.007), M["fins"], 0.0025, rot=(0, tilt, 0))
    rounded_box("rocker", head + up * 0.05, (0.13, 0.12, 0.04), M["cast"], 0.018, rot=(0, tilt, 0))
    cylinder("plug_lead", head + Vector((-0.02, 0.06, 0.0)), (-0.05, 0.1, 0.74), 0.006, M["rubber"], segs=8)
    tube("throttle_body", [(-0.0, 0.03, 0.63), (-0.07, 0.05, 0.62), (-0.14, 0.07, 0.62)], 0.022, M["black_metal"])

    # round air box cover (left), teardrop tool box under the seat, matching right panel
    c = Vector((-0.24, 0.105, 0.6))
    lathe("airbox_cover", [(-0.03, 0.0), (-0.03, 0.105), (-0.006, 0.112), (0.012, 0.104), (0.022, 0.06), (0.024, 0.0)], M["paint"], segs=64, axis="Y", center=c)
    shaped("tool_box", (-0.42, 0.11, 0.5), 0.3, lambda t: (0.04, 0.11 * (0.6 + 0.4 * math.sin(t * math.pi)), 0), M["paint"], subdiv=2, flat_bottom=1.0)
    rounded_box("battery_box", (-0.36, -0.1, 0.56), (0.3, 0.07, 0.24), M["paint"], 0.05)
    # the solid block under the seat (air box and battery tray), so the frame never reads as open wire
    rounded_box("under_seat", (-0.3, 0, 0.58), (0.36, 0.19, 0.28), M["paint"], 0.06)

    # exhaust (right): header from the head, down and back; long low black silencer
    port = head + Vector((0.07, -0.05, -0.04))
    tube("header", [port, port + Vector((0.08, -0.06, -0.04)), (0.29, -0.13, 0.46), (0.3, -0.16, 0.3), (0.2, -0.17, 0.2), (-0.05, -0.175, 0.19), (-0.32, -0.175, 0.24)], 0.026, M["black_metal"])
    cylinder("silencer", (-0.3, -0.175, 0.235), (-1.0, -0.175, 0.315), 0.052, M["black_metal"], segs=40, r2=0.056, bevel=0.006)
    lathe("silencer_tip", [(-0.004, 0.0), (-0.004, 0.04), (0.004, 0.044), (0.006, 0.0)], M["black_metal"], segs=40, axis="X", center=(-1.004, -0.175, 0.316))
    cylinder("heat_shield", (-0.02, -0.2, 0.21), (-0.24, -0.2, 0.235), 0.026, M["black_metal"], segs=24)

    # fuel tank: plain teardrop (no graphics), filler cap
    shaped("tank", (0.16, 0, 0.79), 0.68, lambda t: (0.175 * (1 - 0.38 * t * t) * (0.86 + 0.14 * math.sin(min(1, t * 2.2) * math.pi / 2)), 0.15 * (1 - 0.18 * t), -0.012 * t), M["paint"], subdiv=2, flat_bottom=0.9, tilt=D(5))
    lathe("filler_cap", [(-0.012, 0.0), (-0.012, 0.034), (0.0, 0.037), (0.008, 0.03), (0.01, 0.0)], M["black_metal"], segs=40, axis="Z", center=(0.3, 0, 0.93))
    rounded_box("tank_tunnel", (0.16, 0, 0.72), (0.5, 0.1, 0.06), M["paint"], 0.025, rot=(0, D(5), 0))

    # floating solo seat on springs
    shaped("seat", (-0.36, 0, 0.805), 0.44, lambda t: (0.065 + 0.12 * math.sin(min(1, t * 1.25) * math.pi / 2), 0.045 + 0.02 * t - 0.012 * math.sin(t * math.pi), 0.016 * t * t), M["leather"], subdiv=2, flat_bottom=0.5, tilt=D(-3))
    shaped("seat_pan", (-0.36, 0, 0.778), 0.42, lambda t: (0.052 + 0.1 * math.sin(min(1, t * 1.25) * math.pi / 2), 0.01, 0), M["black_metal"], subdiv=1, flat_bottom=1.0, tilt=D(-3))
    for s in (1, -1):
        coil(f"seat_spring{s}", (-0.5, s * 0.075, 0.665), (-0.5, s * 0.075, 0.77), 0.022, 6, 0.0045, M["chrome"])

    # tail lamp on the guard
    lamp_r = arc_point(REAR_AXLE, 0.4, D(152), 0)
    cylinder("tail_bracket", arc_point(REAR_AXLE, 0.36, D(152), 0), lamp_r, 0.012, M["black_metal"], segs=12)
    lathe("tail_body", [(0.02, 0.0), (0.02, 0.032), (-0.02, 0.04), (-0.03, 0.03)], M["black_metal"], segs=40, axis="X", center=lamp_r)
    lathe("tail_lens", [(-0.03, 0.0), (-0.036, 0.026), (-0.03, 0.033)], M["tail"], segs=40, axis="X", center=lamp_r)

    # pegs, pedals, chain guard, rear caliper
    for s in (1, -1):
        cylinder(f"peg{s}", (0.0, s * 0.1, 0.22), (0.0, s * 0.24, 0.22), 0.017, M["rubber"], segs=16, bevel=0.003)
    tube("gear_lever", [(-0.02, 0.13, 0.27), (0.08, 0.15, 0.24), (0.16, 0.17, 0.25)], 0.007, M["black_metal"])
    tube("brake_pedal", [(-0.02, -0.13, 0.24), (0.08, -0.15, 0.21), (0.16, -0.17, 0.2)], 0.007, M["black_metal"])
    rounded_box("chain_guard", (-0.47, -0.135, 0.37), (0.44, 0.012, 0.055), M["paint"], 0.008, rot=(0, D(-1), 0))
    rounded_box("rear_caliper", arc_point(REAR_AXLE, 0.1, D(60), -0.09), (0.055, 0.035, 0.085), M["black_metal"], 0.01, rot=(0, D(-30), 0))
    return M


def side_stand(collection, lean, M):
    """The side stand, in world space so it meets the ground under the leaning bike."""
    global COLL
    COLL = collection
    rot = Matrix.Rotation(lean, 3, "X")
    pivot = rot @ Vector((-0.06, 0.11, 0.2))
    foot = Vector((pivot.x - 0.1, pivot.y + 0.17, 0.012))
    cylinder("stand", pivot, foot, 0.012, M["frame"], segs=12)
    rounded_box("stand_foot", foot + Vector((0, 0, -0.004)), (0.06, 0.04, 0.012), M["frame"], 0.004)
