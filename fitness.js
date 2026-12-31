// Ridgeline fitness: how hard a ride was for the body, and how the form develops over weeks and seasons. Runs on this device only.
// Training load follows the heart rate method of Banister (TRIMP), written on the scale where one hour at threshold is 100 points.
// Aerobic capacity comes from the watch when its file holds it. Otherwise it is estimated from steady stretches: what the pace, climb or
// power costs in oxygen (ACSM equations) against the share of the heart rate reserve that was in use.
const Fit = (() => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, r1 = v => Math.round(v * 10) / 10, DAY = 864e5, sum = a => a.reduce((x, y) => x + y, 0);
  const med = a => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n ? n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2 : NaN; };
  const NONE = { moto: 1, scoot: 1 };

  /* ---------- the pulse of one ride ---------- */
  // a strap or sensor that loses contact writes zeros: short holes are bridged, long ones stay empty
  function pulse(T, raw) {
    const n = T.n, a = raw?.length === n ? raw : T.h, o = new Float32Array(n), ok = v => v > 35 && v < 235; let l = -1;
    for (let i = 0; i < n; i++) { if (!ok(a[i])) continue; o[i] = a[i]; if (l >= 0 && i - l > 1 && T.t[i] - T.t[l] <= 15) for (let k = l + 1; k < i; k++) o[k] = a[l] + (a[i] - a[l]) * (T.t[k] - T.t[l]) / (T.t[i] - T.t[l]); l = i; } return o;
  }
  const step = (T, i) => T.brk[i] ? 0 : Math.min(20, T.t[i] - T.t[i - 1]), lift = (T, i) => T.segs[T.s[i]].k === 'L';
  // seconds at every heart rate, without lifts: enough to work out load and zones again when the limits change. [first bpm, seconds...]
  function histo(T, H) { const b = new Float64Array(240); let lo = 239, hi = 0; for (let i = 1; i < T.n; i++) { if (!H[i] || lift(T, i)) continue; const v = Math.round(H[i]); b[v] += step(T, i); if (v < lo) lo = v; if (v > hi) hi = v; } return hi ? [lo, ...Array.from(b.slice(lo, hi + 1), v => Math.round(v))] : null; }
  // the highest heart rate kept up for 15 seconds: a single wrong beat of the sensor does not make a new maximum
  function top(T, H) { let m = 0; for (let i = 0, j = 0; i < T.n; i++) { if (j < i) j = i; while (j < T.n - 1 && T.t[j] - T.t[i] < 15) j++; if (T.t[j] - T.t[i] > 25) continue; let q = 999; for (let k = i; k <= j; k++) q = Math.min(q, H[k]); if (T.t[j] - T.t[i] >= 14 && q > m) m = q; } return Math.round(m); }

  /* ---------- limits of the body ---------- */
  // what is not known is guessed, and says so
  function body(own = {}, files = {}, seen = 0) { const pick = (k, g) => own[k] ? [own[k], 'own'] : files[k] ? [files[k], 'garmin'] : [g, 'guess'], [max, a] = pick('max', Math.max(seen, 185)), [rest, b] = pick('rest', 60); let lth = files.lth && files.lth > rest + 40 && files.lth < max ? files.lth : 0; return { max, rest: Math.min(rest, max - 60), lth: lth || rest + .85 * (max - rest), from: { max: a, rest: b, lth: lth ? 'garmin' : 'guess' }, ftp: files.ftp || 0, kg: files.kg || 0, sex: files.sex ?? 1 }; }
  const hrr = (h, B) => (h - B.rest) / (B.max - B.rest);
  // points an hour at one heart rate. Below 30 % of the reserve is everyday life, not training
  const rate = (h, B) => { const k = B.sex === 0 ? 1.67 : 1.92, f = x => x * Math.exp(k * x), x = clamp(hrr(h, B), 0, 1.05); return x < .3 ? 0 : f(x) / f(hrr(B.lth, B)) * 100; };
  const load = (hh, B) => { if (!hh) return 0; let s = 0; for (let i = 1; i < hh.length; i++) if (hh[i]) s += hh[i] / 3600 * rate(hh[0] + i - 1, B); return s; };
  // easy, moderate, hard: under 70 %, 70 to 80 % and over 80 % of the maximum, the limits between zones 2, 3 and 4
  const thirds = (hh, B) => { const o = [0, 0, 0]; if (hh) for (let i = 1; i < hh.length; i++) { const x = (hh[0] + i - 1) / B.max; if (x >= .5) o[x < .7 ? 0 : x < .8 ? 1 : 2] += hh[i]; } return o; };

  /* ---------- what steady stretches say about capacity ---------- */
  // energy a runner spends on a slope compared with the flat (Minetti 2002). Gentle descents help, steeper ones hardly any more
  const cost = g => { g = clamp(g, -.1, .45); return (155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g * g + 19.5 * g + 3.6) / 3.6; };
  // the power at the pedals a climb asks for, per kilogram of the rider: height, rolling and some air
  const climbW = (v, g, rough, kg = 75) => { const m = kg + 11; return (m * 9.81 * (g + (rough ? .011 : .006)) * v + .5 * 1.12 * .38 * v ** 3) / .97 / kg; };
  const rough = ty => /gravel|mountain|mtb|unpaved|cyclocross|terep/i.test(ty || '');
  // stretches of five minutes at an even effort: [oxygen in ml/kg/min, heart rate, minute of the ride].
  // On a bike without a power meter only uphill stretches count: there height decides, not the wind
  function windows(T, H, raw, kg) {
    const sp = T.sport, o = [], bike = sp === 'bike', run = sp === 'run', foot = sp === 'foot'; if (!(bike || run || foot) || /e_?bik|electric|elektromos/i.test(raw.ty || '')) return o; const P = bike && T.p?.some(v => v > 0) ? T.p : null, W = 300, off = rough(raw.ty), M = kg || 75;
    for (let i = 1, j = 1; i < T.n; ) { while (j < T.n - 1 && T.t[j] - T.t[i] < W) j++; const s = T.t[j] - T.t[i]; if (s < W) break; if (s > W * 1.15) { i = j; continue; }
      let ok = T.t[i] - T.t[0] > 270, stop = 0, hs = 0, hw = 0, h1 = 0, w1 = 0, h2 = 0, w2 = 0, ps = 0, gl = 1, gh = -1; for (let k = i + 1; k <= j && ok; k++) { if (T.brk[k] || lift(T, k)) ok = false; const dt = T.t[k] - T.t[k - 1], q = T.t[k] - T.t[i]; if (T.v[k] < (bike ? 3 : 1.2)) stop += dt; if (P) ps += P[k] * dt; else if (bike) ps += Math.max(0, climbW(T.v[k] / 3.6, T.q[k] / 100, off, M)) * M * dt; if (q > 80) { if (!H[k]) { ok = false; break; } hs += H[k] * dt; hw += dt; if (q < 190) { h1 += H[k] * dt; w1 += dt; } else { h2 += H[k] * dt; w2 += dt; } } }
      const d = T.dist[j] - T.dist[i], up = T.e[j] - T.e[i], v = d / s, g = d > 60 ? up / d : 0;
      // the slope must be much the same along the way, or the averages mean little
      if (ok && !P) for (let k = i; k < j; ) { let m = k; while (m < j && T.t[m] - T.t[k] < 60) m++; const x = T.dist[m] - T.dist[k]; if (x > 25) { const y = (T.e[m] - T.e[k]) / x; gl = Math.min(gl, y); gh = Math.max(gh, y); } k = m; if (T.t[j] - T.t[k] < 30) break; }
      let vo = 0; if (ok && stop < 6 && hw > 150 && Math.abs(h2 / w2 - h1 / w1) < 9) { if (P) { if (kg && ps / s > 60) vo = 10.8 * ps / s / kg + 7; } else if (bike) { if (g > .014 && g < .16 && gl > -.025 && v < 8.5 && ps / s / M > 1) vo = 10.8 * ps / s / M + 7; } else if (run) { if (v > 1.9 && g > -.02 && g < .12 && gl > -.05) vo = v * 60 * .2 + v * 60 * .9 * Math.max(0, g) + 3.5; } else if (g > .05 && g < .35 && gl > .01 && v > .45 && v < 2.1) vo = v * 60 * .1 + v * 60 * 1.8 * g + 3.5; }
      if (vo) { o.push([r1(vo), Math.round(hs / hw), Math.round((T.t[i] - T.t[0]) / 60)]); let m = i; while (m < j && T.t[m] - T.t[i] < 150) m++; i = m; } else { let m = i + 1; while (m < j && T.t[m] - T.t[i] < 20) m++; i = m; } j = Math.max(j, i); }
    return o.slice(0, 40);
  }
  // capacity from those stretches: the middle value, hard ones counting for more because less has to be extrapolated
  function capacity(vw, B) { const L = []; for (const [vo, h, m] of vw || []) { const x = hrr(h, B); if (x < .5 || x > .97 || m > 100) continue; L.push([(vo - 3.5) / x + 3.5, x * x]); } if (!L.length) return null; L.sort((a, b) => a[0] - b[0]); const W = sum(L.map(l => l[1])); let c = 0; for (const [v, w] of L) { c += w; if (c >= W / 2) return v > 15 && v < 90 ? { v, n: L.length } : null; } return null; }
  // how far the pulse creeps up for the same work, first against second half. Only for work that is measured well: power, or running
  function drift(T, H) { const P = T.sport === 'bike' && T.p?.some(v => v > 0) ? T.p : null; if (!P && T.sport !== 'run') return null; const S = []; let t = 0; for (let i = 1; i < T.n; i++) { const dt = step(T, i), mv = P ? P[i] > 0 : T.v[i] > 4; if (!dt || !mv || !H[i]) continue; t += dt; if (t > 600) S.push([dt, P ? P[i] : T.v[i] / 3.6 * cost(T.q[i] / 100), H[i]]); } const all = sum(S.map(s => s[0])); if (all < 2400) return null; let c = 0; const A = [0, 0], Bt = [0, 0]; for (const [dt, w, h] of S) { const k = c < all / 2 ? A : Bt; k[0] += w * dt; k[1] += h * dt; c += dt; } const a = A[0] / A[1], b = Bt[0] / Bt[1], even = A[0] / Bt[0]; return a > 0 && even > .8 && even < 1.25 ? { p: (a / b - 1) * 100 } : null; }
  // flat pace that costs as much as the real one on the hills
  function flat(T) { if (T.sport !== 'run') return null; let d = 0, m = 0; const K = []; for (let i = 1; i < T.n; i++) { const x = T.dist[i] - T.dist[i - 1]; if (T.brk[i] || lift(T, i) || !(x > 0)) continue; d += x * cost(T.q[i] / 100); m += x; const k = Math.floor(T.dist[i] / 1000); (K[k] = K[k] || [0, 0])[0] += x * cost(T.q[i] / 100); K[k][1] += x; } return m > 500 ? { f: d / m, k: K.map(q => q && q[1] ? q[0] / q[1] : 1) } : null; }

  // everything about one ride that the season needs, independent of the limits, so nothing has to be read again when they change
  function brief(T, raw) {
    const H = pulse(T, raw.h), hh = histo(T, H); if (!hh || sum(hh.slice(1)) < 300) return null; const z = raw.zo || {}, vw = windows(T, H, raw, z.kg), D = drift(T, H);
    return { hh, top: top(T, H), ...(vw.length ? { vw } : {}), ...(D ? { dr: r1(D.p) } : {}) };
  }
  // the mean pulse of a part of the ride
  const mean = (T, H, a, b) => { let s = 0, w = 0; for (let i = a + 1; i <= b; i++) if (H[i]) { const dt = step(T, i); s += H[i] * dt; w += dt; } return w > 30 ? s / w : 0; };

  /* ---------- one ride, for its own page ---------- */
  function ride(T, raw, B) {
    const H = pulse(T, raw.h), b = brief(T, raw); if (!b) return null; const L = load(b.hh, B), z = raw.zo || {}, secs = sum(b.hh.slice(1)); let ri = [0, 0], li = [0, 0]; if (T.snow) for (let i = 1; i < T.n; i++) { if (!H[i]) continue; const k = T.segs[T.s[i]].k, q = k === 'L' ? li : k === 'R' ? ri : null; if (q) { const dt = step(T, i); q[0] += H[i] * dt; q[1] += dt; } }
    // a line of the pulse for the chart, by time, breaks left out
    const N = 260, w = T.t[T.n - 1] / N, S = []; let i = 1; for (let k = 0; k < N; k++) { let h = 0, c = 0, e = 0, m = 0, l = 0; while (i < T.n && T.t[i] <= (k + 1) * w) { if (!T.brk[i]) { if (H[i]) { h += H[i]; c++; } e += T.e[i]; m++; if (lift(T, i)) l++; } i++; } S.push({ t: (k + .5) * w, h: c ? h / c : 0, e: m ? e / m : null, l: m && l > m / 2 ? 1 : 0 }); }
    return { load: L, hour: secs > 600 ? L / secs * 3600 : 0, thirds: thirds(b.hh, B), run: ri[1] > 60 ? ri[0] / ri[1] : 0, lift: li[1] > 60 ? li[0] / li[1] : 0, cap: capacity(b.vw, B), dr: b.dr, flat: flat(T), te: z.te || 0, tea: z.ta || 0, gl: z.tl || 0, vo2: z.vo || 0, S, max: b.top };
  }

  /* ---------- weeks and seasons ---------- */
  const D0 = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }, on = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); }, gap = (a, b) => Math.round((D0(b) - D0(a)) / DAY);
  // points of each ride. Rides without a pulse get the usual points an hour of the same sport, if there are enough others to tell
  // hours in motion; on snow only the runs count, not the lifts
  const hours = d => d.snow && d.rs?.length ? sum(d.rs.map(r => r.s)) / 3600 : d.s / 3600;
  function points(items, B) { const P = items.filter(i => !NONE[i.d.sp]).map(i => { const f = i.d.f, h = hours(i.d); let L = f ? load(f.hh, B) : 0; if (i.d.np && B.ftp && i.d.sp === 'bike' && i.d.s > 600) L = h * (i.d.np / B.ftp) ** 2 * 100; return { i, L, h, ok: !!f || L > 0, H: f ? thirds(f.hh, B) : null }; }), per = {}; for (const p of P) if (p.ok && p.h > .3) (per[p.i.d.sp] = per[p.i.d.sp] || []).push(p.L / p.h); for (const p of P) if (!p.ok) { const m = per[p.i.d.sp]; if (m?.length > 2) { p.L = med(m) * p.h; p.est = 1; } } return P.sort((a, b) => a.i.t - b.i.t); }
  // fitness builds and fades over 42 days, tiredness over 7. A history that starts in the middle would begin at zero and rise for no reason,
  // so it starts at the average of its first six weeks, and those weeks are marked as uncertain
  function curve(P, now = Date.now()) {
    if (!P.length) return null; const t0 = D0(P[0].i.t), n = Math.max(1, gap(t0, now) + 1), d = new Float64Array(n), C = new Float64Array(n), A = new Float64Array(n); for (const p of P) { const k = gap(t0, p.i.t); if (k >= 0 && k < n) d[k] += p.L; }
    const m = Math.min(42, n), s0 = n >= 14 ? sum(Array.from(d.slice(0, m))) / m : 0, kc = 1 - Math.exp(-1 / 42), ka = 1 - Math.exp(-1 / 7); let c = s0, a = s0; for (let i = 0; i < n; i++) { c += (d[i] - c) * kc; a += (d[i] - a) * ka; C[i] = c; A[i] = a; } return { t0, n, d, C, A, warm: Math.min(n, 42), at: t => clamp(gap(t0, t), 0, n - 1), day: i => on(t0, i) };
  }
  // where the body stands today: tiredness against what it is used to
  function state(K) { const i = K.n - 1; if (K.n < 28 || K.C[i] < 3) return 'new'; const q = K.A[i] / K.C[i]; return q > 1.5 ? 'strain' : q > 1.15 ? 'build' : q > .8 ? 'hold' : q > .5 ? 'fresh' : 'fade'; }
  // capacity readings over time: from the watch, or worked out here. A watch repeats its last value until it has a new one, so only changes count. Each sport is a scale of its own
  function readings(items, B) { const o = {}, was = {}; for (const i of items.slice().sort((a, b) => a.t - b.t)) { const sp = i.d.sp; if (NONE[sp] || i.d.snow) continue; const G = i.d.vo; if (G && G !== was[sp] && (was[sp] = G)) (o[sp + ':g'] = o[sp + ':g'] || []).push({ t: i.t, v: G, w: 4, i }); const c = i.d.f && capacity(i.d.f.vw, B); if (c) (o[sp + ':e'] = o[sp + ':e'] || []).push({ t: i.t, v: c.v, w: Math.min(4, c.n), i }); } for (const k in o) o[k].sort((a, b) => a.t - b.t); return o; }
  // a calm line through scattered readings: near days count most, and values far off count little
  function smooth(L, ts, bw = 30) { let R = L.map(() => 1); const at = t => { let s = 0, x = 0, y = 0, xx = 0, xy = 0; L.forEach((l, k) => { const u = (l.t - t) / DAY / bw, w = Math.exp(-u * u / 2) * l.w * R[k]; s += w; x += w * u; y += w * l.v; xx += w * u * u; xy += w * u * l.v; }); if (s < 1e-9) return NaN; const den = s * xx - x * x + s * s * .35; return y / s - (x / s) * ((s * xy - x * y) / den); }; for (let k = 0; k < 2; k++) { const e = L.map(l => Math.abs(l.v - at(l.t))), m = med(e) * 4.5 + .4; R = e.map(q => q < m ? (1 - (q / m) ** 2) ** 2 : .02); } return ts.map(at); }
  // did it really change? The middle of all slopes between pairs of rides, and how far that moves when rides are drawn again at random
  function trend(L, a, b) {
    L = L.filter(l => l.t >= a && l.t <= b); const n = L.length; if (n < 5) return { n, k: 'few' }; const span = (L[n - 1].t - L[0].t) / DAY; if (span < 28) return { n, k: 'few' }; const slope = Q => { const s = []; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) { const d = (Q[j].t - Q[i].t) / DAY; if (Math.abs(d) >= 5) s.push((Q[j].v - Q[i].v) / d); } return s.length ? med(s) : 0; }; if (n > 90) { const q = n / 90; L = Array.from({ length: 90 }, (_, i) => L[Math.floor(i * q)]); }
    const k = slope(L), base = med(L.map(l => l.v - k * (l.t - L[0].t) / DAY)); let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, S = []; for (let q = 0; q < 160; q++) S.push(slope(Array.from({ length: L.length }, () => L[Math.floor(rnd() * L.length)]).sort((x, y) => x.t - y.t))); S.sort((x, y) => x - y); const pc = v => v * span / base * 100, lo = pc(S[8]), hi = pc(S[151]), p = pc(k);
    return { n, p, lo, hi, from: base, to: base + k * span, k: lo > 0 && p >= 1.5 ? 'up' : hi < 0 && p <= -1.5 ? 'down' : lo > -5 && hi < 5 ? 'same' : 'open' };
  }
  // the best series to judge by: the watch's own values if there are enough, else the sport with most readings
  function judge(R, a, b) { let o = null; for (const k in R) { const n = R[k].filter(l => l.t >= a && l.t <= b).length; if (n < 2) continue; const s = n * (k.endsWith(':g') ? 3 : k.startsWith('foot') ? .5 : 1); if (!o || s > o.s) o = { s, k, sp: k.split(':')[0], g: k.endsWith(':g'), L: R[k], n }; } return o && { ...o, T: trend(o.L, a, b) }; }
  // half years as the body lives them: May to October, November to April
  function half(t) { const d = new Date(t), m = d.getMonth(), y = d.getFullYear(), s = m > 3 && m < 10, q = m < 4 ? y - 1 : y; return s ? { k: y * 2, s, y, a: new Date(y, 4, 1).getTime(), b: new Date(y, 10, 1).getTime() - 1 } : { k: q * 2 + 1, s, y: q, a: new Date(q, 10, 1).getTime(), b: new Date(q + 1, 4, 1).getTime() - 1 }; }
  function weeks(P, a, b) { const m = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7).getTime(); }, o = []; for (let t = m(a); t <= b; t = on(t, 7)) o.push({ t, L: 0, h: 0, z: [0, 0, 0], sp: {}, n: 0 }); for (const p of P) { const w = o.length && o[Math.round((m(p.i.t) - o[0].t) / DAY / 7)]; if (!w || p.i.t < o[0].t) continue; w.L += p.L; w.h += p.h; w.n++; w.sp[p.i.d.sp] = (w.sp[p.i.d.sp] || 0) + p.L; if (p.H) p.H.forEach((v, k) => w.z[k] += v); } return o; }
  // the same climb on different days: metres a minute for the pulse it took
  function climbs(items, same, B) { const G = []; for (const i of items) { if (i.d.snow || NONE[i.d.sp] || i.d.sp === 'skate') continue; for (const r of i.d.rs || []) { if (!r.h || !(r.mv > 150) || hrr(r.h, B) < .4) continue; const g = G.find(g => g.sp === i.d.sp && same(g.r, r)), e = { i, r, x: r.dn / r.mv * 60 / hrr(r.h, B) }; if (g) g.L.push(e); else G.push({ sp: i.d.sp, r, L: [e] }); } }
    return G.map(g => { const D = new Map(); for (const e of g.L) { const k = D0(e.i.t), o = D.get(k); if (!o || e.x > o.x) D.set(k, e); } const L = [...D.values()].sort((a, b) => a.i.t - b.i.t); return { sp: g.sp, n: g.L.map(e => e.r.n).find(n => n) || '', r: g.r, L, days: L.length, p: L.length > 1 ? (L[L.length - 1].x / L[0].x - 1) * 100 : 0 }; }).filter(g => g.days > 1 && (g.L[g.days - 1].i.t - g.L[0].i.t) > 7 * DAY).sort((a, b) => b.days * b.r.dn - a.days * a.r.dn); }
  return { pulse, brief, ride, body, load, thirds, rate, cost, climbW, capacity, windows, mean, points, curve, state, readings, smooth, trend, judge, half, weeks, climbs, flat, hrr, NONE };
})();
if (typeof module !== 'undefined') module.exports = Fit;
