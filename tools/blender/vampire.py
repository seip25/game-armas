"""Vampiro: levita entallada, chaleco, cuello alto, capa con pliegues y garras largas."""
from sculpt import *


def torso():
    body = [
        ('+', ell((0, 1.30, 0), (.148, .15, .098)), 0, CLOTH), ('+', cap((0, 1.24, 0), (0, 1.02, 0), .105, .092), .06, CLOTH),
        ('+', ell((-.165, 1.385, 0), (.062, .05, .058)), .05, CLOTH), ('+', ell((.165, 1.385, 0), (.062, .05, .058)), .05, CLOTH),
        ('+', ell((-.065, 1.33, -.068), (.07, .06, .035)), .03, CLOTH), ('+', ell((.065, 1.33, -.068), (.07, .06, .035)), .03, CLOTH),
    ]
    F = field(body)
    # chaleco y camisa por debajo, levita abierta por arriba
    def vest(P): return F(P)[0]
    vest.bounds = F.bounds
    def openv(P): return np.abs(P[..., 0]) - np.clip((P[..., 1] - 1.0) * .20 + .012, .012, .085)
    g = blob([('+', vest, 0, EXTRA), ('&', lambda P: np.maximum(P[..., 2] + .0, np.abs(P[..., 0]) - .10), .004, EXTRA)], 420,
             slotfn=lambda v, s: np.where(np.abs(v[:, 0]) < (v[:, 1] - 1.19) * .30, BONE, DARK),
             stain=lambda v: np.where(np.abs(v[:, 0]) < .003, .5, 0))
    def coat(P): return F(P)[0] - .013
    coat.bounds = (F.bounds[0] - .02, F.bounds[1] + .02)
    def front(P): return np.maximum(-openv(P) * -1, P[..., 2] + .02)
    front.bounds = coat.bounds
    g += blob([('+', coat, 0, CLOTH), ('-', front, .006, None), ('&', lambda P: P[..., 1] - 1.45, .01, CLOTH)], 700,
              disp=lambda P: .0025 * np.sin(P[..., 1] * 70 + 5 * noise(P, 8, 2)))
    # solapas con ribete
    for s in (-1, 1):
        lap = plate([(.012, 1.10), (.030, 1.12), (.098, 1.36), (.070, 1.44), (.030, 1.42), (.056, 1.33)], 0, -.010, DARK, bev=.003)
        lap = lap.moved((0, 0, -.103), (.06, 0, 0))
        g += lap if s > 0 else lap.mirror()
        for i in range(3):
            g += ball((.034 * s, 1.055 - i * .035, -.108 + i * .002), .0075, EXTRA, 8, 4, (1, 1, .6))
    # pañuelo y broche
    g += blob([('+', ell((0, 1.405, -.088), (.030, .034, .020)), 0, BONE), ('+', ell((-.012, 1.36, -.098), (.022, .038, .012)), .01, BONE),
               ('+', ell((.014, 1.35, -.100), (.018, .036, .011)), .006, BONE)], 240, voxel=.005, disp=lambda P: .003 * np.sin(P[..., 1] * 300))
    g += lathe([(.004, 0), (.022, .002), (.022, .008), (.015, .012)], EXTRA, 12, smooth=False).moved((0, 1.405, -.108), (-math.pi / 2, 0, 0))
    g += ball((0, 1.405, -.120), .012, GLOW, 8, 5, (1, 1, .6))
    # faldones de la levita
    for s in (-1, 1):
        def tail(P, s=s):
            y = P[..., 1]; t = np.clip((1.04 - y) / .42, 0, 1)
            r = np.hypot(P[..., 0] * .86, P[..., 2]) - (.108 + .055 * t + .010 * np.sin(np.arctan2(P[..., 0], P[..., 2]) * 7))
            d = np.abs(r) - .006
            d = np.maximum(d, y - 1.05); d = np.maximum(d, (.60 + .10 * np.clip(-P[..., 2] * 8, 0, 1.6)) - y)
            return np.maximum(d, np.maximum(.010 + .02 * t - s * P[..., 0], P[..., 2] + .045 - .075 * t))
        tail.bounds = (np.array([-.24, .58, -.24]), np.array([.24, 1.06, .24]))
        g += blob([('+', tail, 0, CLOTH)], 300, voxel=.0075, stain=lambda v: np.zeros(len(v)))
    g += blob([('+', cap((0, 1.40, .005), (0, 1.54, -.005), .050, .042), 0, MAIN)], 120)
    g += blob([('+', ell((0, .98, 0), (.118, .062, .088)), 0, HAIR), ('+', cap((-.09, .92, 0), (-.09, .87, 0), .066, .062), .03, HAIR),
               ('+', cap((.09, .92, 0), (.09, .87, 0), .066, .062), .03, HAIR)], 200)
    # hombreras
    for s in (-1, 1):
        g += blob([('+', ell((.19 * s, 1.415, 0), (.066, .026, .070), (0, 0, -.35 * s)), 0, DARK)], 130)
        g += rod((.128 * s, 1.445, .0), (.248 * s, 1.40, 0), .006, EXTRA, seg=5)
    return g


