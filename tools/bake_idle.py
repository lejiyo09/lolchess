#!/usr/bin/env python3
"""The effects a tactician always wears (SkinCharacterDataProperties.idleParticlesEffects: T1 Orianna's ball, Blitzcrank's lightning, …) out of the client's skin files, which
   weigh a megabyte each: assets/tacfx/<id>.json = { k: size of the figure, skn, skl, idle: [[system, bone]], systems: { path: definition } }.
   With <id>.graph.json (= data/characters/<name>/animations/<theme>.bin.json) beside it also what its emotes, its walk and its leaps set off, as acts: { clip of the packed model:
   { anm: the client's motion, fx: [[from, to, system, joint, again with every round]], sub: [[from, to, shown parts, hidden parts]], bare: [[from, to]] without the idle effects, row: fx of the whole row of clips } } in frames of 1/30 s,
   and skin: { tex, own: { part: picture }, hide } for the parts the packed model lacks (Jhin's piano and violin, faces).
   Usage: python3 -I tools/bake_idle.py <folder with <id>.json = data/characters/<name>/skins/skinN.bin.json>"""
import gzip, json, os, struct, sys
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'tacfx')

def tag(s):
    x = 0x811c9dc5
    for c in s.lower().encode(): x = ((x ^ c) * 0x01000193) & 0xffffffff
    return '{%08x}' % x

os.makedirs(OUT, exist_ok=True); total = 0; ids = []
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.json') or not f[:-5].isdigit(): continue
    d = {k.lower(): v for k, v in json.load(open(os.path.join(SRC, f))).items() if isinstance(v, dict)}
    skin = next(v for v in d.values() if v.get('__type') == 'SkinCharacterDataProperties'); keys, names = {}, {}
    for k, v in d.items():
        if v.get('__type') == 'ResourceResolver': keys.update({a.lower(): str(b).lower() for a, b in (v.get('resourceMap') or {}).items()})
        if v.get('__type') == 'VfxSystemDefinitionData': names[v['particleName'].lower()] = k; names[tag(v.get('particlePath') or '')] = k
    def find(k):
        k = str(k or '').lower(); is_sys = lambda z: z in d and d[z].get('__type') == 'VfxSystemDefinitionData'
        for z in (k, keys.get(k), keys.get(tag(k)), names.get(k), names.get(tag(k)), names.get(keys.get(k, '')), names.get(tag(keys.get(k, '')))):
            if z and is_sys(z): return z
    def painted(k): # the picture of a part that has a material of its own
        m = next((v for n, v in d.items() if k and n.lower() == str(k).lower()), None) or {}
        return next((s.get('texturePath') for s in m.get('samplerValues') or [] if s.get('TextureName') == 'Diffuse_Texture'), None)
    use = {}
    def take(k):
        s = find(k)
        if not s or s in use: return s
        v = d[s]; use[s] = {x: y for x, y in v.items() if x not in ('mSoundOnCreateDefault', 'mSoundPersistentDefault', 'assetRemappingTable')}
        for part in ('complexEmitterDefinitionData', 'simpleEmitterDefinitionData'):
            if part not in v: continue
            l = use[s][part] = [e for e in v[part] or [] if not e.get('disabled')]
            for e in l:
                for c in ((e.get('childParticleSetDefinition') or {}).get('childrenIdentifiers') or []):
                    got = take(c.get('effect') or c.get('effectKey') or c.get('effectName'))
                    if got: c['effect'] = got
        return s
    idle = [[s, e.get('boneName') or ''] for e in skin.get('idleParticlesEffects') or [] for s in [take(e.get('effectKey') or e.get('effectName'))] if s]
    acts, P = {}, skin['skinMeshProperties']; g = os.path.join(SRC, f[:-5] + '.graph.json')
    if os.path.exists(g):
        G = next(v for v in json.load(open(g)).values() if isinstance(v, dict) and 'mClipDataMap' in v)['mClipDataMap']; packed = set()
        for x in ('', '.more', '.dance'):
            b = open(os.path.join(OUT, '..', 'models', 'tacticians', f[:-5] + x + '.glb'), 'rb').read(); b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
            packed |= {a['name'] for a in json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]]).get('animations', [])}
        file = lambda c: ((c.get('mAnimationResourceData') or {}).get('mAnimationFilePath') or '').lower()
        def name(k):
            c = G.get(k) or {}; base = file(c).split('/')[-1][:-4]
            return k if k in packed else next((p for p in ('Clip_' + k.strip('{}'), *(p for p in packed if base and p.lower() == '_'.join(base.split('_')[2:]))) if p in packed), None)
        events = lambda c: [e for e in (c.get('mEventDataMap') or {}).values() if isinstance(e, dict)]
        def fx(c):
            out = []
            for e in events(c):
                if e['__type'] != 'ParticleEventData': continue
                s = take(e.get('mEffectKey'))
                if s: out += [[e.get('mStartFrame', 0), e.get('mEndFrame') or 0, s, b.get('mBoneName') or '', int(e.get('mIsLoop', True))] for b in e.get('mParticleEventDataPairList') or [{}]]
            return out
        for k, c in G.items():
            n = name(k)
            if c['__type'] == 'AtomicClipData' and n:
                sub = [[e.get('mStartFrame', 0), e.get('mEndFrame') or 0, [tag(x) if x[:1] != '{' else x for x in e.get('mShowSubmeshList') or [] if x], [tag(x) if x[:1] != '{' else x for x in e.get('mHideSubmeshList') or [] if x]] for e in events(c) if e['__type'] == 'SubmeshVisibilityEventData']
                bare = [[e.get('mStartFrame', 0), e.get('mEndFrame') or 0] for e in events(c) if e['__type'] == 'IdleParticlesVisibilityEventData' and not e.get('mShow')]
                a = {'anm': file(c) if file(c)[:1] != '{' else '', 'fx': fx(c), 'sub': sub, 'bare': bare}
                if a['fx'] or sub or bare: acts.setdefault(n, {}).update({x: y for x, y in a.items() if y})
        for k, c in G.items():
            if c['__type'] == 'SequencerClipData' and c.get('mClipNameList') and 'inisher' not in k:
                n, l = name(c['mClipNameList'][0]), fx(c)
                if n and l: acts.setdefault(n, {})['row'] = l
    if not idle and not acts: continue
    more = {'acts': acts, 'skin': {'tex': (P.get('texture') or '').lower(), 'own': {tag(o['submesh']): u.lower() for o in P.get('materialOverride') or [] for u in [o.get('texture') or painted(o.get('Material'))] if u}, 'hide': [tag(x) for x in (P.get('initialSubmeshToHide') or '').split()]}} if acts else {}
    t = json.dumps({**more, 'k': .85 * P.get('skinScale', 1), 'skn': P['simpleSkin'].lower(), 'skl': P['skeleton'].lower(), 'idle': idle, 'systems': use}, ensure_ascii=False, separators=(',', ':')); total += len(t); ids.append(int(f[:-5]))
    open(os.path.join(OUT, f), 'w', encoding='utf-8').write(t)
print(len(ids), 'files', total, 'bytes')
