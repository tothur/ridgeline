// Ridgeline sun and snow: how long the sun reaches every spot, how much snow is left, and where the wind has carried it.
// Used by the page and, for the slow part (the horizon around every point), as a worker of its own.
const Pack = (() => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, RAD = Math.PI / 180, H = 36e5, DAY = 864e5, DIRS = 32;

  /* ---------- horizon ---------- */
  // tangent of the skyline seen from every point in 32 directions. hi: n×n heights over E metres, ho: the wider surroundings over EO
  function horizon({ hi, n, E, ho, no, EO }) {
    const out = new Float32Array(n * n * DIRS), c = E / n, smp = (g, m, S, x, z) => { const u = clamp((x / S + .5) * m - .5, 0, m - 1.001), v = clamp((z / S + .5) * m - .5, 0, m - 1.001), i = u | 0, j = v | 0, f = u - i, q = v - j, k = j * m + i; return (g[k] * (1 - f) + g[k + 1] * f) * (1 - q) + (g[k + m] * (1 - f) + g[k + m + 1] * f) * q; };
    const D = []; for (let d = c * .9; d < EO * .7; d = d * 1.13 + c * .15) D.push(d); const lim = E * .497; let top = -1e9; for (const v of ho) if (v > top) top = v; for (const v of hi) if (v > top) top = v;
    for (let a = 0; a < DIRS; a++) { const sx = Math.sin(a / DIRS * 2 * Math.PI), sz = -Math.cos(a / DIRS * 2 * Math.PI); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * c - E / 2, z = (j + .5) * c - E / 2, h = hi[j * n + i] + 2; let t = -.2; for (const d of D) { if ((top - h) / d < t) break; const X = x + sx * d, Z = z + sz * d, m = Math.max(Math.abs(X), Math.abs(Z)); if (m > EO * .5) break; const y = (m < lim ? smp(hi, n, E, X, Z) : smp(ho, no, EO, X, Z)) - d * d * 6.8e-8, k = (y - h) / d; if (k > t) t = k; } out[(j * n + i) * DIRS + a] = t; } }
    return out;
  }
  // skyline of one point towards an azimuth, 0 = north, clockwise
  const sky = (hz, k, az) => { const f = ((az / (2 * Math.PI) % 1) + 1) % 1 * DIRS, i = f | 0, q = f - i, b = k * DIRS; return hz[b + i % DIRS] * (1 - q) + hz[b + (i + 1) % DIRS] * q; };

  /* ---------- sun ---------- */
  // where the sun stands through one day. sunAt gives a unit vector: x east, y up, z south
  function track(day, sunAt, step = 10) { const L = []; for (let m = 0; m < 1440; m += step) { const s = sunAt(day + m * 6e4); if (s[1] > .004) L.push({ m, s, az: Math.atan2(s[0], -s[2]), t: s[1] / Math.hypot(s[0], s[2]) }); } return L; }
  const hours = (hz, n, L, step = 10) => { const o = new Float32Array(n * n); for (let k = 0; k < n * n; k++) { let c = 0; for (const q of L) if (q.t > sky(hz, k, q.az)) c++; o[k] = c * step / 60; } return o; };
  // when the sun comes and goes at one point: [from, to] in minutes, several if a ridge gets in between
  function spans(hz, k, L, step = 10) { const o = []; for (const q of L) { if (q.t <= sky(hz, k, q.az)) continue; const p = o[o.length - 1]; if (p && q.m - p[1] <= step) p[1] = q.m; else o.push([q.m, q.m]); } return o.map(p => [p[0], p[1] + step]); }
  // sunshine a slope can get compared with open flat ground on the same days, by its side, its steepness and what stands in front of it
  function gain(hz, hi, n, E, Ls) { const o = new Float32Array(n * n), c = E / n; let flat = 0; for (const L of Ls) for (const q of L) flat += q.s[1]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, a = hi[j * n + Math.max(0, i - 1)], b = hi[j * n + Math.min(n - 1, i + 1)], d = hi[Math.max(0, j - 1) * n + i], e = hi[Math.min(n - 1, j + 1) * n + i], gx = (a - b) / (2 * c), gz = (d - e) / (2 * c), l = 1 / Math.hypot(gx, 1, gz); let s = 0; for (const L of Ls) for (const q of L) if (q.t > sky(hz, k, q.az)) s += Math.max(0, (gx * q.s[0] + q.s[1] + gz * q.s[2]) * l); o[k] = flat ? .22 + .78 * clamp(s / flat, 0, 2.6) : 1; } return o; }

  /* ---------- snow on the ground ---------- */
  // Hour by hour since autumn at one height: snow falls when it is cold, settles, and melts with warmth and sunshine (temperature index with
  // radiation, after Hock 1999). W: hourly weather for height el. g: sunshine compared with flat ground. Returns centimetres
  function depth(W, z, g = 1, k = 1, dT = 0) {
    let w = 0, d = 0; const n = W.T.length, dz = z - W.el, pz = k; for (let i = 0; i < n; i++) { const c = W.T[i] - dz * .0062 + dT, p = W.P[i] * pz, f = clamp((2.4 - c) / 1.7, 0, 1), s = p * f;
      if (s > 0) { const r = clamp(100 + 9 * c, 62, 125); w += s; d += s / r; }
      if (w > 0) { if (c > 0) w = Math.max(0, w - c * (.045 + .0006 * W.S[i] * g) - (p - s) * c * .0125); const r = w / Math.max(d, 1e-4), m = c > -.5 ? 420 : 290, q = r + Math.max(0, m - r) * (c > -.5 ? .010 : .004); d = w / Math.max(q, 60); if (c > 0 && w < .5) w = d = 0; } }
    return d * 100;
  }
  // two numbers make the model fit what stations around really measure: how much falls (k) and how warm it is (dT). S: [{z, hs, d km}]
  function fit(W, S) {
    if (!S.length) return { k: 1, dT: 0, n: 0 }; let b = null; for (const dT of [-1.6, -.8, 0, .8, 1.6]) for (const k of [.45, .6, .75, .9, 1, 1.15, 1.35, 1.6, 1.9, 2.3]) { let e = .5 * (Math.log(k) / .5) ** 2 + .5 * (dT / 1.2) ** 2; for (const s of S) { const q = Math.sqrt(depth(W, s.z, 1, k, dT)) - Math.sqrt(s.hs), w = 1 / (1 + (s.d / 12) ** 2); e += w * Math.min(q * q, 20) / 2.2; } if (!b || e < b.e) b = { e, k, dT }; } return { k: b.k, dT: b.dT, n: S.length };
  }
  // depth for every height and sunshine, to be looked up for each point
  const Zs = 24, Gs = [.22, .45, .7, 1, 1.35, 1.8, 2.3];
  function table(W, z0, z1, F) { const st = Math.max(1, (z1 - z0) / (Zs - 1)), t = new Float32Array(Zs * Gs.length); for (let i = 0; i < Zs; i++) for (let j = 0; j < Gs.length; j++) t[i * Gs.length + j] = depth(W, z0 + i * st, Gs[j], F.k, F.dT); return { t, z0, st }; }
  function look(T, z, g) { const u = clamp((z - T.z0) / T.st, 0, Zs - 1.001), i = u | 0, f = u - i; let j = 0; while (j < Gs.length - 2 && g > Gs[j + 1]) j++; const q = clamp((g - Gs[j]) / (Gs[j + 1] - Gs[j]), 0, 1), m = Gs.length, a = T.t; return (a[i * m + j] * (1 - q) + a[i * m + j + 1] * q) * (1 - f) + (a[(i + 1) * m + j] * (1 - q) + a[(i + 1) * m + j + 1] * q) * f; }
  // steep rock holds little snow
  function snowMap(T, hi, gn, n, E) { const o = new Float32Array(n * n), c = E / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, gx = (hi[j * n + Math.min(n - 1, i + 1)] - hi[j * n + Math.max(0, i - 1)]) / (2 * c), gz = (hi[Math.min(n - 1, j + 1) * n + i] - hi[Math.max(0, j - 1) * n + i]) / (2 * c), s = Math.atan(Math.hypot(gx, gz)) / RAD; o[k] = look(T, hi[k], gn[k]) * (1 - .85 * clamp((s - 42) / 18, 0, 1)); } return o; }

  /* ---------- wind ---------- */
  // Which wind moved snow in the last three days. Loose snow starts to drift at about 25 km/h, and what is carried grows with the cube of the speed.
  // Only counts while there is dry snow to carry: fresh, or cold and not yet crusted by warmth
  function blow(W, z, hoursBack = 72) { const n = W.T.length, B = new Float64Array(DIRS); let all = 0, top = 0, dir = 0, loose = 0; const dz = z - W.el; for (let i = 0; i < n; i++) { const c = W.T[i] - dz * .0062, v = W.V[i] * clamp(1 + dz * .0002, .7, 1.5); loose = c > .5 ? loose * .8 : loose * .996 + (c < 1 ? W.P[i] : 0); if (i < n - hoursBack || v < 25 || loose < 1.5) continue; const q = ((v - 20) / 30) ** 3 * Math.min(1, loose / 8); B[Math.round(W.D[i] / 360 * DIRS) % DIRS] += q; all += q; if (v > top) { top = v; dir = W.D[i]; } } let sx = 0, sy = 0; B.forEach((q, i) => { sx += q * Math.sin(i / DIRS * 2 * Math.PI); sy += q * Math.cos(i / DIRS * 2 * Math.PI); }); return { B, all, top: Math.round(top), dir: all ? (Math.atan2(sx, sy) / RAD + 360) % 360 : dir, how: clamp(all / 10, 0, 1) }; }
  // Shelter after Winstral: ground that lies lower than what stands upwind of it collects snow, open ground loses it. −1 stripped to 1 loaded
  function drift(hi, n, E, blow_) { const o = new Float32Array(n * n), c = E / n, act = []; blow_.B.forEach((q, i) => { if (q > blow_.all * .04) act.push([q / blow_.all, Math.sin(i / DIRS * 2 * Math.PI), -Math.cos(i / DIRS * 2 * Math.PI)]); }); if (!act.length) return o; const at = (x, y) => { x = clamp(x, 0, n - 1.001); y = clamp(y, 0, n - 1.001); const i = x | 0, j = y | 0, f = x - i, g = y - j, k = j * n + i; return (hi[k] * (1 - f) + hi[k + 1] * f) * (1 - g) + (hi[k + n] * (1 - f) + hi[k + n + 1] * f) * g; };
    const R = []; for (let d = Math.max(c * .8, 25); d <= Math.max(300, c * 4); d += Math.max(c * .7, 25)) R.push(d); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = hi[j * n + i]; let v = 0; for (const [q, sx, sz] of act) { let s = -2; for (const d of R) s = Math.max(s, (at(i + sx * d / c, j + sz * d / c) - h) / d); const l = (h - at(i - sx * 120 / c, j - sz * 120 / c)) / 120; v += q * (s > .05 ? clamp((s - .05) / .45, 0, 1) * clamp((l + .1) / .3, .15, 1) : -clamp((-s + .02) / .30, 0, 1)); } o[j * n + i] = clamp(v, -1, 1) * blow_.how; } return o; }

  /* ---------- weather and stations ---------- */
  const iso = t => new Date(t).toISOString().slice(0, 10), get = async (u, kind = 'json', ms = 20000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, referrerPolicy: 'no-referrer' }); return r.ok ? kind === 'csv' ? new TextDecoder('windows-1252').decode(await r.arrayBuffer()) : await r.json() : null; } catch { return null; } finally { clearTimeout(t); } };
  // the winter so far, from the start of September; south of the equator from March
  const start = (t, la) => { const d = new Date(t), m = d.getUTCMonth(), y = d.getUTCFullYear(), a = la < 0 ? 2 : 8; return Date.UTC(m >= a ? y : y - 1, a, 1); };
  function hourly(j, t) { const h = j?.hourly; if (!h?.time) return null; const n0 = h.time.length; let n = Math.min(n0, Math.floor((t - Date.parse(h.time[0] + 'Z')) / H) + 1); while (n > 0 && h.temperature_2m[n - 1] == null) n--; if (n < 48) return null; const f = a => Float32Array.from(a.slice(0, n), v => v || 0); return { el: j.elevation, T: f(h.temperature_2m), P: f(h.precipitation), S: f(h.shortwave_radiation), V: f(h.wind_speed_10m), D: f(h.wind_direction_10m), end: Date.parse(h.time[n - 1] + 'Z') }; }
  async function weather(la, lo, el, t) { const a = start(t, la), u = `https://archive-api.open-meteo.com/v1/archive?latitude=${la.toFixed(1)}&longitude=${lo.toFixed(1)}&elevation=${Math.round(el / 100) * 100}&start_date=${iso(a)}&end_date=${iso(t)}&hourly=temperature_2m,precipitation,shortwave_radiation,wind_speed_10m,wind_direction_10m&timezone=GMT`; return hourly(await get(u, 'json', 30000), t); }
  const km = (a, b, c, d) => Math.hypot((a - c) * 111.2, (b - d) * 111.2 * Math.cos(a * RAD));
  // snow depths measured near a place in the last days: Tyrol, Salzburg, South Tyrol and Trentino through avalanche.report, Switzerland through MeteoSwiss
  async function stations(la, lo, now = Date.now(), reach = 35) {
    const S = []; if (la > 45.4 && la < 48.2 && lo > 9.3 && lo < 14.3) { const j = await get('https://static.avalanche.report/weather_stations/stations.geojson'); for (const f of j?.features || []) { const [x, y, z] = f.geometry?.coordinates || [], p = f.properties || {}, d = km(la, lo, y, x); if (p.HS == null || !(p.HS >= 0) || p.HS > 900 || !z || d > reach || now - Date.parse(p.date) > 2 * DAY) continue; S.push({ n: p.name, z, hs: p.HS, d, la: y, lo: x, by: p.operator || '' }); } }
    if (la > 45.7 && la < 47.9 && lo > 5.8 && lo < 10.6) { const R = 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-nime/', t = await get(R + 'ogd-nime_meta_stations.csv', 'csv'), L = (t || '').trim().split(/\r?\n/), h = (L[0] || '').split(';'), c = k => h.indexOf(k), near = L.slice(1).map(l => l.split(';')).map(q => ({ id: q[c('station_abbr')], n: q[c('station_name')], z: +q[c('station_height_masl')], la: +q[c('station_coordinates_wgs84_lat')], lo: +q[c('station_coordinates_wgs84_lon')] })).filter(q => q.id && q.la).map(q => ({ ...q, d: km(la, lo, q.la, q.lo) })).filter(q => q.d < reach).sort((a, b) => a.d - b.d).slice(0, 14);
      await Promise.all(near.map(async q => { const t = await get(`${R}${q.id.toLowerCase()}/ogd-nime_${q.id.toLowerCase()}_d_recent.csv`, 'csv'), L = (t || '').trim().split(/\r?\n/), k = (L[0] || '').split(';').indexOf('hto000d0'); if (k < 0) return; for (const l of L.slice(-5).reverse()) { const v = l.split(';'), m = /(\d+)\.(\d+)\.(\d+)/.exec(v[1] || ''); if (v[k] === '' || v[k] == null || !m || now - Date.UTC(+m[3], m[2] - 1, +m[1]) > 5 * DAY) continue; S.push({ n: q.n, z: q.z, hs: +v[k], d: q.d, la: q.la, lo: q.lo, by: 'MeteoSwiss' }); break; } })); }
    // bare ground high up while there is snow further down: a sensor that is off, or a place the wind keeps clear
    return S.filter(s => !(s.hs < 1 && S.some(o => o.hs > 8 && o.z < s.z))).sort((a, b) => a.d - b.d).slice(0, 16);
  }
  return { DIRS, horizon, sky, track, hours, spans, gain, depth, fit, table, look, snowMap, blow, drift, weather, hourly, stations, start, km };
})();
if (typeof module !== 'undefined') module.exports = Pack;
else if (typeof document === 'undefined' && typeof importScripts === 'function') self.onmessage = e => { const r = Pack.horizon(e.data); self.postMessage(r, [r.buffer]); };
