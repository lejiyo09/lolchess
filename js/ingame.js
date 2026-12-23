/* TFT Lab — in-game screen of the simulator: planning board, bench and gold drawn on the arena (js/arena.js), and the HUD scale. */
'use strict';
(function (TL) {
  const home = { near: null, field: null, view: null, d3: null }; // survives re-renders, so the arena and its models do not reload
  let root = null, onFlip = null, drag = null;

  const portrait = () => { const w = root?.clientWidth || innerWidth, h = root?.clientHeight || innerHeight; return w < h * 1.02; };
  function fit() {
    if (!root?.isConnected) return; const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    const p = portrait(), g = p ? w / 1110 : Math.min(h / 1200, w / 1600), set = (k, v) => root.style.setProperty(k, v);
    set('--g', g); set('--z', p ? TL.clamp(w / 430, 0.8, 1.7) : TL.clamp(g * 4 / 3, 0.42, 3)); set('--u', p ? w / 1170 * 1.25 : Math.min(h, w * 0.75) / 1080);
    const dock = root.querySelector('.hud-dock'); if (p && dock) set('--dock', dock.offsetHeight + 'px');
    if (root.classList.contains('ig-port') !== p) { root.classList.toggle('ig-port', p); onFlip?.(); }
  }
  addEventListener('resize', fit);

  function body(u) {
    const ch = TL.data.champ(u.champ), art = TL.img.champ(u.champ), star = u.star || 1;
    return `<span class="ig-hit"></span><span class="ig-tall"></span><span class="ig-face">${art ? `<img src="${art}" alt="" draggable="false">` : TL.esc(TL.data.name(ch).slice(0, 2))}</span>
      ${TL.ui.unitBar({ star, maxHp: (ch.stats?.hp || 0) * (TL.battle.STAR_HP[star] || 1), mana: ch.ability?.manaCost ? (ch.ability.manaStart || 0) / ch.ability.manaCost : 0, items: u.items })}<span class="ig-name">${TL.esc(TL.data.name(ch))}</span>`;
  }
  const tip = u => { const ch = TL.data.champ(u.champ); return TL.esc(TL.data.name(ch) + ' · ' + ch.cost + '코스트 · ' + ch.traits.map(TL.data.tn).join(', ') + ((u.items || []).length ? '\n아이템: ' + u.items.map(TL.data.itn).join(', ') : '')); };
  const attrs = (u, o) => u ? `data-uid="${u.id}" data-sell="${TL.esc(TL.data.name(TL.data.champ(u.champ)))} ${TL.engine.sellValue(TL.data.champ(u.champ).cost, u.star || 1)}골드에 판매" draggable="${!o.readOnly}" title="${tip(u)}"` : '';
  function onDrag(e, node) { // the portrait follows the pointer; the 3D model itself cannot
    const img = node.querySelector('.ig-face img'); if (img) { const i = new Image(56, 56); i.src = img.src; if (i.complete) e.dataTransfer.setDragImage(i, 28, 28); }
    const label = root?.querySelector('.hs-sell span'); if (label) label.textContent = node.dataset.sell || '여기에 놓아 판매';
    drag = node; root?.classList.add('is-drag');
  }
  addEventListener('dragend', () => { drag = null; root?.classList.remove('is-drag'); });
  addEventListener('drop', () => { drag = null; root?.classList.remove('is-drag'); });

  TL.ingame = {
    portrait,
    /* Adopt the freshly rendered .ig element. flipped() runs when the window switches between landscape and portrait. */
    attach(el, flipped) { root = el; onFlip = flipped; fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(el); },
    isPortrait: () => !!root?.classList.contains('ig-port'),
    /* Arena without a fight. live: a battle is on screen, so its own stage draws the 3D units. */
    home(el, live) {
      const near = !!root?.classList.contains('ig-port');
      if (!home.field || home.near !== near) {
        home.d3?.stop(); home.near = near; home.view = TL.arena.view(near);
        const f = home.field = document.createElement('div'); f.className = 'ar-field'; f.innerHTML = home.view.hexes(); home.view.paint(f);
        home.d3 = TL.battle3d.attach(f, home.view, null, {}, null);
      }
      el.append(home.field); if (live) home.d3.stop();
      return home;
    },
    closeHome(reset) { home.d3?.stop(); if (reset) home.field = null; }, // reset: build it again (3D switched on or off)
    /* 28 hexes of one player. flip: shown as the opponent on the far side */
    board(el, units, view, opts = {}) {
      const at = pos => opts.flip ? [3 - Math.floor(pos / 7), 6 - pos % 7] : [4 + Math.floor(pos / 7), pos % 7];
      el.innerHTML = Array.from({ length: 28 }, (_, pos) => {
        const u = units.find(x => x.pos === pos), [r, c] = at(pos);
        return `<button type="button" class="hex ${u ? 'occ cost-' + TL.data.champ(u.champ)?.cost : 'empty'} ${u && opts.selected === u.id ? 'sel' : ''}" style="${view.style(r, c)};z-index:${10 + r * 2}" data-pos="${pos}" ${attrs(u, opts) || `aria-label="${Math.floor(pos / 7) + 1}행 ${pos % 7 + 1}열"`}>${u ? body(u) : '<span class="ig-hit"></span>'}</button>`;
      }).join('');
      TL.board.wire(el, { ...opts, onDrag });
      return units.map(u => ({ id: u.id, champ: u.champ, star: u.star, side: opts.flip ? 'E' : 'P', at: view.centre(...at(u.pos)), node: el.querySelector(`[data-uid="${u.id}"]`) }));
    },
    bench(el, bench, view, opts = {}) {
      el.innerHTML = bench.map((u, i) => `<div class="slot ${u ? 'occ cost-' + TL.data.champ(u.champ)?.cost : ''} ${u && opts.selected === u.id ? 'sel' : ''}" style="${view.box(view.bench(i, opts.flip), 187)};z-index:${opts.flip ? 5 : 26}" data-slot="${i}" ${attrs(u, opts)} tabindex="0">${u ? body(u) : '<span class="ig-hit"></span>'}</div>`).join('');
      TL.board.wireBench(el, { ...opts, onDrag });
      return bench.map((u, i) => u && { id: 'b' + (u.id ?? i), champ: u.champ, star: u.star, side: opts.flip ? 'E' : 'P', at: view.bench(i, opts.flip), node: el.querySelector(`[data-slot="${i}"]`) }).filter(Boolean);
    },
    /* One lit cup per 10 gold, like the piles beside the real board */
    gold(view, mine, theirs) {
      const row = (n, away) => Array.from({ length: Math.min(5, Math.floor((n || 0) / 10)) }, (_, i) => `<span class="ig-gold" style="${view.box(view.gold(i, away), 120)}"><i></i><i></i><i></i></span>`).join('');
      return row(mine, false) + (theirs == null ? '' : row(theirs, true));
    },
  };
})(window.TL);
