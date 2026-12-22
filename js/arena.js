/* TFT Lab — battle floor painted from the game's own Default Arena texture (loaded from CommunityDragon, not stored here).
   CommunityDragon does not publish the arena geometry (.mapgeo), so floor and stone border are laid out from the texture atlas. */
'use strict';
(function (TL) {
  const SRC = 'https://raw.communitydragon.org/latest/game/assets/maps/kitpieces/tft/textures/default/tft_battlefield_center.png';
  const W = 900, H = 768, B = 66; // board and border size; matches .ar-floor in app.css
  let painted = null;
  function load() {
    return new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('arena texture')); i.src = SRC; });
  }
  function compose(img) {
    const c = document.createElement('canvas'); c.width = W + 2 * B; c.height = H + 2 * B; const g = c.getContext('2d');
    const k = img.width / 1000; // atlas coordinates below are per mille
    const part = (sx, sy, sw, sh, x, y, w, h) => g.drawImage(img, sx * k, sy * k, sw * k, sh * k, x, y, w, h);
    g.imageSmoothingQuality = 'high';
    // The arena is symmetric: one grass-and-stone quarter, mirrored. The border is one rail with a corner ornament, mirrored too.
    for (const [mx, my] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      g.save(); g.translate(c.width / 2, c.height / 2); g.scale(mx, my);
      part(400, 288, 350, 290, 0, 0, W / 2 + 4, H / 2 + 4);
      // One rail that ends in the corner ornament, cut along the diagonal; its transposed copy makes the other side.
      for (const [hw, hh, flip] of [[W / 2, H / 2, false], [H / 2, W / 2, true]]) {
        g.save(); if (flip) g.transform(0, 1, 1, 0, 0, 0);
        g.beginPath(); g.moveTo(hw, 0); g.lineTo(hw, hh); g.lineTo(hw + B, hh + B); g.lineTo(hw + B, 0); g.closePath(); g.clip();
        const len = Math.min(888, (hh + B) / (B / 123));
        part(862, 908 - len, 123, len, hw, -1, B, hh + B + 1); // long side: stretched by under 10 %
        g.restore();
      }
      g.restore();
    }
    // Game materials show this texture at double brightness; adding it to itself does the same.
    g.globalCompositeOperation = 'lighter'; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-over';
    return new Promise((ok, no) => c.toBlob(b => b ? ok(URL.createObjectURL(b)) : no(new Error('arena canvas')), 'image/webp', 0.9));
  }
  TL.arena = {
    // Adds the floor under the hexes once it is ready; offline or blocked → the plain board stays.
    paint(field) {
      painted ||= load().then(compose).catch(e => { painted = null; throw e; });
      painted.then(url => {
        const d = document.createElement('div'); d.className = 'ar-floor'; d.style.backgroundImage = `url("${url}")`;
        field.prepend(d); field.classList.add('hasfloor');
      }, () => {});
    },
  };
})(window.TL);
