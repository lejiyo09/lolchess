/* TFT Lab — unit info card, elimination window, "top 4" scene and the small HUD tooltips.
   Boxes and texture areas are the client's own (CommunityDragon: gameplay.tftunitinfo, tft_elimination, evergreen/top4), in its
   1600×1200 HUD units; textures load from CommunityDragon. Timing and arrangement follow a Set 19 game (video supplied by the owner). */
'use strict';
(function (TL) {
  const CD = 'https://raw.communitydragon.org/latest/', UX = CD + 'game/assets/ux/tft/', TOP4 = 'mograph/sets/evergreen/top4/';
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
    const st = c.stats || {}, s = { adp: 0, ap: 100, armor: st.armor || 0, mr: st.mr || 0, hp: 0, asp: 0, crit: 25, vamp: 0, amp: 0, dr: 0 };
    (u.items || []).forEach(id => (TL.data.item(id)?.stats || '').split(/,\s*/).forEach(p => { const m = p.match(/^(.*?)\s*([+-]?[\d.]+)%?$/), k = m && FROM[m[1]]; if (k) s[k] += +m[2]; }));
    s.maxHp = Math.round((st.hp || 0) * (TL.battle.STAR_HP[u.star] || 1) + s.hp); s.ad = Math.round((st.ad || 0) * (TL.battle.STAR_AD?.[u.star] || 1) * (1 + s.adp / 100)); s.as = ((st.as || 0) * (1 + s.asp / 100)).toFixed(2);
    return s;
  }
  const cell = (atlas, uv, x, y, inner, attrs = '') => `<span class="uc-cell" ${attrs} style="${at(x - X, y - Y, 64, 64)}">${inner}${pic(atlas, uv, 0, 0, 64, 64)}</span>`;
  function unitCard(u, { sell = '', button = '' } = {}) {
    const c = TL.data.champ(u.champ), n = numbers(c, u), star = u.star || 1, art = TL.img.champSplash(c.id) || TL.img.champ(c.id), range = c.stats?.range || 1, a = c.ability || {};
    const flag = [144, 176, 208, 240, 272][Math.min(c.cost, 5) - 1], S = { 1: [266, 336, 306, 362], 2: [308, 336, 370, 362], 3: [372, 336, 452, 362], 4: [266, 364, 362, 390] }[star], sw = S[2] - S[0];
    const row = range >= 3 ? [337, 46, 383, 69] : [289, 46, 335, 69];
    return `<div class="uc" data-wear="${c.id}" data-star="${star}">${pic('unit', [2, 34, 253, 44], 0, 32, 251, 716)}${pic('unit', [2, 2, 253, 34], 0, 0, 251, 32)}${pic('unit', [2, 44, 253, 76], 0, 748, 251, 32)}
      <span class="uc-art" style="${at(11, 34, 240, 142)}">${art ? `<img src="${art}" alt="" draggable="false">` : ''}</span>${pic('unit', S, 151 - sw / 2 - 20, 8, sw, 26)}
      ${c.traits.slice(0, 4).map((t, i) => { const src = TL.img.traitByName(t); return `<span class="uc-tr" style="${at(21, 46 + i * 32, 170, 24)}">${src ? `<img src="${src}" alt="">` : '<b></b>'}${esc(TL.data.tn(t))}</span>`; }).join('')}
      ${pic('unit', [266, flag, 506, flag + 30], 11, 176, 240, 30)}
      ${text('uc-name', 21, 175, 170, 31, esc(TL.data.name(c)))}${text('uc-cost', 214, 181, 36, 20, c.cost)}
      ${pic('bar', [269, 163, 354, 174], 11, 208, 240, 20)}${pic('bar', [269, 175, 354, 186], 11, 208, 240, 20)}${text('uc-bar', 27, 208, 208, 20, `${n.maxHp} / ${n.maxHp}`)}
      ${pic('bar', [269, 163, 354, 174], 11, 230, 240, 20)}${a.manaCost ? pic('bar', [269, 187, 354, 198], 11, 230, 240, 20, `;clip-path:inset(0 ${100 - (a.manaStart || 0) / a.manaCost * 100}% 0 0)`) : ''}${text('uc-bar', 27, 230, 208, 20, a.manaCost ? `${a.manaStart || 0} / ${a.manaCost}` : '')}
      ${cell('unit', [2, 78, 66, 142], 1376, 444, `<img src="${TL.img.champIcon(c.id) || ''}" alt="" onerror="this.remove()">`, `data-tip="ability:${c.id}"`)}
      ${cell('unit', [2, 144, 66, 208], 1448, 444, pic('unit', row, 9, 11, 46, 23) + text('uc-small', 4, 41, 56, 18, range >= 3 ? '뒷줄' : '앞줄'))}
      ${cell('unit', [2, 144, 66, 208], 1520, 444, pic('icon', [72, 72, 96, 96], 20, 11, 24, 24) + text('uc-small', 4, 41, 56, 18, range))}
      ${pic('unit', [2, 400, 210, 402], 27, 346, 208, 2)}
      ${[0, 1, 2].map(k => { const it = u.items?.[k]; return cell('unit', it ? [2, 78, 66, 142] : [266, 78, 330, 142], 1376 + k * 72, 542, it ? TL.ui.item(it) : ''); }).join('')}
      <span class="uc-role" style="${at(27, 444, 208, 36)};${skin('unit', [2, 210, 210, 246], 208, 36)}">${TL.ui.roleIcon(c)}${esc(c.roleKo || c.role || '')}</span>
      ${pic('unit', [2, 400, 210, 402], 27, 496, 208, 2)}${button ? `<button type="button" class="uc-btn" id="sBand" style="${at(27, 514, 208, 36)};${skin('unit', [2, 210, 210, 246], 208, 36)}">${button}</button>${pic('unit', [2, 400, 210, 402], 27, 566, 208, 2)}` : ''}
      ${STATS.map(([k, uv, x, y, ko]) => `<span class="uc-st" title="${ko}" style="${at(x - X - 11, y - Y - 7, 42, 54)}">${uv ? pic('icon', uv, 11, 7, 20, 20) : `<i style="${at(11, 7, 20, 20)};background:url(${CD}plugins/rcp-be-lol-game-data/global/default/assets/ux/fonts/texticons/tft/statbaseattack.png) 0 0/100% 100%"></i>`}${text('uc-small', 0, 35, 42, 18, /adp|crit|vamp|amp|dr/.test(k) ? Math.round(n[k]) + '%' : n[k])}</span>`).join('')}
      ${sell ? `<button type="button" class="uc-sell" id="sSell" title="E" style="${at(42, 711, 180, 50)};${skin('elim', [9, 12, 336, 101], 180, 50)}">${sell}</button>` : ''}</div>`;
  }

  /* ---------- elimination window ---------- */
  function elimination(place) {
    const [x, y] = [486, 348], b = (id, ko, py, uv) => `<button type="button" id="${id}" style="${at(678 - x, py - y, 259, 70)};${skin('elim', uv, 259, 70)}">${ko}</button>`;
    return `<div class="el">${pic('elim', [47, 1408, 687, 1664], 0, 0, 640, 256)}${pic('elim', [48, 1677, 688, 1932], -2, 14, 637, 241)}
      ${text('el-t', 675 - x, 416 - y, 261, 40, '최종 순위')}${text('el-r', 473 - x, 451 - y, 670, 60, `${place}위`)}${b('sLeave', '나가기', 606, [9, 12, 336, 101])}${b('sWatch', '관전하기', 694, [688, 319, 1015, 408])}</div>`;
  }

  /* ---------- "top 4": four rocks rise into the night sky, once per game ---------- */
  let show4 = null;
  function top4(root, players, done) {
    if (show4 || !root) return; const V = TL.arena.stage(), el = document.createElement('div'), pc = (v, of) => (v / of * 100).toFixed(3) + '%'; el.className = 't4';
    // Centre, top surface and width of the rocks on the 1920×1080 screen; plates sit a little further apart
    const R = [[428, 800, 289], [764, 800, 278], [1116, 800, 291], [1474, 800, 317]], N = [388, 762, 1142, 1520], from = Math.floor((4 - players.length) / 2);
    el.innerHTML = `<div class="ig-stage t4-in"><img class="t4-sky" src="assets/arenas/top4-sky.webp" alt="" onerror="this.remove()"><img class="t4-title" src="${CD}game/ko_kr/assets/ux/tft/${TOP4}top4title/en_us/top4title.png" alt="상위 4위">
      <div class="t4-rocks ar-field">${players.map((p, i) => { const [x, y, w] = R[i + from], h = w * 583 / 689, d = `animation-delay:${.75 + i * .1}s`; return `<span class="t4-r" style="left:${pc(x - w / 2, 1920)};top:${pc(y - h * .3, 1080)};width:${pc(w, 1920)};${d}"><img src="assets/ui/top4-rock.webp" alt=""></span><span class="t4-p" data-i="${i}" style="left:${pc(x, 1920)};top:${pc(y, 1080)};animation-delay:${1.05 + i * .12}s"><img src="${p.pic || TL.img.tactician('1') || ''}" alt=""></span><span class="t4-n" style="left:${pc(N[i + from], 1920)};${d};background-image:url(${UX}${TOP4}top4_evergreen_nameplate.png)">${esc(p.name)}</span>`; }).join('')}</div></div>`;
    root.append(el);
    const field = el.querySelector('.t4-rocks'), d3 = TL.battle3d.attach(field, V, null, {}, null), drop = setTimeout(() => d3.statics(players.map((p, i) => ({ id: 't4' + i, tactician: true, star: 1, side: 'E', tall: 1.35, at: V.ground(R[i + from][0], R[i + from][1]), node: field.querySelector(`[data-i="${i}"]`) }))), 1150);
    const end = () => { if (!show4) return; clearTimeout(drop); clearTimeout(show4); show4 = null; d3.stop(); el.remove(); done?.(); };
    show4 = setTimeout(end, 4600); el.onclick = end;
  }

  /* ---------- tooltips: data-tip="kind:id" (items and traits have their own in js/core.js) ---------- */
  const box = (icon, name, sub, body) => `<div class="it-h">${icon}<div><div class="it-n">${esc(name)}</div>${sub ? `<div class="it-t">${esc(sub)}</div>` : ''}</div></div>${body ? `<div class="it-d">${esc(body)}</div>` : ''}`;
  const KIND = {
    aug: id => { const a = TL.data.aug(id); return a && box(TL.ui.aug(id, 'lg'), TL.data.name(a), '', TL.data.desc(a)); },
    ability: id => { const a = TL.data.champ(id)?.ability; return a && box('', TL.data.ko() ? a.nameKo || a.name : a.name, a.manaCost ? `마나 ${a.manaStart || 0} / ${a.manaCost}` : '', TL.data.ko() ? a.descKo || a.desc : a.desc); },
    champ: id => { const c = TL.data.champ(id), a = c?.ability || {}; return c && box(TL.ui.champ(c, 'lg'), TL.data.name(c), c.cost + '코스트 · ' + c.traits.map(TL.data.tn).join(' · '), (TL.data.ko() ? a.descKo || a.desc : a.desc) || ''); },
  };
  let tip = null, cur = null;
  const hide = () => { cur = null; tip?.classList.add('hide'); };
  const place = e => { const w = tip.offsetWidth, h = tip.offsetHeight; let l = e.clientX + 16, t = e.clientY + 16; if (l + w > innerWidth - 6) l = Math.max(6, e.clientX - w - 16); if (t + h > innerHeight - 6) t = Math.max(6, innerHeight - h - 6); tip.style.left = l + 'px'; tip.style.top = t + 'px'; };
  document.addEventListener('mouseover', e => {
    const el = e.target.closest?.('[data-tip]'); if (!el || e.target.closest('[data-iid],[data-item]')) return cur && hide(); if (el === cur) return;
    const [k, ...id] = el.dataset.tip.split(':'), html = KIND[k]?.(id.join(':')); if (!html) return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'it-tip'; document.body.append(tip); } cur = el; tip.innerHTML = html; tip.classList.remove('hide'); place(e);
  });
  document.addEventListener('mousemove', e => { if (cur) cur.isConnected ? place(e) : hide(); });
  document.addEventListener('pointerdown', hide, true); addEventListener('blur', hide);

  TL.hud = { unitCard, elimination, top4, ART: [...Object.values(ATLAS).map(a => a[0]), `${CD}game/ko_kr/assets/ux/tft/${TOP4}top4title/en_us/top4title.png`, `${UX}${TOP4}top4_evergreen_nameplate.png`] };
})(window.TL);
