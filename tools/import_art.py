#!/usr/bin/env python3
"""Shop pictures, champion icons and augment icons of the game → assets/splashes, assets/faces, assets/augments, and their lists in assets/index.js.

  python3 tools/import_art.py <folder>     folder: splash/<champion id>.png, icon/<champion id>.png, aug/<augment id>.png as Riot's TFT Data Dragon serves them

Pictures keep every pixel (lossless); augment icons are packed at quality 93. When a picture that was there before changes, raise ART in sw.js.
"""
import hashlib, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KINDS = {'splash': ('splashes', dict(lossless=True, quality=75)), 'icon': ('faces', dict(lossless=True, quality=75)), 'aug': ('augments', dict(quality=93, alpha_quality=100))}


def one(job):
    src, out, opts, solid = job
    Image.open(src).convert('RGB' if solid else 'RGBA').save(out, 'WEBP', method=4, **opts)


def main():
    src, jobs, lists = sys.argv[1], [], {}
    for kind, (folder, opts) in KINDS.items():
        out, seen = os.path.join(ROOT, 'assets', folder), {}
        os.makedirs(out, exist_ok=True)
        for name in sorted(os.listdir(os.path.join(src, kind))):
            path, rid = os.path.join(src, kind, name), name[:-4]
            digest = hashlib.md5(open(path, 'rb').read()).hexdigest()
            first = seen.setdefault(digest, rid)  # several augments share one picture
            lists.setdefault(folder, {})[rid] = first
            if first == rid:
                jobs.append((path, os.path.join(out, rid + '.webp'), opts, kind != 'aug'))
    with ProcessPoolExecutor() as pool:
        list(pool.map(one, jobs))
    lists['splashes'] = {n[:-5]: n[:-5] for n in sorted(os.listdir(os.path.join(ROOT, 'assets', 'splashes'))) if not n.endswith('-figure.webp')}
    index = os.path.join(ROOT, 'assets', 'index.js')
    text = re.sub(r'\nwindow\.TFT_ART=.*', '', open(index, encoding='utf8').read().rstrip())
    open(index, 'w', encoding='utf8').write(text + '\nwindow.TFT_ART=' + json.dumps(lists, separators=(',', ':')) + '; // tools/import_art.py: id → file\n')
    print({k: len(v) for k, v in lists.items()}, len(jobs), 'files')


if __name__ == '__main__':
    main()
