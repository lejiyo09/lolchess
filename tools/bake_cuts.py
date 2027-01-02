#!/usr/bin/env python3
"""Every boom of the client ("펑펑 효과") → assets/booms.json: { list: [{ id (item id / 1000), ko, en, pic, rare, f: folder, tiers: [{ n: level, item, cut, unit, post, dur }] }] }.
   When something starts, how fast it flies and where from: the timelines of the 19.2 client (boom_*/tier*/cd_*_{main,unit,posthit}.json). What it looks like stays at CommunityDragon and is
   read when the boom is played: game/loadouts/tftdamageskins/<folder>.vfxdefinition.bin.json (tools/model-viewer/boom.js). `as`: children named by a hash → their system.
   Usage: python3 -I tools/bake_cuts.py <folder of the timelines and da_*.json> <folder of the vfxdefinition and resourcebin files> <tftdamageskins.json ko> <en>"""
import json, os, re, sys, collections
UE, OLD, KO, EN = sys.argv[1:5]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'booms.json')
J = lambda p: json.load(open(p, encoding='utf-8')); r = lambda x: round(x, 3); short = lambda s: str(s).split('/')[-1].lower()
TAC = {202: 49004, 164: 54003, 143: 68003, 171: 80003, 235: 77004, 226: 113003, 186: 79003, 107: 44003, 51: 38003, 53: 45003, 270: 68006} # compared with footage one by one: assets/boomfx (tools/bake_booms.py, bake_ionic_boom.py)
def tag(s):
    x = 0x811c9dc5
    for c in s.lower().encode(): x = ((x ^ c) * 0x01000193) & 0xffffffff
    return '{%08x}' % x
name = lambda v: ((v or {}).get('AssetPathName') or '').split('.')[-1]

