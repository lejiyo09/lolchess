#!/usr/bin/env python3
"""Where players really put their units: counts per hex from MetaTFT's comp pages -> data/tier-decks.json ["cells"] (and data/bundle.js).
usage: build_cells.py <folder with one comp_details json per comp> <comps_data json>
MetaTFT numbers the hexes 1-7 from the back row; here 0-6 is the front row and 21-27 the back one."""
import json, glob, re, sys, collections, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); src = sys.argv[1]
L = json.load(open(R + '/data/champions.json')); L = L if isinstance(L, list) else L['champions']; ids = {x['id'] for x in L}
norm = lambda s: re.sub('[^a-z0-9]', '', s.lower()); m = {norm(i): i for i in ids}
m.update({'nunu': 'nunu-and-willump', 'sonaheartsteel': 'sona-heartsteel', 'sonakda': 'sona-k-da', 'sonaionicspark': 'sona-ionic-spark', 'sonapentakill': 'sona-pentakill', 'sonatruedamage': 'sona-true-damage', 'seraphineindie': 'seraphine'})
def cid(k):
    if k.startswith('DA_18_') or 'InfernalIdol' in k: return None
    return m.get(norm(re.sub(r'^DA_|^19_|19', '', re.sub(r'^DA_', '', k)))) or m.get(norm(re.sub('^19_', '', re.sub('^DA_', '', k))))
pos = lambda cell: (lambda n: (3 - n // 7) * 7 + n % 7)(int(cell[5:]) - 1)
A = collections.defaultdict(collections.Counter); comps = []; lost = set()
for f in sorted(glob.glob(src + '/*.json')):
    r = json.load(open(f)).get('results') or {}; P = (r.get('positioning') or {}).get('units') or {}; n = (r.get('overall') or {}).get('count') or 0
    if not P or not n: continue
    U = {}
    for k, u in P.items():
        c = cid(k)
        if not c: lost.add(k); continue
        h = {pos(x['cell']): x['count'] for x in u['positions']}
        for q, v in h.items(): A[c][q] += v
        U[c] = h
    share = {cid(x['unit']): x['count'] / n for x in r['unit_stats'] if cid(x['unit'])}
    keep = {c: h for c, h in U.items() if share.get(c, 0) >= .12}
    comps.append({'games': n, 'avg': round(r['overall']['avg'], 2), 'units': {c: [round(share[c], 2), {str(q): v for q, v in sorted(h.items(), key=lambda x: -x[1])}] for c, h in keep.items()}})
out = {'source': 'MetaTFT comp_details · 2026-12-25 – 12-28 · 19.2b', 'note': '실제 경기에서 칸마다 센 배치 횟수(조합별로 기물당 상위 6칸)', 'games': sum(c['games'] for c in comps),
       'all': {c: {str(q): v for q, v in h.most_common(12)} for c, h in sorted(A.items())}, 'comps': comps}
p = R + '/data/tier-decks.json'; d = json.load(open(p)); d['cells'] = out
json.dump(d, open(p, 'w'), ensure_ascii=False, indent=2); open(p, 'a').write('\n')
p = R + '/data/bundle.js'; s = open(p).read(); k = 'window.TFT_DATA_BUNDLE='; i = s.index(k) + len(k); b, e = json.JSONDecoder().raw_decode(s[i:]); b['tier-decks']['cells'] = out
open(p, 'w').write(s[:i] + json.dumps(b, ensure_ascii=False, separators=(',', ':')) + s[i + e:])
print(len(comps), 'comps', out['games'], 'games', len(A), 'champions', 'lost', sorted(lost), 'none for', sorted(ids - set(A)), len(json.dumps(out)) // 1024, 'KB')
