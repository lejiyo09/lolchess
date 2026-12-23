#!/usr/bin/env python3
"""Build a portable single-file version of the app: dist/TFT-Lab-Set19.html

Inlines css/app.css and every <script src> of index.html (data bundle, modules, PeerJS) into one HTML file that opens
by double-click (file://), offline, with no server. Manifest / icons / service worker are left out (not usable from a
single file). Champion and item art stays as relative paths: put the file next to the assets/ folder to see portraits,
otherwise the app shows its text fallbacks.

Run `python3 tools/build_bundle.py` first if data/*.json changed.
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(p):
    p = p.split('?', 1)[0]  # cache-busting query (?v=x.y.z) is not part of the file name
    with open(os.path.join(ROOT, p), encoding='utf-8') as f:
        return f.read()


def main():
    html = read('index.html')
    # head: single-file wording, drop links that need separate files
    html = html.replace('<title>TFT Lab · Set 19.2</title>', '<title>TFT Lab · Set 19.2 (single-file)</title>')
    html = re.sub(r'<meta name="description" content="[^"]*" />',
                  '<meta name="description" content="TFT Set 19.2 게임 연구 도구 — 단일 HTML 포터블 빌드" />', html)
    html = re.sub(r'<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n', '', html)
    html = html.replace('게임 연구</small>', '게임 연구 (single-file)</small>')
    css = read('css/app.css') + '\n' + read('css/ingame.css')
    html = html.replace('<link rel="stylesheet" href="css/ingame.css" />', '')
    html = html.replace('<link rel="stylesheet" href="css/app.css" />', '<style>\n' + css + '\n</style>')

    def inline(m):
        src = m.group(1)
        code = read(src).replace('</script', '<\\/script')
        return '<!-- === %s === -->\n<script>\n%s\n</script>' % (src, code)

    html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
    out = os.path.join(ROOT, 'dist', 'TFT-Lab-Set19.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    print('wrote', os.path.relpath(out, ROOT), '%.1f MB' % (os.path.getsize(out) / 1048576))


if __name__ == '__main__':
    main()
