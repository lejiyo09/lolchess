/* Where units stand: the hexes players really use (counts per hex and comp, data/tier-decks.json "cells"). A board takes the counts of the comps it
   resembles most, thinned with the champion's counts over all comps, and gives every unit the hex that makes the whole board likeliest. */
(() => {
  const TL = window.TL = window.TL || {}, FRONT = r => /Tank|Fighter/.test(r || '');
  const cells = () => TL.data.tierDecks()?.cells || null;
  let roles = null;
  const roleOf = c => { const C = cells(); if (!roles || roles.C !== C) { roles = { C }; Object.entries(C.all).forEach(([id, h]) => { const r = TL.data.champ(id)?.role; if (!r) return; const n = TL.sum(Object.values(h)), t = roles[r] = roles[r] || {}; Object.entries(h).forEach(([p, v]) => { t[p] = (t[p] || 0) + v / n; }); }); } return roles[TL.data.champ(c)?.role] || {}; };
  const like = ids => { const set = new Set(ids); return cells().comps.map(c => { let hit = 0, all = 0; Object.entries(c.units).forEach(([id, [sh]]) => { all += sh; if (set.has(id)) hit += sh; }); return { c, s: hit / Math.sqrt(all * ids.length) }; }).sort((a, b) => b.s - a.s).slice(0, 3).filter((x, i, l) => x.s > .35 && x.s > l[0].s * .8); };
  /* ids: champions to place. taken: hexes in use. flip: the same board with left and right swapped (players use both corners alike). → { champ: pos } */
  function board(ids, { taken = [], flip = false } = {}) {
    if (!cells() || !ids.length) return {}; const near = like(ids), no = new Set(taken), free = [...Array(28).keys()].filter(p => !no.has(p)), side = p => flip ? p - p % 7 + 6 - p % 7 : p;
    const W = ids.map(id => { const w = Array(28).fill(0), put = (h, k) => { const n = TL.sum(Object.values(h)); if (n) Object.entries(h).forEach(([p, v]) => { w[side(+p)] += k * v / n; }); };
      near.forEach(x => { if (x.c.units[id]) put(x.c.units[id][1], 3 * x.s); }); const all = cells().all[id]; if (all) put(all, 1); put(roleOf(id), all ? .1 : 1);
      const fr = FRONT(TL.data.champ(id)?.role); return w.map((v, p) => Math.log(v + (fr ? [.004, .002, .0005, .0001] : [.0001, .0005, .002, .004])[p / 7 | 0])); });
    const at = ids.map(() => null), left = new Set(free), cost = (i, p) => p == null ? -99 : W[i][p];
    ids.map((_, i) => i).sort((a, b) => { const top = i => { const s = free.map(p => W[i][p]).sort((x, y) => y - x); return s[0] - s[3]; }; return top(b) - top(a); }).forEach(i => { const p = [...left].sort((a, b) => W[i][b] - W[i][a])[0]; if (p == null) return; at[i] = p; left.delete(p); });
    for (let go = true, n = 0; go && n < 30; n++) { go = false; // move or swap as long as the board gets likelier
      ids.forEach((_, i) => { left.forEach(p => { if (cost(i, p) > cost(i, at[i]) + 1e-9) { if (at[i] != null) left.add(at[i]); left.delete(p); at[i] = p; go = true; } });
        ids.forEach((__, j) => { if (j > i && cost(i, at[j]) + cost(j, at[i]) > cost(i, at[i]) + cost(j, at[j]) + 1e-9) { [at[i], at[j]] = [at[j], at[i]]; go = true; } }); }); }
    return Object.fromEntries(ids.map((id, i) => [id, at[i]]).filter(x => x[1] != null));
  }
  TL.place = { board, like: ids => like(ids).map(x => x.s) };
})();
