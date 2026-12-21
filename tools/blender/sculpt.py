"""Mini librería para esculpir los enemigos del juego dentro de Blender (5.x, usa openvdb).

Se modela en coordenadas del JUEGO: X derecha, Y arriba, el enemigo mira hacia -Z.
Cada pieza animada (cabeza, brazo, pierna...) termina siendo UNA sola malla:
el color no va en materiales sino en el atributo _SURF = (ranura, sombra AO, mancha),
así todo el enemigo usa un único material en el juego.
"""
import bpy, bmesh, math
import numpy as np
import openvdb as vdb
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

MAIN, CLOTH, DARK, HAIR, BONE, EXTRA, GLOW, EYE = range(8)
SCENE = 'GameArmas_Enemigos'


# ------------------------------------------------------------------ ruido
def _hash(ix, iy, iz, seed):
    n = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0


def noise(P, freq, seed=0):
    """Ruido suave -1..1 en los puntos P (...,3)."""
    Q = np.asarray(P, dtype=np.float64) * freq
    I = np.floor(Q).astype(np.int64)
    F = Q - I
    F = F * F * (3 - 2 * F)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (F[..., 0] if dx else 1 - F[..., 0]) * (F[..., 1] if dy else 1 - F[..., 1]) * (F[..., 2] if dz else 1 - F[..., 2])
                out = out + w * _hash(I[..., 0] + dx, I[..., 1] + dy, I[..., 2] + dz, seed)
    return out * 2 - 1


def fbm(P, freq, seed=0, octv=3):
    a, s, t = 1.0, 0.0, 0.0
    for o in range(octv):
        s = s + a * noise(P, freq * 2 ** o, seed + o)
        t += a
        a *= 0.5
    return s / t


# ------------------------------------------------------------------ distancias (SDF)
def _rot(P, c, rot):
    p = P - np.array(c, float)
    if rot is not None:
        m = np.array(Euler(rot, 'XYZ').to_matrix())
        p = p @ m
    return p


def ell(c, r, rot=None):
    r = np.array(r if hasattr(r, '__len__') else (r, r, r), float)
    def f(P):
        p = _rot(P, c, rot)
        k0 = np.linalg.norm(p / r, axis=-1)
        k1 = np.linalg.norm(p / (r * r), axis=-1)
        return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1.0) / np.maximum(k1, 1e-9))
    f.bounds = (np.array(c, float) - r.max(), np.array(c, float) + r.max())
    return f


def cap(a, b, ra, rb=None):
    a, b = np.array(a, float), np.array(b, float)
    rb = ra if rb is None else rb
    ab = b - a
    L = max(ab @ ab, 1e-9)
    def f(P):
        t = np.clip(((P - a) @ ab) / L, 0, 1)
        return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
    m = max(ra, rb)
    f.bounds = (np.minimum(a, b) - m, np.maximum(a, b) + m)
    return f


def box(c, half, r=0.01, rot=None):
    h = np.array(half, float)
    def f(P):
        q = np.abs(_rot(P, c, rot)) - (h - r)
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - r
    m = np.linalg.norm(h)
    f.bounds = (np.array(c, float) - m, np.array(c, float) + m)
    return f


def path(pts, radii):
    """Cadena de cápsulas (tendones, costillas, dedos)."""
    n = len(pts)
    radii = radii if hasattr(radii, '__len__') else [radii] * n
    fs = [cap(pts[i], pts[i + 1], radii[i], radii[i + 1]) for i in range(n - 1)]
    def f(P):
        d = fs[0](P)
        for g in fs[1:]:
            d = np.minimum(d, g(P))
        return d
    f.bounds = (np.min([g.bounds[0] for g in fs], 0), np.max([g.bounds[1] for g in fs], 0))
    return f


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def field(ops):
    """ops: lista de (op, sdf, k, ranura). op: '+' une, '-' talla, '&' interseca. Devuelve f(P) -> (dist, ranura)."""
    def f(P):
        d = np.full(P.shape[:-1], 1e3)
        s = np.zeros(P.shape[:-1])
        for op, g, k, slot in ops:
            e = g(P)
            if op == '+':
                s = np.where(e < d, slot, s)
                d = smin(d, e, k) if k > 0 else np.minimum(d, e)
            elif op == '-':
                if slot is not None:
                    s = np.where(-e > d - 0.004, slot, s)
                d = -smin(-d, e, k) if k > 0 else np.maximum(d, -e)
            else:
                d = -smin(-d, -e, k) if k > 0 else np.maximum(d, e)
        return d, s
    adds = [g.bounds for op, g, k, sl in ops if op == '+']
    f.bounds = (np.min([b[0] for b in adds], 0), np.max([b[1] for b in adds], 0))
    return f


