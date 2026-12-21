"""Builds the Kitbag Akihabara shop in Blender (headless) and exports a GLB.

    TEX=<textures dir> OUT=assets/shop.glb blender --background --factory-startup --python tools/build_shop.py
    (or `python tools/build_shop.py` with `pip install bpy`; the export is already Draco + WebP compressed)

Axes: Blender Z-up. The shop runs along +Y; the five counters stand against the left wall (x = -3.6)
and face +X. Three.js sees (x, z, -y). Animated parts are separate named nodes (<tool>_reel_a, ...).
"""
import bpy, bmesh, math, os, random
from mathutils import Matrix

TEX = os.environ['TEX']
OUT = os.environ['OUT']
R = random.Random(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ------------------------------------------------------------------ materials
_img = {}
_mat = {}


def image(name, data=False):
    key = (name, data)
    if key not in _img:
        im = bpy.data.images.load(os.path.join(TEX, name + '.png'))
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        im.pack()
        _img[key] = im
    return _img[key]


def M(name, tex=None, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, normal=True, nstr=0.6,
      emit=None, emit_k=1.0, alpha=None, ior=None, uv=False):
    if name in _mat:
        return _mat[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Base Color'].default_value = (*color, 1)
    if uv and not tex:  # a linked image makes the exporter write UVs (the runtime swaps in canvas textures)
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = image('rubber')
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(tex)
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if normal and os.path.exists(os.path.join(TEX, tex + '_n.png')):
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = image(tex + '_n', True)
            nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstr
            nt.links.new(n.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_k
    if alpha is not None:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    _mat[name] = m
    return m


MUTE = 0.82  # how far every paint colour is pulled toward its own grey, for a quiet, minimal palette


def hexc(h):
    rgb = ((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255
    grey = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]
    return tuple((c + (grey * k - c) * MUTE) ** 2.2 for c, k in zip(rgb, (1.05, 1.0, 0.92)))


# shared materials
PL_BEIGE = lambda: M('plastic_beige', 'plastic_beige', rough=0.45)
PL_CREAM = lambda: M('plastic_cream', 'plastic_cream', rough=0.42)
PL_GREY = lambda: M('plastic_grey', 'plastic_grey', rough=0.4)
PL_BLACK = lambda: M('plastic_black', 'plastic_black', rough=0.38)
PL_BLUE = lambda: M('plastic_blue', 'plastic_blue', rough=0.4)
METAL = lambda: M('metal_brushed', 'metal_brushed', rough=0.32, metal=1.0, nstr=0.8)
METAL_D = lambda: M('metal_dark', 'metal_dark', rough=0.38, metal=0.9, nstr=0.8)
WOOD_D = lambda: M('wood_dark', 'wood_dark', rough=0.62, nstr=0.8)
WOOD_L = lambda: M('wood_light', 'wood_light', rough=0.55, nstr=0.8)
RUBBER = lambda: M('rubber', 'rubber', rough=0.9)
CARD = lambda: M('cardboard', 'cardboard', rough=0.9)
GLASS = lambda: M('glass_dark', color=(0.01, 0.02, 0.03), rough=0.05, metal=0.0, alpha=0.82)


def solid(name, h, rough=0.5, metal=0.0):
    return M(name, color=hexc(h), rough=rough, metal=metal)


def glow(name, h, k=3.0):
    return M(name, color=(0.02, 0.02, 0.02), emit=hexc(h), emit_k=k, rough=0.4)


# ------------------------------------------------------------------ geometry helpers
def _finish(bm, tile, sharp=35, uv='box', disc_r=None):
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(sharp))
    for f in bm.faces:
        f.smooth = True
    lay = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            if uv == 'disc' and ax == 2 and disc_r:
                l[lay].uv = (c.x / (2 * disc_r) + 0.5, c.y / (2 * disc_r) + 0.5)
            else:
                u, v = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[ax]
                l[lay].uv = (u / tile, v / tile)


def _obj(name, bm, mat, parent, loc, rot):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.location = loc; ob.rotation_euler = rot
    if mat: me.materials.append(mat)
    if parent: ob.parent = parent
    return ob


def empty(name, loc=(0, 0, 0), parent=None, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.location = loc; e.rotation_euler = rot
    if parent: e.parent = parent
    return e


def box(name, size, loc, mat, parent=None, bevel=0.006, seg=2, rot=(0, 0, 0), tile=0.6, taper=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
        if taper and v.co.x < 0:
            v.co.y *= taper; v.co.z *= taper
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) / 2.6), segments=seg, affect='EDGES')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _finish(bm, tile)
    return _obj(name, bm, mat, parent, loc, rot)


def cyl(name, r, depth, loc, mat, parent=None, axis='z', seg=28, bevel=0.0, r2=None, tile=0.6, uv='box'):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=(r if r2 is None else r2), depth=depth)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, r / 2.5, depth / 2.5), segments=1, affect='EDGES')
    if axis == 'x':
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'Y'), verts=bm.verts)
    elif axis == 'y':
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'X'), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _finish(bm, tile, uv=uv, disc_r=r)
    return _obj(name, bm, mat, parent, loc, (0, 0, 0))


def torus(name, R_, r, loc, mat, parent=None, axis='z', seg=36, rseg=10):
    bm = bmesh.new()
    verts = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring = []
        for j in range(rseg):
            b = 2 * math.pi * j / rseg
            rad = R_ + r * math.cos(b)
            ring.append(bm.verts.new((rad * math.cos(a), rad * math.sin(a), r * math.sin(b))))
        verts.append(ring)
    for i in range(seg):
        for j in range(rseg):
            bm.faces.new((verts[i][j], verts[(i + 1) % seg][j], verts[(i + 1) % seg][(j + 1) % rseg], verts[i][(j + 1) % rseg]))
    if axis == 'x':
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'Y'), verts=bm.verts)
    elif axis == 'y':
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'X'), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _finish(bm, 0.3, sharp=80)
    return _obj(name, bm, mat, parent, loc, (0, 0, 0))


