#!/usr/bin/env python3
"""Ionic Spark Gwen (68006). The client's effects for her are Niagara systems that are not published; the pictures they use are, and so are her parts, faces and motions.
   This puts the pictures together again as in the owner's recording (review of the figure, 19.1, 1080p60): when, where, how large and in which colours was measured there (1.37 px = 1 unit).
   Writes assets/tacfx/68006.json in the form of tools/bake_idle.py. The crystals under her are the ones of the client's own definition for Gwen (68003).
   Usage: python3 -I tools/bake_ionic.py <data/characters/petchibigwen/animations/ionicspark.bin.json>"""
import json, os, sys
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'tacfx'); TAC, BOOM = 'ue/tactician_chibigwen_ionicspark/content/vfx/textures/', 'ue/boom_chibigwen_ionicspark/content/tier1/vfx/textures/'
CYAN, PINK, YEL, BLUE, VIO, WHITE = [.08, .88, 1, 1], [1, .42, .95, 1], [1, .92, .16, 1], [.3, .62, 1, 1], [.55, .38, 1, 1], [1, 1, 1, 1]
E6 = 't_petchibigwen_skin6_emote_'

def tag(s):
    x = 0x811c9dc5
    for c in s.lower().encode(): x = ((x ^ c) * 0x01000193) & 0xffffffff
    return '{%08x}' % x
def val(v): # a number or vector; ('~', lowest, highest) is rolled for each particle; [[t, v], …] over its life
    if isinstance(v, tuple):
        lo, hi = v[1], v[2]; one = not isinstance(lo, (list, tuple)); lo, hi = ([lo], [hi]) if one else (lo, hi)
        return {'constantValue': 1 if one else [1] * len(lo), 'dynamics': {'times': [0], 'values': [1 if one else [1] * len(lo)], 'probabilityTables': [{'keyTimes': [0, 1], 'keyValues': [a, b]} for a, b in zip(lo, hi)]}}
    if isinstance(v, list) and v and isinstance(v[0], list): return {'dynamics': {'times': [a for a, _ in v], 'values': [b for _, b in v]}}
    return {'constantValue': v}
def em(tex, life=.4, n=None, rate=None, time=None, wait=0, size=20, scale=None, col=WHITE, over=None, add=False, kind=None, rot=0, spin=None, at=[0, 0, 0], turn=None, vel=None, drag=None, acc=None, ball=None, box=None, bind=None,
       div=None, frames=None, rnd=False, fps=None, ground=False, on=0, mult=None, scroll=None, uv=None, clamp=False, along=False, flip=False, wear=None, wash=None, mscroll=None, muv=None, local=True, tile=None, cut=None):
    """n: so many at once; rate: per second for `time` seconds; size: half its extent, or [half width, half height]; at: from the joint, turn: that turned about the upright axis; over: alpha (or colour) over its life"""
    s3 = lambda s: s if isinstance(s, tuple) else [s, s, s] if not isinstance(s, list) else s + [s[0]] * (3 - len(s)); e = {'texture': tex if tex.startswith('ue/') or '/' in tex else TAC + tex + '.png', 'blendMode': 4 if add else 1, 'alphaRef': 0, 'pass': on, 'particleLifetime': val(life), 'birthColor': val(col), 'timeBeforeFirstEmission': wait, 'bindWeight': val(1 if bind is None else bind), 'isLocalOrientation': 1 if local else 0}
    if isinstance(size, tuple) and not isinstance(size[1], list): e['isUniformScale'] = True; size = ('~', [size[1]] * 3, [size[2]] * 3)
    e['birthScale0'] = val(s3(size)); prim = kind if kind and not kind.startswith(('ring', 'trail')) else None
    if n == 1: e['isSingleParticle'] = 1
    elif n: e['rate'] = val(n * 60.); e['lifetime'] = .017
    else: e['rate'] = val(rate); 
    if time: e['lifetime'] = time
    if kind and kind.startswith('ring'): e['primitive'] = {'__type': 'VfxPrimitiveMesh', 'mMesh': {'mSimpleMeshName': kind}}; e['disableBackfaceCull'] = True
    elif kind == 'trail': e['primitive'] = {'__type': 'VfxPrimitiveCameraTrail', 'mTrail': {'mCutoff': cut or 0, 'mBirthTilingSize': val([tile or 0, 0, 0])}}
    elif prim: e['primitive'] = {'__type': 'VfxPrimitive' + {'quad': 'ArbitraryQuad', 'ray': 'Ray'}[prim]}
    if scale: e['scale0'] = val([[t, s3(v)] for t, v in scale])
    if over: e['Color'] = val([[t, [1, 1, 1, v] if not isinstance(v, list) else v] for t, v in over])
    if rot: e['birthRotation0'] = val(rot if isinstance(rot, (list, tuple)) else [rot, 0, 0])
    if spin: e['birthRotationalVelocity0'] = val(spin if isinstance(spin, (list, tuple)) else [spin, 0, 0])
    if at != [0, 0, 0] or turn is not None or ball: e['SpawnShape'] = {'__type': 'VfxShapeSphere' if ball else 'VfxShapeLegacy', 'radius': ball or 0, 'emitOffset': val(at), 'emitRotationAngles': [val(turn)] if turn is not None else [], 'emitRotationAxes': [[0, 1, 0]] if turn is not None else []}
    if box: e['SpawnShape'] = {'__type': 'VfxShapeBox', 'Size': box, 'emitOffset': val(at)}
    if vel: e['birthVelocity'] = val(vel)
    if drag: e['birthDrag'] = val([drag] * 3)
    if acc: e['worldAcceleration'] = val(acc)
    if div: e['texDiv'] = div; e['numFrames'] = frames or div[0] * div[1]
    if rnd: e['isRandomStartFrame'] = True
    if fps: e['frameRate'] = fps
    if ground: e['isGroundLayer'] = 1
    if mult: e['textureMult'] = {'textureMult': TAC + mult + '.png', 'birthUvScrollRateMult': val(mscroll or [0, 0]), 'uvScaleMult': val((muv or [1, 1]))}
    if scroll: e['birthUvScrollRate'] = val(scroll)
    if uv: e['uvScale'] = val(uv)
    if clamp: e['texAddressModeBase'] = 2
    if along: e['isDirectionOriented'] = True
    if flip: e['TextureFlipU'] = True
    if wear: e['alphaErosionDefinition'] = {'erosionMapName': TAC + wear[0] + '.png', 'erosionDriveCurve': val(wear[1]), 'erosionFeatherIn': .15, 'erosionFeatherOut': .1, 'erosionSliceWidth': 2, 'erosionMapChannelMixer': val([1, 0, 0, 0])}
    return e
