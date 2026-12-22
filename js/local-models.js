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
  // Same rules as tools/import_models.py
  const slug = s => String(s).normalize('NFC').toLowerCase().replace(/&/g, ' and ').replace(/\(?tft[ _]set[ _]\d+\)?/g, '')
    .replace(/[^0-9a-z가-힣]+/g, '-').replace(/^-+|-+$/g, '');
  function index() {
    const ids = new Map();
    const add = (kind, rows) => rows.forEach(r => [r.id, r.name, r.nameKo].forEach(k => {
      const s = k && slug(k); if (s && !ids.has(s)) ids.set(s, kind + '/' + r.id);
    }));
    add('champions', TL.data.champs()); add('tacticians', TL.data.tacticians()); add('arenas', TL.data.arenas().filter(x => !x.hidden));
    return ids;
  }
  async function valid(file) {
    if (file.size < 20) return false;
    const v = new DataView(await file.slice(0, 12).arrayBuffer());
    return v.getUint32(0, true) === 0x46546C67 && v.getUint32(8, true) === file.size;
  }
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
        let key = ids.get(slug(f.name.replace(/\.glb$/i, '').replace(/ \(\d+\)$/, '')));
        // "(tft_set_19)" exports are set units; some monsters share a name with a tactician.
        if (key && /tft[ _]set[ _]\d/i.test(f.name) && !key.startsWith('champions/')) key = null;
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
