#!/usr/bin/env python3
"""The prestige tacticians' booms, from the client's own files, into assets/boomfx/<id>.json = { cut: [what happens when], post: seconds from the last blow to the flinch,
   unit: { mis, tar, speed } | absent (the usual shots), systems: { path: definition } }.
   Timelines: <skin>_tier3.cutscene.bin.json; three booms have none there, theirs are the ChronoDefs of the 19.2 client (boom_*/tier1/cd_*_main.json, below).
   Usage: python3 -I tools/bake_booms.py <folder with <skin>.vfxdefinition.bin.json, <skin>_tier3.{resourcebin,cutscene}.bin.json>"""
import json, os, sys
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'boomfx')
WHO = {49004: 'ahri_prestige_spiritblossom', 54003: 'annie_bluehaired', 68003: 'gwen_cafecuties', 80003: 'ezreal_porcelain', 77004: 'prestigestarnemesismorgana', 113003: 'riven_prestigevaliantsword',
       79003: 'yone_dawnbringer', 84004: 'chibimissfortune_bloodmoon', 44003: 'prestigedragonfistsonicwave', 38003: 'yasuosteeltempest', 45003: 'kaisaicathianrain'}
S, T = [0, 0, 0], [0, 100, 0]
rain = lambda t, side: {'k': 'mis', 't': t, 'sys': 'TFT_Dmg_Skin53_Mis', 'hit': 'TFT_Dmg_Skin53_Tar', 'from': [side * 10, 100, -100], 'to': T, 'time': .6, 'arc': side}
OWN = {44003: [{'k': 'fx', 't': 0, 'd': 7, 'sys': 'TFT_Dmg_Skin107_Cas_3Star', 'at': 'S', 'off': S, 'look': 1}, {'k': 'mis', 't': .3, 'sys': 'TFT_Dmg_Skin107_Mis2_3Star', 'hit': 'TFT_Dmg_Skin107_Tar2_3Star', 'from': [0, 300, 0], 'to': T, 'speed': 4000},
               {'k': 'mis', 't': .58, 'sys': 'TFT_Dmg_Skin107_Mis_3Star', 'hit': 'TFT_Dmg_Skin107_Tar_3Star', 'from': [0, 150, 0], 'to': T, 'speed': 4000, 'last': 1}],
       38003: [{'k': 'fx', 't': 0, 'd': 7, 'sys': 'TFT_Dmg_Skin52_Cas_3Star', 'at': 'S', 'off': S, 'look': 1}, {'k': 'mis', 't': 1.6, 'sys': 'TFT_Dmg_Skin52_Mis_3Star', 'hit': 'TFT_Dmg_Skin52_Tar_3Star', 'from': [235, 250, 50], 'to': T, 'speed': 4000, 'last': 1}],
       45003: [{'k': 'fx', 't': 0, 'd': 7, 'sys': 'TFT_Dmg_Skin53_Cas', 'at': 'S', 'off': S, 'look': 1}, rain(.6, 1), rain(.718, 1), rain(.725, -1), rain(.803, -1), rain(.847, 1), rain(.906, -1),
               {'k': 'mis', 't': 1.95, 'sys': 'TFT_Dmg_Skin53_Mis1', 'hit': 'TFT_Dmg_Skin53_Tar1', 'from': S, 'to': T, 'time': .5, 'last': 1}]}

def tag(s):
    x = 0x811c9dc5
    for c in s.lower().encode(): x = ((x ^ c) * 0x01000193) & 0xffffffff
    return '{%08x}' % x
def body(p): return [v for v in json.load(open(os.path.join(SRC, p))).values() if isinstance(v, dict)][0]
def r(x): return round(x, 4)

