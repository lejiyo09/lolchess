/* TFT Lab — in-game screen of the simulator: planning board, bench and gold drawn on the arena (js/arena.js), and the HUD scale. */
'use strict';
(function (TL) {
  const home = { near: null, field: null, view: null, d3: null }; // survives re-renders, so the arena and its models do not reload
  let full = [], root = null, onFlip = null, drag = null, cur = null; // cur: { d3, view, field } the units outside the fight stand on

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
      ${TL.ui.unitBar({ star, maxHp: ch.stats?.hp ? TL.battle.hpOf(ch, star || 1) : 0, mana: ch.ability?.manaCost ? (ch.ability.manaStart || 0) / ch.ability.manaCost : 0, items: u.items })}<span class="ig-name">${TL.esc(TL.data.name(ch))}</span>`;
  }
  const hold = u => { if (u.node) u.node.unit3d = u; return u; };
  const tip = u => { const ch = TL.data.champ(u.champ); return TL.esc(TL.data.name(ch) + ' · ' + ch.cost + '코스트 · ' + ch.traits.map(TL.data.tn).join(', ') + ((u.items || []).length ? '\n아이템: ' + u.items.map(TL.data.itn).join(', ') : '')); };
  const attrs = (u, o) => u ? `data-uid="${u.id}" data-sell="${TL.esc(TL.data.name(TL.data.champ(u.champ)))} ${TL.engine.sellValue(TL.data.champ(u.champ).cost, u.star || 1)}골드에 판매" data-wear="${u.champ}" data-star="${u.star || 1}" draggable="${!o.readOnly && !u.held}" aria-label="${tip(u)}"` : '';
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
    if (img) { const i = new Image(); i.src = img.src; i.alt = ''; g.append(i); } release(); forge = null; node.addEventListener('dragend', release, { once: true }); document.body.append(g); drag = { node, ghost: g, item: node.dataset.item || 'cons:' + node.dataset.cons }; node.classList.add('held'); follow(e);
  }
  /* A shop card, lifted out of its place by the corner it was taken at. Let go above the shop: bought. */
  function onCardDrag(e, node, take) {
    e.dataTransfer.setDragImage(BLANK, 0, 0);
    const b = node.getBoundingClientRect(), g = document.createElement('div'), c = node.cloneNode(true); c.removeAttribute('data-buy'); c.removeAttribute('title'); c.style.transform = `scale(${b.width / node.offsetWidth})`; g.className = 'ig-card'; g.append(c); release(); node.addEventListener('dragend', release, { once: true }); root.append(g);
    drag = { node, ghost: g, card: take, dx: e.clientX - b.left, dy: e.clientY - b.top, top: b.top }; root.classList.add('is-card'); setTimeout(() => drag?.node === node && node.classList.add('held')); follow(e);
  }
  let wearer = null; // (pointer event) → the player's champion there, given by the fight or the board
  /* Held over another component of the item bench: the window of the result opens with the client's bar running, and once that is full, letting go
     combines the two (LoL Wiki: held "for a few seconds"; LoLCHESS: 2 seconds). Leaving the component before that calls it off. */
  const FORGE = 2000; let forge = null; const forged = i => !!forge && forge.i === i && performance.now() - forge.t >= FORGE;
  function overItem(e) {
    const n = e.target.closest?.('#sItems .itm[data-idx]'), r = n && n.dataset.idx !== drag.node.dataset.idx && drag.node.dataset.from === 'sim' && TL.data.combine(drag.item, n.dataset.item); if (!r) { forge = null; return false; }
    const i = +n.dataset.idx; if (forge?.i !== i) forge = { i, t: performance.now() }; TL.itemTip.forge(r.id, [drag.item, n.dataset.item], FORGE, forge.t, e.clientX, e.clientY); return true;
  }
  function overWearer(e) { // the window of the item it would become
    if (!drag?.item || overItem(e)) return; const n = e.target.closest?.('#sBoard [data-uid][draggable=true],#sBench [data-uid][draggable=true]'), u = wearer?.(n ? n.dataset.uid : null, e), r = u && (drag.item.startsWith('cons:') ? { ok: true } : TL.itemsUI.equip(u, drag.item, TL.data.rules().maxItemsPerUnit || 3));
    if (r?.ok) TL.itemTip.wear(r.combined ? r.combined.id : drag.item, u.champ, u.star || 1, e.clientX, e.clientY); else TL.itemTip.hide();
  }
  function follow(e) {
    if (!drag || (!e.clientX && !e.clientY)) return;
    if (drag.card) { const b = root.getBoundingClientRect(); if (!drag.ghost.isConnected) root.append(drag.ghost); drag.ghost.style.left = e.clientX - drag.dx - b.left + 'px'; drag.ghost.style.top = e.clientY - drag.dy - b.top + 'px'; if (e.clientY < drag.top) e.preventDefault(); return; }
    if (drag.item && e.type !== 'dragstart') overWearer(e);
    if (drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; return; }
    if (!drag.from || !cur) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, n = drag.node; n.style.setProperty('--dx', dx + 'px'); n.style.setProperty('--dy', dy + 'px');
    cur.d3?.put(drag.u.id, { at: toGround(drag.from[0] + dx, drag.from[1] + dy), y: 0.12 });
  }
  function release() {
    if (!drag) return; const d = drag; drag = null; root?.classList.remove('is-drag', 'is-card'); if (d.item) TL.itemTip.hide(); setTimeout(() => root?.querySelectorAll('.drop').forEach(n => n.classList.remove('drop'))); d.ghost?.remove(); d.node.classList.remove('held');
    if (d.u) { d.node.style.removeProperty('--dx'); d.node.style.removeProperty('--dy'); cur?.d3?.put(d.u.id, { at: root?.querySelector(`[data-uid="${d.u.id}"]`)?.unit3d?.at || d.u.at }); cur?.d3?.put(d.u.id, null); }
  }
  const mouse = [innerWidth / 2, innerHeight / 2]; addEventListener('pointermove', e => { mouse[0] = e.clientX; mouse[1] = e.clientY; if (drag && !e.buttons) release(); }, { passive: true }); // no pointer moves while something is dragged: a drag whose end was lost is over
  document.addEventListener('dragover', follow); document.addEventListener('dragenter', follow); /* a pointer that comes to rest may send nothing more */ addEventListener('dragend', release); addEventListener('drop', e => { const c = drag?.card, up = c && e.clientY < drag.top; if (c) { e.preventDefault(); e.stopPropagation(); } release(); if (up) c(); }, true); // before the drop redraws the board

  /* Tacticians: the River Sprite for everyone. Right-click sends the player's own one walking, as in the game. */
  const TAC = { me: { at: [1195, 1890], to: null }, op: { at: [2810, 2130] } };
  /* Game units per second, measured in a Set 19 game: 358 (175 stretches of walking), and 1200 while loot lies on the ground, until the last of it is taken */
  const pace = now => orbs.some(o => o.air <= now) ? 1200 : 360;
  const COLORS = ['#e07a2e', '#8f8cff', '#36c5d8', '#e6c93a', '#e45fae', '#49c26b', '#b06be8', '#dd4d43'];
  const plate = t => `<div class="ig-tac ${t.me ? 'me' : 'op'}" data-tac="${t.key || (t.me ? 'me' : 'op')}"><span class="ig-tacpic"><img src="${TL.tactician.face(TL.tactician.use(t.tac))}" alt="" draggable="false"></span><span class="ig-plate"><small>${TL.esc(t.name)}</small><b>${t.level}</b><i><u style="width:${TL.clamp(t.hp, 0, 100)}%;background:${COLORS[(t.color || 0) % 8]}"></u></i></span></div>`;
  function seat(el, at) { /* on the field */ const p = cur.view.at(at[0], 0, at[1]), c = cur.view.crop; el.style.left = p.x / c.w * 100 + '%'; el.style.top = p.y / c.h * 100 + '%'; }
  let walking = 0, trip = null, omened = null; // trip: tacticians on their way through a portal
  // whose: the portal of the one who travels; from the client, or the drawn one while that is not here
  const openGate = (whose, at, ms, way, l = floorLayer(), v = cur.view) => { if (!(l === floorLayer() && cur.d3?.gate?.(TAC[whose].gate || TL.tactician.GATE, at, way, ms))) TL.tactician.portal(l, v, at, ms); };
  const NEAR = [2000, 1610], OP_LAND = [2835, 2560]; // the portal on the player's own half; where the opponent comes down
  const across = () => TL.arena.wide[innerWidth + 'x' + innerHeight + cur.view.crop.w] || cur.field.clientWidth; // asked anew in every frame, the page laid itself out every time
  function lift(k, o) { // a tactician in the air: figure, name and shadow; o: { at, y (hexes), angle }
    const n = root?.querySelector(`[data-tac=${k}]`); if (!n || !cur) return; n.style.visibility = ''; seat(n, o.at); n.style.setProperty('--fly', (o.y * 212 * cur.view.at(o.at[0], 0, o.at[1]).scale / cur.view.crop.w * across()).toFixed(1) + 'px'); cur.d3?.put('tac:' + k, { at: o.at, y: o.y, angle: o.angle });
  }
  function conceal(k) { const n = root?.querySelector(`[data-tac=${k}]`); if (n) n.style.visibility = 'hidden'; cur?.d3?.put('tac:' + k, { at: TAC[k].at, y: -400 }); }
  function walk(now, last = now) {
    const t = TAC.me, el = root?.querySelector('[data-tac=me]'); walking = 0; if (!t.to || t.fly) return;
    const dx = t.to[0] - t.at[0], dz = t.to[1] - t.at[1], left = Math.hypot(dx, dz), step = Math.min(left, (now - last) / 1000 * pace(now)), end = left <= step + 1;
    if (left) t.at = end ? t.to : [t.at[0] + dx / left * step, t.at[1] + dz / left * step];
    if (left > 1) t.angle = Math.atan2(dx, -dz); if (end) t.to = null;
    if (el && cur) { seat(el, t.at); cur.d3?.put('tac:me', { at: t.at, run: !end, angle: t.angle }); }
    touch(); if (!end) walking = requestAnimationFrame(n => walk(n, now));
  }
  /* The other people's tacticians go where their players send them. led: who → (now) → { at, angle, run, go: still on its way } */
  let led = {}, steering = 0;
  function steer(now) {
    steering = 0; if (!cur?.field.isConnected || !root) return; let more = false;
    for (const k in led) {
      const t = TAC[k]; if (!t || t.dead === cur.field) continue; if (t.fly || trip?.hid[k]) { more = true; continue; } const p = led[k](now); if (!p) continue;
      if (Math.hypot(p.at[0] - t.at[0], p.at[1] - t.at[1]) > .5 || t.run !== p.run) { t.at = p.at; t.run = p.run; t.angle = p.angle; const n = root.querySelector(`[data-tac=${k}]`); if (n) seat(n, t.at); cur.d3?.put('tac:' + k, { at: t.at, run: p.run, ...(p.angle == null ? {} : { angle: p.angle }) }); }
      more ||= p.go;
    }
    if (more) steering = requestAnimationFrame(steer);
  }
  const wakeSteer = () => { if (!steering) steering = requestAnimationFrame(steer); };
  /* Loot orbs on the player's field: a click sends the tactician there, reaching one opens it */
  let orbs = [], openOrb = null;
  const orbNode = id => root?.querySelector(`[data-orb="${id}"]`);
  function touch() { orbs.slice().forEach(o => { if (o.air > performance.now() || Math.hypot(o.at[0] - TAC.me.at[0], o.at[1] - TAC.me.at[1]) > 115 || o.stuck) return; const n = orbNode(o.id), got = openOrb?.(o.id); if (!got) { o.stuck = true; setTimeout(() => { o.stuck = false; }, 2500); return; } orbs = orbs.filter(x => x !== o); if (n) burst(n, o.at, got); }); }
  /* The fight is over: a second later every coin still on the ground slides to the tactician, all at once and a little faster all the time (BV1jEC7zKEqk 32.0-32.45 s, about 1300 units a second) */
  let pulling = 0;
  function pull(now) {
    pulling = 0; if (!cur?.field.isConnected || !root) return; const L = orbs.filter(o => o.pull);
    L.forEach(o => { const t = Math.max(0, now - Math.max(o.pull.t, o.air)) / 1000, [x, z] = o.pull.from, dx = TAC.me.at[0] - x, dz = TAC.me.at[1] - z, len = Math.hypot(dx, dz), d = 900 * t + 1100 * t * t; if (d < len - 15) { o.at = [x + dx / len * d, z + dz / len * d]; const n = orbNode(o.id); if (n) seat(n, o.at); return; }
      const n = orbNode(o.id), got = openOrb?.(o.id); orbs = orbs.filter(q => q !== o); if (n && got) burst(n, o.at, got); });
    if (orbs.some(o => o.pull)) pulling = requestAnimationFrame(pull);
  }
  function shove(t, k, to) { const from = t.at.slice(); TL.tactician.leap(from, [TL.clamp(to[0], 1130, 2870), TL.clamp(to[1], 1000, 3000)], { ms: 320, high: .18 }, o => { t.at = o.at; const n = root?.querySelector(`[data-tac=${k}]`); if (n && cur) { seat(n, o.at); cur.d3?.put('tac:' + k, { at: o.at, y: o.y, angle: t.angle }); } }); }
  /* It pops into light. Items fly straight into the inventory, champions stand on the bench at once, gold falls to the ground as coins (layCoins in sim.js) */
  const FLY = 500, GLOW = 1000;
  let fresh = []; // what has just come in: { sel, n (counted from the last one that fits), at (when it is there), keep (it was there before) }
  function take(n) { // a coin under the tactician's feet: a beam of light, and it jumps to them
    const l = fxLayer(); n.remove(); if (!l || !cur) return; const c = document.createElement('div'); c.className = 'orb-coin go'; c.innerHTML = '<b></b><u></u>'; c.style.left = n.style.left; c.style.top = n.style.top; l.append(c);
    const q = cur.view.at(TAC.me.at[0], 60, TAC.me.at[1]), v = cur.view.crop; c.firstChild.animate([{}, { transform: `translate(${(q.x / v.w * 100 - parseFloat(n.style.left)) * l.clientWidth / 100}px,${(q.y / v.h * 100 - parseFloat(n.style.top)) * l.clientHeight / 100}px) scale(.45)`, opacity: .2 }], { duration: 300, delay: 90, easing: 'ease-in', fill: 'forwards' }); setTimeout(() => c.remove(), 520);
  }
  function burst(n, at, got) {
    if (got[0]?.[0] === 'gold') return take(n);
    n.remove(); const b = document.createElement('div'); b.className = 'orb-pop'; b.innerHTML = '<i></i>' + '<s></s>'.repeat(7); const l = fxLayer(); if (!l) return; l.append(b); seat(b, at); setTimeout(() => b.remove(), 1000);
    const r = b.getBoundingClientRect(), now = performance.now(), nth = {}; let k = 0;
    got.forEach(([kind, v, had]) => {
      if (kind === 'unit') return fresh.push({ sel: `#sBench [data-uid="${v}"]`, n: 0, at: now, unit: true });
      const sel = kind === 'item' ? `.hud-inv [data-item="${v}"]` : `.hud-inv [data-cons="${v}"]`, f = { sel, n: 0, at: now + FLY + k * 90, keep: had }; fresh.push(f); if (kind === 'item') fresh.forEach(x => { if (x !== f && x.sel === sel) x.n++; });
      flyIn(f, r, kind === 'item' ? TL.ui.item(v) : `<img src="${(window.TFT_CONSUMABLE_ASSETS || {})[v] || ''}" alt="">`, k++ * 90);
    });
  }
  /* An item goes on: a yellow burst, light at the feet, and the figure keeps a golden outline for a second */
  let worn = []; const WORN = 1050;
  function shine() { // again after every redraw, where it was
    const now = performance.now(); worn = worn.filter(w => now < w.at + WORN); worn.forEach(w => { const n = w.node?.() || root?.querySelector(`#sBoard [data-uid="${w.uid}"],#sBench [data-uid="${w.uid}"]`); if (!n || n.querySelector('.eq-pop')) return; const p = document.createElement('span'); p.className = 'eq-pop'; p.style.setProperty('--t', w.at - now + 'ms'); p.innerHTML = '<u></u><i></i>' + '<s></s>'.repeat(9); n.append(p); setTimeout(() => p.remove(), w.at + WORN - now); });
  }
  /* A champion from the carousel comes down on the bench and its item goes over to the inventory. wait: until the player is back on the own field */
  function receive(uid, item, wait) {
    const now = performance.now(), f = { sel: `.hud-inv [data-item="${item}"]`, n: 0, at: now + (wait ? wait + FLY : 0) }; fresh.push({ sel: `#sBench [data-uid="${uid}"]`, n: 0, at: now + wait, unit: true }, f); if (!wait) return;
    setTimeout(() => { const n = root?.querySelector(`#sBench [data-uid="${uid}"],#sBoard [data-uid="${uid}"]`) || root?.querySelector('#sBench .slot'), r = n?.getBoundingClientRect(); if (r?.width) flyIn(f, { left: r.left + r.width / 2, top: r.top, width: r.width, height: r.height }, TL.ui.item(item), 0); }, wait);
  }
  const freshNode = f => { const l = root ? [...root.querySelectorAll(f.sel)] : []; return l[l.length - 1 - f.n]; };
  function flyIn(f, r, pic, wait) { // from the orb to its place in the inventory
    setTimeout(() => {
      const to = freshNode(f)?.getBoundingClientRect(); if (!to?.width) return; const e = document.createElement('div'); e.className = 'orb-fly'; e.innerHTML = pic; e.style.cssText = `width:${to.width}px;height:${to.height}px`; (document.fullscreenElement || document.body).append(e);
      const w = to.width / 2, T = (x, y, z) => `translate(${x - w}px,${y - w}px) scale(${z})`;
      e.animate([{ transform: T(r.left, r.top, .5), opacity: 0 }, { transform: T(r.left + (to.left + w - r.left) * .12, r.top + (to.top + w - r.top) * .12 + w, .8), opacity: 1, offset: .15 }, { transform: T(to.left + w, to.top + w, 1), opacity: 1 }], { duration: Math.max(60, f.at - performance.now()), easing: 'cubic-bezier(.4,.1,.7,.9)', fill: 'both' }).finished.catch(() => {}).then(() => setTimeout(() => e.remove(), 70)); // until the picture below is painted
    }, wait + 20); // the inventory has been drawn by then
  }
  function arrivals() { // after every redraw: a place stays empty until its item is there, then its frame lights up for a second
    const now = performance.now(); fresh = fresh.filter(f => now < f.at + GLOW); const marked = new Set(fresh.map(freshNode)); root?.querySelectorAll('.item-in,.unit-in').forEach(n => { if (!marked.has(n) || n._fresh && !fresh.includes(n._fresh)) { n.classList.remove('item-in', 'item-wait', 'unit-in'); n.style.removeProperty('--in'); n._fresh = null; } });
    fresh.forEach(f => { const n = freshNode(f); if (!n || n._fresh === f) return; n._fresh = f; if (f.unit) n.classList.add('unit-in'); else { n.classList.add('item-in'); if (!f.keep) n.classList.add('item-wait'); } n.style.setProperty('--in', (f.at - now).toFixed(0) + 'ms'); });
  }
  function floorLayer() { const host = cur?.field; if (!host) return null; let l = host.querySelector(':scope > .ar-floorfx'); if (!l) { l = document.createElement('div'); l.className = 'ar-floorfx'; const at = host.querySelector(':scope > .ar-grid'); at ? at.after(l) : host.prepend(l); } return l; } // lies on the ground: everyone stands on top of it
  /* Where champions stand that the bench had no place for: the client's own outline of a hex (T_Hex_Crisp; it fills .595 of the picture's width), red, flat on the ground */
  const HEXPIC = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/vfx_shared/content/textures/rings/t_hex_crisp.png';
  function reds() {
    const l = cur?.field.querySelector(':scope>.ar-floor'); if (!l) return; const key = full.join('|'); if ((l.dataset.full || '') === key) return; l.dataset.full = key; l.querySelectorAll('.ig-redhex').forEach(n => n.remove());
    const R = 212 / .595 / 2; full.forEach(([x, z]) => { const i = document.createElement('i'); i.className = 'ig-redhex'; i.style.setProperty('--pic', `url(${HEXPIC})`); i.style.transform = TL.arena.matrix([[0, 0], [256, 0], [256, 256], [0, 256]], [[-R, R], [R, R], [R, -R], [-R, -R]].map(([a, b]) => { const p = cur.view.at(x + a, 0, z + b); return [p.x, p.y]; })); l.append(i); });
  }
  function fxLayer() { const host = cur?.field; if (!host) return null; let l = host.querySelector('.ar-orbfx'); if (!l) { l = document.createElement('div'); l.className = 'ar-orbfx'; host.append(l); } return l; } // on the field itself, so a redraw does not cut it short
  function goTo(at) { TAC.me.to = [TL.clamp(at[0], 1010, 2990), TL.clamp(at[1], 1000, 3000)]; mark(root.querySelector('.ig-tacs'), m => seat(m, TAC.me.to)); if (!walking) walk(performance.now()); TL.tacMoved?.(); }
  function mark(into, place) { const m = document.createElement('i'); m.className = 'ig-go2'; m.innerHTML = '<b></b><b></b><b></b>'; into.append(m); place(m); setTimeout(() => m.remove(), 450); } // where the player was sent
  let lookAt = null; // during a fight: opens the window of the fighter under the pointer
  function onRightClick(e) {
    const el = e.target.closest?.('.ig'); if (!el || el !== root || e.target.closest('.hud-dock,.hud-lobby,.hud-traits,.hud-inv,.hud-tools,.hud-top,.ib-mixer,.ig-sel,.modal,.tft-tools,.ig-overlay>*,[class*=choice]')) return;
    if (root.querySelector('.cc')) { e.preventDefault(); e.stopPropagation(); if (e.target.closest('.cc-u:not(.gone)')) return; /* a unit is no destination: only the ground is */ return TL.concert.go(e.clientX, e.clientY); }
    const unit = e.target.closest('.hex.occ[data-uid]:not(.ig-obj),.slot.occ[data-uid]:not(.ig-anvil,.ig-meep)');
    if (unit) { e.preventDefault(); e.stopPropagation(); return unit.click(); } // the right button looks at a champion (a click without a pointer, see below) ...
    if (lookAt?.(e)) { e.preventDefault(); return e.stopPropagation(); }
    if (!cur?.field.isConnected || !root.querySelector('[data-tac=me]')) return; // ... and sends the tactician over the ground
    e.preventDefault(); e.stopPropagation(); const [x, z] = toGround(e.clientX, e.clientY); goTo([x, z]);
  }
  document.addEventListener('contextmenu', onRightClick, true);
  /* The left button only picks up and drags; pressed on a champion or anywhere on the field it closes the open window. A finger has one "button": there a tap still looks and walks */
  document.addEventListener('click', e => {
    if (e.pointerType !== 'mouse' || !root?.contains(e.target) || !e.target.closest('.ig .hex.occ,.ig .slot.occ,.ig [data-orb]') || e.target.closest('.hud-dock,.hud-inv,.modal')) return;
    e.stopPropagation(); TL.ingame.away?.();
  }, true);
  // The browser's own little tooltips do not belong on the field; what they said stays readable for screen readers
  document.addEventListener('pointerover', e => { for (let n = e.target.closest?.('.ig [title]'); n; n = n.parentElement?.closest('.ig [title]')) { if (!n.getAttribute('aria-label')) n.setAttribute('aria-label', n.title); n.removeAttribute('title'); } }, true);

  function fly(n, o, now) { // out of the monster in an arc; the light beam a second after it has landed
    const age = o.air ? now - (o.air - (o.fl || 550)) : 9999; if (age > 1350 + (o.fl || 550)) return; n.classList.toggle('far', !!o.fl); const a = cur.view.at(o.from[0], 60, o.from[1]), b = cur.view.at(o.at[0], 60, o.at[1]), k = cur.field.clientWidth / cur.view.crop.w;
    n.classList.add('new'); n.style.setProperty('--age', -age + 'ms'); n.style.setProperty('--fx', (a.x - b.x) * k + 'px'); n.style.setProperty('--fy', (a.y - b.y) * k + 'px');
  }

  TL.ingame = { ART: [HEXPIC], forged,
    portrait,
    /* Adopt the freshly rendered .ig element. flipped() runs when the window switches between landscape and portrait. */
    attach(el, flipped) { root = el; onFlip = flipped; fit(); watch.disconnect(); watch.observe(el); },
    isPortrait: () => !!root?.classList.contains('ig-port'),
    /* Arena without a fight. live: a battle is on screen, so its own stage draws the 3D units. */
    home(el, live, look = TL.arena.worn) { // look: whose arena, and by day or by night
      const near = !!root?.classList.contains('ig-port');
      if (!home.field || home.near !== near) {
        home.d3?.stop(); home.near = near; home.view = TL.arena.view(near, undefined, look);
        const f = home.field = document.createElement('div'); f.className = 'ar-field'; f.innerHTML = home.view.hexes(); home.view.paint(f, true);
        home.d3 = TL.battle3d.attach(f, home.view, null, {}, null);
      }
      if (home.field.parentNode !== el) el.prepend(home.field); home.view.dress?.(look); if (live) home.d3.stop();
      return home;
    },
    closeHome(reset) { home.d3?.stop(); if (reset) home.field = null; }, // reset: build it again (3D switched on or off)
    /* 28 hexes of one player. flip: shown as the opponent on the far side */
    board(el, units, view, opts = {}) {
      const at = pos => opts.flip ? [3 - Math.floor(pos / 7), 6 - pos % 7] : [4 + Math.floor(pos / 7), pos % 7];
      TL.morph(el, Array.from({ length: 28 }, (_, pos) => {
        const u = units.find(x => x.pos === pos), [r, c] = at(pos), o = !u && (opts.objects || []).find(x => x.pos === pos);
        if (o) return `<button type="button" class="hex occ ig-obj ${o.kind}" style="${view.style(r, c)};z-index:${10 + r * 2}" data-pos="${pos}" data-uid="${o.id}" draggable="true" title="${TL.esc(o.name)}" data-sell="${TL.esc(o.name)}" aria-label="${TL.esc(o.name)}"><span class="ig-hit"></span>${TL.img.thing(o)}${o.hp ? TL.ui.unitBar({ star: o.star || 0, maxHp: o.hp, hasMana: false, items: [] }) : ''}</button>`;
        return `<button type="button" class="hex ${u ? 'occ cost-' + TL.data.champ(u.champ)?.cost : 'empty'} ${u && opts.selected === u.id ? 'sel' : ''}" style="${view.style(r, c)};z-index:${10 + r * 2}" data-pos="${pos}" ${attrs(u, opts) || `aria-label="${Math.floor(pos / 7) + 1}행 ${pos % 7 + 1}열"`}>${u ? body(u) : '<span class="ig-hit"></span>'}</button>`;
      }).join(''));
      TL.board.wire(el, { ...opts, onDrag });
      return [...units, ...(opts.objects || [])].map(u => hold({ id: u.id, champ: u.champ, monster: u.kind && !u.champ, name: u.name, star: u.star || 1, bias: u.bias, side: opts.flip ? 'E' : 'P', at: view.centre(...at(u.pos)), node: el.querySelector(`[data-uid="${u.id}"]`) }));
    },
    bench(el, bench, view, opts = {}) {
      const anvil = i => (opts.anvils || []).find(a => a.slot === i), OPEN = { component: '조합 아이템이 든 무기고 개방', completed: '완성 아이템이 든 무기고 개방', artifact: '유물이 든 무기고 개방' };
      const over = (opts.extra || []).filter(u => u.stand || u.pos >= 0), hex = u => opts.flip ? [3 - Math.floor(u.pos / 7), 6 - u.pos % 7] : [4 + Math.floor(u.pos / 7), u.pos % 7]; // no place on the bench: on the board's left side
      const free = opts.meeps ? bench.map((u, i) => u || anvil(i) ? -1 : i).filter(i => i >= 0).pop() ?? -1 : -1; // Bard's meeps share one free place; on a full bench they wait
      TL.morph(el, bench.map((u, i) => !u && anvil(i) ? `<div class="slot occ ig-anvil" style="${view.box(view.bench(i, opts.flip), 187)};z-index:${opts.flip ? 5 : 26}" data-slot="${i}" data-uid="${anvil(i).id}" data-sell="${OPEN[anvil(i).kind]}" data-tip="anvil:${anvil(i).kind}" aria-label="${anvil(i).name}" draggable="true" tabindex="0"><span class="ig-hit"></span><span class="ar-mon">모루</span></div>` : i === free ? `<div class="slot occ ig-meep ${opts.selected === 'meep' ? 'sel' : ''}" style="${view.box(view.bench(i), 187)};z-index:26" data-slot="${i}" data-uid="meep" data-sell="정령 ${opts.meeps}마리: XP ${opts.meeps}에 판매" title="정령 ${opts.meeps}마리 · 판매하면 XP ${opts.meeps}" draggable="true" tabindex="0"><span class="ig-hit"></span><b>${opts.meeps}</b></div>` : `<div class="slot ${u ? 'occ cost-' + TL.data.champ(u.champ)?.cost : ''} ${u && opts.selected === u.id ? 'sel' : ''}" style="${view.box(view.bench(i, opts.flip), 187)};z-index:${opts.flip ? 5 : 26}" data-slot="${i}" ${attrs(u, opts)} tabindex="0">${u ? body(u) : '<span class="ig-hit"></span>'}</div>`).join('') + over.map((u, i) => `<div class="slot occ cost-${TL.data.champ(u.champ)?.cost} ig-spare ${opts.selected === u.id ? 'sel' : ''}" style="${u.stand ? view.box(view.aside(opts.flip)) : view.style(...hex(u))};z-index:${u.stand ? opts.flip ? 5 : 24 : 10 + hex(u)[0] * 2}" data-slot="x${i}" ${attrs(u, opts)} tabindex="0">${body(u)}</div>`).join(''));
      full = over.filter(u => !u.stand).map(u => view.centre(...hex(u)));
      TL.board.wireBench(el, { ...opts, onDrag });
      return [...(opts.anvils || []).map(a => hold({ id: a.id, monster: true, name: a.name, star: 1, side: opts.flip ? 'E' : 'P', at: view.bench(a.slot, opts.flip), node: el.querySelector(`[data-uid="${a.id}"]`) })), ...(free >= 0 ? [hold({ id: 'meep', monster: true, name: '정령', star: 1, side: 'P', at: view.bench(free), node: el.querySelector('.ig-meep') })] : []), ...bench.map((u, i) => u && hold({ bias: u.bias, id: u.id ?? 'b' + i, champ: u.champ, star: u.star, grow: u.champ === 'baron-nashor' ? .9 : 1 /* BenchPercentScaleDecrease */, side: opts.flip ? 'E' : 'P', at: view.bench(i, opts.flip), node: el.querySelector(`[data-slot="${i}"]`) })), ...over.map((u, i) => hold({ bias: u.bias, id: u.id ?? 'x' + i, champ: u.champ, star: u.star, side: opts.flip ? 'E' : 'P', at: u.stand ? view.aside(opts.flip) : view.centre(...hex(u)), node: el.querySelector(`[data-slot="x${i}"]`) }))].filter(Boolean);
    },
    /* Monsters of a PvE round, waiting on the enemy half while the player gets ready */
    monsters(el, list, view) {
      el.insertAdjacentHTML('beforeend', list.map((m, i) => { const [r, c] = [3 - Math.floor(m.pos / 7), 6 - m.pos % 7]; return `<div class="ig-mon ar-u en" data-mon="${i}" style="${view.style(r, c)};z-index:${2 + r}" title="${TL.esc(m.monster.name)}"><span class="ar-mon">${TL.esc(m.monster.name.slice(0, 2))}</span>${TL.ui.unitBar({ star: 0, maxHp: m.monster.hp, hasMana: false, items: [] })}</div>`; }).join(''));
      return list.map((m, i) => ({ id: 'mon' + i, monster: true, name: m.monster.name, star: 1, side: 'E', at: view.centre(3 - Math.floor(m.pos / 7), 6 - m.pos % 7), node: el.querySelector(`[data-mon="${i}"]`) }));
    },
    onItemDrag, receive,
    ring(id) { // light at the feet of the chosen champion: on the ground, under the figure
      reds(); const l = floorLayer(); if (!l) return; l.querySelector('.ig-ring')?.remove(); const n = id && root.querySelector(`#sBoard [data-uid="${id}"],#sBench [data-uid="${id}"]`), a = n?.getBoundingClientRect(); if (!a?.width) return; const b = l.getBoundingClientRect(); if (!b.width) return;
      const r = document.createElement('i'); r.className = 'ig-ring'; r.style.cssText = `left:${(a.x - b.x) / b.width * 100}%;top:${(a.y - b.y) / b.height * 100}%;width:${a.width / b.width * 100}%;height:${a.height / b.height * 100}%`; l.append(r);
    },
    orbs(list, open) {
      arrivals(); shine(); openOrb = open; const now = performance.now(), air = Object.fromEntries(orbs.map(o => [o.id, o])); orbs = list.map(o => ({ ...o, ...(air[o.id]?.pull ? { at: air[o.id].at, pull: air[o.id].pull } : {}), air: air[o.id]?.air || 0, fl: air[o.id]?.fl, from: air[o.id]?.from, stuck: air[o.id]?.stuck })); const el = root.querySelector('.ig-orbs'); if (!el || !cur) return;
      [...el.children].forEach(n => { if (!orbs.some(o => o.id === n.dataset.orb)) n.remove(); });
      orbs.forEach(o => { let n = orbNode(o.id); if (n) return seat(n, o.at); el.insertAdjacentHTML('beforeend', TL.orbs.html(o)); n = el.lastElementChild; seat(n, o.at); fly(n, o, now); }); if (orbs.length && !walking) touch();
      el.onclick = e => { const o = orbs.find(x => x.id === e.target.closest('[data-orb]')?.dataset.orb); if (o) goTo(o.at); };
    },
    orbDrop(o, from, fl) { const now = performance.now(), x = { ...o, from, fl, air: now + (fl || 550) }; /* fl: how long it is in the air */ orbs.push(x); const el = root?.querySelector('.ig-orbs'); if (!el || !cur || !document.querySelector('.ig:not(.ig-scout)')) return; el.insertAdjacentHTML('beforeend', TL.orbs.html(o)); const n = orbNode(o.id); seat(n, o.at); fly(n, x, now); setTimeout(() => { if (!walking) touch(); }, (fl || 550) + 50); },
    /* The record player pays out (Set 19 game, December 2026): it bursts in orange light with the mark of the trait flying off all round, then violet light and rays; gold and orbs come out of it */
    sweep() { const t = performance.now(); orbs.forEach(o => { if (o.k === 'coin') o.pull ||= { t, from: o.at.slice() }; }); if (!pulling && orbs.some(o => o.pull)) pulling = requestAnimationFrame(pull); },
    /* Gold comes in for a fight won or a champion sold (the player's own Set 19 game, 410 s): yellow light and sparks at the feet, one large coin and six small ones rise behind the tactician. The client's own pictures */
    goldUp() {
      const l = fxLayer(); if (!l || !cur) return; const b = document.createElement('div'); b.className = 'gold-up'; b.innerHTML = '<i></i>' + [[-40, 10, 0], [-22, -34, 60], [-8, 22, 30], [20, 14, 90], [34, -20, 50], [6, -44, 120]].map(([x, y, w]) => `<s style="--x:${x};--y:${y};--w:${w}ms"></s>`).join('') + [[-44, -138, 60, 1], [-27, -118, 110, .8], [-12, -150, 170, 1.1], [18, -128, 90, .9], [33, -146, 30, 1], [45, -112, 140, .85]].map(([x, y, w, k]) => `<em style="--x:${x};--y:${y};--w:${w}ms;--k:${k}"></em>`).join('') + '<b></b>';
      l.append(b); seat(b, TAC.me.at); setTimeout(() => b.remove(), 1250);
    },
    cashout(at) { const l = fxLayer(); if (!l || !cur) return; const b = document.createElement('div'); b.className = 'td-out'; b.innerHTML = '<i></i><u></u>' + Array.from({ length: 14 }, (_, k) => `<s style="--a:${k / 14 * 360 + (k * 37) % 19}deg;--r:${70 + (k * 53) % 60};--w:${16 + (k * 29) % 14}"></s>`).join('') + '<b></b><b></b><b></b><b></b>'; l.append(b); seat(b, at); setTimeout(() => b.remove(), 1500); },
    /* The player's own fighters take items: dropped on them. Closest one under the pointer. */
    /* Items taken off a champion fly together into the inventory. box: where the champion stood */
    takeOff(box, ids) { const now = performance.now(), r = { left: box.left + box.width / 2, top: box.top + box.height * .3 }; ids.forEach((v, k) => { const sel = `.hud-inv [data-item="${v}"]`, f = { sel, n: 0, at: now + 380 + k * 25 }; fresh.push(f); fresh.forEach(x => { if (x !== f && x.sel === sel) x.n++; }); flyIn(f, r, TL.ui.item(v), k * 25); }); arrivals(); },
    onCardDrag, dragging: () => drag && (drag.card ? 'card' : drag.item ? 'item' : 'unit'),
    wearer(f) { wearer = f; },
    /* fight: { id, player } when the champion is fighting */
    wear(uid, fight) { worn = worn.filter(w => w.uid !== uid); worn.push({ uid, at: performance.now(), node: fight && (() => fight.player()?.nodes[fight.id]) }); shine(); (fight ? fight.player() : cur?.d3)?.glow?.(fight ? fight.id : uid, !!fight); },
    fighters(nodes, units, onDrop, onLook) {
      const el = root, near = (e, all) => { let best = null, bd = 70 * (parseFloat(getComputedStyle(el).getPropertyValue('--u')) || 1) * 1.2; units.forEach(u => { const n = nodes?.[u.id]; if (!all && (u.side !== 'P' || !u.champ || u.clone) || !n || n.style.visibility === 'hidden' || n.classList.contains('dead')) return; const b = n.getBoundingClientRect(), y = e.clientY - b.y, d = Math.hypot(e.clientX - b.x - b.width / 2, y - TL.clamp(y, b.height * -.3, b.height * .7)); // anywhere from its bars to its feet
        if (d < bd) { bd = d; best = u; } }); return best; };
      const skip = e => e.target.closest('.hud-dock,.hud-lobby,.hud-traits,.hud-inv,.hud-tools,.ib-mixer,.ig-sel,.modal,.tft-tools,.slot.occ,.orb');
      wearer = (uid, e) => onDrop(null, uid ? null : skip(e) ? null : near(e), uid);
      el.onclick = e => { if (!skip(e) && !e.target.closest('button,.hud-arm,.uh')) onLook?.(e.pointerType === 'mouse' ? null : near(e, true)?.id); };
      lookAt = e => { if (!root.contains(el) || !Object.values(nodes || {})[0]?.isConnected || skip(e)) return false; const u = near(e, true); if (u) onLook?.(u.id); return !!u; };
      el.ondragover = e => { if (!skip(e)) e.preventDefault(); };
      el.ondrop = e => { if (skip(e) || e.defaultPrevented) return; let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return; } const u = near(e); if (u) { e.preventDefault(); onDrop(d, u); } };
    },
    /* d3: whatever draws the units outside the fight. me / op: { name, level, hp, color } */
    /* others: further tacticians on this field, { key, … }; at: where one stands if nobody says otherwise; led: see steer() */
    tacticians(d3, view, field, me, op, others = [], follow = {}) {
      if (trip && !trip.back && trip.field && trip.field !== field) { if (trip.away) TAC.me.at = [1165, 1600]; trip = null; TAC.me.fly = TAC.op.fly = false; } // looked elsewhere in the middle of the journey
      cur = { d3, view, field }; led = follow; const el = root.querySelector('.ig-tacs'), keyed = [me && { ...me, me: true, key: 'me' }, op && { ...op, key: 'op' }, ...others].filter(Boolean);
      keyed.forEach(t => { const T = TAC[t.key] ||= {}, p = led[t.key]?.(performance.now()); if (p && !T.fly && !trip?.hid[t.key]) { T.at = p.at; T.angle = p.angle; } else if (t.at && (T.of !== t.name || T.on !== field)) T.at = t.at.slice(); T.of = t.name; T.on = field; T.at ||= [1165, 1600]; T.run = undefined; });
      if (Object.keys(led).length) wakeSteer(); const list = keyed.filter(t => TAC[t.key].dead !== field); /* who fell here is gone */ TL.morph(el, list.map(plate).join(''));
      return list.map(t => { const k = t.key, n = el.querySelector(`[data-tac=${k}]`); seat(n, TAC[k].at); if (trip?.hid[k]) n.style.visibility = 'hidden'; TAC[k].tac = TL.tactician.use(t.tac); TAC[k].boom = TL.tactician.blast(TAC[k].tac, t.me ? TL.tactician.worn() : t.boom); if (TAC[k].boom?.[0] === 'b' && t.level >= 7) TAC[k].boom += '+'; TAC[k].gate = (t.me ? TL.tactician.wornGate() : TL.tactician.gateOf(t.gate)) || TL.tactician.GATE; if (/^(me|op)$/.test(k)) { if (TAC[k].boom && (k === 'op' || op)) TL.battle3d.readyBoom(TAC[k].boom); TL.battle3d.readyGate(TAC[k].gate); } return { id: 'tac:' + k, tactician: true, tac: t.tac, star: 1, side: t.me ? 'P' : 'E', at: TAC[k].at, node: n, grow: t.grow || 1 }; });
    },
    plate, mark, TAC, wakeSteer, openGate, pace: () => pace(performance.now()), onTrip: () => !!(TAC.me.fly || trip && Object.values(trip.hid).some(Boolean)),
    act(who, name, o) { const t = TAC[who]; if (t?.fly || t?.to && !o?.force) { if (!o?.force) return; } cur?.d3?.act('tac:' + who, name, o); },
    /* Between planning and the fight. The swirl of the last seconds of planning; away: it opens before the player leaves. */
    omen(away) {
      if (!cur?.field.isConnected || omened?.isConnected) return; const G = cur.view.arena.portal, T = TL.tactician, l = floorLayer(), v = cur.view; omened = T.swirl(l, v, G.at, away ? 1500 : 6000);
      if (away) setTimeout(() => { if (l.isConnected) openGate('me', G.at, 6000, 'depart', l, v); }, 1500);
    },
    /* At home the opponent comes out of the portal on the far side. Away the player leaps out of sight, and after black comes out of a portal on their own half of the opponent's field. */
    travel(away) {
      const T = TL.tactician, G = cur?.view.arena.portal; if (!cur || !G) return; const field = cur.field, view = cur.view, me = TAC.me, op = TAC.op, t = trip = { hid: {}, away, field }, at = (ms, f) => setTimeout(() => { if (trip === t && field.isConnected && cur?.field === field && root) f(); }, ms);
      const keep = () => { if (trip !== t || !field.isConnected || cur?.field !== field) return; for (const k in t.hid) if (t.hid[k]) conceal(k); requestAnimationFrame(keep); }; omened = null; me.to = null;
      const out = (k, from, land, face) => { const w = TAC[k]; t.hid[k] = false; w.fly = true; cur.d3?.act('tac:' + k, T.who(w.tac).land, { fit: 1.25 }); T.leap(from, land, { ms: 1000, high: 1.7 }, o => { if (!cur || cur.field !== field) { w.fly = false; return; } w.at = o.at; lift(k, o); if (o.done) { w.fly = false; w.angle = face; lift(k, { at: o.at, y: 0, angle: face }); if (k === 'me' && me.to && !walking) walk(performance.now()); } }); };
      if (!away) {
        op.at = OP_LAND.slice(); t.hid.op = true; T.swirl(floorLayer(), view, G.at, 2100); at(2100, () => openGate('op', G.at, 2600, 'arrive')); at(2380, () => out('op', G.at, OP_LAND, -.4)); keep(); return;
      }
      op.at = [2300, 2690]; t.hid.op = true; openGate('me', G.at, 1750, 'depart'); me.fly = true;
      at(750, () => { const a = me.at.slice(), n = document.createElement('i'); n.className = 'tac-trail'; fxLayer().append(n); seat(n, a); setTimeout(() => n.remove(), 700); cur.d3?.act('tac:me', T.who(me.tac).leap, { fit: .7 }); T.leap(a, [a[0] + 1, a[1]], { ms: 760, high: 8 }, o => { if (t.gone || trip !== t || !cur) return; if (o.y > 7.6) { t.gone = t.hid.me = true; } else lift('me', o); }); });
      const dark = document.createElement('i'); dark.className = 'tac-dark trip'; at(1050, () => root.append(dark)); setTimeout(() => dark.remove(), 2300);
      at(1880, () => { t.hid.op = false; lift('op', { at: op.at, y: 0, angle: -.4 }); const n = root.querySelector('[data-tac=op]'); if (n) n.style.visibility = ''; me.at = NEAR.slice(); });
      at(2250, () => openGate('me', NEAR, 2450, 'arrive')); at(2550, () => out('me', NEAR, [1165, 1600], .5)); keep();
    },
    /* The end of a fight on another field: back through a portal; arrive() shows the other side of it */
    goBack(ms = 1500) {
      const T = TL.tactician, me = TAC.me; if (!cur?.field.isConnected || trip?.back) return; const t = trip = { hid: {}, back: true }, field = cur.field; me.to = null; me.fly = true; openGate('me', NEAR, ms + 400, 'depart');
      setTimeout(() => { if (trip !== t || !field.isConnected) return; cur.d3?.act('tac:me', T.who(me.tac).leap, { fit: .8 }); T.leap(me.at.slice(), NEAR, { ms: 700, high: 1.5 }, o => { if (!cur || cur.field !== field) return; lift('me', o); if (o.done) conceal('me'); }); }, 350);
      setTimeout(() => { if (trip === t && field.isConnected) { const d = document.createElement('i'); d.className = 'tac-dark in'; root.append(d); setTimeout(() => d.remove(), 900); } }, ms - 350); setTimeout(() => { me.fly = false; }, ms + 200);
    },
    /* Back from the stage: out of black, a portal opens on the far side, the player's tactician flies out of it and lands on the stone by the bench */
    arrive(lit, crash) { // lit: straight after the arena's opening, not out of black; crash: it has come down with the meteor and gets up there in so many seconds, no portal
      trip = null; TAC.op.at = [2810, 2130];
      const T = TL.tactician, me = TAC.me, G = cur?.view.arena.portal; if (!cur || !G) return; const field = cur.field; if (!lit) { const dark = document.createElement('i'); dark.className = 'tac-dark'; root.append(dark); setTimeout(() => dark.remove(), 700); }
      me.to = null; me.fly = true; me.at = G.at.slice(); const el = () => root?.querySelector('[data-tac=me]'), hide = h => { const n = el(); if (n) n.style.visibility = h ? 'hidden' : ''; }; hide(true); cur.d3?.put('tac:me', { at: me.at, y: -400 });
      if (crash) { me.at = G.land.slice(); cur.d3?.put('tac:me', { at: me.at, y: -400 }); return void setTimeout(() => { if (!cur?.field.isConnected) return; const n = el(); hide(false); me.fly = false; me.angle = 2.6; cur.d3?.put('tac:me', { at: me.at, y: 0, angle: me.angle }); cur.d3?.act('tac:me', T.who(me.tac).land, { fit: 1.25 }); if (n) seat(n, me.at); touch(); if (me.to && !walking) walk(performance.now()); }, crash * 1000); }
      setTimeout(() => cur?.field.isConnected && openGate('me', G.at, 2650, 'arrive'), 420);
      root.classList.add('arriving'); setTimeout(() => root?.classList.remove('arriving'), 3200);
      setTimeout(() => { if (cur?.field.isConnected) cur.d3?.act('tac:me', T.who(me.tac).land, { fit: 1.25 }); T.leap(G.at, G.land, { ms: 1050, high: 1.5 }, o => { me.at = o.at; me.angle = o.angle; const n = el(); hide(false); if (n && cur) { seat(n, o.at); n.style.setProperty('--fly', (o.y * 212 * cur.view.at(o.at[0], 0, o.at[1]).scale / cur.view.crop.w * across()).toFixed(1) + 'px'); cur.d3?.put('tac:me', { at: o.at, y: o.y, angle: o.angle }); } if (o.done) { me.fly = false; me.angle = 2.6; cur?.d3?.put('tac:me', { at: o.at, angle: me.angle }); touch(); if (me.to && !walking) walk(performance.now()); } }); }, 720);
    },
    /* The winner's boom. won: by the player; units: [[x, z]] that still stand; stage: damage of the stage; onHit(total) */
    boom(won, units, stage, onHit, dies, near = 'me') { // near: whose tactician is on the near side; dies: the Health the loser has left, if this ends it; 0 otherwise
      if (!cur) return; let down = false; const T = TL.tactician, [a, b] = won ? [TAC[near], TAC.op] : [TAC.op, TAC[near]], w = T.who(a.tac), l = T.who(b.tac), A = won ? near : 'op', Z = won ? 'op' : near, d3 = cur.d3; if (!won && near === 'me') { TAC.me.to = null; TAC.me.fly = true; setTimeout(() => { TAC.me.fly = false; if (TAC.me.to && !walking) walk(performance.now()); }, 2300); } // hit: it cannot walk for a moment
      const turn = (t, k, o) => { t.angle = Math.atan2(o.at[0] - t.at[0], -(o.at[1] - t.at[1])); d3?.put('tac:' + k, { at: t.at, angle: t.angle }); }; turn(a, A, b); turn(b, Z, a); const strike = () => T.boom({ own: a.boom && d3?.boom ? x => d3.boom(a.boom, x) : null, hurt: () => { if (!down) d3?.act('tac:' + Z, l.hurt); }, field: cur.field, view: cur.view, from: a.at, to: () => b.at, units, stage, boom: w.boom, shoot: () => d3?.act('tac:' + A, w.shoot), onHit: (n, last) => { if (!down) { down = !!dies && (last || n >= dies); if (down) { const f = cur?.field; setTimeout(() => { b.dead = f; if (cur?.field === f) conceal(Z); }, 1900); } // it falls, then it is gone
        d3?.act('tac:' + Z, down ? l.death : l.hurt, down ? { stay: true } : undefined); } /* it falls with the hit that takes the last Health */ if (last && !dies) { const dx = b.at[0] - a.at[0], dz = b.at[1] - a.at[1], far = Math.hypot(dx, dz) || 1; shove(b, Z, [b.at[0] + dx / far * 80, b.at[1] + dz / far * 80]); } onHit?.(n, last); } });
      /* The last Health taken by a tactician with a finisher of its own: its scene instead of the blows; the loser is not seen again (footage: 56-65 s of the Dragonmancer Ashe film) */
      if (!dies || !TL.finisher?.has(a.tac)) return void strike(); const f = cur.field, host = () => root; // drawn anew while the scene is loaded
      TL.finisher.play(String(a.tac), String(b.tac), host, { gone: () => { b.dead = f; if (cur?.field === f) conceal(Z); }, end: () => { if (cur?.field === f) onHit?.(Math.max(dies, units.length + stage), true); } }).then(ok => { if (!ok && cur?.field === f) strike(); });
    },
    /* The fight begins: whatever unit is still in the player's hand goes back to where it stood */
    letGo() { if (drag?.u) { release(); } },
    /* One treasure over its stone cup per 10 gold (at most 5): the client's own model, drawn for each cup with the game camera.
       Corner of each picture on the 1920×1080 screen: mine from the bottom up, the opponent's from the top down. */
    canEmote: () => !!(cur && root?.isConnected || TL.concert.me),
    emoteWheel() { const b = root.getBoundingClientRect(); TL.tactician.emotes(root, [TL.clamp(mouse[0] - b.left, 130, b.width - 130), TL.clamp(mouse[1] - b.top, 110, b.height - 110)], name => { if (TL.concert.me) TL.concert.act(name); else { TAC.me.to = null; TL.tacMoved?.(name); /* it goes on looking where it looked */ cur?.d3?.put('tac:me', { at: TAC.me.at, angle: TAC.me.angle }); cur?.d3?.act('tac:me', name); } }); },
    gold(view, mine, theirs) {
      const G = view.arena.gold;
      const row = (n, away) => Array.from({ length: Math.min(5, Math.floor((n || 0) / 10)) }, (_, i) => { const [x, y] = G[away ? 'theirs' : 'mine'][i], c = view.crop; return `<span class="ig-gold" style="left:${(x - c.x) / c.w * 100}%;top:${(y - c.y) / c.h * 100}%;width:${G.w * 100 / c.w}%;height:${G.h * 100 / c.h}%;background-image:url(${G.sheet});background-position:${i * 25}% ${away ? 100 : 0}%"></span>`; })[away ? 'slice' : 'reverse']().join(''); // the nearer one covers the farther one
      return row(mine, false) + (theirs == null ? '' : row(theirs, true));
    },
  };

  // The burning ring of a streak: its golden rim is drawn into the pictures once (css/ingame.css .lit-fire)
  let baked = null; const lit = () => { const h = TL.state.settings.gfx === 'high', d = document.documentElement; if (!baked) return; baked.forEach(([v, u]) => h ? d.style.removeProperty(v) : d.style.setProperty(v, `url(${u})`)); d.classList.toggle('lit-fire', !h); };
  const lightFire = () => {
    const U = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/ui_scoreboard/content/textures/', L = [['--f1', 't_fire_ring1', 2.5], ['--f2', 't_firering_swipe', 0], ['--f3', 't_winstreak_flame', 1.4]];
    Promise.all(L.map(([v, n, k]) => new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onerror = no; im.onload = () => {
      const c = document.createElement('canvas'), g = c.getContext('2d'); if (!('filter' in g)) return no(); c.width = c.height = 256; g.filter = (k ? `drop-shadow(0 0 ${k}px #ffd21f) drop-shadow(0 0 ${2 * k}px #ffc400) ` : 'drop-shadow(0 0 2px #ffcb10) ') + 'brightness(1.25)'; g.drawImage(im, 0, 0, 256, 256);
      try { c.toBlob(b => (b ? ok([v, URL.createObjectURL(b)]) : no())); } catch (e) { no(); } }; im.src = U + n + '.png'; }))).then(r => { baked = r; lit(); }).catch(() => {}); // the browser does it then, as before
  };
  addEventListener('load', () => setTimeout(lightFire, 1500));
  TL.graphics = () => { lit(); TL.abilityFx.renew(); window.TFT_BATTLE_QUALITY?.(); }; // the graphics setting was changed; set high, the browser works the rim out for every frame, as it did at first
})(window.TL);
