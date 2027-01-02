/* TFT Lab — picks which battle units have a GLB in this browser and feeds the 3D layer (js/vendor/model-viewer.min.js) */
'use strict';
(function (TL) {
  const MONSTER = { '지옥의 우상': 'infernal-idol', '강철의 여인': 'the-iron-maiden', '구울': 'pentakill-ghoul', '바위 게': 'scuttle-crab', '미니언': 'minion-b', '마법사 미니언': 'minion', '돌거북': 'krug', '어스름 늑대': 'murkwolf',
    '칼날부리': 'razorbeak', '큰 칼날부리': 'razorbeak-big', '협곡의 전령': 'riff-herald', '드래곤': 'dragon', '장로 드래곤': 'elder-dragon',
    '북': 'beach-drum', '마라카스': 'beach-maracas', '드럼': 'drum', '트럼펫': 'trumpet', '오르간': 'accordion', '첼로': 'cello', '공허 생물': 'voidspawn', '열혈 팬': 'ionic-spark-fan', '정령': 'meep', '야수': 'the-beast-who-devours-all-song', '조합 아이템 모루': 'anvil-component', '완성 아이템 모루': 'anvil-completed', '유물 아이템 모루': 'anvil-artifact' };
  // Heights in hexes, measured in a Set 19 game (PvE rounds of the video the owner supplied)
  const TALL = { minion: .38, 'minion-b': .4, krug: .58, murkwolf: .44, razorbeak: .4, 'razorbeak-big': .65, 'riff-herald': .85, dragon: .78, 'elder-dragon': .95, 'beach-drum': .86, 'beach-maracas': 1.05, drum: .8, trumpet: .8, accordion: .95, cello: .8, 'ionic-spark-fan': .3, voidspawn: .7, 'the-beast-who-devours-all-song': 2.56, meep: .42, 'anvil-component': .56, 'anvil-completed': .6, 'anvil-artifact': .6 };
  // How the Beast of Gu Feng's scroll stands: calm, over the player after a lost fight, dancing once enlightened (names of the client's clips, from its chronicles)
  const BEAST = { calm: { in: 'AS_ChogathSummonIdle2toIdle1', loop: 'AS_chogathskin32idle1' }, near: { in: 'AS_ChogathSummonIdle1toIdle2', loop: 'AS_ChogathSummonIdle2' }, high: { in: 'AS_ChogathSummonDanceIn', loop: 'AS_ChogathSummonDanceLoop' } };
  function monsterKey(name) {
    return MONSTER[name] || null;
  }
  // Size of each champion on the board: metres of its model × this = 100 game units. From the scales of recent TFT sets (CommunityDragon) × 0.89, the
  // factor that fits a Set 19 game video; alune, annie, bard, dr-mundo, ezreal, galio, garen, gragas, jax, lucian, mel, sett, viego, vladimir were measured there one by one. A champion's forms have their own entry.
  const SCALE = { ahri: 0.803, 'akali-k-da': 0.784, 'akali-true-damage': 0.784, alistar: 1.008, alune: 0.649, amumu: 1.348, annie: 0.913, aphelios: 0.828, ashe: 0.866, aurora: 0.734, bard: 0.57, 'baron-nashor': 0.773, braum: 0.888, briar: 0.888, camille: 0.996, 'dr-mundo': 0.651, 'dr-mundo-pumped': 0.651, draven: 0.848, ekko: 0.866, elise: 0.966, evelynn: 0.695, ezreal: 0.874, galio: 0.722, garen: 0.952, gnar: 0.725, gragas: 0.817, graves: 0.927, gwen: 0.809, illaoi: 1.004, jax: 0.66, jhin: 0.917, jinx: 0.756, 'k-sante': 0.787, 'kai-sa': 0.825, karthus: 0.734, katarina: 0.966, kayle: 0.854, kayn: 0.825, kennen: 0.774, kobuko: 0.623, 'lee-sin': 0.773, leona: 1.085, lillia: 1.046, locke: 0.773, lucian: 0.825, lulu: 0.848, lux: 1.199, malzahar: 0.898, mel: 0.791, 'miss-fortune': 0.945, mordekaiser: 0.714, nasus: 0.95, neeko: 0.85, nidalee: 1.043, 'nunu-and-willump': 0.773, olaf: 0.931, pyke: 0.733, qiyana: 0.828, rakan: 0.989, rell: 0.804, 'renata-glasc': 0.773, renekton: 1.29, samira: 0.776, senna: 0.765, seraphine: 0.848, 'seraphine-rising-star': 0.848, 'seraphine-superstar': 0.848, sett: 0.85, shyvana: 0.88, 'shyvana-dragon': 0.396, smeech: 0.773, sona: 0.859, 'sona-heartsteel': 0.859, 'sona-ionic-spark': 0.859, 'sona-k-da': 0.859, 'sona-pentakill': 0.859, 'sona-true-damage': 0.859, swain: 0.733, 'swain-demon': 0.733, syndra: 0.828, taliyah: 1.081, taric: 0.763, teemo: 0.803, thresh: 0.763, tibbers: 0.773, tristana: 0.748, 'twisted-fate': 0.734, varus: 1.182, vayne: 0.855, vi: 0.836, viego: 0.692, vladimir: 1.267, wukong: 0.927, xayah: 0.957, yasuo: 0.747, yone: 0.702, yorick: 0.831, yunara: 0.839, yuumi: 0.824, zac: 0.756, zeri: 0.85, ziggs: 0.801, zoe: 0.781 };
  const scaleOf = id => SCALE[id] || SCALE[Object.keys(SCALE).find(k => id.startsWith(k + '-'))] || 1;
  const tall = id => id === '1' ? .62 : .72; // of a tactician, in hexes: the River Sprite and a Little Legend's or chibi champion's, from the video
  const BIAS = { 'k-sante': 'k-sante-allout' }; // the member of HEARTSTEEL who has a model of his own as the Bias: All Out
  function source(u) {
    const [kind, id] = u.tactician ? ['tacticians', TL.tactician.use(u.tac)] : u.monster ? ['monsters', monsterKey(u.name)] : ['champions', u.bias && BIAS[u.champ] || u.champ];
    if (!id) return null; if (id !== u.champ && u.bias && !TL.localModels.has(kind, id) && !TL.models.file(kind, id)) return source({ ...u, bias: false });
    if (TL.localModels.has(kind, id)) return { key: 'local:' + kind + '/' + id, scale: u.monster || u.tactician ? 1 : scaleOf(id), height: u.tactician ? tall(id) : u.monster ? TALL[id] : 0, load: async () => { const url = URL.createObjectURL(await TL.localModels.get(kind, id)); return { url, release: () => URL.revokeObjectURL(url) }; } };
    const url = id.startsWith('beach-') ? 'builtin:' + id.slice(6) : TL.models.file(kind, id); // packed model that comes with the app
    if (url) return { key: url, scale: u.monster || u.tactician ? 1 : scaleOf(id), height: u.tactician ? tall(id) : u.monster ? TALL[id] : 0, load: async () => ({ url }) };
    const cd = (kind === 'champions' || id === 'meep' || id.startsWith('anvil-')) && TL.cdragonModel(id);
    return cd ? { key: 'cd:' + id, scale: u.monster ? 1 : scaleOf(id), height: u.monster ? TALL[id] : 0, load: async () => ({ url: cd }) } : null;
  }
  // Who grows, and by how much. From the client's data: Kobuko .0004 for every point of Health his Hyperpop hype has given him, without end (PermanentScalePerHP), Dr. Mundo 1.15 while
  // pumped up, Baron .9 on the bench, a Big Shot 1.1 (battle.js). Not published: Renekton, measured in a 3-star duel at 1.16 after one cast and 1.36 after two; about 2.1 and no more after many
  // (BV12CkszMEhv) -> .17 a cast, at most 2 (abilities.js). Nobody else's text or data says that they grow.
  // The augments that say so make everybody bigger or smaller (big: worked out in battle.js)
  const FORMS = { nidalee: 'nidalee-cougar', elise: 'elise-spider', shyvana: 'shyvana-dragon', kayn: 'kayn-assassin', 'dr-mundo': 'dr-mundo-pumped', swain: 'swain-demon' }; // what they turn into in a fight
  const GROWS = new Set(['kobuko', 'dr-mundo']);
  const growth = (champ, u) => (u?.big || 1) * (champ === 'kobuko' ? 1 + .0004 * (u?.hypeHp || 0) : champ === 'dr-mundo' && u?.pumped ? 1.15 : 1);
  const enabled = () => TL.state.settings.battle3d !== false, booms = new Map(), gates = new Map(), coming = new Set();
  let fresh = true; // switching the models off holds until the app is opened again

  TL.battle3d = {
    FORMS, BIAS,
    // Opens a tactician's own boom while the fight goes on. Two are kept: the player's and the opponent's
    async readyBoom(id) { if (/^b/.test(id) && (location.protocol === 'file:' /* their list cannot be read from a file */ || TL.pace?.low && TL.state.settings.gfx !== 'high' && id !== TL.tactician.blast(TL.tactician.mine(), TL.tactician.worn()))) return; /* the usual one; on a slow device only the player's own */
      id = String(id); if (booms.has(id)) { const D = booms.get(id); booms.delete(id); booms.set(id, D); return; } if (!enabled() || coming.has(id) || navigator.onLine === false) return; coming.add(id);
      try { await TL.loadModelViewer(); const D = await window.TFT_BOOM(id); if (booms.size > 1) { const [k, old] = booms.entries().next().value; old.drop(); booms.delete(k); } booms.set(id, D); } catch (e) { /* the usual boom */ } finally { coming.delete(id); }
    },
    // The client's portal of this name (js/looks.js). Three are kept: a portal is opened every round
    async readyGate(f) {
      const id = 'z' + f; if (gates.has(f)) { const D = gates.get(f); gates.delete(f); gates.set(f, D); return; } if (!enabled() || coming.has(id) || navigator.onLine === false || TL.pace?.low && TL.state.settings.gfx !== 'high') return; coming.add(id);
      try { await TL.loadModelViewer(); const D = await window.TFT_BOOM(id); if (gates.size > 2) { const [k, old] = gates.entries().next().value; old.drop(); gates.delete(k); } gates.set(f, D); } catch (e) { /* the drawn one */ } finally { coming.delete(id); }
    },
    boomHit: id => booms.get(String(id))?.hit || 0,
    grows: id => GROWS.has(id), growth,
    // Opens the models of these units ahead of time ([{ champ } | { name, monster } | { tactician }], most urgent first)
    async warm(units) {
      const list = [...new Map(units.map(u => { const s = source(u); return s && { ...s, fights: u.fights }; }).filter(s => s && s.key).reverse().map(s => [s.key, s])).values()].reverse(); if (!list.length || !enabled()) return;
      try { await TL.loadModelViewer(); await window.TFT_BATTLE_WARM(list); } catch (e) { /* shown as portraits */ }
    },
    attach(field, view, res, nodes, button) {
      if (fresh) { fresh = false; delete TL.state.settings.battle3d; }
      let stage = null, opening = false, last = null, speed = 1, over = false, token = 0, still = [], held = false; const sized = {}; // how big everybody is by now
      const units = res ? res.units.map(u => { const s = source({ ...u, bias: res.biases?.includes(u.id) }); if (!s) return null; const other = FORMS[u.champ], form = other ? source({ champ: other }) : null; return { id: u.id, side: u.side, star: u.star, huge: TL.data.champ(u.champ)?.cost === 5, bias: res.biases?.includes(u.id), grow: sized[u.id] = growth(u.champ, u), line: u.alone ? 0x7a1cff : null /* Amumu, Emo: a violet line round him as long as he fights alone (Riot's video nnTuD221moQ) */, form, mount: u.champ === 'rell' ? TL.cdragonModel('rell-horse') : null, ...s }; }).filter(Boolean) : [];
      const fin = res?.frames?.slice(0, 4).flatMap(f => f.e || []).find(e => e[0] === 'v' && e[1] === 'finale'); if (fin) units.forEach(u => { if ([fin[2], fin[3].w, fin[3].l, fin[3].j].includes(u.id)) u.rare = true; }); // the finale's own clips
      const byId = Object.fromEntries((res?.units || []).map(u => [u.id, u]));
      const off = n => n && n.classList.remove('is3d');
      const clear = () => { field.classList.remove('has3d'); Object.values(nodes).forEach(off); still.forEach(u => off(u.node)); };
      const at0 = view.spot(0, 0), atX = view.spot(0, 1), atY = view.spot(2, 0), onto = ([x, y]) => [0, 1].map(i => at0[i] + (atX[i] - at0[i]) * x + (atY[i] - at0[i]) / 1.7320508 * y); // a point given in hexes
      const shades = l => l.map(e => e[0] === 'v' && e[1] === 'line' && e[3].rim ? [e[0], e[1], e[2], { ...e[3], p: onto(e[3].p), q: onto(e[3].q) }] : e[0] === 'v' && e[1] === 'finale' ? [e[0], e[1], e[2], { ...e[3], pts: e[3].pts.map(onto) }] : e[0] === 'v' && e[1] === 'rim' ? [e[0], e[1], e[2], { ...e[3], pts: e[3].pts.map(onto), q: onto(e[3].q) }] : e);
      const forms = new Map(), gone = new Set(); // what a fighter has turned into; who had fallen before the models were opened
      const conv = f => f.u.filter(x => x[6] || !gone.has(x[0])).map(([id, r, c, , sh, , al]) => { const b = f.b?.find(x => x[0] === id); return b ? [id, ...view.spotOn(b[1], b[2]), al, sh, b[5]] : [id, ...view.spot(r, c), al, sh]; }); // 1: rolls its disco ball
      const lit = new Map(), stars = new Map(), GLOW = 1050; // units that have just put on an item, until when they shine
      const onReady = (id, h) => {
        const left = (lit.get(id) || 0) - performance.now(); if (left > 0) stage?.glow(id, left); else lit.delete(id);
        const s = still.find(u => u.id === id);
        if (s) { if (s.node) { s.node.classList.add('is3d'); s.node.style.setProperty('--head', view.headAt(s.at, h).toFixed(1) + '%'); } return; }
        const n = nodes[id]; if (!n) return; n.classList.add('is3d');
        // draw() rewrites the node's own style, so --head goes on the bars; the middle row is close enough for all of them
        n.head0 = view.head(4, 3, h) / 100; n.querySelector('.ub').style.setProperty('--head', view.head(4, 3, h).toFixed(1) + '%');
      };
      // The bars go with the figure itself, frame by frame
      /* Shifted, not laid out anew: a new left and top had the page work out its layout for everybody who walks, in every picture. The box itself follows only when draw() has moved it
         or its size is clearly another one (further back everything is smaller); until then the shift keeps the foot of the bar exactly where it belongs */
      const onMove = (id, x, z) => {
        const n = nodes[id]; if (!n?.classList.contains('is3d')) return; const s = n.style, to = view.spotBox(x, z), b = [to.left, to.top, to.width, to.height].map(parseFloat), o = n.box0, k = n.head0 || 0;
        if (!o || s.left !== o.left || Math.abs(b[2] / o[2] - 1) > .06) { Object.assign(s, to); s.translate = 'none'; n.box0 = b; b.left = s.left; return; }
        s.translate = ((b[0] + b[2] / 2 - o[0] - o[2] / 2) / o[2] * 100).toFixed(1) + '% ' + ((b[1] + b[3] * k - o[1] - o[3] * k) / o[3] * 100).toFixed(1) + '%';
      };
      async function open() {
        const t = ++token; opening = true;
        try {
          await TL.loadModelViewer(); if (t !== token) return;
          field.classList.add('has3d');
          stage = window.TFT_BATTLE_STAGE(field, view, units, { onReady, onMove, onFail: () => { stage = null; clear(); } });
          stage.statics(still); stars.forEach((end, id) => stage.star(id, end - performance.now())); stars.clear();
          gone.clear(); if (last && !over) last.u.forEach(x => { if (!x[6]) gone.add(x[0]); });
          if (last) over ? stage.end(conv(last)) : stage.frame(conv(last), [...forms].map(([id, k]) => ['v', 'form', id, { k, calm: 1 }]), speed);
          for (const id in sized) stage.size(id, sized[id] * (wild[id] ? 1.5 : 1));
        } catch (e) { stage = null; clear(); } // no WebGL or no viewer script → portraits
        finally { if (t === token) opening = false; }
      }
      const wild = {};
      const close = () => { token++; opening = false; stage?.stop(); stage = null; clear(); };
      if (button) {
        button.hidden = !units.length; const mark = () => { button.classList.toggle('primary', enabled()); button.setAttribute('aria-pressed', enabled()); }; mark();
        button.onclick = () => { TL.state.settings.battle3d = !enabled(); TL.save(); mark(); enabled() ? open() : close(); };
      }
      if (units.length && enabled()) open();
      const forming = f => f.e?.forEach(e => { if (e[0] !== 'v') return; if (e[1] === 'form') { forms.set(e[2], e[3].k); const u = byId[e[2]]; if (u?.champ === 'dr-mundo') { u.pumped = !!e[3].k; stage?.size(u.id, sized[u.id] = growth(u.champ, u)); } } else if (e[1] === 'grow') stage?.size(e[2], (sized[e[2]] = e[3].k * (byId[e[2]]?.big || 1)) * (wild[e[2]] ? 1.5 : 1)); });
      return {
        note(f) { last = f; forming(f); }, // goes on without being drawn
        rest(on) { if (on) close(); else if (units.length && enabled() && !stage && !opening) open(); },
        frame(f, sp, soon) { // soon: [[a frame to come, seconds until then]]. Its attacks begin now, so that blow and damage fall together
          last = f; speed = sp; forming(f); const next = (soon || []).flatMap(([g, lead]) => { const seen = new Set(); return (g?.e || []).filter(e => e[0] === 'a' && !seen.has(e[1]) && seen.add(e[1])).map(e => ['b', e[1], e[2], e[3], lead]); });
          stage?.frame(conv(f), [...shades(f.e), ...next], sp, f.t);
          // Lulu's Wild Growth: the ally stands half as big again until it runs out (duel BV1vgUYzsEg1 362.6-366)
          f.e?.forEach(e => { if (e[0] === 'v' && e[1] === 'heal' && e[3]?.on && byId[e[2]]?.champ === 'lulu') { const id = e[3].on; wild[id] = f.t + (e[3].d || 5); stage?.size(id, (sized[id] || 1) * 1.5); } });
          for (const id in wild) if (f.t >= wild[id]) { delete wild[id]; stage?.size(id, sized[id] || 1); } },
        end(f) { last = f; over = true; stage?.end(conv(f)); },
        // Units outside the fight: [{ id, champ, star, side, at: [x, z] in game units, node, tall: height in hexes if not its own }]
        statics(list) {
          still = list.map(u => { const s = source(u); if (!s) return null; const [x, z] = view.spotAt(u.at); if (u.tall) { s.key += '@' + u.tall; s.height = u.tall; } return { ...s, id: 's:' + u.id, tactician: u.tactician, side: u.side, star: u.star, huge: TL.data.champ(u.champ)?.cost === 5, bias: u.bias, grow: u.grow, x, z, at: u.at, node: u.node, ...(u.beast ? { face: u.face, pose: u.pose, poses: BEAST, enter: u.enter, line: u.line, rare: true } : {}) }; }).filter(Boolean);
          if (stage) stage.statics(still); else if (still.length && enabled() && !opening && !held) open();
        },
        hold(on) { held = on; if (!on && still.length && enabled() && !stage && !opening) open(); }, // another view has the drawing surface for a moment
        put(id, p) { stage?.put('s:' + id, p && { ...p, x: view.spotAt(p.at)[0], z: view.spotAt(p.at)[1] }); }, // p: { at: [x, z], y, run, angle }; null lets go
        star(id, ms) { stage ? stage.star('s:' + id, ms) : stars.set('s:' + id, performance.now() + ms); }, // reached three stars
        tint(id, ms, colour) { stage?.tint('s:' + id, ms, colour); }, // a trait has just turned on
        glow(id, fighter) { const k = fighter ? id : 's:' + id; lit.set(k, performance.now() + GLOW); stage?.glow(k, GLOW); },
        gate(f, at, way, ms) { const D = gates.get(f); return !!(D && stage?.gate?.(D, { at: view.spotAt(at), way, stay: ms / 1000 })); },
        /* A tactician's own boom, if it is ready: o.from, o.to(), o.shots[].at as [x, z] of the arena; 0 = not to be had, 1 = started, 2 = with shots of its own for the units */
        boom(id, o) { const D = booms.get(String(id)); if (!D || !stage) return 0; const ok = stage.boom(D, { ...o, from: view.spotAt(o.from), to: () => view.spotAt(o.to()), shots: o.shots.map(s => ({ ...s, at: view.spotAt(s.at) })) }); return ok ? D.unit ? 2 : 1 : 0; },
        act(id, name, o) { stage?.act('s:' + id, name, o); }, // a tactician's clip by its name
        async flair(id, part) { for (let i = 0; i < 40 && !stage; i++) await new Promise(r => setTimeout(r, 100)); return !!stage && stage.flair('s:' + id, part); }, // one of the rare clips, by its name
        hands: id => stage?.hands(id),
        devour: () => !!stage?.devour(), eaten: () => !stage || stage.eaten(),
        debug: () => stage?.swings(),
        stop: close,
      };
    },
  };
})(window.TL);
