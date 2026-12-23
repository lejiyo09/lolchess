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
    return key || (MONSTERS.has(nm) ? 'monsters/' + nm : null);
  }
  const save = async (key, blob) => { await run('readwrite', s => s.put(blob, key)); keys.add(key); };
  /* Models in the user's own Google Drive. The list ("name~file id" pairs) comes in the address after "#glb=", which browsers never send
     to a server, and stays in this browser. The files go from Drive straight into its storage. */
  const LIST = 'tft-lab-glb-list', DRIVE = id => 'https://drive.usercontent.google.com/download?id=' + encodeURIComponent(id) + '&export=download&confirm=t';
  const parseList = t => { const [mb, ...rows] = String(t || '').split(';'); return { mb: +mb || 0, rows: rows.map(r => r.split('~')).filter(r => /^[\w-]+$/.test(r[0]) && /^[\w-]{20,}$/.test(r[1] || '')) }; };
  const readList = () => { try { return parseList(localStorage.getItem(LIST)); } catch (e) { return parseList(''); } };
  const kindOf = n => MONSTERS.has(n) ? 'monsters/' + n : n === 'river-sprite' ? 'tacticians/1' : 'champions/' + n;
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
      for (let i = 0; i < files.length; i++) {
        const f = files[i]; onProgress?.(i + 1, files.length);
        const key = keyOf(f.name, /tft[ _]set[ _]\d/i.test(f.name));
        if (!key) { res.unmatched.push(f.name); continue; }
        try {
          if (!await valid(f)) { res.broken.push(f.name); continue; }
          const blob = new Blob([await f.arrayBuffer()], { type: 'model/gltf-binary' });
          await save(key, blob); res.saved++;
        } catch (e) {
          if (e?.name === 'QuotaExceededError') { res.full = true; break; }
          res.broken.push(f.name);
        }
      }
      return res;
    },
    /* Address "#glb=…" → keeps the list, returns true */
    takeLink() {
      const m = /^#glb=(.+)$/.exec(location.hash); if (!m) return false;
      history.replaceState(null, '', location.pathname + location.search); if (!parseList(decodeURIComponent(m[1])).rows.length) return false;
      try { localStorage.setItem(LIST, decodeURIComponent(m[1])); return true; } catch (e) { return false; }
    },
    get drive() { const l = readList(); return { total: l.rows.length, mb: l.mb, missing: l.rows.filter(r => !keys.has(kindOf(r[0]))) }; },
    busy: false,
    // Three at a time; what is already here is skipped, so an interrupted download goes on where it stopped.
    async download(onProgress, stopped = () => false) {
      const todo = this.drive.missing.slice(), all = todo.length, res = { saved: 0, failed: [], full: false }; let done = 0; this.busy = true;
      try { await navigator.storage?.persist?.(); } catch (e) { /* best effort */ }
      const one = async () => {
        while (todo.length && !res.full && !stopped()) {
          const [name, id] = todo.shift();
          try {
            const r = await fetch(DRIVE(id)); if (!r.ok) throw new Error('drive ' + r.status);
            const blob = new Blob([await r.arrayBuffer()], { type: 'model/gltf-binary' }); if (!await valid(blob)) throw new Error('not a GLB');
            await save(kindOf(name), blob); res.saved++;
          } catch (e) { if (e?.name === 'QuotaExceededError') res.full = true; else res.failed.push(name); }
          onProgress?.(++done, all);
        }
      };
      await Promise.all([one(), one(), one()]); this.busy = false; return res;
    },
    settingsHTML() {
      const d = this.drive, have = this.count;
      return `<div class="st-glb"><b>3D 모델</b><span>${d.total ? `${d.total - d.missing.length} / ${d.total}개` : have ? have + '개' : '이 기기에 없음'}</span>${d.missing.length ? `<button type="button" class="st-btn" id="sGlb">${this.busy ? '받는 중…' : '받기'}</button>` : ''}${!d.total && !have ? '<small>받기 링크로 한 번 열면 여기서 바로 받을 수 있어.</small>' : ''}</div>`;
    },
    openDownload() {
      const d = this.drive, n = d.missing.length, mb = Math.round(d.mb * n / (d.total || 1));
      if (this.busy) return TL.toast('3D 모델을 받는 중이야.');
      if (!n) return TL.toast(`3D 모델 ${d.total}개가 모두 이 기기에 있어.`, 'ok');
      let halt = false;
      const start = () => {
        TL.$('#modalFoot').innerHTML = ''; const bar = TL.$('#glbBar'), txt = TL.$('#glbTxt');
        this.download((i, all) => { if (bar) bar.value = i / all; if (txt) txt.textContent = `${i} / ${all}`; }, () => halt).then(r => {
          const shown = TL.$('#glbTxt'); TL.toast(`3D 모델 ${r.saved}개를 저장했어.`, 'ok');
          TL.ingame?.closeHome?.(true); if (TL.current === 'sim') TL.views.sim.render();
          if (r.full) TL.modal('저장 공간 부족', '<p>기기 저장 공간이 부족해서 중간에 멈췄어. 공간을 비운 뒤 다시 받으면 이어서 받아.</p>', { buttons: [{ label: '닫기' }] });
          else if (r.failed.length) TL.modal('일부를 받지 못했어', `<p>${r.failed.length}개를 받지 못했어: ${TL.esc(r.failed.slice(0, 12).join(', '))}</p>`, { buttons: [{ label: '닫기' }, { label: '다시 받기', cls: 'primary', onClick: () => { setTimeout(() => this.openDownload(), 0); } }] });
          else if (shown) TL.closeModal();
        });
        return false;
      };
      TL.modal('3D 모델 받기', `<p>모델 ${n}개(약 ${mb}MB)를 드라이브에서 받아 이 기기에 저장해. 한 번만 받으면 돼.</p><progress id="glbBar" value="0" max="1" style="width:100%"></progress><p class="small" id="glbTxt">0 / ${n}</p>`, { buttons: [{ label: '나중에' }, { label: '받기', cls: 'primary', onClick: start }] });
    },
    async clear() { await run('readwrite', s => s.clear()); keys.clear(); },
  };
})(window.TL);