SYS = {}
def system(name, *l): SYS[name] = {'__type': 'VfxSystemDefinitionData', 'particleName': name, 'particlePath': name, 'complexEmitterDefinitionData': [x for y in l for x in (y if isinstance(y, list) else [y])]}; return name
GONE, POP = [[0, 1], [.6, 1], [1, 0]], [[0, .3], [.15, 1.1], [.3, 1], [.8, 1], [1, 0]]
bolt = lambda n, r, y=60, s=32, wait=0, **k: em('t_petchibigwen_skin6_idle_lightning03_2', life=('~', .22, .42), n=n, wait=wait, size=('~', s * .6, s * 1.2), rot=('~', [0, 0, 0], [360, 0, 0]), at=[0, y, 0], ball=r, div=[3, 3], on=6, **k)
stars = lambda n, v, life=.9, s=11, wait=0, y=50, **k: em('star3', life=('~', life * .6, life), n=n, wait=wait, size=('~', s * .6, s * 1.5), col=YEL, scale=[[0, .3], [.15, 1], [.6, .9], [1, 0]], kind='quad', rot=('~', [0, 0, 0], [0, 180, 0]), spin=('~', [0, 200, 0], [0, 500, 0]), at=[0, y, 0], ball=12, vel=[0, v, 0], drag=2.2, on=7, **k)
def wedges(places, col=WHITE, life=.5, wait=0): # white wedges that shoot out from her head; the client's colours run from pink to blue
    return [em('t_petchibigwen_skin6_finisher_g_music06', life=life, n=1, wait=wait, size=[15, 21], rot=a, at=p, vel=[p[0] * .75, (p[1] - (232 if p[1] > 200 and p[2] > 100 else 112)) * .75, 0], drag=3, col=col, mult=E6 + 'dance_color2' if col == WHITE else None, scale=[[0, .4], [.12, 1.1], [.35, 1], [1, .15]], over=[[0, 1], [.7, 1], [1, 0]], on=5) for p, a in places]
