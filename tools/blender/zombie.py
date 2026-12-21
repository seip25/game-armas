"""Zombi: cuerpo esculpido, camisa rota con costillas a la vista, mandíbula móvil, codos y rodillas."""
from sculpt import *


def torso():
    body = [
        ('+', ell((0, .345, .005), (.150, .165, .105)), 0, MAIN),          # caja torácica
        ('+', ell((0, .13, .015), (.108, .13, .078)), .07, MAIN),           # panza hundida
        ('+', ell((0, .02, .01), (.125, .07, .085)), .05, MAIN),
        ('+', ell((-.075, .385, -.075), (.072, .055, .035)), .035, MAIN),   # pectorales
        ('+', ell((.075, .385, -.075), (.072, .055, .035)), .035, MAIN),
        ('+', ell((0, .40, .075), (.125, .10, .06)), .05, MAIN),            # joroba
        ('+', ell((-.175, .43, .0), (.068, .058, .062)), .05, MAIN),        # hombros
        ('+', ell((.175, .43, .0), (.068, .058, .062)), .05, MAIN),
        ('+', path([(-.17, .465, -.02), (-.08, .475, -.065), (-.015, .455, -.085)], .014), .02, MAIN),  # clavículas
        ('+', path([(.17, .465, -.02), (.08, .475, -.065), (.015, .455, -.085)], .014), .02, MAIN),
        ('+', cap((0, .44, .02), (0, .60, -.01), .055, .046), .04, MAIN),   # cuello
        ('+', path([(-.05, .47, -.055), (-.035, .58, -.045)], .010), .012, MAIN),
        ('+', path([(.05, .47, -.055), (.035, .58, -.045)], .010), .012, MAIN),
    ] + [('+', ell((0, .10 + i * .055, .088 + .035 * math.sin(i * .5)), (.014, .017, .02)), .02, MAIN) for i in range(8)]
    wound = ell((.075, .235, -.085), (.068, .095, .062))
    skin = body + [('-', wound, .012, EXTRA)]
    F = field(skin)

    def bruises(v):
        return np.clip(fbm(v, 9, 5) * 1.4 - .35, 0, .55) + np.clip(1 - np.abs(wound(v)) / .028, 0, 1) * .8
    g = blob(skin, 900, disp=lambda P: fbm(P, 26, 2) * .0035, stain=bruises, slotfn=lambda v, s: np.where((wound(v) < .004), EXTRA, s))

    # Camisa rota: cáscara apenas más grande que el cuerpo, con bordes desgarrados
    B = field(body)
    def shell(P): return B(P)[0] - .013
    shell.bounds = B.bounds
    def hem(P): return (.055 + .055 * noise(P * [1, 0, 1], 17, 4) + .03 * noise(P * [1, 0, 1], 41, 9)) - P[..., 1]
    def neck(P): return P[..., 1] - (.475 + .02 * noise(P, 20, 3) - .09 * np.exp(-(P[..., 0] / .05) ** 2) * (P[..., 2] < 0))
    hole = ell((.082, .235, -.10), (.088, .118, .10))
    def torn(P): return hole(P) - .022 * noise(P, 30, 7)
    torn.bounds = hole.bounds
    def slash(P): return np.maximum(np.abs(P[..., 0] * .8 + P[..., 1] - .30) - .009, np.maximum(P[..., 2] + .05, P[..., 0] + .02))
    g += blob([('+', shell, 0, CLOTH), ('&', hem, .004, CLOTH), ('&', neck, .004, CLOTH), ('-', torn, .004, None), ('-', slash, .003, None)],
              900, disp=lambda P: .006 * np.sin(P[..., 1] * 60 + 5 * noise(P, 9, 1)) * np.clip(.38 - P[..., 1], 0, .3) / .3 + fbm(P, 18, 8) * .004,
              stain=lambda v: np.clip(1.25 - np.abs(torn(v)) / .05, 0, .95) + np.clip(fbm(v, 11, 3) - .15, 0, .8), cut_inside=lambda v: F(v)[0])

    # Costillas a la vista
    for i in range(4):
        y = .30 - i * .036
        pts = [(.012, y - .018, -.098), (.05, y - .006, -.104), (.095, y + .008, -.086), (.128, y + .02, -.04)]
        g += blob([('+', path(pts, [.0075, .0085, .0085, .007]), 0, BONE)], 60, voxel=.005, stain=lambda v: np.clip(.25 + fbm(v, 30, 2) * .5, 0, .7))
    return g


