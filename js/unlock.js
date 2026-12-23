/* TFT Lab — champion unlock card. Shape after the Set 19 client; every cost has its own colours, gem and amount of effects. */
'use strict';
(function (TL) {
  // line: outline gradient · glow · dark: plate · rim: gem mount · echo: tilted outlines behind the card · sparks · rays
  const LOOK = {
    1: { line: ['#f1f5f8', '#8fa0ae', '#dde5ea'], glow: '#a9bac8', dark: ['#3d4a57', '#18202a'], rim: ['#e6edf0', '#7f8d96'], gem: ['#cfd8de', '#8a98a3'], echo: 0, sparks: 5 },
    2: { line: ['#d4ffe2', '#2fc873', '#8dffb8'], glow: '#35e083', dark: ['#1b6b45', '#07261c'], rim: ['#eef4f6', '#83929b'], gem: ['#a6ffc4', '#2cc968'], echo: 1, sparks: 8 },
    3: { line: ['#d3f6ff', '#2b9bff', '#7be4ff'], glow: '#38b6ff', dark: ['#24489c', '#0a1440'], rim: ['#eef4f6', '#83929b'], gem: ['#b9f8ff', '#12b9d6'], echo: 1, sparks: 12 },
    4: { line: ['#ffd9ff', '#c93bff', '#ff8df1'], glow: '#d84bff', dark: ['#741c8f', '#260a3b'], rim: ['#ffe9ab', '#a8702a'], gem: ['#ffc0ff', '#d30fe6'], echo: 2, sparks: 16, rays: 1 },
    5: { line: ['#fff6cd', '#ffa928', '#ffe27a'], glow: '#ffb52e', dark: ['#a35d0c', '#381a05'], rim: ['#fff0b8', '#b0762a'], gem: ['#ffe0a0', '#f07c0a'], echo: 2, sparks: 22, rays: 1, wings: 1 },
    7: { line: ['#7ff3ff', '#a77bff', '#ff8df0', '#8dffd2'], glow: '#a98bff', dark: ['#4a2a86', '#160f38'], rim: ['#fff0b8', '#b0762a'], gem: ['#ffffff', '#a9c8dc'], echo: 3, sparks: 30, rays: 1, wings: 1, prism: 1 },
  };
  const CARD = 'M118 168 L446 76 L520 160 L648 188 L648 884 Q520 938 383 984 Q246 938 118 884 Z';
  const ECHO = [['M106 146 L450 48 L545 158 L692 322 L650 650 L642 884 L383 1000 L112 884 Z', '#8dffd2'], ['M86 126 L454 30 L560 152 L700 330 L655 610 L383 1010 L112 860 Z', ''], ['M66 116 L456 12 L572 150 L704 326 L640 600 L120 700 Z', '#ff4fe6']];
  const poly = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n + turn) * 2 * Math.PI - Math.PI / 2; return [(r * Math.cos(a)).toFixed(1), (r * Math.sin(a)).toFixed(1)]; });
  const facets = pts => pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return `<path d="M0 0L${p}L${q}Z" fill="${i % 2 ? '#fff' : '#000'}" opacity="${[0.30, 0.10, 0.16, 0.22, 0.06, 0.2][i % 6]}"/>`; }).join('');
  function gem(cost, L, R = 'ulR', G = 'ulG') { // same gem shapes as the shop card of that cost
    if (cost === 1) return `<g class="ul-gem"><path d="M-46 -14L0 -34L46 -14L0 34Z" fill="url(#${R})" stroke="#10181d" stroke-width="5"/><path d="M-20 -7L0 -16L20 -7L0 14Z" fill="#26313a"/></g>`;
    const shape = cost === 2 ? null : cost === 5 ? poly(10, 36).map((p, i) => i % 2 ? p.map(v => (v * 0.5).toFixed(1)) : p) : poly(cost === 3 ? 3 : cost === 4 ? 5 : 6, 32), mount = cost === 2 ? null : poly(cost === 3 ? 3 : cost === 4 ? 5 : 6, cost === 3 ? 62 : 48);
    const y = cost === 3 ? 8 : 0;
    const wing = L.wings ? 'M-40 -22L-108 -44L-150 -42L-128 -14L-92 -6L-84 12L-44 26Z' : 'M-38 -14L-104 -36L-126 -34L-92 -2L-40 14Z';
    return `<g class="ul-gem"><path d="${wing}" fill="url(#${R})" stroke="#120f16" stroke-width="5"/><path d="${wing}" transform="scale(-1 1)" fill="url(#${R})" stroke="#120f16" stroke-width="5"/><g transform="translate(0 ${y})">
      ${shape ? `<path d="M${mount.join('L')}Z" fill="url(#${R})" stroke="#120f16" stroke-width="6" stroke-linejoin="round"/><path d="M${shape.join('L')}Z" fill="url(#${G})" stroke="#120f16" stroke-width="5" stroke-linejoin="round"/>${facets(shape)}` : `<circle r="46" fill="url(#${R})" stroke="#120f16" stroke-width="6"/><circle r="29" fill="url(#${G})" stroke="#120f16" stroke-width="5"/><ellipse cx="-8" cy="-11" rx="11" ry="7" fill="#fff" opacity=".7"/>`}
    </g></g>`;
  }
  const stops = c => c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${x}"/>`).join('');
  const gemSVG = cost => { // small one for the top edge of a shop card
    const L = LOOK[cost]; if (!L || cost === 1) return '';
    const id = 'gm' + cost;
    return `<svg class="cd-gem" viewBox="-152 -26 304 90" aria-hidden="true"><defs><linearGradient id="${id}R" x1="0" y1="0" x2="0" y2="1">${stops(L.rim)}</linearGradient><linearGradient id="${id}G" x1="0" y1="0" x2="1" y2="1">${stops(L.prism ? ['#ffd6f6', '#bff6ff', '#e6ffd9'] : L.gem)}</linearGradient></defs>${gem(cost, L, id + 'R', id + 'G')}</svg>`;
  };
  const FOCUS = {}; // where the figure stands in the picture, if not at the usual two thirds
  function card(c) {
    const cost = LOOK[c.cost] ? c.cost : 1, L = LOOK[cost], el = document.createElement('div');
    el.className = 'tft-unlock-card' + (L.prism ? ' prism' : ''); el.dataset.cost = String(c.cost || 0); el.style.setProperty('--glow', L.glow);
    const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(0);
    el.innerHTML = `${L.rays ? '<span class="ul-rays"></span>' : ''}<svg viewBox="40 0 690 1072" aria-hidden="true">
      <defs><linearGradient id="ulL" x1="0" y1="0" x2="1" y2="1">${stops(L.line)}${L.prism ? '<animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="5s" repeatCount="indefinite"/>' : ''}</linearGradient>
        <linearGradient id="ulD" x1="0" y1="0" x2="0" y2="1">${stops(L.dark)}</linearGradient><linearGradient id="ulR" x1="0" y1="0" x2="0" y2="1">${stops(L.rim)}</linearGradient><linearGradient id="ulG" x1="0" y1="0" x2="1" y2="1">${L.prism ? stops(['#ffd6f6', '#bff6ff', '#e6ffd9', '#d6ccff']) : stops(L.gem)}</linearGradient>
        <linearGradient id="ulF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.dark[0]}" stop-opacity="0"/><stop offset="1" stop-color="${L.dark[0]}"/></linearGradient>
        <radialGradient id="ulB" cx=".5" cy="1" r=".62"><stop offset="0" stop-color="${L.glow}" stop-opacity=".75"/><stop offset="1" stop-color="${L.glow}" stop-opacity="0"/></radialGradient>
        <linearGradient id="ulS"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="ulH" x1="0" y1="0" x2="1" y2="1">${stops(['#ff5fd8', '#6f8bff', '#4ff2e0', '#b6ff7a', '#ff9be6'])}</linearGradient>
        <pattern id="ulP" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2.2" fill="#fff"/></pattern><clipPath id="ulC"><path d="${CARD}"/></clipPath></defs>
      ${ECHO.slice(0, L.echo).map(([d, col], i) => `<path class="ul-echo" style="--i:${i}" d="${d}" fill="none" stroke="${L.prism && col ? col : 'url(#ulL)'}" stroke-width="${10 - i}" stroke-linejoin="round"/>`).reverse().join('')}
      <g clip-path="url(#ulC)"><rect x="100" y="60" width="570" height="940" fill="url(#ulD)"/><image class="ul-pic" x="100" y="70" width="570" height="630" preserveAspectRatio="xMidYMid slice"/>
        ${L.prism ? '<rect class="ul-holo" x="100" y="60" width="570" height="940" fill="url(#ulH)"/>' : ''}<rect x="100" y="560" width="570" height="142" fill="url(#ulF)"/><rect x="100" y="700" width="570" height="300" fill="url(#ulD)"/><rect x="100" y="700" width="570" height="300" fill="url(#ulB)"/><rect x="100" y="800" width="570" height="200" fill="url(#ulP)" opacity="${cost > 3 ? 0.16 : 0.08}"/>
        <rect x="118" y="694" width="530" height="8" fill="url(#ulL)"/><path class="ul-sheen" d="M-160 0H40L-60 1072H-260Z" fill="url(#ulS)"/></g>
      <path d="${CARD}" fill="none" stroke="#0c0a18" stroke-width="20" stroke-linejoin="round" opacity=".55"/><path class="ul-line" d="${CARD}" fill="none" stroke="url(#ulL)" stroke-width="12" stroke-linejoin="round"/>
      <g transform="translate(383 698)"><circle r="42" fill="${L.dark[1]}" stroke="url(#ulL)" stroke-width="7"/><path d="M-14 -2H14V9Q14 21 0 21Q-14 21 -14 9Z" fill="#f4f1ff"/><path class="ul-shackle" d="M8 -2V-12A9 9 0 0 1 26 -12V-6" fill="none" stroke="#f4f1ff" stroke-width="6" stroke-linecap="round"/><circle cy="8" r="4" fill="${L.dark[1]}"/></g>
      <g transform="translate(383 1000)">${gem(cost, L)}</g></svg>
      <div class="tft-unlock-label">${TL.data.ko() ? '해금했습니다!' : 'Unlocked!'}</div><div class="tft-unlock-name${TL.data.name(c).length > 6 ? ' long' : ''}">${TL.esc(TL.data.name(c))}</div>
      ${Array.from({ length: L.sparks }, (_, i) => `<i class="ul-spark" style="left:${rnd(4, 96)}%;top:${rnd(45, 98)}%;--y:${rnd(-190, -50)}%;--s:${(0.5 + Math.random()).toFixed(2)};animation-delay:${rnd(150, 1500)}ms${L.prism ? ';color:' + ['#ff9cf0', '#8ff6ff', '#d4ffae', '#fff'][i % 4] : ''}"></i>`).join('')}`;
    const pic = el.querySelector('.ul-pic'), wide = TL.img.champSplash(c.id), square = TL.img.champ(c.id);
    const show = (src, next) => { if (!src) return next?.(); const im = new Image(); im.onerror = () => next?.(); im.onload = () => { // whole height of the picture, figure in the middle
      const h = 630, w = h * im.naturalWidth / im.naturalHeight, x = Math.min(100, Math.max(670 - w, 383 - w * (FOCUS[c.id] ?? 0.68)));
      if (w > h * 1.2) { pic.setAttribute('width', w); pic.setAttribute('x', x); } pic.setAttribute('href', src); }; im.src = src; };
    show(wide, () => show(square));
    return el;
  }
  const queue = []; let showing = false;
  function next() {
    const c = queue.shift(); showing = !!c; if (!c) return;
    const o = document.createElement('div'); o.className = 'tft-unlock-overlay'; o.setAttribute('role', 'status'); o.setAttribute('aria-live', 'polite');
    o.append(card(c)); document.body.appendChild(o);
    setTimeout(() => { o.classList.add('is-out'); setTimeout(() => { o.remove(); next(); }, 400); }, 2500);
  }
  TL.unlockCard = { card, gemSVG, show(champOrId) { const c = TL.data.champ(typeof champOrId === 'string' ? champOrId : champOrId?.id); if (!c) return; queue.push(c); if (!showing) next(); } };
})(window.TL);