def burst(k=1, y=45, wait=0, first=True): # what hides her as she changes, and what each big blow of the guitar ends in
    P = E6 + 'tauntlu036'; up = lambda lo, hi: ('~', [lo] * 3, [hi] * 3)
    petal = lambda n, col, a, b, w, d=0, l=.42: em(P, life=('~', l * .7, l), n=n, wait=wait + d, size=('~', [w * .6 * k, a * k, 1], [w * 1.2 * k, b * k, 1]), rot=None, kind='ray', along=True, flip=False, col=col, at=[0, y * .3 * k, 0], vel=('~', [-46 * k, 2 * k, -16 * k], [46 * k, 38 * k, 16 * k]), scale=[[0, [.35, .2, 1]], [.18, [1, 1, 1]], [.6, [.9, 1.12, 1]], [1, [.35, 1.2, 1]]], over=[[0, 1], [.65, .95], [1, 0]], on=3)
    smoke = lambda n, col, r, l, d=0: em(E6 + 'tauntlu032', life=('~', l * .6, l), n=n, wait=wait + d, size=('~', 24 * k, 46 * k), rot=('~', [0, 0, 0], [360, 0, 0]), spin=('~', [-60, 0, 0], [60, 0, 0]), div=[2, 2], rnd=True, col=col, at=[0, y * k, 0], ball=r * k, vel=('~', [-60 * k, 40 * k, -30 * k], [60 * k, 260 * k, 30 * k]), drag=4, scale=[[0, .4], [.2, 1], [1, .75]], over=[[0, 1], [.45, .85], [1, 0]], on=2)
    return ([petal(5, [1, .15, .95, 1], 45, 70, 17, 0, .2), petal(3, [1, .72, .42, .85], 80, 110, 20, 0, .2)] if first else []) + [petal(16, CYAN, 95, 175, 32, .05), petal(11, PINK, 100, 180, 14, .05), petal(9, [.2, .72, .98, 1], 60, 115, 38, .1, .4), smoke(16, [.2, .8, 1, .95], 42, .36, .08), smoke(9, [.3, .5, .95, .85], 54, .5, .16),
        em('t_t_petchibigwen_skin6_emote_yglow1', life=.42, n=1, wait=wait + .04, size=[74 * k, 74 * k], col=[.75, 1, 1, 1], at=[0, y * .55 * k, 0], scale=[[0, .4], [.2, 1.1], [1, .5]], over=[[0, 1], [.5, .8], [1, 0]], add=True, on=8), em('t_t_petchibigwen_skin6_emote_yglow1', life=.6, n=1, wait=wait + .04, size=[150 * k, 150 * k], rot=[90, 0, 0], kind='quad', ground=True, col=[.45, .6, 1, .55], over=GONE, add=True, on=-3),
        bolt(3, 95 * k, y * k, 40 * k, wait + .04), bolt(3, 125 * k, y * k, 34 * k, wait + .2), stars(7, 420 * k, .8, 19, wait + .06), em(E6 + 'dancemask', life=('~', .3, .55), n=2, wait=wait + .1, size=('~', 4, 7), col=[1, .1, .9, 1], at=[0, y, 0], ball=10, vel=[0, 340 * k, 0], drag=2, scale=POP, on=7)]
def shot(k, turns, far=430, spark=True): # one stroke over the strings: a beam along the ground, waves of colour on both sides of it, puffs that stay behind
    L = []
    for a in turns:
        r = [90, a, 0]; w, h = 95 * k, 165 * k
        L += [em(E6 + 'tauntcolormask02', life=.3, n=1, size=[w, h], kind='quad', rot=r, at=[s * w, 3, far], turn=a, vel=[0, 0, 420], drag=4, flip=s > 0, clamp=True, scale=[[0, [.3, .5, 1]], [.25, [1, 1, 1]], [1, [1.1, 1.05, 1]]], over=[[0, 1], [.5, .9], [1, 0]], on=1) for s in (-1, 1)]
        L += [em('t_petchibigwen_skin6_finisher_g_trail06', life=.34, n=1, size=[34 * k, 230], kind='quad', rot=r, at=[0, 5, 375], turn=a, col=[1, .55, .98, 1], over=[[0, 1], [.35, 1], [1, 0]], scale=[[0, [1.6, 1, 1]], [1, [.3, 1, 1]]], add=True, on=4), em('t_petchibigwen_skin6_finisher_g_trail07', life=.45, n=1, size=[26 * k, 230], kind='quad', rot=r, at=[0, 6, 375], turn=a, col=[.5, 1, 1, 1], over=[[0, 1], [.5, .8], [1, 0]], add=True, on=5)]
        L += [em(E6 + 'tauntlu034', life=.3, rate=26, time=.2, size=('~', [9 * k, 17 * k, 1], [15 * k, 34 * k, 1]), kind='quad', rot=[90, a + 90, 0], box=[4, 0, 160], at=[0, 7, 340], turn=a, div=[2, 2], rnd=True, col=PINK, over=GONE, on=6)]
    if spark: L += [em(E6 + 'tauntlu032', life=('~', .35, .7), n=int(6 * k + 1), size=('~', [30 * k, 19 * k, 1], [44 * k, 26 * k, 1]), kind='quad', rot=('~', [90, -25, 0], [90, 25, 0]), box=[95, 0, 130], at=[0, 4, 300], div=[2, 2], rnd=True, col=c, over=[[0, .9], [.45, .6], [1, 0]], on=0) for c in ([.1, .82, 1, .9], [.3, .5, 1, .8])] + [dict(bolt(2, 40, 40, 24, .02), EmitterPosition=val([0, 0, 170])), dict(stars(3, 120, .7, 7), EmitterPosition=val([0, 0, 200]))]
    return L
