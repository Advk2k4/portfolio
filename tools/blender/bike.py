"""The hero bike, modelled in Blender from reference photos of Aadvik's motorcycle.

Every major shape starts as an outline traced from the side photo (in photo pixels), then gets its
width from the other two photos: the tank, seat and headlamp nacelle are lofted through shaped
cross-sections, mudguards are swept shells, covers are crowned plates, pipes and bars are bent tubes.
The gold tank badge, the side-panel lettering and the grey maze pattern copy Aadvik's own bike, at
Aadvik's request; the last two are decals drawn by tools/blender/art/make.py. No number plate.

Units are metres. +X is forward, +Z is up, +Y is the bike's left. The ground is z = 0.
Run through tools/blender/render.py (needs the `bpy` module; not part of the website build).
"""

import math
import os

import bpy
import bmesh  # noqa: E402  (available once bpy is imported)
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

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


def decal_material(name, image, rough, metal):
    """A picture with a clear background, laid over the paint."""
    if name in _MATS:
        return _MATS[name]
    m = material(name, (1, 1, 1), rough=rough, metal=metal)
    nt = m.node_tree
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "art", image))
    p = nt.nodes["Principled BSDF"]
    nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    nt.links.new(t.outputs["Alpha"], p.inputs["Alpha"])
    return m


def mats():
    lin = lambda h: tuple(((int(h[i : i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))  # noqa: E731
    return {
        "paint": material("matte_black", lin("1B1C1F"), rough=0.42, coat=0.12),
        "pattern": decal_material("decal_pattern", "pattern.png", 0.5, 0.0),
        "lettering": decal_material("decal_lettering", "lettering.png", 0.42, 0.35),
        "gold": material("badge_gold", lin("DBBB66"), rough=0.26, metal=1.0),
        "badge_dark": material("badge_dark", lin("15110A"), rough=0.5),
        "frame": material("satin_black", lin("18191B"), rough=0.4, metal=0.3),
        "pipe": material("exhaust_black", lin("161719"), rough=0.38, metal=0.4),
        "steel": material("grey_steel", lin("55585D"), rough=0.42, metal=0.8),
        "black_metal": material("black_metal", lin("1A1A1D"), rough=0.32, metal=0.8),
        "gloss": material("gloss_black", lin("111113"), rough=0.16, metal=0.2, coat=0.5),
        "chrome": material("chrome", lin("EDEEF0"), rough=0.07, metal=1.0),
        "alloy": material("machined_alloy", lin("B4B8BD"), rough=0.3, metal=1.0),
        "fin_edge": material("fin_edge", lin("7E8287"), rough=0.42, metal=0.9),
        "cast": material("cast_black", lin("161618"), rough=0.5, metal=0.4),
        "rubber": material("rubber", lin("141415"), rough=0.85),
        "whitewall": material("whitewall", lin("E6E3DB"), rough=0.6),
        "leather": material("leather", lin("1A1A1C"), rough=0.6, bump=(140, 0.12)),
        "stitch": material("stitch", lin("3E3F43"), rough=0.7),
        "disc": material("brake_disc", lin("7C7F84"), rough=0.32, metal=1.0),
        "hole": material("disc_hole", lin("08080A"), rough=0.8),
        "reflector": material("lamp_reflector", lin("E8E6E0"), rough=0.12, metal=1.0, emit=lin("FFE9C8"), strength=1.6),
        "lens": material("lamp_lens", lin("FFF6E6"), rough=0.1, emit=lin("FFF0D6"), strength=28.0),
        "glass": material("lamp_glass", lin("FFFFFF"), rough=0.02, transmission=1.0),
        "tail": material("tail_lens", lin("7A0A06"), rough=0.15, emit=lin("FF2010"), strength=0.8),
        "amber": material("amber_lens", lin("D0711A"), rough=0.2, emit=lin("FF8A1E"), strength=0.25),
        "mirror": material("mirror", lin("DDE2E8"), rough=0.02, metal=1.0),
        "dial": material("dial", lin("1B1B1E"), rough=0.3),
    }


# ---------------------------------------------------------------- tracing
# Photo pixels (1500 px wide frame) to metres: 550 px is one metre, the tyres touch down at y = 805,
# and x = 0 is midway between the axles.

PX = 550.0


def P(px, py, y=0.0):
    return Vector(((px - 755) / PX, y, (805 - py) / PX))


FRONT_AXLE = P(1157, 623)
REAR_AXLE = P(353, 626)
LAMP = P(1072, 281)
LAMP_R = 0.098


def smooth_path(pts, n, closed=False):
    """Catmull-Rom (centripetal) through points of any dimension, n samples evenly spaced along it."""
    p = np.array(pts, float)
    p = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1 : i + 3]
        t0 = 0.0
        t1 = t0 + max(1e-6, np.linalg.norm(p1 - p0)) ** 0.5
        t2 = t1 + max(1e-6, np.linalg.norm(p2 - p1)) ** 0.5
        t3 = t2 + max(1e-6, np.linalg.norm(p3 - p2)) ** 0.5
        for t in np.linspace(t1, t2, 24, endpoint=False):
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out.append(p[-2])
    out = np.array(out)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out[:, :2], axis=0), axis=1))])
    u = np.linspace(0, d[-1], n + 1)[:-1] if closed else np.linspace(0, d[-1], n)
    return np.stack([np.interp(u, d, out[:, k]) for k in range(out.shape[1])], axis=1)


# ---------------------------------------------------------------- helpers

COLL = None
PART = "frame"


def part(name):
    """Everything made after this call belongs to this part (the page picks parts by name)."""
    global PART
    PART = name


def link(obj, mat=None, smooth=True):
    COLL.objects.link(obj)
    obj["part"] = PART
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        obj.data.shade_smooth()
        obj.data.set_sharp_from_angle(angle=math.radians(38))
    return obj


def make(name, verts, faces, mat, mats_by_face=None, weld=0.0):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for k, f in enumerate(faces):
        if len(set(f)) < 3:
            continue
        face = bm.faces.new([vs[i] for i in f])
        if mats_by_face:
            face.material_index = mats_by_face[k]
    if weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    mats_ = mat if isinstance(mat, (list, tuple)) else [mat]
    link(obj, None, smooth=False)
    for m in mats_:
        obj.data.materials.append(m)
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=math.radians(38))
    return obj


def grid_faces(rows, cols, wrap=False):
    f = []
    for i in range(rows - 1):
        for j in range(cols if wrap else cols - 1):
            k = (j + 1) % cols
            f.append((i * cols + j, i * cols + k, (i + 1) * cols + k, (i + 1) * cols + j))
    return f


def cylinder(name, a, b, r, mat, segs=20, r2=None, bevel=0.0):
    """A capped cylinder or cone from a to b, with an optional rounded lip at both ends."""
    a, b = Vector(a), Vector(b)
    r2 = r if r2 is None else r2
    L = (b - a).length
    prof = [(0, 0.0), (0, r - bevel), (bevel, r), (L - bevel, r2), (L, r2 - bevel), (L, 0.0)] if bevel else [(0, 0.0), (0, r), (L, r2), (L, 0.0)]
    return lathe(name, prof, mat, segs=segs, origin=a, direction=b - a)


def lathe(name, profile, mat, segs=48, origin=(0, 0, 0), direction=(1, 0, 0)):
    """Spin [(distance along the axis, radius), ...] around an axis."""
    q = Vector(direction).to_track_quat("X", "Z").to_matrix()
    o = Vector(origin)
    verts, faces = [], []
    for x, r in profile:
        for j in range(segs):
            a = 2 * math.pi * j / segs
            verts.append(o + q @ Vector((x, math.cos(a) * r, math.sin(a) * r)))
    faces = grid_faces(len(profile), segs, wrap=True)
    return make(name, verts, faces, mat, weld=1e-6)


def ring(name, axle, y, profile, mat, segs=96):
    """A lathe round a wheel axle: profile is [(y offset, radius), ...]."""
    return lathe(name, profile, mat, segs=segs, origin=(axle.x, y, axle.z), direction=(0, 1, 0))


