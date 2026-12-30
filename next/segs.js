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
  // every time the ride follows the segment from start to end: [index in, index out, seconds, heart rate, second it began]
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
      out.push([i0, i1, +(at(raw.t, f) - at(raw.t, a[1])).toFixed(1), c ? Math.round(h / c) : 0, Math.round(at(raw.t, a[1]))]); i = Math.max(i, Math.floor(f)); }
    return out;
  }
  // two lists of segments become one: the later change wins, deleted ones stay deleted
  const merge = (a, b) => { const m = new Map(); for (const s of [...(a || []), ...(b || [])]) { const o = m.get(s.id); if (!o || (s.m || 0) > (o.m || 0)) m.set(s.id, s); } return [...m.values()].sort((x, y) => x.id < y.id ? -1 : 1); };
  return { cut, near, efforts, merge };
})();
if (typeof module !== 'undefined') module.exports = Segs;
