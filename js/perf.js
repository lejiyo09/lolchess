/* TFT Lab — measurements on the player's own device, shown only when the address ends in ?perf: graphics chip, frames per second, and the longest pauses with the moment they came at. */
'use strict';
(function (TL) {
  if (!/[?&]perf\b/.test(location.search)) return;
  const box = document.createElement('pre'); box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;margin:0;padding:8px 10px;background:#000c;color:#9f9;font:12px/1.4 monospace;pointer-events:none;white-space:pre-wrap;max-width:46vw';
  let last = performance.now(), n = 0, since = last, fps = 0, mark = '', at = 0; const long = [], by = {};
  const where = () => { const s = TL.state?.sim; return TL.current === 'sim' && s ? `${s.stage}-${s.round} ${s.phase}` : TL.current || ''; };
  let shown = 0; // 3D pictures up to the last count
  const tick = now => {
    const w = where(), d = now - last; last = now; n++; if (w !== mark) { mark = w; at = now; }
    const k = w.split(' ').pop(), b = by[k] ||= { n: 0, ms: 0, slow: 0 }; if (d < 2000) { b.n++; b.ms += d; if (d > 50) b.slow++; }
    if (d > 90 && d < 20000 && !document.hidden) { long.push([Math.round(d), w, ((now - at) / 1000).toFixed(1)]); long.sort((a, z) => z[0] - a[0]); long.length = Math.min(long.length, 8); }
    if (now - since > 1000) { const drawn = shown; shown = window.TFT_BATTLE_STATE?.().frame || 0;
      fps = n * 1000 / (now - since); n = 0; since = now; const g = window.TFT_BATTLE_STATE?.() || {};
      box.textContent = `${TL.APP_VERSION}  ${fps.toFixed(0)} fps  ${innerWidth}x${innerHeight} @${devicePixelRatio}  cpu ${navigator.hardwareConcurrency}  ram ${navigator.deviceMemory || '?'}\n${g.chip || 'no 3D yet'}${g.soft ? '  [NO GRAPHICS ACCELERATION]' : ''}\n3D ${g.dots || '-'}  step ${g.quality ?? '-'}  tri ${g.triangles ?? '-'}  calls ${g.calls ?? '-'}  drawn ${g.frame >= drawn ? g.frame - drawn : '-'}/s\n`
        + Object.entries(by).map(([k, v]) => `${k}: ${(v.n * 1000 / v.ms).toFixed(0)} fps, ${(v.slow / v.n * 100).toFixed(0)}% over 50 ms`).join('\n') + '\npauses: ' + (long.map(l => `${l[0]}ms (${l[1]} +${l[2]}s)`).join(', ') || '-');
    }
    requestAnimationFrame(tick);
  };
  addEventListener('load', () => { document.body.append(box); requestAnimationFrame(tick); });
})(window.TL);
