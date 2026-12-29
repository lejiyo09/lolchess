// Single-file build: tools/build_single.py → dist/TFT-Lab-Set19.html opens from file:// with no JS errors and runs a battle.
require('./still');
const { chromium } = require('playwright'); const path = require('path'); const { execFileSync } = require('child_process');
(async () => {
  execFileSync('python3', [path.resolve(__dirname, '../tools/build_single.py')], { stdio: 'inherit' });
  let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const b = await chromium.launch(); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FILE_NOT_FOUND/.test(m.text())) errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/TFT-Lab-Set19.html')); await p.waitForTimeout(800);
  const r = await p.evaluate(() => { TL.go('sim'); const res = TL.battle.run([{ champ: 'pyke', star: 2, items: [], pos: 3 }, { champ: 'vayne', star: 2, items: [], pos: 24 }], [{ champ: 'garen', star: 1, items: [], pos: 3 }, { champ: 'senna', star: 1, items: [], pos: 24 }], { record: false });
    return { scripts: document.querySelectorAll('script[src]').length, start: !!document.querySelector('#ngStart'), winner: res.winner, peer: typeof window.Peer === 'function' }; });
  ok(r.scripts === 0, 'no external scripts (everything inlined)');
  ok(r.start && r.peer, 'app boots (simulator start screen, PeerJS inlined)');
  ok(r.winner === 'P' || r.winner === 'E', 'battle engine runs (' + r.winner + ')');
  ok(!errs.length, 'no JS errors' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); console.log(`single_file: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
