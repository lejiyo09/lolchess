"""Ionic Spark Gwen's own boom ("Ionic Spark Snip Snip"). Its Niagara systems are not published; its timeline, its pictures and her guitar are.
   When everything starts and how fast it flies is the client's timeline (cd_chibigwen_ionicspark_main: 0.24 s cast and dark ground, 0.25-2.20 s guitar, 2.14 s missiles of 4000 units a second);
   where, how large and in which colours was measured in the owner's recording (98-102 s, 1 unit = .56 px across at 1920). The guitar is her own part `Scissors` in the boom's own picture, one half on the bones of each blade.
   Writes assets/boomfx/68006.json in the form of tools/bake_booms.py. Usage: python3 -I tools/bake_ionic_boom.py"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__)); kit = open(os.path.join(HERE, 'bake_ionic.py'), encoding='utf-8').read(); exec(kit[kit.index('import json'):kit.index("bolt = lambda")]) # the same words for emitters
G, I, B = 't_petchibigwen_skin6_boom_galio_', 't_ionicspark_', lambda n: BOOM + n + '.png'
SKN = 'assets/characters/petchibigwen/themes/ionicspark/tier1/petchibigwen_ionicspark_tier1.skn#Scissors:%s@2,90,0'; HALF = {1: SKN % '85,86', -1: SKN % '90,134'}
P = lambda t, *a, **k: em(B(t), *a, **k)
def mesh(e, name, both=False): e['primitive'] = {'__type': 'VfxPrimitiveMesh', 'mMesh': {'mSimpleMeshName' if name.startswith(('ring', 'fan')) else 'mMeshName': name}}; e['disableBackfaceCull'] = both; return e
def keys(l, n, T0, T1): return val([[(t - T0) / (T1 - T0), v] for t, v in l]) if n else None
def over(e): e['miscRenderFlags'] = 1; return e # not hidden by what stands there

def guitar(T0, T1, path, head, wide, k=5.7, rim=([.1, .9, 1], .0), swell=None, halo=False):
    """Both halves from T0 to T1; path: where the pivot is [right, up, forward], head: which way the neck points (degrees to the right of forward), wide: how far it is open"""
    L = []
    for s in (1, -1):
        e = em('ue/boom_chibigwen_ionicspark/content/tier1/textures/t_boom_petchibigwen_ionicspark_boom.png', life=T1 - T0, n=1, wait=T0, size=k, bind=1, on=30, scale=swell); mesh(e, HALF[s], True); e['blendMode'] = 3
        if path: e['Path'] = keys(path, 3, T0, T1)
        ts = sorted({t for t, _ in head} | {t for t, _ in wide}); at = lambda l, t: next((a[1] + (b[1] - a[1]) * (t - a[0]) / ((b[0] - a[0]) or 1) for a, b in zip(l, l[1:]) if a[0] <= t <= b[0]), l[-1][1] if t > l[-1][0] else l[0][1])
        e['Heading'] = keys([[t, [-90, at(head, t), s * at(wide, t)]] for t in ts], 3, T0, T1)
        for grow, a in ((1.03, .75), (1.065, .3)) if halo else ():
            h = dict(em(B('3161color-hold'), life=T1 - T0, n=1, wait=T0, size=k * grow, bind=1, at=[0, -3, 0], col=[1, .86, .2, a], on=28, scale=swell)); mesh(h, HALF[s], True); h['Heading'] = e['Heading']; L.append(h)
            if path: h['Path'] = e['Path']
        e['reflectionDefinition'] = {'fresnel': rim[1], 'fresnelColor': rim[0] + [1]}; e['FineRim'] = True; L.append(e)
    return L
star = lambda n, r, s, col, wait, life=.6, v=0, t='star1', **k: P((I if t == 'star1' else G) + t, life=('~', life * .6, life), n=n, wait=wait, size=('~', s * .55, s * 1.2), col=col, at=k.pop('at', [0, 40, 0]), ball=r, vel=[0, v, 0] if v else None, drag=3 if v else None, scale=[[0, .1], [.2, 1], [.6, .85], [1, 0]], on=40, **k)
glint = lambda n, r, s, wait, life=.5, **k: star(n, r, s, [.86, .9, 1, 1], wait, life, 0, 'glow03', add=True, **k)
shards = lambda n, r, s, wait, cols, life=.8, v=0, **k: [P(G + 'lightning05', life=('~', life * .5, life), n=n, wait=wait, size=('~', [s * .5] * 3, [s * 1.3, s * 1.5, s]), rot=('~', [0, 0, 0], [360, 0, 0]), spin=('~', [-160, 0, 0], [160, 0, 0]), div=[2, 2], rnd=True, col=c, at=k.get('at', [0, 60, 0]), ball=r, vel=[0, v, 0] if v else None, drag=2.5 if v else None, scale=[[0, .2], [.15, 1], [.7, .8], [1, .2]], over=[[0, 1], [.75, .9], [1, 0]], on=20) for c in cols]
yellow = lambda n, r, s, wait, life=.22, **k: P(G + 'lightning02', life=('~', life * .7, life * 1.3), n=n, wait=wait, size=('~', s * .7, s * 1.3), rot=('~', [0, 0, 0], [360, 0, 0]), div=[3, 3], rnd=True, col=[1, .95, .45, 1], at=k.get('at', [0, 60, 0]), ball=r, on=35)
long_ = lambda wait, w, h, p, col, rot=0, life=.2, on=34: P(I + 'lioghting02', life=life, n=1, wait=wait, size=[w, h], rot=[90, rot, 0], kind='quad', div=[1, 4], frames=3, rnd=True, at=p, col=col, over=[[0, 1], [.7, 1], [1, 0]], on=on)
VIOLET, INDIGO, SKY, CREAM = [.62, .42, 1, .9], [.36, .36, 1, .9], [.35, .85, 1, .95], [1, .95, .6, 1]

# --- a dart: a blue heart, an orange collar, a white stick with a magenta edge (the client's silhouette of it, cut in three)
def cut(v0, v1, col, L=150, W=75, on=25):
    e = P(I + 'guitar_mask03', life=-1, n=1, size=[W, L * (v1 - v0)], kind='quad', rot=[90, 180, 0], at=[0, 0, -L * (1 - v0 - v1)], col=col, uv=[1, v1 - v0], clamp=True, on=on); e['birthUVOffset'] = val([0, (v0 + v1) / 2 - .5]); return e
system('gb_dart', P(I + 'guitar_mask03', life=-1, n=1, size=[84, 160], kind='quad', rot=[90, 180, 0], col=[1, .25, .95, .8], on=24), cut(.05, .32, [.38, .8, 1, 1]), cut(.32, .47, [1, .62, .1, 1]), cut(.47, .95, [1, .97, .95, 1]))
RIBBON = lambda c, w, l, n='trail1', on=10: P(I + n, life=l, rate=70, size=[w, w], kind='trail', col=c, over=[[0, 1], [.6, .8], [1, 0]], scale=[[0, 1], [1, .3]], bind=0, on=on)
system('gb_tail', RIBBON([.42, .25, 1, .85], 46, .5), RIBBON([1, .45, 1, .9], 14, .3, 'trail1_3', 11))
system('gb_swipe2', P(G + 'trail01', life=.15, rate=90, size=[150, 150], kind='trail', col=[.7, 1, 1, .7], over=[[0, 0], [.12, 1], [.6, .9], [1, 0]], scale=[[0, .5], [.2, 1], [1, .5]], bind=0, on=27), P(I + 'mask2', life=.24, rate=70, size=[34, 34], kind='trail', col=[1, .4, .95, 1], over=[[0, 1], [1, 0]], scale=[[0, 1], [1, .3]], bind=0, on=29))
system('gb_swipe', P(G + 'trail09', life=.16, rate=90, size=[170, 170], kind='trail', col=[.1, .95, 1, .85], over=[[0, 0], [.15, 1], [1, 0]], scale=[[0, .2], [.2, 1], [1, .15]], bind=0, on=28), P(I + 'trail1', life=.24, rate=70, size=[26, 26], kind='trail', col=[1, .3, .95, .9], over=[[0, 1], [1, 0]], bind=0, on=29))
def circling(name, n, r, y, w, T, wait, grow=1.3, phase=0): # carried round her, clockwise as seen from above
    L = []
    for i in range(n):
        e = P(I + 'glow1', life=T, n=1, wait=wait, size=1, at=[0, y, 0]); a = phase + 360 * i / n; e['primitive'] = {'__type': 'VfxPrimitiveNonRenderable'}; N = 24; sn = lambda x: __import__('math').sin(__import__('math').radians(x)); q = [j / N for j in range(N + 1)]
        R = lambda t: r * (min(1, .35 + t * 5) if t < .13 else 1 + (grow - 1) * t); e['Path'] = val([[t, [sn(a + w * T * t) * R(t), 0, sn(a + w * T * t + 90) * R(t)]] for t in q]); e['Heading'] = val([[t, [0, a + w * T * t + 90, 0]] for t in q]); e['childParticleSetDefinition'] = {'childrenIdentifiers': [{'effect': c} for c in name]}; L.append(e)
    return L
band = lambda r, w, col, wait, life, pic=I + 'mask2', uv=None, on=2, add=True, **k: P(pic, life=life, n=1, wait=wait, size=1, kind=f'ring:{r - w}:4:{r + w}:4', col=col, scale=[[0, .12], [.16, .8], [.35, 1], [1, 1.05]], over=[[0, 1], [.7, .9], [1, 0]], uv=uv, add=add, on=on, **k)
haze = lambda n, r, s, wait, col, life, on=1, **k: P(G + 'mask02', life=('~', life * .7, life), n=n, wait=wait, size=('~', s * .7, s * 1.2), rot=('~', [0, 0, 0], [360, 0, 0]), spin=('~', [-40, 0, 0], [40, 0, 0]), col=col, at=k.get('at', [0, 20, 0]), ball=r, scale=[[0, .4], [.2, 1], [1, 1.15]], over=[[0, 0], [.15, 1], [.6, .8], [1, 0]], on=on)

# --- 0.24 s: what bursts out round the winner, the guitar that comes down beside it, and the light it stands in until the guitar has struck
system('gb_cast',
    [P(G + 'glow01', life=.2, n=1, size=[s, s], rot=12, at=[0, 30, 0], col=c, scale=[[0, .1], [.5, .8], [1, 1]], on=o) for s, c, o in ((330, [1, .2, .95, 1], 40), (240, [.1, .95, 1, 1], 41))], em('star3', life=.17, n=1, size=[95, 95], at=[0, 30, 0], col=[.1, .95, 1, 1], scale=[[0, .1], [.5, .8], [1, 1]], on=42), P(I + 'glow1', life=.24, n=1, wait=.12, size=[260, 260], at=[0, 60, 0], col=[.55, .95, 1, 1], scale=[[0, .3], [.3, 1], [1, .7]], over=GONE, add=True, on=42),
    star(9, 90, 165, CREAM, .16, .95, 2300, 'glow01'), star(6, 400, 110, CREAM, .3, .9, 0, 'glow01'),
    band(520, 16, [.2, .9, 1, .8], .2, .62), band(478, 16, [1, .3, .95, 1], .2, .6, on=3), band(410, 62, [1, .35, .95, .85], .32, .46, G + 'trail05', [5, 1], 4), P(I + 'glow1', life=1.3, n=1, wait=.18, size=[600, 600], rot=[90, 0, 0], kind='quad', at=[0, 3, 0], col=[.5, .2, 1, .5], scale=[[0, .2], [.3, 1], [1, 1]], over=[[0, 1], [.7, .8], [1, 0]], on=0),
    [P('warwick_skin16_common_light_rays_y01', life=.5, n=1, wait=.14 + .04 * i, size=[70, 520], at=[x, 480, z], col=[.5, .4, 1, .6], over=[[0, 0], [.25, 1], [1, 0]], add=True, on=1) for i, (x, z) in enumerate(((-420, 80), (330, 160), (-60, 380), (120, -330)))],
    shards(8, 340, 105, .18, (VIOLET, INDIGO, SKY), 1.1), shards(5, 520, 55, .5, (VIOLET, INDIGO), 1.2), haze(10, 300, 380, .26, [.38, .26, .85, .5], 1.4), haze(4, 240, 260, .3, [.95, .45, 1, .35], .8),
    circling(['gb_dart'], 3, 540, 70, 230, 1.4, .22), circling(['gb_dart', 'gb_tail'], 2, 580, 60, 330, 1, .5, 1.3, 20),
    yellow(3, 240, 130, .3), yellow(3, 300, 150, .44), yellow(2, 420, 150, .6), long_(.5, 430, 130, [320, 30, -40], CREAM, -66, .26), long_(.54, 380, 120, [-120, 30, 260], CREAM, -30, .22), long_(.8, 760, 190, [420, 20, -330], [1, 1, .15, 1], -72, .16), long_(.9, 760, 200, [380, 20, -420], [1, 1, .15, 1], -62, .13), long_(.8, 640, 150, [-560, 20, 260], [1, 1, .15, 1], -66, .16), long_(.92, 620, 170, [-330, 30, 430], [1, 1, .15, 1], -30, .12), long_(.98, 330, 120, [500, 30, -120], [1, .55, 1, 1], -20, .26),
    glint(6, 480, 250, .5, .5), glint(5, 520, 260, .78, .5), glint(3, 520, 230, 1., .5),
    P(I + 'glow1', life=1.55, n=1, wait=1.42, size=[165, 165], at=[0, 60, 0], col=[.75, .92, 1, .75], over=[[0, 0], [.12, 1], [.8, .9], [1, 0]], add=True, on=5))
D0, D1 = .46, 1.96 # counted from .24: it swings round her once, goes out to the left, comes back over the top and stands there open, then is drawn back to strike
import math
way = lambda l: [[t, [r * math.sin(math.radians(a - 54)), y, r * math.cos(math.radians(a - 54))]] for t, a, r, y in l] # a: clockwise from the far side of the field, as measured on the screen
ring = [(D0 + (.86 - .7) * k / 6, -80 + 270 * k / 6, 320 + 110 * k / 6, 170) for k in range(7)] + [(.68, 225, 560, 170), (.75, 262, 940, 200), (.86, 278, 1100, 260), (.94, 318, 900, 320), (.99, 340, 640, 280)]
system('gb_guitar', guitar(D0, D1, way(ring) + [[1.04, [-441, 150, 236]], [1.2, [-197, 150, 28]], [1.36, [-98, 150, -271]], [1.5, [-90, 170, -950]], [D1, [-90, 170, -1200]]],
    [[D0, -160], [.62, 60], [.68, 96], [.75, 118], [.86, 200], [.96, 326], [1.04, 358], [1.2, 380], [1.36, 378], [D1, 366]], [[D0, -8], [.94, -4], [1.03, -24], [1.36, -25], [1.5, -14], [D1, -14]], swell=[[0, .3], [.06, .85], [.2, 1], [1, 1]], rim=([1, .85, .2], .0)),
    [dict(P(I + 'glow1', life=.62, n=1, wait=D0, size=1, bind=1), primitive={'__type': 'VfxPrimitiveNonRenderable'}, Path=keys(way([(t, a, r * k, y) for t, a, r, y in ring] + [(D0 + .62, 350, 420 * k, 150)]), 3, D0, D0 + .62), childParticleSetDefinition={'childrenIdentifiers': [{'effect': c}]}) for k, c in ((1.25, 'gb_swipe'), (1.75, 'gb_swipe2'))],
    P(I + 'glow1', life=.55, n=1, wait=1.02, size=[360, 260], at=[-200, 140, 0], col=[1, .85, .35, .4], over=GONE, on=15), glint(4, 300, 260, 1.08, .5, at=[-200, 220, 0]), glint(2, 260, 260, 1.3, .35, at=[-150, 200, -200]),
    shards(3, 420, 95, 1.02, ([1, .85, 1, 1],), .6, at=[-420, 160, 0]), P(I + 'glow1', life=.6, n=3, wait=1.02, size=('~', 140, 210), at=[-420, 160, 0], ball=420, col=[.35, .25, 1, .55], over=GONE, add=True, on=13))
B0 = 3.3 # the field goes dark by and by, and is lit again once the guitar has struck
system('gb_dark', over(P('3161color-hold', life=B0, n=1, size=[9000, 9000], rot=[90, 0, 0], kind='quad', col=[0, 0, 0, 1], at=[0, 1, 0], over=[[0, 0], [.12, .12], [.4, .88], [.86, .88], [1, 0]], ground=True, on=-60)))

# --- 2.14 s: the guitar flies across
F = .58
system('gb_mis', guitar(0, F, None, [[0, 0], [.2, 8], [F, 2]], [[0, -30], [.1, -4], [.26, -4], [.4, -58], [F, -30]]),
    P(G + 'trail09', life=.55, rate=90, size=[110, 110], kind='trail', col=[.42, .36, 1, .95], over=[[0, 0], [.12, 1], [.55, .9], [1, 0]], scale=[[0, .2], [.2, 1.1], [1, .35]], bind=0, tile=520, on=11), P(G + 'mask04', life=.6, rate=90, size=[170, 170], kind='trail', col=[.3, .05, .9, .55], over=[[0, 0], [.2, 1], [1, 0]], scale=[[0, .1], [.25, 1], [1, .6]], bind=0, on=8),
    [P(G + 'mask02', life=('~', .16, .3), rate=55, size=('~', 90, 210), rot=('~', [0, 0, 0], [360, 0, 0]), at=[0, 0, -40], ball=60, col=c, bind=0, scale=[[0, .6], [1, 1.2]], over=[[0, 1], [.5, .8], [1, 0]], add=a, on=o) for c, a, o in (([1, .4, 1, 1], False, 12), ([1, .75, 1, .6], True, 13), ([.35, .15, 1, .8], False, 9))],
    P(G + 'glow02', life=('~', .3, .5), rate=26, size=('~', 90, 190), ball=280, col=[.95, .95, 1, 1], bind=0, scale=[[0, .2], [.25, 1], [1, 0]], add=True, on=40), P(G + 'glow01', life=('~', .3, .6), rate=20, size=('~', 40, 95), ball=330, col=CREAM, bind=0, scale=[[0, .2], [.25, 1], [1, 0]], on=39),
    P(G + 'lightning05', life=('~', .4, .8), rate=26, size=('~', 22, 52), rot=('~', [0, 0, 0], [360, 0, 0]), div=[2, 2], rnd=True, ball=360, col=[.45, .5, 1, .9], bind=0, scale=[[0, .3], [.2, 1], [1, .3]], on=20))
system('gb_mis2', P(I + 'glow1', life=-1, n=1, size=1, col=[1, 1, 1, 0]), RIBBON([1, .72, .25, .9], 7, .5, 'mask2', 14), dict(P(I + 'glow1', life=-1, n=1, size=1, bind=1), primitive={'__type': 'VfxPrimitiveNonRenderable'}, childParticleSetDefinition={'childrenIdentifiers': [{'effect': 'gb_dart'}]}))
system('gb_arcs', long_(.02, 360, 130, [-60, 30, -120], [1, .5, 1, 1], 70, .24), long_(.16, 420, 150, [150, 30, 260], [1, .5, 1, 1], 95, .24), long_(.3, 420, 150, [180, 30, 620], [1, .55, 1, 1], 80, .24))

# --- the guitar cuts twice, and closes
def snip(t, r, wide, life=.32): # a fan of light opens on the right of the blades
    H = 26; f = lambda pic, col, on, d=0, l=life, rr=r, uv=None, add=False, scroll=None, mult=None, flip=False, scale=None: mesh(P(pic, life=l, n=1, wait=t + d, size=1, rot=[0, H, 0], at=[0, -40, 0], col=col, uv=uv, scroll=scroll, flip=flip, add=add, scale=scale or [[0, .35], [.22, .95], [1, 1.06]], over=[[0, 1], [.6, .95], [1, 0]], on=on), f'fan:60:{rr}:{wide}', True)
    c = lambda col, d, u, sc: f(I + 'noise4', col, 15, d, life - d, uv=u, scroll=sc, add=True, scale=[[0, .9], [1, 1.04]])
    return [f(I + 'glow1', [.35, .1, .9, .7], 12, 0, life + .12, r * 1.12), f('3161color-hold', [.2, .14, .42, .6], 13), f(G + 'noise02', [.8, .7, 1.2, .7], 14, .09, life - .09, uv=[.7, .5], scroll=[.5, 0]), c([.15, 1, 1, 1], .09, [2.4, 1.1], [.5, 0]), c([1, .3, .95, 1], .09, [1.7, .9], [-.6, .2]),
        f(G + 'trail02', [.3, .95, 1, .7], 16, 0, .08), f(G + 'trail02', [1, .45, 1, 1], 17, .04), f(G + 'trail02', [1, .92, .65, 1], 18, .08, life - .08, flip=True), f(G + 'trail03', [1, .97, .85, .9], 16, .08, life - .08, flip=True, add=True)]
def spray(t, n, on=36): # what flies off to the right with it
    e = lambda pic, life, k, s, v, col, **o: P(pic, life=('~', life * .6, life), n=k, wait=t, size=s, at=[0, 0, 420], turn=('~', -12, 64), vel=('~', [-60, -40, v * .5], [60, 160, v * 1.3]), drag=2.6, col=col, rot=('~', [0, 0, 0], [360, 0, 0]), on=on, scale=[[0, .4], [.15, 1], [.7, .85], [1, 0]], **o)
    return [e(G + 'lightning02', .4, n, ('~', 70, 150), 1500, [1, .95, .3, 1], div=[3, 3], rnd=True), e(I + 'lioghting02', .3, 2, ('~', [150, 60, 1], [260, 90, 1]), 1700, [1, .98, .3, 1], div=[1, 4], frames=3, rnd=True), e(G + 'lightning05', .8, n + 4, ('~', 26, 80), 1300, [.95, .92, 1, 1], div=[2, 2], rnd=True), e(G + 'lightning05', .7, n, ('~', 30, 80), 1200, [.4, .95, 1, 1], div=[2, 2], rnd=True), e(G + 'lightning09', 1.2, 4, ('~', 60, 120), 700, [1, 1, 1, .5], div=[2, 2], rnd=True, add=True)]
E = .92
system('gb_hit', guitar(0, E, [[0, [0, 0, 0]], [.4, [20, 0, 30]], [E, [-30, 0, -10]]], [[0, 0], [.1, -6], [.4, 4], [.55, 16], [E, 18]], [[0, -24], [.06, -2], [.13, -14], [.28, -12], [.35, -20], [.42, -28], [.48, -20], [.55, 0], [E, 0]], rim=([1, .85, .15], .02), swell=[[0, 1], [.82, 1], [1, .9]], halo=True),
    snip(.04, 900, 86, .34), snip(.38, 1220, 92, .36), spray(.14, 3), spray(.46, 5), glint(6, 420, 170, .1, .5, at=[200, 0, 260]), glint(7, 560, 190, .4, .55, at=[260, 0, 300]),
    P(G + 'glow01', life=.3, n=1, wait=.55, size=[260, 260], at=[60, 40, 260], col=[1, 1, .8, 1], scale=[[0, .5], [.25, 1], [1, 0]], on=45), P(I + 'glow1', life=.3, n=1, wait=.03, size=[420, 420], col=[.7, .3, 1, .8], over=GONE, add=True, on=7), haze(6, 420, 320, .36, [.55, .2, .85, .5], .9, 6, at=[260, 0, 300]),
    [P(G + 'trail01', life=.3, n=1, wait=w, size=[480, 200], rot=[90, 90 + a, 0], kind='quad', at=[0, 10, 640], turn=a, col=c, over=GONE, on=19) for w, a, c in ((.08, 8, [1, .4, .95, .9]), (.38, 4, [1, 1, .5, .9]), (.4, 46, [.4, 1, 1, .9]))])

cuts = [{'k': 'fx', 't': .24, 'd': 3, 'sys': 'gb_cast', 'at': 'S'}, {'k': 'fx', 't': .24, 'd': 3, 'sys': 'gb_guitar', 'at': 'S'}, {'k': 'fx', 't': .24, 'd': 4, 'sys': 'gb_dark', 'at': 'S'},
        {'k': 'mis', 't': 2.14, 'sys': 'gb_mis', 'hit': 'gb_hit', 'from': [0, 200, -60], 'to': [-100, 150, 300], 'go': [4000, 4000, 4000, 4000], 'last': 1}, {'k': 'fx', 't': 2.14, 'd': 2, 'sys': 'gb_arcs', 'at': 'S'},
        *({'k': 'mis', 't': 2.14, 'sys': 'gb_mis2', 'hit': None, 'from': [x, 160, 0], 'to': [x, 160, 400], 'go': [4000, 4000, 4000, 4000], 'arc': a} for x, a in ((-160, -1), (160, 1)))]
def small(v): return {k: small(x) for k, x in v.items()} if isinstance(v, dict) else [small(x) for x in v] if isinstance(v, list) else round(v, 4) if isinstance(v, float) else v
out = os.path.join(HERE, '..', 'assets', 'boomfx', '68006.json'); json.dump(small({'name': 'chibigwen_ionicspark', 'cut': cuts, 'post': 0, 'systems': SYS}), open(out, 'w'), ensure_ascii=False, separators=(',', ':')); print(len(SYS), 'systems', os.path.getsize(out))