def collar_and_cape():
    """Capa: lámina con pliegues y borde en picos. Pivote en (0,1.44,.1)."""
    nu, nv = 35, 8
    v, st, f = [], [], []
    for j in range(nv + 1):
        t = j / nv
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            a = u * (1.30 + .10 * t)
            fold = math.cos(u * math.pi * 7) * (.006 + .038 * t)
            r = .195 + .20 * t ** .8 + fold
            tip = .085 * abs(math.sin(u * math.pi * 3.5)) if j == nv else 0
            y = .02 - 1.24 * t + tip - .03 * abs(u) * (1 - t)
            v.append((math.sin(a) * r, y, math.cos(a) * r * .78 - .12)); st.append(.0)
    W = nu + 1
    for j in range(nv):
        for i in range(nu):
            f.append((j * W + i, (j + 1) * W + i, (j + 1) * W + i + 1, j * W + i + 1))
    outer = Geo(v, f, HAIR)
    inner = Geo(np.array(v) - np.array([0, 0, .012]), [tuple(reversed(q)) for q in f], DARK)
    # DARK = forro; HAIR = lado exterior oscuro
    g = Geo(); g += outer; g += inner
    # cuello alto
    cu = 18; vv, ff = [], []
    for j in range(5):
        t = j / 4
        for i in range(cu + 1):
            u = i / cu * 2 - 1; a = u * 2.15
            peak = .05 * (1 - abs(abs(u) - .62) / .62)
            r = .088 + .062 * t
            vv.append((math.sin(a) * r * 1.05, .0 + (.155 + peak) * t, math.cos(a) * r * .95 - .098))
    for j in range(4):
        for i in range(cu):
            ff.append((j * (cu + 1) + i, (j + 1) * (cu + 1) + i, (j + 1) * (cu + 1) + i + 1, j * (cu + 1) + i + 1))
    co = Geo(vv, [tuple(reversed(q)) for q in ff], HAIR); ci = Geo(np.array(vv) * [.95, 1, .95] + [0, 0, -.004], ff, DARK)
    g += co; g += ci
    for s in (-1, 1):
        g += ball((.115 * s, .0, -.175), .015, EXTRA, 8, 5, (1, 1, .6))
    g += rod((-.115, 0, -.178), (.115, 0, -.178), .0045, EXTRA, seg=5)
    return g