def pelvis():
    F = [('+', ell((0, .905, .005), (.135, .075, .095)), 0, DARK), ('+', cap((-.1, .86, 0), (-.1, .80, 0), .082, .078), .04, DARK),
         ('+', cap((.1, .86, 0), (.1, .80, 0), .082, .078), .04, DARK)]
    g = blob(F, 300, disp=lambda P: fbm(P, 20, 4) * .004, stain=lambda v: np.clip(fbm(v, 9, 1) - .1, 0, .6))
    g += lathe([(.128, 0), (.136, .004), (.136, .032), (.128, .036)], HAIR, 16, smooth=False).moved((0, .945, .004), (0, 0, 0), (1, 1, .74))
    g += hull_box((0, .963, -.103), (.024, .021, .006), BONE, .004)
    return g


def head():
    ops = [
        ('+', ell((0, .05, .012), (.088, .098, .105)), 0, MAIN),           # cráneo
        ('+', ell((0, -.005, -.045), (.066, .072, .062)), .035, MAIN),      # cara
        ('+', path([(-.062, .036, -.082), (0, .028, -.105), (.062, .036, -.082)], [.015, .013, .015]), .018, MAIN),  # cejas
        ('+', ell((-.058, -.018, -.076), (.022, .015, .02)), .016, MAIN),   # pómulos
        ('+', ell((.058, -.018, -.076), (.022, .015, .02)), .016, MAIN),
        ('+', cap((0, .022, -.105), (0, -.018, -.121), .009, .013), .012, MAIN),   # nariz
        ('+', ell((0, -.048, -.086), (.040, .016, .024)), .016, MAIN),      # labio de arriba
        ('+', ell((-.09, .008, .015), (.011, .027, .018), (0, .3, .1)), .008, MAIN),
        ('+', ell((.09, .004, .015), (.011, .018, .016), (0, -.3, -.1)), .008, MAIN),
        ('-', ell((-.034, .008, -.106), (.024, .019, .024)), .010, HAIR),   # cuencas
        ('-', ell((.034, .008, -.106), (.024, .021, .024)), .010, HAIR),
        ('-', ell((-.052, -.044, -.06), (.018, .024, .025)), .018, None),   # mejillas chupadas
        ('-', ell((.052, -.044, -.06), (.018, .024, .025)), .018, None),
        ('-', ell((0, -.032, -.128), (.008, .006, .008)), .004, HAIR),
        ('-', box((0, -.098, -.05), (.07, .034, .10), .01), .006, EXTRA),   # hueco de la boca
    ]
    F = field(ops)
    gash = path([(.035, .115, -.055), (.062, .07, -.075), (.07, .03, -.07)], .009)
    g = blob(ops, 1050, voxel=.0055, disp=lambda P: fbm(P, 45, 3) * .0022 + np.where(P[..., 2] < -.05, .0016 * np.sin(P[..., 1] * 260 + 3 * noise(P, 20)), 0),
             stain=lambda v: np.clip(1.1 - gash(v) / .012, 0, 1) + np.clip(fbm(v, 14, 6) * 1.3 - .4, 0, .5))
    # Pelo ralo con mechones
    H = ell((0, .053, .014), (.093, .103, .110))
    def cutl(P): return (.066 + .035 * noise(P * [1, .2, 1], 32, 5) - (P[..., 2] > .02) * .055 + np.clip(-P[..., 2] - .06, 0, 1) * .6) - P[..., 1]
    def bald(P): return ell((.055, .13, -.02), (.05, .05, .055))(P) - .014 * noise(P, 40, 2)
    bald.bounds = H.bounds
    g += blob([('+', H, 0, HAIR), ('&', cutl, .003, HAIR), ('-', bald, .003, None)], 360, voxel=.0065,
              disp=lambda P: .0045 * np.sin(np.arctan2(P[..., 0], P[..., 2] - .01) * 34 + 6 * noise(P, 14)), cut_inside=lambda v: F(v)[0])
    for x in (-.034, .034):
        g += ball((x, .008, -.092), .0145, EYE, 10, 6)
    for i in range(-3, 4):        # dientes de arriba
        a = i * .0125
        g += spike((a, -.052, -.094 + a * a * 9), (a * 1.02, -.072 - .004 * ((i * 7) % 3), -.097 + a * a * 9), .0055, BONE, 5)
    return g


