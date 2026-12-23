#!/usr/bin/env python3
"""Set 19.2 champion numbers: corrections + the formula behind every ability number (data/champions.json → ability.terms).

Checked on 2026-12-23 against three sources: the current Blitz champion pages (19.2), Riot's 19.2 notes and the LoL Wiki unit pages.
terms[n] belongs to the n-th x/y/z number of the English ability text: [["AD"|"AP"|"HP"|"ARMOR"|"MR", v1, v2, v3], ...], added up.
AD / AP values are plain damage at 100 % Attack Damage / 100 Ability Power; HP / ARMOR / MR values are percent of that stat.
A number with only one of AD / AP needs no entry (its scaling word says it all)."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
FILE = ROOT / 'data/champions.json'
NUM = re.compile(r'((?:(?:AD|AP|Health|Armor|MR)\s+)*)([\d.]+%?/[\d.]+%?/[\d.]+%?)((?:/[\d.]+)?)')
STAT = {'AD': 'AD', 'AP': 'AP', 'Health': 'HP', 'Armor': 'ARMOR', 'MR': 'MR'}
vals = lambda s: [float(x.strip('%').rstrip('.')) for x in s.split('/')]
show = lambda v: '/'.join(f'{x:g}' if x < 1e6 else str(int(x)) for x in v)

# 19.2 values that differ from the feed snapshot in tools/sources (n → shown total, terms)
FIX = {
    'camille': {1: ('255/380/610', [['AD', 195, 290, 475], ['AP', 60, 90, 135]])},
    'gragas': {0: ('74/79/84', [['HP', 2, 2, 2], ['AP', 55, 60, 65]])},
    'tristana': {0: ('155/230/345', [['AD', 140, 210, 315], ['AP', 15, 20, 30]]), 1: ('310/460/690', [['AD', 280, 420, 630], ['AP', 30, 40, 60]])},
    'jinx': {0: ('51/77/380', [['AD', 45, 68, 350], ['AP', 6, 9, 30]])},
    'aphelios': {1: ('375/565/8300', [['AD', 315, 475, 8000], ['AP', 60, 90, 300]]), 2: ('56.25/84.75/8300', [['AD', 47.25, 71.25, 8000], ['AP', 9, 13.5, 300]])},
    'dr-mundo': {1: ('606/706/4300', [['HP', 12, 12, 100], ['FLAT', 450, 550, 3000]])},
    'garen': {0: ('531/591/1656', [['HP', 12, 12, 12], ['AP', 375, 435, 1500]])},
    'yorick': {0: ('579/669/1604', [['HP', 8, 8, 8], ['AP', 475, 565, 1500]]), 2: ('100/150/2400', None)},
    'zac': {0: ('631/681/1656', [['HP', 12, 12, 12], ['AP', 475, 525, 1500]]), 1: ('250/375/3500', None)},
    'shyvana': {0: ('100/150/3000', None), 1: ('450/500/1100', [['HP', 10, 10, 10], ['AP', 350, 400, 1000]])},
    'seraphine-rising-star': {0: ('520/780/1150', None)}, 'seraphine-superstar': {0: ('520/780/1150', None)},
}
HP = {'locke': 1000, 'shyvana': 1000, 'tibbers': 1000, 'sona': 1000, 'sona-heartsteel': 1000, 'sona-ionic-spark': 1000, 'sona-k-da': 1000, 'sona-pentakill': 1000, 'sona-true-damage': 1000}
TEXT = {  # leftovers of old values and typing slips in the stored texts
    'jax': [(r'(AP|주문력) 42/63/100 (AP|주문력) 50/75/115', r'\1 42/63/100')],
    'k-sante': [('2525', '25'), (r'((?:Armor MR|방어력 마법 저항력) 50/75/120) (?:Armor MR|방어력 마법 저항력) 50/75/120', r'\1')],
    'braum': [('for 1.5 seconds', 'for 1 second'), ('1.5초 동안 기절', '1초 동안 기절')],
    'yuumi': [('another 40% split', 'another 45% split'), ('4명에게 40%의', '4명에게 45%의')],
}
MANA = {'varus': (30, 65)}

def parse(text, calcs):
    m = re.fullmatch(r'([\d.%/]+) × ([\d./]+)', text)
    if m:  # "200% × 150/225/340": a share of another number
        k = [x / 100 for x in vals(m[1])]; k = k * 3 if len(k) == 1 else k
        return [[t[0], *[round(a * b, 4) for a, b in zip(t[1:], k)]] for t in parse(next(c for c in calcs if c[0] == m[2])[1], calcs)]
    out = []
    for part in text.split(' + '):
        m = re.fullmatch(r'([\d.%/]+)(?: × %i:scale(\w+)%)?', part.strip())
        if not m: raise ValueError(text)
        v = vals(m[1]); out.append([STAT[m[2]] if m[2] else 'FLAT', *(v * 3 if len(v) == 1 else v)])
    return out

def main():
    data = json.loads(FILE.read_text()); feed = json.loads((ROOT / 'tools/sources/blitz_live_set19.json').read_text())['feeds']['units']; n = 0
    for c in data['champions']:
        a = c['ability']; fix = FIX.get(c['id'], {})
        if c['id'] in HP: c['stats']['hp'] = HP[c['id']]
        if c['id'] in MANA: a['manaStart'], a['manaCost'] = MANA[c['id']]
        for pat, rep in TEXT.get(c['id'], []):
            for k in ('desc', 'descKo'): a[k] = re.sub(pat, rep, a.get(k) or '')
        calcs = [(v['displayValue'].replace(',', ''), ''.join(f['text'] for f in v['formula'])) for v in (feed.get(c.get('apiName')) or {}).get('ability', {}).get('calculations', {}).values()]
        terms, shown = {}, []
        for i, m in enumerate(NUM.finditer(a['desc'])):
            v = m[2].rstrip('.'); words = m[1].split()
            if i in fix:
                v = fix[i][0]
                if fix[i][1]: terms[i] = fix[i][1]
            else:
                hit = next((t for d, t in calcs if d == v), None)
                if hit: terms[i] = parse(hit, calcs)
                elif len(words) > 1 or 'Health' in words: raise SystemExit(f'{c["id"]} #{i}: no formula for {m[0]}')
            shown.append(v)
        for k in ('desc', 'descKo'):  # both languages show the same numbers
            ms = list(NUM.finditer(a.get(k) or ''))
            if len(ms) != len(shown): print('count differs', c['id'], k); continue
            it = iter(shown); a[k] = NUM.sub(lambda m: m[1] + next(it) + ('.' if m[2].endswith('.') and not m[3] else ''), a[k])
        terms = {i: [t for t in ts if any(t[1:])] for i, ts in terms.items() if len(ts) > 1 or ts[0][0] not in ('AD', 'AP')}
        a.pop('terms', None)
        if terms: a['terms'] = {str(i): t for i, t in terms.items()}; n += len(terms)
    text = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    text = re.sub(r'\[\s+"(AD|AP|HP|ARMOR|MR|FLAT)",\s+([\d.]+),\s+([\d.]+),\s+([\d.]+)\s+\]', lambda m: f'["{m[1]}", ' + ', '.join(f'{float(x):g}' for x in m.groups()[1:]) + ']', text)
    FILE.write_text(text)
    # data/bundle.js: the same champions for file:// and offline use (only this part of the bundle is replaced)
    b = ROOT / 'data/bundle.js'; js = b.read_text(); i = js.index('{'); obj, end = json.JSONDecoder().raw_decode(js[i:])
    key = next(k for k, v in obj.items() if isinstance(v, dict) and 'champions' in v); obj[key] = json.loads(text)
    b.write_text(js[:i] + json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + js[i + end:])
    print(n, 'formulas')

if __name__ == '__main__': main()
