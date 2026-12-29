#!/usr/bin/env python3
"""The effects a tactician always wears (SkinCharacterDataProperties.idleParticlesEffects: T1 Orianna's ball, Blitzcrank's lightning, …) out of the client's skin files, which
   weigh a megabyte each: assets/tacfx/<id>.json = { k: size of the figure, skn, skl, idle: [[system, bone]], systems: { path: definition } }.
   Usage: python3 -I tools/bake_idle.py <folder with <id>.json = data/characters/<name>/skins/skinN.bin.json>"""
import json, os, sys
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
    if not idle: continue
    P = skin['skinMeshProperties']; t = json.dumps({'k': .85 * P.get('skinScale', 1), 'skn': P['simpleSkin'].lower(), 'skl': P['skeleton'].lower(), 'idle': idle, 'systems': use}, ensure_ascii=False, separators=(',', ':')); total += len(t); ids.append(int(f[:-5]))
    open(os.path.join(OUT, f), 'w', encoding='utf-8').write(t)
print(len(ids), 'files', total, 'bytes')