def jaw():
    ops = [('+', path([(-.062, .012, .012), (-.050, -.038, -.036), (0, -.052, -.078), (.050, -.038, -.036), (.062, .012, .012)], [.014, .017, .018, .017, .014]), 0, MAIN),
           ('+', ell((0, -.04, -.045), (.042, .012, .045)), .012, EXTRA)]
    g = blob(ops, 300, voxel=.0055, disp=lambda P: fbm(P, 40, 1) * .002, stain=lambda v: np.clip((v[:, 1] + .04) * 26 + .3, 0, .8))
    for i in range(-3, 4):
        a = i * .0118
        g += spike((a, -.036, -.077 + a * a * 11), (a, -.012 + .005 * ((i * 5) % 3), -.080 + a * a * 11), .0052, BONE, 5)
    return g


def upper_arm(side):
    ops = [('+', ell((0, -.02, 0), (.056, .062, .056)), 0, MAIN), ('+', cap((0, -.04, 0), (0, -.265, .004), .042, .034), .03, MAIN),
           ('+', ell((0, -.13, -.016), (.032, .065, .03)), .02, MAIN)]
    F = field(ops)
    g = blob(ops, 260, disp=lambda P: fbm(P, 30, 2) * .003, stain=lambda v: np.clip(fbm(v, 13, 3) * 1.3 - .3, 0, .6))
    def sh(P): return F(P)[0] - .013
    sh.bounds = F.bounds
    L = -.17 if side < 0 else -.215
    def edge(P): return (L + .035 * noise(P * [1, 0, 1], 38, 11 + side)) - P[..., 1]
    g += blob([('+', sh, 0, CLOTH), ('&', edge, .004, CLOTH)], 320,
              disp=lambda P: .005 * np.sin(P[..., 1] * 75 + 5 * noise(P, 12, 3)) + fbm(P, 20, 5) * .003,
              stain=lambda v: np.clip((L + .06 - v[:, 1]) * 9, 0, .7) + np.clip(fbm(v, 12, 4) - .2, 0, .6), cut_inside=lambda v: F(v)[0])
    return g


def forearm(side):
    ops = [('+', cap((0, 0, 0), (0, -.10, 0), .035, .040), 0, MAIN), ('+', cap((0, -.09, 0), (0, -.245, -.006), .038, .023), .03, MAIN),
           ('+', ell((0, -.295, -.008), (.034, .042, .018)), .02, MAIN)]
    x = [-.026, -.009, .009, .026]
    for i, fx in enumerate(x):
        b = .05 if i in (1, 2) else .042
        ops.append(('+', path([(fx, -.325, -.010), (fx * 1.25, -.325 - b, -.020), (fx * 1.35, -.325 - b * 1.7, -.040)], [.0105, .0095, .0075]), .006, MAIN))
    ops.append(('+', path([(-side * .028, -.275, -.012), (-side * .052, -.312, -.028), (-side * .050, -.345, -.046)], [.013, .010, .008]), .010, MAIN))
    bite = ell((side * .028, -.12, -.022), (.020, .058, .024))
    if side < 0:
        ops.append(('-', bite, .008, EXTRA))
    g = blob(ops, 620, voxel=.0062, disp=lambda P: fbm(P, 34, 5) * .0025,
             stain=lambda v: np.clip(fbm(v, 14, 7) * 1.3 - .3, 0, .6) + np.clip((-.33 - v[:, 1]) * 9, 0, .85) + (np.clip(1.2 - bite(v) / .014, 0, .9) if side < 0 else 0))
    if side < 0:      # hueso a la vista
        g += rod((side * .018, -.055, -.016), (side * .015, -.185, -.018), .0085, BONE, seg=7)
    for i, fx in enumerate(x):
        b = .05 if i in (1, 2) else .042
        g += spike((fx * 1.35, -.325 - b * 1.65, -.040), (fx * 1.4, -.355 - b * 1.7, -.066), .0062, HAIR, 5)
    return g


