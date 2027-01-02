"""The booms and portals that can be worn, as the collection screen lists them (js/looks.js).
   python3 -I tools/bake_looks.py <tftzoomskins.json ko_kr> <the same, default> <folder with the portals' *.vfxdefinition.bin.json>   — from CommunityDragon, and assets/booms.json for the booms"""
import json, os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); ko, en, at = (json.load(open(sys.argv[1], encoding='utf-8')), json.load(open(sys.argv[2], encoding='utf-8')), sys.argv[3])
EN = {x['itemId']: x['name'].strip() for x in en}; gates = []
for x in ko:
    pic = x['loadoutsIcon'].split('/')[-1].lower(); f = pic.replace('_small.png', '').replace('.png', '').removeprefix('tft_'); f = {'portal2_worlds2026': 'portal2_2026worlds'}.get(f, f)
    assert os.path.exists(f'{at}/{f}.vfxdefinition.bin.json'), f
    gates.append([f, x['name'].strip(), EN.get(x['itemId'], x['name']).strip(), x['TFTRarity'][1:], pic])
gates.sort(key=lambda g: g[0] != 'defaultzoom')
booms = [[b['id'], b['ko'], b['en'], b['rare'], [t['pic'] for t in b['tiers']]] for b in json.load(open(f'{R}/assets/booms.json', encoding='utf-8'))['list']]
row = lambda l: '[\n' + ',\n'.join('  ' + json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in l) + ']'
open(f'{R}/js/looks.js', 'w', encoding='utf-8').write('/* What a tactician can wear besides its arena: [id, name, English name, rarity, pictures of the levels] and [file, name, English name, rarity, picture]. Made by tools/bake_looks.py from the client\'s own lists. */\n'
    + '(window.TL = window.TL || {}).looks = { booms: ' + row(booms) + ',\n  gates: ' + row(gates) + ' };\n')
print(len(booms), 'booms', len(gates), 'portals')
