#!/usr/bin/env python3
"""Copy GLB files into assets/models/<group>/<id>.glb, matching file names to app ids.

  python3 tools/import_models.py champions <folder>
  python3 tools/import_models.py tacticians <folder>

Then pack them with tools/pack_models.mjs. Also rewrites assets/models/index.js; raise its v when a file that was there before changes.
"""
import json, os, re, shutil, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def slug(s):
    s = unicodedata.normalize('NFC', s).lower().replace('&', ' and ')
    s = re.sub(r'\(?tft[ _]set[ _]\d+\)?', '', s).replace("'", '-').replace('/', '-')
    return re.sub(r'[^0-9a-z가-힣]+', '-', s).strip('-')


def main():
    if len(sys.argv) != 3 or sys.argv[1] not in ('champions', 'tacticians', 'arenas'):
        sys.exit(__doc__)
    group, src = sys.argv[1:]
    rows = json.load(open(os.path.join(ROOT, 'data', group + '.json'), encoding='utf8'))[group]
    ids = {}
    for r in rows:
        for key in (r.get('id'), r.get('name'), r.get('nameKo')):
            if key:
                ids.setdefault(slug(str(key)), str(r['id']))
    out = os.path.join(ROOT, 'assets', 'models', group)
    done, missed = {}, []
    for name in sorted(os.listdir(src)):
        path = os.path.join(src, name)
        if not name.lower().endswith('.glb'):
            continue
        with open(path, 'rb') as fh:
            head = fh.read(12)
        if head[:4] != b'glTF' or int.from_bytes(head[8:12], 'little') != os.path.getsize(path):
            missed.append(name + ' (broken GLB)')
            continue
        stem = re.sub(r'^[0-9a-f]{8}-', '', name[:-4])  # strip chat-upload prefix
        rid = ids.get(slug(stem))
        if not rid or rid in done:
            missed.append(name + (' (duplicate of %s)' % done[rid] if rid else ''))
            continue
        shutil.copyfile(path, os.path.join(out, rid + '.glb'))
        done[rid] = name
    root = os.path.join(ROOT, 'assets', 'models')
    index = {g: {n[:-4]: 'assets/models/%s/%s' % (g, n) for n in sorted(os.listdir(os.path.join(root, g))) if re.fullmatch(r'[^.]+\.glb', n)}
             for g in ('arenas', 'tacticians', 'champions', 'monsters')}
    with open(os.path.join(root, 'index.js'), 'w', encoding='utf8') as fh:
        fh.write('/* AUTO-GENERATED — local 3D model index. */\nwindow.TFT_MODELS=' + json.dumps({'v': 3, **index}, separators=(',', ':')) + ';\n')
    print('%s: %d imported' % (group, len(done)))
    for m in missed:
        print('  not matched:', m)


if __name__ == '__main__':
    main()
