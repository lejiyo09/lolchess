#!/usr/bin/env python3
"""Add the official Korean client text to data/*.json (runs after update_from_blitz_pbe.py).

Source: tools/sources/blitz_live_set19_ko.json — the ko_kr game-text feeds embedded in the public page
https://blitz.gg/ko/tft/comps (same apiKeys as the en_us feeds the converter uses, so matching is exact).

English `name` / `description` / `ability.desc` / `tiers[].effect` stay as they are: they are lookup keys and the
battle engine parses numbers from them. Korean goes into parallel fields the UI shows:
  champions: nameKo, roleKo, ability.nameKo, ability.descKo, unlockConditionKo, heroVariant.ability.descKo
  traits:    nameKo, descriptionKo, tiers[].effectKo, prismatic.effectKo
  items:     nameKo, descriptionKo
  augments:  nameKo, descriptionKo

  python3 tools/apply_korean.py [--data data]
"""
import argparse, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICON = {'scaleAP': '주문력', 'scaleAD': '공격력', 'scaleHealth': '체력', 'scaleAS': '공격 속도', 'scaleArmor': '방어력', 'scaleMR': '마법 저항력',
        'scaleDA': '피해 증폭', 'scaleDR': '내구력', 'scaleCrit': '치명타 확률', 'TFTManaRegen': '마나 재생', 'scaleSV': '모든 피해 흡혈',
        'scaleCritMult': '치명타 피해량', 'scaleMana': '마나'}


def clean(s):
    if not s:
        return ''
    s = re.sub(r'%i:([A-Za-z]+)%', lambda m: ICON.get(m.group(1), '') + ' ', s)
    s = s.replace('<br>', ' ').replace('\r', ' ').replace('\n', ' ').replace('&nbsp;', ' ')
    s = re.sub(r'<[^>]+>', '', s)
    s = re.sub(r'\s+([,.;:%])', r'\1', s)
    return re.sub(r'\s+', ' ', s).strip()


