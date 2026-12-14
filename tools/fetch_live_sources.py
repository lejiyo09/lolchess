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
  * blitz.gg/tft/comps?rank=… for ALL / DIAMOND+ / MASTER+ / CHALLENGER (per-rank stats + decks only those ranks have)
  * tftflow.com/patch-changes/set19 — latest live patch label (e.g. 19.1d) → tools/sources/live_patch.json
  * tft.ninja/comps — the version currently shown (e.g. 19.1c), whole patch, every comp family with details (/api/comps, /api/comps/family)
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


RANKS = ['PLATINUM+', 'ALL', 'DIAMOND+', 'MASTER+', 'CHALLENGER']  # first = primary (full deck data)


def comps_of(B, rk=None):
    hits = [(u, b) for u, b in B.items() if '/analyzed_comps?' in u]
    for u, b in hits:  # a rank page embeds the default rank too → pick the requested one
        if rk and ('rank=' + rk.replace('+', '%2B') + '&') in u + '&':
            return u, b
    return hits[0] if hits and not rk else (None, None)


def stats_only(c):
    return {'slug': c.get('slug'), 'stats': c.get('stats'), 'distributions': {'placement_distribution': (c.get('distributions') or {}).get('placement_distribution')}}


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
    # the same page per rank filter (lolchess-style rank selector): other ranks contribute their stats, and full data only
    # for decks the primary rank does not have (keeps the snapshot small)
    have = {c.get('slug') for c in comps.get('data', [])}; by_rank = {}
    for rk in RANKS[1:]:
        try:
            u, body = comps_of(sveltekit_blocks(get('https://blitz.gg/tft/comps?rank=' + rk.replace('+', '%2B'))), rk)
        except Exception as e:
            print('  blitz rank failed', rk, e, file=sys.stderr); continue
        if not body or ('rank=' + rk.replace('+', '%2B')) not in (u or ''):
            print('  blitz rank not served', rk, file=sys.stderr); continue
        extra = [c for c in body.get('data', []) if c.get('slug') not in have]; have |= {c.get('slug') for c in extra}
        by_rank[rk] = {'url': u, 'stats': [stats_only(c) for c in body.get('data', [])], 'extra': slim({'data': extra})['data']}
        time.sleep(1)
    cs = {'source': 'Blitz.gg tier decks https://blitz.gg/tft/comps (analyzed_comps, embedded in the public page)', 'url': urls['analyzed_comps'],
          'fetchedAt': NOW.isoformat(timespec='seconds'), 'patchInfo': latest, 'primaryRank': RANKS[0], 'comps': slim(comps), 'byRank': by_rank}
    json.dump(cs, open(os.path.join(SRC, 'blitz_comps_live.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'blitz: patch {latest.get("patch")} · {len(comps.get("data", []))} comps ({RANKS[0]}) + ' + ', '.join(f'{k} {len(v["stats"])}(+{len(v["extra"])})' for k, v in by_rank.items()) + f' · feeds {", ".join(need)}')
    return latest


def game_patch():
    """Latest live TFT patch label (e.g. 19.1d) from tftflow's Set 19 patch-changes page."""
    try:
        t = get('https://tftflow.com/patch-changes/set19')
    except Exception as e:
        print('  tftflow patch label failed', e, file=sys.stderr); return None
    vs = set(re.findall(r'Patch (19\.\d+[a-z]?)\b', t))
    if not vs:
        return None
    best = max(vs, key=lambda v: (int(v.split('.')[1].rstrip('abcdefghijklmnopqrstuvwxyz')), v[-1] if v[-1].isalpha() else ''))
    json.dump({'source': 'https://tftflow.com/patch-changes/set19', 'fetchedAt': NOW.isoformat(timespec='seconds'), 'patch': best, 'seen': sorted(vs)},
              open(os.path.join(SRC, 'live_patch.json'), 'w', encoding='utf8'))
    print('live patch (tftflow):', best, sorted(vs)); return best


def ninja(n_details):
    page = get('https://tft.ninja/comps')
    m = re.search(r'id="comps-version".*?<option value="([^"]+)"[^>]*selected', page, re.S)
    ver = m.group(1) if m else None
    if not ver:
        raise SystemExit('tft.ninja: current version not found on /comps')
    days = 0  # whole patch = most comps (recent 3 days kept for comparison)
    L = json.loads(get(f'https://tft.ninja/api/comps?version={ver}&days=0'))
    AT = json.loads(get(f'https://tft.ninja/api/comps?version={ver}&days=3'))
    fams = {}
    top = sorted(L['families'], key=lambda f: -f.get('games', 0))[:n_details]
    for f in top:
        try:
            fams[f['slug']] = json.loads(get(f'https://tft.ninja/api/comps/family?version={ver}&days={days}&slug={f["slug"]}'))
        except Exception as e:
            print('  ninja family failed', f['slug'], e, file=sys.stderr)
        time.sleep(0.4)  # be gentle
    snap = {'source': f'tft.ninja comps (https://tft.ninja/comps, patch {ver}) — site JSON endpoints /api/comps and /api/comps/family used by that page',
            'fetched': NOW.date().isoformat(), 'fetchedAt': NOW.isoformat(timespec='seconds'), 'version': ver, 'days': days,
            'list': L, 'allTime': AT, 'compareLabel': '최근 3일', 'families': fams}
    json.dump(snap, open(os.path.join(SRC, 'tftninja_live_comps.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'tft.ninja: {ver} · {L.get("scopeLine")} · {len(L["families"])} families · {len(fams)} details')
    return ver

def blitz_ko():
    """Official Korean client text (ko_kr feeds embedded in https://blitz.gg/ko/tft/comps) → names/descriptions in Korean."""
    B = sveltekit_blocks(get('https://blitz.gg/ko/tft/comps'))
    feeds, urls = {}, {}
    for url, body in B.items():
        m = re.search(r'/set19/ko_kr/([a-z-]+)$', url)
        if m:
            feeds[m.group(1)] = body; urls[m.group(1)] = url
    need = [k for k in ('units', 'traits', 'items', 'augments', 'unlockables', 'champion-roles') if k in feeds]
    if 'units' not in feeds:
        print('  blitz ko_kr feeds missing', file=sys.stderr); return
    json.dump({'source': 'Blitz.gg Korean page https://blitz.gg/ko/tft/comps (embedded ko_kr game text)', 'fetchedAt': NOW.isoformat(timespec='seconds'),
               'feeds': {k: feeds[k] for k in need}, 'feedUrls': {k: urls[k] for k in need}},
              open(os.path.join(SRC, 'blitz_live_set19_ko.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'blitz ko_kr: {", ".join(f"{k} {len(feeds[k])}" for k in need)}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ninja-details', type=int, default=200)
    ap.add_argument('--skip-ninja', action='store_true')
    ap.add_argument('--skip-blitz', action='store_true')
    a = ap.parse_args()
    os.makedirs(SRC, exist_ok=True)
    game_patch()
    if not a.skip_blitz:
        blitz()
        blitz_ko()
    if not a.skip_ninja:
        ninja(a.ninja_details)


if __name__ == '__main__':
    main()
