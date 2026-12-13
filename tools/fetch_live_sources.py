#!/usr/bin/env python3
"""Fetch the current Set 19 sources into tools/sources/ (run locally or from the GitHub Action `refresh-data`).

  python3 tools/fetch_live_sources.py [--ninja-details 30] [--skip-ninja]

What it stores (only public pages that a browser would load; no private APIs are called directly):
  * blitz.gg/tft/comps  — the page embeds (SvelteKit `data-sveltekit-fetched`) the game-data feeds it uses
    (units / traits / items / augments / unlockables / champion-roles), patch_info, unit_stats and
    analyzed_comps (tier decks: per-level boards with board_position, item trios per unit, augments,
    carousel priority, leveling / rolling timing).
      -> tools/sources/blitz_live_set19.json   (same format as blitz_pbe_16.24_set19.json for update_from_blitz_pbe.py)
      -> tools/sources/blitz_comps_live.json   (analyzed_comps + unit_stats + patch_info)
  * tft.ninja/comps — the version currently shown (e.g. 19.1c) and the page's own JSON (/api/comps, /api/comps/family)
      -> tools/sources/tftninja_live_comps.json (same format as tftninja_pbe_comps_*.json for build_meta_comps.py)

lolchess.gg is NOT fetched: it refuses automated clients (CloudFront 403) and that refusal is respected.
"""
import argparse, datetime, html, json, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'sources')
UA = 'Mozilla/5.0 (X11; CrOS x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 tft-tournament-lab'
NOW = datetime.datetime.now(datetime.timezone.utc)


