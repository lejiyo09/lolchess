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
      let stage = null, last = null, speed = 1, over = false, token = 0;
      const units = res.units.map(u => { const s = source(u); return s && { id: u.id, side: u.side, star: u.star, ...s }; }).filter(Boolean);
      const clear = () => { field.classList.remove('has3d'); Object.values(nodes).forEach(n => n.classList.remove('is3d')); };
      const conv = f => f.u.map(([id, r, c, , , , al]) => [id, ...view.spot(r, c), al]);
      async function open() {
        const t = ++token;
        try {
          await TL.loadModelViewer(); if (t !== token) return;
          field.classList.add('has3d');
          stage = window.TFT_BATTLE_STAGE(field, view, units, { onReady: (id, h) => {
            const n = nodes[id]; if (!n) return; n.classList.add('is3d');
            // draw() rewrites the node's own style, so --head goes on the bars; the middle row is close enough for all of them
            n.querySelectorAll('.ar-hp,.ar-mp,.ar-st').forEach(x => x.style.setProperty('--head', view.head(4, 3, h).toFixed(1) + '%'));
          }, onFail: clear });
          if (last) over ? stage.end(conv(last)) : stage.frame(conv(last), [], speed);
        } catch (e) { stage = null; clear(); } // no WebGL or no viewer script → portraits
      }
      const close = () => { token++; stage?.stop(); stage = null; clear(); };
      if (button) {
        button.hidden = !units.length; const mark = () => { button.classList.toggle('primary', enabled()); button.setAttribute('aria-pressed', enabled()); }; mark();
        button.onclick = () => { TL.state.settings.battle3d = !enabled(); TL.save(); mark(); enabled() ? open() : close(); };
      }
      if (units.length && enabled()) open();
      return {
        frame(f, sp) { last = f; speed = sp; stage?.frame(conv(f), f.e, sp); },
        end(f) { last = f; over = true; stage?.end(conv(f)); },
        stop: close,
      };
    },
  };
})(window.TL);