defs = collections.defaultdict(dict); inside = set() # some keep their effects in the table itself
for f in os.listdir(OLD):
    if 'resourcebin' in f:
        for k, v in J(os.path.join(OLD, f)).items():
            if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData': defs[re.sub(r'_tier\d.*', '', f)].setdefault(short(k), v); inside.add(f.split('.')[0])
    if f.endswith('.vfxdefinition.bin.json'):
        d = {k: v for k, v in J(os.path.join(OLD, f)).items() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData'}; defs[f.split('.')[0]].update({short(k): v for k, v in d.items()})
where = collections.defaultdict(list); [where[n].append(f) for f, d in defs.items() for n in d]
res = collections.defaultdict(dict); tres = collections.defaultdict(dict)
for f in os.listdir(OLD):
    if 'resourcebin' in f:
        for v in J(os.path.join(OLD, f)).values():
            if isinstance(v, dict):
                for a, b in (v.get('resourceMap') or {}).items():
                    if '/' in str(b): res[re.sub(r'_tier\d.*', '', f)].setdefault(a.lower(), short(b)); tres[f.split('.')[0]][a.lower()] = short(b)

def plain(n): return re.sub(r'^((ns[lu]?|nj|np|m\d+)_)+', '', n.lower())
def find(n, have, keys):
    if not n: return None
    p = plain(n).replace('tft_dg_', 'tft_dmg_')
    if p.startswith('tft_playerdamage'): # a key of the boom's own table, often empty
        for q in (p, tag(p), re.sub(r'\d$', '', p) + '1'):
            if keys.get(q) in have: return keys[q]
    own = collections.Counter(m for q in have for m in re.findall(r'^tft_dmg_skin(\d+)_', q)).most_common(1)
    for q in (p, re.sub(r'dmg_skin\d+_', 'dmg_skin%s_' % own[0][0], p) if own and not any('skin' + m + '_' in q for m in re.findall(r'dmg_skin(\d+)_', p) for q in have) else p, re.sub(r'(?<=star)_?\d+$', '', p), re.sub(r'\d+$', '', p), re.sub(r'_(\d+)$', r'\1', p), re.sub(r'_(tar|cas|mis)_(\dstar).*', r'_\1_\2', p), re.sub(r'_(source|target|sourceonly|targetonly)$', '', p), re.sub(r'_(ground|inst|new|v\d)$', '', p)):
        if q in have: return q

def timeline(path, have, keys, lost):
    D = J(path); by = {}; T = 1
    for i, o in enumerate(D):
        by[i] = o
        if o['Type'] == 'ChronoDef': T = sum(d['Value'] for d in (o['Properties'].get('DefaultPhaseFlow') or {}).get('PhaseDurations', [])) or 1
    ref = lambda v: by.get(int(v['ObjectPath'].split('.')[-1])) if v and v.get('ObjectPath') else None; cut = []
    def at(p, end): return r(((p or {}).get('RelativeOffset', 0)) * T) if (p or {}).get('RelativeOffset') is not None or not end else r(T)
    def place(v, side):
        o = ref(v); P = (o or {}).get('Properties') or {}; w = P.get('BlackboardPosition') or P.get('BlackboardOriginObject') or side; off = P.get('OffsetVector') or {}
        turned = P.get('OrientOffset') is not False
        ori = str(P.get('BlackboardOrientation') or ''); towards = bool(P.get('BlackboardOrientationReferencePosition') or P.get('BlackboardOffsetReferenceObject'))
        high = {'spine': 70, 'c_buffbone_glb_chest_loc': 70, 'c_buffbone_glb_head_loc': 110, 'c_buffbone_glb_overhead_loc': 160}.get(str(P.get('Bone') or '').lower(), 0)
        return ('T' if str(w).startswith('Target') else 'S'), [off.get('X', 0), off.get('Y', 0) + high, off.get('Z', 0)], turned, ('T' if ori.startswith('Target') else 'S'), towards
    for o in D:
        P = o.get('Properties') or {}; t = o['Type']
        if 'PlayPoint' not in P or P.get('Mute') or 'Clip' not in t: continue
        t0, t1 = at(P['PlayPoint'], 0), at(P.get('StopPoint'), 1)
        def sys(k):
            n = name(P.get(k)); s = find(n, have, keys)
            if n and not s and 'playerdamage' not in n.lower(): lost.append(n)
            return s
        if 'PosProviderVFX' in t or 'ObjVFX' in t:
            s = sys('Effect'); a, off, turned, ori, tow = place(P.get('Position'), 'T' if P.get('BlackboardTargetObject') == 'Target' else 'S')
            if s: cut.append({'k': 'fx', 't': t0, 'd': r(t1 - t0), 'sys': s, 'at': a, **({'off': off} if any(off) else {}), **({} if turned else {'flat': 1}), **({'cover': 1} if 'black' in s else {})})
        elif 'CamVFX' in t:
            s = sys('Effect')
            if s: cut.append({'k': 'cam', 't': t0, 'd': r(t1 - t0), 'sys': s})
        elif 'Beam' in t:
            s = sys('Effect'); a = place(P.get('StartPoint'), 'S'); b = place(P.get('EndPoint'), 'T')
            if s: cut.append({'k': 'beam', 't': t0, 'd': r(t1 - t0), 'sys': s, 'from': a[1], 'to': b[1], **({'a': a[0]} if a[0] != 'S' else {}), **({'b': b[0]} if b[0] != 'T' else {})})
        elif 'Missile' in t:
            a = place(P.get('SourcePosition'), 'S'); b = place(P.get('TargetPosition'), 'T'); M = (ref(P.get('MovementMode')) or {}).get('Properties') or {}
            m = {'k': 'mis', 't': r(t0 + P.get('Delay', 0)), 'sys': sys('Effect'), 'hit': sys('HitEffect'), 'from': a[1], 'to': b[1]}
            if a[0] == 'T' and b[0] == 'S': m['back'] = 1
            elif a[0] == b[0]: m['one'] = a[0]
            if not a[2]: m['flat'] = 1
            if 'FixedTime' in t: m['time'] = r(P.get('TimeToTarget', .5))
            elif 'Accelerating' in t: m['go'] = [M.get('InitialMoveSpeed', P.get('InitialSpeed', 0)), M.get('Acceleration', P.get('Acceleration', 0)), P.get('MinSpeed', 0), M.get('MaxSpeed', P.get('MaxSpeed', 5000))]
            else: m['speed'] = M.get('MoveSpeed') or P.get('MissileSpeed') or 1400
            if M.get('Height'): m['high'] = r(M['Height'])
            pts = ((M.get('SplineCurves') or {}).get('Position') or {}).get('Points') or []
            if len(pts) > 1: m['way'] = [[r(q['InVal'])] + [[r((q.get(k) or {}).get(c, 0)) for c in 'XYZ'] for k in ('OutVal', 'ArriveTangent', 'LeaveTangent')] for q in pts]
            if P.get('Linger'): m['linger'] = r(P['Linger'])
            if P.get('DamagePercent'): m['dmg'] = r(P['DamagePercent'])
            if P.get('PostHitCutsceneKey'): m['post'] = 1
            if m.get('speed', 99) < 10: m['stay'] = r(t1 - t0)
            cut.append(m)
        elif 'ConsumeDamage' in t: cut.append({'k': 'hurt', 't': t0, 'dmg': r(P.get('DamagePercent', 1))})
    return sorted(cut, key=lambda e: e['t']), T

files = {f.lower(): f for f in os.listdir(UE)}; ko = collections.OrderedDict(); [ko.setdefault(x['itemId'] // 1000, []).append(x) for x in J(KO)]; en = {x['itemId']: x['name'] for x in J(EN)}
das = {}
for f in files:
    if f.startswith('da_'):
        D = J(os.path.join(UE, f)); i = next((o['Properties'].get('ItemId') for o in D if o['Type'] == 'TFTCatalogDataComponent' and o.get('Properties')), None)
        if i: das[i] = (f, next((o['Properties'].get('CeremonyDuration') for o in D if o['Type'] == 'TFTBoomData'), 0))
out, bad = [], []
for k, l in ko.items():
    if k == 0 or k in TAC: continue
    tiers, fold, lost = [], None, []
    for x in l:
        if x['itemId'] not in das: bad.append((x['itemId'], x['name'], 'no da')); continue
        base = das[x['itemId']][0][3:-5]; c = [f for f in files if f.startswith('cd_') and re.sub(r'_(ceremony|l1|main\w*|unit|posthit|hitpost)', '', f[3:-5]) == re.sub(r'_ceremony', '', base)]
        main, unit, post = [next((f for f in c if z in f), None) for z in ('main', 'unit', 'posthit')]; post = post or next((f for f in c if 'hitpost' in f), None)
        if not main: bad.append((x['itemId'], x['name'], 'no timeline', base)); continue
        big = main.replace('_l1_', '_l7_') if '_l1_' in main and main.replace('_l1_', '_l7_') in files else None # from level 7 on it is a greater one
        names = [plain(n) for f in (main, unit) if f for n in re.findall(r'/VFX/[^"]*?\.([A-Za-z0-9_]+)"', open(os.path.join(UE, files[f])).read(), re.I)]
        vote = collections.Counter(f for n in names for f in where.get(n, where.get(re.sub(r'_(source|target)$', '', n), []))); num = collections.Counter(m for n in names for m in re.findall(r'dmg_skin0*(\d+)_', n)); fold = fold or (vote.most_common(1)[0][0] if vote else None) or next((f for m, _ in num.most_common() for f in defs if any(re.match(r'tft_dmg_skin0*%s_' % m, q) for q in defs[f])), None)
        if not fold: bad.append((x['itemId'], x['name'], 'no folder', names[:3])); continue
        have = defs[fold]; keys = tres.get(f"{fold}_tier{(x['itemId'] % 1000 - 1) % 3 + 1}") or res[fold]; cut, T = timeline(os.path.join(UE, files[main]), have, keys, lost); unit = [m for m in timeline(os.path.join(UE, files[unit]), have, keys, lost)[0] if m['k'] == 'mis'] if unit else []; cut7 = timeline(os.path.join(UE, files[big]), have, keys, lost)[0] if big else None
        tidy = lambda c: [{a: b for a, b in e.items() if b is not None and not (a in ('from', 'to') and not any(b))} for e in c]
        when = lambda e: e['t'] + (e.get('time') or (1700 / e['speed'] if e.get('speed') else 1700 / max(300, e['go'][3] * .6) if e.get('go') else 0)); blows = [e for e in cut if (e['k'] == 'mis' or e['k'] == 'hurt') and e.get('dmg')] or [e for e in cut if e['k'] == 'mis' and not e.get('back')]
        if blows: max(blows, key=when)['last'] = 1
        hit = r(when(max(blows, key=when))) if blows else 1
        if cut7:
            b7 = [e for e in cut7 if e['k'] in ('mis', 'hurt') and e.get('dmg')] or [e for e in cut7 if e['k'] == 'mis' and not e.get('back')]
            if b7: max(b7, key=when)['last'] = 1
        flinch = 0
        if post:
            for o in J(os.path.join(UE, files[post])):
                if 'DamageHurt' in o['Type']: flinch = r(((o.get('Properties') or {}).get('PlayPoint') or {}).get('RelativeOffset', 0) * 7)
        tiers.append({'n': x['level'], 'item': x['itemId'], 'pic': x['loadoutsIcon'].split('/')[-1].lower(), 'cut': tidy(cut), **({'cut7': tidy(cut7)} if cut7 else {}), **({'unit': {a: b for a, b in unit[0].items() if b is not None and a in ('sys', 'hit', 'speed', 'time', 'go', 'high', 'way', 't')}} if unit else {}), **({'post': flinch} if flinch else {}), 'hit': hit, **({'in': 1} if f"{fold}_tier{(x['itemId'] % 1000 - 1) % 3 + 1}" in inside else {}), 'dur': r(max(T, das[x['itemId']][1] or 0))})
    if not tiers: continue
    alias = {}
    for v in defs[fold].values():
        for c in re.findall(r'"(?:effect|effectKey|effectName)": "([^"]+)"', json.dumps(v)):
            if short(c) not in defs[fold]:
                s = res[fold].get(c.lower()) or res[fold].get(tag(c)) or next((n for n in defs[fold] if tag(n) == c.lower()), None)
                if s and s in defs[fold]: alias[c] = s
    if lost: bad.append((k, l[0]['name'], 'missing', sorted(set(lost))))
    out.append({'id': k, 'ko': l[0]['name'].strip(), 'en': en[l[0]['itemId']].strip(), 'rare': l[0]['TFTRarity'][1:], 'f': fold, **({'as': alias} if alias else {}), 'tiers': tiers})
for k, t in TAC.items(): x = ko[k][-1]; out.append({'id': k, 'ko': x['name'].strip(), 'en': en[x['itemId']].strip(), 'rare': x['TFTRarity'][1:], 'tac': t, 'tiers': [{'n': 1, 'item': x['itemId'], 'pic': x['loadoutsIcon'].split('/')[-1].lower()}]})
x = ko[0][0]; out.insert(0, {'id': 0, 'ko': x['name'], 'en': en[x['itemId']], 'rare': 'Standard', 'tiers': [{'n': 1, 'item': 0, 'pic': x['loadoutsIcon'].split('/')[-1].lower()}]})
# What the timelines alone do not give, seen in play: two blows that would fall seconds after everything is over, one that is drawn by Niagara effects of their own, and when a blow lands that flies on its way
for b in out:
    for t in b['tiers']:
        if b['id'] == 73 and t['n'] > 1: m = t['cut'][0]; m['from'][1] = 70; m.pop('speed', 0); m.pop('go', 0); m['time'] = t['hit'] = 1.6
        if b['id'] == 114: m = t['cut'][1]; m.pop('speed'); m['time'] = 1.8; t['hit'] = 3.0
        if b['id'] == 197: t['cut'].append({'k': 'mis', 't': 1.8, 'sys': 'tft_dmg_skin197_mis_3star', 'hit': 'tft_dmg_skin197_tar_3star', 'from': [0, 70, 0], 'to': [0, 100, 0], 'time': .12, 'dmg': 1, 'post': 1, 'last': 1}); t['hit'] = 1.92
if os.path.exists(OUT):
    seen = {(b['id'], t['n']): t.get('hit', 0) for b in json.load(open(OUT, encoding='utf-8'))['list'] for t in b['tiers']}
    for b in out:
        for t in b['tiers']:
            if 'hit' in t and b['id'] not in (73, 114, 197): t['hit'] = max(t['hit'], seen.get((b['id'], t['n']), 0))
t = json.dumps({'list': out}, ensure_ascii=False, separators=(',', ':')); open(OUT, 'w', encoding='utf-8').write(t)
print(len(out), 'booms', sum(len(b['tiers']) for b in out), 'tiers', len(t), 'bytes;', sum(1 for b in out if not any(e.get('last') for e in b['tiers'][-1].get('cut', [{'last': 1}]))), 'without a blow'); [print(' ', *b) for b in bad]