def quad(name, w, h, loc, mat, parent=None, rot=(0, 0, 0)):
    """Vertical quad facing +X, UV 0..1."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((0, -w / 2, -h / 2), (0, w / 2, -h / 2), (0, w / 2, h / 2), (0, -w / 2, h / 2))]
    f = bm.faces.new(vs)
    lay = bm.loops.layers.uv.verify()
    for l, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[lay].uv = uv
    f.smooth = True
    return _obj(name, bm, mat, parent, loc, rot)


def screen(name, w, h, loc, mat, parent=None, bulge=0.012, nx=10, ny=8):
    bm = bmesh.new()
    g = [[None] * (nx + 1) for _ in range(ny + 1)]
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            x = bulge * (1 - ((2 * u - 1) ** 2 + (2 * v - 1) ** 2) / 2)
            g[j][i] = bm.verts.new((x, (u - 0.5) * w, (v - 0.5) * h))
    lay = bm.loops.layers.uv.verify()
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
            f.smooth = True
            for l in f.loops:
                c = l.vert.co
                l[lay].uv = (c.y / w + 0.5, c.z / h + 0.5)
    return _obj(name, bm, mat, parent, loc, (0, 0, 0))


# ------------------------------------------------------------------ a CRT monitor (used on every counter and on the shelves)
def crt(prefix, loc, parent, s=1.0, screen_mat=None, lit=True):
    g = empty(prefix + '_crt', loc, parent)
    box(prefix + '_bezel', (0.14 * s, 0.84 * s, 0.66 * s), (0.12 * s, 0, 0), PL_BEIGE(), g, bevel=0.025 * s, seg=3)
    box(prefix + '_shell', (0.5 * s, 0.66 * s, 0.52 * s), (-0.2 * s, 0, 0), PL_BEIGE(), g, bevel=0.03 * s, seg=3, taper=0.62)
    box(prefix + '_recess', (0.02 * s, 0.7 * s, 0.54 * s), (0.185 * s, 0, 0.01 * s), RUBBER(), g, bevel=0.01 * s)
    screen(prefix + '_screen', 0.64 * s, 0.48 * s, (0.196 * s, 0, 0.01 * s), screen_mat or M('crt_dead', color=(0.02, 0.03, 0.05), rough=0.1, uv=True), g)
    for k in range(5):  # speaker grille
        box(f'{prefix}_grille{k}', (0.01 * s, 0.015 * s, 0.07 * s), (0.2 * s, (-0.34 + k * 0.03) * s, -0.26 * s), METAL_D(), g, bevel=0.002)
    cyl(prefix + '_knob_a', 0.022 * s, 0.025 * s, (0.2 * s, 0.3 * s, -0.255 * s), METAL_D(), g, axis='x', seg=16, bevel=0.003)
    cyl(prefix + '_knob_b', 0.022 * s, 0.025 * s, (0.2 * s, 0.35 * s, -0.255 * s), METAL_D(), g, axis='x', seg=16, bevel=0.003)
    box(prefix + '_pled', (0.01 * s, 0.014 * s, 0.014 * s), (0.2 * s, 0.25 * s, -0.255 * s), glow('led_green', 0x40ff70, 4) if lit else PL_BLACK(), g, bevel=0.001)
    for k in range(7):  # rear vents
        box(f'{prefix}_vent{k}', (0.22 * s, 0.012 * s, 0.01 * s), (-0.2 * s, (-0.15 + k * 0.05) * s, 0.2 * s), RUBBER(), g, bevel=0.001, taper=None)
    return g


# ------------------------------------------------------------------ stations
STATIONS = [('bgremove', 0xff4fa0), ('image', 0x41e6ff), ('mp3', 0xffd23f), ('flac', 0x7dffb0), ('video', 0xb98cff)]
TOP = 0.88


def feet(prefix, g, sx, sy, z=TOP):
    for i, (a, b) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1))):
        cyl(f'{prefix}_foot{i}', 0.025, 0.02, (a * (sx / 2 - 0.06), b * (sy / 2 - 0.06), z + 0.01), RUBBER(), g, seg=12)


# ---- detail helpers
def rbox(name, size, loc, mat, parent=None, r=0.05, edge=0.012, rot=(0, 0, 0), tile=0.6):
    """Moulded-plastic box: big radius on the upright corners, small one on the top and bottom rims."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    up = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > size[2] * 0.5]
    bmesh.ops.bevel(bm, geom=up, offset=min(r, min(size[0], size[1]) / 2.2), segments=6, affect='EDGES', profile=0.5)
    if edge > 0:
        bm.normal_update()
        rim = [e for e in bm.edges if len(e.link_faces) == 2 and any(abs(f.normal.z) > 0.9 for f in e.link_faces)
               and not all(abs(f.normal.z) > 0.9 for f in e.link_faces)]
        bmesh.ops.bevel(bm, geom=rim, offset=min(edge, size[2] / 2.6), segments=3, affect='EDGES', profile=0.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _finish(bm, tile, sharp=50)
    return _obj(name, bm, mat, parent, loc, rot)


FACE = {'+x': (0, 0, 0), '-y': (0, 0, -math.pi / 2), '+z': (0, -math.pi / 2, 0)}


def label(name, tex, w, h, loc, parent, face='+x'):
    return quad(name, w, h, loc, M(tex, tex, rough=0.45, normal=False), parent, rot=FACE[face])


def knob(name, r, loc, parent, axis='x', mat=None, mark=True):
    """Knurled dial on the front (+X) face."""
    mat = mat or METAL()
    x, y, z = loc
    cyl(name + '_skirt', r * 1.25, 0.008, (x, y, z), PL_BLACK(), parent, axis=axis, seg=32, bevel=0.002)
    cyl(name, r, 0.04, (x + 0.022, y, z), mat, parent, axis=axis, seg=32, bevel=0.006)
    for i in range(20):
        a = i * math.pi / 10
        box(f'{name}_rib{i}', (0.032, 0.006, 0.006), (x + 0.02, y + r * math.cos(a), z + r * math.sin(a)), mat, parent, bevel=0, rot=(a, 0, 0))
    if mark:
        box(name + '_mark', (0.004, 0.007, r * 0.75), (x + 0.044, y, z + r * 0.45), solid('mark_white', 0xf4f0e6, 0.4), parent, bevel=0)


def button(name, r, loc, mat, parent, axis='x'):
    x, y, z = loc
    off = (0.006, 0, 0) if axis == 'x' else (0, 0, 0.006)
    cyl(name + '_ring', r * 1.3, 0.006, (x, y, z), METAL_D(), parent, axis=axis, seg=24, bevel=0.0015)
    cyl(name, r, 0.018, (x + off[0], y, z + off[2]), mat, parent, axis=axis, seg=24, bevel=0.005)


def screw(name, loc, parent):
    cyl(name, 0.011, 0.006, loc, METAL(), parent, axis='x', seg=12, bevel=0.002)


SEAM = lambda: solid('seam_dark', 0x0b0a0a, 0.9)


def build_bgremove(g):
    """Tabletop copier: two paper cassettes, open scanner lid, slanted control panel."""
    sid = 'bgremove'
    z0 = TOP
    rbox(sid + '_base', (1.16, 1.3, 0.16), (-0.02, 0, z0 + 0.1), PL_GREY(), g, r=0.08, edge=0.02)
    rbox(sid + '_gap', (1.1, 1.24, 0.02), (-0.02, 0, z0 + 0.188), SEAM(), g, r=0.07, edge=0)
    rbox(sid + '_mid', (1.16, 1.3, 0.14), (-0.02, 0, z0 + 0.268), PL_CREAM(), g, r=0.08, edge=0.018)
    rbox(sid + '_gap2', (1.1, 1.24, 0.02), (-0.02, 0, z0 + 0.345), SEAM(), g, r=0.07, edge=0)
    rbox(sid + '_deck', (1.16, 1.3, 0.09), (-0.02, 0, z0 + 0.398), PL_CREAM(), g, r=0.08, edge=0.022)
    for k, zz in enumerate((0.1, 0.268)):
        box(f'{sid}_tray{k}', (0.03, 0.96, 0.11), (0.56, 0, z0 + zz), PL_CREAM(), g, bevel=0.012, seg=3)
        box(f'{sid}_grip{k}', (0.012, 0.34, 0.04), (0.574, 0, z0 + zz + 0.018), SEAM(), g, bevel=0.012, seg=3)
        box(f'{sid}_lip{k}', (0.02, 0.34, 0.012), (0.576, 0, z0 + zz + 0.042), PL_GREY(), g, bevel=0.004)
        label(f'{sid}_size{k}', f'label_tray{k}', 0.15, 0.06, (0.577, -0.36, z0 + zz), g)
    label(sid + '_brand', 'label_copier', 0.34, 0.052, (0.562, 0.3, z0 + 0.398), g)
    label(sid + '_warn', 'sticker_warn', 0.12, 0.15, (-0.3, -0.651, z0 + 0.268), g, '-y')
    label(sid + '_howto', 'label_howto', 0.34, 0.1, (0.17, -0.651, z0 + 0.268), g, '-y')
    for k in range(8):
        box(f'{sid}_vent{k}', (0.012, 0.012, 0.09), (-0.42 + k * 0.035, -0.651, z0 + 0.1), SEAM(), g, bevel=0.003)
    # scanner glass in a frame, with the travelling light bar under it
    box(sid + '_well', (0.86, 1.02, 0.012), (-0.12, 0, z0 + 0.443), PL_BLACK(), g, bevel=0.002)
    for k, (sx, sy, x, y) in enumerate(((0.05, 1.08, -0.56, 0), (0.05, 1.08, 0.32, 0), (0.93, 0.05, -0.12, -0.535), (0.93, 0.05, -0.12, 0.535))):
        box(f'{sid}_frame{k}', (sx, sy, 0.022), (x, y, z0 + 0.45), METAL(), g, bevel=0.006)
    bar = empty(sid + '_bar', (-0.12, 0, z0 + 0.452), g)
    box(sid + '_barbody', (0.045, 1.0, 0.008), (0, 0, 0), METAL_D(), bar, bevel=0.002)
    box(sid + '_barlight', (0.022, 0.98, 0.006), (0, 0, 0.006), glow('scan_light', 0x7dffb0, 8), bar, bevel=0.001)
    box(sid + '_platen', (0.83, 0.99, 0.004), (-0.12, 0, z0 + 0.464), GLASS(), g, bevel=0.001)
    # lid, propped open on its hinge
    lid = empty(sid + '_lid', (-0.6, 0, z0 + 0.48), g, rot=(0, -0.17, 0))
    rbox(sid + '_lidbody', (0.94, 1.24, 0.07), (0.47, 0, 0.045), PL_CREAM(), lid, r=0.07, edge=0.024)
    box(sid + '_lidpad', (0.86, 1.14, 0.012), (0.47, 0, 0.004), M('white_rubber', color=(0.7, 0.7, 0.68), rough=0.85), lid, bevel=0.003)
    box(sid + '_lidgrip', (0.03, 0.36, 0.025), (0.945, 0, 0.04), PL_GREY(), lid, bevel=0.008)
    for k, yy in enumerate((-0.42, 0.42)):
        cyl(f'{sid}_hinge{k}', 0.028, 0.14, (-0.6, yy, z0 + 0.478), METAL_D(), g, axis='y', seg=18, bevel=0.004)
    # control panel, tilted up toward the customer
    pan = empty(sid + '_panel', (0.47, 0, z0 + 0.475), g, rot=(0, 0.3, 0))
    rbox(sid + '_panbody', (0.24, 1.26, 0.07), (0, 0, 0), PL_GREY(), pan, r=0.04, edge=0.018)
    box(sid + '_lcdbezel', (0.15, 0.36, 0.014), (-0.005, -0.36, 0.038), PL_BLACK(), pan, bevel=0.005)
    box(sid + '_lcd', (0.11, 0.31, 0.004), (-0.005, -0.36, 0.046), glow('lcd_green', 0x6fd860, 1.4), pan, bevel=0)
    for i in range(12):
        button(f'{sid}_num{i}', 0.016, ((i // 3 - 1.5) * 0.045, -0.08 + (i % 3) * 0.055, 0.04), PL_CREAM(), pan, axis='z')
    for i, c in enumerate((0xf0b030, 0x2f7bff, 0xe8362f)):
        button(f'{sid}_fn{i}', 0.022, (-0.04, 0.16 + i * 0.075, 0.04), solid(f'btn{i}', c, 0.3), pan, axis='z')
    button(sid + '_start', 0.055, (0.02, 0.48, 0.042), solid('start_green', 0x2fbf52, 0.28), pan, axis='z')
    feet(sid, g, 1.16, 1.3)


def build_image(g):
    """Dye-sub photo printer: paper feed at the back, photo coming out of the front."""
    sid = 'image'
    z0 = TOP
    rbox(sid + '_base', (1.04, 1.18, 0.14), (-0.02, 0, z0 + 0.09), PL_GREY(), g, r=0.14, edge=0.03)
    rbox(sid + '_body', (1.04, 1.18, 0.24), (-0.02, 0, z0 + 0.282), PL_CREAM(), g, r=0.14, edge=0.07)
    rbox(sid + '_band', (1.05, 1.19, 0.02), (-0.02, 0, z0 + 0.165), solid('band_blue', 0x2d4a8a, 0.3), g, r=0.14, edge=0)
    # feed tray with a stack of paper
    tray = empty(sid + '_tray', (-0.34, 0, z0 + 0.39), g, rot=(0, -0.32, 0))
    box(sid + '_trayback', (0.025, 0.8, 0.3), (0, 0, 0.14), PL_GREY(), tray, bevel=0.01, seg=3)
    box(sid + '_paper', (0.035, 0.7, 0.32), (0.03, 0, 0.16), M('paper', color=(0.85, 0.85, 0.82), rough=0.8), tray, bevel=0.002)
    for k, yy in enumerate((-0.38, 0.38)):
        box(f'{sid}_guide{k}', (0.07, 0.025, 0.14), (0.04, yy, 0.07), PL_GREY(), tray, bevel=0.008)
    # exit mouth and catcher
    box(sid + '_mouth', (0.02, 0.9, 0.07), (0.497, 0, z0 + 0.235), SEAM(), g, bevel=0.012, seg=3)
    box(sid + '_lipm', (0.05, 0.94, 0.014), (0.51, 0, z0 + 0.193), PL_GREY(), g, bevel=0.005)
    sheet = empty(sid + '_sheet', (0.5, 0, z0 + 0.212), g)
    box(sid + '_photo', (0.36, 0.56, 0.006), (0.04, 0, 0), M('photo_paper', color=(0.92, 0.92, 0.9), rough=0.25), sheet, bevel=0.001)
    label(sid + '_photoimg', 'photo_fuji', 0.5, 0.32, (0.04, 0, 0.0045), sheet, '+z')
    # tilted preview screen and controls on top
    scr = empty(sid + '_screenpod', (0.2, -0.24, z0 + 0.42), g, rot=(0, 0.45, 0))
    rbox(sid + '_dispframe', (0.26, 0.44, 0.04), (0, 0, 0), PL_BLACK(), scr, r=0.03, edge=0.01)
    quad(sid + '_disp', 0.36, 0.2, (0, 0, 0.022), M('photo_screen', 'photo_fuji', rough=0.15, normal=False, emit=(0.06, 0.08, 0.12)), scr, rot=FACE['+z'])
    for i, c in enumerate((0x40d060, 0xf0b030, 0xe8362f)):
        button(f'{sid}_led{i}', 0.026, (0.3, 0.14 + i * 0.09, z0 + 0.405), solid(f'btn_{i}', c, 0.3), g, axis='z')
    button(sid + '_knob', 0.05, (0.12, 0.3, z0 + 0.405), METAL(), g, axis='z')
    label(sid + '_brand', 'label_printer', 0.4, 0.062, (0.502, -0.2, z0 + 0.33), g)
    label(sid + '_sticker', 'sticker_nopic', 0.11, 0.14, (0.502, 0.34, z0 + 0.31), g)
    # ink cartridge window on the side
    box(sid + '_inkframe', (0.42, 0.02, 0.14), (0.04, -0.592, z0 + 0.3), PL_BLACK(), g, bevel=0.008)
    for i, c in enumerate((0x00b8e8, 0xe8308a, 0xf8d020, 0x1a1a1a)):
        box(f'{sid}_ink{i}', (0.07, 0.008, 0.1), (-0.1 + i * 0.09, -0.603, z0 + 0.3), solid(f'ink{i}', c, 0.2), g, bevel=0.008)
    feet(sid, g, 1.04, 1.18)


def build_mp3(g):
    """Cassette deck with wood cheeks, a tape you can see into, VU meters and piano keys."""
    sid = 'mp3'
    z0 = TOP
    rbox(sid + '_body', (1.1, 1.3, 0.48), (-0.04, 0, z0 + 0.26), PL_BLACK(), g, r=0.03, edge=0.015)
    box(sid + '_face', (0.035, 1.34, 0.49), (0.52, 0, z0 + 0.262), METAL(), g, bevel=0.01, seg=3)
    for k, s_ in enumerate((-1, 1)):
        rbox(f'{sid}_cheek{k}', (1.18, 0.09, 0.52), (-0.02, s_ * 0.715, z0 + 0.27), WOOD_D(), g, r=0.04, edge=0.03, tile=0.8)
    for k, (yy, zz) in enumerate(((-0.64, 0.05), (0.64, 0.05), (-0.64, 0.475), (0.64, 0.475))):
        screw(f'{sid}_screw{k}', (0.54, yy, z0 + zz), g)
    # cassette door
    box(sid + '_bay', (0.02, 0.66, 0.3), (0.538, -0.28, z0 + 0.305), PL_BLACK(), g, bevel=0.02, seg=3)
    box(sid + '_cassette', (0.012, 0.54, 0.23), (0.546, -0.28, z0 + 0.305), M('cassette', color=hexc(0xd8d2c2), rough=0.5), g, bevel=0.02, seg=3)
    label(sid + '_casslabel', 'label_tape', 0.46, 0.066, (0.553, -0.28, z0 + 0.384), g)
    box(sid + '_tapewin', (0.004, 0.36, 0.1), (0.553, -0.28, z0 + 0.275), SEAM(), g, bevel=0.002)
    for k, yy in enumerate((-0.39, -0.17)):
        reel = empty(f'{sid}_reel_{"ab"[k]}', (0.562, yy, z0 + 0.275), g)
        cyl(f'{sid}_tape{k}', 0.047, 0.004, (-0.004, 0, 0), M('tape_brown', color=hexc(0x4a2a18), rough=0.3), reel, axis='x', seg=32)
        torus(f'{sid}_hubring{k}', 0.028, 0.007, (0.004, 0, 0), M('hub_white', color=(0.9, 0.9, 0.9), rough=0.4), reel, axis='x', seg=24, rseg=8)
        for t in range(6):
            a = t * math.pi / 3
            box(f'{sid}_tooth{k}{t}', (0.008, 0.018, 0.008), (0.004, 0.017 * math.cos(a), 0.017 * math.sin(a)), M('hub_white'), reel, bevel=0, rot=(a, 0, 0))
    box(sid + '_doorglass', (0.006, 0.62, 0.27), (0.578, -0.28, z0 + 0.305), M('door_glass', color=(0.2, 0.25, 0.3), rough=0.03, alpha=0.14), g, bevel=0.002)
    for k, (sy, sz, y, z) in enumerate(((0.68, 0.022, -0.28, 0.452), (0.68, 0.022, -0.28, 0.158), (0.022, 0.3, -0.61, 0.305), (0.022, 0.3, 0.05, 0.305))):
        box(f'{sid}_door{k}', (0.05, sy, sz), (0.558, y, z0 + z), METAL(), g, bevel=0.006)
    # VU meters
    for k, yy in enumerate((0.22, 0.49)):
        box(f'{sid}_vu{k}', (0.03, 0.24, 0.17), (0.538, yy, z0 + 0.355), PL_BLACK(), g, bevel=0.012, seg=3)
        label(f'{sid}_vuface{k}', 'label_vu', 0.2, 0.125, (0.555, yy, z0 + 0.355), g)
        needle = empty(f'{sid}_needle_{"ab"[k]}', (0.559, yy, z0 + 0.305), g)
        box(f'{sid}_needlebar{k}', (0.003, 0.005, 0.09), (0, 0, 0.045), solid('needle_red', 0xd02020, 0.4), needle, bevel=0)
    for i, yy in enumerate((0.17, 0.33, 0.51)):
        knob(f'{sid}_knob{i}', 0.042 if i < 2 else 0.055, (0.54, yy, z0 + 0.17), g)
    # piano keys
    box(sid + '_keywell', (0.02, 0.68, 0.085), (0.536, -0.28, z0 + 0.082), PL_BLACK(), g, bevel=0.008)
    for i in range(6):
        c = 0xe8362f if i == 0 else 0xc8cdd2
        box(f'{sid}_key{i}', (0.07, 0.094, 0.05), (0.562, -0.555 + i * 0.11, z0 + 0.08), solid(f'key{i}', c, 0.25, 0.6), g, bevel=0.012, seg=3, rot=(0, 0.12, 0))
    label(sid + '_brand', 'label_deck', 0.36, 0.05, (0.539, 0.34, z0 + 0.075), g)
    box(sid + '_rec', (0.014, 0.02, 0.02), (0.54, 0.08, z0 + 0.455), glow('led_red', 0xff2d2d, 6), g, bevel=0.004)
    for k in range(11):
        box(f'{sid}_vent{k}', (0.5, 0.016, 0.008), (-0.12, -0.5 + k * 0.1, z0 + 0.503), SEAM(), g, bevel=0.002)
    feet(sid, g, 1.18, 1.3)


def build_flac(g):
    """Hi-fi turntable with a record sleeve on display behind it."""
    sid = 'flac'
    z0 = TOP
    rbox(sid + '_plinth', (1.28, 1.34, 0.15), (0, 0, z0 + 0.1), WOOD_D(), g, r=0.07, edge=0.025, tile=0.8)
    rbox(sid + '_deckplate', (1.2, 1.26, 0.022), (0, 0, z0 + 0.182), METAL_D(), g, r=0.05, edge=0.006)
    for i, (a, b) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1))):
        cyl(f'{sid}_foot{i}', 0.055, 0.035, (a * 0.55, b * 0.57, z0 + 0.018), METAL(), g, seg=24, bevel=0.008)
    rec = empty(sid + '_record', (0.02, -0.07, z0 + 0.195), g)
    cyl(sid + '_platter', 0.47, 0.045, (0, 0, 0.022), METAL(), rec, seg=64, bevel=0.006, uv='disc')
    for i in range(48):  # strobe dots around the platter rim
        a = i * math.pi / 24
        box(f'{sid}_dot{i}', (0.006, 0.016, 0.012), (0.471 * math.cos(a), 0.471 * math.sin(a), 0.018), SEAM(), rec, bevel=0, rot=(0, 0, a))
    cyl(sid + '_mat', 0.445, 0.006, (0, 0, 0.048), RUBBER(), rec, seg=64, uv='disc')
    cyl(sid + '_disc', 0.43, 0.008, (0, 0, 0.055), M('record', 'record', rough=0.18, nstr=0.8), rec, seg=72, uv='disc')
    cyl(sid + '_spindle', 0.009, 0.05, (0, 0, 0.078), METAL(), rec, seg=14, bevel=0.003)
    cyl(sid + '_armbase', 0.075, 0.03, (-0.44, 0.5, z0 + 0.208), METAL_D(), g, seg=32, bevel=0.006)
    cyl(sid + '_armpost', 0.035, 0.09, (-0.44, 0.5, z0 + 0.255), METAL(), g, seg=28, bevel=0.006)
    arm = empty(sid + '_arm', (-0.44, 0.5, z0 + 0.305), g, rot=(0, 0, -0.78))
    cyl(sid + '_armtube', 0.011, 0.68, (0.34, 0, 0), METAL(), arm, axis='x', seg=16)
    box(sid + '_headshell', (0.095, 0.035, 0.016), (0.71, 0, -0.005), METAL(), arm, bevel=0.005)
    box(sid + '_cart', (0.045, 0.028, 0.026), (0.72, 0, -0.025), solid('cart_red', 0xc8321e, 0.3), arm, bevel=0.005)
    box(sid + '_stylus', (0.004, 0.004, 0.02), (0.735, 0, -0.047), solid('stylus', 0xdddddd, 0.2, 1.0), arm, bevel=0)
    cyl(sid + '_cweight', 0.045, 0.08, (-0.09, 0, 0), METAL_D(), arm, axis='x', seg=28, bevel=0.01)
    button(sid + '_startbtn', 0.045, (0.49, -0.55, z0 + 0.198), METAL(), g, axis='z')
    for i, yy in enumerate((-0.42, -0.33)):
        button(f'{sid}_speed{i}', 0.024, (0.53, yy, z0 + 0.196), METAL_D(), g, axis='z')
    box(sid + '_strobe', (0.022, 0.022, 0.02), (0.45, -0.46, z0 + 0.2), glow('led_amber', 0xffb030, 6), g, bevel=0.005)
    box(sid + '_pitchtrack', (0.36, 0.05, 0.006), (0.08, 0.57, z0 + 0.195), SEAM(), g, bevel=0.001)
    box(sid + '_pitchslider', (0.045, 0.07, 0.03), (0.04, 0.57, z0 + 0.208), METAL(), g, bevel=0.008)
    label(sid + '_brand', 'label_turntable', 0.42, 0.06, (0.643, 0.25, z0 + 0.1), g)
    knob(sid + '_vol', 0.035, (0.642, -0.45, z0 + 0.1), g)
    slv = empty(sid + '_sleeve', (-0.57, -0.28, z0 + 0.195), g, rot=(0, -0.16, 0))
    box(sid + '_sleevecard', (0.02, 0.5, 0.5), (0, 0, 0.25), CARD(), slv, bevel=0.003)
    label(sid + '_cover', 'sleeve_art', 0.48, 0.48, (0.012, 0, 0.25), slv)


def build_video(g):
    """Chunky VCR with a tape-slot flap, amber clock, jog dial and a stack of labelled tapes."""
    sid = 'video'
    z0 = TOP
    rbox(sid + '_body', (1.2, 1.4, 0.3), (0, 0, z0 + 0.17), PL_BLACK(), g, r=0.04, edge=0.022)
    box(sid + '_face', (0.025, 1.34, 0.25), (0.603, 0, z0 + 0.17), METAL_D(), g, bevel=0.01, seg=3)
    box(sid + '_door', (0.022, 0.74, 0.1), (0.62, -0.02, z0 + 0.215), PL_BLACK(), g, bevel=0.012, seg=3)
    box(sid + '_doorslot', (0.008, 0.64, 0.028), (0.633, -0.02, z0 + 0.225), SEAM(), g, bevel=0.003)
    label(sid + '_vhs', 'label_vhs', 0.2, 0.034, (0.633, -0.02, z0 + 0.187), g)
    box(sid + '_dispframe', (0.02, 0.36, 0.09), (0.62, -0.45, z0 + 0.095), SEAM(), g, bevel=0.008)
    label_m = M('label_clock', 'label_clock', rough=0.2, normal=False, emit=(0.28, 0.12, 0.02))
    quad(sid + '_disp', 0.32, 0.07, (0.632, -0.45, z0 + 0.095), label_m, g)
    for i in range(5):
        c = 0xe8362f if i == 4 else 0xc8cdd2
        box(f'{sid}_btn{i}', (0.035, 0.07, 0.035), (0.624, -0.18 + i * 0.085, z0 + 0.085), solid(f'vbtn{i}', c, 0.25, 0.6), g, bevel=0.008, seg=3)
    knob(sid + '_knob', 0.08, (0.615, 0.5, z0 + 0.17), g)
    box(sid + '_led', (0.014, 0.022, 0.022), (0.622, -0.6, z0 + 0.235), glow('led_red2', 0xff2d2d, 7), g, bevel=0.004)
    label(sid + '_brand', 'label_vcr', 0.34, 0.05, (0.617, -0.45, z0 + 0.235), g)
    for k in range(16):
        box(f'{sid}_vent{k}', (0.42, 0.018, 0.008), (-0.3, -0.56 + k * 0.075, z0 + 0.321), SEAM(), g, bevel=0.002)
    # tapes stacked on top, spines toward the customer
    for k, (yy, xx, turn) in enumerate(((-0.34, 0.12, 0.06), (-0.33, 0.1, -0.09), (-0.35, 0.13, 0.02))):
        t = empty(f'{sid}_stack{k}', (xx, yy, z0 + 0.357 + k * 0.072), g, rot=(0, 0, turn))
        rbox(f'{sid}_case{k}', (0.32, 0.54, 0.068), (0, 0, 0), PL_BLACK() if k != 1 else PL_BLUE(), t, r=0.012, edge=0.008)
        label(f'{sid}_spine{k}', f'spine{k}', 0.42, 0.046, (0.162, 0, 0), t)
    tape = empty(sid + '_tape', (0.0, 0.32, z0 + 0.345), g, rot=(0, 0, 0.18))
    rbox(sid + '_tapebody', (0.5, 0.34, 0.048), (0, 0, 0), PL_BLACK(), tape, r=0.015, edge=0.008)
    label(sid + '_tapelabel', 'label_tapetop', 0.26, 0.34, (-0.03, 0, 0.0255), tape, '+z')
    for k, yy in enumerate((-0.075, 0.075)):
        cyl(f'{sid}_tapewin{k}', 0.038, 0.004, (0.17, yy, 0.025), GLASS(), tape, seg=24)
        cyl(f'{sid}_tapehub{k}', 0.016, 0.006, (0.17, yy, 0.026), M('hub_white'), tape, seg=12)
    feet(sid, g, 1.2, 1.4)


BUILD = dict(bgremove=build_bgremove, image=build_image, mp3=build_mp3, flac=build_flac, video=build_video)


# ---- full-height machines: each station is a tall cabinet that stands edge to edge with its neighbours
ENAMEL = lambda: M('enamel', color=(0.56, 0.47, 0.32), rough=0.32, metal=0.1)
ENAMEL_D = lambda: M('enamel_dark', color=(0.045, 0.038, 0.03), rough=0.45, metal=0.1)
TRIM = lambda: M('trim_cream', color=(0.2, 0.17, 0.12), rough=0.35, metal=0.3)


def cabinet(sid, neon, g, k):
    """Shell shared by every machine. Front faces +X; 1.75 wide so neighbours touch."""
    box(f'{sid}_carcass', (1.5, 1.75, 0.82), (0, 0, 0.45), ENAMEL(), g, bevel=0.025, seg=3)
    box(f'{sid}_kick', (1.44, 1.73, 0.08), (0, 0, 0.04), RUBBER(), g, bevel=0.005)
    box(f'{sid}_top', (1.56, 1.73, 0.05), (0, 0, 0.855), TRIM(), g, bevel=0.012, seg=3)
    for i, yy in enumerate((-0.42, 0.42)):
        box(f'{sid}_door{i}', (0.025, 0.76, 0.62), (0.755, yy, 0.45), ENAMEL(), g, bevel=0.012, seg=2)
        box(f'{sid}_pull{i}', (0.03, 0.4, 0.022), (0.785, yy, 0.72), METAL(), g, bevel=0.006)
    label(f'{sid}_howtocard', f'howto{k % 5}', 0.34, 0.48, (0.77, -0.42, 0.4), g)
    label(f'{sid}_keikoku', 'plate_keikoku', 0.5, 0.34, (0.77, 0.42, 0.45), g)
    for i, (yy, zz) in enumerate(((-0.76, 0.14), (-0.08, 0.14), (0.08, 0.14), (0.76, 0.14))):
        screw(f'{sid}_dscrew{i}', (0.772, yy, zz), g)
    # sides, back and header frame the gadget bay
    for i, s_ in enumerate((-1, 1)):
        # shallow side walls plus a slim front post, so the gadgets stay visible from an angle
        box(f'{sid}_side{i}', (0.62, 0.075, 2.05), (-0.42, s_ * 0.836, 1.9), ENAMEL(), g, bevel=0.02, seg=3)
        box(f'{sid}_post{i}', (0.06, 0.075, 2.05), (0.7, s_ * 0.836, 1.9), ENAMEL(), g, bevel=0.018, seg=3)
        for j, zz in enumerate((1.05, 1.62, 2.25, 2.86)):
            screw(f'{sid}_sscrew{i}{j}', (0.732, s_ * 0.836, zz), g)
    box(f'{sid}_back', (0.06, 1.6, 2.05), (-0.7, 0, 1.9), ENAMEL_D(), g, bevel=0.005)
    box(f'{sid}_header', (1.48, 1.75, 0.46), (0, 0, 2.57), M('header_dark', color=(0.018, 0.015, 0.012), rough=0.3), g, bevel=0.02, seg=3)
    box(f'{sid}_cornice', (1.4, 1.74, 0.85), (-0.06, 0, 3.22), ENAMEL_D(), g, bevel=0.03, seg=3)
    for i in range(14):
        box(f'{sid}_louvre{i}', (0.012, 0.05, 0.4), (0.645, -0.65 + i * 0.1, 3.18), SEAM(), g, bevel=0.004)
    box(f'{sid}_neonstrip', (0.02, 1.68, 0.024), (0.79, 0, 0.82), M('neon_' + sid, color=(0.02, 0.02, 0.02), emit=hexc(neon), emit_k=6.0), g, bevel=0.004)


def gadget_station(i, sid, neon):
    y = -2.4 + 1.75 * i
    g = empty('st_' + sid, (-3.6, y, 0))
    cabinet(sid, neon, g, i)
    BUILD[sid](g)
    box(f'{sid}_shelf', (0.95, 1.6, 0.04), (-0.2, 0, 1.62), TRIM(), g, bevel=0.01, seg=2)
    box(f'{sid}_baystrip', (0.02, 1.5, 0.016), (0.26, 0, 1.59), glow('bay_warm', 0xffd8a0, 0.6), g, bevel=0.002)
    crt(sid, (-0.15, 0, 1.96), g, 1.0, screen_mat=M('screen_' + sid, color=(0.02, 0.02, 0.03), emit=(0.3 + 0.01 * len(sid), 0.3, 0.3), emit_k=1.0, uv=True))
    for j, s_ in enumerate((-1, 1)):
        name = f'bay_poster{(i * 2 + j) % 4}'
        label(f'{sid}_bayposter{j}', ['poster_new', 'poster_junk', 'poster_denki', 'poster_kit'][(i * 2 + j) % 4], 0.3, 0.42, (-0.05, s_ * 0.615, 2.0), g)
    quad('sign_' + sid, 1.52, 0.38, (0.755, 0, 2.57), M('signmat_' + sid, color=(0.02, 0.02, 0.02), emit=(1, 1, 1), emit_k=1.0, uv=True), g)
    return g


def goods(prefix, g, zz, rows):
    """A shelf of boxed stock."""
    y = -0.74
    n = 0
    while y < 0.5:
        w = R.uniform(0.18, 0.42); h = R.uniform(0.18, rows)
        c = R.choice([0xe8dcc0, 0x2d4a8a, 0xf0b030, 0x2f6f68, 0xb48a58, 0xc8321e])
        box(f'{prefix}_g{n}', (0.42, w, h), (0.2, y + w / 2, zz + h / 2), solid(f'goods{c}', c, 0.55), g, bevel=0.012, seg=2)
        box(f'{prefix}_gl{n}', (0.004, w * 0.62, h * 0.34), (0.413, y + w / 2, zz + h * 0.55), TRIM(), g, bevel=0)
        y += w + 0.035; n += 1


def decor(name, loc, turn, k, sign=None):
    """A machine-shaped stock cabinet: fills the ends of the room, not clickable."""
    g = empty(name, loc, rot=(0, 0, turn))
    cabinet(name, 0xff4fa0 if k % 2 else 0x41e6ff, g, k)
    goods(name + 'a', g, 0.88, 0.6)
    box(f'{name}_shelf', (0.95, 1.6, 0.04), (-0.05, 0, 1.62), TRIM(), g, bevel=0.01, seg=2)
    goods(name + 'b', g, 1.64, 0.62)
    if sign:
        quad(sign, 1.52, 0.38, (0.755, 0, 2.57), M('signmat_far', color=(0.02, 0.02, 0.02), emit=(1, 1, 1), emit_k=1.0, uv=True), g)
    else:
        label(f'{name}_headcard', 'header_card', 1.4, 0.34, (0.745, 0, 2.57), g)


def ball(name, r, loc, mat, parent):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=r)
    _finish(bm, 0.3, sharp=80)
    return _obj(name, bm, mat, parent, loc, (0, 0, 0))


