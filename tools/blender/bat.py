"""Murciélago: pelaje en mechones, orejas grandes, alas con dedos y membrana curva que se pliega."""
from sculpt import *


def body():
    ops = [('+', ell((0, 0, .01), (.074, .088, .078)), 0, MAIN), ('+', ell((0, .045, -.03), (.066, .06, .062)), .03, MAIN),
           ('+', ell((0, -.075, .035), (.042, .05, .045)), .03, MAIN)]
    g = blob(ops, 900, voxel=.0058, disp=lambda P: -.010 * np.abs(np.sin(np.arctan2(P[..., 0], P[..., 2]) * 9 + 4 * noise(P, 22))) * np.abs(np.sin(P[..., 1] * 75 + 5 * noise(P, 18, 4))),
             stain=lambda v: np.clip(.5 - v[:, 2] * -9 - np.abs(v[:, 0]) * 9, 0, 0) + np.clip(fbm(v, 30, 2) * .5, 0, .4))
    for s in (-1, 1):
        g += rod((.026 * s, -.105, .035), (.034 * s, -.150, .020), .007, HAIR, .005, 6)
        for k in (-1, 0, 1):
            g += spike((.034 * s, -.148, .020), ((.034 + .010 * k) * s, -.172, .002), .0042, HAIR, 5)
    return g


def head():
    ops = [('+', ell((0, .005, .0), (.054, .050, .052)), 0, MAIN), ('+', ell((0, -.014, -.045), (.026, .022, .026)), .018, MAIN),
           ('+', ell((0, -.002, -.066), (.012, .013, .008)), .006, DARK), ('+', ell((0, .010, -.062), (.006, .015, .006)), .005, DARK),
           ('-', ell((0, -.030, -.062), (.018, .008, .020)), .004, EXTRA)]
    for s in (-1, 1):
        ops += [('+', cap((.030 * s, .035, .004), (.062 * s, .120, .012), .026, .006), .012, MAIN),
                ('-', cap((.034 * s, .045, -.020), (.060 * s, .108, -.004), .018, .003), .006, CLOTH)]
    g = blob(ops, 950, voxel=.0045, disp=lambda P: -.004 * np.abs(np.sin(P[..., 0] * 120 + 6 * noise(P, 30))) * (P[..., 1] < .04) * (P[..., 2] > -.045))
    for s in (-1, 1):
        g += ball((.024 * s, .010, -.040), .0105, EYE, 8, 6)
        g += spike((.009 * s, -.024, -.064), (.009 * s, -.046, -.066), .0038, BONE, 5)
    return g


# Ala derecha (+X) en el plano XZ. Se parte en la muñeca para plegarse.
W = (.17, .012, -.085)            # muñeca
F_ = [(.50, -.02), (.44, .135), (.31, .185), (.17, .165)]    # puntas de los dedos (x, z)


def membrane(poly, n=5, sag=.02, slot=CLOTH):
    """Relleno en abanico subdividido: poly[0] es el origen del abanico."""
    v, f = [], []
    o = np.array(poly[0], float); P = [np.array(p, float) for p in poly[1:]]
    m = len(P)
    for j in range(n + 1):
        t = j / n
        for i, p in enumerate(P):
            q = o + (p - o) * t
            q[1] += -sag * math.sin(math.pi * t) * (1 if i % 2 else .15)
            v.append(q)
    for j in range(n):
        for i in range(m - 1):
            a, b, c, d = j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1
            f.append((a, d, c, b) if j else (a, c, b))
    v = np.array(v)
    st = np.clip(1 - np.linalg.norm(v - o, axis=1) / .25, 0, .35)
    g = Geo(v, f, slot); g.stain = st
    b = Geo(v - [0, .003, 0], [tuple(reversed(q)) for q in f], slot); b.stain = st
    g += b; return g


def scallop(a, b, o, k=.78):
    """Punto intermedio entre dos dedos metido hacia adentro (borde festoneado)."""
    m = (np.array(a) + np.array(b)) / 2; return tuple(np.array(o) + (m - np.array(o)) * k)


def wing_inner():
    o = (0, 0, 0)
    tip = (F_[3][0], -.004, F_[3][1]); hip = (.0, -.01, .125)
    pts = [W, tip, scallop(tip, hip, o, .82), hip]
    g = membrane([o] + [W, scallop(W, tip, o, 1.0), tip, scallop(tip, hip, o, .84), hip], 5, .014)
    g += rod(o, (.085, .022, -.030), .0095, HAIR, .0075, 7); g += rod((.085, .022, -.030), W, .0075, HAIR, .006, 7)
    g += ball((.085, .022, -.030), .010, HAIR, 7, 4)
    return g


def wing_tip():
    """Pivote en la muñeca."""
    w = np.array(W); o = (0, 0, 0)
    T = [tuple(np.array((x, -.006 * i, z)) - w) for i, (x, z) in enumerate(F_)]
    pts = [T[0]]
    for a, b in zip(T, T[1:]):
        pts += [scallop(a, b, o, .80), b]
    g = membrane([o] + pts, 5, .016)
    for i, t in enumerate(T):
        mid = tuple(np.array(t) * .52 + np.array([0, .012, 0]))
        g += rod(o, mid, .0052, HAIR, .0042, 6); g += rod(mid, t, .0042, HAIR, .0016, 5)
    g += spike(o, (.012, .014, -.050), .0062, BONE, 6); g += ball(o, .0085, HAIR, 7, 4)
    return g


def make():
    m = Model('bat')
    m.part('Body', None, (0, 0, 0), body()); m.part('Head', None, (0, .085, -.062), head())
    m.part('GunTip', None, (0, .06, -.12))
    inn, tip = wing_inner(), wing_tip()
    m.part('WingR', None, (.05, .035, 0), inn); m.part('TipR', 'WingR', W, tip)
    m.part('WingL', None, (-.05, .035, 0), inn.mirror()); m.part('TipL', 'WingL', (-W[0], W[1], W[2]), tip.mirror())
    return m


PAL = [(0x3a2c34, 0, .9, 0), (0x5a2832, 0, .65, 0), (0x140e12, 0, .5, 0), (0x1c1216, 0, .6, 0),
       (0xf0ece4, 0, .45, 0), (0x5a0808, 0, .4, 0), (0xff3030, 0, .4, 4), (0xff3030, 0, .4, 8)]
STAIN = 0x120a0e
