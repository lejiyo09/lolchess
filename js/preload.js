/* TFT Lab — fetches pictures and models before the player gets to them, most urgent first.
   Pictures stay in the browser through sw.js, models through TL.models.bytes. */
'use strict';
(function (TL) {
  const keep = []; // small pictures the game shows all the time stay decoded
  const lane = (atOnce, wait) => { const jobs = []; let running = 0; return { jobs, get left() { return jobs.length + running; },
    pump() { while (running < atOnce && jobs.length && !wait()) { running++; jobs.shift()().catch(() => {}).then(() => { running--; this.pump(); }); } } }; };
  const fighting = () => TL.current === 'sim' && TL.state?.sim?.phase === 'combat'; // nothing is fetched or opened for later while a fight runs
  const pictures = lane(4, fighting), models = lane(3, () => TL.models.urgent > 0 || fighting()); // two hosts, two queues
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
  let timer = 0, said = ''; const forms = u => [TL.battle3d.FORMS[u.champ], TL.battle3d.BIAS[u.champ]].filter(Boolean).map(champ => ({ champ, fights: u.fights }));
  function near(s, monsters = [], coming = []) { // coming: who stands on the stage of the next round
    if (!s || !Array.isArray(s.shop)) return;
    const shop = s.shop.filter(id => TL.data.champ(id)), opp = s.bots?.[s.nextOpp]?.board || [];
    // Who fights next comes first, then what the shop offers: on a slow device the opponent's models were still being opened when the fight had begun
    const fights = [...(s.board || []), ...opp].map(u => u.champ), units = [...fights.map(champ => ({ champ, fights: true })), ...[...shop, ...(s.bench || []).filter(Boolean).map(u => u.champ)].map(champ => ({ champ }))], tac = s.bots?.[s.nextOpp]?.tac;
    if (!s.phase || s.phase === 'planning') TL.abilityFx?.prep?.([...opp, ...(s.board || [])].map(u => u.champ)); if (fighting()) return; pump();
    const word = [...monsters.map(m => m.name), ...units.map(u => u.champ), ...coming.map(u => u.champ || u.tac)].join(); if (word === said) return; said = word;
    shop.slice().reverse().forEach(id => picture(TL.img.champSplash(id), false, true)); pump();
    clearTimeout(timer); timer = setTimeout(() => TL.battle3d.warm([{ tactician: true }, ...monsters, ...units.filter(u => u.fights), ...(tac ? [{ tactician: true, tac }] : []), ...units.filter(u => u.fights).flatMap(forms), ...coming, ...units.filter(u => !u.fights), ...units.filter(u => !u.fights).flatMap(forms)]), 60);
  }
  /* Everything a game without internet needs: the app's own pictures, the models, and the pictures from Riot and CommunityDragon.
     all: also what only the collection shows (every arena). */
  const CD = 'https://raw.communitydragon.org/16.24/', UX = CD + 'game/assets/ux/tft/', FONT = CD + 'plugins/rcp-be-lol-game-data/global/default/assets/ux/fonts/texticons/tft/';
  const abs = u => new URL(u, document.baseURI).href;
  // Models, how they dance after a won fight, the tactician's emotes; all: also the clips only the collection's viewer plays
  const modelList = async all => { const M = window.TFT_MODELS || {}, own = Object.values(M).flatMap(g => g && typeof g === 'object' ? Object.values(g) : []).filter(x => typeof x === 'string'), clips = await json('assets/models/clips.json') || [];
    const other = x => { const m = /\/tacticians\/(\d+)\./.exec(x); return !all && m && m[1] !== '1' && m[1] !== TL.tactician.mine(); }; // of the tacticians only one's own and the River Sprite, unless all is asked for
    return [...own, ...clips.filter(x => all || /\.dance\.|\/tacticians\//.test(x))].filter(x => !other(x)); };
  function remote(all) {
    const l = [], add = (...u) => u.forEach(x => x && /^https:/.test(x) && l.push(x)), champs = TL.data.champs();
    champs.forEach(c => { add(TL.img.champ(c.id), TL.img.champIcon(c.id), TL.img.ability(c.id), TL.img.champSplash(c.id), TL.ui.roleIcon(c).match(/src="([^"]+)/)?.[1]);
      const m = TL.cdragonModel?.(c.id); if (m) JSON.stringify(m, (k, v) => { if (typeof v === 'string' && /\.(png|skn)$/.test(v)) add(/^https:/.test(v) ? v : (m.base || '') + v); return v; }); });
    { const m = TL.cdragonModel('meep'); add(m.base + m.skn, m.base + m.map, TL.img.item(TL.HORN), TL.img.INSTRUMENT); }
    (TL.data.items() || []).forEach(i => add(TL.img.item(i.id))); (TL.data.augs?.() || []).forEach(a => add(TL.img.aug(a.id)));
    { const m = !TL.models.file('champions', 'nidalee-cougar') && TL.cdragonModel('nidalee-cougar'); if (m) JSON.stringify(m, (k, v) => { if (typeof v === 'string' && /\.(png|skn)$/.test(v)) add(/^https:/.test(v) ? v : (m.base || '') + v); return v; }); }
    add(...(TL.client?.ART || []), ...(TL.history?.ART || []), ...(TL.tour?.art(all) || []), ...(all ? TL.tactician.list() : [TL.tactician.mine()]).map(id => TL.img.tactician(id)));
    add(TL.img.TACICON, TL.img.DUMMY, TL.tactician.face(), TL.img.tactician('1'), ...TL.tactician.list().map(TL.tactician.face), ...(TL.abilityFx?.ART || []), ...(TL.traitFx?.STAR_ART || []), ...(TL.mixer?.ART || []), ...(TL.hud?.ART || []), ...(TL.ingame?.ART || []), ...(TL.tactician?.ART || []), ...TL.arena.art(), ...TL.arena.pics(), ...(TL.arenaCast?.ART || []), ...(TL.vfx?.art?.() || []), ...(TL.traitOn?.ART || []));
    for (const st of ['current', 'upcoming', 'defeat', 'victory']) { ['minions', 'krugs', 'wolves', 'raptors', 'dragon', 'elder', 'herald', 'swords'].forEach(n => add(`${UX}stageicons/${n}${st}.png`));
      add(`${UX}stageicons/augment_${st === 'upcoming' ? 'up_coming' : st}.png`); if (st !== 'victory') add(`${UX}stageicons/draft${st}.png`); if (st !== 'defeat') add(`${UX}stageicons/encounter_${st}.png`); }
    add(FONT + 'statbaseattack.png', ...(TL.ranked?.ART || [])); if (all) (TL.data.arenas?.() || []).forEach(a => add(TL.img.arena(a.id)));
    return [...new Set(l)];
  }
  const json = async u => { try { return await (await fetch(u)).json(); } catch (e) { return null; } }, own = async () => Object.keys(await json('assets/files.json') || {});
  // The client files behind what tacticians always wear (assets/tacfx) and behind their own booms (assets/boomfx): only one's own, all of them would be some 185 MB
  // … and the boom and the portal that were chosen: the client's own files, read when they are played
  const chosen = async () => {
    const at = 'https://raw.communitydragon.org/16.24/game/loadouts/', b = TL.tactician.worn().split(':'), out = ['vfxdefinition', 'resourcebin'].map(x => `${at}tftzoomskins/${TL.tactician.wornGate() || TL.tactician.GATE}.${x}.bin.json`);
    if (TL.tactician.TIED[b[0]]) out.push(`assets/boomfx/${TL.tactician.TIED[b[0]]}.json`); else if (+b[0]) { const x = (await json('assets/booms.json'))?.list.find(x => x.id === +b[0]), t = x?.tiers.find(t => t.n === +b[1]) || x?.tiers.at(-1); if (x) out.push('assets/booms.json', `${at}tftdamageskins/${x.f}.vfxdefinition.bin.json`, t.in && `${at}tftdamageskins/${x.f}_tier${(t.item % 1000 - 1) % 3 + 1}.resourcebin.bin.json`); }
    return out;
  };
  const worn = async () => { const id = TL.tactician.mine(), files = [TL.TACFX?.has(String(id)) && `assets/tacfx/${id}.json`, TL.tactician.OWN[id] && `assets/boomfx/${id}.json`, ...await chosen()].filter(Boolean), l = await Promise.all(files.map(u => fetch(u).then(r => r.ok ? r.text() : '', () => '')));
    return files.map(abs).concat(l.flatMap(t => { const worn = /AttachedMesh/.test(t); return [...t.matchAll(/"((?:assets|data)\/[^"]+\.(tex|dds|scb|sco|skn|skl|anm))(?:#[^"]*)?"/gi)].filter(m => worn || !/^"skn|^"skl/.test(t.slice(m.index - 6, m.index))).map(m => 'https://raw.communitydragon.org/16.24/game/' + m[1].toLowerCase().replace(/\.(tex|dds)$/, '.png')).concat([...t.matchAll(/"ue\/([^"]+\.png)"/g)].map(m => 'https://explore.communitydragon.org/tft/19.2/tft/plugins/gamefeatures/' + m[1].toLowerCase())); })); };
  // The films: all of them only when everything is asked for (some 54 MB), otherwise one's own arena and tactician
  const clips = all => [...(TL.arena.films?.(all) || []), ...[...(TL.finisher?.CLIPS || [])].filter(id => all || id === String(TL.tactician.mine())).map(TL.finisher.reel)].map(id => `assets/clips/${id}.webm`);
  const list = async all => { const m = await modelList(all), aura = await worn(); return [...new Set([...aura, ...(await own()).map(abs), ...clips(all).map(abs), ...(await styled()).filter(u => /^https:/.test(u)), ...remote(all)])].map(url => ({ url })).concat(m.map(url => ({ url: abs(url), model: url }))); };
  const canKeep = () => location.protocol !== 'file:' && 'caches' in window && 'serviceWorker' in navigator;
  async function missing(all) { // → { total, todo }
    const have = new Set(); for (const k of (await caches.keys()).filter(k => /^tft-(lab|art|models)-/.test(k))) (await (await caches.open(k)).keys()).forEach(r => have.add(r.url));
    const l = await list(all); return { total: l.length, todo: l.filter(x => !have.has(x.model ? new URL(TL.models.fresh(x.model), location.href).href : x.url) && !gone.has(x.url)) };
  }
  const gone = new Set(); // not published (any more): nothing to wait for
  async function grab(x) { // the service worker keeps what passes through it; before it is in charge the page does it
    if (x.model) return TL.models.bytes(x.model, true);
    const mine = x.url.startsWith(location.origin), r = await fetch(x.url, mine ? { cache: 'reload' } : { mode: 'cors', credentials: 'omit' });
    if (!r.ok) { if (r.status === 404 || r.status === 403) gone.add(x.url); throw new Error(x.url + ' ' + r.status); }
    if (navigator.serviceWorker.controller) return r.arrayBuffer();
    return (await caches.open(!mine || /\/assets\/(splashes|faces|augments|clips)\//.test(x.url) ? 'tft-art-1' : 'tft-lab-' + TL.APP_VERSION)).put(x.url, r);
  }
  // Fetches all that is missing. say(done, total) as it goes → what could not be fetched
  let saving = null;
  const save = (say = () => {}, all = true) => saving ||= (async () => {
    navigator.storage?.persist?.().catch(() => {}); const { total, todo } = await missing(all); let done = total - todo.length, k = 0; const failed = []; say(done, total);
    const playing = () => !all && TL.current === 'sim' && TL.state?.sim; // while a game runs one after the other, with pauses
    await Promise.all(Array.from({ length: 6 }, async (_, lane) => { while (k < todo.length) { while (fighting() || lane && playing()) await new Promise(r => setTimeout(r, 800)); if (playing()) await new Promise(r => setTimeout(r, TL.pace?.light ? 700 : 120)); if (k >= todo.length) break; const x = todo[k++]; try { await grab(x); } catch (e) { if (!gone.has(x.url)) failed.push(x.url); } say(++done - failed.length, total); } }));
    await TL.vfx?.keep?.(); return failed;
  })().finally(() => { saving = null; });

  function tactician() { // the chosen one, with its emotes
    const t = location.protocol !== 'file:' && TL.models.file('tacticians', TL.tactician.mine()); picture(TL.tactician.face(), true); if (t) { model(t); if (!thrifty()) ['.more', '.dance'].forEach(x => model(t.replace(/\.glb(?=\?|$)/, x + '.glb'))); } pump();
  }
  function start() { // once: soon after the app opens, or with the simulator
    if (started) return; started = true;
    styled().then(l => { l.forEach(u => picture(u, true, true)); pump(); });
    const M = window.TFT_MODELS || {}, champs = TL.data.champs().slice().sort((a, b) => a.cost - b.cost), packed = location.protocol !== 'file:', url = (kind, id) => packed ? TL.models.file(kind, id) : null;
    if (packed || TL.localModels.count) TL.loadModelViewer().catch(() => {});
    champs.forEach(c => picture(TL.img.champ(c.id), true)); (TL.data.items?.() || []).forEach(i => picture(TL.img.item(i.id), true));
    tactician();
    if (!thrifty()) {
      champs.forEach(c => { picture(TL.img.champIcon(c.id)); picture(TL.img.ability(c.id)); });
      champs.forEach(c => { picture(TL.img.champSplash(c.id)); if (!TL.localModels.has('champions', c.id)) model(url('champions', c.id)); });
      Object.values({ ...TL.battle3d.FORMS, ...TL.battle3d.BIAS }).forEach(id => model(url('champions', id)));
      Object.values(packed && M.monsters || {}).forEach(model);
      (TL.data.augs?.() || []).forEach(a => picture(TL.img.aug(a.id)));
    }
    pump();
    // Then whatever is still missing for a game without internet, once nothing else is waiting
    if (canKeep() && !thrifty()) { const later = async () => { if (pictures.left || models.left || TL.models.urgent) return setTimeout(later, 3000); if (!navigator.onLine) return;
      const failed = await save(undefined, false).catch(() => ['?']); if (!failed.length && !localStorage.getItem('tft-lab-offline')) { try { localStorage.setItem('tft-lab-offline', '1'); } catch (e) { /* full */ } TL.toast?.('오프라인 저장 완료 — 이제 인터넷 없이도 열려.', 'ok'); } }; setTimeout(later, 3000); }
  }
  TL.offline = { can: canKeep, missing, save };
  TL.preload = { tactician, start, near, pump, get left() { return [pictures.left, models.left]; } };
})(window.TL);