def thigh(side):
    ops = [('+', cap((0, -.01, 0), (0, -.40, -.006), .080, .056), 0, DARK), ('+', ell((0, -.14, -.012), (.072, .13, .07)), .04, DARK)]
    return blob(ops, 320, disp=lambda P: .0055 * np.sin(P[..., 1] * 55 + 6 * noise(P, 9, 2 + side)) + fbm(P, 20, 3) * .004,
                stain=lambda v: np.clip(fbm(v, 9, 5 + side) * 1.2 - .1, 0, .7) + np.clip((-.33 - v[:, 1]) * 4, 0, .4))


def shin(side):
    leg = [('+', cap((0, .0, 0), (0, -.34, .008), .047, .031), 0, MAIN), ('+', ell((0, -.11, .022), (.040, .085, .038)), .03, MAIN)]
    F = field(leg)
    g = blob(leg, 200, disp=lambda P: fbm(P, 28, 3) * .003, stain=lambda v: np.clip(fbm(v, 12, 9) * 1.4 - .1, 0, .8))
    def sh(P): return F(P)[0] - .016
    sh.bounds = F.bounds
    L = -.12 if side < 0 else -.29
    def edge(P): return (L + .05 * noise(P * [1, 0, 1], 36, 21 + side)) - P[..., 1]
    g += blob([('+', sh, 0, DARK), ('&', edge, .004, DARK)], 260, disp=lambda P: .005 * np.sin(P[..., 1] * 70 + 5 * noise(P, 11, 1)),
              stain=lambda v: np.clip((L + .07 - v[:, 1]) * 9, 0, .8) + np.clip(fbm(v, 10, 2) - .1, 0, .5), cut_inside=lambda v: F(v)[0])
    shoe = [('+', ell((0, -.395, -.055), (.047, .036, .105)), 0, HAIR), ('+', cap((0, -.32, .01), (0, -.385, .012), .043, .046), .03, HAIR),
            ('&', lambda P: -.425 - P[..., 1], .004, HAIR)]
    g += blob(shoe, 200, stain=lambda v: np.clip(fbm(v, 14, 2), 0, .5))
    g += hull_box((0, -.425, -.045), (.041, .007, .090), DARK, .005)
    return g


def make():
    m = Model('zombie')
    m.part('Hips', None, (0, 0, 0), pelvis())
    m.part('Torso', None, (0, .95, 0), torso())
    m.part('Head', 'Torso', (0, .63, -.02), head())
    m.part('Jaw', 'Head', (0, -.055, -.02), jaw())
    m.part('GunTip', 'Head', (0, -.06, -.14))
    for n, s in (('L', -1), ('R', 1)):
        m.part('Arm' + n, 'Torso', (.23 * s, .42, 0), upper_arm(s))
        m.part('Fore' + n, 'Arm' + n, (0, -.27, 0), forearm(s))
        m.part('Leg' + n, None, (.1 * s, .86, 0), thigh(s))
        m.part('Shin' + n, 'Leg' + n, (0, -.41, -.005), shin(s))
    return m


PAL = [(0x7f9a64, 0, .75, 0), (0x3c4a5a, 0, .92, 0), (0x2b2f3a, 0, .92, 0), (0x1a1612, 0, .8, 0),
       (0xd8cfb8, 0, .6, 0), (0x5a0808, 0, .35, 0), (0xd8ff3c, 0, .5, 4), (0xd8ff3c, 0, .5, 8)]
STAIN = 0x3a0d08
