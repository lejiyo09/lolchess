/* TFT Lab — picks which battle units have a GLB in this browser and feeds the 3D layer (js/vendor/model-viewer.min.js) */
'use strict';
(function (TL) {
  const MONSTER = { '지옥의 우상': 'infernal-idol', '강철의 여인': 'the-iron-maiden', '구울': 'pentakill-ghoul', '바위 게': 'scuttle-crab' };
  function monsterKey(name) {
    if (MONSTER[name]) return MONSTER[name];
    const m = /^PvE 몬스터 (\d+)-/.exec(name || ''); const st = m ? +m[1] : 0;
    return st >= 7 ? 'elder-dragon' : st >= 5 ? 'dragon' : st === 4 ? 'razorbeak' : null;
  }
  function source(u) {
    const [kind, id] = u.monster ? ['monsters', monsterKey(u.name)] : ['champions', u.champ];
    if (!id) return null;
    if (TL.localModels.has(kind, id)) return { key: 'local:' + kind + '/' + id, load: async () => { const url = URL.createObjectURL(await TL.localModels.get(kind, id)); return { url, release: () => URL.revokeObjectURL(url) }; } };
    const url = !u.monster && TL.models.champion(id);
    return url ? { key: url, load: async () => ({ url }) } : null;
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
        n.querySelectorAll('.ar-hp,.ar-mp,.ar-st,.ar-it').forEach(x => x.style.setProperty('--head', view.head(4, 3, h).toFixed(1) + '%'));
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
        // Units outside the fight: [{ id, champ, star, side, at: [x, z] in game units, node }]
        statics(list) {
          still = list.map(u => { const s = source(u); if (!s) return null; const [x, z] = view.spotAt(u.at); return { ...s, id: 's:' + u.id, side: u.side, star: u.star, x, z, at: u.at, node: u.node }; }).filter(Boolean);
          if (stage) stage.statics(still); else if (still.length && enabled() && !opening) open();
        },
        stop: close,
      };
    },
  };
})(window.TL);
