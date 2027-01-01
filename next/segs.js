// Own segments: a stretch of road or piste cut from one ride and found again in all the others. Everything is worked out on the device.
const Segs = (() => {
  const M = 111320, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  // the stretch from i0 to i1 of a recording as at most 160 even points, with length and climbing
  function cut(raw, i0, i1) {
    const k = Math.cos(raw.la[i0] * Math.PI / 180), P = [[raw.la[i0], raw.lo[i0], raw.e[i0]]]; let d = 0; const D = [0];
    for (let i = i0 + 1; i <= i1; i++) { d += Math.hypot((raw.la[i] - raw.la[i - 1]) * M, (raw.lo[i] - raw.lo[i - 1]) * M * k); D.push(d); }
    const n = clamp(Math.round(d / 25), 6, 160); for (let j = 1, i = 0; j <= n; j++) { const w = d * j / n; while (i < D.length - 2 && D[i + 1] < w) i++; const f = clamp((w - D[i]) / (D[i + 1] - D[i] || 1), 0, 1), m = a => a[i0 + i] + (a[i0 + i + 1] - a[i0 + i]) * f; P.push([m(raw.la), m(raw.lo), m(raw.e)]); }
    let up = 0, dn = 0, h = P[0][2]; for (const p of P) { const q = p[2] - h; if (q > 2) { up += q; h = p[2]; } else if (q < -2) { dn -= q; h = p[2]; } }
    return { p: P.map(q => [+q[0].toFixed(5), +q[1].toFixed(5), Math.round(q[2])]), d: Math.round(d), up: Math.round(up), dn: Math.round(dn) };
  }
  // could this ride have been there at all? box: [south, north, west, east]
  const near = (s, b) => { if (!b) return true; const g = .0006, a = s.p[0], z = s.p[s.p.length - 1]; return [a, z].every(p => p[0] > b[0] - g && p[0] < b[1] + g && p[1] > b[2] - g * 1.6 && p[1] < b[3] + g * 1.6); };
  // every time the ride follows the segment from start to end: [index in, index out, seconds, heart rate, second it began].
  // On snow only riding counts: strapping in at the top or waiting for friends says nothing about the run
  function efforts(s, raw) {
    const n = raw.t.length, la0 = s.p[0][0], lo0 = s.p[0][1], k = Math.cos(la0 * Math.PI / 180), X = new Float64Array(n), Z = new Float64Array(n), D = new Float64Array(n), out = [], S = s.p.map(p => [(p[1] - lo0) * M * k, (p[0] - la0) * M]), m = S.length, R = 40, gap = s.d / (m - 1);
    for (let i = 0; i < n; i++) { X[i] = (raw.lo[i] - lo0) * M * k; Z[i] = (raw.la[i] - la0) * M; if (i) D[i] = D[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); }
    // distance from a point of the segment to the piece i, i + 1 of the ride, and where on it
    const to = (i, p) => { const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], q = dx * dx + dz * dz, f = q ? clamp(((p[0] - X[i]) * dx + (p[1] - Z[i]) * dz) / q, 0, 1) : 0; return [Math.hypot(X[i] + dx * f - p[0], Z[i] + dz * f - p[1]), i + f]; };
    const at = (a, f) => { const i = Math.min(n - 2, Math.floor(f)); return a[i] + (a[i + 1] - a[i]) * (f - i); };
    // from place f on: the next closest approach to p, within `reach` metres of riding
    const seek = (f, p, reach) => { let b = null; const d0 = at(D, f); for (let i = Math.floor(f); i < n - 1 && D[i] - d0 < reach; i++) { const q = to(i, p); if (q[1] < f) q[1] = f; if (q[0] < R && (!b || q[0] < b[0])) b = q; else if (b && q[0] > b[0] + 12) break; } return b; };
    for (let i = 0; i < n - 1; i++) { if (to(i, S[0])[0] > R) continue; const a = seek(i, S[0], 1e9) || to(i, S[0]); let f = a[1], miss = 0, ok = true;
      for (let j = 1; j < m && ok; j++) { const q = seek(f, S[j], gap * (3 + miss * 1.5) + 90); if (q) f = q[1]; else if (++miss > m * .12 || j === m - 1) ok = false; }
      const d = at(D, f) - at(D, a[1]); if (!ok || d < s.d * .82 || d > s.d * 1.25 + 60) { const e = Math.floor(a[1]) + 1; i = Math.max(i, e); while (i < n - 1 && to(i, S[0])[0] < a[0] + 6) i++; continue; }
      const i0 = Math.round(a[1]), i1 = Math.max(i0 + 1, Math.round(f)); let h = 0, c = 0; for (let q = i0; q <= i1; q++) if (raw.h[q] > 30) { h += raw.h[q]; c++; }
      let still = 0, in0 = i0; if (s.sp === 'snow' || s.sp === 'ski') for (let q = i0 + 1; q <= i1; q++) { const u = Math.max(0, q - 2), v = Math.min(n - 1, q + 1); if ((D[v] - D[u]) / Math.max(1, raw.t[v] - raw.t[u]) < 1.2) { still += raw.t[q] - raw.t[q - 1]; if (D[q] - D[i0] < 150) in0 = q; } }
      out.push([in0, i1, +Math.max(1, at(raw.t, f) - at(raw.t, a[1]) - still).toFixed(1), c ? Math.round(h / c) : 0, Math.round(in0 > i0 ? raw.t[in0] : at(raw.t, a[1]))]); i = Math.max(i, Math.floor(f)); }
    return out;
  }
  /* ---- repeated stretches, found without being asked ----
     Every ride is kept as a trace: a point about every 30 metres of riding, lifts and stops left out. Walking along one ride,
     the others that go the same way at the same place are followed for as long as they stay; where many leave or join, one stretch ends. */
  const STEP = 30, auto = sp => !['moto', 'scoot'].includes(sp);
  // T: the worked-out ride. Points as [latitude, longitude, height, index]; -1 as the index marks a cut
  function trace(T, raw) {
    const la = [], lo = [], e = [], ix = [], end = raw.ed?.k || T.n, D = T.dist; let on = false;
    for (const g of T.segs) { if (g.k === 'L' || g.k === 'I' || g.man === 1) { on = false; continue; } let w = -1e9; for (let i = g.i0; i <= Math.min(g.i1, end - 1); i++) { const b = i > g.i0 && raw.t[i] - raw.t[i - 1] > 45 && Math.hypot(raw.la[i] - raw.la[i - 1], raw.lo[i] - raw.lo[i - 1]) > .002; if (b) on = false; if (D[i] - w < STEP && on) continue; if (!on) { la.push(0); lo.push(0); e.push(0); ix.push(-1); on = true; } la.push(raw.la[i]); lo.push(raw.lo[i]); e.push(T.e[i]); ix.push(i); w = D[i]; } if (T.snow) on = false; }
    return { la: Float64Array.from(la), lo: Float64Array.from(lo), e: Float32Array.from(e), i: Int32Array.from(ix) };
  }
  // the climbs within a list of heights: [from, to]
  function climbs(e, a, b, min, grade) {
    const o = []; let lo = a, hi = a; const put = () => { const up = e[hi] - e[lo], d = (hi - lo) * STEP; if (up >= min && up / d >= grade) o.push([lo, hi]); };
    for (let i = a; i <= b; i++) { if (e[i] > e[hi]) hi = i; else if (e[hi] - e[i] > Math.max(8, (e[hi] - e[lo]) * .22)) { put(); lo = hi = i; } if (hi === lo && e[i] <= e[lo]) lo = hi = i; } put();
    // a long flat run-up is not part of the climb
    return o.map(([p, q]) => { while (q - p > 12 && (e[p + 6] - e[p]) / (6 * STEP) < grade * .5) p++; while (q - p > 12 && (e[q] - e[q - 6]) / (6 * STEP) < grade * .5) q--; return [p, q]; });
  }
  const ang = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  // stretches of W[0] that W[0] itself or one of the others also rides, as [first, last] places in its trace
  function shared(W, sp) {
    const snow = sp === 'snow' || sp === 'ski', s = W[0], n = s.i.length; if (n < 8) return []; const f0 = s.la.findIndex(v => v), k = Math.cos(s.la[f0] * Math.PI / 180), C = 40, X = [], Z = [], H = [], grid = new Map(), key = (a, b) => a * 1e6 + b;
    W.forEach((w, r) => { const m = w.i.length, x = new Float32Array(m), z = new Float32Array(m), h = new Float32Array(m); for (let i = 0; i < m; i++) { x[i] = (w.lo[i] - s.lo[f0]) * M * k; z[i] = (w.la[i] - s.la[f0]) * M; } for (let i = 0; i < m; i++) { if (w.i[i] < 0) continue; const a = i && w.i[i - 1] >= 0 ? i - 1 : i, b = i < m - 1 && w.i[i + 1] >= 0 ? i + 1 : i; h[i] = Math.atan2(z[b] - z[a], x[b] - x[a]) * 180 / Math.PI; const q = key(Math.floor(x[i] / C), Math.floor(z[i] / C)); let l = grid.get(q); if (!l) grid.set(q, l = []); l.push(r * 1e6 + i); } X.push(x); Z.push(z); H.push(h); });
    // who else is here, going the same way: [ride, place], the nearest place of each passage
    const at = i => { const x = X[0][i], z = Z[0][i], cx = Math.floor(x / C), cz = Math.floor(z / C), L = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const v of grid.get(key(cx + a, cz + b)) || []) { const r = Math.floor(v / 1e6), p = v % 1e6; if (!r && Math.abs(p - i) < 12) continue; const d = Math.hypot(X[r][p] - x, Z[r][p] - z); if (d < 36 && ang(H[r][p], H[0][i]) < 50) L.push([r, p, d]); }
      L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const o = []; for (const q of L) { const l = o[o.length - 1]; if (l && l[0] === q[0] && q[1] - l[3] < 9) { l[3] = q[1]; if (q[2] < l[2]) { l[1] = q[1]; l[2] = q[2]; } } else o.push([q[0], q[1], q[2], q[1]]); } return o; };
    const out = []; let i = 0;
    while (i < n - 1) {
      if (s.i[i] < 0) { i++; continue; } let act = at(i).map(q => ({ r: q[0], p: q[1], m: 0 })); if (!act.length) { i++; continue; }
      let j = i, peak = act.length, last = i, why = 0, joined = 0;
      while (j < n - 1) { const q = j + 1; if (s.i[q] < 0) { why = 1; break; } const N = at(q); if (N.some(v => !v[0] && v[1] >= i && v[1] < q - 11)) { why = 2; break; }
        const used = new Set(); for (const a of act) { const g = N.findIndex((v, u) => !used.has(u) && v[0] === a.r && v[1] >= a.p - 2 && v[1] <= a.p + 6 + a.m * 2); if (g >= 0) { used.add(g); a.p = N[g][1]; a.m = 0; } else a.m++; }
        const here = act.filter(a => !a.m).length, fresh = N.length - used.size; act = act.filter(a => a.m < 5); joined = fresh >= Math.max(3, peak * 1.2) ? joined + 1 : 0; if (here >= Math.max(1, peak * .6)) last = q; j = q; if (act.length < Math.max(1, peak * .6) || joined > 3) { why = 3; break; } }
      if (joined > 3) last = Math.max(i, last - joined); if (last - i > 3) out.push([i, last]); i = Math.max(i + 1, last === i ? i + 1 : why === 1 ? j + 1 : last); }
    // what is worth a clock
    const res = [], len = (a, b) => (b - a) * STEP, e = s.e;
    for (let [a, b] of out) {
      if (snow) { a += 2; b -= 2; if (len(a, b) >= 420 && e[a] - e[b] >= 50) res.push([a, b]); continue; }
      a++; b--; if (len(a, b) < 400) continue; const foot = sp === 'run' || sp === 'foot', U = sp === 'skate' ? climbs(e.map(v => -v), a, b, 25, .025) : climbs(e, a, b, sp === 'foot' ? 60 : 25, sp === 'foot' ? .06 : .025); for (const c of U) if (len(...c) >= 300) res.push(c);
      // downhill on open roads is not a race: a bike's fast descents are left out on purpose
      const part = Math.max(1, Math.round(len(a, b) / 6000)), w = (b - a) / part; for (let q = 0; q < part; q++) { const p0 = Math.round(a + w * q), p1 = Math.round(a + w * (q + 1)), d = len(p0, p1); if (d < (foot ? 800 : 1200) || U.some(c => (Math.min(c[1], p1) - Math.max(c[0], p0)) > (p1 - p0) * .55)) continue; if (sp === 'bike' && (e[p0] - e[p1]) / d > .015) continue; res.push([p0, p1]); }
    }
    return res;
  }
  // how much of a runs along b, in the same direction: 0 to 1
  function along(a, b) { const k = Math.cos(a.p[0][0] * Math.PI / 180); let c = 0, w = 0; for (const p of a.p) { let hit = -1; for (let j = Math.max(0, w - 2); j < b.p.length - 1; j++) { const q = b.p[j], r = b.p[j + 1], dx = (r[1] - q[1]) * M * k, dz = (r[0] - q[0]) * M, x = (p[1] - q[1]) * M * k, z = (p[0] - q[0]) * M, l = dx * dx + dz * dz, f = l ? clamp((x * dx + z * dz) / l, 0, 1) : 0; if (Math.hypot(x - dx * f, z - dz * f) < 38) { hit = j; break; } } if (hit >= 0) { c++; w = hit; } } return c / a.p.length; }
  const same = (a, b) => { const g = .02; if (Math.abs(a.p[0][0] - b.p[0][0]) > g * 4 || Math.abs(a.p[0][1] - b.p[0][1]) > g * 6) return false; const r = a.d / b.d; if (r > 1.7 || r < .2) return false; return along(a, b) > .8 && (r > .6 || a.d < 500); };
  // efforts of one day: how each compares with the best of that day; and the days against each other
  const day = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function byDay(E) { const m = new Map(); for (const e of E) { const k = day(e.t); if (!m.has(k)) m.set(k, []); m.get(k).push(e); } return [...m.values()].map(L => { L.sort((a, b) => a.t - b.t); const b = L.reduce((x, y) => y.s < x.s ? y : x); return { t: L[0].t, L, best: b, avg: L.reduce((a, e) => a + e.s, 0) / L.length }; }).sort((a, b) => a.t - b.t); }
  // two lists of segments become one: the later change wins, deleted ones stay deleted
  const merge = (a, b) => { const m = new Map(); for (const s of [...(a || []), ...(b || [])]) { const o = m.get(s.id); if (!o || (s.m || 0) > (o.m || 0)) m.set(s.id, s); } return [...m.values()].sort((x, y) => x.id < y.id ? -1 : 1); };
  return { cut, near, efforts, merge, auto, trace, shared, same, along, day, byDay };
})();
if (typeof module !== 'undefined') module.exports = Segs;