def tube(name, pts, r, mat, bend=0.03, segs=12, radii=None):
    """A bent pipe: straight runs joined by real bends of the given radius, like the bike's own tubing."""
    pts = [Vector(p) for p in pts]
    path, rad = [pts[0]], [radii[0] if radii else r]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = pts[i - 1], pts[i], pts[i + 1]
        u, v = (p0 - p1), (p2 - p1)
        cut = min(bend, u.length * 0.48, v.length * 0.48)
        a, b = p1 + u.normalized() * cut, p1 + v.normalized() * cut
        rr = radii[i] if radii else r
        for k in range(9):
            t = k / 8
            path.append(a * (1 - t) ** 2 + p1 * 2 * t * (1 - t) + b * t * t)
            rad.append(rr)
    path.append(pts[-1])
    rad.append(radii[-1] if radii else r)
    verts = []
    n = None
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if n is None:
            n = d.orthogonal().normalized()
        n = (n - d * n.dot(d)).normalized()
        b = d.cross(n)
        for j in range(segs):
            a = 2 * math.pi * j / segs
            verts.append(p + (n * math.cos(a) + b * math.sin(a)) * rad[i])
    faces = grid_faces(len(path), segs, wrap=True)
    m = len(path) - 1
    faces += [tuple(range(segs)), tuple(m * segs + j for j in range(segs))]
    return make(name, verts, faces, mat)


def coil(name, a, b, r, turns, wire, mat, per=20):
    a, b = Vector(a), Vector(b)
    q = (b - a).to_track_quat("Z", "Y").to_matrix()
    L = (b - a).length
    pts = []
    for i in range(turns * per + 1):
        t = i / (turns * per)
        w = t * turns * 2 * math.pi
        pts.append(a + q @ Vector((math.cos(w) * r, math.sin(w) * r, t * L)))
    verts, segs = [], 6
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        out = (p - a) - (b - a).normalized() * (p - a).dot((b - a).normalized())
        n = out.normalized()
        c = d.cross(n)
        for j in range(segs):
            th = 2 * math.pi * j / segs
            verts.append(p + (n * math.cos(th) + c * math.sin(th)) * wire)
    return make(name, verts, grid_faces(len(pts), segs, wrap=True), mat)


def bolt(px, py, y, s, M, r=0.0065, mat="alloy"):
    p = P(px, py, y)
    cylinder("bolt", p, p + Vector((0, s * 0.006, 0)), r, M[mat], segs=10, bevel=0.0015)


def plate(name, outline, y0, y1, mat, edge=0.008, crown=0.0, n=72, s=1, dense=True):
    """A cover: a traced outline extruded sideways from y0 to y1 (mirrored by s), with a rounded edge
    and a gently crowned face."""
    o = smooth_path(outline, n, closed=True) if dense else np.array(outline, float)
    o = np.stack([(o[:, 0] - 755) / PX, (805 - o[:, 1]) / PX], axis=1)
    n = len(o)
    tan = np.roll(o, -1, 0) - np.roll(o, 1, 0)
    nor = np.stack([tan[:, 1], -tan[:, 0]], axis=1)
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    c = o.mean(axis=0)
    if ((o + nor * 1e-3 - c) ** 2).sum() > ((o - c) ** 2).sum():
        nor = -nor  # inward
    rings = [(o, y0)]
    for k in range(6):
        a = k / 5 * math.pi / 2
        rings.append((o + nor * edge * (1 - math.cos(a)), y1 - edge + edge * math.sin(a)))
    inner = rings[-1][0]
    for r in (0.8, 0.55, 0.28, 0.0):
        rings.append((c + (inner - c) * r, y1 + crown * (1 - r * r)))
    verts = [(p[0], s * y, p[1]) for pts, y in rings for p in pts]
    return make(name, verts, grid_faces(len(rings), n, wrap=True), mat, weld=1e-6)


PATTERN_BOX = (480, 335, 945, 580)  # what the decal images cover, in photo pixels
LETTER_BOX = (508, 482, 594, 520)


def surface(obj):
    return BVHTree.FromPolygons([v.co for v in obj.data.vertices], [tuple(p.vertices) for p in obj.data.polygons])


def decal(name, obj, box, area, s, mat, step=2.0, lift=0.0006, read=False):
    """Lay part of a decal image (area, photo pixels) on the side of an object. `read` keeps lettering
    the right way round on the left side; patterns are simply mirrored."""
    tree = surface(obj)
    x0, y0, x1, y1 = area
    nx, ny = int((x1 - x0) / step) + 1, int((y1 - y0) / step) + 1
    verts, uvs, idx = [], [], {}
    for j in range(ny):
        for i in range(nx):
            px, py = x0 + (x1 - x0) * i / (nx - 1), y0 + (y1 - y0) * j / (ny - 1)
            hit, nor, _, _ = tree.ray_cast(P(px, py, s * 0.5), Vector((0, -s, 0)))
            if hit is None or abs(nor.y) < 0.12:
                continue
            idx[i, j] = len(verts)
            verts.append(hit + (nor if nor.y * s > 0 else -nor) * lift)
            u = (px - box[0]) / (box[2] - box[0])
            if read and s > 0:
                u = (x0 + x1 - px - box[0]) / (box[2] - box[0])
            uvs.append((u, 1 - (py - box[1]) / (box[3] - box[1])))
    faces = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if all(k in idx for k in q):
                f = [idx[k] for k in q]
                faces.append(f[::-1] if s > 0 else f)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name="UVMap")
    for loop in me.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    o = bpy.data.objects.new(name, me)
    link(o, mat, smooth=False)
    me.shade_smooth()
    return o


def badge(obj, px, py, s, M, r=21.4 / PX):
    """The round gold tank badge: a rim, an eight-point star and the RE monogram, curved to the tank.
    Built flat (x across, y up, z out), then laid on the surface."""
    tree = surface(obj)
    made = [lathe("badge_back", [(0.0, r * 0.97), (0.0012, r * 0.97), (0.0012, r * 0.5), (0.0012, 0.0)], M["badge_dark"], segs=64, direction=(0, 0, 1))]
    made.append(lathe("badge_rim", [(0.0, r), (0.0026, r), (0.0036, r * 0.97), (0.0038, r * 0.92), (0.0034, r * 0.86), (0.001, r * 0.84)], M["gold"], segs=72, direction=(0, 0, 1)))
    made.append(lathe("badge_ring", [(0.001, r * 0.55), (0.0028, r * 0.54), (0.0028, r * 0.515), (0.001, r * 0.5)], M["gold"], segs=56, direction=(0, 0, 1)))
    for k in range(8):  # rays: wide at the ring, narrow at the rim, with a raised spine
        a = k * math.pi / 4
        c, t = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        z = Vector((0, 0, 1))
        a0, a1 = c * r * 0.5, c * r * 0.87
        v = [a0 + t * r * 0.2 + z * 0.001, a0 - t * r * 0.2 + z * 0.001, a1 - t * r * 0.035 + z * 0.001, a1 + t * r * 0.035 + z * 0.001, a0 + z * 0.0036, a1 + z * 0.0026]
        made.append(make("badge_ray", v, [(0, 4, 5, 3), (4, 1, 2, 5), (0, 1, 4), (2, 3, 5)], M["gold"]))
    w = r * 0.045
    q = lambda *pts: [Vector((x * r, y * r, 0.0026)) for x, y in pts]  # noqa: E731
    for line in (
        q((-0.33, -0.29), (-0.33, 0.29)),
        q((-0.37, 0.29), (-0.05, 0.29), (0.03, 0.15), (-0.05, 0.0), (-0.33, 0.0)),
        q((-0.17, 0.0), (0.03, -0.29)),
        q((0.14, -0.29), (0.14, 0.29)),
        q((0.12, 0.29), (0.35, 0.29)),
        q((0.14, 0.0), (0.31, 0.0)),
        q((0.12, -0.29), (0.35, -0.29)),
    ):
        made.append(tube("badge_letter", line, w, M["gold"], bend=r * 0.12, segs=8))
    at, n, _, _ = tree.ray_cast(P(px, py, s * 0.5), Vector((0, -s, 0)))
    n = n if n.y * s > 0 else -n
    across = Vector((-s, 0, 0))
    across = (across - n * across.dot(n)).normalized()
    up = n.cross(across)
    for o in made:
        for v in o.data.vertices:
            p = at + across * v.co.x + up * v.co.y
            hit, _, _, _ = tree.ray_cast(p + n * 0.05, -n)
            v.co = (hit or p) + n * v.co.z
    return made


