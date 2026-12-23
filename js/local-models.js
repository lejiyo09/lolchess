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
  // Set 19 monsters and summons: no catalogue entry, used by the battle view only
  const MONSTERS = new Set(['infernal-idol', 'the-iron-maiden', 'pentakill-ghoul', 'scuttle-crab', 'razorbeak', 'dragon', 'elder-dragon']);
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
      const ids = index(), res = { saved: 0, unmatched: [], broken: [], full: false };
      try { await navigator.storage?.persist?.(); } catch (e) { /* best effort */ }
      for (let i = 0; i < files.length; i++) {
        const f = files[i]; onProgress?.(i + 1, files.length);
        const nm = slug(f.name.replace(/\.glb$/i, '').replace(/ \(\d+\)$/, ''));
        let key = ids.get(nm);
        // "(tft_set_19)" exports are set units; some monsters share a name with a tactician.
        if (key && /tft[ _]set[ _]\d/i.test(f.name) && !key.startsWith('champions/')) key = null;
        if (!key && MONSTERS.has(nm)) key = 'monsters/' + nm;
        if (!key) { res.unmatched.push(f.name); continue; }
        try {
          if (!await valid(f)) { res.broken.push(f.name); continue; }
          const blob = new Blob([await f.arrayBuffer()], { type: 'model/gltf-binary' });
          await run('readwrite', s => s.put(blob, key)); keys.add(key); res.saved++;
        } catch (e) {
          if (e?.name === 'QuotaExceededError') { res.full = true; break; }
          res.broken.push(f.name);
        }
      }
      return res;
    },
    async clear() { await run('readwrite', s => s.clear()); keys.clear(); },
  };
})(window.TL);
