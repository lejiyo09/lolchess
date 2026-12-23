/* TFT Lab — the Illbeats Mixer. The panel, faders, keys and the button are Set 19's own pictures (gamefeatures/set_19/content/traits/illbeats/mixer_ui),
   loaded from Community Dragon. The fader's marks give the height of every Decibel, the four dark slots at the bottom fit the four preset keys.
   The button sits in the trait's row (seen in games: youtube.com/watch?v=yFV73m6SwQs, huLzfE7_Fdc, IKTDzMBLeTs). Not seen open, so chosen here: the panel opens beside that row,
   and a preset splits the Decibels evenly between its two channels. */
'use strict';
(function (TL) {
  const SRC = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/traits/illbeats/mixer_ui/textures/', p = n => `${SRC}${n === 'db' ? 'decibelsicon2x' : 't_illbeats_' + n}.png`;
  const CH = ['hp', 'ad', 'ap', 'gold'], KO = { hp: '체력', ad: '공격력', ap: '주문력', gold: '처치 시 골드 확률' }, SHORT = { hp: '체력', ad: '공격력', ap: '주문력', gold: '골드 확률' };
  const GLYPH = { ad: [1, 143], gold: [1, 231], hp: [2, 231], ap: [3, 143] }, PRE = [['ad', 'gold'], ['ad', 'hp'], ['ap', 'gold'], ['ap', 'hp']];
  const TICK = [549.5, 459.5, 383.5, 311.5, 263.5, 209.5, 165.5, 125.5, 91.5, 59.5, 29.5], MAX = 10;
  const R = () => TL.data.rules().set19Model?.illbeats || {};
  const used = m => TL.sum(CH.map(k => m[k] || 0));
  const cap = eff => +((String(eff || '').match(/(\d+) Decibels/) || [0, 0])[1]);
  // An untouched mixer fills itself before combat: Health, Attack Damage, Ability Power, gold; Decibels over the limit leave Health first
  function fit(mix, dec) {
    const m = {}; CH.forEach(k => m[k] = TL.clamp(Math.round(+(mix || {})[k] || 0), 0, MAX));
    if (!mix || !CH.some(k => k in mix)) { let left = dec; CH.forEach(k => { m[k] = Math.min(MAX, left); left -= m[k]; }); }
    for (let over = used(m) - dec, i = 0; over > 0 && i < 4; i++) { const d = Math.min(over, m[CH[i]]); m[CH[i]] -= d; over -= d; }
    return m;
  }
  // What a channel gives in % at this many Decibels
  const value = (k, n, mult = 1) => TL.sum((R().perDecibel?.[k] || []).slice(0, n)) * mult;
  const goldAt = stage => (R().goldByStage || [1])[TL.clamp(stage || 1, 1, (R().goldByStage || [1]).length) - 1];

  let H = null, open = false; // H: { get: () => { mix, applied, dec, mult } | null, set(mix) }
  const nub = () => H?.get()?.dec ? `<button type="button" class="ib-nub ${open ? 'on' : ''}" title="일류 비트 믹서" aria-label="일류 비트 믹서" aria-expanded="${open}"></button>` : '';
  const pct = v => (Math.round(v * 10) / 10) + '%';
  const key = k => `<i class="ib-key" style="background-image:url(${p(`buttonpreset${GLYPH[k][0]}_default`)});background-position-x:${28 - GLYPH[k][1]}px"></i>`;
  const split = (a, b, dec) => { const m = { hp: 0, ad: 0, ap: 0, gold: 0 }; m[a] = Math.min(MAX, Math.ceil(dec / 2)); m[b] = Math.min(MAX, dec - m[a]); return m; };
  const same = (a, b) => !!a && CH.every(k => (a[k] || 0) === (b[k] || 0));
  function inner() {
    const { mix, applied, dec, mult } = H.get(), left = dec - used(mix), bar = n => TICK[0] - TICK[n];
    return `<h4>일류 비트 믹서</h4><span class="ib-left"><b>${left}</b><img src="${p('db')}" alt="데시벨"></span><button type="button" class="ib-x" aria-label="닫기">×</button>
      ${CH.map((k, i) => { const n = mix[k], was = Math.min(n, applied?.[k] ?? 0); return `<div class="ib-ch" data-ib="${k}" role="slider" tabindex="0" aria-label="${KO[k]}" aria-valuemin="0" aria-valuemax="${MAX}" aria-valuenow="${n}" title="${KO[k]} · ${n} 데시벨" style="left:${127 + i * 234.5}px">
        <span class="ib-sl"><i class="ib-fill" style="width:${bar(n)}px"></i><i class="ib-fill was" style="width:${bar(was)}px"></i><i class="ib-cap" style="top:${TICK[n]}px"></i></span>
        ${key(k)}<span class="ib-val"><b>${pct(value(k, n, mult))}</b><small>${SHORT[k]}</small></span></div>`; }).join('')}
      <div class="ib-pills">${Array.from({ length: dec }, (_, i) => `<i class="${i >= dec - left ? 'full' : ''}"></i>`).join('')}</div>
      <button type="button" class="ib-reset">초기화</button>
      ${PRE.map(([a, b], i) => `<button type="button" class="ib-pre ${same(split(a, b, dec), mix) ? 'on' : ''}" data-pre="${i}" style="--d:url(${p(`buttonpreset${i + 1}_default`)});--h:url(${p(`buttonpreset${i + 1}_hover`)});--a:url(${p(`buttonpreset${i + 1}_pressed`)});--s:url(${p(`buttonpreset${i + 1}_selected`)});left:${[182, 474, 778, 1070][i] - 88}px" title="${KO[a]} + ${KO[b]}" aria-label="${KO[a]}, ${KO[b]}"></button>`).join('')}`;
  }
  // Opens to the right of the trait's row (its place in the list: at), never over the shop
  const html = at => { if (!H?.get()?.dec || at < 0) open = false; return open ? `<div class="ib-mixer" role="dialog" aria-label="일류 비트 믹서" style="top:${Math.min(at * 59 - 90, 4)}px"><div class="ib-in">${inner()}</div></div>` : ''; };
  const redraw = () => { const el = document.querySelector('.ib-in'), f = document.activeElement?.dataset?.ib; if (el) { el.innerHTML = inner(); if (f) el.querySelector(`[data-ib="${f}"]`)?.focus({ preventScroll: true }); } };
  function show(on) { open = on && !!H?.get()?.dec; const el = document.querySelector('.ib-mixer'); if (el) el.remove(); const n = document.querySelector('.ib-nub'), row = n?.closest('.ht'); if (open && row) row.parentElement.insertAdjacentHTML('afterend', html([...row.parentElement.children].indexOf(row))); if (n) { n.classList.toggle('on', open); n.setAttribute('aria-expanded', open); } }
  function set(m) { H.set(m); redraw(); }
  function level(k, n) { const { mix, dec } = H.get(); n = TL.clamp(n, 0, Math.min(MAX, mix[k] + dec - used(mix))); if (n !== mix[k]) set({ ...mix, [k]: n }); }
  function drag(k, y) { const r = document.querySelector(`.ib-ch[data-ib="${k}"] .ib-sl`)?.getBoundingClientRect(); if (!r) return; const v = (y - r.top) / r.height * 580; level(k, TICK.reduce((b, t, i) => Math.abs(t - v) < Math.abs(TICK[b] - v) ? i : b, 0)); }

  let held = null;
  document.addEventListener('pointerdown', e => { const c = !e.button && e.target.closest?.('.ib-ch'); if (c) { held = c.dataset.ib; e.preventDefault(); drag(held, e.clientY); } });
  document.addEventListener('pointermove', e => { if (held) drag(held, e.clientY); });
  ['pointerup', 'pointercancel', 'blur'].forEach(t => addEventListener(t, () => { held = null; }));
  document.addEventListener('click', e => {
    const t = e.target.closest?.('.ib-nub,.ib-x,.ib-reset,.ib-pre'); if (!t || !H?.get()) return;
    if (t.matches('.ib-nub')) return show(!open); if (t.matches('.ib-x')) return show(false);
    if (t.matches('.ib-reset')) return set({ hp: 0, ad: 0, ap: 0, gold: 0 }); set(split(...PRE[t.dataset.pre], H.get().dec));
  });
  document.addEventListener('keydown', e => {
    if (!open) return; if (e.key === 'Escape') { e.stopPropagation(); return show(false); }
    const k = e.target.dataset?.ib, d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (k && d) { e.preventDefault(); e.stopPropagation(); level(k, H.get().mix[k] + d); }
  }, true);
  TL.mixer = { ART: [p('db'), ...PRE.flatMap((_, i) => ['default', 'hover', 'pressed', 'selected'].map(s => p(`buttonpreset${i + 1}_${s}`)))], fit, cap, value, goldAt, nub, html, show, use: h => { H = h; } };
})(window.TL = window.TL || {});