def gacha(name, loc, turn):
    """Two stacked capsule-toy machines."""
    g = empty(name, loc, rot=(0, 0, turn))
    cols = [0xff4fa0, 0x41e6ff, 0xffd23f, 0x7dffb0, 0xb98cff]
    for k in range(2):
        z = k * 0.72
        rbox(f'{name}_base{k}', (0.5, 0.52, 0.3), (0, 0, z + 0.17), ENAMEL() if k else TRIM(), g, r=0.04, edge=0.015)
        for n in range(26):
            ball(f'{name}_cap{k}_{n}', 0.055, (R.uniform(-0.14, 0.14), R.uniform(-0.15, 0.15), z + 0.375 + (n // 9) * 0.085 + R.uniform(-0.01, 0.01)),
                 solid(f'capsule{n % 5}', cols[n % 5], 0.25), g)
        box(f'{name}_window{k}', (0.46, 0.48, 0.34), (0, 0, z + 0.49), M('door_glass'), g, bevel=0.03, seg=3)
        rbox(f'{name}_lid{k}', (0.5, 0.52, 0.07), (0, 0, z + 0.695), TRIM() if k else ENAMEL(), g, r=0.04, edge=0.015)
        knob(f'{name}_turn{k}', 0.06, (0.26, 0, z + 0.16), g)
        label(f'{name}_card{k}', 'label_gacha', 0.3, 0.08, (0.253, 0, z + 0.285), g)


# ------------------------------------------------------------------ the shop
def shell():
    top, Y0, Y1 = 4.0, -6.4, 7.2
    L = Y1 - Y0
    cy = (Y0 + Y1) / 2
    plaster = M('wall_plaster', 'wall_plaster', rough=0.92, nstr=0.8)
    # floor
    box('floor', (9.0, L, 0.1), (0, cy, -0.05), M('floor_tile', 'floor_tile', rough=0.35, nstr=0.9), bevel=0, tile=1.0)
    # walls
    box('wall_left', (0.12, L, top), (-4.5, cy, top / 2), plaster, bevel=0, tile=1.5)
    box('wall_back', (9.0, 0.12, top), (0, Y1, top / 2), plaster, bevel=0, tile=1.5)
    box('wall_front', (9.0, 0.12, top), (0, Y0, top / 2), plaster, bevel=0, tile=1.5)
    box('ceiling', (9.0, L, 0.1), (0, cy, top + 0.05), M('ceiling_plaster', 'ceiling_plaster', rough=0.95), bevel=0, tile=1.5)
    # right wall with a window opening: y in [-2.2, 1.2], z in [1.1, 3.1]
    for nm, y0, y1, z0, z1 in (('wr_a', Y0, -2.2, 0, top), ('wr_b', 1.2, Y1, 0, top), ('wr_c', -2.2, 1.2, 0, 1.1), ('wr_d', -2.2, 1.2, 3.1, top)):
        box(nm, (0.12, y1 - y0, z1 - z0), (4.5, (y0 + y1) / 2, (z0 + z1) / 2), plaster, bevel=0, tile=1.5)
    # window: frame, glow pane outside, blind slats (these cast the striped light)
    wm = M('frame_dark', color=hexc(0x2a2018), rough=0.6)
    box('win_top', (0.16, 3.5, 0.08), (4.46, -0.5, 3.1), wm, bevel=0.01)
    box('win_bot', (0.22, 3.5, 0.06), (4.44, -0.5, 1.1), wm, bevel=0.01)
    for yy in (-2.2, 1.2):
        box(f'win_side{yy}', (0.16, 0.08, 2.0), (4.46, yy, 2.1), wm, bevel=0.01)
    box('win_pane', (0.02, 3.4, 2.0), (4.9, -0.5, 2.1), glow('sky_glow', 0xffcf90, 6), bevel=0)
    box('win_rail', (0.1, 3.4, 0.07), (4.38, -0.5, 3.04), PL_GREY(), bevel=0.01)
    z = 3.0
    k = 0
    while z > 1.18:
        box(f'slat{k}', (0.07, 3.36, 0.012), (4.36, -0.5, z), M('blind', color=hexc(0xd8cdb4), rough=0.7), bevel=0.002, rot=(0, 0.75, 0))
        z -= 0.058; k += 1
    # trims
    trim = WOOD_D()
    box('base_left', (0.05, L, 0.14), (-4.43, cy, 0.07), trim, bevel=0.006)
    box('base_right', (0.05, L, 0.14), (4.43, cy, 0.07), trim, bevel=0.006)
    for i in range(5):  # ceiling beams
        box(f'beam{i}', (9.0, 0.2, 0.22), (0, -5 + i * 2.7, top - 0.11), WOOD_D(), bevel=0.01, tile=1.0)
    for xx in (-3.2, 3.2):  # conduit
        cyl(f'conduit{xx}', 0.035, L, (xx, cy, top - 0.3), METAL_D(), axis='y', seg=14)
    for i in range(4):  # fluorescent fixtures
        yy = -4.5 + i * 3.2
        box(f'fl_housing{i}', (0.22, 1.5, 0.07), (-0.8, yy, top - 0.07), METAL_D(), bevel=0.01)
        box(f'fl_tube{i}', (0.08, 1.4, 0.04), (-0.8, yy, top - 0.115), glow('tube', 0xcfe8ff, 5), bevel=0)
    # right-side shelving (outside the window)
    for (ya, yb) in ((1.8, 6.4), (-6.0, -2.7)):
        ln = yb - ya
        yc = (ya + yb) / 2
        for ux in range(int(ln / 1.6) + 2):
            yy = ya + ux * ln / (int(ln / 1.6) + 1)
            box(f'upr{ya}{ux}', (0.5, 0.04, 2.8), (4.2, yy, 1.4), METAL_D(), bevel=0.004)
        levels = (0.5, 1.2, 1.9, 2.6)
        for li, zz in enumerate(levels):
            box(f'brd{ya}{li}', (0.5, ln, 0.035), (4.2, yc, zz), METAL(), bevel=0.004)
            yy = ya + 0.3
            while yy < yb - 0.5:
                kind = R.choice(['box', 'box', 'crt', 'tapes', 'radio', 'coil'])
                if li == 3 and kind == 'box': kind = 'crt'
                if kind == 'box':
                    h = R.uniform(0.2, 0.5); w = R.uniform(0.3, 0.6)
                    b_ = box(f'cb{ya}{li}{int(yy*10)}', (0.4, w, h), (4.2, yy + w / 2, zz + 0.018 + h / 2), CARD(), bevel=0.01, tile=0.5)
                    quad(f'cbl{ya}{li}{int(yy*10)}', 0.16, 0.1, (3.995, yy + w / 2, zz + 0.1 + h * 0.4), M('label', color=hexc(0xf4efe2), rough=0.7), None, rot=(0, 0, math.pi))
                    yy += w + 0.08
                elif kind == 'crt':
                    s = R.uniform(0.55, 0.75)
                    g2 = crt(f'tv{ya}{li}{int(yy*10)}', (4.18, yy + 0.4 * s, zz + 0.02 + 0.33 * s), None, s, screen_mat=M('tv_off', color=(0.03, 0.04, 0.06), emit=(0.02, 0.04, 0.08), emit_k=1.0, rough=0.1, uv=True), lit=False)
                    g2.rotation_euler = (0, 0, math.pi)
                    yy += 0.84 * s + 0.1
                elif kind == 'tapes':
                    for t in range(R.randint(4, 8)):
                        c = R.choice([0x1a1a1a, 0x2d4a8a, 0xe8362f, 0x222222])
                        box(f'vhs{ya}{li}{int(yy*10)}{t}', (0.19, 0.035, 0.1), (4.2, yy + t * 0.04, zz + 0.018 + 0.05), solid(f'vhs{c}', c, 0.5), bevel=0.004)
                    yy += 0.5
                elif kind == 'radio':
                    box(f'rad{ya}{li}{int(yy*10)}', (0.2, 0.42, 0.2), (4.2, yy + 0.21, zz + 0.12), solid('radio', R.choice([0xe8362f, 0x2d4a8a, 0xe6dcc3]), 0.45), bevel=0.02, seg=3)
                    cyl(f'radsp{ya}{li}{int(yy*10)}', 0.06, 0.012, (4.095, yy + 0.12, zz + 0.12), PL_BLACK(), axis='x', seg=20)
                    cyl(f'radkn{ya}{li}{int(yy*10)}', 0.022, 0.02, (4.095, yy + 0.32, zz + 0.12), METAL(), axis='x', seg=14)
                    yy += 0.55
                else:
                    torus(f'coilS{ya}{li}{int(yy*10)}', 0.1, 0.022, (4.2, yy + 0.12, zz + 0.05), solid('coilc', R.choice([0x1a1a1a, 0xf0b030]), 0.5), axis='z')
                    yy += 0.34
    # vending machine at the far end (right)
    vm = empty('vending', (3.7, 6.7, 0), None)
    box('vm_body', (0.85, 0.95, 1.85), (0, 0, 0.93), solid('vm_red', 0xc8321e, 0.35), vm, bevel=0.02, seg=3)
    box('vm_glass', (0.02, 0.62, 1.2), (-0.43, 0.0, 1.1), M('vm_glow', color=(0.02, 0.02, 0.02), emit=hexc(0xdff4ff), emit_k=1.6, rough=0.2), vm, bevel=0.002)
    for r_ in range(5):
        for c_ in range(6):
            cyl(f'vm_can{r_}{c_}', 0.028, 0.13, (-0.455, -0.26 + c_ * 0.105, 0.62 + r_ * 0.2 + 0.07), solid(f'can{(r_+c_)%4}', [0x41e6ff, 0xffd23f, 0xff4fa0, 0x7dffb0][(r_ + c_) % 4], 0.3, 0.5), vm, seg=14)
    for r_ in range(5):
        box(f'vm_shelf{r_}', (0.04, 0.62, 0.01), (-0.45, 0, 0.62 + r_ * 0.2), METAL(), vm, bevel=0.001)
    box('vm_slot', (0.05, 0.3, 0.18), (-0.44, 0.0, 0.26), PL_BLACK(), vm, bevel=0.01)
    box('vm_coin', (0.02, 0.12, 0.2), (-0.43, 0.36, 0.9), PL_GREY(), vm, bevel=0.005)
    box('vm_logo', (0.01, 0.6, 0.16), (-0.43, 0, 1.78), M('vm_logo', color=hexc(0xffffff), emit=hexc(0xffd23f), emit_k=2.0), vm, bevel=0)
    vm.rotation_euler = (0, 0, 0)
shell()
for i, (sid, neon) in enumerate(STATIONS):
    gadget_station(i, sid, neon)
decor('stock_near', (-3.6, -4.15, 0), 0.0, 1)
for k, xx in enumerate((-1.98, -0.23, 1.52)):   # the back of the room
    decor(f'stock_back{k}', (xx, 6.3, 0), -math.pi / 2, k + 2, sign='sign_far' if k == 0 else None)
gacha('gacha_a', (-1.05, 3.3, 0), -2.2)
gacha('gacha_b', (-0.55, 3.85, 0), -2.0)

# ------------------------------------------------------------------ export
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_cameras=False, export_lights=False,
                          export_yup=True, export_image_format='WEBP', export_image_quality=82, export_materials='EXPORT', export_extras=False,
                          export_draco_mesh_compression_enable=True)
print('exported', OUT, 'objects:', len(bpy.data.objects), 'materials:', len(bpy.data.materials))
