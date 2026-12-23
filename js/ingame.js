/* TFT Lab — in-game screen of the simulator: planning board, bench and gold drawn on the arena (js/arena.js), and the HUD scale. */
'use strict';
(function (TL) {
  const home = { near: null, field: null, view: null, d3: null }; // survives re-renders, so the arena and its models do not reload
  let root = null, onFlip = null, drag = null;

  const portrait = () => { const w = root?.clientWidth || innerWidth, h = root?.clientHeight || innerHeight; return w < h * 1.02; };
  function fit() {
    if (!root?.isConnected) return; const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    const p = portrait(); root.style.setProperty('--z', p ? TL.clamp(w / 430, 0.8, 1.7) : TL.clamp(Math.min(w / 1560, h / 900), 0.42, 2));
    if (root.classList.contains('ig-port') !== p) { root.classList.toggle('ig-port', p); onFlip?.(); }
  }
  addEventListener('resize', fit);

  const HP = '<span class="ig-hp"><i></i></span>';
  function body(u) {
    const ch = TL.data.champ(u.champ), art = TL.img.champ(u.champ), items = (u.items || []).slice(0, 3).map(i => TL.ui.item(i)).join('');
    return `<span class="ig-hit"></span><span class="ig-tall"></span><span class="ig-face">${art ? `<img src="${art}" alt="" draggable="false">` : TL.esc(TL.data.name(ch).slice(0, 2))}</span>
      <span class="ig-plate"><span class="ig-stars s${u.star || 1}">${'★'.repeat(u.star || 1)}</span>${HP}${items ? `<span class="ig-items">${items}</span>` : ''}</span><span class="ig-name">${TL.esc(TL.data.name(ch))}</span>`;
  }
  const tip = u => { const ch = TL.data.champ(u.champ); return TL.esc(TL.data.name(ch) + ' · ' + ch.cost + '코스트 · ' + ch.traits.map(TL.data.tn).join(', ') + ((u.items || []).length ? '\n아이템: ' + u.items.map(TL.data.itn).join(', ') : '')); };
  const attrs = (u, o) => u ? `data-uid="${u.id}" draggable="${!o.readOnly}" title="${tip(u)}"` : '';
  function onDrag(e, node) { // the portrait follows the pointer; the 3D model itself cannot
    const img = node.querySelector('.ig-face img'); if (img) { const i = new Image(56, 56); i.src = img.src; if (i.complete) e.dataTransfer.setDragImage(i, 28, 28); }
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
    closeHome() { home.d3?.stop(); },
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
