/* TFT Lab — the round stage of Set 19: opening encounter (1-1) and carousel. Layout, camera, colours and pace measured in a Set 19 game
   (video supplied by the owner); positions are ground coordinates like the board's. The stage picture is that video's, cleaned and enlarged.
   Everyone walks here: the player with a right-click, the others by themselves. In a carousel a player stays on their petal until their ring has run down;
   a unit goes to whoever touches it first, and follows them wherever they walk from then on. */
'use strict';
(function (TL) {
  const PIC = 'assets/arenas/concert-stage.webp', C = 2000, ORBIT = 400, TURN = 19, WALK = 395, PETAL = 190, EDGE = 1290, TOUCH = 95;
  // Eight petals, clockwise from the player's own
  const PETALS = [[55, -1024], [-593, -738], [-1022, -65], [-730, 683], [-53, 988], [666, 791], [1008, 127], [737, -640]].map(([x, z]) => [C + x, C + z]);
  const EYE = '<i class="cc-eye" role="button" title="기물 정보"></i>';
  const turned = (at, k) => { const w = -k * Math.PI / 4, x = at[0] - C, z = at[1] - C, a = Math.cos(w), b = Math.sin(w); return [C + x * a - z * b, C + x * b + z * a]; }; // k petals clockwise
  let now = null; // { key, el, view, d3, units, players, me, t0, raf, o }

  // Moved as finished pictures (translate, in hundredths of the field), so that the page neither lays itself out nor paints anew for every step of everyone
  const seat = (s, n, at) => { const p = s.view.at(at[0], 0, at[1]), c = s.view.crop, k = (p.scale / s.k).toFixed(2), z = 100 + Math.round(p.y / 6), was = n.at ||= {};
    n.style.translate = `${(p.x / c.w * 100).toFixed(3)}cqw ${(p.y / c.h * 100).toFixed(3)}cqh`; if (was.k !== k) n.style.setProperty('--k', was.k = k); if (was.z !== z) n.style.zIndex = was.z = z; };
  // Units turn clockwise on the disc and look where they are going
  const orbit = (s, u, t) => { const a = u.a + s.spin - (t - s.t0) / 1000 * 2 * Math.PI / TURN; return { at: [C + Math.cos(a) * ORBIT, C + Math.sin(a) * ORBIT], angle: Math.atan2(Math.sin(a), Math.cos(a)) }; };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const within = (p, c, r) => { const d = far(p, c); return d <= r ? p : [c[0] + (p[0] - c[0]) * r / d, c[1] + (p[1] - c[1]) * r / d]; };
  const free = (s, p, L) => !L || L.t >= p.release;
  const reach = (s, p, L, at) => free(s, p, L) ? within(at, [C, C], EDGE) : within(at, p.home, PETAL);
  const step = (u, to, d) => { const dx = to[0] - u.at[0], dz = to[1] - u.at[1], left = Math.hypot(dx, dz); if (left > 1) u.angle = Math.atan2(dx, -dz); u.at = left <= d ? to.slice() : [u.at[0] + dx / left * d, u.at[1] + dz / left * d]; return left <= d; };

  function frame(t) {
    const s = now; if (!s) return; s.raf = requestAnimationFrame(frame); if (!TL.pace.turn(t)) return; /* in step with the figures, or rings and names run ahead of them */ const dt = Math.min(.1, (t - s.last) / 1000); s.last = t;
    if (!s.el.isConnected || document.hidden) return;
    if (s.gone) return; const L = s.o.live?.();
    for (const u of s.units) {
      const by = L ? L.by[u.i] : null;
      if (by == null) { const o = orbit(s, u, t); u.at = o.at; seat(s, u.node, o.at); seat(s, u.ring, o.at); s.d3.put(u.id, { at: o.at, run: true, angle: o.angle }); continue; }
      const p = s.players.find(x => x.id === by); if (!u.by) { u.by = by; u.ring.hidden = true; u.node.classList.add('gone'); if (p) { p.carry = u; if (!p.me) { p.to = null; p.idle = t + 300 + Math.random() * 900; } } } // taken: it follows its owner, who stays free to walk
      if (!p) { u.node.hidden = true; continue; }
      // it keeps a length behind: as fast as its owner at 200, slower the nearer it gets, so that it neither jerks nor starts and stops
      const d = far(u.at, p.at); u.run = d > (u.run ? 152 : 190); if (u.run) step(u, p.at, Math.min(d - 140, WALK * TL.clamp((d - 140) / 60, .25, 1.3) * dt)); seat(s, u.node, u.at); s.d3.put(u.id, { at: u.at, run: u.run, angle: u.angle });
    }
    for (const p of s.players) {
      const out = free(s, p, L), g = L && !p.me && !p.carry && L.go[p.id];
      if (p.gate) {
        const left = L ? (p.release - L.t) / L.step : 0; p.gate.hidden = left <= 0; p.gate.classList.toggle('on', left <= 1); const q = (Math.ceil(TL.clamp(left, 0, 1) * 120) / 120).toFixed(4); if (p.shut !== q) p.gate.style.setProperty('--p', p.shut = q);
      }
      let speed = WALK;
      if (g && out) { const o = orbit(s, s.units[g.k], t + Math.max(0, g.at - L.t) * 1000), dist = far(p.at, o.at); p.to = o.at; speed = TL.clamp(dist / Math.max(.15, g.at - L.t), 200, WALK * 1.25); }
      else if (!p.me && !p.human && !p.to && t > p.idle) { // who has a unit runs about the whole stage, who still waits moves on their petal
        const a = Math.random() * 7, r = p.carry ? 250 + Math.random() * 450 : (.35 + Math.random() * .6) * PETAL, c = p.carry ? p.at : p.home; p.to = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; if (p.carry) p.to = within(p.to, [C, C], EDGE * .85); p.idle = t + (p.carry ? 700 + Math.random() * 1700 : 900 + Math.random() * 2200);
      }
      const to = p.to && reach(s, p, L, p.to), run = !!to && far(p.at, to) > 2;
      if (to) { if (step(p, to, speed * dt)) p.to = null; seat(s, p.node, p.at); s.d3.put(p.uid, { at: p.at, run: run && !!p.to, angle: p.angle }); }
      if (p.me && L && out && !p.carry && !s.asked) { const u = s.units.filter(x => L.by[x.i] == null && far(x.at, p.at) < TOUCH).sort((a, b) => far(a.at, p.at) - far(b.at, p.at))[0]; if (u) { s.asked = true; s.onPick?.(u.i); s.asked = false; } }
    }
  }
  /* The end of the round: a portal opens under everyone, they leap across the stage into the one opposite and take what they carry with them */
  function leave() {
    const s = now, T = TL.tactician; if (!s || s.gone || !s.el.isConnected) return; s.gone = true; s.el.querySelector('.cc-arrow')?.remove(); s.players.forEach(p => { if (p.gate) p.gate.hidden = true; });
    PETALS.forEach(at => { T.portal(s.floor, s.view, at); });
    s.players.forEach((p, i) => {
      const k = PETALS.indexOf(PETALS.find(x => x[0] === p.home[0] && x[1] === p.home[1])), to = PETALS[(k + 4) % 8], start = p.at.slice(); s.d3.act(p.uid, T.who(p.tac).leap, { fit: .95 });
      setTimeout(() => T.leap(start, to, { ms: 780 + (i * 37 % 5) * 25, high: 3.1 }, o => { if (now !== s) return;
        for (const [n, id, dx] of [[p.node, p.uid, 0], p.carry && [p.carry.node, p.carry.id, 90]].filter(Boolean)) { const at = [o.at[0] + dx, o.at[1]]; seat(s, n, at); n.style.setProperty('--fly', (o.y * 212 * s.view.at(...[at[0], 0, at[1]]).scale / s.view.crop.h * s.field.clientHeight).toFixed(1) + 'px'); s.d3.put(id, { at, y: o.done ? -9 : o.y, angle: o.angle }); n.hidden = o.done; }
      }), 60);
    });
  }
  function close() { if (!now) return; cancelAnimationFrame(now.raf); now.d3.stop(); now.el.remove(); now = null; }

  function build(o) {
    const el = document.createElement('div'), view = TL.arena.stage(), t = performance.now(), s = { key: o.key, el, view, o, k: view.at(C, 0, C).scale, t0: o.live ? t - o.live().t * 1000 : t, spin: (o.spin || 0) * Math.PI / 4, last: t, units: [], players: [] }; el.className = 'cc ig-stage';
    const field = s.field = document.createElement('div'); field.className = 'ar-field cc-field'; field.innerHTML = `<img class="cc-bg" src="${PIC}" alt="" draggable="false" onerror="this.remove()">`; el.append(field);
    const layer = s.layer = document.createElement('div'); layer.className = 'cc-top'; field.append(layer);
    const floor = s.floor = document.createElement('div'); floor.className = 'cc-floor'; layer.before(floor); // circles and portals lie on the ground, under everyone's feet
    const add = (html, at, into = layer) => { into.insertAdjacentHTML('beforeend', html); const n = into.lastElementChild; seat(s, n, at); return n; };
    const list = [];
    o.players.forEach((p, i) => {
      const home = PETALS[p.slot ?? i], L = o.live?.(), wait = o.units && L && p.release > L.t; let gate = null;
      if (wait) { gate = add(`<i class="cc-gate ${p.me ? 'cc-mine' : ''}"><b></b></i>`, home, floor); }
      const n = add(TL.ingame.plate(p), home); n.classList.add('cc-p'); if (p.me) n.insertAdjacentHTML('beforeend', '<i class="cc-arrow"></i>');
      const q = { tac: TL.tactician.use(p.tac), id: p.id, uid: p.me ? 'me' : 'p' + i, me: p.me, human: p.human, node: n, home, at: home.slice(), release: p.release || 0, gate, idle: t + Math.random() * 4000 }; s.players.push(q); if (p.me) s.me = q;
      list.push({ id: q.uid, tactician: true, tac: q.tac, star: 1, side: [0, 1, 7].includes(p.slot ?? i) ? 'P' : 'E', at: home.slice(), node: n });
    });
    (o.units || []).forEach((x, i, all) => {
      const c = TL.data.champ(x.champ), n = add(`<button type="button" class="cc-u cost-${c.cost}" data-car="${i}" aria-label="${TL.esc(TL.data.name(c) + ' · ' + TL.data.itn(x.item))}"><span class="cc-pic"><img src="${TL.img.champ(c.id) || ''}" alt="" draggable="false"></span><span class="cc-tag">${EYE}${TL.ui.item(x.item)}</span></button>`, [C, C]);
      const u = { i, id: 'c' + i, node: n, ring: add(`<i class="cc-ring cost-${c.cost}"></i>`, [C, C], floor), a: Math.PI / 2 - i / all.length * 2 * Math.PI, at: [C, C] }; u.at = orbit(s, u, t).at; s.units.push(u); list.push({ id: u.id, champ: c.id, star: 1, side: 'E', at: u.at, node: n });
      const who = o.live?.().by[i], q = who != null && s.players.find(p => p.id === who); if (q) u.at = [q.home[0] - 120, q.home[1] - 60]; // already taken when the stage is drawn again
      n.onpointerenter = () => u.ring.classList.add('lit'); n.onpointerleave = () => u.ring.classList.remove('lit');
      n.onclick = e => { if (e.target.closest('.cc-eye')) { e.stopPropagation(); return s.onLook?.(x); } s.onLook?.(null); }; // a click takes nothing: the tactician has to touch it
    });
    if (o.host) {
      const at = [C, C - 40], n = add(`<div class="cc-host">${o.host.champ ? `<span class="cc-pic"><img src="${TL.img.champ(o.host.champ) || ''}" alt="" draggable="false"></span>` : ''}</div>`, at);
      if (o.host.monster) list.push({ id: 'host', monster: true, name: o.host.monster, star: 1, side: 'E', at, node: n, tall: 1.9 });
      if (o.host.champ) list.push({ id: 'host', champ: o.host.champ, star: 1, side: 'E', at, node: n, tall: 3.3 });
      el.insertAdjacentHTML('beforeend', `<div class="cc-say" data-host="${TL.esc(o.host.title)}">${TL.esc(o.host.text)}</div>`);
    }
    s.d3 = TL.battle3d.attach(field, view, null, {}, null); s.list = list; s.raf = requestAnimationFrame(frame);
    return s;
  }

  TL.concert = {
    close, leave, act(name) { const s = now; if (s?.me && !s.gone) { s.me.to = null; s.d3.act('me', name); } },
    /* Off the screen for a moment (the player looks at a field), everything stays where it is */
    hide() { if (now) { now.d3.stop(); now.el.remove(); } },
    /* host element · { key, players: [{ id, me, name, level, hp, color, release }], units: [{ champ, item }], host: { champ, title, text },
       live(): { t: seconds into the round, step: seconds between two releases, by: [player id | null per unit], go: { player id: { k: unit, at: second } } } } · onPick(i): the player touched unit i */
    show(into, o, onPick, onLook) {
      if (!now || now.key !== o.key) { close(); now = build(o); }
      const s = now; s.o = o; s.onPick = onPick; s.onLook = onLook; if (s.el.parentNode !== into) into.append(s.el); s.d3.statics(s.list);
    },
    /* The player's tactician walks to a point of the screen */
    go(x, y) {
      const s = now; if (!s?.me || !s.el.isConnected) return; const b = s.field.getBoundingClientRect(), k = b.width / s.view.crop.w, L = s.o.live?.();
      s.me.to = reach(s, s.me, L, s.view.ground((x - b.left) / k, (y - b.top) / k)); TL.ingame.mark(s.layer, m => seat(s, m, s.me.to)); s.o.onWalk?.(turned(s.me.at, s.o.spin || 0).map(Math.round), turned(s.me.to, s.o.spin || 0).map(Math.round));
    },
    /* Another person in the room goes somewhere (multiplayer): both points as the first seat sees them */
    walk(id, at, to) { const s = now, p = s && !s.gone && s.players.find(x => x.id === id); if (!p) return; const a = turned(at, -(s.o.spin || 0)); if (far(a, p.at) > 260) p.at = a; p.to = turned(to, -(s.o.spin || 0)); },
    /* Where unit k is now, as the first seat sees it */
    at: k => now && now.units[k] && turned(orbit(now, now.units[k], performance.now()).at, (now.o.spin || 0)),
    get me() { return now?.me; },
    /* Seconds a player needs to walk to unit k, which goes on turning */
    eta(id, k) {
      const s = now, p = s?.players.find(x => x.id === id), u = s?.units[k]; if (!p || !u) return 1.8; const t = performance.now();
      for (let sec = .3; sec < 5; sec += .1) if (far(p.at, orbit(s, u, t + sec * 1000).at) <= WALK * sec) return sec; return 5;
    },
  };
})(window.TL);