class Geo:
    """Malla simple: vértices (juego), caras, ranura, mancha y suavizado por cara."""
    def __init__(self, v=None, f=None, slot=0, stain=0.0, smooth=True):
        self.v = np.zeros((0, 3)) if v is None else np.asarray(v, float)
        self.f = [] if f is None else [tuple(int(i) for i in t) for t in f]
        n = len(self.v)
        self.slot = np.full(n, slot, float) if np.isscalar(slot) else np.asarray(slot, float)
        self.stain = np.full(n, stain, float) if np.isscalar(stain) else np.asarray(stain, float)
        self.smooth = [smooth] * len(self.f)

    def __iadd__(self, o):
        off = len(self.v)
        self.v = np.vstack([self.v, o.v]) if off else o.v.copy()
        self.f += [tuple(i + off for i in t) for t in o.f]
        self.slot = np.concatenate([self.slot, o.slot])
        self.stain = np.concatenate([self.stain, o.stain])
        self.smooth += o.smooth
        return self

    def moved(self, t=(0, 0, 0), rot=(0, 0, 0), s=(1, 1, 1)):
        g = Geo(); g.f = list(self.f); g.smooth = list(self.smooth)
        g.slot = self.slot.copy(); g.stain = self.stain.copy()
        m = np.array(Euler(rot, 'XYZ').to_matrix())
        s = np.array(s if hasattr(s, '__len__') else (s, s, s), float)
        g.v = (self.v * s) @ m.T + np.array(t, float)
        if np.prod(s) < 0:
            g.f = [tuple(reversed(t_)) for t_ in g.f]
        return g

    def mirror(self):
        return self.moved(s=(-1, 1, 1))


def _decimate(v, faces, target):
    me = bpy.data.meshes.new('tmp'); me.from_pydata([tuple(p) for p in v], [], faces); me.update()
    ob = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(ob)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if target < tris:
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / tris; m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh()
    nv = np.array([tuple(x.co) for x in m2.vertices]).reshape(-1, 3); nf = [tuple(p.vertices) for p in m2.polygons]
    ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return nv, nf


def blob(ops, tris, voxel=0.008, disp=None, stain=None, cut_inside=None, slotfn=None):
    """Convierte un campo en malla suave con ~tris triángulos."""
    F = field(ops)
    lo, hi = F.bounds[0] - 0.04, F.bounds[1] + 0.04
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * voxel for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d, _ = F(P)
    if disp is not None:
        near = np.abs(d) < 0.05
        d[near] += disp(P[near])
    g = vdb.FloatGrid(background=0.05)
    g.copyFromArray(np.clip(d, -0.05, 0.05).astype(np.float32))
    pts, tr, qd = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    v = np.asarray(pts, float) * voxel + lo
    faces = [tuple(q) for q in qd] + [tuple(t) for t in tr]
    if cut_inside is not None:   # borra lo que queda tapado por otra capa
        inside = cut_inside(v) < -0.012
        faces = [f for f in faces if not all(inside[i] for i in f)]
    v, faces = _decimate(v, faces, tris)
    # orientación hacia afuera
    a, b, c = (v[[f[i] for f in faces]] for i in range(3))
    nn = np.cross(b - a, c - a); cen = (a + b + c) / 3
    ln = np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
    gup = F(cen + nn / ln * 0.004)[0] - F(cen - nn / ln * 0.004)[0]
    if np.median(gup) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    _, s = F(v)
    if slotfn is not None:
        s = slotfn(v, s)
    st = stain(v) if stain is not None else 0.0
    return Geo(v, faces, s, st)


