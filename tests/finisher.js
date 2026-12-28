// A tactician with a finisher of its own takes the last Health of an opponent: its film instead of the blows, the interface away meanwhile, the loser gone, the Health at 0; without the film the usual boom
const { chromium } = require('playwright'), path = require('path'), http = require('http'), fs = require('fs'); let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? '  ✓' : '  ✗', m); };
(async () => {
  const R = path.resolve(__dirname, '..'), T = { js: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp', json: 'application/json', webm: 'video/webm' }, FILM = process.env.FILM || __dirname + '/film.webm' /* a plain colour: a stand-in */; let there = true;
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), film = u.endsWith('.webm'); fs.readFile(film ? (there ? FILM : '-') : path.join(R, u === '/' ? 'index.html' : u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[u.split('.').pop()] || 'text/html' }); r.end(d); }); }).listen(0);
  const b = await chromium.launch(); let errs = [];
  const run = async (tac, won) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await c.route(/^https:/, r => r.abort());
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.TL?.state && TL.battle);
    await p.evaluate(({ tac, won }) => { TL.finisher.FILMS.add('48002'); TL.state.settings.tactician = won ? tac : '1'; TL.state.sim = null; TL.go('sim'); if (document.querySelector('#ngTimer')?.checked) document.querySelector('#ngTimer').click(); document.querySelector('#ngStart').click();
      const s = TL.state.sim; s.stage = 5; s.round = 2; s.phase = 'planning'; s.level = 7; s.board = (won ? ['garen', 'jinx', 'ashe'] : ['ashe']).map((c, i) => ({ id: 'z' + i, champ: c, star: won ? 3 : 1, items: [], pos: 3 + i * 8 })); s.hp = won ? 80 : 1; s.bots.forEach(x => { x.hp = won ? 1 : 80; x.tac = won ? '1' : tac; x.level = 7; x.board = (won ? ['ashe'] : ['garen', 'jinx', 'ashe']).map((c, i) => ({ champ: c, star: won ? 1 : 3, items: [], pos: 3 + i * 8 })); }); TL.go('home'); TL.go('sim'); }, { tac, won });
    await p.waitForTimeout(700); await p.click('#sFight'); await p.waitForFunction(() => document.querySelector('.fin-show,.tac-boom'), null, { timeout: 40000 }); const film = await p.locator('.fin-show').count(); let mid = null;
    if (film) { await p.waitForTimeout(2500); mid = await p.evaluate(() => { const v = document.querySelector('.fin-show video'); return { t: v?.currentTime, full: document.querySelector('.fin-show')?.classList.contains('full'), dock: +getComputedStyle(document.querySelector('.hud-dock,.hud-score')).opacity }; }); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await p.waitForFunction(() => !document.querySelector('.fin-show'), null, { timeout: 25000 }); await p.waitForTimeout(400); }
    else await p.waitForTimeout(4200);
    const end = await p.evaluate(won => ({ hp: document.querySelector(won ? '.hud-score .hp.now .hp-hp' : '[data-scout-self] .hp-hp')?.textContent, cine: !!document.querySelector('.ig.cine'), loser: document.querySelector(`[data-tac=${won ? 'op' : 'me'}]`)?.style.visibility, fell: !!TL.state.sim.pendingBattle?.fell }), won); await c.close(); return { film, mid, end };
  };
  const [w, l] = await Promise.all([run('48002', true), run('48002', false)]);
  ok(w.film === 1 && w.mid.t > 1 && w.mid.full && w.mid.dock < .05, "the player's own finisher: " + JSON.stringify(w.mid)); ok(!w.end.cine && w.end.loser === 'hidden', 'afterwards the interface is back and the loser gone: ' + JSON.stringify(w.end));
  ok(l.film === 1 && l.end.fell && l.end.hp === '0', "an opponent's finisher ends the player's game: " + JSON.stringify(l.end));
  there = false; const [n, o] = await Promise.all([run('48002', true), run('1', true)]); ok(!n.film && !o.film && n.end.loser === 'hidden', 'no film to be had, or none of its own: the usual boom ' + JSON.stringify(n.end));
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 2)); await b.close(); srv.close(); console.log(fail ? fail + ' failed' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