system('ionic_joke', wedges([([-104, 146, 20], 62), ([-96, 96, 20], 100), ([-60, 190, 20], 24)]), bolt(5, 78, 80, 26), [em('t_petchibigwen_skin6_finisher_g_music01', life=1.3, n=1, wait=w, size=[s, s], kind='quad', rot=[0, a, 0], spin=[0, 420, 0], at=p, scale=[[0, .2], [.08, 1.15], [.15, 1], [.88, 1], [1, 0]], on=6) for p, s, a, w in (([-74, 128, 34], 25, 0, 0), ([103, 78, 34], 30, 70, .03), ([-104, 40, 34], 24, 140, .06))])
system('ionic_shot1', shot(1.1, [0]), [dict(e, SpawnShape={**(e.get('SpawnShape') or {'__type': 'VfxShapeLegacy', 'radius': 0}), 'emitOffset': val([0, 20, 390])}) for e in burst(.8, 30, .03, False)]); system('ionic_shot2', shot(1.15, [-21, 21], 400)); system('ionic_shot3', shot(.75, [0], 470)); system('ionic_lines', shot(.001, [-45, 45], 400, False)); system('ionic_shot4', shot(1.3, [0], 440), dict(bolt(5, 60, 90, 30), EmitterPosition=val([0, 30, 165])), wedges([([-92, 290, 175], 40), ([-100, 240, 175], 80), ([-76, 210, 175], 110)], [.3, 1, 1, 1], .55),
    [em(E6 + 'ystar4', life=l, n=1, size=[s, s], at=p, rot=8, col=c, scale=POP, on=8) for p, s, c, l in (([92, 242, 195], 30, PINK, .32), ([-70, 228, 195], 17, YEL, .3))], em(E6 + 'ystar4', life=.75, n=1, wait=.14, size=[31, 31], at=[88, 244, 197], rot=8, col=CYAN, scale=[[0, .4], [.1, 1], [.75, .8], [1, 0]], on=9))
# the dance: a stage of light that stays as long as she dances
R = 144; flat = dict(kind='quad', rot=[90, 0, 0], ground=True); stay = dict(life=-1, n=1)
system('ionic_open', em(E6 + 'dance_ground_ring5', life=.5, n=1, size=[R * 1.35] * 2, col=[.45, .95, 1, .9], scale=[[0, .3], [.4, .85], [1, 1]], over=GONE, on=-2, **flat), em(E6 + 'dance_ground_ring4', life=.4, n=1, size=[R * 1.1] * 2, col=[.1, .95, 1, 1], scale=[[0, .35], [.35, 1], [1, 1.02]], over=[[0, 1], [.5, .9], [1, 0]], add=True, on=-3, **flat))
grow = [[0, .3], [.02, 1]]
system('ionic_stage',
    em(E6 + 'dance_ground_ring6', size=[R * 1.2] * 2, col=[.27, .52, .95, .72], on=-9, **stay, **flat), em(E6 + 'dance_ground_ring4', size=[R * 1.2] * 2, col=[.25, .5, 1, .55], on=-8, **stay, **flat), em('t_t_petchibigwen_skin6_emote_yglow1', size=[R * 1.7] * 2, col=[.5, .4, 1, .4], add=True, on=-12, **stay, **flat),
    [em('t_t_petchibigwen_skin6_emote_yglow1', life=1.6, rate=2.2, size=('~', 34, 62), kind='quad', rot=[90, 0, 0], ground=True, box=[75, 0, 75], at=[0, 1, 0], col=c, over=[[0, 0], [.4, 1], [1, 0]], on=-7) for c in ([1, .35, .8, .55], [.8, .4, 1, .5])],
    em(E6 + 'dance_ground_ring3', size=[R * 1.265] * 2, col=[1, .42, .95, 1], on=-5, **stay, **flat), em(E6 + 'dance_ground_ring5', size=[R * 1.24] * 2, col=[1, .75, 1, .9], add=True, on=-4, **stay, **flat),
    [em(E6 + 'dance_glowstar0' + t, life=.26, rate=4.2, kind=f'ring:{R * .985}:3:{R * 1.34}:3', size=1, rot=('~', [0, 0, 0], [0, 360, 0]), div=[1, 4], rnd=True, uv=[1, 1], col=c, over=[[0, 1], [.7, 1], [1, 0]], on=-3 + i) for i, (t, c) in enumerate((('6', [.3, .6, 1, .95]), ('7', PINK)))],
    [em(E6 + 'dance_guangzhu5', size=1, kind=f'ring:{R * 1.02}:0:{R * 1.62}:165', col=[.5, .3, 1, .5], uv=[5, 1], scroll=[s, 0], mult=E6 + 'dance_guangzhu02', muv=[6, 1], mscroll=[-s * 1.7, 0], add=True, on=1, **stay) for s in (.12, -.17)],
    [em(E6 + 'dance_glowstar04_1', life=.42, rate=3.2, size=('~', 26, 36), kind='quad', rot=('~', [90, 0, 0], [90, 360, 0]), box=[46, 0, 40], at=[0, 2, 0], col=[.55, 1, 1, 1], scale=[[0, .3], [.25, 1], [1, 1.1]], over=GONE, add=True, ground=True, on=-1)],
    em('t_petchibigwen_skin6_finisher_g_trail15', life=.28, rate=7, size=('~', 22, 40), rot=('~', [0, 0, 0], [360, 0, 0]), at=[0, 34, 0], ball=112, div=[2, 2], rnd=True, col=[1, .98, .72, 1], over=GONE, on=6), em('t_petchibigwen_skin6_idle_lightning03_2', life=.36, rate=4.5, size=('~', 28, 52), rot=('~', [0, 0, 0], [360, 0, 0]), at=[0, 70, 0], ball=175, div=[3, 3], on=6),
    em('star3', life=.7, rate=6, size=('~', 6, 15), col=[1, .92, .6, 1], kind='quad', rot=('~', [0, 0, 0], [0, 60, 0]), at=[0, 85, 0], ball=110, scale=POP, on=7))
