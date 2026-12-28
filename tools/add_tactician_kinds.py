#!/usr/bin/env python3
"""Puts the client's own grouping (species, kind, rarity: companions.json of CommunityDragon) into data/tacticians.json.
usage: add_tactician_kinds.py companions.ko_kr.json companions.default.json"""
import json, re, sys
P = 'data/tacticians.json'
ko, en = ({str(x['itemId']): x for x in json.load(open(f, encoding='utf-8'))} for f in sys.argv[1:3])
raw = open(P, encoding='utf-8').read(); d = json.loads(raw)
KIND = {'kLittleLegend': 'legend', 'kChibi': 'chibi', 'kStyle2': 'unbound'}
# two species whose name the client has not translated: the word all their tacticians share
FIX = {'companion_species_name_chibiaurora': ('오로라', 'Aurora'), 'companion_species_name_starbunny': ('스텔로피', 'Starbunny')}
HAND = {'38004': '38001', '46019': '46', '90002': '90', '35': '1'}  # not in companions.json: like the first of the same species
def like(i):
    if i in ko: return i
    p = i[:-3]  # species number
    return next((k for k in ko if len(i) > 3 and k[:-3] == p), HAND.get(i) if HAND.get(i) in ko else None)
left = []
for t in d['tacticians']:
    i = like(t['id'])
    if not i and t['id'] == '163003': t.update(speciesKo='구름소', species='CloudCow', kind='legend'); continue  # the only one of its kind
    if not i: left.append(t['id']); continue
    a, b = ko[i], en.get(i, ko[i]); s = a['speciesName']
    t['speciesKo'], t['species'] = FIX.get(s) or (s, b['speciesName']); t['kind'] = KIND[a['companionType']]
    if t['id'] in ko: t['rarity'] = a['TFTRarity'][1:].lower()
d['meta']['speciesSource'] = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/ko_kr/v1/companions.json'
open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')) if '\n' not in raw.strip()[:200] else json.dumps(d, ensure_ascii=False, indent=2) + '\n')
print('without species:', left)
# the app reads the catalog from data/bundle.js: only species, kind and rarity are put there
C = 'data/bundle.js'; s = open(C, encoding='utf-8').read(); at = s.index('{'); c, n = json.JSONDecoder().raw_decode(s[at:]); of = {t['id']: t for t in d['tacticians']}
for t in c['tacticians']['tacticians']: t.update({k: of[t['id']][k] for k in ('species', 'speciesKo', 'kind', 'rarity') if k in of[t['id']]})
open(C, 'w', encoding='utf-8').write(s[:at] + json.dumps(c, ensure_ascii=False, separators=(',', ':')) + s[at + n:])
