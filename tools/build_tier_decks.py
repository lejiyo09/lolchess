#!/usr/bin/env python3
"""Build data/tier-decks.json from the Blitz.gg tier-deck snapshot (tools/sources/blitz_comps_live.json).

The snapshot (fetched by tools/fetch_live_sources.py from the public page https://blitz.gg/tft/comps) holds Blitz's
analyzed comps for the live patch: tier, placement stats, final board with board_position, the most played board at
every level (4..10) with positions, best early board, per-unit item trios (+ avg placement), single-item stats,
recommended augments, carousel priority, leveling / rolling timing.

This is the same kind of information a lolchess.gg "티어덱" page shows (level-by-level placement, items per unit).
lolchess.gg itself refuses automated clients, so it is not used.

Board positions: 4 rows × 7 columns, position = row*7 + col, row 0 = front line (closest to the enemy) — the same
convention as the app's hex board.

  python3 tools/build_tier_decks.py [--src tools/sources/blitz_comps_live.json]
  python3 tools/build_bundle.py
"""
import argparse, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
TIER = {1: 'S', 2: 'A', 3: 'B', 4: 'C', 5: 'D'}
STYLE = {'roll_5': ('5레벨 리롤', 'reroll'), 'roll_6': ('6레벨 리롤', 'reroll'), 'roll_7': ('7레벨 리롤', 'reroll'),
         'fast_8': ('빠른 8레벨', 'fast'), 'fast_9': ('빠른 9레벨', 'fast'), 'fast_10': ('10레벨 운영', 'fast'), 'standard': ('표준 운영', 'standard')}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, 'tools/sources/blitz_comps_live.json'))
    a = ap.parse_args()
    snap = json.load(open(a.src, encoding='utf8'))
    J = lambda f: json.load(open(os.path.join(DATA, f), encoding='utf8'))
    ch = {c['apiName']: c['id'] for c in J('champions.json')['champions']}
    it = {i.get('apiName'): i['id'] for i in J('items.json')['items'] if i.get('apiName')}
    tr = {t.get('apiName'): t['name'] for t in J('traits.json')['traits'] if t.get('apiName')}
    au = {x.get('apiName'): x['id'] for x in J('augments.json')['augments'] if x.get('apiName')}
    unknown = set()

    def iid(x):
        if x in it: return it[x]
        if x == 'TFT_Emblem_CHANGEME': return 'any-emblem'
        unknown.add(x); return None

    def items(lst):
        return [i for i in (iid(x) for x in lst or []) if i]

    def board(pos_list):
        out = []
        for p in pos_list or []:
            c = ch.get(p['unit_api_name'])
            if c is None: unknown.add(p['unit_api_name']); continue
            if p.get('board_position') is None or not 0 <= p['board_position'] < 28: continue
            out.append({'champ': c, 'pos': p['board_position']})
        return out

    def rstats(c):
        st = c.get('stats') or {}
        return {'tier': TIER.get(st.get('tier'), 'C'), 'avgPlace': round(st.get('avg_placement') or 0, 2), 'top4': round(st.get('top_4_percent') or 0, 3),
                'win': round(st.get('top_1_percent') or 0, 3), 'pick': round(st.get('pick_rate') or 0, 4), 'games': st.get('nb_games'),
                'placements': (c.get('distributions') or {}).get('placement_distribution')}
    primary = snap.get('primaryRank') or 'PLATINUM+'
    BR = snap.get('byRank') or {}
    entries = [(c, primary) for c in snap['comps']['data']] + [(c, rk) for rk, v in BR.items() for c in v.get('extra', [])]
    rank_stats = {primary: {c.get('slug'): rstats(c) for c in snap['comps']['data']}}
    for rk, v in BR.items():
        rank_stats[rk] = {c.get('slug'): rstats(c) for c in v.get('stats', [])}
    decks = []
    for c, base_rank in entries:
        st = c.get('stats') or {}
        if c.get('status') not in (None, 'live'):
            continue
        V = c.get('variations') or {}
        units = []
        for u in c.get('units') or []:
            if u['name'] not in ch: unknown.add(u['name']); continue
            units.append({'champ': ch[u['name']], 'star': int(round(u.get('star_level') or 2)), 'items': items(u.get('items')),
                          'core': bool(u.get('core')), 'avgItems': round(u.get('avg_nb_items') or 0, 2)})
        carries = [ch[x] for x in c.get('carry_units') or [] if x in ch]
        final = board(c.get('units_positions'))
        uitems = {u['champ']: u['items'] for u in units}
        for b in final: b['items'] = uitems.get(b['champ'], [])
        levels = {}
        for lv, opts in sorted((V.get('levels') or {}).items(), key=lambda kv: int(kv[0])):
            if not opts: continue
            o = opts[0]
            b = board(o.get('units_positions'))
            if b:
                levels[lv] = {'board': b, 'games': o.get('nb_boards'), 'avgPlace': round(o.get('avg_placement') or 0, 2),
                              'alts': [{'units': [ch[x['name']] for x in (al.get('units') or []) if x['name'] in ch], 'games': al.get('nb_boards'),
                                        'avgPlace': round(al.get('avg_placement') or 0, 2)} for al in opts[1:3]]}
        early = None
        if V.get('early'):
            e = V['early'][0]; early = {'board': board(e.get('units_positions')), 'games': e.get('nb_boards'), 'avgPlace': round(e.get('avg_placement') or 0, 2)}
        ustats = {}
        for us in c.get('units_stats') or []:
            cid = ch.get(us['name'])
            if not cid: continue
            ustats[cid] = {
                'pick': round(us.get('pick_rate') or 0, 3), 'avgPlace': round(us.get('avg_placement') or 0, 2),
                'stars': {k: round((v or {}).get('distribution') or 0, 3) for k, v in (us.get('level_stats') or {}).items()},
                'trios': [{'items': items(t['item_api_names']), 'avgPlace': round(t.get('avg_placement') or 0, 2), 'pick': round(t.get('pick_rate') or 0, 3),
                           'games': t.get('nb_boards')} for t in (us.get('item_trios') or [])[:4]],
                'top': [{'item': iid(t['item_api_name']), 'avgPlace': round(t.get('avg_placement') or 0, 2), 'pick': round(t.get('pick_rate') or 0, 3),
                         'delta': round(t.get('avg_placement_improvement') or 0, 2)} for t in (us.get('top_items') or [])[:6] if iid(t['item_api_name'])]}
        strat = c.get('strategy') or {}
        rr = strat.get('round_rolling_gold') or {}
        roll_rounds = [r for r, g in sorted(rr.items(), key=lambda kv: -kv[1])[:3] if g > 0]
        typ = strat.get('type') or (c.get('tags') or [None])[0]
        traits = []
        for t in c.get('traits') or []:
            n = tr.get(t['trait_api_name'])
            if n: traits.append({'name': n, 'style': int(t.get('style') or 0), 'tier': t.get('tier'), 'pick': round(t.get('pick_rate') or 0, 3)})
            else: unknown.add(t['trait_api_name'])
        traits.sort(key=lambda t: (-t['style'], -t['pick']))
        title_trait = next((tr.get(x.split(':', 1)[1]) for x in (c.get('api_name') or '').split(',') if x.startswith('trait:')), None)
        decks.append({
            'id': c.get('slug') or c.get('comp_id'), 'blitzId': c.get('comp_id'),
            'titleTrait': title_trait, 'carries': carries,
            'tier': TIER.get(st.get('tier'), 'C'), 'tierRank': st.get('tier'),
            'avgPlace': round(st.get('avg_placement') or 0, 2), 'top4': round(st.get('top_4_percent') or 0, 3), 'win': round(st.get('top_1_percent') or 0, 3),
            'pick': round(st.get('pick_rate') or 0, 4), 'games': st.get('nb_games'),
            'style': typ, 'styleKo': STYLE.get(typ, (typ or '', ''))[0], 'styleGroup': STYLE.get(typ, ('', 'standard'))[1],
            'traits': traits, 'units': units, 'final': final, 'levels': levels, 'early': early, 'unitStats': ustats,
            'augments': [au[x] for x in c.get('augments') or [] if x in au],
            'carousel': items(c.get('carousel_priority')),
            'levelTiming': {k: v for k, v in (strat.get('level_stage') or {}).items()},
            'rollRounds': roll_rounds,
            'placements': (c.get('distributions') or {}).get('placement_distribution'),
            'baseRank': base_rank,
            'byRank': {rk: m[c.get('slug')] for rk, m in rank_stats.items() if c.get('slug') in m},
        })
    order = {'S': 0, 'A': 1, 'B': 2, 'C': 3, 'D': 4}
    decks.sort(key=lambda d: (order[d['tier']], d['avgPlace']))
    pi = snap.get('patchInfo') or {}
    ninja_ver = None
    lp = os.path.join(ROOT, 'tools/sources/live_patch.json'); nf = os.path.join(ROOT, 'tools/sources/tftninja_live_comps.json')
    if os.path.exists(lp):
        ninja_ver = json.load(open(lp, encoding='utf8')).get('patch')
    elif os.path.exists(nf):
        ninja_ver = json.load(open(nf, encoding='utf8')).get('version')
    rank = re.search(r'rank=([^&]+)', snap.get('url', '')); rank = rank.group(1).replace('%2B', '+') if rank else None
    out = {'meta': {'set': 19, 'patch': (f'{ninja_ver} (클라이언트 {pi.get("display_patch")})' if ninja_ver else f'client {pi.get("display_patch")}'),
                    'clientPatch': pi.get('display_patch'), 'rank': rank, 'ranks': [primary] + list(BR), 'primaryRank': primary, 'region': 'WORLD', 'source': ['Blitz.gg 티어덱 (analyzed comps)', 'https://blitz.gg/tft/comps'],
                    'fetchedAt': snap.get('fetchedAt'), 'updated': (snap.get('fetchedAt') or '')[:10], 'status': 'live-stats', 'count': len(decks),
                    'note': '랭크 게임 통계 기반 티어덱(Blitz). 랭크 필터(전체·플래티넘+·다이아+·마스터+·챌린저)별 통계를 함께 수록하고, 덱 목록은 모든 랭크의 합집합. 레벨별 배치 = 해당 레벨에서 가장 많이 쓰인 보드와 실제 칸 위치(행 0 = 최전방). 아이템 = 유닛별 최다 3아이템 조합과 평균 등수. 등급 S~D = Blitz tier 1~5. lolchess.gg는 자동 수집을 차단해 사용하지 않음.',
                    'unknownIds': sorted(unknown)},
           'decks': decks}
    json.dump(out, open(os.path.join(DATA, 'tier-decks.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    from collections import Counter
    print(f"{len(decks)} decks · tiers {dict(Counter(d['tier'] for d in decks))} · patch {out['meta']['patch']} · rank {rank} · unknown {sorted(unknown)}")


if __name__ == '__main__':
    main()