FLOOR = dict(kind='quad', rot=[90, 0, 0], ground=True)
def landing(w): # as she stands there again: a star and a jagged ring on the ground, a ring that runs outward, petals behind her (41.0-41.3 s)
    P = E6 + 'tauntlu036'; petal = lambda n, col, a, b, t: em(P, life=('~', .16, .3), n=n, wait=w + t, size=('~', [8, a, 1], [15, b, 1]), kind='ray', along=True, col=col, at=[0, 40, -20], vel=('~', [-34, 6, -6], [34, 34, 4]), scale=[[0, [.4, .2, 1]], [.25, [1, 1, 1]], [1, [.3, 1.2, 1]]], over=[[0, 1], [.7, .9], [1, 0]], on=-1)
    return [em('t_t_petchibigwen_skin6_emote_yglow1', life=.4, n=1, wait=w, size=[300, 300], at=[0, 40, 0], col=[.6, .35, 1, .6], over=[[0, 0], [.2, 1], [1, 0]], add=True, on=-6),
        em(E6 + 'dance_glowstar', life=.36, n=1, wait=w, size=[128, 128], at=[0, 2, 26], col=[1, .3, .95, 1], scale=[[0, .5], [.25, 1], [1, .3]], over=[[0, 1], [.8, 1], [1, 0]], on=-3, **FLOOR), em(E6 + 'dance_glowstar', life=.36, n=1, wait=w, size=[106, 106], at=[0, 3, 26], col=[.1, .95, 1, 1], scale=[[0, .5], [.25, 1], [1, .3]], over=[[0, 1], [.8, 1], [1, 0]], on=-2, **FLOOR),
        em(E6 + 'dance_ground_ring5', life=.36, n=1, wait=w, size=[185, 185], col=[1, .4, .95, 1], scale=[[0, .7], [.4, 1], [1, 1]], over=[[0, 1], [.8, .9], [1, 0]], on=-4, **FLOOR), em(E6 + 'dance_ground_ring3', life=.5, n=1, wait=w + .06, size=[150, 150], col=[.4, .85, 1, .8], over=[[0, 0], [.2, 1], [.7, .8], [1, 0]], on=-4, **FLOOR),
        em(BOOM + 't_ionicspark_mask2.png', life=.34, n=1, wait=w + .04, size=1, kind='ring:268:3:282:3', col=[.3, .9, 1, .8], scale=[[0, .45], [.4, .85], [1, 1]], over=[[0, 1], [.6, .8], [1, 0]], add=True, on=-4), petal(6, [1, .35, .9, 1], 60, 120, .03), petal(6, [.1, .9, 1, 1], 45, 85, .08), stars(6, 420, .7, 15, w + .05), bolt(4, 120, 45, 40, w + .06)]
