/* TFT Lab — unit info card, elimination window, "top 4" scene and the small HUD tooltips.
   Boxes and texture areas are the client's own (CommunityDragon: gameplay.tftunitinfo, tft_elimination, evergreen/top4), in its
   1600×1200 HUD units; textures load from CommunityDragon. Timing and arrangement follow a Set 19 game (video supplied by the owner). */
'use strict';
(function (TL) {
  const CD = 'https://raw.communitydragon.org/16.24/', UX = CD + 'game/assets/ux/tft/', TOP4 = 'mograph/sets/evergreen/top4/';
  const ATLAS = { unit: [UX + 'tft_unitinfo_texture_atlas.png', 512, 512], icon: [CD + 'game/assets/ux/fonts/texticons.png', 256, 512], bar: [UX + 'tfthealthbaratlas.png', 512, 512], elim: [UX + 'tft_elimination_texture_atlas.png', 1024, 2048] };
  const g = v => `calc(${+v.toFixed(3)}px*var(--g))`;
  const esc = s => TL.esc(s);
  // Texture area [x0,y0,x1,y1] stretched over w×h
  function skin(atlas, [a, b, c, d], w, h) { const [url, W, H] = ATLAS[atlas], x = w / (c - a), y = h / (d - b); return `background:url(${url}) ${g(-a * x)} ${g(-b * y)}/${g(W * x)} ${g(H * y)} no-repeat`; }
  const at = (x, y, w, h) => `left:${g(x)};top:${g(y)};width:${g(w)};height:${g(h)}`;
  const pic = (atlas, uv, x, y, w, h, extra = '') => `<i style="${at(x, y, w, h)};${skin(atlas, uv, w, h)}${extra}"></i>`;
  const text = (cls, x, y, w, h, html, extra = '') => `<span class="${cls}" style="${at(x, y, w, h)}${extra}">${html}</span>`;

  /* ---------- unit info card ---------- */
  const X = 1349, Y = 178; // corner of the card in the client's layout
  const STATS = [ // [key, icon atlas area, x, y, tooltip]; two rows of five as in the client
    ['ad', null, 1384, 766, '공격력'], ['adp', [1, 25, 19, 43], 1426, 766, '추가 공격력'], ['ap', [97, 25, 115, 43], 1469, 766, '주문력'], ['armor', [1, 49, 19, 67], 1512, 766, '방어력'], ['mr', [73, 1, 91, 19], 1555, 766, '마법 저항력'],
    ['as', [25, 49, 43, 67], 1383, 828, '공격 속도'], ['crit', [72, 48, 92, 68], 1426, 828, '치명타 확률'], ['vamp', [26, 25, 46, 45], 1469.5, 828, '모든 피해 흡혈'], ['amp', [26, 195, 46, 215], 1512.5, 828, '피해 증폭'], ['dr', [50, 195, 70, 215], 1555.5, 828, '내구력']];
  const FROM = { '공격력': 'adp', '주문력': 'ap', '방어력': 'armor', '마법 저항력': 'mr', '체력': 'hp', '공격 속도': 'asp', '치명타 확률': 'crit', '모든 피해 흡혈': 'vamp', '피해 증폭': 'amp', '내구력': 'dr' };
  function numbers(c, u) {
    const st = c.stats || {}, s = { adp: 0, ap: 0, armor: st.armor || 0, mr: st.mr || 0, hp: 0, asp: 0, crit: 25, vamp: 0, amp: 0, dr: 0 };
    (u.items || []).forEach(id => (TL.data.item(id)?.stats || '').split(/,\s*/).forEach(p => { const m = p.match(/^(.*?)\s*([+-]?[\d.]+)%?$/), k = m && FROM[m[1]]; if (k) s[k] += +m[2]; }));
    s.maxHp = Math.round((st.hp || 0) * (TL.battle.STAR_HP[u.star] || 1) + s.hp); s.ad = Math.round((st.ad || 0) * (TL.battle.STAR_AD?.[u.star] || 1) * (1 + s.adp / 100)); s.as = ((st.as || 0) * (1 + s.asp / 100)).toFixed(2);
    return s;
  }
  const cell = (atlas, uv, x, y, inner, attrs = '') => `<span class="uc-cell" ${attrs} style="${at(x - X, y - Y, 64, 64)}">${uv[1] === 144 ? pic(atlas, uv, 0, 0, 64, 64) + inner : inner + pic(atlas, uv, 0, 0, 64, 64)}</span>`;
  const shown = (k, n) => /adp|ap$|crit|vamp|amp|dr/.test(k) ? Math.round(n[k]) + '%' : k === 'as' ? (+n[k]).toFixed(2) : n[k], num = v => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, ','); /* the browser's own way took a tenth of a second the first time */
  const BARS = n => ({ hp: `${num(n.hp)}/${num(n.maxHp)}`, mana: n.maxMana ? `${Math.floor(n.mana)}/${Math.round(n.maxMana)}` : '', regen: n.maxMana && n.regen ? `<i></i>초당 ${n.regen}` : '' });
  const cut = (v, of) => `inset(0 ${(100 - TL.clamp(v / (of || 1), 0, 1) * 100).toFixed(1)}% 0 0)`;
  const NOW = ['adp', 'ap', 'maxHp', 'armor', 'mr', 'tale', 'gun'];
  function updateCard(el, n) { // the same panel a moment later in the fight
    if (!el) return; const b = BARS(n), t = (k, v) => { const x = el.querySelector(`[data-k="${k}"]`); if (x && x._v !== v) { x._v = v; x.innerHTML = v; } }; Object.keys(b).forEach(k => t(k, b[k])); STATS.forEach(([k]) => { if (n[k] != null) t(k, String(shown(k, n))); });
    el.dataset.now = NOW.map(k => Math.round(n[k]) || 0); const h = el.querySelector('.uc-hp'), m = el.querySelector('.uc-mp'); if (h) h.style.clipPath = cut(n.hp, n.maxHp); if (m) m.style.clipPath = cut(n.mana, n.maxMana);
  }
  /* The window beside the panel for the role: what it does and the eight recommended items with their components (the client's TFTCharacterRoleData; layout: Set 19 game, 60:25) */
  const DOES = { Fighter: '기본 공격 시 마나를 10 얻습니다.\n공격 속도를 5~30% 얻습니다. (스테이지에 비례)', Caster: '기본 공격 시 마나를 7 얻습니다.\n마나 재생을 2 얻습니다.', Tank: '기본 공격 시 마나를 5 얻습니다.\n피해를 입으면 마나를 얻습니다.\n대상으로 지정될 확률이 높습니다.', Marksman: '기본 공격 시 마나를 10 얻습니다.', Assassin: '기본 공격 시 마나를 10 얻습니다.\n현재 대상을 제외한 모든 적으로부터 받는 피해량이 15% 감소합니다.', Specialist: '전문가가 특별한 방식으로 자원을 생성합니다.' };
  const BEST = Object.fromEntries(`Attack Fighter:bloodthirster steraks-gage titans-resolve quicksilver giant-slayer hand-of-justice edge-of-night last-whisper
Magic Fighter:hand-of-justice jeweled-gauntlet ionic-spark edge-of-night giant-slayer titans-resolve rabadons-deathcap bloodthirster
Attack Caster:blue-buff spear-of-shojin infinity-edge deathblade hand-of-justice red-buff giant-slayer strikers-flail
Magic Caster:blue-buff adaptive-helm jeweled-gauntlet hextech-gunblade morellonomicon rabadons-deathcap void-staff nashors-tooth
Attack Tank:warmogs-armor gargoyle-stoneplate spirit-visage evenshroud dragons-claw bramble-vest sunfire-cape protectors-vow
Magic Tank:warmogs-armor gargoyle-stoneplate spirit-visage ionic-spark dragons-claw bramble-vest sunfire-cape protectors-vow
Attack Marksman:guinsoos-rageblade krakens-fury deathblade last-whisper giant-slayer infinity-edge strikers-flail red-buff
Magic Marksman:guinsoos-rageblade nashors-tooth void-staff archangels-staff rabadons-deathcap hextech-gunblade jeweled-gauntlet giant-slayer
Attack Assassin:infinity-edge hand-of-justice giant-slayer edge-of-night steraks-gage last-whisper strikers-flail bloodthirster
Magic Assassin:hand-of-justice jeweled-gauntlet ionic-spark edge-of-night hextech-gunblade giant-slayer rabadons-deathcap bloodthirster
Attack Specialist:infinity-edge last-whisper giant-slayer deathblade krakens-fury strikers-flail red-buff guinsoos-rageblade
Magic Specialist:rabadons-deathcap archangels-staff jeweled-gauntlet giant-slayer blue-buff hextech-gunblade strikers-flail guinsoos-rageblade
Hybrid Specialist:bloodthirster titans-resolve hand-of-justice edge-of-night quicksilver giant-slayer strikers-flail hextech-gunblade`.split('\n').map(l => l.split(':')).map(([k, v]) => [k, v.split(' ')]));
  const roleBox = c => { const l = BEST[c.role]; return l ? `<div class="uc-rw"><h4>${TL.ui.roleIcon(c)}${esc(c.roleKo || c.role)}</h4><p>${esc(DOES[c.role.split(' ')[1]] || '')}</p><p class="q">추천 아이템:</p><div>${l.map(id => `<span>${TL.ui.item(id)}<u>${(TL.data.item(id)?.recipe || []).map(x => TL.ui.item(x)).join('')}</u></span>`).join('')}</div></div>` : ''; };
  let roleOn = false; // opened by a click on the row; a click anywhere else closes it
  document.addEventListener('click', e => { const row = e.target.closest?.('.uc-role'); if (!row && e.target.closest?.('.uc-rw')) return; roleOn = !!row && !roleOn; document.querySelectorAll('.uc').forEach(n => n.classList.toggle('role-on', roleOn)); }, true);
  /* live: what the unit has right now; without it, the champion's own values and those of its items */
  function unitCard(u, { button = '', live = null } = {}) { // the number on the name is what the champion sells for, as in the client
    const c = u.monster ? { id: '', cost: 1, traits: [], stats: { range: live?.range || 1 } } : TL.data.champ(u.champ); if (!c) return '';
    const base = numbers(c, u), n = { hp: base.maxHp, tale: { neeko: u.permAp, viego: u.takedowns, 'akali-true-damage': (u.takedowns || 0) % 4, illaoi: u.fame, qiyana: u.got, smeech: u.beatsOut }[c.id] || 0, mana: c.ability?.manaStart || 0, maxMana: c.ability?.manaCost || 0, regen: / Caster$/.test(c.role || '') ? 2 : 0, ...base, ...live }, star = u.star || 1, art = c.id && (TL.img.champSplash(c.id) || TL.img.champ(c.id)), bar = BARS(n), range = live?.range || c.stats?.range || 1, a = c.ability || {};
    const flag = [144, 176, 208, 240, 272][Math.min(c.cost, 5) - 1], S = { 1: [266, 336, 306, 362], 2: [308, 336, 370, 362], 3: [372, 336, 452, 362], 4: [266, 364, 362, 390] }[star], sw = S[2] - S[0];
    const row = range >= 3 ? [337, 46, 383, 69] : [289, 46, 335, 69];
    return `<div class="uc ${roleOn ? 'role-on' : ''}" data-wear="${c.id}" data-star="${star}" data-now="${NOW.map(k => Math.round(n[k]) || 0)}" data-bias="${u.bias ? 1 : 0}" data-edm="${u.edm ? 1 : 0}" data-got="${u.got || 0}">${pic('unit', [2, 34, 253, 44], 0, 32, 251, 716)}${pic('unit', [2, 2, 253, 34], 0, 0, 251, 32)}${pic('unit', [2, 44, 253, 76], 0, 748, 251, 32)}
      <span class="uc-art" style="${at(11, 34, 240, 142)}">${art ? `<img src="${art}" alt="" draggable="false">` : ''}</span>${pic('unit', S, 151 - sw / 2 - 20, 8, sw, 26)}
      ${c.traits.slice(0, 4).map((t, i) => { const src = TL.img.traitByName(t); return `<span class="uc-tr" style="${at(21, 46 + i * 32, 170, 24)}">${src ? `<img src="${src}" alt="">` : '<b></b>'}${esc(TL.data.tn(t))}</span>`; }).join('')}
      ${pic('unit', [266, flag, 506, flag + 30], 11, 176, 240, 30)}
      ${text('uc-name', 21, 175, 170, 31, esc(u.monster ? u.name : TL.data.name(c)))}${u.monster ? '' : text('uc-cost', 196, 181, 54, 20, TL.ui.coin(TL.engine.sellValue(c.cost, star)))}
      ${pic('bar', [269, 163, 354, 174], 11, 208, 240, 20)}${pic('bar', [269, 175, 354, 186], 11, 208, 240, 20, ';clip-path:' + cut(n.hp, n.maxHp)).replace('<i ', '<i class="uc-hp" ')}${text('uc-bar" data-k="hp', 27, 208, 208, 20, bar.hp)}
      ${pic('bar', [269, 163, 354, 174], 11, 230, 240, 20)}${pic('bar', [269, 187, 354, 198], 11, 230, 240, 20, ';clip-path:' + cut(n.mana, n.maxMana)).replace('<i ', '<i class="uc-mp" ')}${text('uc-bar" data-k="mana', 27, 230, 208, 20, bar.mana)}${text('uc-reg" data-k="regen', 150, 230, 94, 20, bar.regen)}
      ${u.monster ? '' : cell('unit', [2, 78, 66, 142], 1376, 444, `<img src="${TL.img.ability(c.id) || ''}" alt="" onerror="this.remove()">`, `data-tip="ability:${c.id}"`)}
      ${cell('unit', [2, 144, 66, 208], 1448, 444, pic('unit', row, 9, 11, 46, 23) + text('uc-small', 4, 41, 56, 18, range >= 3 ? '후방' : '전방'))}
      ${cell('unit', [2, 144, 66, 208], 1520, 444, pic('icon', [72, 72, 96, 96], 20, 11, 24, 24) + text('uc-small', 4, 41, 56, 18, range + '칸'))}
      ${pic('unit', [2, 400, 210, 402], 27, 346, 208, 2)}
      ${[0, 1, 2].map(k => { const it = u.items?.[k]; return cell('unit', it ? [2, 78, 66, 142] : [266, 78, 330, 142], 1376 + k * 72, 542, it ? TL.ui.item(it) : ''); }).join('')}
      ${u.monster ? '' : `<span class="uc-role" role="button" tabindex="0" style="${at(27, 444, 208, 36)};${skin('unit', [2, 210, 210, 246], 208, 36)}">${TL.ui.roleIcon(c)}<em></em>${esc(c.roleKo || c.role || '')}</span>${roleBox(c)}`}
      ${pic('unit', [2, 400, 210, 402], 27, 496, 208, 2)}${button ? `<button type="button" class="uc-btn" id="sBand" style="${at(27, 514, 208, 36)};${skin('unit', [2, 210, 210, 246], 208, 36)}">${button}</button>${pic('unit', [2, 400, 210, 402], 27, 566, 208, 2)}` : ''}
      ${STATS.map(([k, uv, x, y, ko]) => `<span class="uc-st" title="${ko}" style="${at(x - X - 11, y - Y - 7, 42, 54)}">${uv ? pic('icon', uv, 11, 7, 20, 20) : `<i style="${at(11, 7, 20, 20)};background:url(${CD}plugins/rcp-be-lol-game-data/global/default/assets/ux/fonts/texticons/tft/statbaseattack.png) 0 0/100% 100%"></i>`}${text(`uc-small" data-k="${k}`, 0, 35, 42, 18, shown(k, n))}</span>`).join('')}</div>`;
  }

  /* ---------- elimination window ---------- */
  // Boxes: gameplay/ux/tft/tftelimination. The winner gets the frame with two wings, and behind it what TFT_UI_Victory_HighlightVFX
  // plays: a ring of ticks that turns 15° a second, sparks from the lower edge and a flash. Everybody else, also while waiting for the
  // round to end (place 0), gets the plain frame. Places and buttons as on the screen at 32:17, 1:14:46 and 1:14:50 of the footage.
  function elimination(place, more) { // more: others still fight, so there is something to watch
    const [x, y] = [486, 348], b = (id, ko, py) => `<button type="button" id="${id}" style="${at(684 - x, py - y, 247, 52)}">${ko}</button>`;
    const sparks = Array.from({ length: 25 }, (_, i) => { const r = n => (Math.sin(i * 12.9898 + n * 78.233) * 43758.5453 % 1 + 1) % 1; return `<i style="--x:${(224 + r(1) * 192).toFixed(0)};--dx:${(r(2) * 200 - 100).toFixed(0)};--dy:${(-(20 + r(3) * 90)).toFixed(0)};--t:${(.1 + i / 50).toFixed(2)}s;--f:${i % 4}"></i>`; }).join('');
    return `<div class="el ${place === 1 ? 'won' : ''} ${place ? '' : 'waits'}">${place === 1 ? `<span class="el-ring"><i></i></span>${pic('elim', [48, 1677, 688, 1932], -2, 14, 637, 241)}` : pic('elim', [47, 1408, 687, 1664], 0, 0, 640, 256)}<span class="el-flow"></span>${place === 1 ? `<span class="el-sparks">${sparks}</span><span class="el-flare"></span>` : ''}
      ${place ? `${text('el-t', 675 - x, 416 - y, 261, 40, '최종 순위')}${text('el-r', 473 - x, 451 - y, 670, 60, `${place}위`)}${b('sLeave', '나가기', 650)}${more ? b('sWatch', '관전하기', 750) : ''}` : text('el-w', 473 - x, 440 - y, 670, 60, '전투 대기 중')}</div>`;
  }

  /* ---------- "top 4": four rocks rise into the night sky, once per game ---------- */
  let show4 = null;
  function top4(root, players, done) {
    if (show4 || !root) return; const V = TL.arena.stage(), el = document.createElement('div'), pc = (v, of) => (v / of * 100).toFixed(3) + '%'; el.className = 't4';
    // Centre, top surface and width of the rocks on the 1920×1080 screen; plates sit a little further apart
    const R = [[428, 800, 289], [764, 800, 278], [1116, 800, 291], [1474, 800, 317]], F = [[423, 773], [738, 772], [1121, 778], [1467, 774]], N = [388, 762, 1142, 1520], from = Math.floor((4 - players.length) / 2);
    el.innerHTML = `<div class="ig-stage t4-in"><img class="t4-sky" src="assets/arenas/top4-sky.webp" alt="" onerror="this.remove()"><img class="t4-title" src="${CD}game/ko_kr/assets/ux/tft/${TOP4}top4title/en_us/top4title.png" alt="상위 4위">
      <div class="t4-rocks ar-field">${players.map((p, i) => { const [x, y, w] = R[i + from], h = w * 583 / 689, d = `animation-delay:${.75 + i * .1}s`; return `<span class="t4-r" style="left:${pc(x - w / 2, 1920)};top:${pc(y - h * .3, 1080)};width:${pc(w, 1920)};${d}"><img src="assets/ui/top4-rock.webp" alt=""></span><span class="t4-p" data-i="${i}" style="left:${pc(F[i + from][0], 1920)};top:${pc(F[i + from][1], 1080)};animation-delay:${1.05 + i * .12}s"><img src="${p.pic || TL.tactician.face(TL.tactician.use(p.tac))}" alt=""></span><span class="t4-n" style="left:${pc(N[i + from], 1920)};${d};background-image:url(${UX}${TOP4}top4_evergreen_nameplate.png)">${esc(p.name)}</span>`; }).join('')}</div></div>`;
    root.append(el);
    const field = el.querySelector('.t4-rocks'), d3 = TL.battle3d.attach(field, V, null, {}, null), drop = setTimeout(() => d3.statics(players.map((p, i) => ({ id: 't4' + i, tactician: true, tac: p.tac, star: 1, side: 'E', tall: 1.35, at: V.ground(...F[i + from]), node: field.querySelector(`[data-i="${i}"]`) }))), 1150);
    const end = () => { if (!show4) return; clearTimeout(drop); clearTimeout(show4); show4 = null; d3.stop(); el.remove(); done?.(); };
    show4 = setTimeout(end, 4600); el.onclick = end;
  }

  /* ---------- tooltips: data-tip="kind:id" (items and traits have their own in js/core.js) ---------- */
  const box = (icon, name, sub, body) => `<div class="it-h">${icon}<div><div class="it-n">${esc(name)}</div>${sub ? `<div class="it-t">${esc(sub)}</div>` : ''}</div></div>${body ? `<div class="it-d">${esc(body)}</div>` : ''}`;
  /* What an ability does, in the client's own markup (ability.markKo: tools/add_ability_markup.py): of 90/135/210 only the number of this star,
     with the Attack Damage and Ability Power the unit has right now (Set 19 game, 12:07 and 18:12) */
  const ICON = { AD: [0, 1, '공격력'], AP: [4, 1, '주문력'], HP: [4, 2, '체력'], AS: [1, 2, '공격 속도'], ARMOR: [0, 2, '방어력'], MR: [3, 0, '마법 저항력'] };
  function told(c, el) {
    const a = c.ability, uc = el?.closest?.('.uc'), star = +uc?.dataset.star || 1, n = Object.fromEntries((uc?.dataset.now || '').split(',').map((v, i) => [NOW[i], uc ? +v : undefined])), ad = 1 + (n.adp || 0) / 100, ap = 1 + (n.ap || 0) / 100, of = l => l[Math.min(star, l.length) - 1]; let i = -1;
    const lit = tag => !!uc && (/Heartsteel/.test(tag) ? uc.dataset.bias === '1' : /EDM/.test(tag) ? uc.dataset.edm === '1' : false);
    const value = (icons, s) => {
      const l = s.split('/').map(Number); if (l.length < 2) return icons ? `${s} (${icons.map(k => `<i style="--x:${ICON[k][0]};--y:${ICON[k][1]}" title="${ICON[k][2]}"></i>`).join('')})` : s;
      const t = a.terms?.[++i], k = icons || [], v = of(l), part = ([key, ...x]) => { const y = of(x); return key === 'AD' ? y * ad : key === 'AP' ? y * ap : key === 'HP' ? (n.maxHp || c.stats.hp * (TL.battle.STAR_HP[star] || 1)) * y / 100 : key === 'ARMOR' ? (n.armor ?? c.stats.armor) * y / 100 : key === 'MR' ? (n.mr ?? c.stats.mr) * y / 100 : y; };
      const now = c.id === 'yone' ? v * Math.max(ad, ap) : t ? t.reduce((x, y) => x + part(y), 0) : k.includes('AD') ? v * ad : k.includes('AP') ? v * ap : v;
      return `${+now.toFixed(now < 10 ? 1 : 0)}${icons ? ` (${icons.map(k => `<i style="--x:${ICON[k][0]};--y:${ICON[k][1]}" title="${ICON[k][2]}"></i>`).join('')})` : ''}`;
    };
    /* The counters of the text ("현재 처치 관여: 5"): what the champion has at this moment */
    const x = uc ? n.tale || 0 : null, keep = [], put = v => `\u0001${keep.push(v) - 1}\u0002`, T = x == null ? a.markKo : { kobuko: t => t.replace('{r 0}', () => `{r ${put(x)}}`), neeko: t => t.replace('{r 0}', () => `{r ${put(x)}}`), viego: t => t.replace('{r 0}', () => `{r ${put(x)}}`), qiyana: t => t.replace('{r 0}', () => `{r ${put(x)}}`), gragas: t => t.replace('총 증가량: ?', () => '총 증가량: ' + put(x + '%')), 'akali-true-damage': t => t.replace('(0/4)', () => `(${put(x + '/4')})`),
      illaoi: t => t.replace('(현재 명성: 0/175)', () => x < 175 ? `(현재 명성: ${put(x + '/175')})` : `일라오이가 플래티넘에 돌입했습니다! (생성된 골드: ${put(+uc.dataset.got || 0)})`), smeech: t => { const need = TL.views.sim?.beatsNeed?.() || 15; return t.replace('0/15', () => put(x + '/' + need)).replace(/(비트를 \D*)15/, (m, y) => y + put(need)); } }[c.id]?.(a.markKo) || a.markKo;
    return esc(T).replace(/((?:\[\w+\])+)?(\d[\d.]*(?:\/\d[\d.]*)+|(?<=\])[\d.?]+)/g, (m, ic, s) => { const l = ic?.match(/\w+/g); return /^0\//.test(s) ? m : value(l, s); })
      .replace(/\{g:(\S*) /g, (m, tag) => `<span class="${lit(tag) ? '' : 'ab-r'}">`).replace(/\{(\w) /g, '<span class="ab-$1">').replace(/\}/g, '</span>').replace(/\u0001(\d+)\u0002/g, (m, k) => esc(String(keep[k])));
  }
  const KIND = {
    anvil: k => box('', { component: '조합 아이템 모루', completed: '완성 아이템 모루', artifact: '유물 아이템 모루' }[k], '', { component: '이 아이템을 상점에 끌어다 놓으면 조합 아이템이 가득한 무기고가 열립니다!', completed: '이 아이템을 상점에 끌어다 놓으면 완성 아이템이 가득한 무기고가 열립니다!', artifact: '상점에 끌어다 놓으면 유물 아이템이 가득한 무기고가 열립니다!' }[k] + '\n30초 안에 선택해야 합니다.'),
    aug: id => {
      const a = TL.data.aug(id), c = TL.views.sim?.cheat?.(id); if (!a) return null; // Cheat Code: the actions of this stage's code, in order
      return box(TL.ui.aug(id, 'lg'), TL.data.name(a), '', TL.data.desc(a)) + (c ? `<ol class="cheat ${c.done ? 'ok' : ''}">${c.steps.map(x => `<li class="ck-${x.k} ${x.done ? 'done' : x.next ? 'next' : ''}">${x.name}</li>`).join('')}</ol><div class="cheat-pay">${c.done ? '완료 · 다음 스테이지에 새 코드' : '보상: ' + esc(c.pay)}</div>` : '');
    },
    ability: (id, el) => { const c = TL.data.champ(id), a = c?.ability; return a && `<div class="ab-top"><img src="${TL.img.ability(id) || ''}" alt="" onerror="this.remove()"><b>${esc(TL.data.ko() ? a.nameKo || a.name : a.name)}</b></div><div class="ab-d">${TL.data.ko() && a.markKo ? told(c, el) : esc(TL.data.ko() ? a.descKo || a.desc : a.desc)}</div>`; },
    champ: id => { const c = TL.data.champ(id), a = c?.ability || {}; return c && box(TL.ui.champ(c, 'lg'), TL.data.name(c), c.cost + '코스트 · ' + c.traits.map(TL.data.tn).join(' · '), (TL.data.ko() ? a.descKo || a.desc : a.desc) || ''); },
  };
  let tip = null, cur = null;
  const hide = () => { cur = null; tip?.classList.add('hide'); };
  // The description stands beside the window of augments, level with its row; the page may have been drawn again below the pointer
  const beside = () => { const w = cur.closest('.aug-win').getBoundingClientRect(), b = cur.getBoundingClientRect(); tip.style.left = Math.min(w.right + 3, innerWidth - tip.offsetWidth - 6) + 'px'; tip.style.top = Math.max(6, Math.min(b.top, innerHeight - tip.offsetHeight - 6)) + 'px'; };
  const again = () => { if (!cur || cur.isConnected) return; const el = document.querySelector(`.aug-win [data-tip="${cur.dataset.tip}"]`); if (!el) return hide(); const [k, id] = el.dataset.tip.split(':'); cur = el; tip.innerHTML = KIND[k](id); beside(); };
  /* The ability's window has a place of its own: over the shop whatever card is under the pointer, beside the panel of a unit */
  const fixed = () => { const ig = cur.closest('.ig'), uc = cur.closest('.uc'); if (!ig || !tip.classList.contains('ab-tip')) return false; const g = parseFloat(getComputedStyle(ig).getPropertyValue(uc ? '--g' : '--u')) || .75, r = ig.getBoundingClientRect(); tip.style.setProperty('--ab', g);
    if (uc) { const b = uc.getBoundingClientRect(), a = cur.getBoundingClientRect(); tip.style.left = Math.max(6, b.left - tip.offsetWidth - 12 * g) + 'px'; tip.style.top = Math.max(6, Math.min(a.top, innerHeight - tip.offsetHeight - 6)) + 'px'; }
    else { const shop = cur.closest('.ig-shop,#sShopPanel')?.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(r.left + r.width / 2 - 330 * g, innerWidth - tip.offsetWidth - 6)) + 'px'; tip.style.top = Math.max(6, (shop ? shop.top : r.bottom) - tip.offsetHeight - 2 * g) + 'px'; } return true; };
  const place = e => { if (fixed()) return; const w = tip.offsetWidth, h = tip.offsetHeight; let l = e.clientX + 16, t = e.clientY + 16; if (l + w > innerWidth - 6) l = Math.max(6, e.clientX - w - 16); if (t + h > innerHeight - 6) t = Math.max(6, innerHeight - h - 6); tip.style.left = l + 'px'; tip.style.top = t + 'px'; };
  document.addEventListener('mouseover', e => {
    const el = e.target.closest?.('[data-tip]'); if (!el || e.target.closest('[data-iid],[data-item]')) return cur && hide(); if (el === cur) return;
    const [k, ...id] = el.dataset.tip.split(':'), html = KIND[k]?.(id.join(':'), el); if (!html) return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'it-tip'; document.body.append(tip); } cur = el; tip.innerHTML = html; tip.classList.toggle('ab-tip', k === 'ability'); tip.classList.remove('hide'); el.closest('.aug-win') ? beside() : place(e);
  });
  document.addEventListener('mousemove', e => { if (cur) !cur.isConnected ? hide() : cur.closest('.aug-win') || place(e); });
  document.addEventListener('pointerdown', e => e.target.closest?.('.aug-win') || hide(), true); addEventListener('blur', hide);

  TL.hud = { best: role => BEST[role], refreshTip: again, unitCard, updateCard, elimination, top4, ART: [...Object.values(ATLAS).map(a => a[0]), `${CD}game/ko_kr/assets/ux/tft/${TOP4}top4title/en_us/top4title.png`, `${UX}${TOP4}top4_evergreen_nameplate.png`] };
})(window.TL);