def get(url, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read().decode('utf8')
        except Exception as e:  # network hiccup → back off
            if k == tries - 1:
                raise
            print(f'  retry {url}: {e}', file=sys.stderr); time.sleep(2 ** (k + 1))


def sveltekit_blocks(page):
    """Return {data-url: parsed body} for every embedded fetch on a SvelteKit page."""
    out = {}
    for attrs, body in re.findall(r'<script([^>]*data-sveltekit-fetched[^>]*)>(.*?)</script>', page, re.S):
        m = re.search(r'data-url="([^"]*)"', attrs)
        if not m:
            continue
        url = html.unescape(m.group(1))
        try:
            o = json.loads(body); out[url] = json.loads(o['body']) if isinstance(o.get('body'), str) else o.get('body')
        except Exception:
            pass
    return out


KEEP = {'stats', 'traits', 'units', 'units_positions', 'variations', 'strategy', 'carry_units', 'augments', 'carousel_priority',
        'units_stats', 'tags', 'slug', 'comp_id', 'api_name', 'name', 'status', 'patch', 'display_patch', 'rank', 'region', 'mode'}


def slim(comps):
    """Keep only the fields build_tier_decks.py uses (the raw page data is ~6 MB)."""
    out = []
    for c in comps.get('data', []):
        d = {k: v for k, v in c.items() if k in KEEP}
        d['distributions'] = {'placement_distribution': (c.get('distributions') or {}).get('placement_distribution')}
        V = d.get('variations') or {}
        d['variations'] = {k: V.get(k) for k in ('early', 'levels')}
        for us in d.get('units_stats') or []:
            for k in ('nb_items_stats',):
                us.pop(k, None)
            us['item_trios'] = (us.get('item_trios') or [])[:4]; us['top_items'] = (us.get('top_items') or [])[:6]
        st = d.get('strategy') or {}
        d['strategy'] = {k: st.get(k) for k in ('type', 'level_stage', 'round_rolling_gold')}
        out.append(d)
    return {'data': out, 'meta': comps.get('meta')}


def blitz():
    page = get('https://blitz.gg/tft/comps')
    B = sveltekit_blocks(page)
    feeds, urls, comps, pinfo, ustats = {}, {}, None, {}, None
    for url, body in B.items():
        m = re.search(r'/set19/en_us/([a-z-]+)$', url)
        if m:
            feeds[m.group(1)] = body; urls[m.group(1)] = url
        elif '/analyzed_comps?' in url:
            comps = body; urls['analyzed_comps'] = url
        elif 'patch_info?patch_type=' in url:
            pinfo[url.split('=')[-1]] = body
        elif '/unit_stats?' in url:
            ustats = body; urls['unit_stats'] = url
    need = ['units', 'traits', 'items', 'augments', 'unlockables', 'champion-roles']
    miss = [k for k in need if k not in feeds]
    if miss or not comps:
        raise SystemExit(f'Blitz page layout changed: missing {miss or "analyzed_comps"}')
    latest = (pinfo.get('latest') or {}).get('data', [{}])[0]
    snap = {'source': 'Blitz.gg public page https://blitz.gg/tft/comps (embedded SvelteKit data; original feed URLs listed per key)',
            'patchInfo': pinfo.get('latest') or pinfo.get('pbe'), 'patchInfoAll': pinfo, 'fetched': NOW.date().isoformat(),
            'fetchedAt': NOW.isoformat(timespec='seconds'), 'feeds': {k: feeds[k] for k in need}, 'feedUrls': {k: urls[k] for k in need}}
    json.dump(snap, open(os.path.join(SRC, 'blitz_live_set19.json'), 'w', encoding='utf8'), ensure_ascii=False)
    cs = {'source': 'Blitz.gg tier decks https://blitz.gg/tft/comps (analyzed_comps, embedded in the public page)', 'url': urls['analyzed_comps'],
          'fetchedAt': NOW.isoformat(timespec='seconds'), 'patchInfo': latest, 'comps': slim(comps)}
    json.dump(cs, open(os.path.join(SRC, 'blitz_comps_live.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'blitz: patch {latest.get("patch")} · {len(comps.get("data", []))} comps · feeds {", ".join(need)}')
    return latest


def ninja(n_details):
    page = get('https://tft.ninja/comps')
    m = re.search(r'id="comps-version".*?<option value="([^"]+)"[^>]*selected', page, re.S)
    ver = m.group(1) if m else None
    if not ver:
        raise SystemExit('tft.ninja: current version not found on /comps')
    days = 3
    L = json.loads(get(f'https://tft.ninja/api/comps?version={ver}&days={days}'))
    AT = json.loads(get(f'https://tft.ninja/api/comps?version={ver}&days=0'))
    fams = {}
    top = sorted([f for f in L['families'] if not f.get('defaultHidden')], key=lambda f: -f.get('games', 0))[:n_details]
    for f in top:
        try:
            fams[f['slug']] = json.loads(get(f'https://tft.ninja/api/comps/family?version={ver}&days={days}&slug={f["slug"]}'))
        except Exception as e:
            print('  ninja family failed', f['slug'], e, file=sys.stderr)
        time.sleep(0.4)  # be gentle
    snap = {'source': f'tft.ninja comps (https://tft.ninja/comps, patch {ver}) — site JSON endpoints /api/comps and /api/comps/family used by that page',
            'fetched': NOW.date().isoformat(), 'fetchedAt': NOW.isoformat(timespec='seconds'), 'version': ver, 'days': days,
            'list': L, 'allTime': AT, 'families': fams}
    json.dump(snap, open(os.path.join(SRC, 'tftninja_live_comps.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'tft.ninja: {ver} · {L.get("scopeLine")} · {len(L["families"])} families · {len(fams)} details')
    return ver


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ninja-details', type=int, default=30)
    ap.add_argument('--skip-ninja', action='store_true')
    ap.add_argument('--skip-blitz', action='store_true')
    a = ap.parse_args()
    os.makedirs(SRC, exist_ok=True)
    if not a.skip_blitz:
        blitz()
    if not a.skip_ninja:
        ninja(a.ninja_details)


if __name__ == '__main__':
    main()