system('ionic_change', burst(1)); system('ionic_back', burst(.85), wedges([([-60, 178, 20], 30), ([0, 196, 20], 0), ([60, 178, 20], -30)], YEL, .5, .62), landing(1.44))
system('ionic_stick', em(E6 + 'tauntlu024', life=1.4, n=1, wait=.12, size=[9, 22], rot=-22, at=[36, 82, 10], col=[1, 1, 1, 1], over=[[0, [1, .92, .1, 1]], [.55, [1, .9, .1, 1]], [.72, [1, .3, .95, 1]], [.92, [.95, .1, .95, 1]], [1, [.95, .1, .95, 0]]], on=8))
system('ionic_lights', [em('warwick_skin16_common_light_rays_y01', life=1, n=1, size=[52, 150], rot=a, at=[x, 128, 40], col=[.66, .36, 1, .95], over=[[0, 0], [.25, 1], [.7, .9], [1, 0]], add=True, on=5) for x, a in ((-128, -26), (128, 26))], [em('warwick_skin16_common_light_rays_y01', life=.9, n=1, size=[40, 125], rot=a, at=[x, 185, -40], col=[.66, .36, 1, .9], over=[[0, 0], [.25, 1], [.7, .9], [1, 0]], add=True, on=-1) for x, a in ((-140, -34), (140, 34))], [em('t_t_petchibigwen_skin6_emote_yglow1', life=1, n=1, size=[22, 22], at=[x, 3, 95], col=[.7, .5, 1, 1], over=[[0, 0], [.25, 1], [.7, .9], [1, 0]], add=True, on=5) for x in (-84, 84)], em('t_t_petchibigwen_skin6_emote_yglow1', life=1, n=1, size=[165, 165], col=[.2, .4, 1, .6], over=[[0, 0], [.3, 1], [.7, .8], [1, 0]], add=True, on=-2, **flat), em('t_petchibigwen_skin6_doll_emote_taunt_par01', life=.9, rate=22, time=.6, size=('~', 2.5, 5), div=[2, 2], rnd=True, col=[.7, 1, .95, 1], at=[0, 60, 0], ball=120, vel=[0, -26, 0], over=GONE, on=6), bolt(4, 85, 40, 22, .15))
system('ionic_smash', [dict(e, SpawnShape={**(e.get('SpawnShape') or {'__type': 'VfxShapeLegacy', 'radius': 0}), 'emitOffset': val([0, 24, 185])}) for e in burst(.95, 26, 0, False)], shot(1.2, [0], 330, False))
system('ionic_ribbon', em(BOOM + 't_ionicspark_trail1.png', life=.3, rate=90, size=[15, 15], kind='trail', col=[.2, .95, 1, .95], over=[[0, 1], [1, .2]], scale=[[0, 1], [1, .25]], bind=0, on=3), em(BOOM + 't_ionicspark_trail1_3.png', life=.34, rate=90, size=[11, 11], kind='trail', col=PINK, over=[[0, 1], [1, .2]], scale=[[0, 1], [1, .3]], bind=0, at=[0, 12, 0], on=4))
system('ionic_run', em(BOOM + 't_ionicspark_trail1.png', life=.62, rate=90, size=[30, 30], kind='trail', col=[.2, .95, 1, .95], over=[[0, 1], [1, .2]], scale=[[0, 1], [1, .25]], bind=0, on=3), em(BOOM + 't_ionicspark_trail1_3.png', life=.68, rate=90, size=[24, 24], kind='trail', col=PINK, over=[[0, 1], [1, .2]], scale=[[0, 1], [1, .3]], bind=0, at=[0, 20, 0], on=4), em('t_petchibigwen_skin6_idle_lightning03_2', life=.32, rate=9, size=('~', 16, 30), rot=('~', [0, 0, 0], [360, 0, 0]), ball=16, div=[3, 3], bind=0, on=6), em('star3', life=.7, rate=7, size=('~', 4, 9), col=YEL, kind='quad', rot=('~', [0, 0, 0], [0, 60, 0]), ball=20, scale=POP, bind=0, on=7))
system('ionic_puff', [em(t, life=('~', .45, .8), rate=r, size=('~', a, b), rot=('~', [0, 0, 0], [360, 0, 0]), div=[2, 2], rnd=True, at=[0, 26, 0], ball=12, vel=[0, 10, 0], scale=[[0, .55], [.3, 1], [1, 1.25]], over=[[0, [.05, .95, 1, k]], [.3, [.2, .8, 1, k * .8]], [.6, [.4, .58, 1, k * .5]], [1, [.5, .5, 1, 0]]], bind=0, on=1) for t, r, a, b, k in (('t_dmg_skin37_smoke_2x2', 34, 24, 42, .9), (E6 + 'tauntlu032', 12, 16, 30, .55))])
for i, c in ((1, [.1, .85, 1, .5]), (2, [1, .25, .95, .5])): system(f'ionic_wand{i}', em('t_t_petchibigwen_skin6_emote_yglow1', life=-1, n=1, size=[24, 24], col=c, bind=1, add=True, on=3))
system('ionic_cheer', em('star3', life=.8, rate=7, time=2.6, size=('~', 4, 8), col=YEL, kind='quad', rot=('~', [0, 0, 0], [0, 60, 0]), at=[0, 60, 0], ball=62, scale=POP, on=7),
    em('t_emote_z_r_cloud_06', life=.75, n=1, wait=1.45, size=[132, 132], col=[.2, .85, .95, .95], scale=[[0, 1.15], [.7, 1], [1, .95]], over=[[0, 0], [.35, .8], [.75, 1], [1, 0]], on=-3, **flat), em('t_r_ringpoperosion', life=.55, n=1, wait=1.95, size=[74, 74], col=[.45, .5, 1, 1], over=GONE, add=True, on=-2, **flat), em('t_t_petchibigwen_skin6_emote_yglow1', life=.75, n=1, wait=2, size=[105, 105], col=[.75, .3, 1, .8], over=[[0, 0], [.4, 1], [1, 0]], add=True, on=-4, **flat),
    em(E6 + 'dance_glowstar', life=.7, n=1, wait=1.65, size=[42, 42], col=[.1, .95, 1, 1], scale=[[0, .1], [.7, 1], [1, .9]], over=GONE, on=-1, **flat), em(E6 + 'dance_glowstar', life=.45, n=1, wait=1.95, size=[44, 44], col=[1, .3, .95, .9], scale=[[0, .5], [1, 1]], over=GONE, on=0, **flat), bolt(4, 62, 26, 24, 1.95), bolt(4, 66, 26, 24, 2.2), stars(6, 90, .8, 9, 1.7), em(E6 + 'tauntlu034', life=.5, n=9, wait=2.05, size=('~', 14, 24), rot=('~', [0, 0, 0], [360, 0, 0]), div=[2, 2], rnd=True, at=[0, 22, 0], ball=46, col=[.2, .9, 1, .85], over=GONE, on=3),
    em(E6 + 'dance_glowstar', life=.32, n=1, wait=2.75, size=[74, 74], col=[.1, 1, 1, 1], scale=[[0, .5], [.3, 1], [1, .8]], over=GONE, on=1, **flat), em(E6 + 'tauntlu037', life=.3, n=1, wait=2.75, size=[14, 52], at=[0, 84, 0], col=[.6, 1, 1, 1], over=GONE, add=True, on=6))