def slab(name, cx, cy, hx, hy, z0, z1, face, rim, corner=0.02, tilt=0.0, pivot=None):
    """A horizontal rounded plate: an engine fin, dark with a machined edge."""
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(5):
            a = math.radians(a0 + k * 22.5)
            pts.append((cx + qx * (hx - corner) + math.cos(a) * corner, cy + qy * (hy - corner) + math.sin(a) * corner))
    n = len(pts)
    verts = [Vector((x, y, z)) for z in (z0, z1) for x, y in pts]
    if tilt:
        rot = Matrix.Rotation(tilt, 3, "Y")
        verts = [pivot + rot @ (v - pivot) for v in verts]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))] + [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
    return make(name, verts, faces, [face, rim], mats_by_face=[0, 0] + [1] * n)


class Loft:
    """A body with a traced side outline and a traced top-view outline, joined by shaped sections.
    `mid` is where on the height the body is widest; `up` and `lo` set how square the upper and
    lower halves are (2 = round); `dish(u)` lowers the top at its centre line."""

    def __init__(self, side, plan, mid=0.4, up=2.2, lo=3.2, dish=None):
        o = smooth_path(side, 900, closed=True)
        self.x0, self.x1 = o[:, 0].min(), o[:, 0].max()
        i, j = int(o[:, 0].argmin()), int(o[:, 0].argmax())
        run = lambda a, b: o[a : b + 1] if a <= b else np.vstack([o[a:], o[: b + 1]])  # noqa: E731
        r1, r2 = run(i, j), run(j, i)[::-1]
        top, bot = (r1, r2) if r1[:, 1].mean() < r2[:, 1].mean() else (r2, r1)
        fix = lambda r: (np.maximum.accumulate(r[:, 0]), r[:, 1])  # noqa: E731
        self.top, self.bot = fix(top), fix(bot)
        w = smooth_path(plan, 400)
        self.w = (np.maximum.accumulate(w[:, 0]), np.maximum(w[:, 1], 0))
        self.mid, self.up, self.lo, self.dish = mid, up, lo, dish

    def point(self, u, a, grow=0.0):
        """u: 0 rear to 1 front; a: angle round the section (90 degrees is the top)."""
        px = self.x0 + (self.x1 - self.x0) * u
        zt = (805 - np.interp(px, *self.top)) / PX
        zb = (805 - np.interp(px, *self.bot)) / PX
        w = np.interp(px, *self.w)
        zc = zb + (zt - zb) * self.mid
        c, s = math.cos(a), math.sin(a)
        e = 2 / (self.up if s >= 0 else self.lo)
        y = (w + grow) * math.copysign(abs(c) ** e, c)
        z = zc + ((zt - zc if s >= 0 else zc - zb) + grow) * math.copysign(abs(s) ** e, s)
        if self.dish and s > 0 and w > 0:
            z += self.dish(u) * (0.35 - max(0.0, 1 - (y / w) ** 2)) * s
        return Vector(((px - 755) / PX, y, z))

    def mesh(self, name, mat, nu=64, na=56, band=None):
        us = [(1 - math.cos(math.pi * i / nu)) / 2 for i in range(nu + 1)]
        verts = [self.point(u, 2 * math.pi * j / na) for u in us for j in range(na)]
        faces = grid_faces(nu + 1, na, wrap=True)
        idx = None
        if band:
            idx = [1 if band(us[k // na], (k % na + 0.5) / na * 360) else 0 for k in range(len(faces))]
        return make(name, verts, faces, mat, mats_by_face=idx, weld=1e-5)

    def line(self, name, a, u0, u1, r, mat, n=40, grow=0.0):
        """A bead or seam that follows the surface at a fixed place on the section."""
        pts = [self.point(u0 + (u1 - u0) * i / n, math.radians(a), grow) for i in range(n + 1)]
        return tube(name, pts, r, mat, bend=0.004, segs=6)


def guard(name, stations, M, n=56, m=18, square=2.5):
    """A mudguard: (crown x, crown y, edge x, edge y, half width) stations, swept into a rolled shell."""
    st = smooth_path(stations, n)
    verts = []
    for cx, cy, ex, ey, w in st:
        c, e = P(cx, cy), P(ex, ey)
        for j in range(m + 1):
            a = math.pi * j / m
            k = abs(math.sin(a)) ** (2 / square)
            q = e + (c - e) * k
            verts.append(Vector((q.x, w * math.copysign(abs(math.cos(a)) ** (2 / square), math.cos(a)), q.z)))
    obj = make(name, verts, grid_faces(n, m + 1), M["paint"])
    mod = obj.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = 0.004
    mod.offset = -1
    for s in (1, -1):  # rolled edge
        tube(name + "_lip", [P(e[2], e[3], s * e[4]) for e in st[::2]] + [P(st[-1][2], st[-1][3], s * st[-1][4])], 0.0035, M["paint"], bend=0.01, segs=6)
    return obj


# ---------------------------------------------------------------- the bike


def wheel(name, axle, M, tyre_r, rim_r, half_w, wall, spokes=36, hub_r=0.05, hub_w=0.06):
    """Tyre with a real section, separate white-wall rings, black rim, crossed spokes and hub.
    wall is (inner radius, outer radius) of the white ring."""
    h = tyre_r - rim_r
    half = [(half_w * 0.62, rim_r - 0.004), (half_w * 0.86, rim_r + h * 0.12), (half_w, rim_r + h * 0.42), (half_w * 0.985, rim_r + h * 0.6), (half_w * 0.88, rim_r + h * 0.8), (half_w * 0.62, rim_r + h * 0.94), (half_w * 0.3, rim_r + h * 0.99)]
    dense = [tuple(p) for p in smooth_path(half, 18)]
    groove = [(half_w * 0.22, tyre_r - 0.001), (half_w * 0.19, tyre_r - 0.005), (half_w * 0.15, tyre_r - 0.005), (half_w * 0.12, tyre_r)]
    right = dense + groove
    ring(name + "_tyre", axle, 0, right + [(-y, r) for y, r in reversed(right)], M["rubber"], segs=112)
    # the white ring sits just proud of the sidewall
    side = np.array(dense)
    order = np.argsort(side[:, 1])
    for s in (1, -1):
        prof = []
        for i in range(9):
            r = wall[0] + (wall[1] - wall[0]) * i / 8
            y = np.interp(r, side[order, 1], side[order, 0]) + (0.0015 if 0 < i < 8 else -0.001)
            prof.append((s * y, r))
        ring(name + "_white", axle, 0, prof, M["whitewall"], segs=112)
    w = half_w * 0.66
    ring(name + "_rim", axle, 0, [(-w, rim_r + 0.004), (-w * 1.03, rim_r - 0.004), (-w * 0.9, rim_r - 0.013), (-w * 0.45, rim_r - 0.019), (w * 0.45, rim_r - 0.019), (w * 0.9, rim_r - 0.013), (w * 1.03, rim_r - 0.004), (w, rim_r + 0.004)], M["gloss"], segs=112)
    ring(name + "_hub", axle, 0, [(-hub_w, 0.0), (-hub_w, hub_r * 0.8), (-hub_w * 0.9, hub_r), (-hub_w * 0.6, hub_r), (-hub_w * 0.5, hub_r * 0.62), (hub_w * 0.5, hub_r * 0.62), (hub_w * 0.6, hub_r), (hub_w * 0.9, hub_r), (hub_w, hub_r * 0.8), (hub_w, 0.0)], M["cast"], segs=40)
    for i in range(spokes):
        s = 1 if i % 2 else -1
        a = 2 * math.pi * i / spokes
        lead = 0.42 if (i // 2) % 2 else -0.42
        at = lambda ang, r, y: Vector((axle.x + math.cos(ang) * r, y, axle.z + math.sin(ang) * r))  # noqa: E731
        cylinder(name + "_spoke", at(a - lead, hub_r * 0.96, s * hub_w * 0.75), at(a, rim_r - 0.017, s * 0.008), 0.0021, M["chrome"], segs=5)
        cylinder(name + "_nipple", at(a, rim_r - 0.032, s * 0.0095), at(a, rim_r - 0.017, s * 0.008), 0.0034, M["alloy"], segs=6)


def brake(name, axle, y, r, band, M, holes=36, arms=6, hub=0.05):
    """A drilled rotor on a black carrier."""
    ring(name + "_disc", axle, y, [(-0.0025, r - band), (-0.0025, r), (0.0025, r), (0.0025, r - band), (-0.0025, r - band)], M["disc"], segs=80)
    for i in range(holes):
        for k, f in enumerate((0.28, 0.72)):
            a = 2 * math.pi * (i + 0.5 * k) / holes
            q = Vector((axle.x + math.cos(a) * (r - band * f), 0, axle.z + math.sin(a) * (r - band * f)))
            cylinder(name + "_hole", q + Vector((0, y - 0.0031, 0)), q + Vector((0, y + 0.0031, 0)), 0.0036, M["hole"], segs=7)
    ring(name + "_carrier", axle, y, [(-0.005, 0.0), (-0.005, hub), (0.004, hub), (0.004, 0.0)], M["black_metal"], segs=48)
    for i in range(arms):
        a = 2 * math.pi * i / arms + 0.3
        d = Vector((math.cos(a), 0, math.sin(a)))
        o = Vector((axle.x, y, axle.z))
        cylinder(name + "_arm", o + d * (hub - 0.005), o + d * (r - band + 0.006), 0.008, M["black_metal"], segs=8)


# traced outlines (photo pixels)
TANK = [(663, 377), (668, 364), (681, 347), (700, 330), (725, 314), (752, 301), (782, 289), (812, 281), (842, 276), (868, 275), (892, 280), (912, 289), (927, 301), (938, 318), (943, 340), (941, 362), (932, 381), (916, 393), (893, 398), (850, 398), (800, 396), (745, 394), (700, 391), (677, 387)]
TANK_PLAN = [(663, 0), (664, 0.028), (670, 0.05), (690, 0.074), (720, 0.096), (760, 0.118), (800, 0.133), (840, 0.142), (880, 0.143), (910, 0.133), (930, 0.108), (940, 0.068), (943, 0.03), (943.5, 0)]
SEAT = [(664, 354), (648, 356), (622, 363), (595, 370), (570, 375), (550, 376), (532, 373), (512, 364), (492, 352), (475, 343), (461, 340), (451, 344), (446, 353), (448, 366), (458, 380), (474, 394), (492, 406), (508, 419), (522, 430), (542, 430), (566, 422), (594, 413), (622, 404), (648, 394), (664, 386), (667, 370)]
SEAT_PLAN = [(445, 0), (446, 0.05), (450, 0.088), (462, 0.125), (482, 0.148), (505, 0.153), (530, 0.143), (560, 0.12), (590, 0.098), (620, 0.082), (648, 0.074), (660, 0.068), (666, 0.045), (667.5, 0)]
NACELLE = [(948, 243), (958, 232), (985, 220), (1008, 210), (1022, 210), (1034, 219), (1048, 225.5), (1064, 227), (1066, 281), (1064, 335), (1046, 331), (1030, 317), (1016, 296), (1002, 276), (984, 264), (962, 258)]
NACELLE_PLAN = [(947, 0), (949, 0.035), (958, 0.07), (976, 0.108), (996, 0.122), (1016, 0.12), (1036, 0.109), (1054, 0.1), (1064, 0.098), (1066.5, 0.098)]
SIDE_PANEL = [(484, 492), (490, 477), (506, 467), (540, 454), (572, 442), (594, 437), (610, 441), (619, 455), (622, 485), (621, 520), (614, 545), (600, 562), (582, 571), (567, 565), (545, 548), (518, 527), (494, 509)]
CASE = [(672, 600), (676, 565), (692, 542), (722, 534), (770, 535), (815, 538), (846, 552), (864, 578), (871, 604), (862, 630), (838, 650), (806, 667), (760, 672), (712, 670), (686, 650), (674, 626)]


def oval(cx, cy, rx, ry, n=24):
    return [(cx + math.cos(2 * math.pi * k / n) * rx, cy + math.sin(2 * math.pi * k / n) * ry) for k in range(n)]


def build(collection):
    global COLL
    COLL = collection
    M = mats()
    f = 1 / PX
    fx, rx = 1157, 353

    # ---- wheels: 19 inch front, 16 inch rear, white walls; front disc right, rear disc right, chain left
    part("frontwheel")
    wheel("front", FRONT_AXLE, M, 182 * f, 146 * f, 0.051, (148 * f, 163 * f))
    brake("front", FRONT_AXLE, -0.066, 87 * f, 21 * f, M, arms=8, hub=48 * f)
    for i in range(5):
        a = 2 * math.pi * i / 5 + 0.2
        bolt(1157 + math.cos(a) * 40, 623 + math.sin(a) * 40, -0.071, -1, M, 0.006)
    part("rearwheel")
    wheel("rear", REAR_AXLE, M, 179 * f, 124 * f, 0.066, (126 * f, 150 * f), hub_r=0.06)
    brake("rear", REAR_AXLE, -0.082, 78 * f, 20 * f, M, hub=36 * f)

    # ---- mudguards
    part("frame")
    guard("front_guard", [
        (1284, 460, 1282, 463, 0.02), (1272, 452, 1268, 470, 0.05), (1252, 441, 1246, 476, 0.066), (1226, 430, 1222, 474, 0.072),
        (1195, 422, 1190, 465, 0.074), (1157, 418, 1157, 461, 0.075), (1120, 420, 1125, 464, 0.075), (1085, 427, 1096, 473, 0.075),
        (1050, 441, 1069, 487, 0.075), (1020, 462, 1044, 506, 0.075), (995, 490, 1024, 530, 0.075), (975, 525, 1008, 560, 0.075),
        (962, 560, 999, 592, 0.075), (955, 600, 995, 624, 0.076), (953, 640, 992, 654, 0.078), (950, 688, 966, 686, 0.08)], M)
    guard("rear_guard", [
        (478, 560, 452, 566, 0.07), (470, 512, 440, 532, 0.08), (452, 468, 424, 500, 0.088), (425, 443, 402, 484, 0.09), (400, 433, 384, 477, 0.09), (375, 428, 367, 474, 0.09),
        (350, 427, 350, 474, 0.09), (320, 430, 326, 477, 0.09), (290, 438, 303, 484, 0.09), (262, 450, 281, 494, 0.09), (235, 466, 261, 508, 0.09),
        (210, 487, 243, 525, 0.09), (190, 510, 228, 543, 0.09), (171, 538, 214, 559, 0.09), (152, 578, 200, 570, 0.09)], M)
    for s in (1, -1):  # front stay
        cylinder("front_stay", P(1223, 478, s * 0.076), P(1184, 596, s * 0.07), 0.006, M["frame"], segs=10)
        bolt(1229, 464, s * 0.071, s, M, 0.007)
        bolt(991, 557, s * 0.0745, s, M, 0.007)
    # the steel hoop over the rear guard, down to the swingarm
    hoop = [P(300, 602, -0.118), P(254, 482, -0.112), P(240, 444, -0.098), P(239, 440, 0), P(240, 444, 0.098), P(254, 482, 0.112), P(300, 602, 0.118)]
    tube("hoop", hoop, 0.0078, M["steel"], bend=0.035)
    for s in (1, -1):
        cylinder("hoop_sleeve", P(241, 449, s * 0.102), P(253, 480, s * 0.112), 0.0125, M["frame"], segs=14, bevel=0.002)

    # ---- front end: black fork shrouds, polished sliders
    top, joint, foot = P(986, 252), P(1090, 482), P(1157, 632)
    d = (foot - top).normalized()
    for s in (1, -1):
        o = Vector((0, s * 0.096, 0))
        cylinder("fork_upper", top + o, joint + o, 0.0335, M["paint"], segs=28, bevel=0.004)
        cylinder("fork_seal", joint + o - d * 0.004, joint + o + d * 0.01, 0.0295, M["rubber"], segs=28, bevel=0.002)
        cylinder("fork_slider", joint + o + d * 0.008, foot + o, 0.0265, M["alloy"], segs=28, r2=0.0245, bevel=0.004)
        cylinder("axle_lug", FRONT_AXLE + Vector((-0.004, s * 0.07, -0.004)), FRONT_AXLE + Vector((-0.004, s * 0.122, -0.004)), 0.026, M["alloy"], segs=24, bevel=0.004)
        cylinder("axle_nut", FRONT_AXLE + Vector((0, s * 0.12, 0)), FRONT_AXLE + Vector((0, s * 0.13, 0)), 0.012, M["chrome"], segs=6)
        q = P(1130, 566, s * 0.1225)  # amber reflector on the slider
        plate("fork_reflector", [(1119, 551), (1127, 547), (1142, 580), (1134, 584)], 0.115, 0.1235, M["amber"], edge=0.002, n=24, s=s)
    for t, w in ((0.08, 0.02), (0.29, 0.024)):  # yokes
        c = top + (joint - top) * t
        cylinder("yoke", c + Vector((0, -0.105, 0)), c + Vector((0, 0.105, 0)), w, M["black_metal"], segs=16, bevel=0.004)
    cylinder("headstock", P(955, 262), P(1002, 366), 0.03, M["frame"], segs=20, bevel=0.004)
    # front caliper, behind the right fork leg, and its hose
    plate("front_caliper", [(1062, 590), (1070, 566), (1092, 562), (1100, 572), (1097, 606), (1088, 634), (1070, 634), (1062, 620)], 0.045, 0.102, M["black_metal"], edge=0.006, n=40, s=-1)
    for q in ((1080, 583), (1077, 614)):
        cylinder("caliper_piston", P(*q, -0.1), P(*q, -0.107), 0.016, M["gloss"], segs=20, bevel=0.002)
    plate("caliper_bridge", [(1090, 560), (1118, 548), (1136, 590), (1130, 612), (1100, 606)], 0.075, 0.088, M["alloy"], edge=0.003, s=-1)

    # ---- headlamp: black nacelle, chrome rim and peak, reflector behind glass
    part("headlamp")
    Loft(NACELLE, NACELLE_PLAN, mid=0.5, up=2.1, lo=2.0).mesh("nacelle", M["paint"], nu=48, na=48)
    lathe("lamp_rim", [(-0.014, LAMP_R - 0.002), (-0.012, LAMP_R + 0.003), (0.008, LAMP_R + 0.003), (0.018, LAMP_R - 0.003), (0.021, LAMP_R - 0.012), (0.014, LAMP_R - 0.014)], M["chrome"], segs=64, origin=LAMP)
    lathe("lamp_reflector", [(0.014, LAMP_R - 0.014), (0.002, LAMP_R * 0.74), (-0.006, LAMP_R * 0.5), (-0.01, LAMP_R * 0.3), (-0.011, 0.0)], M["reflector"], segs=64, origin=LAMP)
    for k in range(4):  # moulded rings in the reflector
        q = LAMP_R * (0.36 + 0.14 * k)
        lathe("lamp_reflector_ring", [(-0.006 + 0.0045 * k, q - 0.003), (-0.001 + 0.0045 * k, q), (-0.006 + 0.0045 * k, q + 0.003)], M["reflector"], segs=64, origin=LAMP)
    lathe("lamp_bulb", [(-0.01, 0.021), (-0.002, 0.021), (0.005, 0.015), (0.007, 0.0)], M["lens"], segs=32, origin=LAMP)
    lathe("lamp_glass", [(0.016, LAMP_R - 0.013), (0.022, LAMP_R * 0.72), (0.026, LAMP_R * 0.4), (0.0275, 0.0)], M["glass"], segs=64, origin=LAMP)
    # the peak over the lens
    verts, na, nr = [], 28, 5
    for k in range(nr + 1):
        for j in range(na + 1):
            a = math.radians(-66 + 132 * j / na)
            reach = 0.012 + 0.048 * max(0.0, math.cos(a * 90 / 66)) ** 0.8
            x = -0.012 + (reach + 0.012) * k / nr
            r = LAMP_R + 0.004 + 0.002 * k / nr
            verts.append(LAMP + Vector((x, math.sin(a) * r, math.cos(a) * r)))
    peak = make("lamp_peak", verts, grid_faces(nr + 1, na + 1), M["chrome"])
    mod = peak.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = 0.0025
    # instrument pod set into the top of the nacelle, facing the rider
    pod, face = P(984, 224), Vector((-0.42, 0, 0.9)).normalized()
    lathe("dial_pod", [(-0.03, 0.05), (0.004, 0.058), (0.01, 0.058), (0.013, 0.053), (0.01, 0.05)], M["chrome"], segs=48, origin=pod, direction=face)
    lathe("dial_face", [(0.0095, 0.051), (0.0095, 0.0)], M["dial"], segs=48, origin=pod, direction=face)
    for s in (1, -1):  # indicators on short stalks
        c = P(1022, 349, s * 0.178)
        cylinder("indicator_stalk", P(1028, 346, s * 0.12), c, 0.0065, M["black_metal"], segs=10)
        lathe("indicator", [(-0.03, 0.0), (-0.027, 0.009), (-0.014, 0.02), (0.004, 0.0255), (0.012, 0.0255)], M["gloss"], segs=28, origin=c)
        lathe("indicator_rim", [(0.01, 0.0262), (0.018, 0.0262), (0.02, 0.0235)], M["chrome"], segs=28, origin=c)
        lathe("indicator_lens", [(0.018, 0.0238), (0.026, 0.016), (0.029, 0.0)], M["amber"], segs=28, origin=c)

    # ---- handlebar: up from the clamp, out, and swept back to the grips
    part("bars")
    bar = []
    for s in (1, -1):
        half = [P(936, 252, s * 0.05), P(930, 226, s * 0.085), P(908, 166, s * 0.155), P(893, 147, s * 0.235), P(841, 161, s * 0.4)]
        bar.append(half if s == 1 else half[::-1])
    bar = bar[0][::-1] + bar[1][::-1]
    tube("handlebar", bar, 0.0125, M["chrome"], bend=0.05, segs=16)
    for s in (1, -1):
        cylinder("riser", P(952, 276, s * 0.05), P(934, 246, s * 0.05), 0.021, M["black_metal"], segs=16, bevel=0.004)
        a, b = P(873, 152.4, s * 0.3), P(841, 161, s * 0.4)
        g = (b - a).normalized()
        cylinder("grip", a, b, 0.0172, M["rubber"], segs=20, bevel=0.003)
        for k in range(5):
            q = a + (b - a) * (0.16 + 0.17 * k)
            cylinder("grip_rib", q, q + g * 0.006, 0.0186, M["rubber"], segs=20, bevel=0.0015)
        cylinder("bar_end", b, b + g * 0.012, 0.0165, M["alloy"], segs=20, bevel=0.003)
        cylinder("switch", a - g * 0.052, a - g * 0.004, 0.0225, M["black_metal"], segs=20, bevel=0.005)
        base = a - g * 0.03
        tube("lever", [base + Vector((0.03, 0, 0.004)), base + Vector((0.052, s * 0.03, 0.0)), b + Vector((0.052, -s * 0.03, 0.002)), b + Vector((0.04, 0, 0.0))], 0.0052, M["alloy"], bend=0.02, segs=8)
        cylinder("lever_perch", base, base + Vector((0.036, 0, 0.004)), 0.011, M["black_metal"], segs=12, bevel=0.003)
        # round mirrors on cranked stalks
        part("mirrors")
        foot_, c = P(877, 138, s * 0.268), P(849, 50, s * 0.375)
        cylinder("mirror_boot", foot_, P(877, 106, s * 0.268), 0.009, M["rubber"], segs=12, r2=0.0068)
        tube("mirror_stalk", [P(877, 108, s * 0.268), P(876, 62, s * 0.278), c + Vector((0.012, -s * 0.03, 0))], 0.0052, M["chrome"], bend=0.022, segs=10)
        look = Vector((-1, -s * 0.12, -0.04))
        lathe("mirror", [(-0.02, 0.0), (-0.018, 0.034), (-0.009, 0.059), (0.004, 0.068), (0.008, 0.068), (0.009, 0.0645)], M["chrome"], segs=96, origin=c, direction=look)
        lathe("mirror_glass", [(0.0082, 0.065), (0.0082, 0.0)], M["mirror"], segs=96, origin=c, direction=look)
        part("bars")
    cylinder("bar_clamp", P(934, 254, -0.075), P(934, 254, 0.075), 0.024, M["black_metal"], segs=18, bevel=0.005)
    cylinder("reservoir_mount", P(917, 144, -0.2), P(899, 156, -0.2), 0.013, M["black_metal"], segs=14, bevel=0.003)
    cylinder("reservoir", P(917, 146, -0.2), P(917, 119, -0.2), 0.0235, M["gloss"], segs=24, bevel=0.003)
    cylinder("reservoir_cap", P(917, 119, -0.2), P(917, 115, -0.2), 0.025, M["black_metal"], segs=24, bevel=0.002)
    tube("brake_hose", [P(908, 152, -0.2), P(925, 190, -0.17), P(955, 262, -0.125), P(1000, 360, -0.115), P(1008, 440, -0.09), P(1034, 518, -0.095), P(1064, 584, -0.09)], 0.0042, M["rubber"], bend=0.06, segs=8)
    tube("clutch_cable", [P(905, 158, 0.23), P(932, 214, 0.15), P(958, 300, 0.09), P(935, 400, 0.07), P(880, 520, 0.1), P(840, 545, 0.11)], 0.0038, M["rubber"], bend=0.08, segs=8)
    tube("throttle_cable", [P(886, 158, -0.27), P(930, 205, -0.15), P(950, 290, -0.07), P(910, 402, -0.05), P(760, 440, -0.05)], 0.0036, M["rubber"], bend=0.07, segs=8)

    # ---- tank: teardrop, widest near the front, flat underside; a quiet darker band low on each side
    part("tank")
    tank = Loft(TANK, TANK_PLAN, mid=0.36, up=2.15, lo=3.6)
    body = tank.mesh("tank", M["paint"], nu=88, na=90)
    for s in (1, -1):
        decal("tank_pattern", body, PATTERN_BOX, (698, 338, 930, 392), s, M["pattern"])
        badge(body, 866, 330.5, s, M)
    for a in (-34, 214):  # the seam where the two halves meet
        tank.line("tank_seam", a, 0.03, 0.965, 0.0028, M["paint"])
    cap, up_ = P(858, 277), Vector((-0.04, 0, 1)).normalized()
    lathe("filler_cap", [(-0.012, 0.04), (0.003, 0.04), (0.007, 0.036), (0.008, 0.024), (0.013, 0.022), (0.014, 0.0)], M["alloy"], segs=40, origin=cap, direction=up_)

    # ---- seat: one low solo seat, dipped, narrow at the tank and wide at the back
    part("seat")
    seat = Loft(SEAT, SEAT_PLAN, mid=0.45, up=3.0, lo=2.4, dish=lambda u: 0.02 * math.sin(math.pi * min(1, u * 1.15)) ** 2)
    seat.mesh("seat", M["leather"], nu=64, na=56)
    for a in (38, 142):
        seat.line("seat_piping", a, 0.045, 0.975, 0.0022, M["stitch"])
    for u in (0.3, 0.42):  # two cross seams in the dip
        pts = [seat.point(u, math.radians(38 + 104 * k / 16)) for k in range(17)]
        tube("seat_seam", pts, 0.0014, M["stitch"], bend=0.004, segs=5)
    for s in (1, -1):
        coil("seat_spring", P(486, 440, s * 0.075), P(490, 406, s * 0.075), 0.017, 4, 0.0036, M["chrome"])

    # ---- side covers: the round air box and the shaped triangular panel, both sides
    part("sidebox")
    for s in (1, -1):
        lid = plate("airbox", oval(680, 465, 43, 60), 0.0, 0.13, M["paint"], edge=0.018, crown=0.006, s=s)
        decal("airbox_pattern", lid, PATTERN_BOX, (642, 410, 718, 520), s, M["pattern"])
        o = [P(680 + math.cos(a) * 40.5, 465 + math.sin(a) * 57.5, s * 0.1245) for a in np.linspace(0, 2 * math.pi, 49)]
        tube("airbox_bead", o, 0.0034, M["gloss"], bend=0.004, segs=6)
        cover = plate("side_panel", SIDE_PANEL, 0.03, 0.128, M["paint"], edge=0.02, crown=0.008, s=s)
        decal("side_pattern", cover, PATTERN_BOX, (496, 516, 612, 566), s, M["pattern"])
        decal("side_lettering", cover, LETTER_BOX, LETTER_BOX, s, M["lettering"], lift=0.0009, read=True)
        cylinder("panel_lock", P(599, 454, s * 0.12), P(599, 454, s * 0.1345), 0.0145, M["alloy"], segs=24, bevel=0.003)
        cylinder("panel_lock_core", P(599, 454, s * 0.134), P(599, 454, s * 0.1365), 0.006, M["black_metal"], segs=12)

    # ---- engine: finned single, round covers
    part("engine")
    for s in (1, -1):
        plate("crankcase", CASE, 0.0, 0.1, M["cast"], edge=0.018, s=s)
        plate("gearbox", [(632, 590), (640, 555), (668, 535), (705, 535), (712, 600), (706, 664), (668, 668), (642, 640)], 0.0, 0.085, M["cast"], edge=0.016, s=s)
        plate("engine_foot", [(700, 655), (840, 648), (858, 662), (838, 682), (700, 684), (672, 672)], 0.0, 0.07, M["cast"], edge=0.012, s=s)
    # right: the big round cover and the timing cover beside it
    plate("cover_right", [(680, 600), (686, 566), (706, 549), (735, 545), (768, 550), (800, 546), (830, 553), (852, 574), (862, 602), (852, 628), (824, 642), (790, 644), (760, 650), (724, 652), (694, 636)], 0.09, 0.122, M["gloss"], edge=0.012, s=-1)
    c = P(733, 598, -0.118)
    lathe("clutch_cover", [(0.0, 0.074), (0.014, 0.0725), (0.019, 0.068), (0.019, 0.064), (0.016, 0.062), (0.017, 0.03), (0.018, 0.0)], M["gloss"], segs=56, origin=c, direction=(0, -1, 0))
    plate("timing_cover", [(780, 578), (792, 560), (812, 557), (828, 566), (846, 586), (854, 606), (842, 624), (816, 632), (790, 626), (778, 604)], 0.115, 0.134, M["gloss"], edge=0.008, crown=0.004, s=-1)
    lathe("oil_filter", [(0.0, 0.037), (0.008, 0.036), (0.011, 0.031), (0.01, 0.0)], M["gloss"], segs=36, origin=P(804, 580, -0.132), direction=(0, -1, 0))
    for q in ((690, 578), (688, 618), (706, 643), (752, 646), (776, 556), (822, 553), (848, 572), (859, 600), (846, 628), (800, 640)):
        bolt(*q, -0.119, -1, M, 0.0055)
    # left: two tall covers, the front one carrying the alternator
    plate("cover_left", [(684, 604), (690, 566), (716, 548), (752, 552), (764, 580), (766, 618), (752, 646), (720, 652), (694, 638)], 0.09, 0.128, M["gloss"], edge=0.016, crown=0.004, s=1)
    plate("alternator_cover", [(772, 610), (778, 572), (770, 540), (784, 530), (806, 538), (836, 552), (858, 580), (864, 610), (850, 640), (818, 656), (786, 646)], 0.09, 0.126, M["gloss"], edge=0.016, crown=0.004, s=1)
    lathe("alternator_boss", [(0.0, 0.022), (0.006, 0.021), (0.008, 0.017), (0.008, 0.0)], M["alloy"], segs=28, origin=P(822, 604, 0.128), direction=(0, 1, 0))
    for q in ((700, 562), (692, 630), (744, 648), (778, 640), (846, 640), (860, 588), (806, 542)):
        bolt(*q, 0.118, 1, M, 0.0055)
    # cylinder: a compact dark fin stack, the head's fins with machined edges; leans very slightly forward
    tilt, pv = math.radians(2.0), P(808, 535)
    cx = P(808, 0).x
    lift = lambda py: P(0, py).z  # noqa: E731
    slab("barrel", cx, 0, 0.072, 0.072, lift(540), lift(430), M["cast"], M["cast"], corner=0.035, tilt=tilt, pivot=pv)
    slab("barrel_base", cx, 0, 0.082, 0.082, lift(541), lift(526), M["cast"], M["cast"], corner=0.03, tilt=tilt, pivot=pv)
    for i in range(7):
        z = lift(523 - i * 6.4)
        slab("fin", cx, 0, 0.096, 0.097, z - 0.0022, z + 0.0022, M["cast"], M["steel"] if i == 6 else M["cast"], corner=0.03, tilt=tilt, pivot=pv)
    slab("head", cx, 0, 0.08, 0.08, lift(482), lift(426), M["cast"], M["cast"], corner=0.03, tilt=tilt, pivot=pv)
    for i in range(6):
        z = lift(476 - i * 8.6)
        slab("head_fin", cx, 0, 0.104 - 0.001 * i, 0.104, z - 0.0024, z + 0.0024, M["cast"], M["fin_edge"], corner=0.026, tilt=tilt, pivot=pv)
    for s in (1, -1):  # the spark plug bay breaks the fins at the middle
        plate("plug_bay", [(798, 418), (816, 418), (817, 466), (797, 466)], 0.06, 0.1045, M["cast"], edge=0.003, n=32, s=s)
        cylinder("plug_cap", P(807, 456, s * 0.1), P(808, 428, s * 0.111), 0.0085, M["rubber"], segs=12, bevel=0.002)
    slab("rocker_box", cx + 0.004, 0, 0.09, 0.082, lift(429), lift(411), M["gloss"], M["gloss"], corner=0.03, tilt=tilt, pivot=pv)
    slab("rocker_cap", cx + 0.004, 0, 0.074, 0.066, lift(411), lift(403), M["gloss"], M["gloss"], corner=0.03, tilt=tilt, pivot=pv)
    cylinder("intake", P(758, 452, -0.0), P(716, 452, 0.0), 0.03, M["rubber"], segs=24, bevel=0.004)
    cylinder("throttle_body", P(748, 452), P(730, 452), 0.038, M["black_metal"], segs=24, bevel=0.004)
    lathe("carb_dome", [(-0.02, 0.034), (0.012, 0.034), (0.024, 0.026), (0.028, 0.0)], M["black_metal"], segs=32, origin=P(730, 512, 0), direction=(0, 0, 1))
    for s in (1, -1):
        plate("breather", [(716, 470), (756, 470), (764, 500), (752, 530), (712, 530), (704, 500)], 0.0, 0.045, M["cast"], edge=0.01, s=s)
    cylinder("starter", P(722, 526, 0.0), P(760, 526, 0.0), 0.028, M["cast"], segs=24, bevel=0.006)
    tube("oil_line", [P(700, 532, -0.09), P(770, 532, -0.098), P(840, 534, -0.095), P(876, 534, -0.06)], 0.0042, M["alloy"], bend=0.02, segs=8)

    # ---- exhaust: header sweeps down from the head and back into a long, low, straight silencer
    part("exhaust")
    tube("header", [P(858, 453, -0.05), P(906, 453, -0.085), P(936, 470, -0.115), P(930, 520, -0.128), P(893, 632, -0.146), P(878, 682, -0.152), P(836, 684, -0.158), P(790, 681, -0.16)], 0.026, M["pipe"], bend=0.05, segs=22)
    cylinder("header_flange", P(858, 453, -0.05), P(872, 453, -0.06), 0.036, M["black_metal"], segs=24, bevel=0.004)
    a, b = P(822, 684, -0.158), P(508, 674, -0.164)
    cylinder("link_pipe", a, b, 0.0295, M["pipe"], segs=32, r2=0.0345, bevel=0.003)
    verts, na = [], 40  # silencer: domed front, slash-cut end
    axis0, axis1 = P(520, 673, -0.166), P(236, 659, -0.17)
    rows = [(0.0, 0.034), (0.006, 0.043), (0.016, 0.0475), (0.04, 0.049), (0.5, 0.0485), (0.985, 0.0475), (1.0, 0.0465), (1.0, 0.041), (0.93, 0.040), (0.93, 0.0)]
    for t, r in rows:
        c = axis0 + (axis1 - axis0) * t
        for j in range(na):
            th = 2 * math.pi * j / na
            slash = -0.5 * math.sin(th) * r * min(1.0, max(0.0, (t - 0.5) * 2.2))
            verts.append(c + Vector((slash, math.cos(th) * r, math.sin(th) * r)))
    make("silencer", verts, grid_faces(len(rows), na, wrap=True), M["pipe"], weld=1e-6)
    along = (axis1 - axis0).normalized()
    for t in (0.055, 0.86):
        c = axis0 + (axis1 - axis0) * t
        cylinder("silencer_band", c, c + along * 0.008, 0.0502, M["black_metal"], segs=40, bevel=0.0015)
    for px, py, y in ((747, 690, -0.19), (563, 678, -0.198), (433, 667, -0.2165)):
        bolt(px, py, y, -1, M, 0.0065)

    # ---- frame
    part("frame")
    tube("backbone", [P(965, 300), P(900, 372), P(760, 392), P(655, 402), P(610, 440), P(620, 560), P(645, 600)], 0.024, M["frame"], bend=0.05, segs=14)
    tube("downtube", [P(972, 330), P(938, 455), P(905, 570), P(872, 640)], 0.0185, M["frame"], bend=0.05, segs=16)
    for s in (1, -1):
        plate("gusset", [(912, 402), (955, 345), (984, 356), (962, 400), (936, 462), (926, 440)], 0.012, 0.022, M["frame"], edge=0.002, s=s)
        # the loop that frames the side panel, then runs down to the footrest
        tube("loop", [P(648, 402, s * 0.07), P(560, 436, s * 0.118), P(484, 465, s * 0.124), P(466, 498, s * 0.124), P(500, 536, s * 0.126), P(664, 664, s * 0.12)], 0.0112, M["frame"], bend=0.035, segs=14)
        plate("shock_bracket", [(436, 432), (446, 421), (468, 420), (496, 430), (516, 446), (496, 458), (480, 468), (472, 484), (462, 474), (456, 458), (442, 450)], 0.104, 0.112, M["frame"], edge=0.002, s=s)
        cylinder("bracket_hole", P(464, 445, s * 0.1115), P(464, 445, s * 0.1125), 0.0145, M["hole"], segs=20)
        # swingarm and pivot
        plate("swingarm", [(300, 612), (360, 606), (470, 600), (590, 594), (640, 584), (656, 597), (640, 610), (590, 614), (470, 626), (360, 638), (300, 638), (290, 625)], 0.094, 0.116, M["frame"], edge=0.005, n=90, s=s)
        plate("pivot_plate", [(588, 590), (622, 579), (648, 577), (661, 590), (656, 608), (634, 630), (610, 612)], 0.112, 0.121, M["frame"], edge=0.003, s=s)
        cylinder("pivot", P(645, 597, s * 0.12), P(645, 597, s * 0.13), 0.0185, M["chrome"], segs=24, bevel=0.004)
        plate("hanger", [(292, 606), (300, 592), (326, 590), (340, 602), (334, 616), (300, 618)], 0.112, 0.121, M["steel"], edge=0.002, s=s)
        for q in ((303, 604), (328, 604)):
            bolt(*q, s * 0.121, s, M, 0.007)
        cylinder("rear_axle", P(353, 626, s * 0.1), P(353, 626, s * 0.126), 0.013, M["alloy"], segs=6)
        tube("peg_strut", [P(512, 546, s * 0.124), P(470, 606, s * 0.13)], 0.0085, M["steel"], segs=12)
        cylinder("rear_peg", P(446, 556, s * 0.134), P(470, 604, s * 0.134), 0.0145, M["rubber"], segs=16, bevel=0.004)
        # twin shocks: sleeve, exposed spring, damper; top end forward
        hi, lo = P(437, 441, s * 0.136), P(364, 597, s * 0.136)
        e = lo - hi
        cylinder("shock_sleeve", hi + e * 0.05, hi + e * 0.37, 0.0262, M["black_metal"], segs=24, bevel=0.004)
        cylinder("shock_rod", hi + e * 0.3, hi + e * 0.86, 0.013, M["black_metal"], segs=16)
        coil("shock_spring", hi + e * 0.37, hi + e * 0.82, 0.0255, 6, 0.0046, M["alloy"])
        cylinder("shock_foot", hi + e * 0.8, hi + e * 0.95, 0.0225, M["black_metal"], segs=20, bevel=0.004)
        for q in (hi, lo):
            cylinder("shock_eye", q + Vector((0, -s * 0.024, 0)), q + Vector((0, s * 0.02, 0)), 0.0135, M["black_metal"], segs=18, bevel=0.003)
            cylinder("shock_nut", q + Vector((0, s * 0.019, 0)), q + Vector((0, s * 0.027, 0)), 0.0085, M["alloy"], segs=6)
        # rider's peg
        cylinder("peg", P(842, 646, s * 0.1), P(850, 640, s * 0.235), 0.0135, M["rubber"], segs=18, bevel=0.004)
        cylinder("peg_mount", P(842, 646, s * 0.07), P(842, 646, s * 0.12), 0.017, M["black_metal"], segs=16, bevel=0.003)
    # the solid middle under the seat: battery tray, wiring, air box body
    plate("core", [(500, 440), (640, 410), (650, 440), (650, 590), (600, 600), (560, 560), (505, 520)], 0.0, 0.075, M["cast"], edge=0.01, s=1)
    plate("core", [(500, 440), (640, 410), (650, 440), (650, 590), (600, 600), (560, 560), (505, 520)], 0.0, 0.075, M["cast"], edge=0.01, s=-1)
    plate("seat_pan", [(500, 418), (522, 436), (580, 424), (650, 402), (650, 392), (580, 410), (524, 424)], 0.0, 0.07, M["cast"], edge=0.004, s=1)
    plate("seat_pan", [(500, 418), (522, 436), (580, 424), (650, 402), (650, 392), (580, 410), (524, 424)], 0.0, 0.07, M["cast"], edge=0.004, s=-1)
    # rear caliper (right), brake pedal (right), gear lever (left)
    plate("rear_caliper", [(300, 548), (316, 536), (338, 542), (342, 566), (336, 592), (312, 594), (300, 574)], 0.07, 0.112, M["black_metal"], edge=0.007, s=-1)
    bolt(318, 567, -0.112, -1, M, 0.008)
    tube("brake_pedal", [P(818, 634, -0.12), P(850, 650, -0.19), P(888, 640, -0.205)], 0.0065, M["black_metal"], bend=0.02, segs=10)
    cylinder("pedal_pad", P(886, 640, -0.178), P(886, 640, -0.232), 0.009, M["rubber"], segs=12, bevel=0.002)
    tube("gear_lever", [P(800, 640, 0.13), P(850, 652, 0.17), P(900, 636, 0.18)], 0.0055, M["steel"], bend=0.02, segs=10)
    cylinder("gear_pad", P(900, 636, 0.165), P(900, 636, 0.215), 0.0085, M["rubber"], segs=12, bevel=0.002)
    # final drive on the left: sprocket, chain, guard
    part("rearwheel")
    R0, R1, y = 0.092, 0.036, 0.084
    ring("rear_sprocket", REAR_AXLE, y, [(-0.003, 0.05), (-0.003, R0 - 0.004), (0.003, R0 - 0.004), (0.003, 0.05)], M["steel"], segs=48)
    A, B = REAR_AXLE, P(645, 604)
    dirn = (B - A).normalized()
    nrm = Vector((-dirn.z, 0, dirn.x))
    path = [A + nrm * R0 + Vector((0, y, 0)), B + nrm * R1 + Vector((0, y, 0))]
    th0 = math.atan2(nrm.z, nrm.x)
    path += [B + Vector((math.cos(th0 - k / 8 * math.pi) * R1, y, math.sin(th0 - k / 8 * math.pi) * R1)) for k in range(1, 9)]
    path += [A - nrm * R0 + Vector((0, y, 0))]
    path += [A + Vector((math.cos(th0 + math.pi - k / 16 * math.pi) * R0, y, math.sin(th0 + math.pi - k / 16 * math.pi) * R0)) for k in range(1, 17)]
    total = sum((path[i + 1] - path[i]).length for i in range(len(path) - 1))
    count, done, seg = 104, 0.0, 0
    vs, fs = [], []
    for k in range(count):
        want = total * k / count
        while seg < len(path) - 2 and done + (path[seg + 1] - path[seg]).length < want:
            done += (path[seg + 1] - path[seg]).length
            seg += 1
        v = (path[seg + 1] - path[seg]).normalized()
        c = path[seg] + v * (want - done)
        u = Vector((-v.z, 0, v.x))
        hw = 0.0065 if k % 2 else 0.0045
        i0 = len(vs)
        for sy in (-1, 1):
            for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                vs.append(c + v * sa * 0.0072 + u * sb * 0.0055 + Vector((0, sy * hw, 0)))
        fs += [tuple(i0 + q for q in quad) for quad in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
    make("rear_chain", vs, fs, M["steel"])
    part("frame")
    plate("chain_guard", [(330, 566), (400, 568), (520, 578), (600, 580), (600, 588), (520, 588), (400, 580), (330, 578)], 0.074, 0.098, M["frame"], edge=0.003, s=1)

    # ---- tail lamp and rear indicators, on a bracket off the guard
    c = P(190, 470)
    lathe("tail_body", [(0.028, 0.0), (0.026, 0.016), (0.008, 0.034), (-0.022, 0.0435), (-0.044, 0.0445)], M["gloss"], segs=40, origin=c)
    lathe("tail_rim", [(-0.042, 0.0452), (-0.052, 0.0452), (-0.055, 0.041)], M["chrome"], segs=40, origin=c)
    lathe("tail_lens", [(-0.052, 0.0415), (-0.062, 0.034), (-0.067, 0.018), (-0.068, 0.0)], M["tail"], segs=40, origin=c)
    plate("tail_bracket", [(180, 488), (212, 470), (226, 474), (214, 498), (190, 522), (172, 524)], 0.0, 0.03, M["frame"], edge=0.004, s=1)
    plate("tail_bracket", [(180, 488), (212, 470), (226, 474), (214, 498), (190, 522), (172, 524)], 0.0, 0.03, M["frame"], edge=0.004, s=-1)
    cylinder("tail_bar", P(178, 516, -0.12), P(178, 516, 0.12), 0.0065, M["frame"], segs=12)
    for s in (1, -1):
        c = P(172, 516, s * 0.135)
        lathe("rear_indicator", [(0.03, 0.0), (0.027, 0.009), (0.014, 0.02), (-0.004, 0.0255), (-0.01, 0.0255)], M["gloss"], segs=28, origin=c)
        lathe("rear_indicator_rim", [(-0.009, 0.0262), (-0.017, 0.0262), (-0.019, 0.0235)], M["chrome"], segs=28, origin=c)
        lathe("rear_indicator_lens", [(-0.017, 0.0238), (-0.025, 0.016), (-0.028, 0.0)], M["amber"], segs=28, origin=c)
    return M


def side_stand(collection, lean, M):
    """The side stand, in world space so it meets the ground under the leaning bike."""
    global COLL
    COLL = collection
    part("frame")
    pivot = Matrix.Rotation(lean, 3, "X") @ P(700, 676, 0.1)
    foot = Vector((pivot.x - 0.075, pivot.y + 0.15, 0.008))
    tube("stand", [pivot, pivot + (foot - pivot) * 0.6 + Vector((0.01, 0.004, 0)), foot], 0.0095, M["frame"], bend=0.05, segs=12)
    lathe("stand_foot", [(-0.006, 0.0), (-0.006, 0.024), (0.004, 0.024), (0.006, 0.0)], M["frame"], segs=20, origin=foot, direction=(0, 0, 1))
