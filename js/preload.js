/* TFT Lab — fetches pictures and models before the player gets to them, most urgent first.
   Pictures stay in the browser through sw.js, models through TL.models.bytes. */
'use strict';
(function (TL) {
  const keep = []; // small pictures the game shows all the time stay decoded
  const lane = (atOnce, wait) => { const jobs = []; let running = 0; return { jobs, get left() { return jobs.length + running; },
    pump() { while (running < atOnce && jobs.length && !wait()) { running++; jobs.shift()().catch(() => {}).then(() => { running--; this.pump(); }); } } }; };
  const pictures = lane(4, () => false), models = lane(3, () => TL.models.urgent > 0); // two hosts, two queues
  const pump = () => { pictures.pump(); models.pump(); };
  let started = false;
  const seen = new Set();
  const picture = (src, hold, urgent) => { if (!src || seen.has(src)) return; seen.add(src); const job = () => new Promise(ok => {
    const i = new Image(); if (!urgent) i.fetchPriority = 'low'; i.decoding = 'async'; i.onload = () => { if (hold) { keep.push(i); i.decode?.().catch(() => {}); } ok(); }; i.onerror = () => { seen.delete(src); ok(); }; i.src = src; });
    urgent ? pictures.jobs.unshift(job) : pictures.jobs.push(job); };
  const model = url => { if (url && !seen.has(url)) { seen.add(url); models.jobs.push(async () => { if (!await TL.models.kept(url)) await TL.models.bytes(url, true); }); } };
  // Every picture the game's own style sheet names (HUD, frames, buttons), read from the file's text: the browser's list of rules is slow to write out
  const styled = async () => { const link = document.querySelector('link[href*="ingame.css"]'); if (!link || location.protocol === 'file:') return [];
    try { return [...new Set([...(await (await fetch(link.href)).text()).matchAll(/url\(["']?((?:https:|\.\.\/)[^"')]+)["']?\)/g)].map(m => new URL(m[1], link.href).href))]; } catch (e) { return []; } };
  const thrifty = () => navigator.connection?.saveData;

  /* What the next minute can bring: opened models for these units, and the shop's pictures. Called after the simulator draws. */
  let timer = 0, said = '';
  function near(s, monsters = []) {
    if (!s || !Array.isArray(s.shop)) return;
    const shop = s.shop.filter(id => TL.data.champ(id)), opp = s.bots?.[s.nextOpp]?.board || [];
    const units = [...shop, ...opp.map(u => u.champ), ...(s.board || []).map(u => u.champ), ...(s.bench || []).filter(Boolean).map(u => u.champ)].map(champ => ({ champ }));
    const word = [...monsters.map(m => m.name), ...units.map(u => u.champ)].join(); if (word === said) return; said = word;
    shop.slice().reverse().forEach(id => picture(TL.img.champSplash(id), false, true)); pump();
    clearTimeout(timer); timer = setTimeout(() => TL.battle3d.warm([{ tactician: true }, ...monsters, ...units]), 60);
  }
  function start() { // once: soon after the app opens, or with the simulator
    if (started) return; started = true;
    styled().then(l => { l.forEach(u => picture(u, true, true)); pump(); });
    const M = window.TFT_MODELS || {}, champs = TL.data.champs().slice().sort((a, b) => a.cost - b.cost), packed = location.protocol !== 'file:', url = (kind, id) => packed ? TL.models.file(kind, id) : null;
    if (packed || TL.localModels.count) TL.loadModelViewer().catch(() => {});
    champs.forEach(c => picture(TL.img.champ(c.id), true)); (TL.data.items?.() || []).forEach(i => picture(TL.img.item(i.id), true));
    model(url('tacticians', 1)); { const t = url('tacticians', 1); if (t && !thrifty()) ['.more', '.dance'].forEach(x => model(t.replace(/\.glb(?=\?|$)/, x + '.glb'))); } // and their emotes
    if (!thrifty()) {
      champs.forEach(c => picture(TL.img.champIcon(c.id)));
      champs.forEach(c => { picture(TL.img.champSplash(c.id)); if (!TL.localModels.has('champions', c.id)) model(url('champions', c.id)); });
      Object.values(packed && M.monsters || {}).forEach(model);
      (TL.data.augs?.() || []).forEach(a => picture(TL.img.aug(a.id)));
    }
    pump();
  }
  TL.preload = { start, near, pump, get left() { return [pictures.left, models.left]; } };
})(window.TL);
