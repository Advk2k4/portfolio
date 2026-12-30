"""Aadvik's Bike Garage: the room round the hero bike.

Same units and axes as bike.py (metres, +Z up); the bike stands at the origin, nose toward the roller
door on +X. The two walls behind the bike in the opening shot are -Y (the workbench) and -X (the sign,
the tool chest, the phone). Everything within 3.4 m of the bike is clear except the tool chest, so the
page's camera can move round it.

Every object is tagged with a group (`g`): "floor", "walls", and one per thing you can click. bake.py
joins each group into one mesh and bakes the light into it.
"""

import math
import os

import bpy
import bmesh  # noqa: E402  (available once bpy is imported)
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
R = 4.2  # half the room
H = 3.2
CHEST = (-2.35, 0.0, math.radians(42))  # x, y, the way it faces
DRAWERS = [0.09, 0.09, 0.09, 0.12, 0.12, 0.16]  # heights, top to bottom: one per skill group
PHONE = (-R + 0.02, 0.62, 1.42)
SIGN = (-R + 0.06, -1.3, 2.02)
BENCH = (-1.85, -R + 0.36)  # centre
SHEETS = [(-1.02 - 0.34 * i, -R + 0.056, 1.69 + 0.012 * (i % 2)) for i in range(6)]  # job sheets, in CASE_ORDER; the page draws its own
SHEET = (0.29, 0.38)
TILT = [1.5, -1.2, 0.8, -2.0, 1.1, -0.7]  # degrees

