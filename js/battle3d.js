/* TFT Lab — picks which battle units have a GLB in this browser and feeds the 3D layer (js/vendor/model-viewer.min.js) */
'use strict';
(function (TL) {
  const MONSTER = { '지옥의 우상': 'infernal-idol', '강철의 여인': 'the-iron-maiden', '구울': 'pentakill-ghoul', '바위 게': 'scuttle-crab', '미니언': 'minion-b', '마법사 미니언': 'minion', '돌거북': 'krug', '어스름 늑대': 'murkwolf',
    '칼날부리': 'razorbeak', '큰 칼날부리': 'razorbeak-big', '협곡의 전령': 'riff-herald', '드래곤': 'dragon', '장로 드래곤': 'elder-dragon' };
  // Heights in hexes, measured in a Set 19 game (PvE rounds of the video the owner supplied)
  const TALL = { minion: .38, 'minion-b': .4, krug: .58, murkwolf: .44, razorbeak: .4, 'razorbeak-big': .65, 'riff-herald': .85, dragon: .78, 'elder-dragon': .95 };
  function monsterKey(name) {
    return MONSTER[name] || null;
  }
  // skinScale of the champions in League; the exported models come without it. Forms (sona-k-da …) use the plain champion's.
  const SCALE = { elise: 1.25, gnar: .9, katarina: 1.25, kayn: 1.1, kobuko: .75, lillia: 1.2, neeko: 1.1, olaf: 1.2, sett: 1.25, taric: .95, varus: 1.55, yunara: 1.1, ashe: 1.1, camille: 1.3, ezreal: 1.1, gragas: 1.25, illaoi: 1.3, jax: .9, karthus: .95, lucian: 1.05, lulu: 1.1, lux: 1.5, nasus: 1.23, renekton: 1.61, seraphine: 1.1, tristana: .95, amumu: 1.8, bard: .9, braum: 1.15, briar: 1.15, draven: 1.1, ekko: 1.1, evelynn: .9, galio: 1.05, 'kai-sa': 1.1, malzahar: 1.2, swain: .925, syndra: 1.25, alistar: 1.4, aurora: .95, graves: 1.2, jhin: 1.2, jinx: 1.03, kayle: 1.175, leona: 1.37, mel: .975, thresh: .95, vayne: 1.12, wukong: 1.2, xayah: 1.36, yasuo: .93, yone: .93, yorick: 1.08, zac: .95, akali: 1.05, aphelios: 1.2, 'dr-mundo': .95, janna: 1.31, 'miss-fortune': 1.2, nidalee: 1.35, rell: 1.045, taliyah: 1.3, 'twisted-fate': .95, vi: 1.07, vladimir: 1.15, zeri: 1.1, rakan: 1.28, sona: 1.3 };
  const scaleOf = id => SCALE[id] || SCALE[Object.keys(SCALE).find(k => id.startsWith(k + '-'))] || 1;
  function source(u) {
    const [kind, id] = u.tactician ? ['tacticians', '1'] : u.monster ? ['monsters', monsterKey(u.name)] : ['champions', u.champ];
    if (!id) return null;
    if (TL.localModels.has(kind, id)) return { key: 'local:' + kind + '/' + id, scale: u.monster || u.tactician ? 1 : scaleOf(id), height: u.tactician ? .62 : u.monster ? TALL[id] : 0, load: async () => { const url = URL.createObjectURL(await TL.localModels.get(kind, id)); return { url, release: () => URL.revokeObjectURL(url) }; } };
    const url = TL.models.file(kind, id); // packed model that comes with the app
    if (url) return { key: url, scale: u.monster || u.tactician ? 1 : scaleOf(id), height: u.tactician ? .62 : u.monster ? TALL[id] : 0, load: async () => ({ url }) };
    const cd = kind === 'champions' && TL.cdragonModel(id);
    return cd ? { key: 'cd:' + id, scale: cd.scale, load: async () => ({ url: cd }) } : null;
  }
  const enabled = () => TL.state.settings.battle3d !== false;

  TL.battle3d = {
    attach(field, view, res, nodes, button) {
      let stage = null, opening = false, last = null, speed = 1, over = false, token = 0, still = [];
      const units = res ? res.units.map(u => { const s = source(u); return s && { id: u.id, side: u.side, star: u.star, ...s }; }).filter(Boolean) : [];
      const off = n => n && n.classList.remove('is3d');
      const clear = () => { field.classList.remove('has3d'); Object.values(nodes).forEach(off); still.forEach(u => off(u.node)); };
      const conv = f => f.u.map(([id, r, c, , , , al]) => [id, ...view.spot(r, c), al]);
      const onReady = (id, h) => {
        const s = still.find(u => u.id === id);
        if (s) { if (s.node) { s.node.classList.add('is3d'); s.node.style.setProperty('--head', view.headAt(s.at, h).toFixed(1) + '%'); } return; }
        const n = nodes[id]; if (!n) return; n.classList.add('is3d');
        // draw() rewrites the node's own style, so --head goes on the bars; the middle row is close enough for all of them
        n.querySelector('.ub').style.setProperty('--head', view.head(4, 3, h).toFixed(1) + '%');
      };
      async function open() {
        const t = ++token; opening = true;
        try {
          await TL.loadModelViewer(); if (t !== token) return;
          field.classList.add('has3d');
          stage = window.TFT_BATTLE_STAGE(field, view, units, { onReady, onFail: () => { stage = null; clear(); } });
          stage.statics(still);
          if (last) over ? stage.end(conv(last)) : stage.frame(conv(last), [], speed);
        } catch (e) { stage = null; clear(); } // no WebGL or no viewer script → portraits
        finally { if (t === token) opening = false; }
      }
      const close = () => { token++; opening = false; stage?.stop(); stage = null; clear(); };
      if (button) {
        button.hidden = !units.length; const mark = () => { button.classList.toggle('primary', enabled()); button.setAttribute('aria-pressed', enabled()); }; mark();
        button.onclick = () => { TL.state.settings.battle3d = !enabled(); TL.save(); mark(); enabled() ? open() : close(); };
      }
      if (units.length && enabled()) open();
      return {
        frame(f, sp) { last = f; speed = sp; stage?.frame(conv(f), f.e, sp); },
        end(f) { last = f; over = true; stage?.end(conv(f)); },
        // Units outside the fight: [{ id, champ, star, side, at: [x, z] in game units, node, tall: height in hexes if not its own }]
        statics(list) {
          still = list.map(u => { const s = source(u); if (!s) return null; const [x, z] = view.spotAt(u.at); if (u.tall) { s.key += '@' + u.tall; s.height = u.tall; } return { ...s, id: 's:' + u.id, side: u.side, star: u.star, x, z, at: u.at, node: u.node }; }).filter(Boolean);
          if (stage) stage.statics(still); else if (still.length && enabled() && !opening) open();
        },
        put(id, p) { stage?.put('s:' + id, p && { ...p, x: view.spotAt(p.at)[0], z: view.spotAt(p.at)[1] }); }, // p: { at: [x, z], y, run, angle }; null lets go
        stop: close,
      };
    },
  };
})(window.TL);