def head():
    ops = [
        ('+', ell((0, .045, .012), (.078, .092, .098)), 0, MAIN), ('+', ell((0, -.02, -.038), (.056, .074, .056)), .03, MAIN),
        ('+', ell((0, -.082, -.058), (.022, .022, .022)), .02, MAIN),                        # mentón
        ('+', path([(-.052, .040, -.070), (0, .020, -.094), (.052, .040, -.070)], [.010, .012, .010]), .014, MAIN),  # ceño fruncido
        ('+', ell((-.050, -.016, -.062), (.018, .014, .018)), .014, MAIN), ('+', ell((.050, -.016, -.062), (.018, .014, .018)), .014, MAIN),
        ('+', cap((0, .016, -.092), (0, -.026, -.112), .008, .010), .010, MAIN),              # nariz recta
        ('+', cap((-.016, -.056, -.083), (.016, -.056, -.083), .009), .008, MAIN),
        ('+', cap((-.078, .005, .012), (-.112, .055, .03), .016, .004), .010, MAIN),          # orejas en punta
        ('+', cap((.078, .005, .012), (.112, .055, .03), .016, .004), .010, MAIN),
        ('-', ell((-.030, .008, -.092), (.020, .013, .018), (0, 0, .25)), .008, HAIR), ('-', ell((.030, .008, -.092), (.020, .013, .018), (0, 0, -.25)), .008, HAIR),
        ('-', ell((-.048, -.050, -.045), (.012, .026, .022)), .016, None), ('-', ell((.048, -.050, -.045), (.012, .026, .022)), .016, None),
        ('-', ell((0, -.0585, -.096), (.026, .0055, .014)), .003, HAIR),
    ]
    F = field(ops)
    g = blob(ops, 950, voxel=.0052, disp=lambda P: fbm(P, 30, 3) * .0008,
             stain=lambda v: np.clip(1 - np.abs(np.hypot(np.abs(v[:, 0]) - .03, v[:, 1] - .008)) / .03, 0, 1) * (v[:, 2] < -.05) * .65)
    H = ell((0, .052, .016), (.084, .098, .106))
    def line(P): # línea del pelo con pico de viuda
        x = np.abs(P[..., 0]); fr = P[..., 2] < .0
        y0 = np.where(fr, .070 + .55 * np.clip(x, 0, .05) - 1.3 * np.clip(x - .055, 0, 1), -.045)
        return y0 - P[..., 1]
    g += blob([('+', H, 0, HAIR), ('&', line, .003, HAIR)], 400, voxel=.006,
              disp=lambda P: .003 * np.sin(P[..., 0] * 330 + 3 * noise(P, 12)) * np.clip(P[..., 2] * 6 + .8, .2, 1), cut_inside=lambda v: F(v)[0])
    for s in (-1, 1):
        g += ball((.030 * s, .007, -.082), .0125, EYE, 10, 6)
        g += spike((.013 * s, -.055, -.092), (.012 * s, -.084, -.093), .0048, BONE, 6)
    return g


def upper_arm(s):
    ops = [('+', ell((0, -.01, 0), (.054, .055, .054)), 0, CLOTH), ('+', cap((0, -.02, 0), (0, -.285, 0), .046, .038), .03, CLOTH)]
    return blob(ops, 380, disp=lambda P: .0045 * np.sin(P[..., 1] * 62 + 6 * noise(P, 10, 3 + s)) * np.clip(-P[..., 1] * 5, 0, 1))


