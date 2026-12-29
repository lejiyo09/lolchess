/* Gemini plans for the AI players, only for whoever turns it on with a key of their own (데이터 · 설정 page).
   The key stays in this browser: not in the app's state, so not in its backups, and never sent to the other players of a room.
   What is asked: the state of the AI players (health, gold, units, items, augments) without anybody's name. The answer only sets `bot.plan`;
   no answer, a wrong one or no key leaves every AI player to the rules in js/sim.js */
'use strict';
(function (TL) {
  const KEY = 'tl-gemini', URL_ = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', MODEL = 'gemini-3.5-flash-lite';
  const NEXT = { 26: 30, 31: 37, 41: 44, 45: 47, 51: 99 }; // asked at these rounds; the plan holds until the round behind it
  const key = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  let said = '', at = 0;
  const post = async prompt => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 25000);
    try {
      const r = await fetch(URL_, { method: 'POST', signal: stop.signal, referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key() }, body: JSON.stringify({ model: MODEL, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }) });
      if (!r.ok) throw new Error(r.status === 429 ? '사용 한도를 넘었어' : [400, 401, 403].includes(r.status) ? '키가 맞지 않아' : '응답 오류 ' + r.status);
      return JSON.parse((await r.json()).choices[0].message.content);
    } finally { clearTimeout(t); }
  };
  const plansOf = a => { const l = Array.isArray(a) ? (a[0]?.plans || a) : a?.plans || Object.values(a || {}).find(Array.isArray) || (a?.seat != null ? [a] : []); return Array.isArray(l) ? l.filter(p => p && typeof p === 'object') : []; };
  function prompt(s, bots, choose) {
    const C = id => TL.data.champ(id)?.name;
    const decks = TL.data.tierDecks().decks.map(d => ({ id: d.id, tier: d.metaTier || d.tier, style: d.style, carries: d.carries.map(C), units: d.final.map(u => C(u.champ)), carryItems: d.units.filter(u => d.carries.includes(u.champ)).map(u => C(u.champ) + ': ' + u.items.join(', ')) }));
    const players = bots.map(x => ({ seat: s.bots.indexOf(x) + 1, you: true, hp: x.hp, level: x.level, gold: x.gold, streak: x.streak, deck: x.deck || null, options: choose(x).slice(0, 4).map(([d, v]) => ({ id: d.id, fit: +v.toFixed(1) })), units: x.units.map(u => `${C(u.champ)} ${u.star}*${u.items?.length ? ' [' + u.items.join(', ') + ']' : ''}`), items: x.items, augments: (x.augs || []).map(a => TL.data.aug(a.id)?.name) }));
    return `Teamfight Tactics Set 19. It is round ${s.stage}-${s.round}. You coach the players marked "you": true; each wants the best final placement in this lobby. Each has "options": the four comps that fit best, "fit" is a tested heuristic score (a difference of 2 or more matters; it already counts units, items and contested carries). Keep the player's current deck unless another option is clearly better: changing after stage 3 usually loses placements. Prefer the highest fit; deviate only for a concrete reason such as a carry already 2-star with its items, or two opponents on the same carry. Then "play": "normal" follows a proven levelling and rolling curve and is right most of the time; "roll" (spend down to 10 gold now) only when hp is below 40 and the board is weak, or a reroll carry is one copy from 3-star; "save" only when hp is above 70 on a win or loss streak.\ndecks: ${JSON.stringify(decks)}\nplayers: ${JSON.stringify(players)}\nAnswer JSON only: {"plans":[{"seat":<seat>,"deck":"<id>","play":"roll|save|normal"}]}`;
  }
  TL.advisor = {
    has: () => !!key(),
    set(v) { try { v ? localStorage.setItem(KEY, v.trim()) : localStorage.removeItem(KEY); } catch { return false; } said = ''; return true; },
    said: () => said,
    async test() { try { await post('Answer JSON only: {"ok":true}'); said = ''; return ''; } catch (e) { return e.name === 'AbortError' ? '응답이 없어' : e.message === 'Failed to fetch' ? '연결하지 못했어' : e.message; } },
    /* After the AI players' turn of a round. Does not wait: the plan counts from their next turn */
    async ask(s, choose) {
      const now = s.stage * 10 + s.round, until = NEXT[now]; if (!until || !key() || navigator.onLine === false || s.advised === now) return; s.advised = now;
      const bots = s.bots.filter(b => b.alive && !b.mirror); if (!bots.length || Date.now() - at < 4000) return; at = Date.now();
      try {
        const got = plansOf(await post(prompt(s, bots, choose))), decks = TL.data.tierDecks().decks; if (TL.state.sim !== s || s.stage * 10 + s.round > until) return;
        got.forEach(p => { const b = s.bots[p.seat - 1]; if (bots.includes(b) && decks.some(d => d.id === p.deck)) b.plan = { deck: p.deck, play: ['roll', 'save'].includes(p.play) ? p.play : 'normal', until }; }); said = '';
      } catch (e) { said = e.name === 'AbortError' ? '응답이 없어' : String(e.message).slice(0, 60); }
    },
  };
})(window.TL);
