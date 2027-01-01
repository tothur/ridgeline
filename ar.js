'use strict';
// Ridgeline through the camera: the sums behind painting slopes on the real mountain.
// Which way the phone looks, what the terrain hides, which pistes belong together, and how the skyline of the height map is fitted to the one in the picture.
// Nothing here touches the page, the camera or the network, so it can be tested on its own. World axes: x east, y up, z south.
const Arx = (() => {
  const RAD = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
  // magnetic declination for the middle of 2027 in degrees, every ten degrees from 80 south, 180 west (World Magnetic Model 2025)
  const DEC = [128,116,105,95,86,77,68,60,53,45,37,30,22,15,7,0,-8,-16,-24,-32,-41,-50,-59,-68,-78,-88,-98,-109,-120,-132,-145,-159,-174,171,156,142,86,78,71,66,61,56,51,46,40,34,28,22,16,10,4,-2,-8,-14,-21,-28,-36,-45,-53,-61,-70,-78,-86,-95,-104,-115,-130,-153,173,137,112,97,49,47,46,44,42,41,39,36,33,28,22,16,9,4,-1,-5,-10,-14,-20,-27,-35,-43,-51,-58,-64,-69,-73,-76,-77,-74,-61,-17,31,45,49,50,32,32,32,31,31,30,30,29,27,23,17,10,2,-4,-9,-12,-14,-17,-21,-27,-35,-42,-49,-54,-57,-58,-57,-52,-43,-29,-13,3,15,23,28,31,23,24,24,23,23,23,23,22,21,18,12,4,-5,-12,-17,-19,-20,-20,-22,-26,-32,-39,-43,-46,-46,-44,-38,-30,-20,-11,-2,4,10,15,19,22,17,18,18,18,17,17,17,16,15,12,6,-3,-12,-18,-22,-24,-24,-22,-20,-20,-23,-28,-31,-33,-31,-28,-22,-15,-8,-3,1,4,7,11,14,16,14,14,14,14,14,13,12,12,11,8,1,-7,-16,-21,-24,-24,-22,-19,-14,-11,-10,-12,-16,-18,-18,-15,-11,-7,-3,0,1,3,5,8,11,13,11,11,11,11,11,10,10,9,8,4,-2,-10,-17,-21,-22,-20,-17,-13,-8,-4,-2,-2,-5,-8,-9,-8,-6,-3,0,1,1,2,4,6,9,11,10,10,9,9,9,9,8,8,6,2,-4,-11,-17,-20,-19,-16,-12,-7,-4,-1,1,2,0,-2,-4,-4,-3,-2,0,0,0,0,2,5,7,9,9,9,9,9,9,9,8,7,5,0,-6,-12,-16,-18,-16,-12,-8,-4,-1,1,3,3,2,0,-1,-1,-1,-1,0,-1,-2,-2,0,3,6,8,8,9,9,10,10,10,9,7,4,-1,-7,-12,-15,-16,-13,-10,-6,-2,0,2,3,4,3,2,1,0,0,-1,-1,-2,-4,-4,-3,0,3,6,6,8,10,11,12,12,11,8,4,-2,-8,-13,-15,-14,-12,-8,-5,-1,1,3,4,5,5,4,3,2,1,0,-2,-4,-6,-7,-6,-4,0,3,4,7,10,12,14,14,13,10,5,-2,-9,-14,-15,-14,-12,-8,-5,-1,2,4,5,6,6,6,6,5,4,1,-2,-6,-9,-10,-9,-7,-4,0,2,6,10,13,15,16,15,11,5,-3,-11,-16,-18,-16,-14,-10,-6,-2,1,4,6,8,10,11,11,10,7,3,-2,-7,-11,-13,-12,-10,-6,-2,0,5,10,14,17,18,17,13,4,-6,-15,-21,-22,-21,-17,-13,-8,-4,1,5,9,12,15,17,18,17,13,6,-2,-9,-14,-16,-15,-12,-9,-4,-2,3,8,13,17,18,17,11,0,-14,-24,-29,-29,-27,-22,-17,-12,-6,0,6,12,18,22,26,29,29,25,16,3,-9,-17,-19,-18,-16,-12,-7,-9,-3,1,5,7,7,1,-9,-23,-34,-39,-39,-36,-31,-26,-19,-12,-5,3,10,18,25,32,38,44,49,51,48,36,10,-13,-23,-25,-23,-19,-14];
  function declination(la, lo) { const v = clamp((la + 80) / 10, 0, 15.999), u = ((lo + 180) / 10 % 36 + 36) % 36, j = v | 0, i = u | 0, f = u - i, g = v - j, at = (a, b) => DEC[b * 36 + a % 36], near = (a, b) => b + ((a - b + 540) % 360 - 180), p = at(i, j), q = near(at(i + 1, j), p), r = near(at(i, j + 1), p), s = near(at(i + 1, j + 1), p); return (p * (1 - f) + q * f) * (1 - g) + (r * (1 - f) + s * f) * g; }

  /* ---------- where the phone looks ---------- */
  // the angles of a deviceorientation event and the way the screen is turned -> right, up and ahead of the picture, as [east, north, up]
  function axes(al, be, ga, scr = 0) {
    const a = al * RAD, b = be * RAD, c = ga * RAD, t = scr * RAD, sA = Math.sin(a), cA = Math.cos(a), sB = Math.sin(b), cB = Math.cos(b), sG = Math.sin(c), cG = Math.cos(c);
    const x = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], y = [-cB * sA, cA * cB, sB], z = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG], ct = Math.cos(t), st = Math.sin(t);
    return { r: x.map((v, i) => v * ct - y[i] * st), u: x.map((v, i) => v * st + y[i] * ct), f: z.map(v => -v), top: y, z };
  }
  // what has to be added to the phone's own idea of direction so that it agrees with the compass. The compass speaks of the top edge of the phone. Once
  // the phone leans back past upright, that edge points behind you and two answers half a turn apart fit: the one nearer to what is known already is taken
  function offset(ax, heading, known) {
    const h = heading * RAD, lt = Math.hypot(ax.top[0], ax.top[1]), lb = Math.hypot(ax.f[0], ax.f[1]), a1 = Math.atan2(ax.top[0], ax.top[1]), a2 = Math.atan2(ax.f[0], ax.f[1]);
    if (ax.z[2] > .1) return wrap(h - (lt > .15 ? a1 : a2)); if (lb < .2) return null;
    const o = wrap(h - a2); return known != null && Math.abs(wrap(o - known)) > Math.PI / 2 ? wrap(o + Math.PI) : o;
  }
  // turned by the offset and by the fine correction (pitch), in world axes
  function pose(ax, off, pitch = 0) {
    const c = Math.cos(off), s = Math.sin(off), q = v => [v[0] * c + v[1] * s, v[2], v[0] * s - v[1] * c]; let r = q(ax.r), u = q(ax.u), f = q(ax.f);
    if (pitch) { const l = Math.hypot(f[0], f[2]) || 1, k = [-f[2] / l, 0, f[0] / l], cp = Math.cos(pitch), sp = Math.sin(pitch), rot = v => { const d = v[0] * k[0] + v[2] * k[2], x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; return v.map((a, i) => a * cp + x[i] * sp + k[i] * d * (1 - cp)); }; r = rot(r); u = rot(u); f = rot(f); }
    return { r, u, f, az: Math.atan2(f[0], -f[2]), el: Math.asin(clamp(f[1], -1, 1)) };
  }
  const gaze = (az, el) => { const c = Math.cos(el), f = [Math.sin(az) * c, Math.sin(el), -Math.cos(az) * c], r = [Math.cos(az), 0, Math.sin(az)]; return { r, f, u: [-Math.sin(az) * Math.sin(el), c, Math.cos(az) * Math.sin(el)], az, el }; };
  const blend = (a, b, t) => { const m = (p, q) => { const v = p.map((x, i) => x + (q[i] - x) * t), l = Math.hypot(...v) || 1; return v.map(x => x / l); }; return { r: m(a.r, b.r), u: m(a.u, b.u), f: m(a.f, b.f), top: m(a.top, b.top), z: m(a.z, b.z) }; };
  const view = (p, c) => { const d = v => -(v[0] * c[0] + v[1] * c[1] + v[2] * c[2]); return [p.r[0], p.u[0], -p.f[0], 0, p.r[1], p.u[1], -p.f[1], 0, p.r[2], p.u[2], -p.f[2], 0, d(p.r), d(p.u), -d(p.f), 1]; };

  /* ---------- what the terrain hides ---------- */
  const NA = 1080, R0 = 10, K = 1.034, LK = Math.log(K), drop = r => r * r * .87 / 12742000;
  // from one place, the steepest sight line to the ground up to every distance, in every direction. gen() does it in slices, so no frame has to wait
  function* look(x0, y0, z0, h, rmax) {
    const NR = Math.ceil(Math.log(rmax / R0) / LK), H = new Float32Array(NA * NR), sky = new Float32Array(NA), far = new Float32Array(NA);
    for (let a = 0; a < NA; a++) {
      const t = a / NA * 2 * Math.PI, s = Math.sin(t), c = -Math.cos(t); let m = -9, r = R0, d = 0;
      // the few metres around the feet are not known well enough to hide a whole mountain
      // far away one ring is hundreds of metres deep: several steps in it, so that no summit falls through
      for (let j = 0; j < NR; j++, r *= K) { const w = r - r / K, n = Math.max(1, Math.ceil(w / 45)); for (let k = n - 1; k >= 0; k--) { const e = r - w * k / n, q = (h(x0 + s * e, z0 + c * e) - drop(e) - y0 - (e < 150 ? 3 * (1 - e / 150) : 0)) / e; if (q > m) { m = q; d = e; } } H[a * NR + j] = m; }
      sky[a] = m; far[a] = d; if (a % 24 === 23) yield a / NA;
    }
    return { x: x0, y: y0, z: z0, H, NR, sky, far };
  }
  const lookNow = (...a) => { const g = look(...a); let r; do r = g.next(); while (!r.done); return r.value; };
  // 1 in plain sight, 0 behind a ridge, soft in between
  function seen(L, x, y, z) {
    const dx = x - L.x, dz = z - L.z, r = Math.hypot(dx, dz); if (r < 25) return 1; const j = Math.floor(Math.log((r * .975 - 6) / R0) / LK); if (j < 0) return 1;
    const u = ((Math.atan2(dx, -dz) / (2 * Math.PI) + 1) % 1) * NA, a = u | 0, f = u - a, k = Math.min(j, L.NR - 1), m = L.H[a % NA * L.NR + k] * (1 - f) + L.H[(a + 1) % NA * L.NR + k] * f, e = .002 + 2.5 / r;
    return sst(-e, e * .1, (y - drop(r) - L.y) / r - m);
  }
  const skyAt = (L, az) => { const u = ((az / (2 * Math.PI)) % 1 + 1) % 1 * NA, a = u | 0, f = u - a; return L.sky[a % NA] * (1 - f) + L.sky[(a + 1) % NA] * f; };

  /* ---------- slopes ---------- */
  // ways of the open map that carry the same number or name and touch each other are one slope. Each part runs downhill, a point every step metres
  function slopes(ways, h, step = 12) {
    const W = ways.filter(w => !w.a && w.p?.length > 1).map(w => ({ w, k: w.no || w.n ? (w.no || '') + '|' + (w.no ? '' : String(w.n).toLowerCase()) + '|' + w.d : null, e: [w.p[0], w.p[w.p.length - 1]] })), id = W.map((_, i) => i), root = i => { while (id[i] !== i) i = id[i]; return i; };
    const gap = (a, b) => { let m = 1e9; for (const p of a.e) for (const q of b.w.p) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])); return m; };
    for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) if (W[i].k && W[i].k === W[j].k && root(i) !== root(j) && Math.min(gap(W[i], W[j]), gap(W[j], W[i])) < 180) id[root(j)] = root(i);
    const G = new Map(); W.forEach((w, i) => { const r = root(i); if (!G.has(r)) G.set(r, []); G.get(r).push(w.w); });
    return [...G.values()].map(L => {
      const parts = L.map(w => { const out = []; let need = 0; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], [bx, bz] = w.p[i], l = Math.hypot(bx - ax, bz - az); if (!l) continue; let d = need; for (; d < l; d += step) out.push([ax + (bx - ax) * d / l, az + (bz - az) * d / l]); need = d - l; } const e = w.p[w.p.length - 1]; if (out.length && Math.hypot(out[out.length - 1][0] - e[0], out[out.length - 1][1] - e[1]) < step * .4) out.pop(); out.push([e[0], e[1]]);
        const P = out.map(([x, z]) => [x, h(x, z), z]), M = Math.min(4, P.length >> 2), m = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += P[i][1]; return s / (b - a); }; if (M && m(0, M) < m(P.length - M, P.length) - 1) P.reverse(); return P; }).filter(p => p.length > 1);
      if (!parts.length) return null; let len = 0, hi = -1e9, lo = 1e9, st = 0;
      for (const P of parts) { const n = Math.max(1, Math.round(60 / step)); for (let i = 0; i < P.length; i++) { if (i) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); hi = Math.max(hi, P[i][1]); lo = Math.min(lo, P[i][1]); if (i >= n) { const q = P[i - n], r = Math.hypot(P[i][0] - q[0], P[i][2] - q[2]); if (r > 30) st = Math.max(st, (q[1] - P[i][1]) / r); } } }
      const a = L.find(w => w.n) || L[0]; return { no: a.no || L.find(w => w.no)?.no || '', n: a.n || '', d: a.d, w: !!a.w, src: a, parts, len, hi, lo, drop: hi - lo, max: Math.atan(st) / RAD };
    }).filter(s => s && s.len > 90);
  }

  /* ---------- fitting the skyline ---------- */
  // for every pixel: how much the picture changes from just above to just below it, and how restless it is further up. Sky is calm, so a skyline scores high and a tree trunk or a wall does not
  function features(px, w, h) {
    const n = w * h, C = [0, 1, 2].map(() => new Float32Array(n)); for (let i = 0; i < n; i++) { C[0][i] = px[i * 4]; C[1][i] = px[i * 4 + 1]; C[2][i] = px[i * 4 + 2]; }
    // means of a small box, by running sums
    const B = C.map(c => { const S = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += c[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r; } } return (x0, y0, x1, y1) => (S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); });
    const E = new Float32Array(n), t = 3; for (let y = t; y < h - t; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - 1), b = Math.min(w, x + 2); let s = 0; for (const f of B) s += Math.abs(f(a, y - t, b, y) - f(a, y, b, y + t)); E[y * w + x] = s / 3; }
    const top = Float32Array.from(E).sort()[Math.floor(n * .95)] || 1, F = new Float32Array(n); for (let i = 0; i < n; i++) E[i] = Math.min(1, E[i] / Math.max(top, 9)) ** .65; // snow against a pale sky is a weak edge, and yet the one that counts
    for (let x = 0; x < w; x++) { let s = 0; for (let y = 0; y < h; y++) { const i = y * w + x; F[i] = E[i] - 1.15 * (y > 4 ? s / (y - 3) : 0); if (y >= 3) s += E[i - 3 * w]; } }
    return { F, w, h };
  }
  const YN = 61, PN = 23, DY = .6 * RAD, DP = .4 * RAD; // +-18 and +-4.4 degrees
  // how well the skyline lies on the picture for every small turn to the side and up or down. f: focal length in pixels of the small picture
  function score(ft, L, p, f, yN = YN, pN = PN, dy = DY, dp = DP) {
    const { F, w, h } = ft, S = new Float32Array(yN * pN), half = Math.atan(Math.hypot(w, h) / 2 / f) + .04, ph = Math.hypot(p.f[0], p.f[2]) || 1, tx = -p.f[0] / ph, tz = -p.f[2] / ph, step = .5 * RAD, N = Math.ceil(half * 2 / step);
    for (let a = 0; a < yN; a++) {
      const dyaw = (a - (yN - 1) / 2) * dy; // the picture is turned by this much more than thought, so the skyline is read there and laid where the picture is thought to look
      const xs = [], ys = []; for (let i = 0; i <= N; i++) { const t = -half + i * step, az = p.az + t, q = skyAt(L, az + dyaw), c = [Math.sin(az), q, -Math.cos(az)], z = c[0] * p.f[0] + c[1] * p.f[1] + c[2] * p.f[2]; if (z < .2) continue; xs.push(w / 2 + f * (c[0] * p.r[0] + c[1] * p.r[1] + c[2] * p.r[2]) / z); ys.push(h / 2 - f * (c[0] * p.u[0] + c[1] * p.u[1] + c[2] * p.u[2]) / z); }
      for (let b = 0; b < pN; b++) { const k = f * Math.tan((b - (pN - 1) / 2) * dp), ox = p.r[1] * k, oy = p.u[1] * k; let s = 0, n = 0; for (let i = 0; i < xs.length; i++) { const x = xs[i] - ox | 0, y = ys[i] + oy + .5 | 0; if (x < 0 || x >= w || y < 4 || y >= h - 4) continue; s += Math.max(F[y * w + x], F[(y - 1) * w + x], F[(y + 1) * w + x]); n++; } S[a * pN + b] = n > w / f / step * .45 ? s / n : -1; }
    }
    return S;
  }
  // the same with the skyline laid down exactly, for the last step
  function fineScore(T, ft, L, p, f, yaw, pitch, dy, dp, yn, pn) {
    const { F, w, h } = ft, half = Math.atan(w / 2 / f) + .03, N = 90;
    for (let a = 0; a < yn; a++) { const dyaw = yaw + (a - (yn - 1) / 2) * dy, X = [], Y = []; for (let i = 0; i <= N; i++) { const az = p.az + (i / N * 2 - 1) * half, q = skyAt(L, az + dyaw), c = [Math.sin(az), q, -Math.cos(az)], z = c[0] * p.f[0] + c[1] * p.f[1] + c[2] * p.f[2]; X.push(w / 2 + f * (c[0] * p.r[0] + c[1] * p.r[1] + c[2] * p.r[2]) / z); Y.push(h / 2 - f * (c[0] * p.u[0] + c[1] * p.u[1] + c[2] * p.u[2]) / z); }
      for (let b = 0; b < pn; b++) { const k = f * Math.tan(pitch + (b - (pn - 1) / 2) * dp); let s = 0, n = 0; for (let i = 0; i <= N; i++) { const x = X[i] - p.r[1] * k - .5, y = Y[i] + p.u[1] * k; if (x < 0 || x >= w - 1 || y < 4 || y >= h - 5) continue; const u = x | 0, v = y | 0, g = x - u, e = y - v, j = v * w + u; s += (F[j] * (1 - g) + F[j + 1] * g) * (1 - e) + (F[j + w] * (1 - g) + F[j + w + 1] * g) * e; n++; } if (n > 30) T[a * pn + b] += s / n; } }
  }
  // gathers evidence from several looks around: one picture can fool it, five in different directions seldom do
  class Fit {
    constructor() { this.clear(); }
    // the phone knows up from down far better than north from south, which add() takes into account
    clear() { this.S = new Float32Array(YN * PN); this.n = 0; this.az = []; this.V = []; }
    // p is always built with the same offset; returns null, or how far off it is
    add(px, w, h, L, p, f) {
      const ft = features(px, w, h), S = score(ft, L, p, f); let m = 0, n = 0; for (let i = 0; i < S.length; i++) if (S[i] > -1) { const y = ((i / PN | 0) - (YN - 1) / 2) * DY / RAD, e = (i % PN - (PN - 1) / 2) * DP / RAD; S[i] -= .005 * e * e + .0003 * y * y; m += S[i]; n++; } if (n < S.length * .6) return this.best(); m /= n;
      // a flat horizon says nothing about left and right
      let q = 0, q2 = 0, k = 0; const half = Math.atan(w / 2 / f); for (let t = -half; t < half; t += .02, k++) { const v = Math.atan(skyAt(L, p.az + t)); q += v; q2 += v * v; } const rel = Math.sqrt(Math.max(0, q2 / k - (q / k) ** 2)) / RAD; if (rel < .8) return this.best();
      const same = this.az.some(a => Math.abs(wrap(a - p.az)) < .12), g = (same ? .35 : 1) * clamp(rel / 2.5, .4, 1); for (let i = 0; i < S.length; i++) this.S[i] = this.S[i] * .97 + g * (S[i] > -1 ? S[i] - m : -.05); this.n += g; if (!same) { this.az.push(p.az); this.V.push({ ft, p, f }); if (this.V.length > 7) this.V.shift(); } return this.best();
    }
    // close to the answer: all looks together, in steps of a tenth of a degree, and with it how wide the camera really sees
    polish(L, b) {
      let top = null; const near = (k, yaw, pitch, dy, dp, yn, pn) => { const T = new Float32Array(yn * pn); for (const { ft, p, f } of this.V) fineScore(T, ft, L, p, f * k, yaw, pitch, dy, dp, yn, pn); let m = 0; for (let i = 1; i < T.length; i++) if (T[i] > T[m]) m = i; if (!top || T[m] > top.s) top = { s: T[m], k, yaw: yaw + ((m / pn | 0) - (yn - 1) / 2) * dy, pitch: pitch + (m % pn - (pn - 1) / 2) * dp }; };
      for (const k of [.90, .95, 1, 1.05, 1.1]) near(k, b.yaw, b.pitch, .3 * RAD, .25 * RAD, 15, 9); const t = top; top = null; for (const d of [-.025, 0, .025]) near(t.k + d, t.yaw, t.pitch, .1 * RAD, .1 * RAD, 7, 7); return { yaw: top.yaw, pitch: top.pitch, k: clamp(top.k, .88, 1.12), s: top.s / this.V.length, n: this.V.length };
    }
    best() {
      if (!this.n) return null; const S = this.S; let b = 0; for (let i = 1; i < S.length; i++) if (S[i] > S[b]) b = i; const a = b / PN | 0, c = b % PN; let o = -1e9; for (let i = 0; i < S.length; i++) { const d = Math.abs((i / PN | 0) - a) * DY / RAD, e = Math.abs(i % PN - c) * DP / RAD; if ((d > 2.4 || e > 1.6) && S[i] > o) o = S[i]; }
      const fine = (l, m, r) => l + r - 2 * m ? clamp((l - r) / (2 * (l + r - 2 * m)), -.5, .5) : 0, ya = a && a < YN - 1 ? fine(S[b - PN], S[b], S[b + PN]) : 0, pa = c && c < PN - 1 ? fine(S[b - 1], S[b], S[b + 1]) : 0, edge = !a || a === YN - 1 || !c || c === PN - 1, peak = S[b] / this.n, lead = (S[b] - o) / this.n;
      return { yaw: (a + ya - (YN - 1) / 2) * DY, pitch: (c + pa - (PN - 1) / 2) * DP, peak, lead, n: this.n, sure: !edge && this.az.length > 1 && peak > .2 && lead > .03 + .05 / this.n };
    }
  }
  return { RAD, clamp, sst, wrap, declination, axes, offset, pose, gaze, blend, view, look, lookNow, seen, skyAt, slopes, features, score, Fit, NA, drop };
})();
if (typeof module !== 'undefined') module.exports = Arx;