def tiers_ko(en_bonuses, ko_bonuses):
    """Rebuild the converter's tier list (same skip/merge rules, decided on the English text) with Korean effects."""
    tiers, prism, seen = [], None, {}
    for be, bk in zip(en_bonuses, ko_bonuses):
        e, k, n = clean(be.get('effect')), clean(bk.get('effect')), be.get('needed') or 0
        if n < 1:
            continue
        if 'Prismatic' in e:
            prism = (prism + ' / ' + k) if prism else k
            continue
        if n in seen:
            tiers[seen[n]][1] += ' / ' + k
            continue
        seen[n] = len(tiers); tiers.append([n, k])
    return tiers, prism


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default=os.path.join(ROOT, 'data'))
    ap.add_argument('--ko', default=os.path.join(ROOT, 'tools/sources/blitz_live_set19_ko.json'))
    ap.add_argument('--en', default=os.path.join(ROOT, 'tools/sources/blitz_live_set19.json'))
    a = ap.parse_args()
    K = json.load(open(a.ko, encoding='utf8'))['feeds']; E = json.load(open(a.en, encoding='utf8'))['feeds']
    ld = lambda f: json.load(open(os.path.join(a.data, f + '.json'), encoding='utf8'))
    sv = lambda f, d: json.dump(d, open(os.path.join(a.data, f + '.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    miss = {}
    role = {k: v['name'] for k, v in K.get('champion-roles', {}).items()}
    role_en = {v['name']: k for k, v in E.get('champion-roles', {}).items()}
    ulk = {k: clean(v.get('description')) for k, v in K.get('unlockables', {}).items()}

    # champions
    d = ld('champions'); U = K['units']; Ue = E['units']
    for c in d['champions']:
        u = U.get(c.get('apiName'))
        if not u:
            miss.setdefault('champions', []).append(c['name']); continue
        if not (c.get('nameKo') and '(' in c['name'] and '(' not in u['name']):  # keep '아칼리 (K/DA)' style labels
            c['nameKo'] = u['name']
        rk = role_en.get(c.get('role'))
        if rk and rk in role:
            c['roleKo'] = role[rk]
        ab = u.get('ability') or {}
        if c.get('ability') is not None:
            c['ability']['nameKo'] = ab.get('name'); c['ability']['descKo'] = clean(ab.get('description'))
        if c.get('apiName') in ulk:
            c['unlockConditionKo'] = ulk[c['apiName']]
        if c.get('heroVariant'):
            hv = U.get(c['apiName'] + '_HeroAugment_Override') or next((v for k, v in U.items() if k.startswith(c['apiName']) and 'Override' in k), None)
            if hv:
                c['heroVariant']['ability']['descKo'] = clean((hv.get('ability') or {}).get('description'))
                c['heroVariant']['ability']['nameKo'] = (hv.get('ability') or {}).get('name')
    sv('champions', d)

    # traits
    d = ld('traits'); T = K['traits']; Te = E['traits']
    for t in d['traits']:
        k = T.get(t.get('apiName'))
        if not k:
            miss.setdefault('traits', []).append(t['name']); continue
        t['nameKo'] = k['name']; t['descriptionKo'] = clean(k.get('description'))
        tk, prism = tiers_ko(Te[t['apiName']].get('bonuses', []), k.get('bonuses', []))
        for x in t['tiers']:
            hit = next((e for n, e in tk if n == x['min']), None)
            if hit is not None:
                x['effectKo'] = hit
        if prism and t.get('prismatic'):
            t['prismatic']['effectKo'] = prism
    sv('traits', d)

    # items
    d = ld('items'); I = K['items']
    for i in d['items']:
        k = I.get(i.get('apiName'))
        if not k:
            miss.setdefault('items', []).append(i['name']); continue
        i['nameKo'] = k['name']; i['descriptionKo'] = clean(k.get('description'))
    sv('items', d)

    # augments
    d = ld('augments'); A = {kk: v for tier in K['augments'].values() for kk, v in tier.items()}
    for x in d['augments']:
        k = A.get(x.get('apiName'))
        if not k:
            miss.setdefault('augments', []).append(x['name']); continue
        x['nameKo'] = k['name']; x['descriptionKo'] = clean(k.get('description'))
    sv('augments', d)

    for f in ('champions', 'traits', 'items', 'augments'):
        m = ld(f).get('meta', {})
        print(f'{f}: Korean text applied' + (f' · no ko_kr entry: {miss[f]}' if miss.get(f) else ''))
    # encounters: names/descriptions from the Riot Korean 19.1 patch notes + client string table (tools/sources/encounters_ko.json)
    ek = os.path.join(ROOT, 'tools/sources/encounters_ko.json')
    if os.path.exists(ek) and os.path.exists(os.path.join(a.data, 'encounters.json')):
        EK = json.load(open(ek, encoding='utf8')); d = ld('encounters')
        for x in d['encounters']:
            k = EK['encounters'].get(x['name'])
            if not k:
                miss.setdefault('encounters', []).append(x['name']); continue
            x.update(k)
            if x.get('host') in EK['hostKo']:
                x['hostKo'] = EK['hostKo'][x['host']]
        d['meta']['koText'] = '이름·설명 한글: Riot 19.1 한국어 패치 노트 / 게임 문자열 표, 설명은 전부 공식 한글(패치 노트 또는 게임 문자열 표 기본 설명), 이름 3종은 nameKoSource에 "추정" 표시'
        sv('encounters', d)
        print('encounters: Korean text applied' + (f" · missing {miss['encounters']}" if miss.get('encounters') else ''))

    # record the source on each file's meta
    for f in ('champions', 'traits', 'items', 'augments'):
        dd = ld(f); m = dd.setdefault('meta', {})
        src = m.get('source'); ref = 'Korean names/text: ko_kr game text embedded in https://blitz.gg/ko/tft/comps'
        if isinstance(src, list):
            if ref not in src: src.append(ref)
        else:
            m['source'] = [x for x in [src, ref] if x]
        m['koText'] = 'official ko_kr client text (nameKo / *Ko fields)'
        sv(f, dd)

if __name__ == '__main__':
    main()