G = next(v for v in json.load(open(sys.argv[1])).values() if isinstance(v, dict) and 'mClipDataMap' in v)['mClipDataMap']
def parts(k): return [[e.get('mStartFrame') or 0, e.get('mEndFrame') or 0, [tag(x) for x in e.get('mShowSubmeshList') or []], [tag(x) for x in e.get('mHideSubmeshList') or []]] for e in (G[k].get('mEventDataMap') or {}).values() if e.get('__type') == 'SubmeshVisibilityEventData'] if k else []
BODY = ['Body', 'Hair', 'Eye_Base', 'Mouth_Base']; doll = lambda a=0, b=0, guitar=True: [[a, b, [tag('Doll')] + ([tag('Scissors')] if guitar else []), [tag(x) for x in BODY]]]
A, X, D = 'AS_PetChibiGwenIonicSpark', 'AS_PetChibiGwen_IonicSpark_', 'PetChibiGwen_IonicSpark_Doll_'
fx = lambda *l: [[f, to, n, j, again, *more] for f, to, n, j, again, *more in l]
RIB = 'Scissors_F_Track2' # the head of the guitar
ACTS = {
    A + 'joke': dict(sub=parts('Joke01'), fx=fx((9, 0, 'ionic_joke', '', 1))),
    A + 'tuant': dict(sub=parts('Taunt01'), fx=fx((3, 0, 'ionic_shot1', '', 1), (15, 0, 'ionic_shot2', '', 1), (18, 0, 'ionic_lines', '', 1), (21, 0, 'ionic_shot3', '', 1), (26, 0, 'ionic_shot3', '', 1), (33, 0, 'ionic_shot4', '', 1))),
    A + 'DanceIn': dict(sub=parts('Dance_In'), fx=[]), A + 'DanceLoop': dict(sub=parts('Dance_Loop'), fx=fx((0, 0, 'ionic_open', '', 0), (4, 0, 'ionic_stage', '', 0))),
    A + 'CastDamage': dict(sub=parts('Cast_Damage'), fx=[]), A + 'damagehurt': dict(sub=parts('Damage_Hurt'), fx=[]), A + 'Daeth': dict(sub=parts('Death'), fx=[]),
    A + 'Run': dict(sub=[], fx=fx((0, 0, 'ionic_run', RIB, 0))), X + 'RunHaste': dict(sub=[], fx=fx((0, 0, 'ionic_run', RIB, 0))),
    X + 'Chibitodoll': dict(sub=doll(2, 0, False), fx=fx((0, 0, 'ionic_change', '', 1), (0, 0, 'ionic_stick', '', 1))), X + 'Dolltochibi': dict(sub=[[0, 0, [tag('Scissors')], []], *doll(0, 1)], fx=fx((0, 0, 'ionic_back', '', 1), (47, 0, 'ionic_lights', '', 1))),
    D + 'Idle': dict(sub=doll(), fx=[]), D + 'Tuant': dict(sub=doll(), fx=fx((0, 22, 'ionic_ribbon', RIB, 1), (11, 0, 'ionic_smash', '', 1))), A + 'DollDance01': dict(sub=doll(guitar=False), fx=fx((0, 0, 'ionic_cheer', '', 1, 6))), A + 'DollDance02': dict(sub=doll(guitar=False), fx=[]),
    X + 'Doll_Run': dict(sub=doll(guitar=False), fx=fx((0, 0, 'ionic_puff', '', 0))), X + 'Doll_RunHaste': dict(sub=doll(guitar=False), fx=fx((0, 0, 'ionic_puff', '', 0))), X + 'Doll_IdleIn': dict(sub=doll(), fx=fx((0, 18, 'ionic_ribbon', RIB, 1))),
    A + 'IdleIn': dict(sub=[[0, 0, [tag('Smears'), tag('Scissors')], []]], fx=fx((0, 18, 'ionic_ribbon', RIB, 1))), 'FanDoll': dict(sub=doll(guitar=False), sticks=1, fx=fx((0, 0, 'ionic_change', '', 0), (0, 0, 'ionic_wand1', 'Doll_R_Hand', 0), (0, 0, 'ionic_wand2', 'Doll_L_Hand', 0))),
    A + 'DollDiveIn': dict(sub=doll(), fx=[]), A + 'DollDiveIOut': dict(sub=doll(), fx=[]), A + 'DollCastDamage': dict(sub=doll(), fx=[]), A + 'DollCastCycle': dict(sub=doll(), fx=[]), 'Idle_Base': dict(sub=[[0, 0, [tag('Scissors')], []]], fx=[]),
}
T = 'assets/characters/petchibigwen/themes/ionicspark/petchibigwen_ionicspark_'; gwen = json.load(open(os.path.join(OUT, '68003.json'))); floor = next(k for k, _ in gwen['idle'] if k.endswith('idle_ground')); SYS[floor] = gwen['systems'][floor]
own = {'Arms': 'arms', 'Doll': 'doll', 'Hair': 'hair', 'Smears': 'smears', 'Body': '', 'Scissors': 'arms'}
out = {'acts': ACTS, 'skin': {'tex': T + 'face_tx_cm.tex', 'own': {tag(k): T + (v + '_' if v else '') + 'tx_cm.tex' for k, v in own.items()}, 'hide': [tag(x) for x in 'Doll Scissors Arms Smile Smears Eye_Playful Mouth_Playful Mouth_Smile Eye_Smile Eye_Tongue Eye_Scallion Eye_Love Mouth_Surprise Eye_Surprise'.split()]},
       'halt': A + 'IdleIn', 'other': {'halt': X + 'Doll_IdleIn', 'cone': {'of': [A + 'tuant', D + 'Tuant'], 'far': 3.066, 'cos': .7071, 'from': .05, 'to': 1.07, 'sec': 6}, 'into': X + 'Chibitodoll', 'back': X + 'Dolltochibi', 'stand': 2.9, 'idle': D + 'Idle', 'run': X + 'Doll_Run', 'as': {A + 'tuant': D + 'Tuant', A + 'joke': A + 'DollDance02>' + D + 'Idle', A + 'DanceIn': A + 'DollDance01>' + A + 'DollDance01', A + 'DiveIn': A + 'DollDiveIn', A + 'DiveOut': A + 'DollDiveIOut', A + 'CastDamage': A + 'DollCastDamage'}},
       'k': gwen['k'], 'skn': 'assets/characters/petchibigwen/themes/ionicspark/tier1/petchibigwen_ionicspark_tier1.skn', 'skl': 'assets/characters/petchibigwen/themes/ionicspark/tier1/petchibigwen_ionicspark_tier1.skl', 'idle': [[floor, '']], 'systems': SYS}
def small(v): return {k: small(x) for k, x in v.items()} if isinstance(v, dict) else [small(x) for x in v] if isinstance(v, list) else round(v, 4) if isinstance(v, float) else v
json.dump(small(out), open(os.path.join(OUT, '68006.json'), 'w'), ensure_ascii=False, separators=(',', ':')); print(len(SYS), 'systems', os.path.getsize(os.path.join(OUT, '68006.json')))