# ------------------------------------------------------------------ piezas duras (robots)
def _from_bm(bm, slot, smooth=False, stain=0.0):
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    g = Geo([tuple(x.co) for x in bm.verts], [tuple(q.index for q in f.verts) for f in bm.faces], slot, stain, smooth)
    bm.free(); return g


def hull_box(c, half, slot, bev=0.012, taper=(1, 1), shear=(0, 0), rot=(0, 0, 0), seg=1):
    """Caja biselada. taper = escala (x, z) de la cara de arriba; shear = corrimiento (x, z) arriba."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2.0)
    for x in bm.verts:
        top = x.co.y > 0
        x.co = Vector((x.co.x * half[0] * (taper[0] if top else 1) + (shear[0] if top else 0),
                       x.co.y * half[1],
                       x.co.z * half[2] * (taper[1] if top else 1) + (shear[1] if top else 0)))
    if bev:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=seg, profile=0.7, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _from_bm(bm, slot).moved(c, rot)


def plate(poly, z0, z1, slot, c=(0, 0, 0), rot=(0, 0, 0), bev=0.006, inset=1.0):
    """Placa: polígono (x, y) extruido entre z0 (atrás) y z1 (frente, escalado por inset)."""
    bm = bmesh.new()
    cx = sum(p[0] for p in poly) / len(poly); cy = sum(p[1] for p in poly) / len(poly)
    A = [bm.verts.new((x, y, z0)) for x, y in poly]
    B = [bm.verts.new((cx + (x - cx) * inset, cy + (y - cy) * inset, z1)) for x, y in poly]
    n = len(poly)
    bm.faces.new(A); bm.faces.new(list(reversed(B)))
    for i in range(n):
        bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    if bev:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _from_bm(bm, slot).moved(c, rot)


def lathe(profile, slot, seg=14, c=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    """Pieza torneada alrededor de Y: profile = [(radio, y), ...] de abajo hacia arriba."""
    v, f = [], []
    m = len(profile)
    for r, y in profile:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            v.append((math.cos(a) * max(r, 1e-4), y, math.sin(a) * max(r, 1e-4)))
    for j in range(m - 1):
        for i in range(seg):
            k = (i + 1) % seg
            f.append((j * seg + i, (j + 1) * seg + i, (j + 1) * seg + k, j * seg + k))
    f.append(tuple(range(seg))); f.append(tuple(reversed(range((m - 1) * seg, m * seg))))
    return Geo(v, f, slot, 0.0, smooth).moved(c, rot)


def rod(a, b, r, slot, r2=None, seg=8):
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    g = lathe([(r, 0), (r if r2 is None else r2, L)], slot, seg)
    q = Vector((0, 1, 0)).rotation_difference((b - a).normalized()).to_euler('XYZ')
    return g.moved(tuple(a), tuple(q))


def ball(c, r, slot, seg=10, rings=6, scale=(1, 1, 1)):
    p = [(math.sin(math.pi * i / rings) * r, -math.cos(math.pi * i / rings) * r) for i in range(rings + 1)]
    return lathe(p, slot, seg).moved(c, (0, 0, 0), scale)


def spike(a, b, r, slot, seg=5):
    return rod(a, b, r, slot, 0.0008, seg)


# ------------------------------------------------------------------ armado y exportación
def scene():
    s = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    bpy.context.window.scene = s
    return s


SHARP = math.radians(38)
def to_blender(p):
    return (p[0], -p[2], p[1])


class Model:
    def __init__(self, name):
        self.name = name; self.nodes = {}; self.order = []

    def part(self, name, parent=None, at=(0, 0, 0), geo=None):
        self.nodes[name] = dict(parent=parent, at=np.array(at, float), geo=geo)
        self.order.append(name)
        return self

    def world(self, name):
        p = np.zeros(3)
        while name:
            n = self.nodes[name]; p = p + n['at']; name = n['parent']
        return p

    def ao(self, reach=0.3, rays=40, strength=0.85):
        """Sombra de contacto (AO) por vértice, con todo el cuerpo armado."""
        V, F, off = [], [], 0
        for n in self.order:
            g = self.nodes[n]['geo']
            if g is None: continue
            w = g.v + self.world(n)
            V += [tuple(p) for p in w]; F += [tuple(i + off for i in f) for f in g.f]; off += len(g.v)
        tree = BVHTree.FromPolygons(V, F)
        rng = np.random.default_rng(3); dirs = rng.normal(size=(rays, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
        for n in self.order:
            g = self.nodes[n]['geo']
            if g is None: continue
            w = g.v + self.world(n)
            N = np.zeros_like(w)
            for f in g.f:
                a, b, c = w[f[0]], w[f[1]], w[f[2]]
                nn = np.cross(b - a, c - a)
                for i in f: N[i] += nn
            N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12
            occ = np.zeros(len(w))
            for i, (p, nn) in enumerate(zip(w, N)):
                o = Vector(p + nn * 0.006); s = 0.0
                for d in dirs:
                    c = float(d @ nn)
                    if c < 0: d, c = -d, -c
                    h = tree.ray_cast(o, Vector(d), reach)
                    if h[0] is not None: s += c * (1 - h[3] / reach)
                occ[i] = s / (rays * 0.5)
            # promedio con los vecinos: saca el grano de usar pocos rayos
            E = np.array([(f[i], f[(i + 1) % len(f)]) for f in g.f for i in range(len(f))])
            for _ in range(2):
                acc, cnt = occ.copy(), np.ones(len(occ))
                np.add.at(acc, E[:, 0], occ[E[:, 1]]); np.add.at(acc, E[:, 1], occ[E[:, 0]])
                np.add.at(cnt, E[:, 0], 1); np.add.at(cnt, E[:, 1], 1)
                occ = acc / cnt
            g.aov = np.clip(1 - occ * strength * 1.25, 0.12, 1)
        return self

    def build(self, x=0.0):
        s = scene()
        root = bpy.data.objects.get('E_' + self.name)
        if root:
            for o in list(root.children_recursive) + [root]:
                me = o.data; bpy.data.objects.remove(o)
                if me and me.users == 0: bpy.data.meshes.remove(me)
        root = bpy.data.objects.new('E_' + self.name, None); s.collection.objects.link(root)
        root.location = (x, 0, 0)
        mat = preview_material()
        objs = {}
        for n in self.order:
            d = self.nodes[n]; g = d['geo']
            me = None
            if g is not None:
                me = bpy.data.meshes.new(f'{self.name}_{n}')
                me.from_pydata([to_blender(p) for p in g.v], [], g.f)
                me.update()
                me.set_sharp_from_angle(angle=SHARP)
                me.polygons.foreach_set('use_smooth', list(g.smooth))   # placas: facetas filosas
                a = me.attributes.new('_SURF', 'FLOAT_VECTOR', 'POINT')
                ao = getattr(g, 'aov', np.ones(len(g.v)))
                a.data.foreach_set('vector', np.stack([np.round(g.slot), ao, np.clip(g.stain, 0, 1)], 1).astype(np.float32).ravel())
                me.materials.append(mat)
            o = bpy.data.objects.new(f'{self.name}.{n}', me); s.collection.objects.link(o)
            o.parent = objs[d['parent']] if d['parent'] else root
            o.location = to_blender(d['at']); objs[n] = o; o['node'] = n
        self.root = root
        return self

    def stats(self):
        t = {n: sum(len(f) - 2 for f in self.nodes[n]['geo'].f) for n in self.order if self.nodes[n]['geo']}
        print(self.name, 'piezas', len(t), 'tris', sum(t.values()), t)


PALETTE = {}
def preview_material():
    """Material de vista previa: colorea según la ranura guardada en _SURF."""
    m = bpy.data.materials.get('GA_Preview')
    if m: return m
    m = bpy.data.materials.new('GA_Preview'); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'preview'
    ro = nt.nodes.new('ShaderNodeAttribute'); ro.attribute_name = 'preview_mr'
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    L = nt.links.new
    L(ro.outputs['Vector'], sep.inputs[0])
    L(at.outputs['Color'], bs.inputs['Base Color'])
    L(sep.outputs[0], bs.inputs['Metallic']); L(sep.outputs[1], bs.inputs['Roughness'])
    L(at.outputs['Color'], bs.inputs['Emission Color']); L(sep.outputs[2], bs.inputs['Emission Strength'])
    L(bs.outputs[0], out.inputs[0])
    return m


def paint(model, pal, stain):
    """pal: 8 x (hex, metal, rough, emisión) para ver el modelo coloreado en Blender."""
    def lin(h):
        c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
        return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    C = np.array([lin(p[0]) for p in pal]); M = np.array([p[1:4] for p in pal], float); S = lin(stain)
    for o in model.root.children_recursive:
        if o.type != 'MESH': continue
        me = o.data; a = np.zeros(len(me.vertices) * 3, np.float32)
        me.attributes['_SURF'].data.foreach_get('vector', a); a = a.reshape(-1, 3); i = a[:, 0].astype(int)
        col = (C[i] * (1 - a[:, 2:3]) + S * a[:, 2:3]) * a[:, 1:2]
        for nm, val in (('preview', col), ('preview_mr', M[i])):
            if nm in me.attributes: me.attributes.remove(me.attributes[nm])
            t = me.attributes.new(nm, 'FLOAT_VECTOR', 'POINT'); t.data.foreach_set('vector', val.astype(np.float32).ravel())


def stage():
    s = scene()
    if not s.world:
        w = bpy.data.worlds.new('GA_World'); s.world = w; w.use_nodes = True
        bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
        bg.inputs[0].default_value = (0.09, 0.11, 0.15, 1); bg.inputs[1].default_value = 1.0
    for nm, e, sz, loc, col in (('GA_Key', 260, 2, (-2.5, 3.5, 3.6), (1, .95, .88)), ('GA_Rim', 300, 2, (2.5, -3, 3.2), (.6, .8, 1)), ('GA_Fill', 70, 3, (3, 3, 1.2), (.8, .9, 1))):
        if nm in bpy.data.objects: continue
        l = bpy.data.lights.new(nm, 'AREA'); l.energy = e; l.size = sz; l.color = col
        o = bpy.data.objects.new(nm, l); s.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def export(model, path):
    """Exporta a GLB: nombres de nodo limpios, sin materiales ni texturas."""
    import json, struct
    s = scene(); bpy.ops.object.select_all(action='DESELECT')
    rot = {}
    for o in model.root.children_recursive:
        rot[o.name] = tuple(o.rotation_euler); o.rotation_euler = (0, 0, 0); o.select_set(True)
        if o.type == 'MESH':
            for nm in ('preview', 'preview_mr'):
                if nm in o.data.attributes: o.data.attributes.remove(o.data.attributes[nm])
    x = model.root.location.x; model.root.location.x = 0
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_attributes=True,
                              export_materials='NONE', export_animations=False, export_skins=False, export_morph=False,
                              export_texcoords=False, export_extras=False, export_vertex_color='NONE')
    model.root.location.x = x
    for o in model.root.children_recursive: o.rotation_euler = rot[o.name]
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); rest = b[20 + n:]
    for nd in j['nodes']: nd['name'] = nd['name'].split('.', 1)[-1]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    out = b'glTF' + struct.pack('<II', 2, 20 + len(js) + len(rest)) + struct.pack('<I', len(js)) + b'JSON' + js + rest
    open(path, 'wb').write(out)
    print(path.split('/')[-1], len(out) // 1024, 'KB', sorted(j['meshes'][0]['primitives'][0]['attributes']))
