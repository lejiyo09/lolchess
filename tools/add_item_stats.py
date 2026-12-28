"""Item stats from the client (cdragon/tft/ko_kr.json, items DA_…) → data/items.json and data/bundle.js.
usage: python3 -I tools/add_item_stats.py ko_kr.json"""
import json, re, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
D = {i['apiName']: i['effects'] for i in json.load(open(sys.argv[1]))['items'] if (i.get('apiName') or '').startswith('DA_')}
K = [('체력', 'Health Base_Health BaseHealth HealthBase HealthMax HealthMaxBase MaxHealth BaseHP', 0), ('공격력', 'AttackDamage AD% BaseAD Base_AD', 1), ('주문력', 'AbilityPower AP BaseAP Base_AP AbilityPowerBase AbilityPowerMultiplier', 1),
     ('방어력', 'Armor ArmorBase BaseArmor Base_Armor ArmorBasE', 0), ('마법 저항력', 'MagicResist MR MRBase MagicResistBase BaseMagicResist Base_MR BaseMR Base_MagicResist', 0),
     ('공격 속도', 'AttackSpeed AS BaseAS Base_AS AttackSpeedBase Base_AttackSpeed', 2), ('치명타 확률', 'CritChance CritChanceBase Base_CritChance CriticalStrikeChance', 1),
     ('마나 재생', 'ManaRegen ManaRegenBase BaseManaRegen Base_ManaPerSecond ManaPerSecond', 0), ('피해 증폭', 'Base_DamageAmp DamageAmpMinusOne', 1), ('내구력', 'IncomingDmgModInverted DurabilityBaseInverted', 1), ('모든 피해 흡혈', 'BaseOmnivamp Omnivamp', 1)]
EXTRA = {'mittens': {'피해 증폭': 15}, 'talisman-of-ascension': {'공격력': 20, '주문력': 20}}  # ADBase/APBase is a condition of Hand of Justice, plain stats of the Talisman
def stats(i):
    e = D.get(i.get('apiName') or '')
    if not e or i['type'] in ('emblem', 'special'): return None
    out = []
    for ko, names, how in K:
        v = next((e[n] for n in names.split() if isinstance(e.get(n), (int, float)) and e[n]), None)
        if v is not None and how == 2: v = (v - 1) * 100
        elif v is not None and how == 1: v *= 100
        v = EXTRA.get(i['id'], {}).get(ko, v)
        if v is not None and round(v, 1): out.append(f"{ko} +{round(v, 1):g}{'%' if how else ''}")
    return ', '.join(out) or None
def fix(items):
    n = 0
    for i in items if isinstance(items, list) else items.values():
        s = stats(i)
        if s and s != i.get('stats'):
            a, b = [set((x or '').replace('%', '').split(', ')) for x in (i.get('stats'), s)]
            if a != b: print(f"{i['id']}: {', '.join(sorted(a - b)) or '-'} → {', '.join(sorted(b - a)) or '-'}")
            i['stats'] = s; n += 1
    return n
p = R / 'data/items.json'; t = p.read_text(); d = json.loads(t); L = d if isinstance(d, list) else d.get('items', d); print('--- items.json', fix(L)); 
p.write_text(json.dumps(d, ensure_ascii=False, indent=(1 if '\n ' in t[:40] and '\n  ' not in t[:40] else 2 if '\n' in t[:40] else None), separators=None if '\n' in t[:40] else (',', ':')) + ('\n' if t.endswith('\n') else ''))
p = R / 'data/bundle.js'; t = p.read_text(); at = t.index('{', t.index('=')); d, end = json.JSONDecoder().raw_decode(t[at:]); 
def find(o):
    if isinstance(o, list):
        if o and isinstance(o[0], dict) and any(x.get('id') == 'warmogs-armor' and 'recipe' in x for x in o if isinstance(x, dict)): yield o
        for x in o: yield from find(x)
    elif isinstance(o, dict):
        for x in o.values(): yield from find(x)
for L in find(d): print('--- bundle.js', fix(L))
p.write_text(t[:at] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + t[at + end:])