os.makedirs(OUT, exist_ok=True)
for who, name in WHO.items():
    d = {k.lower(): v for k, v in json.load(open(os.path.join(SRC, name + '.vfxdefinition.bin.json'))).items() if isinstance(v, dict)}
    keys = {k.lower(): str(v).lower() for k, v in body(name + '_tier3.resourcebin.bin.json')['resourceMap'].items()}; names = {}
    for k, v in d.items():
        if v.get('__type') == 'VfxSystemDefinitionData': names[v['particleName'].lower()] = k; names[tag(v.get('particlePath') or '')] = k; names.setdefault(tag(v['particleName']), k)
    def find(k):
        k = str(k or '').lower()
        for z in (k, keys.get(k), keys.get(tag(k)), names.get(k), names.get(tag(k)), names.get(keys.get(k, '')), names.get((keys.get(k) or keys.get(tag(k)) or '').split('/')[-1])):
            if z and z in d and d[z].get('__type') == 'VfxSystemDefinitionData': return z
    use, lost = {}, []
    def take(k):
        s = find(k)
        if not s:
            if k: lost.append(k)
            return None
        if s in use: return s
        v = d[s]; use[s] = {x: y for x, y in v.items() if x not in ('mSoundOnCreateDefault', 'mSoundPersistentDefault', 'assetRemappingTable')}
        for part in ('complexEmitterDefinitionData', 'simpleEmitterDefinitionData'):
            if part not in v: continue
            l = use[s][part] = [e for e in v[part] or [] if not e.get('disabled')]
            for e in l:
                for c in ((e.get('childParticleSetDefinition') or {}).get('childrenIdentifiers') or []):
                    got = take(c.get('effect') or c.get('effectKey') or c.get('effectName'))
                    if got: c['effect'] = got
        return s
    cut, post, unit = [], 0, None
    if who in OWN: cut = [{**e, **{k: take(e[k]) for k in ('sys', 'hit') if k in e}} for e in OWN[who]]
    else:
        C = body(name + '_tier3.cutscene.bin.json'); place = lambda p: ('T' if str(p.get('BlackboardPosition', '')).startswith('Target') else 'S', p.get('OffsetVector', S), 0 if p.get('OrientOffset') is False else 1)
        for e in C['MainCutscene']['Entries']:
            t = (e or {}).get('__type'); at = r((e or {}).get('TriggerTime', 0))
            if t == 'TftCutscenePosProviderVfxClip':
                a, off, turned = place(e['Position']); s = take(e['effectKey'])
                if s: cut.append({'k': 'fx', 't': at, 'd': r(e['duration']), 'sys': s, 'at': a, 'off': off, **({'look': 1} if e['Position'].get('{9e3d0a40}') and a[0] not in str(e['Position']['{9e3d0a40}']) else {}), **({'cover': 1} if 'black' in s.lower() else {})})
            elif t in ('TftCutsceneAcceleratingMissileClip', '{607ade7e}', '{38749c0a}'):
                a, off, turned = place(e['{7974836b}']); b, to, _ = place(e['TargetPosition']); m = {'k': 'mis', 't': at, 'sys': take(e['effectKey']), 'hit': take(e.get('HitEffectKey')), 'from': off, 'to': to}
                if a == 'T': m['back'] = 1
                if not turned: m['flat'] = 1
                if e.get('{1f0b4b9f}'): m['last'] = 1
                if e.get('heightSolver'): m['hop'] = 1
                if 'TimeToTarget' in e: m['time'] = r(e['TimeToTarget'])
                elif 'missileSpeed' in e: m['speed'] = r(e['missileSpeed'])
                else: m['go'] = [r(e[k]) for k in ('InitialSpeed', 'acceleration', 'MinSpeed', 'MaxSpeed')]
                if e.get('duration') and t == '{38749c0a}' and e['missileSpeed'] < 10: m['stay'] = r(e['duration'])
                if m['sys']: cut.append(m)
            elif t == 'TftCutsceneBeamVfxClip':
                s = take(e['effectKey'])
                if s: cut.append({'k': 'beam', 't': at, 'd': r(e['duration']), 'sys': s, 'from': e['Startpoint'].get('OffsetVector', S), 'to': e['endpoint'].get('OffsetVector', S)})
            elif t == 'TftCutsceneAnimClip' and e.get('BlackboardGameObjectName') == 'Target': cut.append({'k': 'hurt', 't': at})
        for k, v in C.items():
            if not isinstance(v, dict) or k in ('MainCutscene', 'UnitCutscene'): continue
            for c in v.values():
                for e in (c.get('Entries') if isinstance(c, dict) else None) or []:
                    if e and e.get('__type') == 'TftCutsceneAnimClip': post = r(e.get('TriggerTime', 0))
        hurts = [e for e in cut if e['k'] == 'hurt']
        if hurts and not any(e.get('last') for e in cut): hurts[-1]['last'] = 1
    small = find('TFT_PlayerDamageMinionMis')
    if small: unit = {'mis': take('TFT_PlayerDamageMinionMis'), 'tar': take('TFT_PlayerDamageMinionTar'), 'speed': 1400}
    cut.sort(key=lambda e: e['t']); o = {'name': name, 'cut': cut, 'post': post, **({'unit': unit} if unit else {}), 'systems': use}
    t = json.dumps(o, ensure_ascii=False, separators=(',', ':')); open(os.path.join(OUT, f'{who}.json'), 'w', encoding='utf-8').write(t)
    print(who, name, len(t), 'missing', lost); [print('   ', json.dumps({k: (v.split('/')[-1] if k in ('sys', 'hit') and v else v) for k, v in e.items()})) for e in cut]
