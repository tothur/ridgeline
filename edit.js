'use strict';
// Changing a recording afterwards: a new start, a new end, and a way added after it. The recording itself stays with the ride
// (raw.src), so every change can be taken back. raw.ed keeps what was done: a and b in seconds of the original, wp the tapped points,
// k the index of the first added point. Added points are estimates and never count for records.
const Edit = (() => {
  const K = ['t', 'la', 'lo', 'e', 'h', 'p', 'c', 'tp'], R = { t: 1e3, la: 1e7, lo: 1e7, e: 100, h: 1, p: 1, c: 1, tp: 10 };
  // the untouched recording as plain numbers
  function base(raw) { const s = raw.src || raw, o = { t0: s.t0 }; for (const k of K) if (s[k]) o[k] = Array.from(s[k], v => v == null || !Number.isFinite(v) ? (k === 'tp' ? NaN : 0) : Math.round(v * R[k]) / R[k]); return o; }
  const from = (t, v) => { let a = 0, b = t.length - 1; while (a < b) { const m = a + b >> 1; if (t[m] < v) a = m + 1; else b = m; } return a; };
  // e: {a, b, wp, add: {t, la, lo, e}}, add.t counted from the new end
  function make(raw, e) {
    const s = base(raw), n = s.t.length, i0 = from(s.t, e.a), i1 = Math.max(i0 + 1, e.b >= s.t[n - 1] ? n - 1 : from(s.t, e.b + .001) - 1), o = {}, whole = i0 === 0 && i1 === n - 1 && !e.add?.t.length;
    for (const k in raw) if (!K.includes(k) && !['src', 'ed', 'sum', 'km', 't0'].includes(k)) o[k] = raw[k];
    if (whole) { o.t0 = s.t0; for (const k of K) if (s[k]) o[k] = s[k]; delete o.wx; if (raw.ed?.k) o.osm = null; return o; }
    const z = s.t[i0]; o.t0 = s.t0 + Math.round(z * 1000); for (const k of K) if (s[k]) o[k] = s[k].slice(i0, i1 + 1); o.t = o.t.map(v => Math.round((v - z) * 1e3) / 1e3);
    o.ed = { r: 2, t0: s.t0, n, a: e.a, b: e.b, m: Date.now() }; const A = e.add; if (A?.t.length) { const end = o.t[o.t.length - 1], m = A.t.length; o.ed.k = o.t.length; o.ed.wp = e.wp; o.ed.km = Math.round(A.km || 0); o.ed.car = Math.round(A.car || 0); o.ed.up = A.up; for (let i = 0; i < m; i++) { o.t.push(Math.round((end + A.t[i]) * 1e3) / 1e3); o.la.push(A.la[i]); o.lo.push(A.lo[i]); o.e.push(A.e[i]); } for (const k of ['h', 'p', 'c', 'tp']) if (o[k]) for (let i = 0; i < m; i++) o[k].push(k === 'tp' ? NaN : 0); }
    if (A?.t.length || raw.ed?.k || Math.abs(o.t0 - raw.t0) > 6e5) delete o.wx; if (A?.t.length || raw.ed?.k) o.osm = null; o.src = s; return o; }
  // the added way with times: runs at the rider's own average, lifts at the speed of the day's lifts, two minutes to get on one
  // L: [[x, z, on a lift]...], h(x, z) height of the ground, own: {run, lift} in m/s, e0 height where the recording ends
  function time(L, h, own, e0, step = 1) {
    const M = Plan.measure(L, h, 'snow'), n = M.n; if (n < 2) return null; let d = 0, s = 0; for (let i = 1; i < n; i++) if (!M.P[i][2]) { d += M.D[i] - M.D[i - 1]; s += M.t[i] - M.t[i - 1]; }
    const f = own.run && s ? Math.min(1.8, Math.max(.55, own.run / (d / s))) : 1, v = Math.min(12, Math.max(2, own.lift || 4.6)), T = [0], off = Number.isFinite(e0) ? e0 - M.y[0] : 0; let lifts = 0, km = 0, car = 0;
    const X = [[0, 0]]; for (let i = 1; i < n; i++) { const on = M.P[i][2], dd = M.D[i] - M.D[i - 1]; let t = T[i - 1]; if (on && (i === 1 || !M.P[i - 1][2])) { lifts++; t += 120; X.push([t, i - 1, 1]); } t += on ? dd / v : Math.min((M.t[i] - M.t[i - 1]) / f, dd / 1.7); if (on) car += dd; else km += dd; T.push(t); X.push([t, i, on ? 1 : 0]); }
    // even steps in time, like a watch
    const o = { t: [], x: [], z: [], e: [], up: [], dur: T[n - 1], lifts, km, car }; let j = 1; for (let t = step; t < o.dur + step; t += step) { const q = Math.min(t, o.dur); while (j < X.length - 1 && X[j][0] < q) j++; const a = X[j - 1], b = X[j], w = b[0] > a[0] ? Math.min(1, (q - a[0]) / (b[0] - a[0])) : 1, m = g => g(a[1]) + (g(b[1]) - g(a[1])) * w; o.t.push(q); o.x.push(m(i => M.P[i][0])); o.z.push(m(i => M.P[i][1])); o.e.push(Math.round((m(i => M.y[i]) + off) * 10) / 10); o.up.push(b[2] ? 1 : 0); if (q === o.dur) break; }
    return o; }
  return { base, make, time };
})();
if (typeof module !== 'undefined') module.exports = Edit;
