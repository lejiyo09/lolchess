/* TFT Lab — GLB models kept only in this browser (own IndexedDB, never uploaded, not part of app backups) */
'use strict';
(function (TL) {
  const DB = 'tft-lab-models', STORE = 'glb';
  let opening = null;
  const keys = new Set(); // "champions/ahri"
  const open = () => opening ||= new Promise((ok, no) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => { opening = null; no(rq.error); };
  });
  const run = async (mode, fn) => {
    const t = (await open()).transaction(STORE, mode), rq = fn(t.objectStore(STORE));
    return new Promise((ok, no) => { t.oncomplete = () => ok(rq.result); t.onerror = t.onabort = () => no(t.error || rq.error); });
  };
  // Set 19 monsters, summons, instruments and props: no catalogue entry, used by the battle view only
  const MONSTERS = new Set(['infernal-idol', 'the-iron-maiden', 'pentakill-ghoul', 'scuttle-crab', 'minion', 'minion-b', 'krug', 'murkwolf', 'razorbeak', 'razorbeak-big', 'riff-herald', 'dragon', 'elder-dragon',
    'voidspawn', 'the-beast-who-devours-all-song', 'accordion', 'cello', 'drum', 'trumpet', 'ionic-spark-fan']);
  // Sona's bands and Seraphine's stages, by the names their files carry
  const FORMS = { 'sona-트루데미지': 'sona-true-damage', 'sona-트루-데미지': 'sona-true-damage', 'sona-펜타킬': 'sona-pentakill', 'sona-kda': 'sona-k-da', 'sona-아이오닉스파크': 'sona-ionic-spark', 'sona-아이오닉-스파크': 'sona-ionic-spark',
    'sona-하트스틸': 'sona-heartsteel', 'seraphine-인디': 'seraphine', 'seraphine-떠오르는-샛별': 'seraphine-rising-star', 'seraphine-떠오르는-별': 'seraphine-rising-star', 'seraphine-슈퍼스타': 'seraphine-superstar' };
  // Same rules as tools/import_models.py
  const slug = s => String(s).normalize('NFC').toLowerCase().replace(/&/g, ' and ').replace(/\(?tft[ _]set[ _]\d+\)?/g, '')
    .replace(/[^0-9a-z가-힣]+/g, '-').replace(/^-+|-+$/g, '');
  function index() {
    const ids = new Map();
    const add = (kind, rows) => rows.forEach(r => [r.id, r.name, r.nameKo].forEach(k => {
      const s = k && slug(k); if (s && !ids.has(s)) ids.set(s, kind + '/' + r.id);
    }));
    add('champions', TL.data.champs()); add('tacticians', TL.data.tacticians()); add('arenas', TL.data.arenas().filter(x => !x.hidden));
    Object.entries(FORMS).forEach(([k, id]) => ids.set(k, 'champions/' + id));
    return ids;
  }
  async function valid(file) {
    if (file.size < 20) return false;
    const v = new DataView(await file.slice(0, 12).arrayBuffer());
    return v.getUint32(0, true) === 0x46546C67 && v.getUint32(8, true) === file.size;
  }
  function keyOf(name, unit) {
    const nm = slug(name.replace(/\.glb$/i, '').replace(/ \(\d+\)$/, '')); let key = index().get(nm);
    // "(tft_set_19)" exports are set units; some monsters share a name with a tactician.
    if (key && unit && !key.startsWith('champions/')) key = null;
    // two looks of one monster carry the same name: only Drive's copy number tells them apart
    const twin = { 'minion (1)': 'minion-b', 'razorbeak (2)': 'razorbeak-big' }[nm + (/ (\(\d+\))\.glb$/i.exec(name)?.[0].replace(/\.glb$/i, '') || '')];
    return key || (MONSTERS.has(nm) ? 'monsters/' + (twin || nm) : null);
  }
  const save = async (key, blob) => { await run('readwrite', s => s.put(blob, key)); keys.add(key); };
  /* A ZIP as Google Drive makes when a folder is downloaded: only its .glb entries, each one unpacked when its turn comes. */
  async function entries(file) {
    const at = async (o, n) => new DataView(await file.slice(o, o + n).arrayBuffer()), tail = Math.min(file.size, 65557), v = await at(file.size - tail, tail);
    let e = tail - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not a ZIP');
    let n = v.getUint16(e + 10, true), size = v.getUint32(e + 12, true), pos = v.getUint32(e + 16, true); const big = (d, o) => Number(d.getBigUint64(o, true));
    if (e >= 20 && v.getUint32(e - 20, true) === 0x07064b50) { const z = await at(big(v, e - 12), 56); n = big(z, 32); size = big(z, 40); pos = big(z, 48); } // ZIP64
    const d = await at(pos, size), out = [];
    for (let o = 0; n-- > 0 && d.getUint32(o, true) === 0x02014b50;) {
      const method = d.getUint16(o + 10, true), nl = d.getUint16(o + 28, true), xl = d.getUint16(o + 30, true), cl = d.getUint16(o + 32, true); let packed = d.getUint32(o + 20, true), full = d.getUint32(o + 24, true), start = d.getUint32(o + 42, true);
      for (let x = o + 46 + nl; x < o + 46 + nl + xl; x += 4 + d.getUint16(x + 2, true)) if (d.getUint16(x, true) === 1) { let q = x + 4; if (full === 0xffffffff) { full = big(d, q); q += 8; } if (packed === 0xffffffff) { packed = big(d, q); q += 8; } if (start === 0xffffffff) start = big(d, q); }
      const name = new TextDecoder().decode(new Uint8Array(d.buffer, o + 46, nl)).split('/').pop(); o += 46 + nl + xl + cl;
      if (/\.glb$/i.test(name)) out.push({ name, blob: async () => { const h = await at(start, 30), from = start + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(from, from + packed); if (!method) return raw; if (method !== 8) throw new Error('packing ' + method); return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); } });
    }
    return out;
  }
  let viewer = null; // three.js는 3D를 처음 쓸 때만 불러온다
  TL.loadModelViewer = () => viewer ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'js/vendor/model-viewer.min.js?v=' + TL.APP_VERSION; s.onload = ok;
    s.onerror = () => { viewer = null; s.remove(); no(new Error('viewer')); };
    document.head.appendChild(s);
  });
  TL.localModels = {
    ready: (async () => { try { (await run('readonly', s => s.getAllKeys())).forEach(k => keys.add(k)); } catch (e) { /* storage blocked → feature stays empty */ } })(),
    has: (kind, id) => keys.has(kind + '/' + id),
    get count() { return keys.size; },
    get: (kind, id) => run('readonly', s => s.get(kind + '/' + id)),
    // One transaction per file, so a full disk keeps what was already saved.
    async add(files, onProgress) {
      const res = { saved: 0, unmatched: [], broken: [], full: false };
      try { await navigator.storage?.persist?.(); } catch (e) { /* best effort */ }
      const list = []; for (const f of files) { if (!/\.zip$/i.test(f.name)) list.push({ name: f.name, blob: async () => f }); else try { list.push(...await entries(f)); } catch (e) { res.broken.push(f.name); } }
      for (let i = 0; i < list.length; i++) {
        const f = list[i]; onProgress?.(i + 1, list.length);
        const key = keyOf(f.name, /tft[ _]set[ _]\d/i.test(f.name));
        if (!key) { res.unmatched.push(f.name); continue; }
        try {
          const b = await f.blob(); if (!await valid(b)) { res.broken.push(f.name); continue; }
          await save(key, new Blob([await b.arrayBuffer()], { type: 'model/gltf-binary' })); res.saved++;
        } catch (e) {
          if (e?.name === 'QuotaExceededError') { res.full = true; break; }
          res.broken.push(f.name);
        }
      }
      return res;
    },
    settingsHTML() { return `<div class="st-glb"><b>3D 모델</b><span>${this.count ? this.count + '개 저장됨' : '이 기기에 없음'}</span><button type="button" class="st-btn" id="sGlb">파일 넣기</button></div>`; },
    openAdd() {
      const row = '<input id="glbPick" type="file" accept=".zip,.glb" multiple hidden>';
      TL.modal('3D 모델 넣기', `<ol style="margin:0;padding-left:1.4em;line-height:1.9"><li>구글 드라이브에서 GLB 폴더를 내려받아(ZIP으로 저장돼).</li><li>아래 단추로 그 ZIP을 골라. 압축은 풀지 않아도 되고 여러 개를 한꺼번에 골라도 돼.</li></ol><p class="small">이 기기에만 저장되고 한 번만 하면 돼.</p>${row}<progress id="glbBar" value="0" max="1" style="width:100%" hidden></progress><p class="small" id="glbTxt"></p>`, { buttons: [{ label: '닫기' }, { label: '파일 고르기', cls: 'primary', onClick: () => { TL.$('#glbPick').click(); return false; } }] });
      TL.$('#glbPick').onchange = async e => {
        const files = [...e.target.files]; if (!files.length) return; const bar = TL.$('#glbBar'), txt = TL.$('#glbTxt'); TL.$('#modalFoot').innerHTML = ''; bar.hidden = false; txt.textContent = '파일을 여는 중';
        const r = await this.add(files, (i, all) => { bar.value = i / all; txt.textContent = `${i} / ${all}`; });
        TL.ingame?.closeHome?.(true); if (TL.current === 'sim') TL.views.sim.render();
        const list = (t, a) => a.length ? `<p><b>${t} ${a.length}개</b><br><span class="muted small">${a.map(TL.esc).join('<br>')}</span></p>` : '';
        TL.modal('3D 모델 넣기', `<p>${r.saved}개를 저장했어. 이제 이 기기에 ${this.count}개가 있어.</p>${r.full ? '<p>저장 공간이 부족해서 중간에 멈췄어.</p>' : ''}${list('이름이 맞는 항목이 없음', r.unmatched)}${list('열지 못한 파일', r.broken)}`, { buttons: [{ label: '닫기', cls: 'primary' }] });
      };
    },
    async clear() { await run('readwrite', s => s.clear()); keys.clear(); },
  };
})(window.TL);
