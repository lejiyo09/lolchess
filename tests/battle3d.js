// 3D battle layer inside the real simulator flow. Uses a tiny generated GLB, so no game assets are needed.
require('./still');
const { chromium } = require('playwright');
const path = require('path');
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
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  let arenaUp = false; await p.route('https://raw.communitydragon.org/**', r => arenaUp ? r.fulfill({ body: png, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const n3 = () => p.locator('#sArena .ar-u.is3d').count(), cv = () => p.locator('canvas.ar-3d').count();
  const fight = () => p.evaluate(() => { const s = TL.state.sim; s.phase = 'planning'; s.combatMode = 'battle'; s.stage = 3; s.round = 3; s.hp = 90; s.level = 6; s.gold = 50; s.bench = s.bench.map(() => null); s.board = [{ id: 'b1', champ: 'braum', star: 2, items: [], pos: 3 }, { id: 'b2', champ: 'jinx', star: 1, items: [], pos: 24 }]; TL.state.settings.battleSpeed = 1; TL.views.sim._api.fight(); });
  try {
    await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(300);
    await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart');
    await fight(); await p.waitForTimeout(300);
    ok(await cv() === 0 && await p.locator('.ar-3dbtn').isHidden(), 'no models → portraits only, no 3D button');
    ok(await p.locator('#sArena :is(.ar-scene, .ar-flat)').count() === 1 && await p.locator('.ar-ground').count() === 0 && await p.locator('#sArena .ar-u').count() > 1, 'offline → bundled scenery without the floor texture');
    arenaUp = true; await p.waitForTimeout(3100); // a backdrop without its floor is tried again after 3 s
    await p.evaluate(() => TL.views.sim._api.finishBattle());
    await p.evaluate(async b64 => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await TL.localModels.add([new File([u8], 'braum_(tft_set_19).glb')]); }, glb().toString('base64'));
    await fight(); ok(await p.evaluate(() => TL.state.sim.phase) === 'combat', 'second fight started'); await p.waitForSelector('#sArena .ar-u.is3d', { timeout: 15000 });
    ok(await cv() === 1, 'fight shows the 3D layer');
    await p.waitForSelector('#sArena :is(.ar-ground, .ar-flat)', { timeout: 5000 }); ok(await p.locator('#sArena :is(.ar-scene, .ar-flat)').count() === 1, 'default arena painted');
    const off = await p.evaluate(() => { // every living unit stands on a hex centre
      const hex = [...document.querySelectorAll('.ar-hex')].map(e => e.getBoundingClientRect()).map(b => [b.x + b.width / 2, b.y + b.height / 2, b.width]);
      const v = TL.arena.view(false), f = document.querySelector('.ar-field').getBoundingClientRect(); let worst = 0;
      for (let k = 0; k < 56; k++) { const m = Object.fromEntries(v.style(Math.floor(k / 7), k % 7).split(';').map(x => x.split(':')).map(([a, b]) => [a, parseFloat(b) / 100]));
        const x = f.x + (m.left + m.width / 2) * f.width, y = f.y + (m.top + m.height / 2) * f.height; worst = Math.max(worst, Math.hypot(x - hex[k][0], y - hex[k][1]) / hex[k][2]); }
      return worst; });
    ok(off < 0.06, 'unit positions match the hexes (' + off.toFixed(3) + ' hex)');
    ok(await p.locator('#sArena .ar-u.me:not(.is3d)').count() >= 1, 'unit without a model keeps its portrait');
    await p.evaluate(() => { document.querySelector('#sRoll')?.click(); }); await p.waitForTimeout(400);
    ok(await cv() === 1 && await n3() >= 1, 'layer survives a shop action during combat');
    await p.$eval('.ar-3dbtn', e => e.click()); ok(await cv() === 0 && await n3() === 0, 'toggle off returns portraits');
    await p.$eval('.ar-3dbtn', e => e.click()); await p.waitForSelector('#sArena .ar-u.is3d'); ok(await cv() === 1, 'toggle on again');
    await p.$eval('[data-sp=skip]', e => e.click()); await p.waitForTimeout(200); ok(await p.evaluate(() => new Set([...document.querySelectorAll('#sArena .ar-u:not(.dead)')].map(n => n.classList.contains('en'))).size <= 1), 'skip to result works');
    await p.evaluate(() => TL.views.sim._api.finishBattle()); await p.waitForTimeout(200); ok(await p.locator('#sArena').count() === 0 && await p.locator('canvas.ar-3d').count() <= 1, 'fight layer removed after the round');
    await p.evaluate(() => { const s = TL.state.sim; s.phase = 'planning'; s.choices = []; TL.views.sim.render(); });
    const planned = await p.waitForSelector('.gf-board .hex.is3d', { timeout: 10000 }).then(() => true, () => false);
    ok(planned && await p.locator('.ig-home canvas.ar-3d').count() === 1, 'planning board shows the model on the same arena');
    { // three copies of a five-cost champion at two stars: the celebration picture of its trait lies under it, then goes; a cheaper one has none
      const r = await p.evaluate(async () => { const A = TL.views.sim._api, s = TL.state.sim, set = (c, at) => [0, 1, 2].map(i => ({ id: 'z' + c + i, champ: c, star: 2, items: [], pos: at + i })); TL.still = true; s.phase = 'planning'; s.board = [...set('vi', 7), ...set('olaf', 14)]; A.merge(); TL.views.sim.render(); const n = document.querySelectorAll('.fx-star').length; TL.views.sim.render(); const again = document.querySelectorAll('.fx-star').length; await new Promise(q => setTimeout(q, TL.traitFx.STAR_MS + 300)); return { stars: s.board.map(u => u.star).join(), n, again, left: document.querySelectorAll('.fx-star').length }; });
      ok(r.stars === '3,3' && r.n === 1 && r.again === 1 && r.left === 0, 'a five-cost champion celebrates its third star once ' + JSON.stringify(r));
    }
    ok(!errs.length, 'no JS errors ' + errs.join(' | '));
  } catch (e) { ok(false, e.message); }
  await b.close(); console.log('battle3d: ' + (fail ? fail + ' failed' : 'all passed')); process.exit(fail ? 1 : 0);
})();