def forearm(s):
    g = blob([('+', cap((0, .01, 0), (0, -.205, -.004), .039, .036), 0, CLOTH)], 260, disp=lambda P: .004 * np.sin(P[..., 1] * 75 + 6 * noise(P, 10, 6 + s)) * np.clip(1 + P[..., 1] * 7, 0, 1))
    g += lathe([(.040, 0), (.050, .003), (.047, .048), (.040, .052)], DARK, 12, smooth=False).moved((0, -.218, -.004))
    g += lathe([(.0505, 0), (.0525, .002), (.0515, .008), (.049, .009)], EXTRA, 12).moved((0, -.219, -.004))
    g += lathe([(.026, 0), (.044, .004), (.038, .026), (.026, .03)], BONE, 12).moved((0, -.240, -.005))
    ops = [('+', cap((0, -.225, -.006), (0, -.25, -.008), .020, .020), 0, MAIN), ('+', ell((0, -.285, -.010), (.030, .040, .015)), .015, MAIN)]
    xs = [-.023, -.008, .008, .023]
    for i, x in enumerate(xs):
        b = .056 if i in (1, 2) else .046
        ops.append(('+', path([(x, -.312, -.011), (x * 1.3, -.312 - b, -.020), (x * 1.45, -.312 - b * 1.75, -.036)], [.0085, .0075, .0055]), .005, MAIN))
    ops.append(('+', path([(-s * .024, -.265, -.012), (-s * .046, -.302, -.028), (-s * .044, -.338, -.044)], [.010, .008, .006]), .008, MAIN))
    g += blob(ops, 460, voxel=.0055, stain=lambda v: np.clip((-.33 - v[:, 1]) * 9, 0, .8))
    for i, x in enumerate(xs):
        b = .056 if i in (1, 2) else .046
        g += spike((x * 1.45, -.312 - b * 1.7, -.035), (x * 1.6, -.355 - b * 1.8, -.066), .0052, HAIR, 5)
    g += spike((-s * .044, -.336, -.043), (-s * .038, -.372, -.070), .0055, HAIR, 5)
    return g


def thigh(s):
    return blob([('+', cap((0, .0, 0), (0, -.42, 0), .066, .047), 0, HAIR)], 240, disp=lambda P: .004 * np.sin(P[..., 1] * 55 + 6 * noise(P, 9, s + 2)))


def shin(s):
    g = blob([('+', cap((0, .01, 0), (0, -.20, .004), .047, .044), 0, HAIR)], 140, disp=lambda P: .003 * np.sin(P[..., 1] * 70))
    g += lathe([(.046, 0), (.056, .003), (.054, .040), (.046, .043)], HAIR, 12, smooth=False).moved((0, -.165, .004))
    g += lathe([(.0555, 0), (.058, .002), (.057, .008), (.054, .009)], EXTRA, 12).moved((0, -.140, .004))
    g += blob([('+', cap((0, -.15, .004), (0, -.385, .010), .047, .036), 0, HAIR), ('+', ell((0, -.418, -.055), (.038, .030, .105)), .03, HAIR),
               ('&', lambda P: -.440 - P[..., 1], .003, HAIR)], 420, disp=lambda P: .002 * np.sin(P[..., 1] * 90))
    g += hull_box((0, -.434, .036), (.028, .012, .026), HAIR, .004)
    return g


def make():
    m = Model('vampire')
    m.part('Body', None, (0, 0, 0), torso())
    m.part('Cape', None, (0, 1.44, .1), collar_and_cape())
    m.part('Head', None, (0, 1.61, 0), head())
    m.part('GunTip', None, (0, 1.3, -.3))
    for n, s in (('L', -1), ('R', 1)):
        m.part('Arm' + n, None, (.22 * s, 1.38, 0), upper_arm(s))
        m.part('Fore' + n, 'Arm' + n, (0, -.285, 0), forearm(s))
        m.part('Leg' + n, None, (.09 * s, .90, 0), thigh(s))
        m.part('Shin' + n, 'Leg' + n, (0, -.44, 0), shin(s))
    return m


# MAIN piel, CLOTH levita, DARK forro/chaleco/solapas, HAIR pelo/botas/capa por fuera, BONE camisa/colmillos, EXTRA oro
PAL = [(0xd8d0d8, 0, .55, 0), (0x2a2436, 0, .7, 0), (0x6a0a18, 0, .6, 0), (0x121016, 0, .5, 0),
       (0xe8e2dc, 0, .6, 0), (0xd4aa42, .9, .28, 0), (0xff2040, 0, .4, 5), (0xff2040, 0, .4, 9)]
STAIN = 0x2a0812
