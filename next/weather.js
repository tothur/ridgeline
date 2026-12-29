// The weather of the ride: hourly history from Open-Meteo (CC BY 4.0), asked for a rough location only.
const Weather = (() => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, H = 36e5, DAY = 864e5, BACK = 14;
  const VARS = ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'wind_speed_10m', 'wind_direction_10m'];
  const iso = t => new Date(t).toISOString().slice(0, 10);
  // position rounded to a tenth of a degree (about 10 km), height to 100 m
  function url(base, la, lo, el, a, b) { return `${base}?latitude=${la.toFixed(1)}&longitude=${lo.toFixed(1)}&elevation=${el}&start_date=${iso(a)}&end_date=${iso(b)}&hourly=${VARS.join()}&timezone=GMT`; }
  async function get(la, lo, height, t0, dur) {
    const el = Math.max(0, Math.round(height / 100) * 100), t1 = t0 + dur * 1000, now = Date.now(); if (t0 > now || t0 < Date.UTC(1950, 0, 1)) return null;
    const old = ['https://archive-api.open-meteo.com/v1/archive', 1], recent = ['https://api.open-meteo.com/v1/forecast', 0], age = (now - t1) / DAY;
    for (const [base] of age > 7 ? [old] : [recent, old]) { try { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000), r = await fetch(url(base, la, lo, el, t0 - BACK * DAY, Math.min(t1, now)), { signal: ac.signal, referrerPolicy: 'no-referrer' }); clearTimeout(tm); if (!r.ok) continue; const w = digest((await r.json()).hourly, el, t0, t1); if (w) return w; } catch (e) { console.info('weather', e.message); } }
    return null;
  }
  // keep only the hours of the ride, and what the two weeks before left on the ground
  function digest(h, el, t0, t1) {
    if (!h || !h.time) return null; const T = h.temperature_2m, P = h.precipitation, t = h.time.map(s => Date.parse(s + 'Z')), i0 = Math.floor((t0 - t[0]) / H), i1 = Math.min(t.length - 1, Math.ceil((t1 - t[0]) / H)); if (i0 < 0 || i0 >= t.length || T[i0] == null) return null;
    // water held as snow at every 100 m, by the rain or snow of each hour and the warmth since
    let line = null; for (let z = 0; z <= 4200; z += 100) { let s = 0; for (let i = 0; i <= i0; i++) { if (T[i] == null) continue; const c = T[i] - (z - el) * .0062; if (c < 1) s += P[i] || 0; else s = Math.max(0, s - c * .14); } if (s > 3) { line = z; break; } }
    let wet = 0; for (let i = Math.max(0, i0 - 10); i <= i0; i++) wet = Math.max(0, wet * .84 + (P[i] || 0) * .8); const o = { v: 1, el, h0: t[i0], line, wet: +Math.min(wet, 2).toFixed(2), T: [], P: [], C: [], F: [], W: [], D: [] };
    for (let i = i0; i <= i1; i++) { if (T[i] == null) break; const c = k => clamp((h[k][i] || 0) / 100, 0, 1), lo = c('cloud_cover_low'); o.T.push(T[i]); o.P.push(P[i] || 0); o.C.push(+(1 - (1 - lo) * (1 - .85 * c('cloud_cover_mid')) * (1 - .38 * c('cloud_cover_high'))).toFixed(2)); o.F.push(lo > .85 && h.relative_humidity_2m[i] >= 97 ? 1 : 0); o.W.push(Math.round(h.wind_speed_10m[i] || 0)); o.D.push(h.wind_direction_10m[i] || 0); }
    return o.T.length ? o : null;
  }
  // the weather at a moment and a height. cloud 0..1, fall mm/h, snow: it falls as snow
  function at(w, ms, z) { const f = clamp((ms - w.h0) / H, 0, w.T.length - 1), i = Math.min(w.T.length - 1, f | 0), j = Math.min(w.T.length - 1, i + 1), u = f - i, k = a => mix(a[i], a[j], u), c = k(w.T) - (z - w.el) * .0062, p = k(w.P); let wet = w.wet; for (let q = 0; q <= i; q++) wet = Math.max(0, wet * .84 + w.P[q] * .8); return { c, p, snow: c < 1, cloud: Math.max(k(w.C), Math.min(1, p * 1.6)), fog: k(w.F), wind: k(w.W), dir: w.D[i], wet: c < -1 ? 0 : clamp(wet * 1.4, 0, 1) }; }
  const word = x => x.p > .15 ? (x.p > 3 ? 'heavy ' : x.p < .8 ? 'light ' : '') + (x.snow ? 'snow' : 'rain') : x.fog > .5 ? 'mist' : x.cloud > .85 ? 'overcast' : x.cloud > .55 ? 'mostly cloudy' : x.cloud > .22 ? 'some cloud' : 'clear';
  const cap = s => s[0].toUpperCase() + s.slice(1), dirn = d => $t('N NE E SE S SW W NW').split(' ')[Math.round(d / 45) % 8];
  function sum(w, t0, t1, z0, z1) { let a = 99, b = -99, p = 0, wi = 0, di = 0; const say = []; for (let i = 0; i < w.T.length; i++) { const ms = clamp(w.h0 + i * H, t0, t1), x = at(w, ms, (z0 + z1) / 2); a = Math.min(a, at(w, ms, z1).c); b = Math.max(b, at(w, ms, z0).c); if (w.W[i] > wi) { wi = w.W[i]; di = w.D[i]; } const q = word(x); if (say.at(-1) !== q) say.push(q); } const m = say.length > 3 ? [say[0], say.find(s => /rain|snow/.test(s)) || say[say.length >> 1], say.at(-1)].filter((s, i, l) => l.indexOf(s) === i) : say; a = Math.round(a); b = Math.round(b); const n = v => String(v).replace('-', '−'); return `${cap(m.map(s => $t(s)).join($t(', then ')))}. ${$t(a === b ? '{a} °C' : '{a} to {b} °C', { a: n(a), b: n(b) })}, ${$t('wind up to {v} km/h {d}', { v: wi, d: dirn(di) })}.`; }
  return { get, at, word, sum, digest, url };
})();
if (typeof module !== 'undefined') module.exports = Weather;
