/* Fewer keys for the same movement (tools/pack_models.mjs, tools/pack_rigs.mjs) */
export const rows = a => { const out = [], n = a.getCount(); for (let i = 0; i < n; i++) out.push(a.getElement(i, [])); return out; };
export const near = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t);
export const lerp = (a, b, k, quat) => { const s = quat && a.reduce((x, v, i) => x + v * b[i], 0) < 0 ? -1 : 1, r = a.map((v, i) => v + (s * b[i] - v) * k); if (!quat) return r; const l = Math.hypot(...r) || 1; return r.map(v => v / l); };
export function thin(t, v, tol, quat) { // greedy: the longest stretch whose inner keys all lie on the line
  const T = [t[0]], V = [v[0]]; let from = 0;
  for (let i = 2; i <= t.length; i++) {
    let ok = i < t.length;
    for (let k = from + 1; ok && k < i; k++) { const p = lerp(v[from], v[i], (t[k] - t[from]) / (t[i] - t[from]), quat); const q = quat && p.reduce((x, y, n) => x + y * v[k][n], 0) < 0 ? p.map(x => -x) : p; ok = near(q, v[k], tol); }
    if (!ok) { from = i - 1; T.push(t[from]); V.push(v[from]); }
  }
  return [T, V];
}
