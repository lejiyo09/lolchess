/* TFT Lab — the round stage of Set 19: opening encounter (1-1) and carousel. Layout, camera, colours and pace measured in a Set 19 game
   (video supplied by the owner); positions are ground coordinates like the board's. The stage picture is that video's, cleaned and enlarged. */
'use strict';
(function (TL) {
  const PIC = 'assets/arenas/concert-stage.webp', C = 2000, ORBIT = 400, TURN = 19, WALK = 900, U = 212;
  // Eight petals, clockwise from the player's own
  const PETALS = [[55, -1024], [-593, -738], [-1022, -65], [-730, 683], [-53, 988], [666, 791], [1008, 127], [737, -640]].map(([x, z]) => [C + x, C + z]);
  const EYE = '<i class="cc-eye"></i>';
  let now = null; // { key, el, view, d3, units, me, t0, raf }

  const pct = (el, p, c) => { el.style.left = (p.x / c.w * 100).toFixed(3) + '%'; el.style.top = (p.y / c.h * 100).toFixed(3) + '%'; };
  const seat = (s, n, at) => { const p = s.view.at(at[0], 0, at[1]); pct(n, p, s.view.crop); n.style.setProperty('--k', (p.scale / s.k).toFixed(3)); n.style.zIndex = 100 + Math.round(p.y); };
  // Units turn clockwise on the disc and look where they are going
  const orbit = (s, u, t) => { const a = u.a - (t - s.t0) / 1000 * 2 * Math.PI / TURN; return { at: [C + Math.cos(a) * ORBIT, C + Math.sin(a) * ORBIT], angle: Math.atan2(Math.sin(a), Math.cos(a)) }; };

  function frame(t) {
    const s = now; if (!s) return; s.raf = requestAnimationFrame(frame);
    if (!s.el.isConnected || document.hidden) return;
    for (const u of s.units) if (!u.by) { const o = orbit(s, u, t); u.at = o.at; seat(s, u.node, o.at); s.d3.put(u.id, { at: o.at, angle: o.angle }); }
    const w = s.walk; if (!w) return;
    const me = s.me, dt = Math.min(.1, (t - w.t) / 1000), dx = w.u.at[0] - me.at[0], dz = w.u.at[1] - me.at[1], left = Math.hypot(dx, dz), step = WALK * dt; w.t = t;
    if (left < 70 + step) { s.walk = null; return w.done(); }
    me.at = [me.at[0] + dx / left * step, me.at[1] + dz / left * step]; seat(s, me.node, me.at); s.d3.put('me', { at: me.at, run: true, angle: Math.atan2(dx, -dz) });
  }
  function close() { if (!now) return; cancelAnimationFrame(now.raf); now.d3.stop(); now.el.remove(); now = null; }

  function build(o) {
    const el = document.createElement('div'), view = TL.arena.stage(), s = { key: o.key, el, view, k: view.at(C, 0, C).scale, t0: performance.now(), units: [], walk: null }; el.className = 'cc ig-stage';
    const field = document.createElement('div'); field.className = 'ar-field cc-field'; field.innerHTML = `<img class="cc-bg" src="${PIC}" alt="" draggable="false" onerror="this.remove()">`; el.append(field);
    const layer = document.createElement('div'); layer.className = 'cc-top'; field.append(layer);
    const add = (html, at) => { layer.insertAdjacentHTML('beforeend', html); const n = layer.lastElementChild; seat(s, n, at); return n; };
    const list = [];
    o.players.forEach((p, i) => {
      const at = PETALS[i]; if (p.waiting) add('<i class="cc-gate"><b></b></i>', at).style.zIndex = 1;
      if (p.me && o.units) { add('<i class="cc-mine"></i>', at).style.zIndex = 1; add('<i class="cc-arrow"></i>', [C - 20, C - 560]); }
      const n = add(TL.ingame.plate(p), at), u = { id: p.me ? 'me' : 'p' + i, tactician: true, star: 1, side: i === 0 || i === 1 || i === 7 ? 'P' : 'E', at: at.slice(), node: n }; n.classList.add('cc-p'); if (p.me) s.me = u; list.push(u);
    });
    (o.units || []).forEach((x, i, all) => {
      const c = TL.data.champ(x.champ), owner = x.by ? o.players.findIndex(p => p.name === x.by) : -1, at = owner >= 0 ? [PETALS[owner][0] - 130, PETALS[owner][1] - 40] : [C, C];
      if (x.by && owner < 0) return;
      const n = add(`<button type="button" class="cc-u cost-${c.cost}" ${x.by ? 'disabled' : `data-car="${i}"`} data-tip="champ:${c.id}" aria-label="${TL.esc(TL.data.name(c) + ' · ' + TL.data.itn(x.item))}"><i class="cc-ring"></i><span class="cc-pic"><img src="${TL.img.champ(c.id) || ''}" alt="" draggable="false"></span><span class="cc-tag">${EYE}${TL.ui.item(x.item)}</span></button>`, at);
      const u = { id: 'c' + i, champ: c.id, star: 1, side: 'E', at, node: n, a: Math.PI / 2 - i / all.length * 2 * Math.PI, by: x.by }; s.units.push(u); list.push(u);
    });
    if (o.host) {
      const at = [C, C - 40], n = add(`<div class="cc-host">${o.host.champ ? `<span class="cc-pic"><img src="${TL.img.champ(o.host.champ) || ''}" alt="" draggable="false"></span>` : ''}</div>`, at);
      if (o.host.champ) list.push({ id: 'host', champ: o.host.champ, star: 1, side: 'E', at, node: n, tall: 2.55 });
      el.insertAdjacentHTML('beforeend', `<div class="cc-say" title="${TL.esc(o.host.title)}">${TL.esc(o.host.text)}</div>`);
    }
    s.d3 = TL.battle3d.attach(field, view, null, {}, null); s.list = list; s.raf = requestAnimationFrame(frame);
    return s;
  }

  TL.concert = {
    close,
    /* host element · { key, players: [{ me, name, level, hp, color, waiting }], units: [{ champ, item, by }], host: { champ, title, text } } · onPick(i) */
    show(into, o, onPick) {
      if (!now || now.key !== o.key) { close(); now = build(o); }
      const s = now; into.append(s.el); s.d3.statics(s.list);
      s.el.querySelectorAll('[data-car]').forEach(b => b.onclick = () => {
        const i = +b.dataset.car, u = s.units.find(x => x.id === 'c' + i); if (!onPick || !u || !u.at) return;
        s.walk = { u, t: performance.now(), done: () => now === s && s.el.isConnected && onPick(i) };
      });
    },
  };
})(window.TL);
