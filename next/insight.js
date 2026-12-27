// Ridgeline insight: the best moments of a ride, how hard it was, and how a whole season adds up. Runs on this device only.
const Insight = (() => {
  const VER = 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, sum = a => a.reduce((x, y) => x + y, 0), r0 = Math.round;
  const dur = s => { s = r0(s); const h = s / 3600 | 0, m = (s / 60 | 0) % 60; return h ? $t('{t} h', { t: `${h}:${String(m).padStart(2, '0')}` }) : $t('{t} min', { t: m >= 10 ? m : `${m}:${String(s % 60).padStart(2, '0')}` }); };
  const km = m => m >= 9950 ? r0(m / 1000) + ' km' : $n(m / 1000, 1) + ' km';

  /* ---------- windows along a ride ---------- */
  // best stretch of a fixed time (key: t) or length (key: dist): score(i, j) is maximised, ok(i, j) may refuse it
  function best(T, key, size, score, ok, i0 = 0, i1 = T.n - 1) { let j = i0, o = null; const K = T[key]; for (let i = i0; i < i1; i++) { if (j < i) j = i; while (j < i1 && K[j] - K[i] < size) j++; if (K[j] - K[i] < size) break; if (K[j] - K[i] > size * 1.6 + 2 || ok && !ok(i, j)) continue; const s = score(i, j); if (isFinite(s) && (!o || s > o.s)) o = { s, i, j }; } return o; }
  // running total of a sensor over time; a gap counts as nothing
  const integral = (T, a) => { const o = new Float64Array(T.n); for (let i = 1; i < T.n; i++) { const dt = T.t[i] - T.t[i - 1]; o[i] = o[i - 1] + (T.brk[i] ? 0 : a[i] * dt); } return o; };
  const gaps = T => { const o = new Uint16Array(T.n); for (let i = 1; i < T.n; i++) o[i] = o[i - 1] + (T.brk[i] || T.rode && (T.segs[T.s[i]].k === 'L') !== (T.segs[T.s[i - 1]].k === 'L') ? 1 : 0); return o; };

  /* ---------- turns on snow ---------- */
  // heading swings left and right around the general direction. One point a second shows medium and long turns; short ones are missed
  function turns(T) {
    if (!T.snow || !T.rx) return null; const dts = []; for (let i = 1; i < T.n; i += 7) dts.push(T.t[i] - T.t[i - 1]); dts.sort((a, b) => a - b); if (dts[dts.length >> 1] > 1.5) return null;
    let n = 0, tm = 0, lt = 0, rt = 0; const rad = [];
    for (const g of T.segs) { if (g.k !== 'R') continue; g.turns = 0; const H = [], at = []; let p = null, u = 0; const flush = () => { if (H.length > 8) scan(); H.length = at.length = 0; p = null; };
      const scan = () => { const m = H.length, tr = H.map((_, i) => { let s = 0, c = 0; for (let k = -7; k <= 7; k++) if (H[i + k] != null) { const w = Math.exp(-k * k / 24); s += H[i + k] * w; c += w; } return s / c; }), d = H.map((h, i) => h - tr[i]), TH = 7 * Math.PI / 180; let dir = 0, hi = 0, lo = 0, last = null; const mark = (i, sg) => { if (last != null) { const s = T.t[at[i]] - T.t[at[last]], a = Math.abs(H[i] - H[last]), L = T.dist[at[i]] - T.dist[at[last]]; if (s >= 1 && s < 14 && a > .2) { n++; g.turns++; if (sg > 0) rt += s; else lt += s; rad.push(L / a); } } last = i; };
        for (let i = 1; i < m; i++) { if (d[i] > d[hi]) hi = i; if (d[i] < d[lo]) lo = i; if (dir >= 0 && d[hi] - d[i] > TH * 2) { mark(hi, 1); dir = -1; lo = i; } else if (dir <= 0 && d[i] - d[lo] > TH * 2) { mark(lo, -1); dir = 1; hi = i; } } };
      for (let i = g.i0 + 1; i < g.i1; i++) { const dx = T.rx[i + 1] - T.rx[i - 1], dz = T.rz[i + 1] - T.rz[i - 1]; if (T.brk[i] || T.brk[i + 1] || T.v[i] < 12 || Math.hypot(dx, dz) < 3) { flush(); continue; } let h = Math.atan2(dz, dx); if (p != null) { while (h + u - p > Math.PI) u -= 2 * Math.PI; while (h + u - p < -Math.PI) u += 2 * Math.PI; } h += u; p = h; H.push(h); at.push(i); tm += T.t[i] - T.t[i - 1]; } flush(); }
    if (n < 6 || tm < 60) return null; rad.sort((a, b) => a - b); return { n, min: n / (tm / 60), r: rad[rad.length >> 1], left: lt / (lt + rt) };
  }

  /* ---------- effort ---------- */
  const share = (T, a, lows, live) => { const s = new Array(lows.length).fill(0); let all = 0; for (let i = 1; i < T.n; i++) { if (T.brk[i] || !live(a[i])) continue; const dt = Math.min(20, T.t[i] - T.t[i - 1]); let z = -1; while (z + 1 < lows.length && a[i] >= lows[z + 1]) z++; all += dt; if (z >= 0) s[z] += dt; } return { s, all }; };
  function heart(T, zo, max) {
    const live = v => v > 35; let mx = 0, a = 0, w = 0; for (let i = 1; i < T.n; i++) if (live(T.h[i]) && !T.brk[i]) { const dt = Math.min(20, T.t[i] - T.t[i - 1]); a += T.h[i] * dt; w += dt; mx = Math.max(mx, T.h[i]); } if (w < 300) return null;
    const own = max > 0, file = !own && zo?.hz?.length >= 5 && zo.hz.every((v, i) => !i || v > zo.hz[i - 1]) ? zo.hz : null, M = own ? max : zo?.hr || 0; return { avg: a / w, max: mx, M, file, zones(lim) { const m = M || lim, lows = file ? file.slice(0, 5) : [.5, .6, .7, .8, .9].map(k => r0(m * k)); return { ...share(T, T.h, lows, live), lows, from: own ? 'own' : file || zo?.hr ? 'garmin' : 'guess', m }; } };
  }
  function power(T, zo) {
    const P = T.p; if (!P) return null; let live = 0; for (let i = 0; i < T.n; i++) if (P[i] > 0) live++; if (live < 120) return null; const I = integral(T, P), G = gaps(T), mean = s => { const b = best(T, 't', s, (i, j) => (I[j] - I[i]) / (T.t[j] - T.t[i]), (i, j) => G[i] === G[j]); return b && b.s; };
    let mv = 0, f = 0, m = 0, j = 0; for (let i = 1; i < T.n; i++) { if (T.brk[i]) continue; const dt = T.t[i] - T.t[i - 1]; if (T.v[i] > 3 || P[i] > 0) mv += dt; while (T.t[i] - T.t[j] > 30) j++; const s = T.t[i] - T.t[j]; if (s >= 25) { f += ((I[i] - I[j]) / s) ** 4 * dt; m += dt; } }
    const np = m > 600 ? (f / m) ** .25 : null, ftp = zo?.ftp || 0, lows = ftp ? [0, .55, .75, .9, 1.05, 1.2].map(k => k * ftp) : null; return { avg: I[T.n - 1] / Math.max(1, mv), np, kj: I[T.n - 1] / 1000, ftp, best: [[5, '5 s'], [60, '1 min'], [300, '5 min'], [1200, '20 min']].map(([s, l]) => [l, mean(s)]).filter(x => x[1]), z: lows && share(T, P, lows, v => v > 0) };
  }
  function cadence(T) { const C = T.c; if (!C) return null; let a = 0, w = 0, mv = 0; for (let i = 1; i < T.n; i++) { if (T.brk[i]) continue; const dt = Math.min(20, T.t[i] - T.t[i - 1]); if (T.v[i] > (T.foot ? 1 : 5)) mv += dt; if (C[i] > 20) { a += C[i] * dt; w += dt; } } if (T.foot) return w < 300 ? null : { avg: a / w * 2, steps: a / 30 }; return w < 300 ? null : { avg: a / w, ped: clamp(w / Math.max(1, mv), 0, 1) }; }

  // standing still, or hardly moving, for at least five minutes on the way
  function rest(T) { let o = null, j = 0; for (let i = 0; i < T.n; i++) { if (j < i) j = i; while (j + 1 < T.n && T.segs[T.s[j + 1]].k !== 'L' && Math.hypot(T.x[j + 1] - T.x[i], T.z[j + 1] - T.z[i]) < 35) j++; const s = T.t[j] - T.t[i]; if (T.dist[i] > 300 && T.total - T.dist[j] > 300 && s >= 300 && (!o || s > o.s)) o = { s, i, j }; } return o; }
  const pace = s => `${s / 60 | 0}:${String(r0(s) % 60).padStart(2, '0')}`;

  /* ---------- best moments ---------- */
  function moments(T, A) {
    const o = [], G = gaps(T), seg = i => T.segs[T.s[i]], add = (id, n, val, sub, i, j, cam, tp) => { if (i != null && j > i) o.push({ id, n, val, sub, t0: T.t[i], t1: T.t[j], tp: tp ?? T.t[(i + j) >> 1], cam }); };
    // the moment of highest heart rate, on snow while riding rather than on a lift
    const peak = (i, j) => { let m = -1; for (let k = i; k <= j; k++) if ((!T.snow || seg(k).k === 'R') && (m < 0 || T.h[k] > T.h[m])) m = k; return m < 0 ? (i + j) >> 1 : m; };
    const lim = T.snow ? 45 : 33, run = (i, j) => G[i] === G[j] && (!T.snow || T.s[i] === T.s[j] && seg(i).k === 'R');
    const sp = best(T, 't', 5, (i, j) => (T.dist[j] - T.dist[i]) / (T.t[j] - T.t[i]), (i, j) => run(i, j) && (T.dist[j] - T.dist[i]) / (T.t[j] - T.t[i]) < lim); if (sp && sp.s > 4 && !T.foot) add('speed', $t('Top speed'), r0(sp.s * 3.6) + ' km/h', $t('held for 5 seconds'), sp.i, sp.j, 'cls');
    const top = T.e.reduce((m, v, i) => v > T.e[m] ? i : m, 0), max = (l, f) => l.reduce((m, g) => !m || f(g) > f(m) ? g : m, null);
    if (T.snow) { const R = T.segs.filter(g => g.k === 'R' && g.dn > 40 && g.d > 200);
      if (R.length) { const v = max(R, g => g.dn), l = max(R, g => g.d); add('drop', $t(v === l ? 'Longest run' : 'Biggest drop'), r0(v.dn) + ' m', `${v.n}, ${km(v.d)}`, v.i0, v.i1, 'drn', T.t[v.i0] + (T.t[v.i1] - T.t[v.i0]) * .35); if (l !== v) add('long', $t('Longest run'), km(l.d), $t('{n}, {d} m down', { n: l.n, d: r0(l.dn) }), l.i0, l.i1, 'drn', T.t[l.i0] + (T.t[l.i1] - T.t[l.i0]) * .5);
        const st = best(T, 'dist', 120, (i, j) => (T.e[i] - T.e[j]) / (T.dist[j] - T.dist[i]), run); if (st && st.s > .2) add('steep', $t('Steepest pitch'), r0(Math.atan(st.s) * 57.296) + '°', $t('average over {d} m', { d: 120 }), st.i, st.j, 'cls');
        const laps = R.filter(g => g.lap?.length > 2), f = laps.length && laps.map(g => g.lap.reduce((a, b) => b.t1 - b.t0 < a.t1 - a.t0 ? b : a)).sort((a, b) => b.lap.length - a.lap.length)[0]; if (f) add('lap', $t('Fastest lap'), dur(f.t1 - f.t0), $t('{n}, best of {c}', { n: f.n, c: f.lap.length }), f.i0, f.i1, 'cls', f.t0 + (f.t1 - f.t0) * .4);
        const tw = max(R.filter(g => g.turns > 9 && g.move > 40), g => g.turns / g.move); if (tw) add('turns', $t('Most turns'), $t('{n} turns', { n: tw.turns }), $t('{n}, {c} a minute', { n: tw.n, c: r0(tw.turns / tw.move * 60) }), tw.i0, tw.i1, 'cls', T.t[tw.i0] + (T.t[tw.i1] - T.t[tw.i0]) * .5); } }
    else { const C = T.segs.filter(g => g.k === 'C' && g.up > 60), D = T.segs.filter(g => g.k === 'D' && g.d > 1200 && g.move > 60), c = max(C, g => g.up); if (c) add('climb', $t('Biggest climb'), '+' + r0(c.up) + ' m', $t('{n}, {p}% over {d}', { n: c.n, p: $n(c.up / c.d * 100, 1), d: km(c.d) }), c.i0, c.i1, 'drn', T.t[c.i0] + (T.t[c.i1] - T.t[c.i0]) * .8);
      const RL = T.foot ? 100 : 250, st = best(T, 'dist', RL, (i, j) => (T.e[j] - T.e[i]) / (T.dist[j] - T.dist[i]), (i, j) => G[i] === G[j]); if (st && st.s > (T.foot ? .10 : .045)) add('steep', $t(T.foot ? 'Steepest climb' : 'Steepest ramp'), r0(st.s * 100) + '%', $t('average over {d} m', { d: RL }), st.i, st.j, 'cls');
      if (T.foot) { const d = max(T.segs.filter(g => g.k === 'D' && g.dn > 60), g => g.dn); if (d) add('down', $t('Longest descent'), '−' + r0(d.dn) + ' m', $t('{n}, {d}', { n: d.n, d: km(d.d) }), d.i0, d.i1, 'drn', T.t[d.i0] + (T.t[d.i1] - T.t[d.i0]) * .4);
        const k = T.total > 3000 && best(T, 'dist', 1000, (i, j) => -(T.t[j] - T.t[i]), (i, j) => G[i] === G[j]); if (k) add('five', $t('Fastest kilometre'), pace(-k.s), $t('minutes per kilometre'), k.i, k.j, 'cls'); const b = rest(T); if (b) add('rest', $t('Longest break'), dur(b.s), $t('at {n} m', { n: r0(T.e[b.i]) }), b.i, b.j, 'drn', T.t[b.i]); }
      const d = T.foot ? null : max(D, g => g.d / g.move); if (d) add('down', $t('Fastest descent'), r0(d.d / d.move * 3.6) + ' km/h', $t('{n}, average over {d}', { n: d.n, d: km(d.d) }), d.i0, d.i1, 'cls', T.t[d.i0] + (T.t[d.i1] - T.t[d.i0]) * .45);
      if (T.total > 12000 && !T.foot) { const k = best(T, 'dist', 5000, (i, j) => -(T.t[j] - T.t[i]), (i, j) => T.e[j] > T.e[i] - 60); if (k) add('five', $t('Fastest 5 km'), dur(-k.s), $t('{v} km/h without a big drop', { v: $n(18000 / -k.s, 1) }), k.i, k.j, 'drn'); }
      if (A.power) { const I = integral(T, T.p), b = best(T, 't', 300, (i, j) => (I[j] - I[i]) / (T.t[j] - T.t[i]), (i, j) => G[i] === G[j]); if (b) add('hard', $t('Strongest 5 minutes'), r0(b.s) + ' W', $t('average power'), b.i, b.j, 'cls'); } }
    if (!A.power && A.heart) { const I = integral(T, T.h), b = best(T, 't', 300, (i, j) => (I[j] - I[i]) / (T.t[j] - T.t[i]), (i, j) => G[i] === G[j] && (!T.snow || seg((i + j) >> 1).k !== 'L')); if (b && b.s > 60) add('hard', $t('Hardest 5 minutes'), r0(b.s) + ' bpm', $t('average heart rate'), b.i, b.j, 'cls', T.t[peak(b.i, b.j)]); }
    add('high', $t('Highest point'), r0(T.e[top]) + ' m', $t('above sea level'), Math.max(0, top - 5), Math.min(T.n - 1, top + 5), 'cin', T.t[top]);
    return o.sort((a, b) => a.tp - b.tp);
  }
  function analyse(T, raw, max) { const A = { turns: turns(T), heart: heart(T, raw.zo, max), power: power(T, raw.zo), cad: T.snow ? null : cadence(T) }; for (const g of T.segs) if (g.k === 'C' && g.move > 120) { g.vam = g.up / g.move * 3600; g.pct = g.up / Math.max(1, g.d) * 100; } A.best = moments(T, A); return A; }

  /* ---------- seasons ---------- */
  // what is kept of each ride for the season: numbers, records and a thin outline of the track
  function digest(T, raw, A) {
    let dn = 0, d = 0; for (const g of T.segs) if (g.k === 'R') { dn += g.dn; d += g.d; } const pts = []; let L = -1e9, a = 90, b = -90, c = 180, e = -180; const st = Math.max(40, T.ext / 70); for (let i = 0; i < T.n; i++) { a = Math.min(a, raw.la[i]); b = Math.max(b, raw.la[i]); c = Math.min(c, raw.lo[i]); e = Math.max(e, raw.lo[i]); if (T.dist[i] - L > st || T.brk[i]) { L = T.dist[i]; pts.push(+raw.la[i].toFixed(4), +raw.lo[i].toFixed(4)); } } const k = Math.max(1, Math.ceil(pts.length / 2 / 260)), o = []; for (let i = 0; i < pts.length; i += 2 * k) o.push(pts[i], pts[i + 1]);
    const el = T.t[T.n - 1], C = T.segs.filter(g => g.k === 'C').reduce((m, g) => Math.max(m, g.up), 0), M = Object.fromEntries(A.best.map(h => [h.id, h])); return { v: VER, snow: T.snow, foot: T.foot, km: +((T.snow ? d : T.total) / 1000).toFixed(1), up: r0(T.snow ? 0 : T.up), dn: r0(dn), s: r0(T.snow ? el : T.move || el), runs: T.segs.filter(g => g.k === 'R').length, vmax: M.speed ? parseFloat(M.speed.val) : 0, tv: M.speed && r0(M.speed.tp), climb: r0(C), tc: M.climb && r0(M.climb.tp), drop: M.drop ? r0(parseFloat(M.drop.val)) : 0, td: M.drop && r0(M.drop.tp), high: r0(Math.max(...T.segs.map(g => Math.max(g.h0, g.h1)), T.e[T.n >> 1])), hr: A.heart ? r0(A.heart.max) : 0, box: [a, b, c, e], tr: o };
  }
  // bike years follow the calendar, winters run from July to June
  const winter = t => { const d = new Date(t), y = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); return { k: y, n: `${y}/${String((y + 1) % 100).padStart(2, '0')}` }; }, year = t => { const y = new Date(t).getFullYear(); return { k: y, n: String(y) }; };
  const period = (t, snow) => snow ? winter(t) : year(t);
  const clean = n => String(n || '').replace(/\b(e-?bike|road|gravel|mountain|track|city|resort|backcountry|unpaved|commuting|indoor)\b[/\s-]*/gi, '').replace(/\b(cycling|biking|bike|ride|riding|hiking|hike|walking|walk|trekking|trek|mountaineering|snowshoeing|snowboarding|skiing|snowboard|ski|activity|training|workout|morning|afternoon|evening|lunch|night)\b/gi, '').replace(/(országúti|terep|gravel|hegyi|elektromos|városi|üdülőközponti|síközponti)?\s*(kerékpározás|kerékpár|bringázás|síelés|sízés|hódeszkázás|snowboardozás|gyalogtúra|gyalogtúrázás|túrázás|gyaloglás|kirándulás|séta)/gi, ' ').replace(/[\d_./-]{4,}|[/|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,–-]+|[\s,–-]+$/g, '');
  const dirs = () => $t('N NE E SE S SW W NW').split(' ');
  const dist = (a, b) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos(a[0] * .01745));
  // rides whose ground overlaps enough to share one 3D map
  function places(items) { const P = []; for (const it of [...items].sort((a, b) => span(a.d.box) - span(b.d.box))) { const c = mid(it.d.box); let p = null, bd = 16; for (const q of P) { const d = dist(c, mid(q.box)), u = join(q.box, it.d.box); if (d < bd && span(u) < Math.max(30, span(it.d.box) * 1.1)) { bd = d; p = q; } } if (p) { p.items.push(it); p.box = join(p.box, it.d.box); } else P.push({ box: [...it.d.box], items: [it] }); }
    for (const p of P) { const m = new Map(); for (const it of p.items) { const n = clean(it.name); if (n) m.set(n, (m.get(n) || 0) + 1); } const c = mid(p.box), n = [...m].sort((a, b) => b[1] - a[1])[0]; p.name = n ? n[0] : `${$n(Math.abs(c[0]), 2)}° ${dirs()[c[0] < 0 ? 4 : 0]}, ${$n(Math.abs(c[1]), 2)}° ${dirs()[c[1] < 0 ? 6 : 2]}`; p.items.sort((a, b) => b.t - a.t); } return P.sort((a, b) => b.items.length - a.items.length || b.items[0].t - a.items[0].t); }
  const mid = b => [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2], join = (a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])], span = b => dist([b[0], b[2]], [b[1], b[3]]);
  function season(items, snow, foot) { const S = k => sum(items.map(i => i.d[k] || 0)), top = k => items.reduce((m, i) => (i.d[k] || 0) > (m ? m.d[k] : 0) ? i : m, null), days = new Set(items.map(i => new Date(i.t).toDateString())).size, M = new Array(12).fill(0); for (const i of items) M[new Date(i.t).getMonth()] += snow ? i.d.dn : i.d.km; return { n: items.length, days, km: S('km'), up: S('up'), dn: S('dn'), s: S('s'), runs: S('runs'), months: snow ? [...M.slice(6), ...M.slice(0, 6)] : M, rec: snow ? [['vmax', 'Top speed', i => i.d.vmax + ' km/h', 'tv'], ['dn', 'Most metres down', i => i.d.dn + ' m'], ['drop', 'Biggest single drop', i => i.d.drop + ' m', 'td'], ['high', 'Highest point', i => i.d.high + ' m']].map(([k, n, f, t]) => { const i = top(k); return i && { n: $t(n), val: f(i), it: i, tp: t && i.d[t] }; }).filter(Boolean) : (foot ? [['km', 'Longest hike', i => $n(i.d.km, 1) + ' km'], ['up', 'Most climbing', i => i.d.up + ' m'], ['climb', 'Biggest climb', i => '+' + i.d.climb + ' m', 'tc'], ['high', 'Highest point', i => i.d.high + ' m']] : [['km', 'Longest ride', i => $n(i.d.km, 1) + ' km'], ['up', 'Most climbing', i => i.d.up + ' m'], ['climb', 'Biggest climb', i => '+' + i.d.climb + ' m', 'tc'], ['vmax', 'Top speed', i => i.d.vmax + ' km/h', 'tv']]).map(([k, n, f, t]) => { const i = top(k); return i && { n: $t(n), val: f(i), it: i, tp: t && i.d[t] }; }).filter(Boolean) }; }
  return { VER, analyse, digest, period, places, season, clean, dur, km, join, mid, span };
})();
if (typeof module !== 'undefined') module.exports = Insight;
