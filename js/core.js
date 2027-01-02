/* TFT Lab — core: utilities, persistence (localStorage + IndexedDB), data manager, game engine helpers.
   Plain scripts (no modules) so index.html runs from file:// and GitHub Pages alike. */
'use strict';
window.TL = window.TL || {};
(function (TL) {
  const APP_VERSION = '2.80.0';
  TL.APP_VERSION = APP_VERSION;
  /* A device that cannot keep up with the screen draws the field an even 30 times a second instead of as often as it just manages: everything that moves on the field asks here, so that
     all of it is drawn in the same frames. js/vendor/model-viewer.min.js decides who is slow */
  TL.pace = { low: false, until: 0, /* low: a device that cannot keep up in a fight. It draws 30 pictures a second there and on the carousel; between fights as many as it can, unless that has just proved too much (until) */ get slow() { return this.low && (performance.now() < this.until || TL.current === 'sim' && /^(combat|carousel)$/.test(TL.state?.sim?.phase || '')); }, light: false, /* light: effects are drawn in the size of the page, not finer */ fine(k) { return this.light ? Math.max(.6, k / Math.min(2, Math.max(1, devicePixelRatio || 1))) : k; }, at: 0, now: -1, go: true, turn(t) { if (!this.slow) return true; if (t !== this.now) { this.now = t; this.go = t - this.at > 28 || t < this.at; if (this.go) this.at = t; } return this.go; } };
  TL.THIEF = 'thiefs-gloves';
  TL.views = TL.views || {};

  /* ---------------- utils ---------------- */
  TL.$ = (s, r = document) => r.querySelector(s);
  TL.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  /* Redraw a part of the page and touch only what is different: what stays the same keeps its element, so no picture is loaded again, no animation starts
     over and nothing blinks. An element is the same if tag and name (id, place, content) are. Handlers are taken off everything, as with fresh elements. */
  {
    const NAMES = ['id', 'data-r', 'data-uid', 'data-pos', 'data-slot', 'data-buy', 'data-scout', 'data-item', 'data-cons', 'data-trait', 'data-aug', 'data-mon', 'data-tac', 'src'], HANDLERS = ['onclick', 'oncontextmenu', 'ondragstart', 'ondragover', 'ondragleave', 'ondrop', 'onkeydown', 'oninput', 'onpointerenter', 'onpointerleave', 'onscroll', 'ontoggle'];
    const OWN = '.ig-home,#sBoard,#sBench,.ig-golds,.ig-count,.ig-orbs,.ig-tacs,#sSel,#sMeter,#rTimer,.combat-panel,.lb-field', FORM = ['INPUT', 'SELECT', 'TEXTAREA'], MARKS = ['is3d', 'item-in', 'item-wait', 'unit-in'], VARS = ['--head', '--in']; // OWN: filled by somebody else; MARKS, VARS: put on afterwards
    const ORDER = new Map(NAMES.map((n, i) => [n, i])), marked = v => VARS.some(x => v.includes(x));
    const stamp = n => { if (n.nodeType !== 1) return n.nodeType; let k = n.tagName; const l = n.attributes; let got = null; for (let i = 0; i < l.length; i++) { const at = ORDER.get(l[i].name); if (at !== undefined) (got ||= [])[at] = '|' + l[i].value; } if (got) k += got.join(''); /* in the order of NAMES */ if (n.classList.contains('sc')) k += n.title + n.className; else if (k === n.tagName) k += '.' + (n.classList[0] || ''); n._k = k; n._a = n.tagName === 'IMG' && n.className; for (const c of n.childNodes) if (c.nodeType === 1) stamp(c); return k; };
    const keyOf = n => n.nodeType === 1 ? n._k : n.nodeType;
    const attrs = (a, b) => {
      if (a.tagName === 'IMG' && a._a === b._a) return; // the same picture; it may have fallen back to another one
      const la = a.attributes, lb = b.attributes; // plain loops: this runs for every element of the page at every redraw
      for (let i = la.length; i--;) { const n = la[i].name; if (n !== 'style' && n !== 'class' && !b.hasAttribute(n)) a.removeAttribute(n); }
      for (let i = 0; i < lb.length; i++) { const { name: n, value: v } = lb[i]; if (n !== 'style' && n !== 'class' && a.getAttribute(n) !== v) a.setAttribute(n, v); }
      const had = a.getAttribute('class') || '', now = b.getAttribute('class') || ''; if (had !== now) { const cls = [now, ...MARKS.filter(c => a.classList.contains(c))].join(' ').trim(); if (had !== cls) a.setAttribute('class', cls); }
      if (a.id === 'rBar' || a.classList.contains('ig')) return; // sized by the clock and by the window
      const live = a.getAttribute('style'), css = (b.getAttribute('style') || '') + (live && marked(live) ? VARS.map(v => { const x = a.style?.getPropertyValue(v); return x ? `;${v}:${x}` : ''; }).join('') : ''); if ((a._css ?? '') !== css || live !== (a._live ?? null)) { css ? a.setAttribute('style', css) : a.removeAttribute('style'); a._css = css; a._live = a.getAttribute('style'); }
    };
    const sync = (a, b) => {
      if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
      for (const h of HANDLERS) if (a[h]) a[h] = null; a.unit3d = undefined; attrs(a, b); a._a = b._a; if (!a.matches(OWN)) kids(a, b);
    };
    const kids = (el, from) => {
      const old = [...el.childNodes], want = [...from.childNodes], used = new Set(); let start = 0;
      const pairs = want.map(b => { const k = keyOf(b); if (FORM.includes(b.tagName)) return null; for (let i = start; i < old.length; i++) if (!used.has(i) && keyOf(old[i]) === k) { used.add(i); while (used.has(start)) start++; return old[i]; } return null; });
      old.forEach((n, i) => { if (!used.has(i)) n.remove(); });
      let at = el.firstChild; want.forEach((b, i) => { const a = pairs[i]; if (!a) return el.insertBefore(b, at); if (a === at) at = at.nextSibling; else el.insertBefore(a, at); sync(a, b); });
    };
    TL.morph = (el, html) => { const t = document.createElement('template'); t.innerHTML = html; for (const c of t.content.childNodes) stamp(c); kids(el, t.content); };
  }
  // The dots of a picture, w by h. Read from a canvas kept in the computer's own memory, or every reading would wait for the graphics chip.
  // A picture that may not be read spoils the canvas for all that follow: then it is given up and the next one gets a new one
  let desk = null; TL.dots = (im, w, h) => { desk ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const c = desk.canvas; if (c.width < w || c.height < h) { c.width = Math.max(w, c.width); c.height = Math.max(h, c.height); } try { desk.clearRect(0, 0, w, h); desk.drawImage(im, 0, 0, w, h); return desk.getImageData(0, 0, w, h); } catch (e) { desk = null; throw e; } };
  TL.esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  TL.uid = (p = 'id') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  TL.clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  TL.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  TL.today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  TL.fmtDate = iso => { try { return new Date(iso).toLocaleString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; } };
  TL.rand = (n) => Math.floor(Math.random() * n);
  TL.pick = arr => arr[TL.rand(arr.length)];
  TL.shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = TL.rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  TL.sum = arr => arr.reduce((s, x) => s + (Number(x) || 0), 0);
  TL.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  TL.download = (name, obj, type = 'application/json') => {
    const blob = obj instanceof Blob ? obj : new Blob([typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2)], { type });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  TL.readFile = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(file); });
  TL.statusPill = st => `<span class="pill st st-${TL.esc(st)}" title="${TL.esc(st + ' — ' + ((TL.data && TL.data.statusLegend()[st]) || st))}">${TL.esc(({ live: '라이브', pbe: 'PBE', preview: '미리보기', carryover: '이전 패치 유지', unverified: '미확인', 'training-model': '훈련 모델', 'live-stats': '라이브 통계', 'historical-stats': '이전 패치 통계', 'partial-live': '19.2 일부 반영', verified: '확인됨', model: '모델' })[st] || st)}</span>`;

  /* ---------------- game art (bundled assets; graceful text fallback) ---------------- */
  const ASSET_SETS = {};
  const TFT_DDRAGON_VERSION = '16.24.1';
  const assetHas = (kind, id) => { const A = window.TFT_ASSETS || {}; if (!ASSET_SETS[kind]) ASSET_SETS[kind] = new Set(A[kind] || []); return ASSET_SETS[kind].has(id); };
  const own = (kind, id) => { const f = (window.TFT_ART || {})[kind]?.[id]; return f ? `assets/${kind}/${f}.webp` : null; }; // the game's pictures that come with the app (tools/import_art.py)
  /* The name the player goes by, everywhere: this room's, the account's, the one typed last. '나' is only what the record book starts with */
  TL.myName = () => { const g = TL.state.settings, own = g.playerName; return TL.state.sim?.mp?.name || TL.online?.state?.me?.name || g.mpName || (own && own !== '나' ? own : '') || '전략가'; };
  TL.img = {
    champSplash(id) {
      if (own('splashes', id)) return own('splashes', id);
      const c = TL.data && TL.data.champ && TL.data.champ(id);
      const base = c && c.formOf ? TL.data.champByName(c.formOf) : c;
      const file = (window.TFT_ASSETS || {}).championSplashes?.[id] || (base?.apiName ? base.apiName + '_Splash.png' : null);
      return file ? `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-champion/${encodeURIComponent(file)}` : null;
    },
    // Augment icons: Data Dragon, by the augment's own api name; the exceptions are listed in assets/index.js ('' = no published icon)
    aug(id) {
      const a = TL.data?.aug?.(id); if (!a) return null; if (own('augments', id)) return own('augments', id);
      const file = (window.TFT_ASSETS || {}).augmentIcons?.[id] ?? a.apiName; if (!file) return null;
      return file.startsWith('ex:') ? `https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/${file.slice(3)}.png` : file.startsWith('cd:') ? `https://raw.communitydragon.org/16.24/game/assets/maps/tft/icons/augments/hexcore/${file.slice(3)}.png`
        : `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-augment/${encodeURIComponent(file)}.png`;
    },
    // The ability's own icon (js/ability-icons.js), else the champion's portrait
    ability(id) {
      const c = TL.data?.champ?.(id), f = (window.TFT_ABILITY_ICONS || {})[c?.formOf ? TL.data.champByName(c.formOf)?.id : id] || (window.TFT_ABILITY_ICONS || {})[id]; if (!f) return this.champIcon(id); const p = f.slice(3);
      return f.startsWith('dd:') ? `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/${p}` : f.startsWith('cd:') ? `https://raw.communitydragon.org/16.24/game/assets/characters/${p}` : `https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/champions/${p}`;
    },
    champIcon(id) {
      if (TL.data && TL.data.champ && TL.data.champ(id)?.formOf && assetHas('champions', id)) return `assets/champions/${id}.webp`;
      const c = TL.data && TL.data.champ && TL.data.champ(id);
      const base = c && c.formOf ? TL.data.champByName(c.formOf) : c;
      if (own('faces', id)) return own('faces', id);
      const indexed = (window.TFT_ASSETS || {}).championIcons?.[id];
      const file = indexed || (base?.apiName ? base.apiName + '.png' : null);
      return file ? `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-champion/${encodeURIComponent(file)}` : TL.img.champ(id);
    },
    champ(id) {
      if (assetHas('champions', id)) return `assets/champions/${id}.webp`;
      const c = TL.data && TL.data.champ && TL.data.champ(id); const base = c && c.formOf && TL.data.champByName(c.formOf); // transformation forms use the base portrait
      return base && assetHas('champions', base.id) ? `assets/champions/${base.id}.webp` : null;
    },
    arena(id) {
      const a = TL.data && TL.data.arena && TL.data.arena(id); if (!a) return null;
      if (a.assetPath) return a.assetPath;
      if (assetHas('arenas', String(a.id))) return `assets/arenas/${a.id}.webp`;
      const image = a.image || {};
      return image.url || (image.full ? `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-arena/${encodeURIComponent(image.full)}` : null);
    },
    arenaBackground(id) {
      const a = TL.data && TL.data.arena && TL.data.arena(id); if (!a) return null;
      const bg = a.background || {};
      if (bg.assetPath) return bg.assetPath;
      if (bg.url) return bg.url;
      if (bg.file) return `assets/arenas/${bg.file}`;
      if (a.backgroundPath) return a.backgroundPath;
      return null;
    },
    tactician(id) {
      const t = TL.data && TL.data.tactician && TL.data.tactician(id); if (!t) return null;
      if (t.assetPath) return t.assetPath;
      if (assetHas('tacticians', String(t.id))) return `assets/tacticians/${t.id}.webp`;
      const image = t.image || {};
      return image.url || (image.full ? `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-tactician/${encodeURIComponent(image.full)}` : null);
    },
    TACICON: 'https://raw.communitydragon.org/16.24/game/assets/characters/pettftavatar/hud/icon_tft_avatar_blue.png', // the River Sprite's round portrait, as the game shows it in the player list
    DUMMY: 'https://explore.communitydragon.org/tft/19.1/tft/plugins/gamefeatures/character_tftdebug_dummy_base/content/ui/tfttrainingdummy.png', // the client's picture of the Training Dummy (no model of it is available)
    /* A thing on the field without a champion: its picture where there is one, otherwise the first letters of its name */
    thing: u => u.name === '훈련 봇' ? `<img class="ar-mon dum" src="${TL.img.DUMMY}" alt="" draggable="false">` : u.face ? `<img class="ar-mon stat" src="${TL.img.champ(u.face)}" alt="" draggable="false">` : `<span class="ar-mon">${TL.esc((u.name || '?').slice(0, 2))}</span>`,
    INSTRUMENT: `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-trait/DA_MysticInstrument19.png`, // The Songbringer's Mystical Instruments in the shop
    traitByName(name) { const t = TL.data.trait(/^(Rising Star|Superstar)$/.test(name) ? 'Indie' : name); return t && assetHas('traits', t.id) ? `assets/traits/${t.id}.svg` : null; },
    item(id) {
      const it = TL.data.item(id); if (!it) return null;
      if (assetHas('items', id)) return `assets/items/${id}.webp`;
      if (id === TL.SCROLL.beast || id === TL.SCROLL.prayer) return (window.TFT_CONSUMABLE_ASSETS || {})[id === TL.SCROLL.beast ? 'scrollBeast' : 'scrollPrayer'];
      if (id === TL.HORN) return `https://ddragon.leagueoflegends.com/cdn/${TFT_DDRAGON_VERSION}/img/tft-item/DA_Bard19_UniqueItem.png`;
      return it.type === 'emblem' && it.grantsTrait ? TL.img.traitByName(it.grantsTrait) : null;
    },
  };
  TL.models = {
    arena(id) { return (window.TFT_MODELS || {}).arenas?.[String(id)] || null; },
    tactician(id) { return (window.TFT_MODELS || {}).tacticians?.[String(id)] || null; },
    // Bytes of a packed model: once fetched they stay in the browser, for all later versions of the app too (until assets/models/index.js gets a new v)
    // A packed model that was made anew has another address, or the old one would stay for good
    fresh: url => /\/(rell|sett|teemo)\.(\w+\.)?glb$/.test(url) ? url + '?2' : url,
    bytes(url, low) { url = TL.models.fresh(url); // low: fetched ahead, gives way to what the screen waits for
      if (!low) { TL.models.urgent++; const done = () => { if (!--TL.models.urgent) TL.preload?.pump(); }; const p = TL.models.bytes(url, true); p.then(done, done); return p; }
      const busy = TL.models.busy; if (busy.has(url)) return busy.get(url).then(b => b.slice(0));
      const p = (async () => {
        let box = null; const name = 'tft-models-' + ((window.TFT_MODELS || {}).v || 1); try { box = await caches.open(name); } catch (e) { /* not allowed here */ }
        const had = await box?.match(url).catch(() => null); if (had) return had.arrayBuffer();
        const r = await fetch(url, { priority: TL.models.urgent ? 'high' : 'low' }); if (!r.ok) throw new Error('model ' + r.status);
        const buf = await r.arrayBuffer(); box?.put(url, new Response(buf.slice(0))).catch(() => {}); return buf;
      })();
      busy.set(url, p); p.finally(() => busy.delete(url)).catch(() => {}); return p.then(b => b.slice(0));
    },
    busy: new Map(), urgent: 0,
    async kept(url) { try { return !!await (await caches.open('tft-models-' + ((window.TFT_MODELS || {}).v || 1))).match(TL.models.fresh(url)); } catch (e) { return false; } },
    file(kind, id) { return location.protocol === 'file:' ? null : (window.TFT_MODELS || {})[kind]?.[String(id)] || null; },
    champion(id) { return (window.TFT_MODELS || {}).champions?.[String(id)] || null; },
    expected(kind, id) { return `assets/models/${kind}/${id}.glb`; },
  };
  /* Some augment icons are published only as the client's mask: red is the sign, blue the light round it. The client colours it by tier; the shades here are measured on the finished icons of Data Dragon */
  const TINT = { Silver: ['#c7f9ff', '#5c8591'], Gold: ['#fbf2b4', '#8f7e13'], Prismatic: ['#f3dcff', '#7a63b8'] }, tint = tier => {
    if (typeof document !== 'undefined' && document.body && !document.getElementById('augTints')) document.body.insertAdjacentHTML('beforeend', `<svg id="augTints" width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(TINT).map(([k, [a, b]]) => `<filter id="aug${k}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0" result="m"/><feImage preserveAspectRatio="none" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" preserveAspectRatio="none"><linearGradient id="g" x2="0" y2="1"><stop offset=".28" stop-color="${a}"/><stop offset=".62" stop-color="${b}"/></linearGradient><path fill="url(#g)" d="M0 0h9v9H0z"/></svg>`)}" result="g"/><feComposite in="g" in2="m" operator="in" result="c"/><feFlood flood-color="#1d1d1c"/><feComposite in="c" operator="over"/></filter>`).join('')}</svg>`);
    return tier;
  };
  TL.ui = {
    // The client's role icons; its files call a Marksman 'carry' and an Assassin 'reaper'
    roleIcon(c) { const m = (c.role || '').match(/^(Attack|Magic|Hybrid) (\w+)$/); return m ? `<img class="role-ic" src="https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/ux/fonts/texticons/tft/characterroles/tft_${m[1].toLowerCase()}_${({ Marksman: 'carry', Assassin: 'reaper' })[m[2]] || m[2].toLowerCase()}.png" alt="">` : ''; },
    // champion portrait: <img> with cost frame; falls back to initials when no art
    champ(c, cls = '') {
      if (!c) return `<span class="cp ${cls}">?</span>`;
      const src = TL.img.champ(c.id);
      return src ? `<img class="cp cost-${c.cost} ${cls}" src="${src}" alt="${TL.esc(TL.data.name(c))}" title="${TL.esc(TL.data.name(c))}" draggable="false">` : `<span class="cp cpf cost-${c.cost} ${cls}">${TL.esc((TL.data.name(c) || '?').slice(0, 2))}</span>`;
    },
    item(id, cls = '') {
      // data-iid → hover tooltip + right-click combine table (TL.itemTip); no native title so it never doubles up
      const it = TL.data.item(id); const src = TL.img.item(id); const tip = it ? TL.data.name(it) : id; const di = it ? ` data-iid="${TL.esc(id)}"` : ` title="${TL.esc(tip)}"`;
      if (!src) return `<span class="ii iif ${cls} ${it?.type || ''}"${di}>${TL.esc((tip || '?').slice(0, 2))}</span>`;
      return `<img class="ii ${cls} ${it?.type || ''}" src="${src}" alt="${TL.esc(tip)}"${di} loading="lazy" draggable="false">`;
    },
    aug(id, cls = '') { const src = TL.img.aug(id); if (src?.includes('explore.')) cls += ' mask m-' + tint(TL.data.aug(id).tier); return src ? `<img class="aug-art ${cls}" src="${src}" alt="" draggable="false" onerror="this.remove()">` : ''; },
    trait(name, style = 'none', cls = '') {
      const src = TL.img.traitByName(name); const kn = TL.data.tn(name);
      return `<span class="ti t-${style} ${cls}" title="${TL.esc(kn)}">${src ? `<img src="${src}" alt="" draggable="false">` : `<b>${TL.esc(kn.slice(0, 2))}</b>`}</span>`;
    },
    stars(n) { return `<span class="stars s${n}">${'★'.repeat(n || 1)}</span>`; },
    /* Unit bar of the client: star badge, health with a mark every 250, mana, items underneath. Sizes are in --p (css/ingame.css). */
    unitBar({ star = 1, maxHp = 0, hp = 1, mana = 0, hasMana = true, items = [] }) {
      const D = '#00111f', B = { // [body x, body y, width, height, drawing] in atlas pixels
        1: [13, 0, 17, 13, `<path d="M0 6.5L6 0H17V13H6Z" fill="${D}"/><path d="M1.2 6.5L6 1.8H9L5.4 6.5L9 11.2H6Z" fill="url(#ub1)"/><path d="M10.6 2H12.6V11H10.6Z" fill="url(#ub1)"/>`],
        2: [19, 5, 23, 23, `<path d="M0 11.5L10.5 0H13.5L19 5H23V18H19L13.5 23H10.5Z" fill="${D}"/><path d="M8.5 4.6L15 11.5L8.5 18.4L1.6 11.5ZM8.5 8.4L5.4 11.5L8.5 14.6L11.6 11.5Z" fill="url(#ub2)" fill-rule="evenodd"/><path d="M12 1.6L16.4 6.2L13.8 8.6L9.8 4.2ZM12 21.4L16.4 16.8L13.8 14.4L9.8 18.8Z" fill="url(#ub2)"/><path d="M17 7.2H19V15.8H17Z" fill="url(#ub2)"/>`],
        3: [22, 4, 35, 21, `<path d="M0 10.5L8 1H16L18 0H32L35 4V17L32 21H18L16 20H8Z" fill="${D}"/><path d="M1.4 10.5L8.4 2.6H11.2L4.8 10.5L11.2 18.4H8.4ZM7.4 10.5L15.4 1.6H31.4L33 3.6H16.8L10.6 10.5L16.8 17.4H33L31.4 19.4H15.4Z" fill="url(#ub3)"/><path d="M13.4 10.5L18.4 6.4V14.6ZM20 6.2H22V14.8H20Z" fill="url(#ub3)"/>`],
        4: [28, 8, 42, 29, `<path d="M0 14.5L7 7H13L17 4H22L26.5 0L31 4H37L42 8V21L37 25H31L26.5 29L22 25H17L13 22H7Z" fill="${D}"/><path d="M1.4 14.5L7.4 8.4H10L4.8 14.5L10 20.6H7.4ZM7 14.5L14 6.6H17L10.4 14.5L17 22.4H14ZM12.6 14.5L21.6 5.4H23.6L26.5 1.8L31.4 6H37L39 7.6H29.4L26.5 5.6L16 14.5L26.5 23.4L29.4 21.4H39L37 23H31.4L26.5 27.2L23.6 23.6H21.6Z" fill="url(#ub4)"/><path d="M19.4 14.5L24.4 10.4V18.6ZM26 10.2H28V18.8H26Z" fill="url(#ub4)"/>`],
      }[star];
      const step = maxHp > 6000 ? 1000 : 250, marks = maxHp > step ? `<u style="background-size:${step / maxHp * 100}% 100%"></u>` : '';
      return `<span class="ub">${B ? `<svg class="ub-star" viewBox="0 0 ${B[2]} ${B[3]}" style="--x:${B[0]};--y:${B[1]};--w:${B[2]};--h:${B[3]}" aria-hidden="true">${B[4]}</svg>` : ''}<span class="ar-hp"><i style="width:${hp * 100}%"></i><b></b>${marks}</span><span class="ar-mp"${hasMana ? '' : ' style="visibility:hidden"'}><i style="width:${mana * 100}%"></i></span>${items.length ? `<span class="ub-it">${items.slice(0, 3).map(i => TL.ui.item(i) + (TL.battle.counts(i) ? '<em class="ub-n">0</em>' : '')).map(h => `<span>${h}</span>`).join('')}</span>` : ''}</span>`;
    },
    coin(n) { return `<span class="coin"><i></i>${n}</span>`; },
  };

  /* ---------------- toast & modal ---------------- */
  TL.toast = (msg, kind = '') => {
    const host = TL.$('#toasts'); if (!host) return;
    const game = !!document.querySelector('#view-sim .ig')?.getClientRects().length; /* offsetParent is null for one that fills the screen */ host.classList.toggle('in-game', game); if (game) host.textContent = ''; // in a game: one plain line, never a stack of boxes
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; host.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  };
  TL.modal = (title, html, opts = {}) => {
    TL.$('#modalTitle').textContent = title; TL.$('#modalBody').innerHTML = html;
    const back = TL.$('#modal'); const modalBox = TL.$('.modal', back); if (modalBox) modalBox.className = 'modal ' + (opts.className || ''); back.classList.add('show');
    const foot = TL.$('#modalFoot'); foot.innerHTML = '';
    (opts.buttons || []).forEach(b => {
      const btn = document.createElement('button'); btn.textContent = b.label; if (b.cls) btn.className = b.cls;
      btn.onclick = () => { const keep = b.onClick && b.onClick() === false; if (!keep) TL.closeModal(); };
      foot.appendChild(btn);
    });
    if (opts.onOpen) opts.onOpen(TL.$('#modalBody'));
  };
  TL.closeModal = () => TL.$('#modal').classList.remove('show');
  TL.confirm = (title, html, onYes, yesLabel = '확인', cls = 'primary') =>
    TL.modal(title, html, { buttons: [{ label: '취소' }, { label: yesLabel, cls, onClick: onYes }] });

  /* ---------------- IndexedDB (with graceful fallback) ---------------- */
  const IDB_NAME = 'tftLab19', IDB_VER = 1;
  let dbp = null;
  TL.idb = {
    available: typeof indexedDB !== 'undefined',
    open() {
      if (dbp) return dbp;
      dbp = new Promise((res) => {
        if (!this.available) return res(null);
        try {
          const rq = indexedDB.open(IDB_NAME, IDB_VER);
          rq.onupgradeneeded = () => {
            const db = rq.result;
            if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
            if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups', { keyPath: 'id' });
          };
          rq.onsuccess = () => res(rq.result);
          rq.onerror = () => { this.available = false; res(null); };
          rq.onblocked = () => res(null);
        } catch (e) { this.available = false; res(null); }
      });
      return dbp;
    },
    async tx(store, mode, fn) {
      const db = await this.open();
      if (!db) return this._fallback(store, mode, fn);
      return new Promise((res, rej) => {
        try {
          const t = db.transaction(store, mode); const s = t.objectStore(store); const r = fn(s);
          t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
          t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
        } catch (e) { rej(e); }
      });
    },
    // localStorage fallback (private mode / blocked IDB)
    _fallback(store, mode, fn) {
      const key = 'tftLab19.idbfb.' + store; let map = {};
      try { map = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { map = {}; }
      const s = {
        get: k => ({ result: map[k] }), put: (v, k) => { map[k ?? v.id] = v; return {}; }, delete: k => { delete map[k]; return {}; },
        getAll: () => ({ result: Object.values(map) }), clear: () => { map = {}; return {}; }
      };
      const r = fn(s);
      if (mode === 'readwrite') { try { localStorage.setItem(key, JSON.stringify(map)); } catch (e) { TL.toast('저장 공간 부족: 백업을 저장하지 못했어.', 'err'); } }
      return Promise.resolve(r && 'result' in r ? r.result : undefined);
    },
    get(k) { return this.tx('kv', 'readonly', s => s.get(k)); },
    set(k, v) { return this.tx('kv', 'readwrite', s => s.put(v, k)); },
    del(k) { return this.tx('kv', 'readwrite', s => s.delete(k)); },
    backups() { return this.tx('backups', 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => (y.created || '').localeCompare(x.created || ''))); },
    addBackup(b) { return this.tx('backups', 'readwrite', s => s.put(b)); },
    delBackup(id) { return this.tx('backups', 'readwrite', s => s.delete(id)); },
    async pruneBackups(kind, keep) {
      const all = (await this.backups()).filter(b => b.kind === kind);
      for (const b of all.slice(keep)) await this.delBackup(b.id);
    },
  };

  /* ---------------- app state (localStorage) ---------------- */
  const KEY = 'tftLab19.v2', LEGACY_KEY = 'tftLab19';
  TL.defaultState = () => ({
    version: 2,
    settings: { board3d: true, eventDate: '', eventName: '일반 게임', playerName: '나', showKo: true, defaultPatch: '19.2', lastAutoBackup: null, koText: 1 },
    checklist: [],
    builder: { board: [], bench: Array(9).fill(null), level: 8, selected: null, unlocked: {}, collab: [], snapshot: null, compare: [], filters: { q: '', cost: 'all', trait: 'all', unlock: 'all' } },
    comps: [],
    teams: { list: [], sort: 'viewed', active: null, open: null }, // Team Planner: saved teams, kept from game to game
    sim: null,
    simHistory: [],
    augLab: { notes: {}, history: [], offer: [], picked: null, ctx: { stage: '2-1', hp: 100, gold: 10, level: 4, streak: 0, plan: 'flex', tier: 'Silver' }, compare: [] },
    scout: { opponents: [], activeId: null, myBoard: [], layouts: [], scenario: 'assassin', mode: 'enemy' },
    drill: { answers: {}, idx: 0, gen: null, genHistory: [] },
    records: { games: [] },
    ranked: { season: 'Set 19 · Prismatic Tour', placementsPlayed: 0, provisionalPoints: 0, rankIndex: 2, lp: 0, mmr: 650, activeMatchId: null, history: [], stats: { games: 0, top4: 0, wins: 0, placeSum: 0 } },
    importLog: [],
  });
  function deepMerge(base, over) {
    if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
    const out = { ...base };
    for (const k of Object.keys(over || {})) out[k] = (k in base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && over[k] && typeof over[k] === 'object' && !Array.isArray(over[k])) ? deepMerge(base[k], over[k]) : over[k];
    return out;
  }
  TL.migrateLegacy = (old) => {
    // v0.1.0 state → v2 (keeps comps, scrims, augment history, scout, checklist, settings)
    const s = TL.defaultState();
    const nameToId = n => { const c = TL.data.champByName(n) || TL.data.champs().find(x => x.id === n); return c ? c.id : null; };
    const legacyChamp = id => { // old ids were c0..c93 in CHAMPS order — map through legacy dataset order
      const L = TL.data.legacyOrder(); const m = /^c(\d+)$/.exec(id || ''); return m && L[+m[1]] ? nameToId(L[+m[1]]) : nameToId(id);
    };
    const conv = u => { const cid = legacyChamp(u.champId); return cid ? { id: u.id || TL.uid('u'), champ: cid, star: u.star || 1, items: (u.items || []).filter(Boolean).map(n => TL.data.itemByName(n)?.id).filter(Boolean), pos: u.pos } : null; };
    (old.comps || []).forEach(c => s.comps.push({ id: String(c.id || TL.uid('c')), name: c.name || '이전 조합', board: (c.board || []).map(conv).filter(Boolean), bench: Array(9).fill(null), level: c.cap || 8, notes: { pros: '', cons: '', memo: '' }, carry: [], tank: [], keyItems: '', created: c.created || new Date().toISOString(), updated: new Date().toISOString(), migrated: true }));
    s.builder.board = (old.board || []).map(conv).filter(Boolean);
    s.builder.level = TL.clamp(Number(old.boardCap) || 8, 1, 11);
    (old.scrims || []).forEach(x => s.records.games.push({ id: TL.uid('g'), date: x.date, event: '일반 게임', gameNo: '', patch: x.patch || '19.2', lobby: [{ name: s.settings.playerName, place: x.place, me: true }], myPlace: x.place, comp: '', augments: [], items: '', note: [x.lobby, x.note].filter(Boolean).join(' · '), migrated: true }));
    (old.augmentHistory || []).forEach(h => s.augLab.history.push({ id: TL.uid('a'), date: h.date, offers: [], picked: h.name, pickedTier: h.tier, reason: h.reason || '', ctx: { stage: h.stage }, migrated: true }));
    if (old.enemy && (old.enemy.board || []).length) s.scout.opponents.push({ id: TL.uid('o'), name: old.enemy.name || '이전 정찰', comp: '', notes: old.counterNote || '', board: old.enemy.board.map(conv).filter(Boolean) });
    if (Array.isArray(old.checklist)) old.checklist.forEach((v, i) => { if (s.checklist[i]) s.checklist[i].d = !!v; });
    if (old.eventDate) s.settings.eventDate = old.eventDate;
    s.migratedFrom = '0.1.0';
    return s;
  };
  TL.loadState = () => {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
    if (raw) { try { const st = deepMerge(TL.defaultState(), JSON.parse(raw)); st.settings.eventName = '일반 게임'; st.settings.eventDate = ''; st.checklist = []; delete st.settings.scorePresets; delete st.settings.activePreset; (st.records?.games || []).forEach(g => { if (/대회|스크림|tournament/i.test(g.event || '')) g.event = '일반 게임'; }); if (!st.settings.koText) { st.settings.showKo = true; st.settings.koText = 1; } return st; } catch (e) { console.warn('state parse failed', e); TL._stateCorrupt = raw; } } // koText: v2.5 official Korean text → turn Korean display on once
    try { const old = localStorage.getItem(LEGACY_KEY); if (old) { const st = TL.migrateLegacy(JSON.parse(old)); TL._migrated = true; return st; } } catch (e) { console.warn('legacy migrate failed', e); }
    return TL.defaultState();
  };
  TL.saveNow = () => {
    try { localStorage.setItem(KEY, JSON.stringify(TL.state)); TL._saveFail = false; }
    catch (e) { if (!TL._saveFail) TL.toast('브라우저 저장 실패(용량/권한). Data & Settings에서 JSON 백업을 내보내 줘.', 'err'); TL._saveFail = true; }
  };
  TL.save = TL.debounce(TL.saveNow, 120);
  window.addEventListener('beforeunload', () => TL.saveNow());
  TL.replaceState = (st) => { TL.state = deepMerge(TL.defaultState(), st); TL.state.settings.eventName = '일반 게임'; TL.state.settings.eventDate = ''; TL.state.checklist = []; delete TL.state.settings.scorePresets; delete TL.state.settings.activePreset; (TL.state.records?.games || []).forEach(g => { if (/대회|스크림|tournament/i.test(g.event || '')) g.event = '일반 게임'; }); TL.saveNow(); };
  TL.validateState = (obj) => {
    const errs = [];
    if (!obj || typeof obj !== 'object') return ['JSON 객체가 아님'];
    if (obj.version !== 2 && !obj.scrims && !obj.comps) errs.push('TFT Lab 백업 형식(version 2 또는 v0.1.0)이 아님');
    if (obj.comps && !Array.isArray(obj.comps)) errs.push('comps가 배열이 아님');
    if (obj.records && obj.records.games && !Array.isArray(obj.records.games)) errs.push('records.games가 배열이 아님');
    return errs;
  };

  /* ---------------- data manager ---------------- */
  const FILES = ['patch-info', 'champions', 'traits', 'items', 'augments', 'shop-odds', 'game-rules'];
  const OPTIONAL_FILES = ['arenas', 'tacticians'];
  TL.DATA_FILES = FILES;
  TL.OPTIONAL_DATA_FILES = OPTIONAL_FILES;
  // [[English, Korean], …] → a function that swaps whole names in a text, the longest first
  const swapper = pairs => { const to = new Map(); pairs.forEach(([en, ko]) => { if (!to.has(en)) to.set(en, ko); }); const list = [...to.keys()].sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!list.length) return s => s; const re = new RegExp('(^|[^A-Za-z])(' + list.join('|') + ')(?![A-Za-z])', 'g'); return s => s.replace(re, (m0, p, en) => p + to.get(en)); };
  const TRAITS = new Map(); // boards → their traits (TL.engine.traits)
  const D = { bundle: null, base: null, idx: null, overridden: false };
  // Bard brings it along; only he can hold it. Not in items.json, so nothing hands it out.
  TL.HORN = 'bards-horn-of-the-traveler';
  /* Gu Feng (4): the two scrolls are worn like items, by Gu Feng champions only. Text and numbers: LoL Wiki "Scroll of The Beast", "Scroll of Heavenly Prayer" */
  TL.SCROLL = { beast: 'scroll-of-the-beast', prayer: 'scroll-of-heavenly-prayer' };
  const scroll = (id, name, nameKo, stats, description, descriptionKo) => ({ id, name, nameKo, type: 'unique', recipe: null, stats, status: 'live', description, descriptionKo });
  const SCROLLS = Object.fromEntries([
    scroll(TL.SCROLL.beast, 'Scroll of The Beast', '야수의 두루마리', '공격력 +20%, 주문력 +20, 모든 피해 흡혈 +15%, 마나 재생 +3', 'When you take this, gain XP equal to 20% of your Health. Gain 4 XP on winning a player combat. Losing 2 player combats in a row loses the game. Unlocks a path to Level 11.', '즉시 플레이어 체력의 20%에 해당하는 경험치를 얻습니다. 모든 노래를 삼키는 야수가 게임이 끝날 때까지 전장에 그림자를 드리웁니다. 플레이어 대상 전투에서 2번 연속 패배하면 야수가 당신을 집어삼킵니다! 플레이어 대상 전투에서 승리하면 4의 경험치를 얻습니다. 10레벨에서는 200의 경험치를 얻습니다. 999의 경험치를 획득해 11레벨을 달성하면 야수를 계몽하고 천상의 힘을 얻습니다. 고풍 챔피언만 이 아이템을 장착할 수 있습니다.'),
    scroll(TL.SCROLL.prayer, 'Scroll of Heavenly Prayer', '천상의 기도 두루마리', '', 'Becomes a random recommended item each combat.', '전투마다 무작위 추천 아이템으로 변합니다.')].map(x => [x.id, x]));
  const HORN_ITEM = { id: TL.HORN, name: "Bard's Horn of the Traveler", nameKo: '바드의 여행자 나팔', type: 'unique', recipe: null, stats: '', status: 'live',
    description: "Change Bard's Ability to one that summons meeps which you can sell for XP. This Ability costs 130 more Mana to cast. Only Bard can hold this item. Bench Bard to remove it! Temporarily breaks in rounds vs monsters and after casting in overtime.",
    descriptionKo: '바드의 스킬이 판매해 경험치를 얻을 수 있는 정령을 소환하도록 바뀝니다. 스킬 마나 소모량이 130 증가하고, 기본 공격 시 추가 마나를 2/7/20 얻습니다. 바드만 장착할 수 있으며, 바드를 대기석으로 옮기면 해제됩니다. 몬스터 라운드와 연장전에서 스킬을 사용한 뒤에는 일시적으로 파괴됩니다.' };
  TL.data = {
    FILES,
    async init() {
      D.base = window.TFT_DATA_BUNDLE;
      if (!D.base) throw new Error('data/bundle.js를 불러오지 못했어.');
      const cosmeticSeed = window.TFT_COSMETIC_DATA || {};
      OPTIONAL_FILES.forEach(f => { if (!D.base[f] && cosmeticSeed[f]) D.base[f] = TL.clone(cosmeticSeed[f]); });
      let ov = null;
      try { ov = await TL.idb.get('dataset'); } catch (e) { console.warn(e); }
      if (ov) {
        const v = TL.data.validate(ov);
        if (v.errors.length) { console.warn('override invalid; using built-in', v.errors); TL._overrideInvalid = v.errors; D.bundle = TL.clone(D.base); }
        else { D.bundle = ov; D.overridden = true; }
      } else D.bundle = TL.clone(D.base);
      OPTIONAL_FILES.forEach(f => { if (!D.bundle[f] && D.base[f]) D.bundle[f] = TL.clone(D.base[f]); });
      this.reindex();
    },
    reindex() { TRAITS.clear();
      const b = D.bundle; const idx = { champ: {}, champName: {}, trait: {}, item: {}, itemName: {}, aug: {}, recipe: {}, arena: {}, tactician: {} };
      b.champions.champions.forEach(c => { idx.champ[c.id] = c; idx.champName[c.name.toLowerCase()] = c; });
      b.traits.traits.forEach(t => { idx.trait[t.name] = t; });
      b.items.items.forEach(i => { idx.item[i.id] = i; idx.itemName[i.name.toLowerCase()] = i; if (i.nameKo) idx.itemName[i.nameKo] = i; if (i.recipe && i.recipe.length === 2) idx.recipe[[...i.recipe].sort().join('+')] = i; });
      b.augments.augments.forEach(a => { idx.aug[a.id] = a; });
      (b.arenas?.arenas || D.base.arenas?.arenas || []).forEach(a => { idx.arena[String(a.id)] = a; });
      (b.tacticians?.tacticians || D.base.tacticians?.tacticians || []).forEach(t => { idx.tactician[String(t.id)] = t; });
      D.idx = idx; D._lbl = null; D._txt = null;
    },
    bundle: () => D.bundle, base: () => D.base, isOverridden: () => D.overridden,
    meta: () => (D.bundle && D.bundle['meta-comps']) || (D.base && D.base['meta-comps']) || null,
    tierDecks: () => (D.bundle && D.bundle['tier-decks']) || (D.base && D.base['tier-decks']) || null,
    encounters: () => ((D.bundle && D.bundle.encounters) || (D.base && D.base.encounters) || { encounters: [] }).encounters,
    /* Seconds between the end of planning and the first blow: the players travel through their portals (measured: 5) */
    get shift() { const T = TL.data.rules().timers || {}; return (T.combatShift ?? 5) * Math.min(1, T.combatScale ?? 1); },
    encountersMeta: () => ((D.bundle && D.bundle.encounters) || (D.base && D.base.encounters) || {}).meta || null,
    arenas: () => ((D.bundle && D.bundle.arenas) || (D.base && D.base.arenas) || { arenas: [] }).arenas || [],
    arena: id => D.idx.arena[String(id)],
    arenasMeta: () => ((D.bundle && D.bundle.arenas) || (D.base && D.base.arenas) || {}).meta || null,
    tacticians: () => ((D.bundle && D.bundle.tacticians) || (D.base && D.base.tacticians) || { tacticians: [] }).tacticians || [],
    tactician: id => D.idx.tactician[String(id)],
    tacticiansMeta: () => ((D.bundle && D.bundle.tacticians) || (D.base && D.base.tacticians) || {}).meta || null,
    // the rounds an augment is offered in, for data that does not say: as in the built-in data, else every augment round (with none it would never be offered)
    augRounds: id => TL.clone(D.base.augments.augments.find(a => a.id === id)?.rounds || D.base['game-rules'].augmentRounds || ['2-1', '3-2', '4-2']),
    patch: () => D.bundle['patch-info'],
    statusLegend: () => (D.bundle ? D.bundle['patch-info'].statusLegend : {}) || {},
    champs: () => D.bundle.champions.champions,
    champ: id => D.idx.champ[id],
    champByName: n => D.idx.champName[String(n || '').toLowerCase()],
    baseId(id) { const c = this.champ(id); return (c && c.formOf && this.champByName(c.formOf)?.id) || id; }, // sona-k-da → sona
    traits: () => D.bundle.traits.traits,
    trait: n => D.idx.trait[n],
    items: () => D.bundle.items.items,
    item: id => D.idx.item[id] || (id === TL.HORN ? HORN_ITEM : SCROLLS[id]),
    itemByName: n => D.idx.itemName[String(n || '').toLowerCase()] || D.idx.itemName[n],
    combine: (a, b) => D.idx.recipe[[a, b].sort().join('+')] || null,
    augs: () => D.bundle.augments.augments,
    aug: id => D.idx.aug[id],
    odds: () => D.bundle['shop-odds'],
    rules: () => D.bundle['game-rules'],
    legacyOrder: () => (window.TL_LEGACY_ORDER || []),
    ko() { return !TL.state || TL.state.settings.showKo !== false; },
    patchLabel: s => !s || !TL.data.ko() ? (s || '') : String(s).replace(/^Live /, '라이브 ').replace(/\(Live\)/, '(라이브)').replace(/client /, '클라이언트 ').replace(/, Set 19, feed /, ' · 피드 ').replace(/, feed /, ' · 피드 '),
    tierKo: t => ({ Silver: '실버', Gold: '골드', Prismatic: '프리즘' }[t] || t || ''),
    kindKo: k => ({ general: '일반', emblem: '상징', trait: '특성', hero: '영웅' }[k] || k || ''),
    augByName: n => TL.data.augs().find(a => a.name === n || a.nameKo === n),
    augLabel: n => { const a = TL.data.augs().find(x => x.name === n); return a ? TL.data.name(a) : n; },
    // display text: official Korean client text when present (nameKo / *Ko fields), English kept as lookup key
    name(c) { if (!c) return '?'; return (TL.data.ko() && c.nameKo) ? c.nameKo : c.name; },
    tn(n) { if (!n) return ''; const t = TL.data.trait(n); return (TL.data.ko() && t?.nameKo) || n; },
    desc(x) { if (!x) return ''; return (TL.data.ko() && x.descriptionKo) || x.description || ''; },
    eff(r) { if (!r) return ''; return (TL.data.ko() && r.effectKo) || r.effect || ''; },
    role(c) { if (!c) return ''; return (TL.data.ko() && c.roleKo) || c.role || ''; },
    abil(c) { const a = c && c.ability; if (!a) return null; const k = TL.data.ko(); return { name: (k && a.nameKo) || a.name || '', desc: (k && a.descKo) || a.desc || '' }; },
    cn: id => TL.data.name(TL.data.champ(id)),
    itn: id => { const it = TL.data.item(id); return it ? TL.data.name(it) : id; },
    an: a => TL.data.name(a),
    // tft.ninja / Blitz deck labels are English ("Manager Baron Nashor") → swap known trait/champion names for Korean
    // longer free text (patch-change log lines): also augments, items, roles, encounters
    koText(s) {
      if (!s || !TL.data.ko()) return s || '';
      if (!D._txt) { const m = []; const add = (en, ko) => en && ko && en !== ko && m.push([en, ko]);
        TL.data.traits().forEach(t => add(t.name, t.nameKo)); TL.data.champs().forEach(c => { add(c.name, c.nameKo); add(c.role, c.roleKo); });
        TL.data.augs().forEach(a => add(a.name, a.nameKo)); TL.data.items().forEach(i => add(i.name, i.nameKo)); TL.data.encounters().forEach(e => add(e.name, e.nameKo));
        D._txt = swapper(m); }
      const out = D._txt(s);
      return out.replace(/: Gold → Silver/g, ': 골드 → 실버').replace(/: Prismatic → Gold/g, ': 프리즘 → 골드').replace(/: Gold → Prismatic/g, ': 골드 → 프리즘').replace(/: Silver → Gold/g, ': 실버 → 골드').replace(/: Prismatic → Silver/g, ': 프리즘 → 실버').replace(/: Silver → Prismatic/g, ': 실버 → 프리즘');
    },
    effKo: e => ({ Burn: '화상', CC: '군중 제어', Healing: '회복', Shred: '마법 저항력 감소', Slow: '둔화', Sunder: '방어력 감소' }[e] || e),
    koLabel(s) {
      if (!s || !TL.data.ko()) return s || '';
      if (!D._lbl) { const m = []; TL.data.traits().forEach(t => t.nameKo && m.push([t.name, t.nameKo])); TL.data.champs().forEach(c => c.nameKo && !c.formOf && m.push([c.name, c.nameKo])); D._lbl = swapper(m); }
      const out = D._lbl(s);
      return out.replace(/^Most played$/, '최다 사용').replace(/^Best average$/, '최고 평균').replace(/\bVertical\b/g, '수직').replace(/\bReroll\b/g, '리롤').replace(/\bFlex\b/g, '유연').replace(/\bEmblem\b/g, '상징');
    },
    costs() { return [...new Set(this.champs().map(c => c.cost))].sort((a, b) => a - b); },
    async apply(bundle, label, kind = 'import') {
      const v = this.validate(bundle); if (v.errors.length) throw new Error(v.errors.join('\n'));
      await TL.data.backupCurrent('auto: before ' + label);
      const next = TL.clone(bundle);
      OPTIONAL_FILES.forEach(f => { if (!next[f] && D.base[f]) next[f] = TL.clone(D.base[f]); });
      const diff = this.diff(D.bundle, next);
      await TL.idb.set('dataset', next);
      D.bundle = next; D.overridden = true; this.reindex();
      TL.state.importLog.unshift({ id: TL.uid('i'), date: new Date().toISOString(), label, kind, version: next['patch-info']?.dataVersion, patch: next['patch-info']?.currentDataPatch, diff, warnings: v.warnings.slice(0, 30) });
      TL.state.importLog = TL.state.importLog.slice(0, 50); TL.save();
      return { diff, warnings: v.warnings };
    },
    async resetToBuiltIn() {
      await TL.data.backupCurrent('auto: before reset to built-in');
      await TL.idb.del('dataset'); D.bundle = TL.clone(D.base); D.overridden = false; this.reindex();
    },
    async backupCurrent(note) {
      try {
        await TL.idb.addBackup({ id: TL.uid('bk'), kind: 'dataset', created: new Date().toISOString(), note, version: D.bundle['patch-info']?.dataVersion, data: D.bundle });
        await TL.idb.pruneBackups('dataset', 8);
      } catch (e) { console.warn('backup failed', e); }
    },
    /* ---- validation (returns errors that block, warnings that inform) ---- */
    validate(b) {
      const errors = [], warnings = [];
      const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
      if (!isObj(b)) return { errors: ['데이터가 객체가 아님'], warnings };
      for (const f of FILES) if (!isObj(b[f])) errors.push(`${f} 객체 누락 또는 형식 오류`);
      if (errors.length) return { errors, warnings };

      const arrays = [
        ['champions.champions', b.champions.champions, true],
        ['traits.traits', b.traits.traits, true],
        ['items.items', b.items.items, true],
        ['augments.augments', b.augments.augments, true],
      ];
      arrays.forEach(([name, rows, nonEmpty]) => {
        if (!Array.isArray(rows) || (nonEmpty && !rows.length)) errors.push(name + (Array.isArray(rows) ? ' 배열이 비어 있음' : ' 배열 아님'));
      });
      if (errors.length) return { errors, warnings };

      OPTIONAL_FILES.forEach(f => {
        const catalog = b[f]; if (catalog == null) return;
        if (!isObj(catalog)) { errors.push(f + ' 객체 형식 오류'); return; }
        const rows = catalog[f];
        if (!Array.isArray(rows)) { errors.push(f + '.' + f + ' 배열 아님'); return; }
        const seen = new Set();
        rows.forEach((row, i) => {
          if (!isObj(row) || row.id == null || !row.name) {
            errors.push(f + '[' + i + '] id/name 없음'); return;
          }
          const id = String(row.id);
          if (seen.has(id)) errors.push(f + ' 중복 id: ' + id);
          seen.add(id);
          if (!row.image && !row.assetPath) warnings.push(f + '[' + i + '] ' + (row.name || row.id) + ': 이미지 연결 없음');
        });
        if (catalog.meta && catalog.meta.status === undefined) warnings.push(f + '.meta.status 없음');
      });

      const tn = new Set(), ids = new Set();
      b.traits.traits.forEach((t, i) => {
        if (!isObj(t)) { errors.push('traits[' + i + '] 객체 아님'); return; }
        if (typeof t.name !== 'string' || !t.name.trim()) errors.push('traits[' + i + '] name 없음');
        else {
          if (tn.has(t.name)) warnings.push('중복 특성: ' + t.name);
          tn.add(t.name);
        }
        if (!Array.isArray(t.tiers) || !t.tiers.length) errors.push('특성 ' + (t.name || i) + ': tiers 없음');
        else {
          let prev = 0;
          t.tiers.forEach((tier, j) => {
            if (!isObj(tier) || !Number.isFinite(Number(tier.min)) || Number(tier.min) < 1) {
              errors.push('특성 ' + (t.name || i) + ': 잘못된 단계(' + j + ')');
              return;
            }
            if (Number(tier.min) < prev) warnings.push('특성 ' + t.name + ': 단계 오름차순 아님');
            prev = Number(tier.min);
          });
        }
      });

      b.champions.champions.forEach((c, i) => {
        if (!isObj(c)) { errors.push('champions[' + i + '] 객체 아님'); return; }
        if (!c.id || !c.name) errors.push('champions[' + i + '] id/name 없음');
        else {
          if (ids.has(c.id)) errors.push('중복 챔피언 id: ' + c.id);
          ids.add(c.id);
        }
        if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(Number(c.cost))) errors.push((c.name || '챔피언') + ': 코스트 ' + c.cost + ' 비정상');
        if (!Array.isArray(c.traits)) errors.push((c.name || '챔피언') + ': traits 배열 아님');
        else c.traits.forEach(t => { if (!tn.has(t)) errors.push((c.name || '챔피언') + ': 존재하지 않는 특성 "' + t + '"'); });
        if (!c.status) warnings.push((c.name || '챔피언') + ': 검증 상태(status) 없음');
      });

      const itIds = new Set();
      b.items.items.forEach((item, i) => {
        if (!isObj(item)) { errors.push('items[' + i + '] 객체 아님'); return; }
        if (!item.id || !item.name) errors.push('아이템 id/name 없음');
        if (!['component', 'completed', 'emblem', 'special', 'radiant', 'artifact', 'support'].includes(item.type)) errors.push('아이템 ' + (item.name || item.id || i) + ': type 누락 또는 지원하지 않는 형식');
        if (item.id) itIds.add(item.id);
      });
      b.items.items.forEach(item => {
        if (!isObj(item)) return;
        if (item.recipe != null) {
          if (!Array.isArray(item.recipe) || item.recipe.length !== 2) errors.push(item.name + ': 조합법은 재료 2개 배열이어야 함');
          else item.recipe.forEach(r => { if (!itIds.has(r)) errors.push(item.name + ': 재료 ' + r + ' 없음'); });
        }
        if (item.grantsTrait && !tn.has(item.grantsTrait)) warnings.push(item.name + ': 특성 ' + item.grantsTrait + ' 없음');
      });

      b.augments.augments.forEach((a, i) => {
        if (!isObj(a)) { errors.push('augments[' + i + '] 객체 아님'); return; }
        if (!a.id || !a.name) errors.push('증강 id/name 없음');
        if (!Array.isArray(a.rounds)) errors.push('증강 ' + (a.name || a.id || i) + ': rounds 배열 아님');
        if (!Array.isArray(a.categories)) errors.push('증강 ' + (a.name || a.id || i) + ': categories 배열 아님');
        if (!Array.isArray(a.relatedTraits)) errors.push('증강 ' + (a.name || a.id || i) + ': relatedTraits 배열 아님');
        if (!['Silver', 'Gold', 'Prismatic'].includes(a.tier)) warnings.push('증강 ' + (a.name || a.id || i) + ': 등급 ' + a.tier);
      });

      const odds = b['shop-odds'].odds;
      if (!isObj(odds)) errors.push('상점 확률 odds 객체 아님');
      else {
        Object.entries(odds).forEach(([lv, row]) => {
          if (!Array.isArray(row) || !row.length) { errors.push('상점 확률 레벨 ' + lv + ': 배열 아님 또는 비어 있음'); return; }
          if (row.some(x => !Number.isFinite(Number(x)) || Number(x) < 0)) { errors.push('상점 확률 레벨 ' + lv + ': 숫자가 아닌 값 또는 음수 포함'); return; }
          const total = TL.sum(row.map(Number));
          if (Math.abs(total - 100) > 0.6) errors.push('상점 확률 레벨 ' + lv + ': 합계 ' + total + ' ≠ 100');
        });
      }
      if (!isObj(odds) || !Object.keys(odds).length) errors.push('상점 확률(odds) 없음');

      const ru = b['game-rules'];
      if (!isObj(ru)) errors.push('game-rules 객체 아님');
      else {
        if (!isObj(ru.xpToNext)) errors.push('game-rules.xpToNext 없음 또는 객체 아님');
        if (!isObj(ru.rounds) || !Array.isArray(ru.rounds.stage1) || !Array.isArray(ru.rounds.stageN)) errors.push('game-rules.rounds 누락 또는 형식 오류');
        if (!isObj(ru.stageDamage)) warnings.push('game-rules.stageDamage 없음');
      }
      for (const f of FILES.slice(1)) {
        const m = b[f].meta;
        if (!isObj(m)) warnings.push(f + ': meta 없음');
        else ['patch', 'source', 'updated', 'status'].forEach(k => { if (m[k] === undefined) warnings.push(f + '.meta.' + k + ' 없음'); });
      }
      return { errors, warnings };
    },
    /* ---- repair: drop/patch invalid records so the app can still run ---- */
    repair(b) {
      const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
      const fixed = TL.clone(isObj(b) ? b : {});
      const log = [];
      const base = D.base;
      for (const f of FILES) {
        if (!isObj(fixed[f])) { fixed[f] = TL.clone(base[f]); log.push(f + ': 객체 누락/손상 → 내장 데이터로 복구'); }
      }
      const arrayFields = [
        ['champions', 'champions'], ['traits', 'traits'], ['items', 'items'], ['augments', 'augments']
      ];
      arrayFields.forEach(([file, key]) => {
        if (!Array.isArray(fixed[file][key])) {
          fixed[file][key] = TL.clone(base[file][key]);
          log.push(file + '.' + key + ': 배열 아님 → 내장 데이터로 복구');
        }
      });

      OPTIONAL_FILES.forEach(f => {
        if (!isObj(fixed[f]) || !Array.isArray(fixed[f][f])) {
          fixed[f] = TL.clone(base[f]);
          log.push(f + ': 카탈로그 구조 손상 → 내장 카탈로그로 복구');
        } else {
          const before = fixed[f][f].length, seen = new Set();
          fixed[f][f] = fixed[f][f].filter(row => {
            if (!isObj(row) || row.id == null || !row.name || seen.has(String(row.id))) return false;
            seen.add(String(row.id)); return true;
          });
          if (before !== fixed[f][f].length) log.push(f + ': 잘못된/중복 항목 ' + (before - fixed[f][f].length) + '개 제거');
        }
      });

      const traitSeen = new Set();
      fixed.traits.traits = fixed.traits.traits.filter(t => {
        if (!isObj(t) || !t.name || !Array.isArray(t.tiers) || traitSeen.has(t.name)) return false;
        t.tiers = t.tiers.filter(x => isObj(x) && Number.isFinite(Number(x.min)) && Number(x.min) >= 1)
          .map(x => ({ ...x, min: Number(x.min) })).sort((a, z) => a.min - z.min);
        if (!t.tiers.length) return false;
        traitSeen.add(t.name); return true;
      });
      if (!fixed.traits.traits.length) {
        fixed.traits.traits = TL.clone(base.traits.traits);
        log.push('유효한 특성이 없어 내장 특성으로 복구');
      }
      const tnames = new Set(fixed.traits.traits.map(t => t.name));
      const champSeen = new Set();
      const beforeChamps = fixed.champions.champions.length;
      fixed.champions.champions = fixed.champions.champions.filter((c, i) => {
        if (!isObj(c) || !c.name) return false;
        const generatedId = String(c.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        c.id = c.id || generatedId || ('repaired-champ-' + i);
        if (champSeen.has(c.id)) return false;
        champSeen.add(c.id);
        c.cost = Number(c.cost);
        if (!(c.cost >= 1 && c.cost <= 10)) return false;
        c.traits = (Array.isArray(c.traits) ? c.traits : []).filter(t => tnames.has(t));
        c.status = c.status || 'unverified'; return true;
      });
      if (beforeChamps !== fixed.champions.champions.length) log.push('잘못된/중복 챔피언 ' + (beforeChamps - fixed.champions.champions.length) + '개 제거');
      if (!fixed.champions.champions.length) {
        fixed.champions.champions = TL.clone(base.champions.champions);
        log.push('유효한 챔피언이 없어 내장 챔피언으로 복구');
      }

      const itemSeen = new Set();
      const baseItems = new Map(base.items.items.map(item => [item.id, item]));
      const beforeItems = fixed.items.items.length;
      fixed.items.items = fixed.items.items.filter(item => {
        if (!isObj(item) || !item.id || !item.name || itemSeen.has(item.id)) return false;
        const validTypes = ['component', 'completed', 'emblem', 'special', 'radiant', 'artifact', 'support'];
        if (!validTypes.includes(item.type)) {
          const baseItem = baseItems.get(item.id);
          if (baseItem) { item.type = baseItem.type; log.push(item.name + ': 아이템 유형을 내장 데이터로 복구'); }
          else return false;
        }
        itemSeen.add(item.id); return true;
      });
      if (beforeItems !== fixed.items.items.length) log.push('잘못된/중복 아이템 ' + (beforeItems - fixed.items.items.length) + '개 제거');
      if (!fixed.items.items.length) {
        fixed.items.items = TL.clone(base.items.items);
        log.push('유효한 아이템이 없어 내장 아이템으로 복구');
      }
      { // a component that was broken comes back: every recipe with it needs it
        const have = new Set(fixed.items.items.map(item => item.id)), back = base.items.items.filter(item => item.type === 'component' && !have.has(item.id));
        if (back.length) { fixed.items.items.push(...TL.clone(back)); log.push('빠진 재료 아이템 ' + back.length + '개를 내장 값으로 복구'); }
      }
      const itemIds = new Set(fixed.items.items.map(item => item.id));
      fixed.items.items.forEach(item => {
        if (item.recipe != null && (!Array.isArray(item.recipe) || item.recipe.length !== 2 || item.recipe.some(id => !itemIds.has(id)))) {
          const baseItem = baseItems.get(item.id);
          item.recipe = baseItem && Array.isArray(baseItem.recipe) ? TL.clone(baseItem.recipe) : null;
          log.push(item.name + ': 잘못된 조합법을 내장 값으로 복구');
        }
      });

      const augSeen = new Set();
      const beforeAugs = fixed.augments.augments.length;
      fixed.augments.augments = fixed.augments.augments.filter(a => {
        if (!isObj(a) || !a.id || !a.name || augSeen.has(a.id)) return false;
        augSeen.add(a.id);
        if (!Array.isArray(a.rounds)) { a.rounds = TL.data.augRounds(a.id); log.push(a.name + ': rounds 배열 복구'); }
        if (!Array.isArray(a.categories)) { a.categories = []; log.push(a.name + ': categories 배열 복구'); }
        if (!Array.isArray(a.relatedTraits)) { a.relatedTraits = []; log.push(a.name + ': relatedTraits 배열 복구'); }
        return true;
      });
      if (beforeAugs !== fixed.augments.augments.length) log.push('잘못된/중복 증강 ' + (beforeAugs - fixed.augments.augments.length) + '개 제거');
      if (!fixed.augments.augments.length) {
        fixed.augments.augments = TL.clone(base.augments.augments);
        log.push('유효한 증강이 없어 내장 증강으로 복구');
      }

      const baseOdds = isObj(base['shop-odds']?.odds) ? base['shop-odds'].odds : {};
      if (!isObj(fixed['shop-odds'].odds)) {
        fixed['shop-odds'].odds = TL.clone(baseOdds);
        log.push('상점 확률 구조 손상 → 내장 확률로 복구');
      } else {
        const odds = fixed['shop-odds'].odds;
        Object.keys(odds).forEach(lv => {
          const row = odds[lv];
          const valid = Array.isArray(row) && row.length && row.every(x => Number.isFinite(Number(x)) && Number(x) >= 0);
          const total = valid ? TL.sum(row.map(Number)) : 0;
          if (!valid || total <= 0) {
            if (Array.isArray(baseOdds[lv])) odds[lv] = TL.clone(baseOdds[lv]);
            else delete odds[lv];
            log.push('상점 확률 레벨 ' + lv + ': 잘못된 행 → 내장 값으로 복구');
          } else if (Math.abs(total - 100) > 0.6) {
            const normalized = row.map(x => Math.round(Number(x) / total * 1000) / 10);
            const sum = TL.sum(normalized);
            normalized[normalized.length - 1] = Math.round((normalized[normalized.length - 1] + 100 - sum) * 10) / 10;
            odds[lv] = normalized;
            log.push('상점 확률 레벨 ' + lv + ': 합계 ' + total + ' → 100으로 정규화');
          } else odds[lv] = row.map(Number);
        });
        if (!Object.keys(odds).length) {
          fixed['shop-odds'].odds = TL.clone(baseOdds);
          log.push('상점 확률 없음 → 내장 데이터로 복구');
        }
      }

      if (!isObj(fixed['game-rules']) || !isObj(fixed['game-rules'].xpToNext) ||
          !isObj(fixed['game-rules'].rounds) || !Array.isArray(fixed['game-rules'].rounds.stage1) ||
          !Array.isArray(fixed['game-rules'].rounds.stageN)) {
        fixed['game-rules'] = TL.clone(base['game-rules']);
        log.push('게임 규칙 구조 손상 → 내장 규칙으로 복구');
      }
      for (const f of FILES.slice(1)) {
        if (!isObj(fixed[f].meta)) fixed[f].meta = {};
        fixed[f].meta = Object.assign({ set: 19, patch: '?', source: '?', updated: '?', status: 'unverified' }, fixed[f].meta);
      }
      return { fixed, log };
    },
    diff(a, b) {
      const out = { champions: { added: [], removed: [], changed: [] }, traits: { added: [], removed: [], changed: [] }, items: { added: [], removed: [] }, augments: { added: [], removed: [] }, arenas: { added: [], removed: [], changed: [] }, tacticians: { added: [], removed: [], changed: [] }, odds: [], rules: [] };
      const m = (arr, k = 'id') => Object.fromEntries((arr || []).map(x => [x[k], x]));
      const ca = m(a.champions.champions), cb = m(b.champions.champions);
      Object.keys(cb).forEach(id => { if (!ca[id]) out.champions.added.push(cb[id].name); else { const x = ca[id], y = cb[id]; const ch = []; if (x.cost !== y.cost) ch.push(`코스트 ${x.cost}→${y.cost}`); if ((x.traits || []).join() !== (y.traits || []).join()) ch.push(`특성 ${x.traits.join('/')}→${y.traits.join('/')}`); if (!!x.unlock !== !!y.unlock) ch.push(`해금 ${x.unlock}→${y.unlock}`); if (x.status !== y.status) ch.push(`상태 ${x.status}→${y.status}`); if (ch.length) out.champions.changed.push(`${y.name}: ${ch.join(', ')}`); } });
      Object.keys(ca).forEach(id => { if (!cb[id]) out.champions.removed.push(ca[id].name); });
      const ta = m(a.traits.traits, 'name'), tb = m(b.traits.traits, 'name');
      Object.keys(tb).forEach(n => { if (!ta[n]) out.traits.added.push(n); else { const x = ta[n].tiers.map(t => t.min).join('/'), y = tb[n].tiers.map(t => t.min).join('/'); if (x !== y) out.traits.changed.push(`${n}: ${x} → ${y}`); } });
      Object.keys(ta).forEach(n => { if (!tb[n]) out.traits.removed.push(n); });
      const ia = m(a.items.items), ib = m(b.items.items);
      Object.keys(ib).forEach(id => { if (!ia[id]) out.items.added.push(ib[id].name); }); Object.keys(ia).forEach(id => { if (!ib[id]) out.items.removed.push(ia[id].name); });
      const aa = m(a.augments.augments), ab = m(b.augments.augments);
      Object.keys(ab).forEach(id => { if (!aa[id]) out.augments.added.push(ab[id].name); }); Object.keys(aa).forEach(id => { if (!ab[id]) out.augments.removed.push(aa[id].name); });
      const catalogDiff = (key) => {
        const before = m(a[key]?.[key] || []), after = m(b[key]?.[key] || []);
        Object.keys(after).forEach(id => { if (!before[id]) out[key].added.push(after[id].name); else {
          const x = before[id], y = after[id];
          if (x.name !== y.name || JSON.stringify(x.image) !== JSON.stringify(y.image) || x.tier !== y.tier) out[key].changed.push(y.name);
        }});
        Object.keys(before).forEach(id => { if (!after[id]) out[key].removed.push(before[id].name); });
      };
      catalogDiff('arenas'); catalogDiff('tacticians');
      const oa = a['shop-odds'].odds, ob = b['shop-odds'].odds;
      Object.keys({ ...oa, ...ob }).forEach(lv => { if ((oa[lv] || []).join() !== (ob[lv] || []).join()) out.odds.push(`Lv${lv}: ${(oa[lv] || []).join('/')} → ${(ob[lv] || []).join('/')}`); });
      const ra = a['game-rules'], rb = b['game-rules'];
      ['xpToNext', 'stageDamage', 'passiveIncome', 'streakGold', 'interest'].forEach(k => { if (JSON.stringify(ra[k]) !== JSON.stringify(rb[k])) out.rules.push(k); });
      return out;
    },
    diffSummary(d) {
      const parts = [];
      const p = (label, x) => { if (!x) return; const n = (x.added || []).length + (x.removed || []).length + (x.changed || []).length; if (n) parts.push(`${label} +${(x.added || []).length}/-${(x.removed || []).length}${x.changed ? '/Δ' + x.changed.length : ''}`); };
      p('챔피언', d.champions); p('특성', d.traits); p('아이템', d.items); p('증강', d.augments); p('아레나', d.arenas); p('전략가', d.tacticians);
      if (d.odds.length) parts.push(`상점확률 Δ${d.odds.length}`); if (d.rules.length) parts.push(`규칙 Δ${d.rules.join(',')}`);
      return parts.join(' · ') || '변경 없음';
    },
  };

  /* ---------------- engine helpers shared by builder / sim / scout ---------------- */
  TL.engine = {
    cap(level, units) {
      let extra = 0; (units || []).forEach(u => (u.items || []).forEach(i => { if (TL.data.item(i)?.type === 'special') extra++; }));
      return Number(level) + extra;
    },
    // Trait computation: distinct champions; emblem-granted traits; Collab assignment; K/DA counts total star level.
    // The same boards are asked about over and over (the bots weigh every purchase): what was worked out is kept. Callers get a list of their own
    traits(units, opts = {}) {
      let key = (TL.data.ko() ? '1' : '0') + (opts.collab || []).join() + ';'; for (const u of units) { key += u.champ + ':' + (u.star || 1); for (const i of u.items || []) { const g = TL.data.item(i)?.grantsTrait; if (g) key += '+' + g; } key += '|'; }
      let got = TRAITS.get(key); if (!got || got.some(([x, tiers]) => x.trait?.tiers !== tiers)) { if (TRAITS.size > 3000) TRAITS.clear(); TRAITS.set(key, got = this._traits(units, opts).map(x => [x, x.trait?.tiers])); } return got.map(([x]) => x);
    },
    _traits(units, opts) {
      const per = {}; // trait -> Map(key -> value)
      const collab = new Set(opts.collab || []);
      units.forEach(u => {
        const c = TL.data.champ(u.champ); if (!c) return;
        const own = new Set(c.traits), k = 'c:' + TL.data.baseId(c.id); // two Sonas in different bands are still one champion
        if (collab.has(c.id) && !own.has('Collab')) own.add('Collab');
        const granted = (u.items || []).map(i => TL.data.item(i)).filter(i => i && i.grantsTrait && !own.has(i.grantsTrait)).map(i => i.grantsTrait);
        own.forEach(t => { (per[t] = per[t] || new Map()); per[t].set(k, Math.max(per[t].get(k) || 0, u.star || 1)); });
        granted.forEach(t => { (per[t] = per[t] || new Map()); per[t].set(k, Math.max(per[t].get(k) || 0, u.star || 1)); });
      });
      const out = [];
      Object.entries(per).forEach(([name, mp]) => {
        const t = TL.data.trait(name);
        const count = t && t.countMode === 'stars' ? TL.sum([...mp.values()]) : mp.size;
        const tiers = t ? t.tiers.map(x => x.min) : [];
        let ai = -1; tiers.forEach((m, i) => { if (count >= m) ai = i; });
        const next = tiers.find(m => m > count) ?? null;
        let style = 'none';
        if (ai >= 0) {
          if (t.type === 'unique') style = 'unique';
          else if (tiers.length === 1) style = 'gold';
          else if (ai === tiers.length - 1) style = tiers.length >= 4 ? 'prism' : 'gold';
          else if (ai === 0) style = 'bronze';
          else style = (ai >= tiers.length - 2 && tiers.length >= 4) ? 'gold' : 'silver';
        }
        out.push({ name, ko: (TL.data.ko() && t?.nameKo) || name, trait: t, count, tiers, active: ai, next, style, mode: t?.countMode || 'units', members: [...mp.keys()].map(k => k.slice(2)) });
      });
      out.sort((a, b) => (b.active >= 0) - (a.active >= 0) || (b.active - a.active) || b.count - a.count || a.name.localeCompare(b.name));
      return out;
    },
    traitsHTML(list, compact = false) {
      if (!list.length) return '<div class="empty">보드에 챔피언을 배치하면 특성이 집계돼.</div>';
      // in-game style trait tracker: hex badge (tier colour) with trait icon, count, breakpoint chain
      return '<div class="traits">' + list.map(x => {
        const t = x.trait, ko = '';
        const eff = (() => { const r = t && (x.active >= 0 ? t.tiers[x.active] : t.tiers[0]); const e = TL.data.eff(r); return e ? `<div class="teff">${x.active >= 0 ? '' : '(' + r.min + ') '}${TL.esc(e.length > 90 ? e.slice(0, 90) + '…' : e)}</div>` : ''; })();
        return `<div class="trait t-${x.style} ${x.active < 0 ? 'inactive' : ''}" data-trait="${TL.esc(x.name)}" data-tcount="${x.count}" data-tact="${x.active}" data-tstyle="${x.style}" data-tmem="${TL.esc((x.members || []).join(','))}">${TL.ui.trait(x.name, x.style, 'badge')}<div class="tbody"><div class="tn"><span class="tcount">${x.count}</span>${TL.esc(x.ko)}${ko}${x.mode === 'stars' ? '<span class="pill xs" title="총 별 레벨로 집계">★합</span>' : ''}${t?.type === 'unique' ? '<span class="tiny">고유</span>' : ''}</div>${compact ? '' : `<div class="bps">${x.tiers.map((m, i) => `<span class="${i <= x.active ? 'hit' : ''} ${m === x.next ? 'next' : ''}">${m}</span>`).join('<i>›</i>')}${x.next ? `<span class="tiny" style="background:none">+${x.next - x.count}</span>` : ''}</div>${eff}`}</div></div>`;
      }).join('') + '</div>';
    },
    sellValue(cost, star) {
      const copies = star === 3 ? 9 : star === 2 ? 3 : 1; const inv = cost * copies;
      if (star === 1 || cost === 1) return inv; return inv - 1;
    },
    copies: star => (star === 3 ? 9 : star === 2 ? 3 : 1),
    xpToNext(level) { const r = TL.data.rules().xpToNext; const v = r[String(level)]; return v == null ? null : Number(v); },
    oddsRow(level) { const o = TL.data.odds().odds; return (o[String(level)] || o['8'] || [100, 0, 0, 0, 0]).map(Number); },
    poolSize(cost) { const p = TL.data.odds().poolSize || {}; const v = p[String(cost)]; return v == null ? null : Number(v); },
    passiveIncome(stage, round) { const pi = TL.data.rules().passiveIncome; return Number(pi.byRound?.[`${stage}-${round}`] ?? pi.default ?? 5); },
    interest(gold) { const i = TL.data.rules().interest || { per: 10, max: 5 }; return Math.min(i.max, Math.floor(Math.max(0, gold) / i.per)); },
    streakGold(streak) { const n = Math.abs(streak); const row = (TL.data.rules().streakGold || []).find(r => n >= r.min && n <= r.max); return row ? row.gold : 0; },
    stageDamage(stage) { const d = TL.data.rules().stageDamage || {}; const keys = Object.keys(d).map(Number).sort((a, b) => a - b); let v = 0; keys.forEach(k => { if (stage >= k) v = d[k]; }); return Number(v); },
    roundType(stage, round) {
      const r = TL.data.rules().rounds; if (stage === 1) return r.stage1[round - 1] || 'pve';
      return r.stageN[round - 1] || 'pvp';
    },
    roundsInStage(stage) { const r = TL.data.rules().rounds; return stage === 1 ? r.stage1.length : r.stageN.length; },
    isAugmentRound(stage, round) { return (TL.data.rules().augmentRounds || []).includes(`${stage}-${round}`); },
    /* per-shop chance to see ≥1 copy of target; pool-aware (approx, with replacement within one shop) */
    shopHitChance(level, champId, poolLeft) {
      const c = TL.data.champ(champId); if (!c) return 0;
      const odds = this.oddsRow(level); const tierP = (odds[c.cost - 1] || 0) / 100; if (!tierP) return 0;
      const tierTotal = poolLeft.tierTotal(c.cost); const mine = poolLeft.get(champId); if (!tierTotal || !mine) return 0;
      const p = tierP * mine / tierTotal; return 1 - Math.pow(1 - p, 5);
    },
    /* Monte Carlo: probability of buying `need` copies within `gold` (2g per roll; buying costs gold too) */
    rolldown({ level, champId, need, gold, otherHeld = 0, ownedHeld = 0, sims = 2000, includeUnlock = false }) {
      const c = TL.data.champ(champId); if (!c) return null;
      const pool = this.poolSize(c.cost); if (!pool) return { error: '풀 크기 미확정(데이터 없음)' };
      const odds = this.oddsRow(level); const tierP = (odds[c.cost - 1] || 0) / 100;
      const same = TL.data.champs().filter(x => x.cost === c.cost && (includeUnlock || !x.unlock || x.id === champId));
      const others = (same.length - 1) * pool; // other champions of tier assumed untouched by default
      let hits = 0, goldUsedTotal = 0, rollsTotal = 0;
      for (let s = 0; s < sims; s++) {
        let left = Math.max(0, pool - otherHeld - ownedHeld), g = gold, got = 0, rolls = 0, otherLeft = others;
        while (got < need && g >= 2) {
          g -= 2; rolls++;
          for (let k = 0; k < 5 && got < need; k++) {
            if (Math.random() >= tierP) continue;
            const tot = left + otherLeft; if (!tot) continue;
            if (Math.random() < left / tot) { if (g >= c.cost) { g -= c.cost; got++; left--; } }
          }
        }
        if (got >= need) { hits++; goldUsedTotal += gold - g; rollsTotal += rolls; }
      }
      return { p: hits / sims, avgGold: hits ? goldUsedTotal / hits : null, avgRolls: hits ? rollsTotal / hits : null, sims, poolLeft: Math.max(0, pool - otherHeld - ownedHeld), tierP };
    },
  };

  /* ---------------- hex board component (shared) ---------------- */
  // units: [{id,champ,star,items,pos}], opts: {el, enemy, selected, onSelect, onMove, onDropChamp, onDropItem, onRemove, marks:{id:'carry'|'tank'}, highlight:{pos:'threat'|'warn'}, flip, mini}
  TL.board = {
    render(el, units, opts = {}) {
      const rows = 4, cols = 7; let html = '';
      const order = []; for (let r = 0; r < rows; r++) order.push(opts.flip ? rows - 1 - r : r);
      order.forEach(r => {
        const odd = r % 2 === 1; const lead = opts.flip ? !odd : odd; // 180° rotation mirrors the row stagger
        if (lead) html += '<span class="hexrow-spacer"></span>';
        for (let cc = 0; cc < cols; cc++) { const c = opts.flip ? cols - 1 - cc : cc;
          const pos = r * cols + c; const u = units.find(x => x.pos === pos); const ch = u && TL.data.champ(u.champ);
          const hl = opts.highlight?.[pos] || ''; const sel = u && opts.selected === u.id ? 'sel' : '';
          const mark = u && opts.marks?.[u.id];
          const items = u ? (u.items || []).map(i => TL.ui.item(i)).join('') : '';
          const art = u && TL.img.champ(u.champ);
          html += `<button type="button" class="hex ${u ? 'occ cost-' + ch?.cost : 'empty'} ${hl} ${sel}" data-pos="${pos}" ${u ? `data-uid="${u.id}" draggable="${opts.mini || opts.readOnly ? 'false' : 'true'}"` : ''} title="${u ? TL.esc((ch ? TL.data.name(ch) + ' · ' + ch.cost + '코스트 · ' + ch.traits.map(TL.data.tn).join(', ') : '?') + ((u.items || []).length ? '\n아이템: ' + u.items.map(TL.data.itn).join(', ') : '')) : `${r + 1}행 ${c + 1}열`}">`
            + (u ? `<span class="hx-in">${art ? `<img class="hx-art" src="${art}" alt="" draggable="false" loading="lazy">` : ''}<span class="hx-shade"></span>${mark ? `<span class="role">${mark === 'carry' ? '⚔' : '🛡'}</span>` : ''}<span class="hs">${'★'.repeat(u.star || 1)}</span><span class="hn">${TL.esc(TL.data.name(ch))}</span>${items ? `<span class="hi">${items}</span>` : ''}</span>` : `<span class="pos">${r + 1}-${c + 1}</span>`)
            + '</button>';
        }
        if (!lead) html += '<span class="hexrow-spacer"></span>';
      });
      el.innerHTML = html;
      el.classList.toggle('enemy', !!opts.enemy);
      el.classList.toggle('tilt', !opts.mini && !opts.noTilt && TL.state?.settings?.board3d !== false);
      if (!opts.mini) TL.board.wire(el, opts);
    },
    wire(el, opts) { // clicks and drag & drop for .hex buttons, whatever draws them
      if (opts.readOnly) {
        if (opts.onInspect) TL.$$('.hex.occ', el).forEach(h => {
          h.onclick = () => opts.onInspect(h.dataset.uid);
          h.oncontextmenu = e => { e.preventDefault(); opts.onInspect(h.dataset.uid); };
        });
        return;
      }
      TL.$$('.hex', el).forEach(h => {
        const pos = +h.dataset.pos;
        h.onclick = () => opts.onClick && opts.onClick(pos, h.dataset.uid || null);
        h.oncontextmenu = e => { e.preventDefault(); if (h.dataset.uid && opts.onRemove) opts.onRemove(h.dataset.uid); };
        h.ondragstart = e => { opts.onDrag?.(e, h); e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'unit', uid: h.dataset.uid, from: opts.zone || 'board' })); e.dataTransfer.effectAllowed = 'move'; };
        h.ondragover = e => { e.preventDefault(); h.classList.add('drop'); };
        h.ondragleave = () => h.classList.remove('drop');
        h.ondrop = e => { e.preventDefault(); h.classList.remove('drop'); let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return; } opts.onDrop && opts.onDrop(d, { zone: opts.zone || 'board', pos, uid: h.dataset.uid || null }); };
      });
    },
    renderBench(el, bench, opts = {}) {
      el.innerHTML = bench.map((u, i) => { const ch = u && TL.data.champ(u.champ); const art = u && TL.img.champ(u.champ); return `<div class="slot ${u ? 'occ cost-' + ch?.cost : ''} ${u && opts.selected === u.id ? 'sel' : ''}" data-slot="${i}" ${u ? `data-uid="${u.id}" draggable="${opts.readOnly ? 'false' : 'true'}" title="${TL.esc(TL.data.name(ch) + ' · ' + (ch?.traits || []).map(TL.data.tn).join(', '))}"` : ''} tabindex="0">${u ? `${art ? `<img class="sl-art" src="${art}" alt="" draggable="false" loading="lazy">` : ''}<span class="hs">${'★'.repeat(u.star)}</span><span class="hn">${TL.esc(TL.data.name(ch))}</span>${u.items?.length ? `<span class="hi">${u.items.map(x => TL.ui.item(x)).join('')}</span>` : ''}` : `<span class="dim">${i + 1}</span>`}</div>`; }).join('');
      TL.board.wireBench(el, opts);
    },
    wireBench(el, opts) {
      if (opts.readOnly) {
        TL.$$('.slot', el).forEach(s => { s.onclick = null; s.oncontextmenu = e => e.preventDefault(); s.ondragstart = e => e.preventDefault(); });
        return;
      }
      TL.$$('.slot', el).forEach(s => {
        const i = +s.dataset.slot;
        s.onclick = () => opts.onClick && opts.onClick(i, s.dataset.uid || null);
        s.oncontextmenu = e => { e.preventDefault(); if (s.dataset.uid && opts.onRemove) opts.onRemove(s.dataset.uid); };
        s.ondragstart = e => { opts.onDrag?.(e, s); e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'unit', uid: s.dataset.uid, from: 'bench' })); };
        s.ondragover = e => { e.preventDefault(); s.classList.add('drop'); };
        s.ondragleave = () => s.classList.remove('drop');
        s.ondrop = e => { e.preventDefault(); s.classList.remove('drop'); let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return; } opts.onDrop && opts.onDrop(d, { zone: 'bench', slot: i, uid: s.dataset.uid || null }); };
      });
    },
    neighbors(pos) { // pointy-top offset rows: odd rows shifted right
      const r = Math.floor(pos / 7), c = pos % 7, odd = r % 2 === 1;
      const d = odd ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
      return d.map(([dr, dc]) => [r + dr, c + dc]).filter(([rr, cc]) => rr >= 0 && rr < 4 && cc >= 0 && cc < 7).map(([rr, cc]) => rr * 7 + cc);
    },
  };

  /* ---------------- roster (champion picker) ---------------- */
  TL.roster = {
    filterHTML(prefix, f) {
      const costs = TL.data.costs(); const traits = TL.data.traits().slice().sort((a, b) => (a.type === 'unique') - (b.type === 'unique') || TL.data.tn(a.name).localeCompare(TL.data.tn(b.name), 'ko'));
      return `<div class="roster-tools"><input id="${prefix}Q" placeholder="챔피언·특성 검색 (한/영)" value="${TL.esc(f.q || '')}"/>
        <select id="${prefix}Cost"><option value="all">전체 코스트</option>${costs.map(c => `<option value="${c}" ${String(f.cost) === String(c) ? 'selected' : ''}>${c}코스트</option>`).join('')}</select>
        <select id="${prefix}Trait"><option value="all">전체 특성</option>${traits.map(t => `<option value="${TL.esc(t.name)}" ${f.trait === t.name ? 'selected' : ''}>${TL.esc(TL.data.tn(t.name))}${t.type === 'unique' ? ' (고유)' : ''}</option>`).join('')}</select>
        ${f.unlock !== undefined ? `<select id="${prefix}Unlock"><option value="all">해금: 전체</option><option value="base" ${f.unlock === 'base' ? 'selected' : ''}>기본 상점</option><option value="unlock" ${f.unlock === 'unlock' ? 'selected' : ''}>해금형 전체</option><option value="unlocked" ${f.unlock === 'unlocked' ? 'selected' : ''}>해금 완료</option><option value="locked" ${f.unlock === 'locked' ? 'selected' : ''}>미해금</option></select>` : ''}</div>`;
    },
    list(f, unlocked = {}) {
      const q = (f.q || '').trim().toLowerCase();
      return TL.data.champs().filter(c => (f.cost === 'all' || !f.cost || String(c.cost) === String(f.cost)) && (f.trait === 'all' || !f.trait || c.traits.includes(f.trait))
        && (!f.unlock || f.unlock === 'all' || (f.unlock === 'base' && !c.unlock) || (f.unlock === 'unlock' && c.unlock) || (f.unlock === 'unlocked' && c.unlock && unlocked[c.id]) || (f.unlock === 'locked' && c.unlock && !unlocked[c.id]))
        && (!q || c.name.toLowerCase().includes(q) || (c.nameKo || '').includes(q) || c.traits.some(t => t.toLowerCase().includes(q) || TL.data.tn(t).includes(q)) || c.role.toLowerCase().includes(q) || (c.roleKo || '').includes(q)))
        .sort((a, b) => a.cost - b.cost || TL.data.name(a).localeCompare(TL.data.name(b), 'ko'));
    },
    cardsHTML(list, opts = {}) {
      if (!list.length) return '<div class="empty" style="grid-column:1/-1">검색 결과 없음</div>';
      return list.map(c => { const locked = c.unlock && !(opts.unlocked || {})[c.id]; return `<div class="ch cost-${c.cost} ${locked && opts.dimLocked ? 'locked' : ''} ${opts.sel === c.id ? 'sel' : ''}" draggable="true" data-champ="${c.id}" tabindex="0" title="${TL.esc(TL.data.name(c) + ' · ' + TL.data.role(c) + (c.unlock ? '\n해금 조건: ' + ((TL.data.ko() && c.unlockConditionKo) || c.unlockCondition || '미공개') : ''))}">${TL.ui.champ(c, 'ch-art')}<span class="ch-body"><span class="nm">${TL.esc(TL.data.name(c))}</span><span class="tr">${c.traits.map(t => TL.ui.trait(t, 'none', 'xs') + `<em>${TL.esc(TL.data.tn(t))}</em>`).join('')}</span></span><span class="cs">${c.cost}</span>${c.unlock ? `<span class="lk" title="${(opts.unlocked || {})[c.id] ? '해금됨' : '해금형'}">${(opts.unlocked || {})[c.id] ? '🔓' : '🔒'}</span>` : ''}</div>`; }).join('');
    },
    bind(host, onPick) {
      TL.$$('[data-champ]', host).forEach(el => {
        el.onclick = () => onPick(el.dataset.champ);
        el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(el.dataset.champ); } };
        el.ondragstart = e => { e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'champ', champ: el.dataset.champ })); e.dataTransfer.effectAllowed = 'copy'; };
      });
    },
  };

  /* ---------------- in-game Team Planner code ----------------
     Format (TFT client "팀 플래너" code): "02" + 10 slots x 3 hex digits (champion team_planner_code, "000" = empty)
     + set id ("TFTSet19"). Champion numbers = Riot unit `code` (Blitz Set 19 feed), e.g. 0x413 = 1043 = Lillia.
     The planner holds champions only (no positions / stars / items); transformation forms share the base unit's code. */
  TL.planner = {
    SLOTS: 10,
    setId() { const m = TL.data.bundle()?.champions?.meta || {}; return m.plannerSet || ('TFTSet' + (m.set || 19)); },
    // code number -> base champion (forms excluded)
    byCode() {
      const m = {};
      TL.data.champs().forEach(c => { if (c.plannerCode && (!m[c.plannerCode] || (m[c.plannerCode].formOf && !c.formOf))) m[c.plannerCode] = c; });
      return m;
    },
    base(id) { const c = TL.data.champ(id); return c && c.formOf ? (TL.data.champByName(c.formOf) || c) : c; },
    encode(champIds) {
      const seen = new Set(); const list = [];
      (champIds || []).forEach(id => { const c = TL.planner.base(id); if (c && c.plannerCode && !seen.has(c.plannerCode)) { seen.add(c.plannerCode); list.push(c); } });
      list.sort((a, b) => a.cost - b.cost || TL.data.name(a).localeCompare(TL.data.name(b), 'ko'));
      const used = list.slice(0, this.SLOTS);
      const hex = used.map(c => c.plannerCode.toString(16).padStart(3, '0')).join('').padEnd(this.SLOTS * 3, '0');
      return { code: '02' + hex + this.setId(), champs: used.map(c => c.id), dropped: list.slice(this.SLOTS).map(c => c.id) };
    },
    decode(text) {
      const raw = String(text || '').replace(/\s+/g, '');
      const m = raw.match(/02([0-9a-fA-F]{30})(TFTSet\d+)?/);
      if (!m) return { ok: false, champs: [], unknown: [], error: '팀 코드 형식이 아니야. 예: 0241340f44a427407411412438000000TFTSet19' };
      const map = this.byCode(); const champs = [], unknown = [];
      for (let i = 0; i < this.SLOTS; i++) {
        const n = parseInt(m[1].substr(i * 3, 3), 16); if (!n) continue;
        const c = map[n]; if (c) { if (!champs.includes(c.id)) champs.push(c.id); } else unknown.push(n);
      }
      const set = m[2] || null;
      return { ok: champs.length > 0, champs, unknown, set, setMismatch: !!(set && set !== this.setId()), error: champs.length ? null : '코드에 현재 데이터(' + this.setId() + ')의 챔피언이 없어.' };
    },
    // champions -> board with role-based placement (front: tanks/fighters, back: the rest)
    toBoard(champIds) {
      const front = [], back = [];
      champIds.forEach(id => { const c = TL.data.champ(id); (/Tank|Fighter/.test(c?.role || '') ? front : back).push(id); });
      const frontPos = [3, 2, 4, 1, 5, 0, 6, 10, 9, 11, 8, 12, 7, 13], backPos = [21, 27, 22, 26, 23, 25, 24, 14, 20, 15, 19, 16, 18, 17], used = new Set();
      const take = order => { const p = order.find(x => !used.has(x)); used.add(p); return p; };
      return [...front.map(id => ({ id, pos: take(frontPos) })), ...back.map(id => ({ id, pos: take(backPos) }))]
        .map(x => ({ id: TL.uid('u'), champ: x.id, star: 1, items: [], pos: x.pos }));
    },
    async copy(code) {
      try { await navigator.clipboard.writeText(code); TL.toast('팀 코드 복사됨 — 게임 팀 플래너에 붙여넣기', 'ok'); return true; }
      catch (e) { TL.modal('팀 코드', `<div class="tiny" style="margin-bottom:6px">자동 복사가 막혀 있어. 아래 코드를 직접 복사해.</div><input class="tp-code" readonly value="${TL.esc(code)}" onclick="this.select()" style="width:100%"/>`); return false; }
    },
    // reusable copy button for any list of champion ids
    chipHTML(champIds, label = '팀 코드') {
      const r = this.encode(champIds); if (!r.champs.length) return '';
      return `<button type="button" class="xs tp-btn" data-tpcopy="${TL.esc(r.code)}" title="${TL.esc(r.code + '\n게임 팀 플래너에서 코드 가져오기로 붙여넣기 · 챔피언 ' + r.champs.length + '명' + (r.dropped.length ? ' (10명 초과분 제외)' : ''))}">📋 ${TL.esc(label)}</button>`;
    },
    // bulk export: entries = [{name, champs:[ids]}] -> modal with every code + copy-all + .txt download
    exportList(title, entries, fileBase = 'tft-team-codes') {
      const rows = entries.map(e => ({ name: e.name, r: this.encode(e.champs) })).filter(x => x.r.champs.length);
      if (!rows.length) return TL.toast('내보낼 팀 코드가 없어.', 'err');
      const text = `# ${title} · ${this.setId()} · ${new Date().toISOString().slice(0, 10)}\n# 게임 팀 플래너 → 가져오기에 코드를 붙여넣기 (챔피언 구성만, 위치·별·아이템 없음)\n` + rows.map(x => `${x.name}\t${x.r.code}`).join('\n') + '\n';
      TL.modal(`팀 코드 내보내기 — ${title} (${rows.length}개)`, `<div class="tp-list" style="max-height:52vh;overflow:auto">${rows.map(x => `<div class="row nw" style="gap:6px;margin-bottom:4px"><span class="small" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${TL.esc(x.r.champs.map(id => TL.data.name(TL.data.champ(id))).join(' · '))}">${TL.esc(x.name)}</span><input class="tp-code" readonly value="${TL.esc(x.r.code)}" onclick="this.select()" style="width:min(330px,55%)"/><button class="xs" data-tpcopy="${TL.esc(x.r.code)}">복사</button></div>`).join('')}</div>
        <div class="row" style="margin-top:8px"><button class="sm gold" id="tpAll">전체 복사</button><button class="sm" id="tpTxt">.txt 파일로 내보내기</button></div>`);
      this.bind(TL.$('#modalBody'));
      const all = document.getElementById('tpAll'); if (all) all.onclick = async () => { try { await navigator.clipboard.writeText(text); TL.toast(`${rows.length}개 코드 복사됨`, 'ok'); } catch (e) { TL.download(fileBase + '.txt', text, 'text/plain'); } };
      const txt = document.getElementById('tpTxt'); if (txt) txt.onclick = () => TL.download(fileBase + '.txt', text, 'text/plain;charset=utf-8');
      return text;
    },
    bind(host) { TL.$$('[data-tpcopy]', host).forEach(b => b.onclick = e => { e.stopPropagation(); TL.planner.copy(b.dataset.tpcopy); }); },
  };

  /* ---------------- augment immediate rewards ----------------
     Parses the official (English) augment description into the rewards granted at pick time
     ("Gain a Guinsoo's Rageblade.", "Gain 2 Magnetic Removers and 3 free rerolls.", "Choose 1 of 4 Artifacts." …).
     Conditional / delayed sentences (when, if, every, next, in N rounds, at level, on stage …) are NOT applied and are
     returned in `skipped` so the simulator can show them as "manual". Text source = game client strings (Blitz feed). */
  TL.augGrant = (() => {
    const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    const norm = s => String(s || '').toLowerCase().replace(/[’'`.]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => w.length > 3 ? w.replace(/(es|s)$/, m => (w.endsWith('ss') ? m : '')) : w).join(' ');
    let _items = null, _champs = null;
    const itemMap = () => {
      if (_items && _items.src === TL.data.items()) return _items.m;
      const m = {}; TL.data.items().forEach(i => { m[norm(i.name)] = i.id; });
      _items = { src: TL.data.items(), m }; return m;
    };
    const champMap = () => {
      if (_champs && _champs.src === TL.data.champs()) return _champs.m;
      const m = {}; TL.data.champs().filter(c => !c.formOf).forEach(c => { m[norm(c.name)] = c.id; const f = norm(c.name).split(' ')[0]; if (!(f in m)) m[f] = c.id; });
      _champs = { src: TL.data.champs(), m }; return m;
    };
    const traitByName = n => TL.data.traits().find(t => norm(t.name) === norm(n));
    const COND = /\b(when|whenever|if|after|afterwards|every|each|next|until|while|then|first time|round start|at level|on stage|at the start|for the next|in \d+ rounds?|per |instead|the first)\b/i;
    const CONS = [
      [/^golden (item )?remover$/, 'golden'], [/^magnetic remover$/, 'remover'], [/^(item )?remover$/, 'remover'], [/^reforger$/, 'reforger'],
      [/^lesser champion duplicator$/, 'lesser'], [/^tiny (champion )?duplicator$/, 'tiny'], [/^champion duplicator$/, 'dup'],
      [/^radiant lucky item chest$/, 'radiantChest'], [/^lucky item chest$/, 'luckyChest'],
      [/^component anvil$/, 'compAnvil'], [/^completed item anvil$/, 'doneAnvil'], [/^artifact anvil$/, 'artAnvil'], [/^gray loot orb$/, 'grayOrb'],
    ];
    function part(p, out, ctx) {
      let t = p.trim().replace(/^(and|now)\s+/i, '').replace(/\s+(now|immediately)$/i, '').trim(); if (!t) return true;
      if (/^(an item which|which|then flip|flip)/i.test(t)) return true; // trailing explanation
      let n = 1; const q = t.match(/^(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(.*)$/i);
      if (q) { n = /^\d+$/.test(q[1]) ? +q[1] : NUM[q[1].toLowerCase()]; t = q[2]; }
      const low = t.toLowerCase();
      let m;
      if ((m = low.match(/^but lose (\d+) gold$/))) return out.push({ k: 'gold', n: -m[1] }), true;
      if ((m = low.match(/^random (gold|silver|prismatic) augment$/))) return out.push({ k: 'randAug', tier: m[1][0].toUpperCase() + m[1].slice(1) }), true;
      if (/^gold$/.test(low)) return out.push({ k: 'gold', n }), true;
      if ((m = low.match(/^gold of random champions$/))) return out.push({ k: 'goldChamps', n }), true;
      if ((m = low.match(/^gold of champions that all share a trait$/))) return out.push({ k: 'goldChamps', n, shareTrait: true }), true;
      if (/^xp$/.test(low)) return out.push({ k: 'xp', n }), true;
      if (/^(free )?(shop )?rerolls?$/.test(low)) return out.push({ k: 'reroll', n }), true;
      if (/^(?:player |tactician )?health$/.test(low)) return out.push({ k: 'hp', n }), true;
      t = t.replace(/\s+item$/i, ''); const nn = norm(t);
      if ((m = low.match(/^(\d)-star copy$/))) return out.push({ k: 'copyChamp', star: +m[1] }), true;
      if ((m = low.match(/^copy of each (\d)-cost champions?$/))) return out.push({ k: 'eachCost', cost: +m[1] }), true;
      for (const [re, type] of CONS) if (re.test(nn)) return out.push({ k: 'cons', type, n }), true;
      if ((m = low.match(/^copies of a random (item )?component$/))) return out.push({ k: 'randComp', n, same: true }), true;
      if (/^random (item )?components?$/.test(low) || /^(item )?components?$/.test(low)) return out.push({ k: 'randComp', n }), true;
      if ((m = low.match(/^random completed items?(?: that builds? from (.+))?$/))) { const from = m[1] ? itemMap()[norm(m[1].replace(/^an? /, ''))] : null; return out.push({ k: 'randDone', n, from }), true; }
      if (/^random tank items?$/.test(low)) return out.push({ k: 'randDone', n, tank: true }), true;
      if (/^(random )?emblems?( of a random trait)?$/.test(low) && (/random/.test(low) || /^emblems?$/.test(low) && ctx.randomEmblem)) return out.push({ k: 'randEmblem', n }), true;
      if (/^random emblems?$/.test(low) || /^emblem of a random trait$/.test(low)) return out.push({ k: 'randEmblem', n }), true;
      if (/^emblem (that matches their class|for one of their traits)$/.test(low)) return out.push({ k: 'emblemOfLast', n, cls: /class/.test(low) }), true;
      if (/^random artifacts?$/.test(low)) return out.push({ k: 'choice', pool: 'artifact', n: 1, of: 1 }), true;
      if (/^(random )?radiant items?$/.test(low)) return out.push({ k: 'choice', pool: 'radiant', n: 1, of: 1 }), true;
      // champions
      if ((m = low.match(/^(?:random )?(?:(\d)-star )?(\d)-cost (?:(non-tank|tank) )?champions?$/))) return out.push({ k: 'randChamp', n, star: +(m[1] || 1), cost: +m[2], tank: m[3] || null }), true;
      if ((m = low.match(/^random (\d)-star (\d)-cost (?:(non-tank|tank) )?champions?$/))) return out.push({ k: 'randChamp', n, star: +m[1], cost: +m[2], tank: m[3] || null }), true;
      if ((m = low.match(/^copies of a random (\d)-cost champion$/))) return out.push({ k: 'randChamp', n, star: 1, cost: +m[1], same: true }), true;
      if ((m = t.match(/^(.+?) champions$/)) && traitByName(m[1])) return out.push({ k: 'traitChamps', n, trait: traitByName(m[1]).name }), true;
      if (traitByName(t.replace(/s$/, ''))) return out.push({ k: 'traitChamps', n, trait: traitByName(t.replace(/s$/, '')).name }), true;
      // named item / emblem / champion
      const it = itemMap()[nn]; if (it) return out.push({ k: 'item', id: it, n }), true;
      const st = t.match(/^(\d)-star (.+)$/); const cn = norm(st ? st[2] : t); const ch = champMap()[cn];
      if (ch) { out.push({ k: 'champ', id: ch, n, star: st ? +st[1] : 1 }); return true; }
      return false;
    }

    /* ---------- conditional / ongoing effects → triggers & combat buffs (applied by the simulator / battle engine) ---------- */
    const W2N = w => (/^\d+$/.test(w) ? +w : NUM[String(w).toLowerCase()] || 1);
    function body2grants(body, prev) {
      let b = body.trim().replace(/[.!]$/, '').replace(/^gain\s+/i, ''); let m;
      if (/^(another|the same one again)\b/i.test(b) || /^gain another\b/i.test(b)) return /same one/i.test(b) ? [{ k: 'sameChamp', n: 1 }] : prev.map(g => ({ ...g, n: g.k === 'gold' || g.k === 'xp' || g.k === 'reroll' ? g.n : 1 }));
      if ((m = b.match(/^(\d+)$/)) || (m = b.match(/^(\d+|a|an|one|two|three) more(?: of them)?$/i)) || (m = b.match(/^(\d+) every round$/i))) return prev.slice(0, 1).map(g => ({ ...g, n: W2N(m[1]) }));
      if (/^(that|it|the package) again$/i.test(b) || /^every round$/i.test(b)) return prev.map(g => ({ ...g }));
      b = b.replace(/^an additional /i, '');
      const out = []; const ok = b.split(/,\s*(?:and\s+)?|\s+and\s+/).every(x => part(x, out, {})); return ok ? out : [];
    }
    function statFx(txt) {
      const fx = {}; let m; const t = String(txt);
      if ((m = t.match(/(\d+(?:\.\d+)?)% Attack Damage and Ability Power/i))) fx.adap = +m[1];
      else { if ((m = t.match(/(\d+(?:\.\d+)?)% Attack Damage/i))) fx.ad = +m[1]; if ((m = t.match(/(\d+(?:\.\d+)?)% Ability Power/i))) fx.ap = +m[1]; }
      if ((m = t.match(/(\d+(?:\.\d+)?)% Attack Speed/i))) fx.as = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?) Armor and Magic Resist/i))) { fx.armor = +m[1]; fx.mr = +m[1]; }
      else { if ((m = t.match(/(\d+(?:\.\d+)?) Armor\b/i))) fx.armor = +m[1]; if ((m = t.match(/(\d+(?:\.\d+)?) Magic Resist/i))) fx.mr = +m[1]; }
      if ((m = t.match(/(\d+(?:\.\d+)?)% Damage Amp/i))) fx.amp = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?)% Durability/i))) fx.dr = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?)% (?:max )?Health/i))) fx.hpPct = +m[1]; else if ((m = t.match(/(\d+) Health/i))) fx.hp = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?)% Omnivamp/i))) fx.vamp = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?)% Critical Strike Chance/i))) fx.crit = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?)% Critical Strike Damage/i))) fx.critDmg = +m[1];
      if ((m = t.match(/(\d+(?:\.\d+)?) Mana Regen/i))) fx.manaRegen = +m[1];
      else if ((m = t.match(/(\d+(?:\.\d+)?) Mana\b/i))) fx.mana = +m[1];
      if (/\bPrecision\b/i.test(t)) fx.precision = true;
      return fx;
    }
    const traitWord = w => { const x = String(w).trim().replace(/s$/i, ''); const tr = traitByName(x) || traitByName(w.trim()); return tr ? tr.name : null; };
    function buffOf(s) {
      let m, cond = {}, trait = null, gain;
      // Static and condition-based bonuses. Unsupported event mechanics stay explicitly manual.
      if ((m = s.match(/^After (\d+) seconds of combat, your (?:units|champions|allies|team) gain (.+)$/i))) { cond.after = +m[1]; gain = m[2]; }
      else if ((m = s.match(/^Allies that start combat in the back row begin combat at (\d+)% Health but gain (.+)$/i))) { cond.backRow = true; cond.startHp = +m[1]; gain = m[2]; }
      else if ((m = s.match(/^If you field at least one 5-cost champion, your 1 to 4-cost champions gain (.+)$/i))) { cond.if5 = true; cond.maxCost = 4; gain = m[1]; }
      else if ((m = s.match(/^Allies in your back 2 rows gain (.+?) for each ally that starts combat in your front row$/i))) { cond.back2 = true; cond.perFront = true; gain = m[1]; }
      else if ((m = s.match(/^(?:Your team|Allies) gains? (.+?) for each ally that starts combat in your front row$/i))) { cond.perFront = true; gain = m[1]; }
      else if ((m = s.match(/^Your team gains (.+?) for each active non-unique trait$/i))) { cond.perTrait = true; gain = m[1]; }
      else if ((m = s.match(/^Your team gains (.+?) (?:for each|per) unique unlockable champion fielded$/i))) { cond.perUnlockable = true; gain = m[1]; }
      else if ((m = s.match(/^Combat start: Allies grant other adjacent allies (.+)$/i))) { cond.adjacentAura = true; gain = m[1]; }
      else if ((m = s.match(/^Champions gain (.+?) for each ally that shares a trait with them$/i))) { cond.perShared = true; gain = m[1]; }
      else if ((m = s.match(/^Allies gain (.+?), increased by (\d+) per player level$/i))) { cond.perLevel = +m[2]; gain = m[1]; }
      else if ((m = s.match(/^Champions without items equipped gain (.+)$/i))) { cond.noItems = true; gain = m[1]; }
      else if ((m = s.match(/^Your champions holding an item gain (.+)$/i))) { cond.hasItem = true; gain = m[1]; }
      else if ((m = s.match(/^Your (\d)-cost champions gain (.+)$/i))) { cond.cost = +m[1]; gain = m[2]; }
      else if ((m = s.match(/^Your 3-cost champions and all allies equipped with an Emblem gain (.+)$/i))) { cond.cost3OrEmblem = true; gain = m[1]; }
      else if ((m = s.match(/^Allies equipped with (.+?) gain Precision and (.+)$/i))) { cond.item = m[1]; cond.precision = true; gain = m[2]; }
      else if ((m = s.match(/^Your champion that starts combat in the center of the front row gains (.+)$/i))) { cond.centerFront = true; gain = m[1]; }
      else if ((m = s.match(/^If you have exactly (\d+) allies in your first row, grant them (.+)$/i))) { cond.frontCountExact = +m[1]; cond.frontOnly = true; gain = m[2]; }
      else if ((m = s.match(/^When you field exactly 2 copies of a champion, they both gain (.+)$/i))) { cond.doubleCopies = true; gain = m[1]; }
      else if ((m = s.match(/^Your ([A-Z][\w']+)(?: and ([A-Z][\w']+))? (?:move faster and )?gain (.+)$/))) {
        const ws = [m[1], m[2]].filter(Boolean);
        const ROLE = { fighters: 'Fighter', assassins: 'Assassin', tanks: 'Tank', casters: 'Caster', marksmen: 'Marksman', specialists: 'Specialist' };
        if (ws.every(w => ROLE[w.toLowerCase()])) cond.roles = ws.map(w => ROLE[w.toLowerCase()]);
        else { const ts = ws.map(traitWord); if (!ts.every(Boolean)) return null; cond.traits = ts; }
        gain = m[3];
      }
      else if ((m = s.match(/^([A-Z][\w'/ ]+?) champions gain (.+)$/))) { trait = traitWord(m[1]); if (!trait) return null; gain = m[2]; }
      else if ((m = s.match(/^(?:Your team|Allies|Champions|Your champions|Your allies) gains? (.+)$/i))) { gain = m[1]; }
      else return null;
      const fx = statFx(gain); if (!Object.keys(fx).length) return null;
      if (cond.precision) fx.precision = true;
      return trait ? { trait, fx } : { cond, fx };
    }
    function triggers(res) {
      res.triggers = []; res.flags = {}; res.buffs = [];
      const prev = res.grants.filter(g => g.k !== 'coin' && g.k !== 'choice');
      const left = [];
      const T = (on, body, o = {}) => { const g = Array.isArray(body) ? body : body2grants(body, prev); if (!g.length) return false; res.triggers.push({ on, grants: g, ...o }); return true; };
      const sk = res.skipped.filter((x, i, A) => !A.some((y, j) => j !== i && y.length > x.length && y.includes(x.replace(/ 반복 지급$/, '')))); // drop fragments already inside a full sentence
      const drop = res.skipped.filter(x => !sk.includes(x));
      sk.forEach(s0 => {
        const s = s0.trim().replace(/[.!]$/, ''); let m; let ok = false;
        if ((m = s.match(/^(?:after (\d+) player combats?, gain (.+)|gain (.+?) after (\d+) player combats?|(.+?) after (\d+) player combats?)$/i)) && !/every/i.test(s)) ok = T('pcombat', m[2] || m[3] || m[5], { n: +(m[1] || m[4] || m[6]), once: true });
        else if ((m = s.match(/^after (\d+) combats?, gain (.+)$/i))) ok = T('pcombat', m[2], { n: +m[1], once: true });
        else if ((m = s.match(/^after every (\d+) player combats?, gain (.+)$/i))) ok = T('pcombat', m[2], { n: +m[1], every: true });
        else if ((m = s.match(/^after every (\d+) player combats?$/i))) ok = T('pcombat', prev, { n: +m[1], every: true });
        else if ((m = s.match(/^gain (\d+) XP after every player combat$/i))) ok = T('pcombat', [{ k: 'xp', n: +m[1] }], { n: 1, every: true });
        else if ((m = s.match(/^after (\d+) rounds?, gain (.+)$/i)) || (m = s.match(/^in (\d+) rounds? gain (.+)$/i))) ok = T('rounds', m[2], { n: +m[1], once: true });
        else if ((m = s.match(/^(.+?) after (\d+) rounds?$/i))) ok = T('rounds', m[1], { n: +m[2], once: true });
        else if ((m = s.match(/^(.+?) in (\d+) rounds?$/i))) ok = T('rounds', m[1].replace(/^(?:and )?another$/i, 'another'), { n: +m[2], once: true });
        else if ((m = s.match(/^after every (\d+) rounds? 반복 지급$/i))) ok = T('rounds', prev, { n: +m[1], every: true });
        else if ((m = s.match(/^after winning (?:a |your )?player combat, gain (.+)$/i))) ok = T('win', m[1]);
        else if ((m = s.match(/^after losing (?:a |your )?(?:player )?combat, gain (.+)$/i))) ok = T('loss', m[1]);
        else if ((m = s.match(/^after player combat, gain (\d+) XP if you won or (\d+) XP if you lost$/i))) { T('win', [{ k: 'xp', n: +m[1] }]); ok = T('loss', [{ k: 'xp', n: +m[2] }]); }
        else if ((m = s.match(/^(?:when you reach|at) level (\d+), gain (.+)$/i))) ok = T('level', m[2], { n: +m[1] });
        else if ((m = s.match(/^gain (.+?) when you reach level ([\d, and]+)$/i))) { const ls = m[2].match(/\d+/g).map(Number); ok = ls.map(L => T('level', m[1], { n: L })).every(Boolean); }
        else if ((m = s.match(/^when you 3-star, gain (.+)$/i))) ok = T('threeStar', m[1], { contextChamp: true });
        else if ((m = s.match(/^gain the same one again every time you level up$/i))) ok = T('levelup', [{ k: 'sameChamp', n: 1 }]);
        else if ((m = s.match(/^when you level up, gain a number of shop refreshes equal to your level \+1$/i))) ok = T('levelup', [{ k: 'reroll', n: 1, perLevel: 1 }]);
        else if ((m = s.match(/^(?:gain )?(.+?) (?:each time|whenever) you level up$/i))) ok = T('levelup', m[1].replace(/^a 2-star champion and /i, ''));
        else if ((m = s.match(/^when (\d+) players are eliminated, gain (.+)$/i))) ok = T('elim', m[2], { n: +m[1] });
        else if ((m = s.match(/^when you drop below (\d+) Health, gain (.+)$/i))) ok = T('hpBelow', m[2].replace(/(\d+) more /i, '$1 '), { n: +m[1] });
        else if ((m = s.match(/^on (?:stage )?(\d-\d), gain (.+)$/i))) ok = T('atRound', m[2], { r: m[1] });
        else if ((m = s.match(/^at the start of every stage 반복 지급$/i))) ok = T('stage', prev);
        else if ((m = s.match(/^at the start of the next (\d+) (rounds?|stages?)(?: 반복 지급)?$/i))) ok = T(/stage/i.test(m[2]) ? 'stage' : 'round', prev, { times: +m[1] });
        else if ((m = s.match(/^at the start of the next (\d+) stages, gain (.+)$/i))) ok = T('stage', m[2], { times: +m[1] });
        else if ((m = s.match(/^(?:at the start of every stage, gain (.+)|(.+?) at the start of every stage)$/i))) ok = T('stage', m[1] || m[2]);
        else if ((m = s.match(/^(?:gain (.+?) every round|every round for the rest of the game, gain (.+)|(.+?) every round for the rest of the game)$/i))) ok = T('round', m[1] || m[2] || m[3] || 'every round');
        else if ((m = s.match(/^every round for the rest of the game$/i))) ok = T('round', prev);
        else if ((m = s.match(/^gain (.+?) at the start of player combat rounds$/i))) ok = T('pvpRound', m[1]);
        else if ((m = s.match(/^(?:gain an additional )?(.+?) each carousel round$/i))) ok = T('carousel', m[1]);
        else if ((m = s.match(/^each round, gain (.+?) if you did not buy a champion last round$/i))) ok = T('round', m[1], { cond: 'noBuy' });
        else if ((m = s.match(/^if there are no champions on your bench at the end of player combat, gain (.+)$/i))) ok = T('pcombat', m[1], { n: 1, every: true, cond: 'benchEmpty' });
        else if ((m = s.match(/^if your bench is full at the end of player combat, gain (.+)$/i))) ok = T('pcombat', m[1], { n: 1, every: true, cond: 'benchFull' });
        else if ((m = s.match(/^after each player combat, if there are no items on your bench.*?, gain (.+)$/i))) ok = T('pcombat', m[1], { n: 1, every: true, cond: 'noBenchItems' });
        else if ((m = s.match(/^You no longer gain interest but gain (\d+) gold at the start of every player combat round$/i))) { res.flags.noInterest = true; ok = T('pvpRound', [{ k: 'gold', n: +m[1] }]); }
        else if (/^you no longer gain interest$/i.test(s)) { res.flags.noInterest = true; ok = true; }
        else if (/^interest is extra gold/i.test(s)) ok = true;
        else if ((m = s.match(/^when you buy XP, gain an additional (\d+)$/i))) { res.flags.xpBonus = +m[1]; ok = true; }
        else if ((m = s.match(/^on the B-Side, gain (\d+) Gold after losing combat$/i))) ok = false;
        if (!ok) { const b = buffOf(s); if (b) { res.buffs.push(b); ok = true; } }
        if (!ok) left.push(s0);
      });
      res.triggers = res.triggers.filter(x => x.grants && x.grants.length);
      res.skipped = left;
      const worthWaitCopy = x => /^gain another copy of them at the start of each round for the rest of the game\.?$/i.test(String(x).trim());
      if (res.skipped.some(worthWaitCopy)) {
        res.triggers.push({ on: 'round', grants: [{ k: 'sameChamp', n: 1 }], every: true });
        res.skipped = res.skipped.filter(x => !worthWaitCopy(x));
      }
      if (/at the start of each round, gain 1 shop reroll for every 10 gold above 50 \(max 80 gold\)/i.test(res.text)) {
        res.flags.investedRerolls = true;
        res.skipped = res.skipped.filter(x => !/at the start of each round, gain 1 shop reroll for every 10 gold above 50/i.test(x));
      }
      if (/each time your shop is rerolled you have a 45% chance to gain a free reroll/i.test(res.text)) {
        res.flags.prismaticTicket = true;
        res.skipped = res.skipped.filter(x => !/each time your shop is rerolled/i.test(x));
      }
      if (/buying xp costs 1 less/i.test(res.text)) {
        res.flags.xpCostReduction = 1;
        res.skipped = res.skipped.filter(x => !/buying xp costs 1 less/i.test(x));
      }
      return res;
    }
    function parse(aug) {
      const res = { grants: [], skipped: [], triggers: [], buffs: [], flags: {}, text: aug && aug.description || '' };
      if (!aug || !aug.description) return res;
      const d = aug.description.replace(/B\.F\./g, 'BF').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const sents = d.split(/(?<=[.!?])\s+/);
      sents.forEach(s0 => {
        let s = s0.trim().replace(/[.!]$/, '');
        const nowAnd = s.match(/^now,? and (at the start of [^,]+|after every [^,]+), gain (.+)$/i); if (nowAnd) { s = 'Gain ' + nowAnd[2]; res.skipped.push(nowAnd[1] + ' 반복 지급'); }
        let choose = s.match(/^choose (\d|a|an|one) of (\d|three|four|five) (.+)$/i) || s.match(/^choose (a|an|one) (.+)$/i);
        if (choose) {
          const pool = (choose[3] || choose[2]).toLowerCase();
          const kind = /artifact/.test(pool) ? 'artifact' : /radiant/.test(pool) ? 'radiant' : /component/.test(pool) ? 'component' : /emblem/.test(pool) ? 'emblem' : /completed/.test(pool) ? 'completed' : null;
          if (kind) { res.grants.push({ k: 'choice', pool: kind, n: 1, of: choose[3] ? (+choose[2] || NUM[choose[2].toLowerCase()] || 3) : 3, gold: /gold-generating/.test(pool) }); return; }
          res.skipped.push(s0); return;
        }
        const die = s.match(/^roll a die and gain gold equal to the number rolled$/i);
        if (die) { res.grants.push({ k: 'dieGold', sides: 6 }); return; }
        const flip = s.match(/^then flip a coin and gain (\d+) gold if you flip heads$/i);
        if (flip) { res.grants.push({ k: 'coin', heads: [{ k: 'gold', n: +flip[1] }], tails: [] }); return; }
        const coin = s.match(/^if (heads|tails),? gain (.+)$/i);
        if (coin) { const tmp = []; if (coin[2].split(/,\s*(?:and\s+)?|\s+and\s+/).every(p => part(p.replace(/^(\d+) more gold$/i, '$1 gold'), tmp, {}))) { res.coin = res.coin || { heads: [], tails: [] }; res.coin[coin[1].toLowerCase()].push(...tmp); return; } }
        if (!/^gain\b/i.test(s)) { if (/\b(?:gain|gains|grant|grants|heal|heals|deal|deals)\b/i.test(s)) res.skipped.push(s0); return; }
        let body = s.replace(/^gain\s+/i, '');
        for (const m of body.matchAll(/(?:\s+now)?,?\s+(?:and|then)\s+/gi)) { const rest = body.slice(m.index + m[0].length); if (/\b(after|every|each|at the start|another|more|flip|rest of the game)\b/i.test(rest)) { res.skipped.push(rest); body = body.slice(0, m.index); break; } }
        const later = body.match(/,?\s*(?:and\s+)?([^,]*\bin \d+ rounds?)$/i) || body.match(/\s+now (and another in \d+ rounds?)$/i);
        if (later) { res.skipped.push(later[1].trim()); body = body.slice(0, later.index); }
        body = body.replace(/,\s*an item which .*$/i, '');
        if (/\bbut lose\b/i.test(body)) body = body.replace(/,?\s*but lose/i, ', but lose');
        const eachCostCopy = body.match(/^a copy of each (\d)-cost champions?$/i);
        if (eachCostCopy) { res.grants.push({ k: 'eachCost', cost: +eachCostCopy[1] }); return; }
        if (/\b(training dummy|championship hex|golden egg|pack of champions|package|powerful and random reward|rewards? based|various rewards)\b/i.test(body) || COND.test(body.replace(/\bnow\b/ig, ''))) { res.skipped.push(s0); return; }
        const parts = body.split(/,\s*(?:and\s+)?|\s+and\s+/);
        const tmp = [], bad = [];
        parts.forEach(p => { if (/prismatic quest/i.test(p)) { bad.push(p.trim()); return; } if (!part(p, tmp, {})) bad.push(p.trim()); });
        res.grants.push(...tmp); if (bad.length) res.skipped.push(tmp.length ? bad.join(', ') : s0);
      });
      if (res.coin) { res.grants.push({ k: 'coin', heads: res.coin.heads, tails: res.coin.tails }); res.skipped = res.skipped.filter(x => !/flip a coin/i.test(x)); delete res.coin; }
      const parsed = triggers(res);
      if (aug.id === 'augmented-power') parsed.flags.nextAugTierUp = true;
      if (aug.id === 'future-focused') {
        parsed.grants.push({ k: 'hp', n: -20 });
        parsed.triggers.push({ on: 'pcombat', n: 5, once: true, grants: [{ k: 'randChamp', n: 3, star: 1, cost: 4 }, { k: 'gold', n: 5 }] });
        parsed.skipped = parsed.skipped.filter(x => !/after 5 player combats/i.test(x));
      }
      if (aug.id === 'three-steps-ahead') {
        parsed.triggers.push({ on: 'loss', times: 3, grants: [{ k: 'randChamp', n: 1, star: 1, cost: 5 }, { k: 'randComp', n: 2 }] });
        parsed.skipped = parsed.skipped.filter(x => !/next 3 times you lose a player combat/i.test(x));
      }
      if (aug.id === 'time-skip') parsed.flags.shopSkipRounds = 3;
      if (aug.id === 'crafted-crafting') {
        parsed.triggers.push({ on: 'craft', every: true, grants: [{ k: 'reroll', n: 2 }] });
        parsed.skipped = parsed.skipped.filter(x => !/whenever you craft a completed item/i.test(x));
      }
      if (aug.id === 'cloning') {
        parsed.triggers.push({ on: 'pcombat', n: 1, every: true, grants: [{ k: 'cloneRandomBoard' }] });
        parsed.skipped = parsed.skipped.filter(x => !/after each player combat, gain a copy of a random champion on your board/i.test(x));
      }
      if (aug.id === 'giant-and-mighty') parsed.buffs.push({ cond: {}, fx: { hp: 225, hpPct: 10 }, size: 1.12 }); // client: SizeScaleIncrease .12
      if (aug.id === 'capital-gains') {
        parsed.triggers.push({ on: 'atRound', r: '3-3', once: true, grants: [{ k: 'goldStoredPct', n: 100 }] });
        parsed.skipped = parsed.skipped.filter(x => !/on 3-3, gain gold equal to 100% of the stored gold/i.test(x));
      }
      if (aug.id === 'capital-gains-ii') {
        parsed.triggers.push({ on: 'atRound', r: '3-3', once: true, grants: [{ k: 'goldStoredPct', n: 125 }] });
        parsed.skipped = parsed.skipped.filter(x => !/on 3-3, gain gold equal to 125% of the stored gold/i.test(x));
      }
      if (aug.id === 'level-up') {
        parsed.grants.push({ k: 'xp', n: 8 });
        parsed.skipped = parsed.skipped.filter(x => !/^gain 8 immediately\.?$/i.test(x.trim()));
      }
      if (aug.id === 'component-quest') {
        const first = parsed.grants.find(g => g.k === 'randComp');
        if (first) first.different = true;
        parsed.triggers.push({ on: 'win', n: 1, every: true, times: 7, grants: [{ k: 'randComp', n: 1, different: true }] });
        parsed.triggers.push({ on: 'win', n: 7, once: true, grants: [{ k: 'gold', n: 1 }] });
        parsed.skipped = parsed.skipped.filter(x => !/the next 7 times you win a player combat/i.test(x) && !/^afterwards, gain 1 gold/i.test(x.trim()));
      }
      if (aug.id === 'carve-a-path') parsed.skipped = parsed.skipped.filter(x => !/after your champions deal 65000 physical damage/i.test(x));
      if (aug.id === 'flowing-tears') parsed.skipped = parsed.skipped.filter(x => !/after your champions spend 7000 mana/i.test(x));
      if (aug.id === 'death-by-a-thousand-cuts') parsed.skipped = parsed.skipped.filter(x => !/after 250 and 1000 swiftstriker attacks/i.test(x));
      if (aug.id === 'woven-magic') parsed.skipped = parsed.skipped.filter(x => !/every 2200 mana spent by your champions/i.test(x));
      if (aug.id === 'focused-fire') {
        parsed.buffs.push({ special: 'focusedFire', every: 5, ad: 4 });
        parsed.skipped = parsed.skipped.filter(x => !/every 5 seconds, they gain 4% more/i.test(x));
      }
      if (aug.id === 'early-learnings') {
        parsed.buffs = [{ special: 'earlyLearnings', base: 3, perCombat: 1, doubleCost: 1 }];
        parsed.skipped = parsed.skipped.filter(x => !/1-cost champions gain double/i.test(x));
      }
      if (aug.id === 'rock-all-nite') {
        parsed.buffs.push({ special: 'rockAllNite', trait: 'Rock', every: 2, perSecond: 1 });
        parsed.skipped = parsed.skipped.filter(x => !/every 2 seconds the infernal idol lives, they gain 1% more/i.test(x));
      }
      if (aug.id === 'aim-high') {
        parsed.flags.aimHigh = true;
        parsed.skipped = parsed.skipped.filter(x => !/the first 2 times you purchase a unique unlockable 5-cost champion/i.test(x) && !/also gain 7 gold when purchasing the unlocked champion/i.test(x));
      }
      if (aug.id === 'weight-the-worth') {
        parsed.flags.weightTheWorth = true;
        parsed.skipped = parsed.skipped.filter(x => !/the first time you 3-star a champion, gain a copy of them each round/i.test(x) && !/3-starring the same champion again grants additional copies/i.test(x));
      }
      if (aug.id === 'kingslayer') {
        parsed.skipped = parsed.skipped.filter(x => !/if they had more health than you, gain 6 gold instead/i.test(x));
      }
      if (aug.id === 'strange-duet') parsed.buffs.push({ cond: { isolatedPair: true }, fx: { dr: 3, amp: 5 } });
      if (aug.id === 'strange-duet-ii') parsed.buffs.push({ cond: { isolatedPair: true }, fx: { dr: 5, amp: 8 } });
      if (aug.id === 'strange-duet-iii') parsed.buffs.push({ cond: { isolatedPair: true }, fx: { dr: 8, amp: 14 } });
      if (/^strange-duet(?:-ii|-iii)?$/.test(aug.id)) parsed.skipped = parsed.skipped.filter(x => !/allies that start combat isolated in pairs gain/i.test(x));
      if (aug.id === 'mad-science') {
        parsed.buffs.push({ special: 'madScience', huge: { hpPct: 12, adap: 16 }, tiny: { dr: 11, as: 16 } });
        parsed.skipped = parsed.skipped.filter(x => !/huge units gain|tiny units gain/i.test(x));
      }
      if (aug.id === 'battle-of-the-bands') {
        parsed.buffs.push({ cond: { minBands: 2 }, fx: { ad: 18, ap: 18 } });
        parsed.skipped = parsed.skipped.filter(x => !/if you have 2 or more active bands/i.test(x));
      }
      if (aug.id === 'the-drop') {
        parsed.buffs.push({ special: 'theDrop', after: 12, healPct: 12, enemyPct: 8 });
        parsed.skipped = parsed.skipped.filter(x => !/after 12 seconds of combat/i.test(x));
      }
      if (aug.id === 'the-drop-ii') {
        parsed.buffs.push({ special: 'theDrop', after: 12, healPct: 16, enemyPct: 12 });
        parsed.skipped = parsed.skipped.filter(x => !/after 12 seconds of combat/i.test(x));
      }
      if (aug.id === 'challenger-s-grace') {
        parsed.buffs.push({ special: 'challengerGrace', as: 30, duration: 4 });
        parsed.skipped = parsed.skipped.filter(x => !/at the start of combat, allies gain 30% attack speed/i.test(x) && !/on takedown, allies dash to their next target and gain this bonus again/i.test(x));
      }
      if (aug.id === 'arcane-viktor-y') {
        parsed.buffs.push({ special: 'arcaneViktor', at: [8, 18], stun: 1.5 });
        parsed.skipped = parsed.skipped.filter(x => !/after 8 seconds of combat, stun the enemy team for 1\.5 seconds/i.test(x) && !/repeat this after 18 seconds of combat/i.test(x));
      }
      if (aug.id === 'good-for-something') {
        parsed.buffs.push({ special: 'goodForSomething', chance: 45, gold: 1 });
      }
      if (aug.id === 'aim-high') {
        parsed.flags.aimHigh = true;
        parsed.skipped = parsed.skipped.filter(x => !/the first 2 times you purchase a unique unlockable 5-cost champion/i.test(x) && !/also gain 7 gold when purchasing the unlocked champion/i.test(x));
      }
      if (aug.id === 'it-s-me-baby') {
        parsed.flags.itsMeBaby = true;
        parsed.skipped = parsed.skipped.filter(x => !/gain a championship hex in the bottom right corner/i.test(x) && !/the champion in it gains 15% damage amp and 15% attack speed/i.test(x) && !/drops 1 gold every 5 takedowns/i.test(x));
      }
      if (aug.id === 'no-scout-no-pivot') {
        parsed.flags.noScoutNoPivot = true;
        parsed.skipped = parsed.skipped.filter(x => !/your champions gain 1% health, and 1% attack damage and ability power after player combat/i.test(x));
      }
      if (aug.id === 'stats-on-stats' || aug.id === 'stats-on-stats-ii') {
        const count = aug.id === 'stats-on-stats-ii' ? 3 : 2;
        const reward = { k: 'randomStatCons', n: count };
        parsed.grants.push({ ...reward });
        parsed.triggers.push({ on: 'rounds', n: 5, every: true, grants: [{ ...reward }] });
        parsed.skipped = parsed.skipped.filter(x => !/^now and after every 5 rounds, gain [23] stat boosting consumables/i.test(x));
      }
      if (aug.id === 'slice-of-life') {
        parsed.grants.push({ k: 'sliceChampion', n: 2 });
        parsed.triggers.push({ on: 'stage', every: true, grants: [{ k: 'sliceChampion', n: 2 }] });
        parsed.skipped = parsed.skipped.filter(x => !/^twice per stage, gain a random champion/i.test(x));
      }
      if (aug.id === 'luxury-subscription') {
        const bundle = [{ k: 'randChamp', n: 1, star: 1, cost: 5 }, { k: 'randChamp', n: 1, star: 2, cost: 1 }, { k: 'gold', n: 5 }];
        parsed.grants.push(...bundle.map(g => ({ ...g })));
        parsed.triggers.push({ on: 'stage', times: 2, grants: bundle.map(g => ({ ...g })) });
        parsed.skipped = parsed.skipped.filter(x => !/gain a package containing a 5-cost champion/i.test(x) && !/at the start of the next 2 stages, gain the package again/i.test(x));
      }
      if (aug.id === 'bundle-o-shrooms-gold' || aug.id === 'bundle-o-shrooms-ii') {
        parsed.grants.push({ k: 'mushrooms', n: aug.id === 'bundle-o-shrooms-ii' ? 11 : 6 });
        parsed.skipped = parsed.skipped.filter(x => !/gain 6 mushrooms|gain 11 mushrooms/i.test(x));
      }
      if (aug.id === 'soul-awakening') {
        parsed.buffs.push({ special: 'soulAwakening', perSecond: 1.5, seconds: 10, trueDamage: 10 });
        parsed.skipped = parsed.skipped.filter(x => !/combat start: your team gains 1\.5% attack damage and ability power per second for 10 seconds/i.test(x) && !/at max stacks, deal 10% bonus true damage/i.test(x));
      }
      if (aug.id === 'corrosion') {
        parsed.buffs.push({ special: 'corrosion', armor: 3, mr: 3, every: 2, rows: 2 });
        parsed.skipped = parsed.skipped.filter(x => !/enemies in the first two rows lose 3 armor and magic resist every 2 seconds/i.test(x));
      }
      if (aug.id === 'healing-orbs') {
        parsed.buffs.push({ special: 'healingOrbs', heal: 250 });
        parsed.skipped = parsed.skipped.filter(x => !/when an enemy dies, a nearby ally is healed for 250 health/i.test(x));
      }
      if (aug.id === 'healing-orbs-ii') {
        parsed.buffs.push({ special: 'healingOrbs', heal: 575 });
        parsed.skipped = parsed.skipped.filter(x => !/when an enemy dies, a nearby ally is healed for 575 health/i.test(x));
      }
      if (aug.id === 'time-skip') parsed.skipped = parsed.skipped.filter(x => !/then gain 32 XP/i.test(x));
      return parsed;
    }
    return { parse, norm, statFx };
  })();

  /* ---------------- item palette ---------------- */
  TL.itemsUI = {
    paletteHTML(filter = 'component') {
      const list = TL.data.items().filter(i => filter === 'all' || i.type === filter);
      return list.map(i => `<span class="itm icon ${i.type}" draggable="true" data-item="${i.id}" tabindex="0">${TL.ui.item(i.id)}<span class="iname">${TL.esc(TL.data.name(i))}</span></span>`).join('');
    },
    bind(host, onPick) {
      TL.$$('[data-item]', host).forEach(el => {
        el.onclick = () => onPick(el.dataset.item, el);
        el.ondragstart = e => { e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'item', item: el.dataset.item, from: el.dataset.from || 'palette', idx: el.dataset.idx })); };
      });
    },
    // equip rules shared: returns {ok, items, msg, consumed}
    equip(unit, itemId, maxItems = 3) {
      const it = TL.data.item(itemId); const ch = TL.data.champ(unit.champ); if (!it || !ch) return { ok: false, msg: '알 수 없는 아이템' };
      const items = (unit.items || []).slice();
      if (itemId === TL.HORN && (unit.champ !== 'bard' || items.includes(TL.HORN))) return { ok: false, msg: '여행자 나팔은 바드만 장착할 수 있어.' };
      const has = (e, skip = -1) => e?.type === 'emblem' && (ch.traits.includes(e.grantsTrait) || items.some((x, i) => i !== skip && TL.data.item(x)?.grantsTrait === e.grantsTrait)), no = e => ({ ok: false, msg: `${TL.data.name(ch)}은(는) 이미 ${TL.data.tn(e.grantsTrait)} 특성을 가지고 있어 상징을 장착할 수 없어.` });
      if (has(it)) return no(it);
      if (itemId === TL.SCROLL.beast || itemId === TL.SCROLL.prayer) { if (!ch.traits.includes('Gu Feng') && !items.some(x => TL.data.item(x)?.grantsTrait === 'Gu Feng')) return { ok: false, msg: '고풍 챔피언만 두루마리를 장착할 수 있어.' }; if (items.includes(itemId)) return { ok: false, msg: '이미 장착한 두루마리야.' }; }
      if (items.includes(TL.THIEF)) return { ok: false, msg: '도적의 장갑은 아이템 슬롯 3개를 차지해.' };
      if (it.type === 'component') {
        const ci = items.findIndex(x => TL.data.item(x)?.type === 'component');
        if (ci >= 0) { const res = TL.data.combine(items[ci], itemId); if (res) { if (has(res, ci)) return no(res); /* nor can the two parts be put together on it */ if (res.id === TL.THIEF && items.length > 1) return { ok: false, msg: '도적의 장갑은 슬롯 3개를 차지 — 다른 아이템이 있으면 완성 불가.' }; items[ci] = res.id; return { ok: true, items, msg: `${TL.data.name(res)} 완성!`, combined: res }; } }
      }
      if (items.length >= maxItems) return { ok: false, msg: `아이템은 최대 ${maxItems}개까지야.` };
      if (itemId === TL.THIEF && items.length) return { ok: false, msg: '도적의 장갑은 슬롯 3개를 차지해.' };
      items.push(itemId); return { ok: true, items };
    },
  };

  /* ---------------- item tooltip (hover) + combine table (right-click), TFT-style ----------------
     Works on anything carrying data-iid (TL.ui.item icons) or data-item (palette / item rail chips).
     Right-click on a unit's own item icons is left alone (it still removes the unit). */
  TL.itemTip = (() => {
    const SEL = '[data-iid],[data-item],.hud-inv [data-cons]';
    const TYPE_KO = { component: '재료', completed: '완성 아이템', emblem: '상징', radiant: '찬란한 아이템', artifact: '유물', support: '서포트 아이템', special: '특수 아이템', unique: '바드 전용' }, typeKo = it => Object.values(TL.SCROLL).includes(it.id) ? '고풍 전용' : TYPE_KO[it.type] || it.type;
    const NOTE = /^(파열|파쇄|화상|상처|정밀|둔화|진귀|고유|Sunder|Shred|Burn|Wound|Precision|Slow|Elusive|Unique)/;
    let tip = null, ctx = null, cur = null, held = [];
    const idOf = el => el.dataset.iid || el.dataset.item || 'cons:' + el.dataset.cons;
    const ico = (id, cls = '') => TL.ui.item(id, cls);

    function descHTML(it, el) {
      let d = TL.data.desc(it); if (!d) return ''; const g = /: \?/.test(d) ? TL.itemGold?.(it.id) : null; if (g != null) d = d.replace(/((?:획득한 골드|골드 획득량|this game|collected): )\?/i, (m, a) => a + g); d = d.replace(/((?:아군 체력 회복량|Ally Healing): )\?/, (m, a) => a + (+(el?.closest?.('.uc')?.dataset.now || '').split(',').pop() || 0)); // the Hextech Gunblade: so far in this fight
      if (it.type === 'component' && it.stats) return '';                       // stats already say it
      d = d.replace(/^(.+?)\s+\1(\s)/, '$1$2')                                    // "마나 재생 마나 재생 +1" → "마나 재생 +1"
        .replace(/\s•\s/g, '\n• ').replace(/\s(?=(?:파열|파쇄|화상|상처|정밀|둔화): )/g, '\n').replace(/\s(?=(?:진귀|고유) - )/g, '\n')
        .replace(/\s(?=(?:Sunder|Shred|Burn|Wound|Precision|Slow): )/g, '\n').replace(/\s(?=(?:Elusive|Unique) - )/g, '\n');
      return d.split('\n').map((l, i) => `<div class="${i && NOTE.test(l) ? 'it-note' : (it.type === 'component' && !it.stats ? 'it-flav' : 'it-d')}">${TL.esc(l)}</div>`).join('');
    }
    /* ----- hover tooltip ----- */
    // Stat icons of the client (texticons atlas, 24 px cells)
    const STAT = { '공격력': '0 1', '모든 피해 흡혈': '1 1', '주문력': '4 1', '방어력': '0 2', '공격 속도': '1 2', '치명타 확률': '3 2', '체력': '4 2', '마나 재생': '1 0', '마법 저항력': '3 0', '피해 증폭': '1 8', '내구력': '2 8' };
    const statLine = s => (s || '').split(/,\s*/).filter(Boolean).map(p => {
      const m = p.match(/^(.*?)\s*([+-]?\d[\d.,]*%?)$/), k = m && STAT[m[1]]?.split(' ');
      return k ? `<span title="${TL.esc(m[1])}"><i style="--x:${k[0]};--y:${k[1]}"></i>${TL.esc(m[2])}</span>` : `<span>${TL.esc(p)}</span>`;
    }).join('');
    function tipHTML(id, el, wear) { // icon, name and stats · text · who wears it and the two components
      const use = id.startsWith('cons:') && TL.consumable?.(id.slice(5)), it = use || TL.data.item(id); if (!it) return '';
      const w = wear?.wear ? { dataset: wear } : el?.closest?.('[data-wear]'), c = w && TL.data.champ(w.dataset.wear), rc = it.recipe && it.recipe.length === 2;
      return `<div class="it-h">${use ? use.icon : ico(id, 'lg')}<div><div class="it-n">${TL.esc(use ? use.ko : TL.data.name(it))}</div><div class="it-ic">${use ? '' : statLine(it.stats) || `<em>${typeKo(it)}${it.grantsTrait ? ' · ' + TL.esc(TL.data.tn(it.grantsTrait)) : ''}</em>`}</div></div></div>${use ? use.text : descHTML(it, el)}`
        + (c || rc ? `<div class="it-ft">${c ? `<span class="it-w">${TL.ui.champ(c)}<u>${'★'.repeat(+w.dataset.star || 1)}</u></span><b>${TL.esc(TL.data.name(c))}</b>` : ''}${rc ? `<span class="it-rc">${ico(it.recipe[0])}<span>+</span>${ico(it.recipe[1])}</span>` : ''}</div>` : it.type === 'component' ? '<div class="it-ft hint">오른쪽 클릭으로 조합표 확인</div>' : '');
    }
    function place(box, x, y, dx = 16, dy = 16) {
      const w = box.offsetWidth, h = box.offsetHeight, W = innerWidth, H = innerHeight;
      let l = x + dx, t = y + dy; if (l + w > W - 6) l = Math.max(6, x - w - dx); if (t + h > H - 6) t = Math.max(6, H - h - 6);
      box.style.left = l + 'px'; box.style.top = t + 'px';
    }
    function releaseTitles() { held.forEach(([n, v]) => n.setAttribute('title', v)); held = []; }
    function holdTitles(el) { // native title tooltips of ancestors (unit hex, item rail…) would overlay ours
      releaseTitles(); for (let n = el; n && n !== document.body; n = n.parentElement) if (n.hasAttribute && n.hasAttribute('title')) { held.push([n, n.getAttribute('title')]); n.removeAttribute('title'); }
    }
    function hideTip() { cur = null; releaseTitles(); if (tip) tip.classList.add('hide'); }
    function showTip(el, e) {
      const id = idOf(el); const html = tipHTML(id, el); if (!html) return;
      if (!tip) { tip = document.createElement('div'); tip.className = 'it-tip hide'; document.body.appendChild(tip); }
      cur = el; holdTitles(el); tip.innerHTML = html; tip.dataset.k = ''; tip.classList.remove('hide'); place(tip, e.clientX, e.clientY);
    }

    /* The same window while an item is held over a champion: what that champion would have */
    function wear(id, champ, star, x, y) {
      const html = tipHTML(id, null, { wear: champ, star }); if (!html) return; if (!tip) { tip = document.createElement('div'); tip.className = 'it-tip hide'; document.body.appendChild(tip); }
      const k = [id, champ, star].join(); if (tip.dataset.k !== k || tip.classList.contains('hide')) { cur = null; tip.innerHTML = html; tip.dataset.k = k; tip.classList.remove('hide'); } place(tip, x, y, 10, 10);
    }

    /* The client's "TFT_ItemCombineTooltipHeader": the two components, a bar that fills while one is held over the other, and the result */
    const scale = () => TL.clamp(Math.min(innerHeight / 1200, innerWidth / 1600), .55, 1.6); // the client's layouts are drawn for 1600 × 1200
    const combineBar = (a, b, r) => `<div class="cb-h" style="zoom:${scale()}">${ico(a)}<i class="cb-plus"></i>${ico(b)}<span class="cb-t"><span>조합 중...</span><span>놓을 시 조합 완료</span></span><i class="cb-bar"><u></u></i>${ico(r)}</div>`;
    const combineTip = (r, bar) => { const it = TL.data.item(r); return `${bar}<div class="it-h">${ico(r, 'lg')}<div><div class="it-n">${TL.esc(TL.data.name(it))}</div><div class="it-ic">${statLine(it.stats) || `<em>${typeKo(it)}${it.grantsTrait ? ' · ' + TL.esc(TL.data.tn(it.grantsTrait)) : ''}</em>`}</div></div></div>${descHTML(it)}`; };
    function forge(id, [a, b], ms, since, x, y) { // since: when the pointer came over the second one (performance.now)
      if (!tip) { tip = document.createElement('div'); tip.className = 'it-tip hide'; document.body.appendChild(tip); }
      const k = ['forge', id, a, b, since].join(); if (tip.dataset.k !== k || tip.classList.contains('hide')) { cur = null; tip.innerHTML = combineTip(id, combineBar(a, b, id)); tip.dataset.k = k; tip.style.setProperty('--cb', scale()); const h = tip.firstChild; h.style.setProperty('--ms', ms + 'ms'); h.style.setProperty('--from', since - performance.now() + 'ms'); tip.classList.remove('hide'); } place(tip, x, y, 22, 10);
    }

    /* ----- right-click: the recipes of a component ("TFT_ItemCodexV2"). With the item in the item bench, the recipes whose other component lies there too are lit;
       a click on one opens the result with "Create Item" ----- */
    let from = -1, pick = null; // the place in the item bench it was opened at; the recipe that was clicked
    const mate = (id, other) => from >= 0 && !!api.bench && api.bench.mate(from, id, other) >= 0;
    function ctxHTML(id) {
      const it = TL.data.item(id); if (!it) return '';
      const head = `<div class="cx-h">${ico(id, 'lg')}<div><b>${TL.esc(TL.data.name(it))}</b><p class="it-ic">${statLine(it.stats) || `<em>${typeKo(it)}</em>`}</p></div></div>`;
      const row = (a, r) => `<li data-ctxpick="${TL.esc(a)}"${mate(id, a) ? ' class="can"' : ''}><i class="cx-plus"></i>${ico(a)}<i class="cx-to"></i>${ico(r.id)}<span>${TL.esc(TL.data.name(r))}</span></li>`;
      if (it.type === 'component') return head + `<ul>${TL.data.items().filter(i => i.type === 'component').map(o => { const r = TL.data.combine(id, o.id); return r ? row(o.id, r) : ''; }).join('')}</ul>`;
      return head + (it.recipe?.length === 2 ? `<div class="cx-r">${ico(it.recipe[0])}<i class="cx-plus"></i>${ico(it.recipe[1])}</div>` : '') + descHTML(it);
    }
    function showPick(id, other, row) { // beside the list
      const r = TL.data.combine(id, other); if (!r) return; pick?.remove(); pick = document.createElement('div'); pick.className = 'it-tip cb-pick'; pick.style.setProperty('--cb', scale());
      pick.innerHTML = combineTip(r.id, mate(id, other) ? `<button type="button" class="cb-make" style="zoom:${scale()}">아이템 제작</button>` : ''); document.body.appendChild(pick); ctx.querySelectorAll('.on').forEach(n => n.classList.remove('on')); row.classList.add('on');
      const c = ctx.getBoundingClientRect(), w = pick.offsetWidth, l = c.right + 6; pick.style.left = (l + w > innerWidth - 6 ? Math.max(6, c.left - w - 6) : l) + 'px'; pick.style.top = TL.clamp(row.getBoundingClientRect().top, 6, Math.max(6, innerHeight - pick.offsetHeight - 6)) + 'px';
      const go = pick.querySelector('.cb-make'); if (go) go.onclick = () => { const at = from; closeCtx(); api.bench.make(at, id, other); };
    }
    function closeCtx() { pick?.remove(); pick = null; if (ctx) { ctx.remove(); ctx = null; } }
    function openCtx(id, x, y, at = -1) {
      hideTip(); closeCtx(); from = at; ctx = document.createElement('div'); ctx.className = 'it-ctx'; ctx.dataset.of = id; ctx.style.zoom = scale(); ctx.innerHTML = ctxHTML(id); document.body.appendChild(ctx);
      const z = scale(), r = ctx.getBoundingClientRect(); ctx.style.left = Math.max(6, Math.min(x + 6, innerWidth - r.width - 6)) / z + 'px'; ctx.style.top = Math.max(6, Math.min(y + 6, innerHeight - r.height - 6)) / z + 'px';
    }

    document.addEventListener('mouseover', e => {
      const el = e.target.closest && e.target.closest(SEL);
      if (!el) { if (cur) hideTip(); return; }
      if (el === cur) return; showTip(el, e);
    });
    document.addEventListener('mousemove', e => {
      if (!cur) return;
      if (!cur.isConnected) return hideTip();                                   // re-rendered under the cursor
      if (tip && !tip.classList.contains('hide')) place(tip, e.clientX, e.clientY);
    });
    document.addEventListener('mouseout', e => { if (!e.relatedTarget) hideTip(); });
    document.addEventListener('pointerdown', e => { hideTip(); if (ctx && !ctx.contains(e.target) && !pick?.contains(e.target)) closeCtx(); }, true);
    document.addEventListener('dragstart', () => { hideTip(); closeCtx(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { hideTip(); closeCtx(); } });
    document.addEventListener('scroll', e => { if (ctx && !ctx.contains(e.target) && !pick?.contains(e.target)) closeCtx(); hideTip(); }, true);
    window.addEventListener('blur', () => { hideTip(); closeCtx(); });
    window.addEventListener('resize', () => { hideTip(); closeCtx(); });
    document.addEventListener('contextmenu', e => {
      const el = e.target.closest && e.target.closest(SEL); if (!el) return;
      if (el.closest('.hex, .slot') && !(ctx && ctx.contains(el))) return;      // unit cells keep right-click = remove unit
      e.preventDefault(); e.stopPropagation(); if (!idOf(el).startsWith('cons:')) { const n = el.closest('#sItems [data-idx]'); openCtx(idOf(el), e.clientX, e.clientY, n ? +n.dataset.idx : -1); }
    }, true);
    document.addEventListener('click', e => {
      const row = ctx && e.target.closest?.('[data-ctxpick]'); if (row && ctx.contains(row)) { hideTip(); showPick(ctx.dataset.of, row.dataset.ctxpick, row); }
    });
    const api = { show: openCtx, close: closeCtx, wear, forge, hide: hideTip, bench: null }; return api; // bench: given by the simulator
  })();

  /* ---------------- trait (synergy) panel, as in the client: a click on a trait pins it; pointing at a champion in it opens a second box
     with role, traits and unlock condition. TL.traitTip.game (js/sim.js) adds what only the running game knows. ---------------- */
  TL.traitTip = (() => {
    const SEL = '.trait[data-trait], .ht[data-trait]', LOCK = 'https://raw.communitydragon.org/16.24/game/assets/ux/tft/teamplanner/teameditor/unlockableindicator_locked.png';
    let tip = null, sub = null, name = null;
    const api = { game: null }, game = () => TL.current === 'sim' && api.game || {};
    function html(el) {
      const t = TL.data.trait(name); if (!t) return '';
      const act = +el.dataset.tact, style = el.dataset.tstyle || 'none', G = game(), side = t.sides && G.side?.(name);
      const mem = new Set((el.dataset.tmem || '').split(',').filter(Boolean));
      const byName = (a, b) => a.cost - b.cost || TL.data.name(a).localeCompare(TL.data.name(b), 'ko');
      const champs = TL.data.champs().filter(c => !c.formOf && (c.traits || []).includes(name)).sort(byName);
      mem.forEach(id => { const c = TL.data.champ(id); if (c && !champs.includes(c)) champs.push(c); });   // champions that only have it through an emblem
      let head = '';
      const tiers = t.tiers.map((r, i) => {
        let e = TL.data.eff(r); if (side) { e = e.split(' / ')[side === 'A' ? 0 : 1] || e; const h = e.match(/^([AB]면: (?:승리|패배)|[AB]-Side: (?:Win|Lose))\s+/); if (h) { head = h[1]; e = e.slice(h[0].length); } }
        return `<div class="tr-t ${i === act ? 'on' : i < act ? 'pass' : ''}"><b>(${r.min})</b> ${TL.esc(e)}</div>`;
      }).join('');
      const desc = TL.data.desc(t), note = G.note?.(name), em = TL.data.items().find(i => i.type === 'emblem' && i.grantsTrait === name);
      const chs = champs.map(c => { const u = G.unlock?.(c); return `<div class="tr-ch cost-${c.cost} ${mem.has(c.id) ? 'on' : ''}" data-cid="${c.id}">${TL.ui.champ(c)}${u && !u.done ? `<img class="tr-lock" src="${LOCK}" alt="">${u.pct ? `<i class="tr-pg"><i style="width:${u.pct}%"></i></i>` : ''}` : ''}</div>`; }).join('');
      return `<div class="it-h">${TL.ui.trait(name, style, 'lg')}<div><div class="it-n">${TL.esc(TL.data.tn(name))}</div></div></div>`
        + (desc ? `<div class="it-d">${TL.esc(desc)}</div>` : '') + `<div class="tr-ts">${head ? `<div class="tr-t pass">${TL.esc(head)}</div>` : ''}${tiers}</div>`
        + (t.notes && t.notes.length ? t.notes.map(n => `<div class="it-note">${TL.esc(n)}</div>`).join('') : '') + (note ? `<div class="it-d">${note}</div>` : '')
        + (side ? `<button type="button" class="tr-flip">${side === 'A' ? 'B' : 'A'}면으로 뒤집기</button>` : '')
        + `<div class="tr-chs">${chs}${em ? `<div class="tr-ch em ${G.owns?.(em.id) ? 'on' : ''}">${TL.ui.item(em.id)}</div>` : ''}</div>`;
    }
    function champHTML(c) {
      const u = game().unlock?.(c), full = TL.data.ko() ? c.unlockConditionKo || c.unlockCondition : c.unlockCondition, m = (full || '').match(/^(?:요구 레벨: |Req\. Lvl )(\d+) - (.*)$/);
      return `<div class="cs-h"><b>${TL.esc(TL.data.name(c))}</b>${c.unlock ? `<img class="tr-lock" src="${LOCK}" alt="">` : ''}<span>${TL.ui.roleIcon(c)}${TL.esc(TL.data.ko() ? c.roleKo || c.role || '' : c.role || '')}</span></div><div class="cs-t">${(c.traits || []).map(t => `<div>${TL.esc(TL.data.tn(t))}</div>`).join('')}</div>`
        + (c.unlock ? `<div class="cs-u"><p><span>${u?.done ? '해금됨' : ({ yasuo: '전투 중:', 'akali-k-da': '전투에 배치:', pyke: '전투 종료:', rakan: '전투 종료:' })[c.id] || '해금 조건:'}</span>${m ? `<em class="${u && u.level < +m[1] ? 'no' : ''}">요구 사항: ${m[1]}레벨</em>` : ''}</p>${(u && !u.done ? u.lines : [{ text: m ? m[2] : full || '' }]).map(l => `<span>${TL.esc(l.text)}</span>${l.count ? `<b>${l.count}</b>` : ''}`).join('')}</div>` : '');
    }
    const make = cls => { const d = document.createElement('div'); d.className = 'it-tip ' + cls + ' hide'; document.body.appendChild(d); return d; };
    const fit = (box, l, t) => { box.style.left = Math.max(6, Math.min(l, innerWidth - box.offsetWidth - 6)) + 'px'; box.style.top = Math.max(6, Math.min(t, innerHeight - box.offsetHeight - 6)) + 'px'; };
    // While its window is open an orange hexagon lies under every champion of the trait
    const light = ids => { const st = document.getElementById('trLight') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'trLight' })); st.textContent = ids.length ? ids.map(i => `#sBoard .hex[data-wear="${CSS.escape(i)}"] .ig-hit`).join() + '{background:var(--hex-lit) 0 0/100% 100%}' : ''; };
    function open(el) {
      name = el.dataset.trait; const h = html(el); if (!h) return hide(); light((el.dataset.tmem || '').split(',').filter(Boolean));
      tip ||= make('tr-tip'); tip.innerHTML = h; tip.classList.remove('hide');
      const ig = el.closest('.ig'), u = ig && +getComputedStyle(ig).getPropertyValue('--u'), r = (ig || el).getBoundingClientRect(); // the client always opens it in the same place
      tip.style.setProperty('--tu', u || 1); if (u) fit(tip, r.left + 248 * u, r.top + 228 * u); else fit(tip, r.right + 8, r.top);
      const flip = tip.querySelector('.tr-flip'); if (flip) flip.onclick = () => { const n = name; game().flip?.(n); const again = [...document.querySelectorAll(SEL)].find(x => x.dataset.trait === n); if (again) open(again); };
    }
    const hide = () => { if (name) light([]); name = null; tip?.classList.add('hide'); sub?.classList.add('hide'); };
    document.addEventListener('pointerdown', e => { if (name && !e.target.closest?.('.tr-tip')) { api.was = e.target.closest?.(SEL)?.dataset.trait === name; hide(); } else api.was = false; }, true);
    document.addEventListener('click', e => { const el = e.target.closest?.(SEL); if (el && !api.was && !e.target.closest('.ib-nub')) open(el); });
    document.addEventListener('mouseover', e => {
      const ch = e.target.closest?.('.tr-tip [data-cid]'); if (!ch) return sub?.classList.add('hide');
      sub ||= make('cs-tip'); sub.innerHTML = champHTML(TL.data.champ(ch.dataset.cid)); sub.style.setProperty('--tu', tip.style.getPropertyValue('--tu')); sub.classList.remove('hide');
      const p = tip.getBoundingClientRect(), r = ch.getBoundingClientRect(); fit(sub, p.right + sub.offsetWidth + 14 > innerWidth ? p.left - sub.offsetWidth - 8 : p.right + 8, r.top);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    window.addEventListener('blur', hide); window.addEventListener('resize', hide); window.addEventListener('hashchange', hide);
    return Object.assign(api, { hide });
  })();
})(window.TL);
