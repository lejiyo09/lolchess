/* Gemini plans for the AI players, against a stand-in for the service: nothing is asked without a key, the key stays out of the state and of the question,
   a good answer becomes the plan of the players it names, and a wrong one or none changes nothing */
require('./still');
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), bad = [], calls = []; let answer = () => ({ status: 200, body: '{}' });
  const ok = (n, v) => { console.log(v ? 'ok' : 'FAIL', n); if (!v) bad.push(n); };
  p.on('pageerror', e => ok('no page error: ' + e.message, false));
  await p.route('https://generativelanguage.googleapis.com/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); calls.push(r.request()); const a = answer(r.request()); return a ? r.fulfill({ ...a, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json' }) : r.abort(); });
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForFunction(() => window.TL?.state && TL.views?.sim && TL.advisor);
  const says = o => ({ status: 200, body: JSON.stringify({ choices: [{ message: { content: typeof o === 'string' ? o : JSON.stringify(o) } }] }) });
  const round = (st, r) => p.evaluate(async ([st, r]) => { const s = TL.state.sim; s.stage = st; s.round = r; s.advised = null; s.bots.forEach(x => delete x.plan); const D = TL.data.tierDecks().decks; const now = Date.now; Date.now = () => now() + (window.skew = (window.skew || 0) + 9000); await TL.advisor.ask(s, () => D.slice(0, 6).map((d, i) => [d, 9 - i])); Date.now = now; return s.bots.map(x => x.plan || null); }, [st, r]);
  await p.evaluate(() => { TL.state.settings.playerName = '비밀이름'; TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', encounter: 'random' }); });
  await round(3, 1); ok('nothing is asked without a key', !calls.length);
  await p.evaluate(() => TL.advisor.set('test-key-123')); const ids = await p.evaluate(() => TL.data.tierDecks().decks.map(d => d.id)), seats = [1, 2, 3, 4, 5, 6, 7];
  await round(3, 2); ok('only at the five rounds', !calls.length);
  answer = () => says({ plans: [{ seat: seats[0], deck: ids[1], play: 'roll' }, { seat: seats[1], deck: 'no-such-deck', play: 'save' }, { seat: seats[2], deck: ids[2], play: 'dance' }] });
  let l = await round(3, 1); ok('the plan of the answer', l[0]?.deck === ids[1] && l[0].play === 'roll' && l[0].until === 37); ok('an unknown deck is dropped, an unknown play is normal', !l[1] && l[2]?.play === 'normal' && !l[3]);
  const q = calls[0].postData(); ok('the key only in its header, no name in the question', calls[0].headers().authorization === 'Bearer test-key-123' && !q.includes('test-key-123') && !q.includes('비밀이름') && !calls[0].url().includes('key='));
  ok('the key is not in the state', !(await p.evaluate(() => JSON.stringify(TL.state))).includes('test-key-123'));
  for (const [n, a] of [['words instead of JSON', () => says('sorry')], ['a list of nothing', () => says({ plans: [null, 3, 'x'] })], ['over the limit', () => ({ status: 429, body: '{}' })], ['no connection', () => null]]) { answer = a; l = await round(4, 1); ok(n + ': the rules go on', l.every(x => !x)); }
  answer = () => says({ plans: seats.map(seat => ({ seat, deck: ids[0], play: 'normal' })) }); const n0 = calls.length;
  const used = await p.evaluate(async () => { const A = TL.views.sim._api, s = TL.state.sim; s.stage = 4; s.round = 5; s.advised = null; const b = s.bots.find(x => x.alive); b.plan = { deck: TL.data.tierDecks().decks[0].id, play: 'normal', until: 47 }; A.botTurn(b); return b.deck === b.plan.deck; }); ok('a bot follows its plan', used);
  await p.evaluate(() => TL.go('settings')); await p.waitForSelector('#gmKey'); ok('the page shows it is on, not the key', (await p.textContent('#gmSay')).includes('사용 중') && !(await p.inputValue('#gmKey')));
  answer = () => ({ status: 400, body: '{}' }); await p.fill('#gmKey', 'wrong'); await p.click('#gmSave'); await p.waitForFunction(() => /맞지 않아/.test(TL.$('#gmSay').textContent)); ok('a wrong key is not kept', !(await p.evaluate(() => TL.advisor.has())));
  answer = () => says({ ok: true }); await p.fill('#gmKey', 'good'); await p.click('#gmSave'); await p.waitForFunction(() => TL.$('#gmSay').textContent === '사용 중'); await p.click('#gmOff'); await p.waitForFunction(() => /꺼져/.test(TL.$('#gmSay').textContent)); ok('off removes the key', !(await p.evaluate(() => localStorage.getItem('tl-gemini'))));
  await b.close(); console.log(bad.length ? 'FAILED ' + bad.length : 'ALL PASS'); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
