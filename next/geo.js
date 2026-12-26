// Shared by the page and the background worker: vector tiles, triangulation, height sampling.
const Geo = (() => {
  /* ---------- Mapbox vector tiles ---------- */
  function mvt(buf, want) {
    const b = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder(), out = {}; let p = 0;
    const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
    const skip = w => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const n = vi(); p += n; } else p += 4; };
    const value = end => { let v = null; while (p < end) { const t = vi(), f = t >> 3; if (f === 1) { const n = vi(); v = td.decode(b.subarray(p, p + n)); p += n; } else if (f === 2) { v = dv.getFloat32(p, true); p += 4; } else if (f === 3) { v = dv.getFloat64(p, true); p += 8; } else if (f === 6) { const n = vi(); v = n % 2 ? -(n + 1) / 2 : n / 2; } else if (f === 4 || f === 5) v = vi(); else if (f === 7) v = !!vi(); else skip(t & 7); } return v; };
    while (p < b.length) {
      const t = vi(); if (t >> 3 !== 3) { skip(t & 7); continue; }
      const end = vi() + p, L = { ext: 4096, f: [] }, keys = [], vals = [], raw = []; let name = '';
      while (p < end) { const u = vi(), f = u >> 3; if (f === 1) { const n = vi(); name = td.decode(b.subarray(p, p + n)); p += n; } else if (f === 2) { const n = vi(); raw.push([p, p + n]); p += n; } else if (f === 3) { const n = vi(); keys.push(td.decode(b.subarray(p, p + n))); p += n; } else if (f === 4) { const n = vi(), e = p + n; vals.push(value(e)); p = e; } else if (f === 5) L.ext = vi(); else skip(u & 7); }
      if (!want || want.includes(name)) for (const [a, e] of raw) {
        p = a; let type = 0, tags = [], g = null;
        while (p < e) { const u = vi(), f = u >> 3; if (f === 2) { const x = vi() + p; while (p < x) tags.push(vi()); } else if (f === 3) type = vi(); else if (f === 4) { const n = vi(); g = [p, p + n]; p += n; } else skip(u & 7); }
        const pr = {}; for (let i = 0; i + 1 < tags.length; i += 2) pr[keys[tags[i]]] = vals[tags[i + 1]];
        const parts = []; if (g) { p = g[0]; let x = 0, y = 0, cur = null; const zz = () => { const n = vi(); return n % 2 ? -(n + 1) / 2 : n / 2; }; while (p < g[1]) { const c = vi(), id = c & 7, n = c >> 3; if (id === 7) continue; for (let i = 0; i < n; i++) { x += zz(); y += zz(); if (id === 1) { cur = [x, y]; parts.push(cur); } else cur.push(x, y); } } }
        L.f.push({ type, pr, parts });
      }
      p = end; if (!want || want.includes(name)) out[name] = L;
    }
    return out;
  }
  const area = r => { let s = 0; for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) s += (r[j] * r[i + 1] - r[i] * r[j + 1]); return s / 2; };
  // rings of a polygon feature grouped as [outer, hole, hole...]
  function polys(parts) { const o = []; let sg = 0; for (const r of parts) { const a = area(r); if (!a) continue; if (!sg) sg = Math.sign(a); if (Math.sign(a) === sg) o.push([r]); else if (o.length) o[o.length - 1].push(r); } return o; }

  /* ---------- ear clipping with holes, enough for building footprints ---------- */
  function ears(rings) {
    let P = []; const outer = rings[0]; for (let i = 0; i < outer.length; i += 2) P.push([outer[i], outer[i + 1]]); if (area(outer) < 0) P.reverse();
    for (const h of rings.slice(1)) { // join each hole with a bridge to the closest outline point
      const H = []; for (let i = 0; i < h.length; i += 2) H.push([h[i], h[i + 1]]); if (area(h) > 0) H.reverse(); let bd = 1e18, bi = 0, bj = 0;
      for (let i = 0; i < P.length; i++) for (let j = 0; j < H.length; j++) { const d = (P[i][0] - H[j][0]) ** 2 + (P[i][1] - H[j][1]) ** 2; if (d < bd) { bd = d; bi = i; bj = j; } }
      P = [...P.slice(0, bi + 1), ...H.slice(bj), ...H.slice(0, bj + 1), ...P.slice(bi)];
    }
    const out = [], ix = P.map((_, i) => i), cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0, i = 0;
    while (ix.length > 3 && guard < ix.length * 2) {
      const n = ix.length, ia = ix[(i + n - 1) % n], ib = ix[i % n], ic = ix[(i + 1) % n], a = P[ia], b = P[ib], c = P[ic], k = cr(a, b, c); let ok = k > 1e-9;
      if (ok) for (const q of ix) { if (q === ia || q === ib || q === ic) continue; const v = P[q]; if ((v[0] === a[0] && v[1] === a[1]) || (v[0] === c[0] && v[1] === c[1]) || (v[0] === b[0] && v[1] === b[1])) continue; if (cr(a, b, v) >= 0 && cr(b, c, v) >= 0 && cr(c, a, v) >= 0) { ok = false; break; } }
      if (ok || Math.abs(k) <= 1e-9) { if (ok) out.push(ia, ib, ic); ix.splice(i % n, 1); guard = 0; if (i >= ix.length) i = 0; } else { i = (i + 1) % n; guard++; }
    }
    if (ix.length === 3) out.push(...ix); return { P, t: out };
  }

  /* ---------- heights from 512 px terrain tiles ---------- */
  const DEM = (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
  function decode(d) { const h = new Float32Array(262144); for (let j = 0, k = 0; j < 262144; j++, k += 4) h[j] = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; return h; }
  // w x w samples of level z starting at pixel (X, Y); tiles comes from get(z, x, y); a missing neighbour repeats the edge
  function win(get, z, X, Y, w, h = w) {
    const o = new Float32Array(w * h), cx = Math.floor((X + w / 2) / 512), cy = Math.floor((Y + h / 2) / 512), main = get(z, cx, cy); if (!main) return null;
    for (let j = 0; j < h; j++) { const y = Y + j, ty = Math.floor(y / 512); let last = null, lt = 1e9; for (let i = 0; i < w; i++) { const x = X + i, tx = Math.floor(x / 512); if (tx !== lt) { lt = tx; last = tx === cx && ty === cy ? main : get(z, tx, ty); } o[j * w + i] = last ? last[(y - ty * 512) * 512 + x - tx * 512] : main[Math.min(511, Math.max(0, y - cy * 512)) * 512 + Math.min(511, Math.max(0, x - cx * 512))]; } }
    return o;
  }
  // n x m smooth samples (cubic B-spline) at pixel positions X0 + i * st
  function spline(get, z, X0, Y0, st, n) {
    const bx = Math.floor(X0) - 1, by = Math.floor(Y0) - 1, w = Math.ceil(st * (n - 1)) + 5, a = win(get, z, bx, by, w); if (!a) return null;
    const wt = t => { const u = 1 - t; return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6]; }, tmp = new Float32Array(n * w), o = new Float32Array(n * n);
    for (let i = 0; i < n; i++) { const u = X0 + i * st - bx, k = Math.floor(u) - 1, q = wt(u - Math.floor(u)); for (let j = 0; j < w; j++) { const r = j * w + k; tmp[j * n + i] = a[r] * q[0] + a[r + 1] * q[1] + a[r + 2] * q[2] + a[Math.min(r + 3, j * w + w - 1)] * q[3]; } }
    for (let j = 0; j < n; j++) { const v = Y0 + j * st - by, k = Math.floor(v) - 1, q = wt(v - Math.floor(v)), k3 = Math.min(k + 3, w - 1); for (let i = 0; i < n; i++) o[j * n + i] = tmp[k * n + i] * q[0] + tmp[(k + 1) * n + i] * q[1] + tmp[(k + 2) * n + i] * q[2] + tmp[k3 * n + i] * q[3]; }
    return o;
  }
  /* ---------- pictures ---------- */
  const AIR = [
    { n: 'swisstopo', max: 19, box: [45.82, 5.95, 47.81, 10.49], u: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg' },
    { n: 'Lechner Tudásközpont 2016, openstreetmap.hu', max: 18, box: [45.73, 16.11, 48.59, 22.9], u: 'https://orto1.tile.openstreetmap.hu/fomi_2016/{z}/{x}/{y}.webp' },
    { n: 'basemap.at', max: 19, box: [46.37, 9.53, 49.02, 17.16], u: 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg' }];
  const S2 = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg', url = (u, z, x, y) => u.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  const airAt = (la, lo) => AIR.filter(a => la > a.box[0] && la < a.box[2] && lo > a.box[1] && lo < a.box[3]);
  async function img(u, ms = 20000) { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) return r.status === 404 || r.status === 204 ? 404 : null; const b = await r.blob(); return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(b)); } catch (e) { return null; } finally { clearTimeout(k); } }
  return { mvt, area, polys, ears, DEM, decode, win, spline, AIR, S2, url, airAt, img };
})();
if (typeof module !== 'undefined') module.exports = Geo;
