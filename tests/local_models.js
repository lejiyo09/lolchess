// GLB import → IndexedDB → viewer → survives reload → delete. Uses a tiny generated GLB, so no game assets are needed.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
function glb() {
  const bin = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  let j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }], bufferViews: [{ buffer: 0, byteLength: bin.length }], buffers: [{ byteLength: bin.length }] });
  j = Buffer.from(j.padEnd(Math.ceil(j.length / 4) * 4));
  const u = (...n) => { const b = Buffer.alloc(4 * n.length); n.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return Buffer.concat([u(0x46546C67, 2, 28 + j.length + bin.length), u(j.length, 0x4E4F534A), j, u(bin.length, 0x004E4942), bin]);
}
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const file = (name, buffer = glb()) => ({ name, mimeType: 'model/gltf-binary', buffer });
  const go = async () => { await p.goto(`http://127.0.0.1:${srv.address().port}/index.html#collection`); await p.waitForSelector('#tcGlbAdd'); await p.evaluate(() => TL.localModels.ready); };
  try {
    await go();
    await p.setInputFiles('#tcGlbFile', [file('ahri_(tft_set_19).glb'), file('dr._mundo_(tft_set_19) (1).glb'), file('akali_(true_damage)_(tft_set_19).glb'), file('강도깨비.glb'.normalize('NFD')), file('elder_dragon_(tft_set_19).glb'), file('voidspawn_(tft_set_19).glb'), file('zoe_(tft_set_19).glb', Buffer.from('not a model, just some text'))]);
    await p.waitForFunction(() => document.querySelector('#modalTitle').textContent === 'GLB 불러오기 결과');
    ok(await p.evaluate(() => TL.localModels.count) === 6, '6 files matched and saved');
    ok(await p.evaluate(() => ['ahri', 'dr-mundo', 'akali-true-damage'].every(i => TL.localModels.has('champions', i)) && TL.localModels.has('tacticians', '1') && TL.localModels.has('monsters', 'elder-dragon') && !TL.localModels.has('tacticians', '135001')), 'names mapped to ids');
    ok(await p.evaluate(async () => { const h = new Uint8Array(20), v = new DataView(h.buffer); v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, 20, true); // Set 19 forms by their Drive names
      const had = TL.localModels.has('champions', 'sona-pentakill'), names = ['sona_펜타킬(tft_set_19) (4).glb'.normalize('NFD'), 'sona_KDA(tft_set_19) (3).glb', 'sona_트루데미지(tft_set_19) (5).glb', 'sona_아이오닉스파크(tft_set_19) (2).glb', 'sona_하트스틸(tft_set_19) (1).glb', 'seraphine_떠오르는 샛별(tft_set_19) (1).glb', 'seraphine_슈퍼스타(tft_set_19) (2).glb', 'seraphine_인디(tft_set_19).glb'];
      const r = await TL.localModels.add(names.map(n => new File([h], n)));
      return !had && r.saved === 8 && ['sona-pentakill', 'sona-k-da', 'sona-true-damage', 'sona-ionic-spark', 'sona-heartsteel', 'seraphine', 'seraphine-rising-star', 'seraphine-superstar'].every(i => TL.localModels.has('champions', i)); }), 'files of Sona bands and Seraphine stages map to their forms');
    const txt = await p.textContent('#modalBody'); ok(!/voidspawn/.test(txt) && !/elder_dragon/.test(txt) && /zoe/.test(txt), 'unmatched and broken files reported');
    await p.reload(); await go();
    ok(await p.evaluate(() => TL.localModels.count) === 14, 'kept after reload');
    await p.evaluate(() => { TL.closeModal(); document.querySelector('[data-tc-tab=champions]').click(); document.querySelector('[data-tc-id="ahri"]').click(); });
    await p.click('#tcModelLoad'); await p.waitForSelector('.tc-stage canvas', { timeout: 20000 }); ok(true, 'viewer opens saved model');
    await p.evaluate(() => TL.closeModal()); await p.click('#tcGlbClear'); await p.click('#modalFoot .danger');
    await p.waitForFunction(() => TL.localModels.count === 0); await p.reload(); await go();
    ok(await p.evaluate(() => TL.localModels.count) === 0, 'delete removes everything');
    // one-click download from a private link
    const id = n => (n + 'x'.repeat(33)).slice(0, 33);
    await p.context().route('https://drive.usercontent.google.com/**', r => { const q = new URL(r.request().url()).searchParams.get('id'); return q.startsWith('jinx') ? r.fulfill({ status: 404 }) : r.fulfill({ body: glb(), headers: { 'access-control-allow-origin': '*' } }); });
    await p.evaluate(l => { location.hash = '#glb=' + l; }, `3;ahri~${id('ahri')};river-sprite~${id('sprite')};jinx~${id('jinx')}`);
    await p.waitForFunction(() => document.querySelector('#modalTitle').textContent === '3D 모델 받기'); ok(!(await p.evaluate(() => location.hash)), 'the link leaves the address bar');
    await p.click('#modalFoot .primary'); await p.waitForFunction(() => document.querySelector('#modalTitle').textContent === '일부를 받지 못했어');
    ok(await p.evaluate(() => TL.localModels.has('champions', 'ahri') && TL.localModels.has('tacticians', '1') && TL.localModels.drive.missing.length === 1), 'models of the link are stored, a failed one can be fetched again');
    ok(await p.evaluate(() => { TL.closeModal(); document.querySelector('[data-tc-tab=tacticians]').click(); return document.querySelectorAll('[data-tc-id]').length; }) === 1, 'the River Sprite is the only tactician');
    ok(!errs.length, 'no JS errors ' + errs.join(' | '));
  } catch (e) { ok(false, e.message); }
  await b.close(); srv.close(); console.log('local_models: ' + (fail ? fail + ' failed' : 'all passed')); process.exit(fail ? 1 : 0);
})();
