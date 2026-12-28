"""Compare the item stats of data/items.json with the client's own numbers (cdragon/tft/ko_kr.json, items DA_…).
usage: python3 -I tools/check_item_stats.py ko_kr.json   (prints what differs; changes nothing)"""
import json, re, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
D = {i['apiName']: i for i in json.load(open(sys.argv[1]))['items'] if (i.get('apiName') or '').startswith('DA_')}
I = json.load(open(R / 'data/items.json')); I = I if isinstance(I, list) else I.get('items', I); I = I if isinstance(I, list) else list(I.values())
KEYS = {'공격력': 'AttackDamage|AD|BaseAD|Base_AD|AD%|ADBase', '주문력': 'AbilityPower|AP|BaseAP|Base_AP|APBase|AbilityPowerBase|AbilityPowerMultiplier', '방어력': 'Armor|ArmorBase|BaseArmor|Base_Armor', '마법 저항력': 'MagicResist|MR|MagicResistBase|BaseMagicResist|Base_MR|BaseMR|Base_MagicResist', '체력': 'Health|Base_Health|BaseHealth|HealthBase|HealthMax|MaxHealth|HP',
        '공격 속도': 'AttackSpeed|BaseAS|Base_AS|AttackSpeedBase|Base_AttackSpeed', '치명타 확률': 'CritChance|CritChanceBase|Base_CritChance|CriticalStrikeChance|BaseCritChance', '마나 재생': 'ManaRegen|ManaRegenBase|BaseManaRegen|Base_ManaPerSecond|ManaPerSecond|ManaGain', '피해 증폭': 'DamageAmp|Base_DamageAmp|OutgoingDamageMultiplier', '내구력': 'IncomingDmgModInverted|Durability', '모든 피해 흡혈': 'BaseOmnivamp|OmnivampBase|Omnivamp'}
KEYS = {k: v.split('|') for k, v in KEYS.items()}
seen = 0; keys = set()
for i in I:
    d = D.get(i.get('apiName') or '')
    if not d: continue
    e = d['effects']; keys |= set(e); seen += 1
    for part in (i.get('stats') or '').split(', '):
        m = re.match(r'(.+?) \+([\d.]+)(%?)$', part)
        if not m: continue
        for k in KEYS.get(m[1], ()):
            if e.get(k) is not None:
                v = float(e[k]); w = float(m[2])
                if abs(v - w) > .011 and abs(v * 100 - w) > .6 and abs((v - 1) * 100 - w) > .6: print(i['id'], i['nameKo'], part, '| client', k, v)
                break
        else: print('?', i['id'], part, str({k: v for k, v in e.items() if isinstance(v, (int, float)) and v})[:200])
print(seen, 'items compared of', len(I))
