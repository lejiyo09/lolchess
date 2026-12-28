#!/usr/bin/env python3
"""The game's own colours, icons and line breaks for the ability texts (ability.markKo).
Markup: tools/sources/blitz_live_set19_ko.json; every number comes from ability.descKo, which stays the text of record.
marks: {p …} physical, {m …} magic, {h …} health, {t …} yellow, {b …} white bold, {r …} grey, {g:2,Trait …} only lit with that many of the trait,
[AD] [AP] [HP] [AS] [ARMOR] [MR] icons, \\n line break."""
import json, re, html, sys
ROOT = 'data/champions.json'
U = {u.get('apiKey'): u for u in (lambda x: x if isinstance(x, list) else list(x.values()))(json.load(open('tools/sources/blitz_live_set19_ko.json', encoding='utf-8'))['feeds']['units'])}
C = json.load(open(ROOT, encoding='utf-8'))
ICON = {'scaleAP': 'AP', 'scaleAD': 'AD', 'scaleHealth': 'HP', 'scaleAS': 'AS', 'scaleArmor': 'ARMOR', 'scaleMR': 'MR'}
WORD = {'AP': '주문력', 'AD': '공격력', 'HP': '체력', 'AS': '공격 속도', 'ARMOR': '방어력', 'MR': '마법 저항력'}
TAG = {'physicaldamage': 'p', 'colorphysical': 'p', 'magicdamage': 'm', 'colormagic': 'm', 'scalehealth': 'h', 'colorhealth': 'h', 'tftbonus': 't', 'colorstat': 't', 'bright': 'b', 'keyword': 'b', 'rules': 'r', 'dim': 'r'}
def mark(s):
    out, stack = [], []
    for part in re.split(r'(<[^>]+>|%i:\w+%)', s):
        if not part: continue
        i = re.fullmatch(r'%i:(\w+)%', part)
        if i: out.append('[%s]' % ICON.get(i[1], '?' + i[1])); continue
        t = re.fullmatch(r'<(/?)(\w+)([^>]*)>', part)
        if not t: out.append(html.unescape(part)); continue
        name = t[2].lower()
        if name == 'br': out.append('\n')
        elif t[1]:
            if stack: out.append(stack.pop())
        elif name == 'tftconditionalstyle':
            if 'inactiveStyle="hide"' in t[3]: out.append(''); stack.append('')
            elif 'activeStyle="hide"' in t[3]: out.append('\0'); stack.append('\1')  # the grey copy of the same number: dropped
            else: out.append('{g:%s ' % (re.search(r'tag="([^"]*)"', t[3]) or ['', ''])[1]); stack.append('}')
        else: k = TAG.get(name); out.append('{%s ' % k if k else ''); stack.append('}' if k else '')
    return re.sub('\0[^\1]*\1', '', ''.join(out))
NUM = re.compile(r'\d[\d.,]*(?:/\d[\d.,]*)*|\?')
def plain(m):
    m = re.sub(r'\[(\w+)\]', lambda i: WORD.get(i[1], '') + ' ', m); m = re.sub(r'\{(?:g:\S*|\w) ', '', m).replace('}', '')
    return re.sub(r'\s+', '', m)
def fuse(m, desc):
    """the numbers of desc, in their order, in the markup's places; None if the words differ"""
    p, d = plain(m), re.sub(r'\s+', '', desc)
    if NUM.sub('#', p) != NUM.sub('#', d): return None
    keep, nums = [], iter(NUM.findall(desc))
    if len(NUM.findall(desc)) != sum(len(NUM.findall(x)) for x in re.split(r'\{g:\S* ', m)): return None
    for part in re.split(r'(\{g:\S* )', m): keep.append(part if part.startswith('{g:') else NUM.sub(lambda _: next(nums), part))
    return ''.join(keep)
HAND = json.load(open('tools/sources/ability_markup_hand.json', encoding='utf-8')) if len(sys.argv) < 2 else {}
bad = []; marks = {}
for c in C['champions']:
    a = c.get('ability') or {}; u = U.get(c.get('apiName')); d = a.get('descKo')
    if not d: bad.append((c['id'], 'no text')); continue
    m = u and mark(u['ability']['description']); f = HAND.get(c['id']) or m and fuse(m, d)
    if f: marks[c['id']] = re.sub(r' +', ' ', re.sub(r'\{(\w) +', r'{\1 ', f)).replace('\n ', '\n').strip()
    else: bad.append((c['id'], d, m))
print(len(marks), 'marked'); [print('NOT', *b, sep='\n   ') for b in bad]
print(sorted({x for m in marks.values() for x in re.findall(r'\{g:\S*|\[\w+\]|\[\?\w+\]', m)}))
if bad and len(sys.argv) > 1: sys.exit()
for c in C['champions']:
    if c['id'] in marks: c['ability']['markKo'] = marks[c['id']]
ind = 2 if '\n' in open(ROOT, encoding='utf-8').read(60) else None
open(ROOT, 'w', encoding='utf-8').write(json.dumps(C, ensure_ascii=False, indent=ind) + ('\n' if ind else ''))
B = 'data/bundle.js'; s = open(B, encoding='utf-8').read(); at = s.index('{'); b, n = json.JSONDecoder().raw_decode(s[at:])
for c in b['champions']['champions']:
    if c['id'] in marks: c['ability']['markKo'] = marks[c['id']]
open(B, 'w', encoding='utf-8').write(s[:at] + json.dumps(b, ensure_ascii=False, separators=(',', ':')) + s[at + n:])
