/* TFT Lab — in-game screen of the simulator: planning board, bench and gold drawn on the arena (js/arena.js), and the HUD scale. */
'use strict';
(function (TL) {
  const home = { near: null, field: null, view: null, d3: null }; // survives re-renders, so the arena and its models do not reload
  let root = null, onFlip = null, drag = null, cur = null; // cur: { d3, view, field } the units outside the fight stand on

  /* The page is redrawn often and asking a fresh element for its size makes the browser lay everything out on the spot, so the size of the last one is
     used as long as the window is the same; the observer below puts it right should it differ. */
  let known = null; const frame = () => innerWidth + 'x' + innerHeight + document.body.classList.contains('sim-imm');
  const size = () => { const f = frame(); if (known?.f !== f) { if (!root?.isConnected || !root.clientWidth) return { w: innerWidth, h: innerHeight }; known = { f, w: root.clientWidth, h: root.clientHeight }; } return known; };
  const portrait = () => { const { w, h } = size(); return w < h * 1.02; };
  function fit() {
    if (!root?.isConnected) return; const { w, h } = size(); if (!known || !w || !h) return;
    const p = portrait(), g = p ? w / 1110 : Math.min(h / 1200, w / 1600), set = (k, v) => root.style.setProperty(k, v);
    set('--g', g); set('--z', p ? TL.clamp(w / 430, 0.8, 1.7) : TL.clamp(g * 4 / 3, 0.42, 3)); set('--u', p ? w / 1170 * 1.25 : Math.min(h, w * 0.75) / 1080);
    const dock = p && root.querySelector('.hud-dock'); if (dock) set('--dock', dock.offsetHeight + 'px');
    if (root.classList.contains('ig-port') !== p) { root.classList.toggle('ig-port', p); onFlip?.(); }
  }
  const watch = new ResizeObserver(([e]) => { if (e.target !== root || !root.clientWidth) return; const w = root.clientWidth, h = root.clientHeight; if (known && known.w === w && known.h === h) return; known = { f: frame(), w, h }; fit(); });
  addEventListener('resize', fit);

  function body(u) {
    const ch = TL.data.champ(u.champ), art = TL.img.champ(u.champ), star = u.star || 1;
    return `<span class="ig-hit"></span><span class="ig-tall"></span><span class="ig-face">${art ? `<img src="${art}" alt="" draggable="false">` : TL.esc(TL.data.name(ch).slice(0, 2))}</span>
      ${TL.ui.unitBar({ star, maxHp: (ch.stats?.hp || 0) * (TL.battle.STAR_HP[star] || 1), mana: ch.ability?.manaCost ? (ch.ability.manaStart || 0) / ch.ability.manaCost : 0, items: u.items })}<span class="ig-name">${TL.esc(TL.data.name(ch))}</span>`;
  }
  const hold = u => { if (u.node) u.node.unit3d = u; return u; };
  const tip = u => { const ch = TL.data.champ(u.champ); return TL.esc(TL.data.name(ch) + ' · ' + ch.cost + '코스트 · ' + ch.traits.map(TL.data.tn).join(', ') + ((u.items || []).length ? '\n아이템: ' + u.items.map(TL.data.itn).join(', ') : '')); };
  const attrs = (u, o) => u ? `data-uid="${u.id}" data-sell="${TL.esc(TL.data.name(TL.data.champ(u.champ)))} ${TL.engine.sellValue(TL.data.champ(u.champ).cost, u.star || 1)}골드에 판매" data-wear="${u.champ}" data-star="${u.star || 1}" draggable="${!o.readOnly}" aria-label="${tip(u)}"` : '';
  /* Screen point ↔ place on the arena */
  const px = () => { const b = cur.field.getBoundingClientRect(); return { b, k: b.width / cur.view.crop.w }; };
  const toGround = (x, y) => { const { b, k } = px(); return cur.view.ground((x - b.left) / k, (y - b.top) / k); };
  const toScreen = ([x, z], y = 0) => { const { b, k } = px(), p = cur.view.at(x, y, z); return [b.left + p.x * k, b.top + p.y * k]; };

  /* Dragging: the browser's own drag picture is switched off. The unit itself (its 3D model, or its portrait without one) and its bars
     follow the pointer; an item is followed by its icon at the size it had. */
  const BLANK = new Image(); BLANK.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function onDrag(e, node) {
    e.dataTransfer.setDragImage(BLANK, 0, 0);
    const label = root?.querySelector('.hs-sell span'); if (label) label.textContent = node.dataset.sell || '여기에 놓아 판매';
    const u = node.unit3d, from = u && cur && toScreen(u.at);
    node.addEventListener('dragend', release, { once: true }); /* also when a redraw has replaced it */ drag = { node, u, from, x: e.clientX, y: e.clientY }; root?.classList.add('is-drag'); setTimeout(() => drag?.node === node && node.classList.add('held'));
  }
  function onItemDrag(e, node) {
    e.dataTransfer.setDragImage(BLANK, 0, 0);
    const b = node.getBoundingClientRect(), img = node.querySelector('img'), g = document.createElement('span'); g.className = 'ig-ghost'; g.style.cssText = `width:${b.width}px;height:${b.height}px`;
    if (img) { const i = new Image(); i.src = img.src; i.alt = ''; g.append(i); } document.body.append(g); drag = { node, ghost: g }; node.classList.add('held'); follow(e);
  }
  function follow(e) {
    if (!drag || (!e.clientX && !e.clientY)) return;
    if (drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; return; }
    if (!drag.from || !cur) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, n = drag.node; n.style.setProperty('--dx', dx + 'px'); n.style.setProperty('--dy', dy + 'px');
    cur.d3?.put(drag.u.id, { at: toGround(drag.from[0] + dx, drag.from[1] + dy), y: 0.12 });
  }
  function release() {
    if (!drag) return; const d = drag; drag = null; root?.classList.remove('is-drag'); setTimeout(() => root?.querySelectorAll('.drop').forEach(n => n.classList.remove('drop'))); d.ghost?.remove(); d.node.classList.remove('held');
    if (d.u) { d.node.style.removeProperty('--dx'); d.node.style.removeProperty('--dy'); cur?.d3?.put(d.u.id, { at: root?.querySelector(`[data-uid="${d.u.id}"]`)?.unit3d?.at || d.u.at }); cur?.d3?.put(d.u.id, null); }
  }
  document.addEventListener('dragover', follow); addEventListener('dragend', release); addEventListener('drop', release, true); // before the drop redraws the board

  /* Tacticians: the River Sprite for everyone. Right-click sends the player's own one walking, as in the game. */
  const TAC = { me: { at: [1195, 1890], to: null }, op: { at: [2810, 2130] } }, SPEED = 720; // game units per second
  const COLORS = ['#e07a2e', '#8f8cff', '#36c5d8', '#e6c93a', '#e45fae', '#49c26b', '#b06be8', '#dd4d43'];
  const plate = t => `<div class="ig-tac ${t.me ? 'me' : 'op'}" data-tac="${t.me ? 'me' : 'op'}"><span class="ig-tacpic"><img src="${TL.img.tactician('1') || ''}" alt="" draggable="false"></span><span class="ig-plate"><small>${TL.esc(t.name)}</small><b>${t.level}</b><i><u style="width:${TL.clamp(t.hp, 0, 100)}%;background:${COLORS[(t.color || 0) % 8]}"></u></i></span></div>`;
  function seat(el, at) { const p = cur.view.at(at[0], 0, at[1]), c = cur.view.crop; el.style.left = p.x / c.w * 100 + '%'; el.style.top = p.y / c.h * 100 + '%'; }
  let walking = 0;
  function walk(now, last = now) {
    const t = TAC.me, el = root?.querySelector('[data-tac=me]'); walking = 0; if (!t.to) return;
    const dx = t.to[0] - t.at[0], dz = t.to[1] - t.at[1], left = Math.hypot(dx, dz), step = Math.min(left, (now - last) / 1000 * SPEED), end = left <= step + 1;
    if (left) t.at = end ? t.to : [t.at[0] + dx / left * step, t.at[1] + dz / left * step];
    if (left > 1) t.angle = Math.atan2(dx, -dz); if (end) t.to = null;
    if (el && cur) { seat(el, t.at); cur.d3?.put('tac:me', { at: t.at, run: !end, angle: t.angle }); }
    if (!end) walking = requestAnimationFrame(n => walk(n, now));
  }
  function mark(into, place) { const m = document.createElement('i'); m.className = 'ig-go2'; m.innerHTML = '<b></b><b></b><b></b>'; into.append(m); place(m); setTimeout(() => m.remove(), 450); } // where the player was sent
  function onRightClick(e) {
    const el = e.target.closest?.('.ig'); if (!el || el !== root || e.target.closest('.hud-dock,.hud-lobby,.hud-traits,.hud-inv,.hud-tools,.hud-top,.ig-sel,.modal,.tft-tools,.ig-overlay>*,[class*=choice]')) return;
    if (root.querySelector('.cc')) { e.preventDefault(); e.stopPropagation(); return TL.concert.go(e.clientX, e.clientY); }
    if (!cur?.field.isConnected || !root.querySelector('[data-tac=me]')) return;
    e.preventDefault(); e.stopPropagation(); const [x, z] = toGround(e.clientX, e.clientY); TAC.me.to = [TL.clamp(x, 1010, 2990), TL.clamp(z, 1000, 3000)];
    mark(root.querySelector('.ig-tacs'), m => seat(m, TAC.me.to));
    if (!walking) walk(performance.now());
  }
  document.addEventListener('contextmenu', onRightClick, true);
  // The browser's own little tooltips do not belong on the field; what they said stays readable for screen readers
  document.addEventListener('pointerover', e => { for (let n = e.target.closest?.('.ig [title]'); n; n = n.parentElement?.closest('.ig [title]')) { if (!n.getAttribute('aria-label')) n.setAttribute('aria-label', n.title); n.removeAttribute('title'); } }, true);

  const POD = [[[367.5, 496.5], [385, 436], [401.5, 378.5], [417.5, 324], [432.5, 272]], [[1355.5, 209], [1366, 257], [1377, 308], [1389, 362], [1401.5, 419]]];
  TL.ingame = {
    portrait,
    /* Adopt the freshly rendered .ig element. flipped() runs when the window switches between landscape and portrait. */
    attach(el, flipped) { root = el; onFlip = flipped; fit(); watch.disconnect(); watch.observe(el); },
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
      return units.map(u => hold({ id: u.id, champ: u.champ, star: u.star, side: opts.flip ? 'E' : 'P', at: view.centre(...at(u.pos)), node: el.querySelector(`[data-uid="${u.id}"]`) }));
    },
    bench(el, bench, view, opts = {}) {
      el.innerHTML = bench.map((u, i) => `<div class="slot ${u ? 'occ cost-' + TL.data.champ(u.champ)?.cost : ''} ${u && opts.selected === u.id ? 'sel' : ''}" style="${view.box(view.bench(i, opts.flip), 187)};z-index:${opts.flip ? 5 : 26}" data-slot="${i}" ${attrs(u, opts)} tabindex="0">${u ? body(u) : '<span class="ig-hit"></span>'}</div>`).join('');
      TL.board.wireBench(el, { ...opts, onDrag });
      return bench.map((u, i) => u && hold({ id: u.id ?? 'b' + i, champ: u.champ, star: u.star, side: opts.flip ? 'E' : 'P', at: view.bench(i, opts.flip), node: el.querySelector(`[data-slot="${i}"]`) })).filter(Boolean);
    },
    /* Monsters of a PvE round, waiting on the enemy half while the player gets ready */
    monsters(el, list, view) {
      el.insertAdjacentHTML('beforeend', list.map((m, i) => { const [r, c] = [3 - Math.floor(m.pos / 7), 6 - m.pos % 7]; return `<div class="ig-mon ar-u en" data-mon="${i}" style="${view.style(r, c)};z-index:${2 + r}" title="${TL.esc(m.monster.name)}"><span class="ar-mon">${TL.esc(m.monster.name.slice(0, 2))}</span>${TL.ui.unitBar({ star: 0, maxHp: m.monster.hp, hasMana: false, items: [] })}</div>`; }).join(''));
      return list.map((m, i) => ({ id: 'mon' + i, monster: true, name: m.monster.name, star: 1, side: 'E', at: view.centre(3 - Math.floor(m.pos / 7), 6 - m.pos % 7), node: el.querySelector(`[data-mon="${i}"]`) }));
    },
    onItemDrag,
    /* d3: whatever draws the units outside the fight. me / op: { name, level, hp, color } */
    tacticians(d3, view, field, me, op) {
      cur = { d3, view, field }; const el = root.querySelector('.ig-tacs'), list = [me && { ...me, me: true }, op].filter(Boolean); el.innerHTML = list.map(plate).join('');
      return list.map(t => { const k = t.me ? 'me' : 'op', n = el.querySelector(`[data-tac=${k}]`); seat(n, TAC[k].at); return { id: 'tac:' + k, tactician: true, star: 1, side: t.me ? 'P' : 'E', at: TAC[k].at, node: n }; });
    },
    plate, mark,
    /* The fight begins: whatever unit is still in the player's hand goes back to where it stood */
    letGo() { if (drag?.u) { release(); } },
    /* One treasure over its stone cup per 10 gold (at most 5): the client's own model, drawn for each cup with the game camera.
       Corner of each picture on the 1920×1080 screen: mine from the bottom up, the opponent's from the top down. */
    gold(view, mine, theirs) {
      const row = (n, away) => Array.from({ length: Math.min(5, Math.floor((n || 0) / 10)) }, (_, i) => { const [x, y] = POD[away ? 1 : 0][i], c = view.crop; return `<span class="ig-gold" style="left:${(x - c.x) / c.w * 100}%;top:${(y - c.y) / c.h * 100}%;width:${8100 / c.w}%;height:${5800 / c.h}%;background-position:${i * 25}% ${away ? 100 : 0}%"></span>`; }).join('');
      return row(mine, false) + (theirs == null ? '' : row(theirs, true));
    },
  };
})(window.TL);