G = "props"
COLL = None
_M = {}
lin = lambda h: tuple(((int(h[i : i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))  # noqa: E731


def mat(name, col=None, rough=0.6, metal=0.0, emit=None, strength=0.0, wear=0.0, bump=0.0, scale=6.0):
    """A paint, metal or lamp. `wear` mottles the colour so nothing looks factory fresh."""
    if name in _M:
        return _M[name]
    m = bpy.data.materials.new("garage_" + name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*lin(col), 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = (*lin(emit), 1)
        p.inputs["Emission Strength"].default_value = strength
    if wear or bump:
        pos = nt.nodes.new("ShaderNodeNewGeometry")
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 9
        n.inputs["Roughness"].default_value = 0.65
        nt.links.new(pos.outputs["Position"], n.inputs["Vector"])
        if wear:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            c = lin(col)
            mix.inputs["A"].default_value = (*[v * (1 - wear) for v in c], 1)
            mix.inputs["B"].default_value = (*[min(1, v * (1 + wear)) for v in c], 1)
            r = nt.nodes.new("ShaderNodeMapRange")
            r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.35, 0.65
            nt.links.new(n.outputs["Fac"], r.inputs["Value"])
            nt.links.new(r.outputs["Result"], mix.inputs["Factor"])
            nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
        if bump:
            b = nt.nodes.new("ShaderNodeBump")
            b.inputs["Strength"].default_value = bump
            b.inputs["Distance"].default_value = 0.01
            nt.links.new(n.outputs["Fac"], b.inputs["Height"])
            nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    _M[name] = m
    return m


def floor_mat():
    """Old sealed concrete: broad stains, fine speckle, a few saw-cut joints, oil under the engine."""
    if "floor" in _M:
        return _M["floor"]
    m = mat("floor", "6A6863", rough=0.5)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    N = nt.nodes.new
    pos = N("ShaderNodeNewGeometry")

    def noise(scale, lo, hi, a, b):
        n = N("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 10
        n.inputs["Roughness"].default_value = 0.6
        nt.links.new(pos.outputs["Position"], n.inputs["Vector"])
        r = N("ShaderNodeMapRange")
        for k, v in zip(("From Min", "From Max", "To Min", "To Max"), (lo, hi, a, b)):
            r.inputs[k].default_value = v
        nt.links.new(n.outputs["Fac"], r.inputs["Value"])
        return r.outputs["Result"]

    def mul(x, y):
        q = N("ShaderNodeMath")
        q.operation = "MULTIPLY"
        nt.links.new(x, q.inputs[0])
        nt.links.new(y, q.inputs[1])
        return q.outputs[0]

    f = mul(mul(noise(0.9, 0.35, 0.65, 0.62, 1.05), noise(5, 0.3, 0.7, 0.85, 1.08)), noise(60, 0.3, 0.7, 0.86, 1.1))
    for cx, cy, r in ((0.25, 0.1, 0.42), (-1.5, 1.5, 0.3), (1.7, -1.5, 0.5)):  # oil
        d = N("ShaderNodeVectorMath")
        d.operation = "DISTANCE"
        nt.links.new(pos.outputs["Position"], d.inputs[0])
        d.inputs[1].default_value = (cx, cy, 0)
        s = N("ShaderNodeMapRange")
        for k, v in zip(("From Min", "From Max", "To Min", "To Max"), (r * 0.45, r, 0.62, 1.0)):
            s.inputs[k].default_value = v
        s.interpolation_type = "SMOOTHSTEP"
        nt.links.new(d.outputs["Value"], s.inputs["Value"])
        f = mul(f, s.outputs["Result"])
    c = N("ShaderNodeVectorMath")
    c.operation = "SCALE"
    c.inputs[0].default_value = lin("75746F")
    nt.links.new(f, c.inputs["Scale"])
    nt.links.new(c.outputs[0], p.inputs["Base Color"])
    return m


def wall_mat():
    """Painted block wall: workshop green to chest height, a thin line, tired cream above."""
    if "wall" in _M:
        return _M["wall"]
    m = mat("wall", "CFC6B0", rough=0.75)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    N = nt.nodes.new
    uv = N("ShaderNodeUVMap")
    uv.uv_map = "metres"
    sep = N("ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs["UV"], sep.inputs[0])
    ramp = N("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0, (*lin("24493D"), 1)
    e[1].position, e[1].color = 1.22 / H, (*lin("17171A"), 1)
    x = e.new(1.255 / H)
    x.color = (*lin("BDB49E"), 1)
    div = N("ShaderNodeMath")
    div.operation = "DIVIDE"
    div.inputs[1].default_value = H
    nt.links.new(sep.outputs["Y"], div.inputs[0])
    nt.links.new(div.outputs[0], ramp.inputs["Fac"])
    grime = N("ShaderNodeTexNoise")
    grime.inputs["Scale"].default_value = 1.7
    grime.inputs["Detail"].default_value = 10
    nt.links.new(uv.outputs["UV"], grime.inputs["Vector"])
    g = N("ShaderNodeMapRange")
    for k, v in zip(("From Min", "From Max", "To Min", "To Max"), (0.3, 0.7, 0.62, 1.05)):
        g.inputs[k].default_value = v
    nt.links.new(grime.outputs["Fac"], g.inputs["Value"])
    sc = N("ShaderNodeVectorMath")
    sc.operation = "SCALE"
    nt.links.new(ramp.outputs["Color"], sc.inputs[0])
    nt.links.new(g.outputs["Result"], sc.inputs["Scale"])
    brick = N("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 1
    brick.inputs["Brick Width"].default_value = 0.4
    brick.inputs["Row Height"].default_value = 0.2
    brick.inputs["Mortar Size"].default_value = 0.006
    brick.inputs["Mortar Smooth"].default_value = 0.4
    brick.inputs["Color1"].default_value = (1, 1, 1, 1)
    brick.inputs["Color2"].default_value = (0.93, 0.93, 0.93, 1)
    brick.inputs["Mortar"].default_value = (0.62, 0.62, 0.62, 1)
    nt.links.new(uv.outputs["UV"], brick.inputs["Vector"])
    mu = N("ShaderNodeVectorMath")
    mu.operation = "MULTIPLY"
    nt.links.new(sc.outputs[0], mu.inputs[0])
    nt.links.new(brick.outputs["Color"], mu.inputs[1])
    nt.links.new(mu.outputs[0], p.inputs["Base Color"])
    b = N("ShaderNodeBump")
    b.invert = True
    b.inputs["Strength"].default_value = 0.6
    b.inputs["Distance"].default_value = 0.008
    nt.links.new(brick.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m


# ---------------------------------------------------------------- shapes


def link(o, m=None):
    COLL.objects.link(o)
    o["g"] = G
    if m:
        o.data.materials.append(m)
    return o


def mesh(name, verts, faces, m, smooth=False):
    b = bmesh.new()
    vs = [b.verts.new(v) for v in verts]
    for f in faces:
        b.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    me = bpy.data.meshes.new(name)
    b.to_mesh(me)
    b.free()
    o = link(bpy.data.objects.new(name, me), m)
    if smooth:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(40))
    return o


def box(c, size, m, bevel=0.0, rot=0.0, name="box"):
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.scale(b, vec=size, verts=b.verts)
    if bevel:
        bmesh.ops.bevel(b, geom=b.edges, offset=bevel, segments=2, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(name)
    b.to_mesh(me)
    b.free()
    me.transform(Matrix.Translation(c) @ Matrix.Rotation(rot, 4, "Z"))
    o = link(bpy.data.objects.new(name, me), m)
    if bevel:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(50))
    return o


def cyl(a, b, r, m, segs=20, r2=None, name="cyl"):
    return spin([(0, 0), (0, r), (1, r if r2 is None else r2), (1, 0)], m, a, b, segs, name)


def spin(profile, m, a, b, segs=28, name="spin"):
    """Turned shape between a and b: profile is [(fraction along, radius)]."""
    a, b = Vector(a), Vector(b)
    q = (b - a).to_track_quat("Z", "Y").to_matrix()
    L = (b - a).length
    verts, faces = [], []
    for t, r in profile:
        for j in range(segs):
            w = 2 * math.pi * j / segs
            verts.append(a + q @ Vector((math.cos(w) * max(r, 1e-5), math.sin(w) * max(r, 1e-5), t * L)))
    for i in range(len(profile) - 1):
        for j in range(segs):
            k = (j + 1) % segs
            faces.append((i * segs + j, i * segs + k, (i + 1) * segs + k, (i + 1) * segs + j))
    return mesh(name, verts, faces, m, smooth=True)


def torus(c, r, t, m, axis="Z", squash=1.0, segs=40, name="torus"):
    verts, faces, n = [], [], 14
    rot = {"Z": Matrix.Identity(3), "X": Matrix.Rotation(math.pi / 2, 3, "Y"), "Y": Matrix.Rotation(math.pi / 2, 3, "X")}[axis]
    for i in range(segs):
        w = 2 * math.pi * i / segs
        for j in range(n):
            u = 2 * math.pi * j / n
            verts.append(Vector(c) + rot @ Vector(((r + t * math.cos(u)) * math.cos(w), (r + t * math.cos(u)) * math.sin(w), t * squash * math.sin(u))))
            faces.append((i * n + j, ((i + 1) % segs) * n + j, ((i + 1) % segs) * n + (j + 1) % n, i * n + (j + 1) % n))
    return mesh(name, verts, faces, m, smooth=True)


def wire(pts, r, m, name="wire"):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 2
    cu.resolution_u = 6
    s = cu.splines.new("BEZIER")
    s.bezier_points.add(len(pts) - 1)
    for p, q in zip(s.bezier_points, pts):
        p.co = q
        p.handle_left_type = p.handle_right_type = "AUTO"
    return link(bpy.data.objects.new(name, cu), m)


def text(body, at, size, m, font=None, facing="X", depth=0.006, spacing=1.0, bold=0.0):
    cu = bpy.data.curves.new("text", "FONT")
    cu.body = body
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.extrude = depth
    cu.offset = bold
    cu.space_character = spacing
    cu.resolution_u = 5
    if font:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    o = link(bpy.data.objects.new("text", cu), m)
    o.location = at
    o.rotation_euler = (math.pi / 2, 0, {"X": math.pi / 2, "Y": math.pi}[facing] if facing in ("X", "Y") else facing)
    return o


def panel(name, corner, u, v, w, h, m, cuts=1):
    """A flat wall or floor with real-metre UVs, facing u x v."""
    corner, u, v = Vector(corner), Vector(u), Vector(v)
    me = bpy.data.meshes.new(name)
    vs = [corner + u * w * i / cuts + v * h * j / cuts for j in range(cuts + 1) for i in range(cuts + 1)]
    n = cuts + 1
    me.from_pydata(vs, [], [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(cuts) for i in range(cuts)])
    for layer, su, sv in (("atlas", 1 / w, 1 / h), ("metres", 1, 1)):
        uv = me.uv_layers.new(name=layer)
        for l in me.loops:
            d = me.vertices[l.vertex_index].co - corner
            uv.data[l.index].uv = (d.dot(u) * su, d.dot(v) * sv)
    return link(bpy.data.objects.new(name, me), m)


# ---------------------------------------------------------------- the room


def place(objs, x, y, rot):
    T = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, "Z")
    for o in objs:
        o.matrix_world = T @ o.matrix_world


def drawer_box(i):
    """(bottom, top) of drawer i in the chest."""
    z = 0.905
    for h in DRAWERS[:i]:
        z -= h + 0.008
    return z - DRAWERS[i], z


def spanner(x, y, z, L, m):
    out = [box((x, y, z), (L, 0.012, 0.005), m)]
    for e in (-1, 1):
        out.append(torus((x + e * L / 2, y, z), 0.011, 0.004, m, segs=14))
    return out


def chest():
    """The roller tool chest: local +X is its front, so drawers slide along +X."""
    global G
    red, dark, steel = mat("chest", "8E1F1B", 0.38, 0.15, wear=0.18, scale=9), mat("dark", "17181B", 0.5), mat("steel", "8C9096", 0.35, 0.6)
    liner = mat("liner", "2A2C30", 0.8)
    w, d = 0.74, 0.46
    top, bot = drawer_box(0)[1] + 0.014, drawer_box(5)[0] - 0.014
    G = "chest"
    o = []
    t = 0.018
    for s in (1, -1):
        o.append(box((0, s * (w / 2 - t / 2), (top + bot) / 2), (d, t, top - bot), red, 0.004))
        o.append(box((d / 2 - 0.004, s * (w / 2 - 0.012), (top + bot) / 2), (0.012, 0.024, top - bot), red, 0.003))
    o.append(box((-d / 2 + t / 2, 0, (top + bot) / 2), (t, w - 2 * t, top - bot), dark))
    o.append(box((0, 0, bot - 0.012), (d, w, 0.028), red, 0.005))
    o.append(box((0, 0, top + 0.012), (d + 0.02, w + 0.02, 0.028), red, 0.008))
    o.append(box((0, 0, top + 0.029), (d - 0.03, w - 0.03, 0.008), mat("mat", "1D1E21", 0.9, wear=0.2, scale=30)))
    for x in (-0.16, 0.16):
        for s in (1, -1):
            o.append(cyl((x, s * 0.3 - 0.018, 0.055), (x, s * 0.3 + 0.018, 0.055), 0.055, dark, 22))
            o.append(box((x, s * 0.3, bot - 0.05), (0.05, 0.06, 0.06), steel, 0.004))
    o.append(wire([(-0.13, w / 2 + 0.01, 0.86), (-0.13, w / 2 + 0.06, 0.86), (0.13, w / 2 + 0.06, 0.86), (0.13, w / 2 + 0.01, 0.86)], 0.009, steel))
    # on top: a socket case, a rag, a torch, an oil can
    z = top + 0.034
    o.append(box((-0.03, -0.17, z + 0.035), (0.2, 0.3, 0.07), mat("case", "20262B", 0.5), 0.012, 0.12))
    o.append(box((0.075, -0.158, z + 0.035), (0.008, 0.07, 0.02), steel, 0.002, 0.12))
    o.append(spin([(0, 0), (0, 0.045), (0.62, 0.045), (0.76, 0.012), (1, 0.005), (1, 0)], mat("oilcan", "C08A2C", 0.35, 0.3, wear=0.15), (-0.08, 0.13, z), (-0.08, 0.13, z + 0.2), 22))
    rag = mat("rag", "9C5B43", 0.95, wear=0.25, scale=25)
    n = 9
    vs = [((i / (n - 1) - 0.5) * 0.2 + 0.09, (j / (n - 1) - 0.5) * 0.17 + 0.2, z + 0.008 + 0.012 * abs(math.sin(i * 1.3) * math.cos(j * 1.1 + i * 0.4))) for j in range(n) for i in range(n)]
    o.append(mesh("rag", vs, [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)], rag, True))
    for i in range(6):
        G = f"drawer{i}"
        a, b = drawer_box(i)
        h, iw = b - a, w - 0.05
        z = a
        q = [
            box((d / 2 + 0.002, 0, a + h / 2), (0.016, iw, h), red, 0.004),
            box((d / 2 + 0.018, 0, b - 0.02), (0.02, iw - 0.06, 0.014), steel, 0.005),
            box((0.01, 0, z + 0.006), (d - 0.05, iw - 0.03, 0.006), liner),
            box((-d / 2 + 0.035, 0, z + h * 0.35), (0.006, iw - 0.03, h * 0.62), dark),
        ]
        for s in (1, -1):
            q.append(box((0.01, s * (iw / 2 - 0.016), z + h * 0.35), (d - 0.05, 0.006, h * 0.62), dark))
        if i in (0, 3):  # spanners in a row
            for k in range(8):
                q += spanner(0.03, -0.26 + 0.072 * k, z + 0.014, 0.13 + 0.026 * k, steel)
        elif i in (1, 4):  # sockets
            for k in range(3):
                for j in range(9):
                    r = 0.01 + 0.0016 * j
                    q.append(cyl((-0.11 + 0.11 * k, -0.27 + 0.066 * j, z + 0.01), (-0.11 + 0.11 * k, -0.27 + 0.066 * j, z + 0.01 + min(0.045, h * 0.55)), r, steel, 12))
        elif i == 2:  # a circuit board, two screwdrivers and a small meter
            pcb, chip = mat("pcb", "1C5B40", 0.4), mat("chip", "101113", 0.5)
            q.append(box((0.03, -0.17, z + 0.016), (0.16, 0.22, 0.004), pcb))
            for cx, cy, sx, sy in ((0.03, -0.18, 0.04, 0.04), (0.08, -0.1, 0.02, 0.03), (-0.02, -0.23, 0.02, 0.04), (0.08, -0.24, 0.015, 0.02), (-0.02, -0.11, 0.02, 0.02)):
                q.append(box((cx, cy, z + 0.022), (sx, sy, 0.007), chip))
            q.append(box((0.03, 0.05, z + 0.024), (0.17, 0.09, 0.03), mat("meter", "C9972E", 0.5), 0.008))
            q.append(box((0.07, 0.05, z + 0.041), (0.05, 0.065, 0.004), mat("lcd", "8FA08A", 0.3)))
            for k in range(2):
                q.append(cyl((-0.08, 0.17 + 0.06 * k, z + 0.024), (0.02, 0.17 + 0.06 * k, z + 0.024), 0.013, red, 12))
                q.append(cyl((0.02, 0.17 + 0.06 * k, z + 0.024), (0.15, 0.17 + 0.06 * k, z + 0.024), 0.004, steel, 8))
        else:  # the deep drawer: a hammer, a drill case, tape
            q.append(box((0.02, -0.17, z + 0.05), (0.26, 0.22, 0.08), mat("case", "20262B", 0.5), 0.012))
            q.append(cyl((-0.13, 0.05, z + 0.024), (0.12, 0.05, z + 0.024), 0.013, mat("wood", "8A5F38", 0.7, wear=0.25, scale=14), 12))
            q.append(cyl((0.12, 0.0, z + 0.028), (0.12, 0.1, z + 0.028), 0.017, steel, 14))
            q.append(torus((0.0, 0.2, z + 0.03), 0.045, 0.018, mat("tape", "2B4E8C", 0.6), segs=24))
        o += q
    place(o, *CHEST)


def bench():
    global G
    G = "bench"
    wood, leg, steel = mat("wood", "8A5F38", 0.7, wear=0.25, scale=14), mat("leg", "23282C", 0.5, 0.2, wear=0.15), mat("steel", "8C9096", 0.35, 0.6)
    dark, pcb = mat("dark", "17181B", 0.5), mat("pcb", "1C5B40", 0.4)
    x, y = BENCH
    L, D, Z = 2.3, 0.68, 0.9
    for k in range(4):
        box((x, y - D / 2 + D * (k + 0.5) / 4, Z - 0.02), (L, D / 4 - 0.004, 0.04), wood, 0.004)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box((x + sx * (L / 2 - 0.06), y + sy * (D / 2 - 0.06), Z / 2 - 0.02), (0.06, 0.06, Z - 0.04), leg, 0.004)
    box((x, y, 0.24), (L - 0.12, D - 0.1, 0.025), wood)
    # below: crates and a paint tin
    for cx, w, c in ((-0.75, 0.42, "crate_blue"), (-0.22, 0.42, "crate_grey")):
        box((x + cx, y, 0.37), (w, 0.36, 0.22), mat(c, "2C4766" if "blue" in c else "4A4D52", 0.6, wear=0.15), 0.012)
    for i, c in enumerate(("B9B2A2", "8E3B2A", "B9B2A2")):
        cyl((x + 0.25 + 0.2 * i, y, 0.255), (x + 0.25 + 0.2 * i, y, 0.42), 0.08, mat("tin" + c, c, 0.4, 0.3, wear=0.12), 22)
    # on it: a vice, an oscilloscope, a soldering station, boards, a lamp and a stool in front
    vx = x + L / 2 - 0.22
    vice = mat("vice", "2D5E86", 0.45, 0.2, wear=0.2)
    box((vx, y + 0.2, Z + 0.04), (0.16, 0.16, 0.08), vice, 0.01)
    box((vx, y + 0.18, Z + 0.12), (0.12, 0.06, 0.09), vice, 0.008)
    box((vx, y + 0.3, Z + 0.12), (0.12, 0.05, 0.09), vice, 0.008)
    cyl((vx, y + 0.32, Z + 0.1), (vx, y + 0.44, Z + 0.1), 0.012, steel, 12)
    cyl((vx - 0.09, y + 0.43, Z + 0.1), (vx + 0.09, y + 0.43, Z + 0.1), 0.006, steel, 8)
    sx = x - 0.62
    box((sx, y - 0.1, Z + 0.11), (0.36, 0.2, 0.21), mat("scope", "B9B7AD", 0.55), 0.012)
    box((sx - 0.055, y + 0.004, Z + 0.12), (0.2, 0.006, 0.15), mat("screen", "06130F", 0.2, emit="0A2A20", strength=0.4))
    trace = [(sx - 0.145 + 0.18 * k / 30, y + 0.009, Z + 0.12 + 0.045 * math.sin(k * 0.62) * math.exp(-((k - 15) / 11) ** 2)) for k in range(31)]
    wire(trace, 0.0016, mat("trace", "2F6BFF", emit="4F8BFF", strength=9))
    for i in range(6):
        cyl((sx + 0.08 + 0.05 * (i % 2), y, Z + 0.06 + 0.05 * (i // 2)), (sx + 0.08 + 0.05 * (i % 2), y + 0.016, Z + 0.06 + 0.05 * (i // 2)), 0.013, dark, 14)
    box((x - 0.12, y + 0.04, Z + 0.008), (0.5, 0.34, 0.006), mat("esd", "28506A", 0.85))
    for bx, by, r, w, h in ((-0.2, 0.08, 0.2, 0.15, 0.1), (0.02, 0.0, -0.3, 0.09, 0.12), (-0.02, 0.15, 0.1, 0.06, 0.05)):
        box((x + bx, y + by, Z + 0.016), (w, h, 0.004), pcb, 0, r)
        T = Matrix.Rotation(r, 3, "Z")
        for k in range(5):
            q = T @ Vector((w * (-0.32 + 0.16 * k), h * (0.25 if k % 2 else -0.22), 0))
            box((x + bx + q.x, y + by + q.y, Z + 0.021), (0.016 + 0.008 * (k % 3), 0.016, 0.006), mat("chip", "101113", 0.5), 0, r)
    box((x + 0.3, y - 0.12, Z + 0.06), (0.14, 0.13, 0.11), dark, 0.008)
    spin([(0, 0), (0, 0.03), (0.2, 0.026), (1, 0.014), (1, 0)], steel, (x + 0.3, y + 0.06, Z), (x + 0.3, y + 0.0, Z + 0.11), 16)
    cyl((x + 0.3, y + 0.02, Z + 0.09), (x + 0.3, y + 0.12, Z + 0.17), 0.009, mat("handle", "2B4E8C", 0.6), 10)
    # mug of screwdrivers
    cyl((x + 0.52, y - 0.12, Z), (x + 0.52, y - 0.12, Z + 0.1), 0.04, mat("mug", "D5CDBB", 0.4), 22)
    for k, c in enumerate(("8E1F1B", "C9972E", "2B4E8C")):
        cyl((x + 0.51 + 0.012 * k, y - 0.12, Z + 0.06), (x + 0.48 + 0.045 * k, y - 0.13, Z + 0.21), 0.009, mat("handle" + c, c, 0.5), 10)
    # pegboard, the light strip above it, and tools hung to the right of the job sheets
    G = "pegboard"
    wy = -R + 0.03
    box((x + 0.05, wy, 1.56), (2.75, 0.03, 0.98), mat("peg", "7A6247", 0.8, wear=0.12, scale=3), 0.004)
    hole = mat("hole", "1B1510", 0.9)
    for i in range(17):
        for j in range(6):
            cyl((x - 1.23 + 0.16 * i, wy + 0.01, 1.16 + 0.16 * j), (x - 1.23 + 0.16 * i, wy + 0.0165, 1.16 + 0.16 * j), 0.006, hole, 8)
    hang = wy + 0.032
    for k in range(5):
        L_ = 0.3 - 0.035 * k
        px = x + 1.36 - 0.075 * k
        box((px, hang, 1.92 - L_ / 2), (0.016, 0.007, L_), steel, 0.002)
        for z in (1.92, 1.92 - L_):
            torus((px, hang, z), 0.016, 0.006, steel, "Y", segs=16)
    # a saw, a hammer and a coil of cable along the bottom row
    cyl((x + 1.3, hang + 0.01, 1.2), (x + 1.3, hang + 0.01, 1.46), 0.012, wood, 12)
    cyl((x + 1.24, hang + 0.01, 1.47), (x + 1.36, hang + 0.01, 1.47), 0.018, steel, 14)
    for t in range(3):
        torus((x + 1.08, hang + 0.012 * t, 1.3), 0.085 + 0.004 * t, 0.007, mat("cable", "C46A2B", 0.7), "Y", segs=30)
    box((x + 0.05, -R + 0.17, 2.24), (1.7, 0.1, 0.05), leg, 0.006)
    box((x + 0.05, -R + 0.17, 2.212), (1.62, 0.05, 0.012), mat("strip", "FFE2B0", emit="FFD9A0", strength=26))
    sheets()
    G = "stool"
    s = (x + 0.75, y + 0.72)
    spin([(0, 0), (0, 0.16), (0.7, 0.17), (1, 0.15), (1, 0)], mat("vinyl", "7A1D19", 0.5), (*s, 0.6), (*s, 0.66), 28)
    cyl((*s, 0.12), (*s, 0.6), 0.022, steel, 14)
    for k in range(5):
        a = 2 * math.pi * k / 5
        cyl((*s, 0.12), (s[0] + 0.24 * math.cos(a), s[1] + 0.24 * math.sin(a), 0.05), 0.013, steel, 10)
        cyl((s[0] + 0.24 * math.cos(a), s[1] + 0.24 * math.sin(a), 0.0), (s[0] + 0.24 * math.cos(a), s[1] + 0.24 * math.sin(a), 0.05), 0.022, dark, 12)


def sheets():
    """One job sheet per case study, from public/hero/sheets.webp (drawn by art/make.py)."""
    global G
    G = "sheets"
    m = mat("sheets", "FFFFFF", 0.8)
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(HERE, "..", "..", "public", "hero", "sheets.webp"), check_existing=True)
    m.node_tree.links.new(t.outputs["Color"], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    w, h = SHEET
    for i, c in enumerate(SHEETS):
        a = math.radians(TILT[i])
        q = [(sx * w / 2, sz * h / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        o = mesh("sheet", [(c[0] - (x * math.cos(a) - z * math.sin(a)), c[1], c[2] + x * math.sin(a) + z * math.cos(a)) for x, z in q], [(0, 1, 2, 3)], m)
        uv = o.data.uv_layers.new(name="UVMap")
        for l in o.data.loops:
            x, z = ((0, 0), (1, 0), (1, 1), (0, 1))[l.vertex_index]
            uv.data[l.index].uv = ((i + x) / 6, z)
    G = "pegboard"
    for c in SHEETS:
        cyl((c[0], c[1] - 0.004, c[2] + 0.17), (c[0], c[1] + 0.008, c[2] + 0.17), 0.008, mat("pin", "8E1F1B", 0.3), 12)


def sign():
    global G
    G = "sign"
    x, y, z = SIGN
    box((x - 0.03, y, z), (0.05, 1.98, 0.74), mat("signboard", "14161B", 0.55, wear=0.2), 0.015)
    trim = mat("brass", "B08A48", 0.35, 0.5)
    for s in (1, -1):
        box((x, y, z + s * 0.35), (0.014, 1.93, 0.012), trim)
        box((x, y + s * 0.965, z), (0.014, 0.012, 0.7), trim)
    glow = mat("neon", "FFC069", emit="FFB04A", strength=7)
    text("Aadvik's", (x + 0.02, y, z + 0.1), 0.46, glow, os.path.join(HERE, "art", "Yellowtail-Regular.ttf"), bold=0.003)
    text("BIKE GARAGE", (x + 0.016, y, z - 0.215), 0.175, mat("signwhite", "F7F0DF", emit="FFF1D6", strength=2.6), None, spacing=1.28, bold=0.004)


def phone():
    """The old shop phone."""
    global G
    G = "phone"
    x, y, z = PHONE
    red, dark, steel = mat("phone", "8E1F1B", 0.3, wear=0.08), mat("dark", "17181B", 0.5), mat("steel", "8C9096", 0.35, 0.6)
    box((x + 0.012, y, z), (0.024, 0.3, 0.42), mat("wood", "8A5F38", 0.7, wear=0.25, scale=14), 0.006)
    box((x + 0.06, y, z - 0.02), (0.08, 0.2, 0.28), red, 0.022)
    cyl((x + 0.098, y, z - 0.05), (x + 0.11, y, z - 0.05), 0.07, mat("dialface", "D5CDBB", 0.4), 36)
    torus((x + 0.112, y, z - 0.05), 0.062, 0.007, steel, "X")
    cyl((x + 0.108, y, z - 0.05), (x + 0.116, y, z - 0.05), 0.026, red, 24)
    for k in range(10):
        a = math.radians(-60 + 30 * k)
        cyl((x + 0.108, y + 0.045 * math.cos(a), z - 0.05 + 0.045 * math.sin(a)), (x + 0.1125, y + 0.045 * math.cos(a), z - 0.05 + 0.045 * math.sin(a)), 0.0085, dark, 12)
    for s in (1, -1):
        box((x + 0.1, y + s * 0.055, z + 0.115), (0.05, 0.02, 0.04), red, 0.006)
        spin([(0, 0), (0, 0.032), (0.7, 0.036), (1, 0.028), (1, 0)], red, (x + 0.09, y + s * 0.115, z + 0.165), (x + 0.09, y + s * 0.115, z + 0.105), 24)
    wire([(x + 0.09, y - 0.115, z + 0.155), (x + 0.115, y - 0.06, z + 0.172), (x + 0.115, y + 0.06, z + 0.172), (x + 0.09, y + 0.115, z + 0.155)], 0.017, red)
    pts = []
    for k in range(120):
        t = k / 119
        a = t * 2 * math.pi * 17
        pts.append((x + 0.075 + 0.011 * math.cos(a), y + 0.115 + 0.03 * math.sin(math.pi * t) + 0.011 * math.sin(a) - 0.05 * t, z + 0.1 - 0.42 * math.sin(math.pi * t * 0.86) ))
    wire(pts, 0.0032, dark)


def tyre(c, r, m, lay=True):
    torus(c, r - 0.055, 0.055, m, "Z" if lay else "X", 1.0, 40)


def props():
    global G
    G = "props"
    dark, steel, wood = mat("dark", "17181B", 0.5), mat("steel", "8C9096", 0.35, 0.6), mat("wood", "8A5F38", 0.7, wear=0.25, scale=14)
    rubber = mat("rubber", "131314", 0.9)
    # shelves on the sign wall, in the corner: helmets, cans, boxes
    for z in (1.25, 1.75):
        box((-R + 0.17, -3.05, z), (0.32, 1.3, 0.03), wood, 0.004)
        for y in (-3.55, -2.55):
            box((-R + 0.12, y, z - 0.08), (0.2, 0.02, 0.13), dark)
    for y, c in ((-3.4, "C9C2B2"), (-2.95, "1C2230")):
        spin([(0, 0.075), (0.12, 0.112), (0.5, 0.132), (0.8, 0.1), (0.95, 0.045), (1, 0)], mat("helmet" + c, c, 0.25), (-R + 0.18, y, 1.765), (-R + 0.18, y, 2.0), 30)
        box((-R + 0.285, y, 1.86), (0.045, 0.19, 0.06), dark, 0.02)
    for k, (c, h) in enumerate((("C08A2C", 0.2), ("2B4E8C", 0.17), ("C08A2C", 0.2), ("8E1F1B", 0.24), ("B9B2A2", 0.15))):
        cyl((-R + 0.17, -3.55 + 0.17 * k, 1.265), (-R + 0.17, -3.55 + 0.17 * k, 1.265 + h), 0.055, mat("can" + c, c, 0.4, 0.2, wear=0.12), 22)
    box((-R + 0.17, -2.62, 1.355), (0.24, 0.26, 0.18), mat("card", "9A7A52", 0.9, wear=0.1), 0.004, 0.05)
    # under the shelves: a stack of tyres and a jerry can
    for k in range(4):
        tyre((-3.72 + 0.02 * (k % 2), -3.0, 0.06 + 0.112 * k), 0.33, rubber)
    can = mat("jerry", "41512F", 0.5, 0.1, wear=0.2)
    box((-3.86, -2.2, 0.235), (0.16, 0.34, 0.46), can, 0.03)
    box((-3.86, -2.2, 0.49), (0.03, 0.2, 0.03), can, 0.01)
    # a fire extinguisher by the phone
    ex = mat("extinguisher", "A3201A", 0.3)
    spin([(0, 0), (0, 0.062), (0.03, 0.07), (0.8, 0.07), (0.93, 0.035), (1, 0.02), (1, 0)], ex, (-R + 0.1, 1.15, 0.55), (-R + 0.1, 1.15, 1.02), 26)
    box((-R + 0.11, 1.15, 1.05), (0.09, 0.03, 0.04), dark, 0.006)
    wire([(-R + 0.12, 1.15, 1.03), (-R + 0.16, 1.07, 0.98), (-R + 0.15, 1.05, 0.8), (-R + 0.15, 1.06, 0.68)], 0.009, dark)
    # a wall clock over the bench end, no numbers needed
    cyl((-0.25, -R, 2.2), (-0.25, -R + 0.04, 2.2), 0.17, dark, 40)
    cyl((-0.25, -R + 0.04, 2.2), (-0.25, -R + 0.044, 2.2), 0.152, mat("clockface", "E4DCC8", 0.5), 40)
    for k in range(12):
        a = math.pi * k / 6
        box((-0.25 + 0.13 * math.sin(a), -R + 0.046, 2.2 + 0.13 * math.cos(a)), (0.012, 0.003, 0.012), dark)
    wire([(-0.25, -R + 0.05, 2.2), (-0.25 - 0.06, -R + 0.05, 2.25)], 0.0045, dark)
    wire([(-0.25, -R + 0.05, 2.2), (-0.25 - 0.045, -R + 0.05, 2.09)], 0.0035, dark)
    # to the right of the bench: a spare wheel on the wall and an air compressor
    torus((0.55, -R + 0.09, 1.55), 0.27, 0.05, rubber, "Y")
    torus((0.55, -R + 0.09, 1.55), 0.222, 0.012, steel, "Y")
    for k in range(18):
        a = 2 * math.pi * k / 18
        cyl((0.55, -R + 0.09, 1.55), (0.55 + 0.215 * math.cos(a), -R + 0.09, 1.55 + 0.215 * math.sin(a)), 0.0022, steel, 6)
    cyl((0.55, -R + 0.05, 1.55), (0.55, -R + 0.13, 1.55), 0.04, steel, 18)
    blue = mat("compressor", "2D5E86", 0.4, 0.1, wear=0.15)
    spin([(0, 0), (0.03, 0.1), (0.1, 0.16), (0.9, 0.16), (0.97, 0.1), (1, 0)], blue, (0.1, -R + 0.32, 0.27), (0.95, -R + 0.32, 0.27), 28)
    box((0.42, -R + 0.32, 0.5), (0.22, 0.2, 0.18), dark, 0.02)
    cyl((0.68, -R + 0.32, 0.42), (0.68, -R + 0.32, 0.62), 0.07, steel, 20)
    for k in range(2):
        cyl((0.85, -R + 0.13 + 0.38 * k - 0.02, 0.07), (0.85, -R + 0.13 + 0.38 * k + 0.02, 0.07), 0.07, rubber, 22)
    # the far side of the room, seen when the camera comes round: racks, tyres, crates, a ladder
    for z in (0.35, 0.95, 1.55):
        box((-1.2, R - 0.24, z), (2.2, 0.42, 0.03), mat("leg", "23282C", 0.5, 0.2, wear=0.15))
    for x in (-2.28, -0.12):
        for y in (R - 0.44, R - 0.04):
            box((x, y, 0.95), (0.04, 0.04, 1.9), mat("leg", "23282C", 0.5, 0.2, wear=0.15))
    for i, (x, z, w, h, c) in enumerate(((-1.95, 0.365, 0.45, 0.28, "2C4766"), (-1.4, 0.365, 0.4, 0.24, "4A4D52"), (-0.6, 0.365, 0.6, 0.3, "9A7A52"), (-1.9, 0.965, 0.5, 0.3, "9A7A52"), (-1.25, 0.965, 0.5, 0.24, "8E1F1B"), (-0.55, 0.965, 0.5, 0.3, "2C4766"), (-1.5, 1.565, 0.6, 0.22, "4A4D52"))):
        box((x, R - 0.24, z + h / 2), (w, 0.32, h), mat("store" + c, c, 0.7, wear=0.12), 0.012)
    for k in range(3):
        tyre((0.75, R - 0.42, 0.06 + 0.112 * k), 0.33, rubber)
    for s in (-0.17, 0.17):
        box((1.75 + s, R - 0.12, 1.25), (0.05, 0.03, 2.4), wood, 0.004)
    for k in range(8):
        box((1.75, R - 0.12, 0.3 + 0.28 * k), (0.32, 0.028, 0.035), wood)
    # beams and a duct overhead
    for x in (-2.6, 0.0, 2.6):
        box((x, 0, H - 0.09), (0.12, 2 * R, 0.18), mat("beam", "3B2C1E", 0.8, wear=0.25))


def lamps():
    """A long tube over the bike and a tin shade in each back corner of the light."""
    global G
    G = "lamps"
    dark = mat("dark", "17181B", 0.5)
    for y in (-0.62, 0.62):
        box((0, y, 2.62), (1.9, 0.1, 0.05), mat("fitting", "BDB8AC", 0.5), 0.006)
        cyl((-0.88, y, 2.58), (0.88, y, 2.58), 0.016, mat("tube", "FFF0D6", emit="FFE9C9", strength=16), 12)
        for x in (-0.8, 0.8):
            cyl((x, y, 2.64), (x, y, H - 0.02), 0.004, dark, 6)
    x, y = -3.1, 0.75
    cyl((x, y, 2.35), (x, y, H - 0.1), 0.005, dark, 6)
    spin([(0, 0.02), (0.25, 0.035), (0.45, 0.06), (1, 0.2), (0.97, 0.19), (0.45, 0.05)], mat("shade", "24493D", 0.4, 0.2), (x, y, 2.38), (x, y, 2.2), 36)
    spin([(0, 0), (0.2, 0.03), (0.6, 0.035), (1, 0)], mat("bulb", "FFE2B0", emit="FFC67A", strength=40), (x, y, 2.3), (x, y, 2.2), 16)


def door():
    """The roller door on the bike's nose side, a hand's width open with dusk coming under it."""
    global G
    G = "props"
    m = mat("door", "6E7378", 0.45, 0.35, wear=0.12)
    y0, w, z0, h = -1.9, 3.8, 0.32, 2.35
    n = 26
    vs, fs = [], []
    for i in range(n * 4 + 1):
        z = z0 + h * i / (n * 4)
        d = 0.018 * (0.5 - 0.5 * math.cos(math.pi * i / 2))
        vs += [(R - 0.05 - d, y0, z), (R - 0.05 - d, y0 + w, z)]
        if i:
            k = 2 * i
            fs.append((k - 2, k - 1, k + 1, k))
    mesh("door", vs, fs, m, True)
    dark = mat("dark", "17181B", 0.5)
    box((R - 0.06, 0, z0 - 0.02), (0.05, w, 0.06), dark, 0.006)
    for s in (1, -1):
        box((R - 0.05, s * (w / 2 + 0.03), 1.35), (0.1, 0.08, 2.7), dark, 0.006)
    box((R - 0.14, 0, 2.8), (0.28, w + 0.2, 0.3), dark, 0.03)
    box((R - 0.005, 0, z0 / 2), (0.006, w, z0), mat("dusk", "8FA6E0", emit="7F98E0", strength=5))


def shell():
    global G
    G = "floor"
    panel("floor", (-R, -R, 0), (1, 0, 0), (0, 1, 0), 2 * R, 2 * R, floor_mat())
    G = "walls"
    w = wall_mat()
    # each faces into the room, so the page can drop a wall the camera has backed through
    panel("wall_bench", (R, -R, 0), (-1, 0, 0), (0, 0, 1), 2 * R, H, w)
    panel("wall_sign", (-R, -R, 0), (0, 1, 0), (0, 0, 1), 2 * R, H, w)
    panel("wall_rack", (-R, R, 0), (1, 0, 0), (0, 0, 1), 2 * R, H, w)
    panel("wall_door", (R, R, 0), (0, -1, 0), (0, 0, 1), 2 * R, H, w)
    panel("ceiling", (-R, R, H), (1, 0, 0), (0, -1, 0), 2 * R, 2 * R, mat("ceiling", "3A342C", 0.9, wear=0.2, scale=3))


def lights():
    """What the lamps give off (the glowing shapes above are mostly for show)."""

    def area(at, to, sx, sy, watts, col):
        l = bpy.data.lights.new("garage", "AREA")
        l.shape = "RECTANGLE"
        l.size, l.size_y, l.energy, l.color = sx, sy, watts, lin(col)
        o = bpy.data.objects.new("garage_light", l)
        COLL.objects.link(o)
        o.location = at
        o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        o.visible_camera = False
        o["g"] = "light"
        return o

    for y in (-0.62, 0.62):
        area((0, y, 2.55), (0, y, 0), 1.75, 0.05, 26, "FFF1DE")
    area((BENCH[0] + 0.05, -R + 0.2, 2.19), (BENCH[0] + 0.05, -R + 0.3, 0.9), 1.6, 0.05, 24, "FFD9A6")
    area((-3.1, 0.75, 2.19), (-3.1, 0.75, 0), 0.3, 0.3, 34, "FFC27A")
    area((SIGN[0] + 0.08, SIGN[1], SIGN[2]), (0, SIGN[1], 1.6), 1.7, 0.5, 7, "FFB45C")
    area((R - 0.03, 0, 0.16), (0, 0, 0.1), 3.6, 0.28, 34, "7F98E8")


def build(collection):
    global COLL
    COLL = collection
    _M.clear()
    shell()
    door()
    bench()
    chest()
    sign()
    phone()
    props()
    lamps()
    lights()
    return [o for o in collection.objects]
