// Background builder: decodes terrain, and turns one map square at a time into houses, trees and a ground map.
importScripts('geo.js?v=1798215034');
let W = null; const dem = new Map(), vec = new Map(), CZ = 15;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const cv = (w, h) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
const trim = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); };
let demC = null;
function height(z, x, y) { // null when the level does not exist here
  const k = z + '/' + x + '/' + y; let p = dem.get(k); if (p) { dem.delete(k); dem.set(k, p); return p; }
  p = (async () => { const i = await Geo.img(Geo.DEM(z, x, y)); if (!i || i === 404) { if (!i) dem.delete(k); return i === 404 ? 404 : null; } demC = demC || cv(512, 512); demC.drawImage(i, 0, 0, 512, 512); i.close(); return Geo.decode(demC.getImageData(0, 0, 512, 512).data); })();
  dem.set(k, p); trim(dem, 14); return p;
}
function vector(x, y) { const k = x + '/' + y; let p = vec.get(k); if (!p) { p = fetch(Geo.url(W.vec, 14, x, y)).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && b.byteLength ? Geo.mvt(b, ['building', 'landcover', 'landuse', 'water', 'waterway', 'transportation']) : {}).catch(() => { vec.delete(k); return null; }); vec.set(k, p); trim(vec, 9); } return p; }

// smooth height function over one square
async function relief(cx, cy) {
  for (let z = Math.min(14, W.demMax); z >= 8; z--) { const s = 2 ** (CZ - z), tx = Math.floor(cx / s), ty = Math.floor(cy / s), h = await height(z, tx, ty); if (h === 404) { W.demMax = Math.min(W.demMax, Math.max(12, z - 1)); continue; } if (!h) return null;
    const px = 512 / s, n = 129, g = Geo.spline((a, b, c) => b === tx && c === ty ? h : null, z, cx * px - .5, cy * px - .5, px / 128, n);
    return (u, v) => { u = clamp(u * 128, 0, 127.999); v = clamp(v * 128, 0, 127.999); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + n] * (1 - a) + g[k + n + 1] * a) * b; }; }
  return null;
}
async function picture(cx, cy) { // 512 px of the square, from aerial photos or else satellite
  const c = cv(512, 512); let ok = 0;
  if (W.air) { await Promise.all([0, 1, 2, 3].map(async i => { const m = await Geo.img(Geo.url(W.air, CZ + 1, cx * 2 + (i & 1), cy * 2 + (i >> 1))); if (m && m !== 404) { c.drawImage(m, (i & 1) * 256, (i >> 1) * 256, 256, 256); m.close(); ok++; } })); if (ok === 4) return { d: c.getImageData(0, 0, 512, 512).data, sharp: 1 }; }
  const m = await Geo.img(Geo.url(Geo.S2, 13, cx >> 2, cy >> 2)); if (!m || m === 404) return null; c.imageSmoothingQuality = 'high'; c.drawImage(m, (cx & 3) * 64, (cy & 3) * 64, 64, 64, 0, 0, 512, 512); m.close();
  const d = c.getImageData(0, 0, 512, 512).data; for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = 255 * Math.min(1, d[i] / 255 * 1.4) ** .82; return { d, sharp: 0 };
}
const ROAD = { motorway: 13, trunk: 11, primary: 10, secondary: 8.5, tertiary: 7.5, minor: 6, service: 4, track: 3, path: 1.8, raceway: 10, busway: 7, pier: 3 };
const lin = v => (v / 255) ** 2.2, rgb = (a, k = 1) => a.map(v => clamp(Math.round(255 * (clamp(v * k, 0, 1)) ** (1 / 2.2)), 0, 255));
const WALLS = [[.60, .54, .43], [.62, .58, .50], [.56, .47, .32], [.52, .44, .35], [.66, .64, .60], [.44, .41, .38], [.62, .47, .30], [.52, .53, .50]], WOOD = [[.23, .125, .06], [.30, .17, .085], [.17, .10, .055], [.42, .28, .16]];

async function cell(cx, cy) {
  const [vt, H, pic] = await Promise.all([vector(cx >> 1, cy >> 1), relief(cx, cy), picture(cx, cy)]); if (!H || vt === null) return null;
  const L = W.S / 2 ** CZ, ox = (cx & 1), oy = (cy & 1), N = 512; let seed = (cx * 7919 + cy * 104729) % 2147483647 || 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // tile units to square units: 0..1
  const U = (l, v) => v / l.ext * 2 - ox, Vv = (l, v) => v / l.ext * 2 - oy;
  /* ground map: red water, green roads and the rider's own line, blue woods */
  const g = cv(N, N), path = (c, l, f, close) => { c.beginPath(); for (const r of f.parts) { for (let i = 0; i < r.length; i += 2) { const x = U(l, r[i]) * N, y = Vv(l, r[i + 1]) * N; i ? c.lineTo(x, y) : c.moveTo(x, y); } if (close) c.closePath(); } };
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter'; g.lineJoin = g.lineCap = 'round';
  for (const f of vt.landcover?.f || []) if (f.pr.class === 'wood' && f.type === 3) { g.fillStyle = '#00f'; path(g, vt.landcover, f, 1); g.fill('evenodd'); }
  g.globalCompositeOperation = 'lighten';
  for (const f of vt.water?.f || []) if (f.type === 3 && f.pr.brunnel !== 'tunnel') { g.fillStyle = '#f00'; path(g, vt.water, f, 1); g.fill('evenodd'); }
  for (const f of vt.waterway?.f || []) if (f.type === 2 && f.pr.brunnel !== 'tunnel' && f.pr.class !== 'ditch' && f.pr.class !== 'drain') { g.strokeStyle = '#f00'; g.lineWidth = (f.pr.class === 'river' ? 7 : 2.2) / L * N; path(g, vt.waterway, f); g.stroke(); }
  const kept = cv(N, N); kept.lineJoin = kept.lineCap = 'round'; kept.strokeStyle = kept.fillStyle = '#fff'; // no trees here
  for (const f of vt.transportation?.f || []) { const w = ROAD[f.pr.class]; if (f.type !== 2 || f.pr.brunnel === 'tunnel') continue; if (w) { const paved = !/unpaved/.test(f.pr.surface || '') && w > 3.5; g.strokeStyle = paved ? '#0f0' : '#008000'; g.lineWidth = w / L * N; path(g, vt.transportation, f); g.stroke(); } kept.lineWidth = ((w || 6) + 3) / L * N; path(kept, vt.transportation, f); kept.stroke(); }
  if (W.track) { kept.lineWidth = (W.snow ? 13 : 6.5) / L * N; kept.beginPath(); const x0 = (cx / 2 ** CZ - W.u0) * W.S, z0 = (cy / 2 ** CZ - W.v0) * W.S; let on = 0; for (let i = 0; i < W.track.length; i += 2) { const x = (W.track[i] - x0) / L * N, y = (W.track[i + 1] - z0) / L * N; if (W.track[i] === 1e9 || x < -60 || y < -60 || x > N + 60 || y > N + 60) { on = 0; continue; } on ? kept.lineTo(x, y) : kept.moveTo(x, y); on = 1; } kept.stroke(); }

  const roof = cv(256, 256); roof.globalCompositeOperation = 'lighten';
  /* houses */
  const F = [], B = [], push = (x, y, z, u, v, n, ty, c) => { F.push(x, y, z, u, v); B.push(n[0] * 127, n[1] * 127, n[2] * 127, ty, c[0], c[1], c[2], c[3] ?? 255); };
  const alpine = H(.5, .5) > 750; let houses = 0;
  const bl = vt.building; if (bl) for (const f of bl.f) { if (f.type !== 3 || f.pr.hide_3d) continue;
    for (const rings of Geo.polys(f.parts)) { const o = rings[0]; let mx = 0, my = 0; const nP = o.length / 2; for (let i = 0; i < o.length; i += 2) { mx += o[i]; my += o[i + 1]; } mx = U(bl, mx / nP); my = Vv(bl, my / nP); if (mx < 0 || my < 0 || mx >= 1 || my >= 1) continue;
      const R = rings.map(r => { const q = []; for (let i = 0; i < r.length; i += 2) { const x = U(bl, r[i]) * L, y = Vv(bl, r[i + 1]) * L; if (!q.length || Math.hypot(x - q[q.length - 2], y - q[q.length - 1]) > .15) q.push(x, y); } if (q.length > 4 && Math.hypot(q[0] - q[q.length - 2], q[1] - q[q.length - 1]) < .15) q.length -= 2; return q; }).filter(r => r.length >= 6); if (!R.length) continue;
      const A = Math.abs(Geo.area(R[0])); if (A < 9) continue; houses++; seed = (Math.round(mx * 9999) * 131 + Math.round(my * 9999) * 71 + 17) % 2147483647 || 1; rnd();
      { kept.beginPath(); for (const r of R) { for (let i = 0; i < r.length; i += 2) i ? kept.lineTo(r[i] / L * N, r[i + 1] / L * N) : kept.moveTo(r[0] / L * N, r[1] / L * N); kept.closePath(); } kept.fill(); kept.lineWidth = 3 / L * N; kept.stroke(); }
      let lo = 1e9, hi = -1e9; for (let i = 0; i < R[0].length; i += 2) { const h = H(R[0][i] / L, R[0][i + 1] / L); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      let ht = +f.pr.render_height || 5; if (ht <= 5.01) ht = A < 45 ? 3 : A < 260 ? 5.2 + rnd() * 2.2 : 6 + rnd() * 3; { roof.fillStyle = `rgb(${clamp(Math.round(ht * 2 + 6), 0, 255)},0,0)`; roof.beginPath(); for (const r of R) { for (let i = 0; i < r.length; i += 2) i ? roof.lineTo(r[i] / L * 256, r[i + 1] / L * 256) : roof.moveTo(r[0] / L * 256, r[1] / L * 256); roof.closePath(); } roof.fill(); }
      const mh = +f.pr.render_min_height || 0, base = mix(lo, hi, .6), foot = mh > 0 ? base + mh : lo - 3;
      // colours: the roof from the photo, the wall from the map or a local palette
      let rc = null; if (pic) { let r = 0, G = 0, b = 0, n = 0; for (let k = 0; k < 14; k++) { const a = rnd(), i = (rnd() * nP | 0) * 2 % R[0].length, x = clamp(mix(mx * N, R[0][i] / L * N, a * .7) | 0, 0, N - 1), y = clamp(mix(my * N, R[0][i + 1] / L * N, a * .7) | 0, 0, N - 1), q = (y * N + x) * 4; r += lin(pic.d[q]); G += lin(pic.d[q + 1]); b += lin(pic.d[q + 2]); n++; } rc = [r / n, G / n, b / n]; if (!pic.sharp || (rc[1] > rc[0] * 1.04 && rc[1] > rc[2])) rc = null; }
      if (!rc) rc = rnd() < (alpine ? .25 : .62) ? [.36 + rnd() * .1, .145, .075] : [.16 + rnd() * .06, .14, .13]; const m = Math.max(...rc); if (m > .62) rc = rc.map(v => v * .62 / m);
      let wc = null; const mc = /^#([0-9a-f]{6})$/i.exec(f.pr.colour || ''); if (mc) { const v = parseInt(mc[1], 16); wc = [lin(v >> 16), lin(v >> 8 & 255), lin(v & 255)]; if (wc[0] + wc[1] + wc[2] < .06 || (wc[0] > .55 && wc[1] < .03)) wc = null; } if (!wc) wc = alpine && A < 420 && rnd() < .72 ? WOOD[rnd() * 4 | 0] : WALLS[rnd() * WALLS.length | 0]; const sd = rnd() * 255 | 0, wcol = [...rgb(wc, .86 + rnd() * .2), sd], rcol = [...rgb(rc), sd], half = [...rgb([.62, .59, .53]), sd];
      // the tightest rectangle decides whether a pitched roof fits
      let best = null; if (R.length === 1 && A < 1100 && ht < 27) { const r = R[0]; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dy = r[j + 1] - r[i + 1], l = Math.hypot(dx, dy); if (l < 2) continue; const ex = dx / l, ey = dy / l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < r.length; k += 2) { const a = r[k] * ex + r[k + 1] * ey, b = -r[k] * ey + r[k + 1] * ex; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } const q = (a1 - a0) * (b1 - b0); if (!best || q < best.q) best = { q, ex, ey, a0, a1, b0, b1 }; } if (best && (A / best.q < .74 || Math.min(best.a1 - best.a0, best.b1 - best.b0) < 2.6)) best = null; }
      const pitch = best ? Math.min(alpine ? 3.6 : 4.4, Math.min(best.a1 - best.a0, best.b1 - best.b0) * (alpine ? .24 : .36)) : 0, eave = base + ht - pitch * .75, wood = alpine && wc[0] < .45;
      for (const r of R) { const s = Geo.area(r) > 0 ? 1 : -1; let u = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dy = r[j + 1] - r[i + 1], l = Math.hypot(dx, dy), out = r === R[0] ? s : -s, n = [dy / l * out, 0, -dx / l * out], v0 = foot - base, v1 = eave - base; const q = (x, z, y0, y1, uu, vv0, vv1, ty, col) => 0; const band = (y0, y1, ty, col) => { const a = [r[i], y0, r[i + 1], u, y0 - base], b = [r[j], y0, r[j + 1], u + l, y0 - base], c = [r[j], y1, r[j + 1], u + l, y1 - base], d = [r[i], y1, r[i + 1], u, y1 - base]; for (const p of out > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) push(...p, n, ty, col); }; if (wood && ht > 4.5 && !mh) { band(foot, base + 2.7, 1, half); band(base + 2.7, eave, 1, wcol); } else band(foot, eave, ht < 3.6 ? 0 : 1, wcol); u += l; } }
      if (best) { // gable along the long side, with an overhang; small hips in town
        const { ex, ey } = best; let { a0, a1, b0, b1 } = best; const long = a1 - a0 >= b1 - b0, ov = alpine ? 1 : .45, bw = long ? b1 - b0 : a1 - a0; a0 -= ov; a1 += ov; b0 -= ov; b1 += ov; const hip = !alpine && rnd() < .45 ? bw * .42 : 0, y0 = eave - ov * pitch / (bw / 2), y1 = eave + pitch, W3 = (a, b, y) => [a * ex - b * ey, y, a * ey + b * ex];
        const c = long ? [W3(a0, b0, y0), W3(a1, b0, y0), W3(a1, b1, y0), W3(a0, b1, y0)] : [W3(a0, b1, y0), W3(a0, b0, y0), W3(a1, b0, y0), W3(a1, b1, y0)], bm = (b0 + b1) / 2, am = (a0 + a1) / 2, r0 = long ? W3(a0 + hip, bm, y1) : W3(am, b1 - hip, y1), r1 = long ? W3(a1 - hip, bm, y1) : W3(am, b0 + hip, y1);
        const face = (pts, ty, col) => { const [a, b, d] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l); const flip = ty === 2 ? n[1] < 0 : (n[0] * (a[0] - (r0[0] + r1[0]) / 2) + n[2] * (a[2] - (r0[2] + r1[2]) / 2)) < 0; if (flip) n = n.map(q => -q); const e = [b[0] - a[0], b[2] - a[2]], el = Math.hypot(...e) || 1; for (let k = 1; k + 1 < pts.length; k++) for (const p of flip ? [pts[0], pts[k + 1], pts[k]] : [pts[0], pts[k], pts[k + 1]]) push(p[0], p[1], p[2], ((p[0] - a[0]) * e[0] + (p[2] - a[2]) * e[1]) / el, p[1] - y0, n, ty, col); };
        face([c[0], c[1], r1, r0], 2, rcol); face([c[2], c[3], r0, r1], 2, rcol); face([c[1], c[2], r1], hip ? 2 : 0, hip ? rcol : wcol); face([c[3], c[0], r0], hip ? 2 : 0, hip ? rcol : wcol);
        if (A > 60 && rnd() < .7) { const t = .25 + rnd() * .5, x = mix(r0[0], r1[0], t), z = mix(r0[2], r1[2], t), s = .32, y2 = y1 + .9, y3 = y1 - 1; const q = [[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], n = [(b[1] - a[1]) / (2 * s), 0, -(b[0] - a[0]) / (2 * s)]; for (const p of [[a, y3], [b, y2], [b, y3], [a, y3], [a, y2], [b, y2]]) push(p[0][0], p[1], p[0][1], 0, 0, n, 0, [150, 120, 104, sd]); } for (const p of [q[0], q[2], q[1], q[0], q[3], q[2]]) push(p[0], y2, p[1], 0, 0, [0, 1, 0], 0, [90, 80, 76, sd]); }
      } else { const e = Geo.ears(R); for (let i = 0; i < e.t.length; i += 3) for (const k of [0, 2, 1]) { const p = e.P[e.t[i + k]]; push(p[0], eave, p[1], p[0], p[1], [0, 1, 0], 3, rcol); } }
    } }

  /* trees: from the photo where it is sharp, from the woods on the map otherwise */
  const gd = g.getImageData(0, 0, N, N), kd = kept.getImageData(0, 0, N, N).data, T = [], tl = W.la > 46.9 ? 1980 : 1950, step = W.phone ? 6.6 : 5.6, m = Math.floor(L / step), Q = 4, blocks = Array.from({ length: Q * Q * 2 }, () => []);
  const green = (x, y) => { if (!pic) return 1; let r = 0, G = 0, b = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = (clamp(y + j, 0, N - 1) * N + clamp(x + i, 0, N - 1)) * 4; r += pic.d[q]; G += pic.d[q + 1]; b += pic.d[q + 2]; } r /= 2295; G /= 2295; b /= 2295; return clamp((.43 - (r + G) / 2) / .12, 0, 1) * (G > r * .97 ? 1 : G > r * .9 ? .4 : 0) * (b < G * 1.08 ? 1 : .2); };
  let trees = 0; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const u = (i + rnd()) / m, v = (j + rnd()) / m, x = u * N | 0, y = v * N | 0, q = (y * N + x) * 4, die = rnd(), sz = rnd(); if (kd[q + 3] > 60 || gd.data[q] > 90) continue; const wood = gd.data[q + 2] > 120, gr = green(x, y); if (die > (wood ? (pic?.sharp ? .25 + gr * .75 : .9) : pic?.sharp ? (gr > .55 ? gr * .62 : 0) : 0)) continue;
    const h = H(u, v); if (rnd() < (h - tl + 160) / 200) continue; const leaf = rnd() < clamp((1250 - h) / 600, .04, .97) ? 1 : 0, s = wood ? (leaf ? 11 + sz * 8 : 12 + sz * 13) : 5 + sz * 7; blocks[((v * Q | 0) * Q + (u * Q | 0)) * 2 + leaf].push(u * L, h - .3, v * L, s * (h > tl - 250 ? .65 : 1)); trees++; }
  const TI = new Float32Array(trees * 4), list = []; let at = 0; blocks.forEach((b, k) => { if (!b.length) return; const n = b.length / 4; for (let i = n - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; for (let c = 0; c < 4; c++) { const t = b[i * 4 + c]; b[i * 4 + c] = b[j * 4 + c]; b[j * 4 + c] = t; } } TI.set(b, at); let y = 0; for (let i = 1; i < b.length; i += 4) y += b[i]; const c = k >> 1; list.push({ leaf: k & 1, o: at * 4, n, c: [((c % Q) + .5) * L / Q, y / n, ((c / Q | 0) + .5) * L / Q] }); at += b.length; });
  const rd = roof.getImageData(0, 0, 256, 256).data, top = new Uint8Array(65536); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const k = j * 256 + i, q = (j * 2 * N + i * 2) * 4; top[k] = Math.max(rd[k * 4], gd.data[q + 2] > 120 && kd[q + 3] < 60 ? 32 : 0); }
  const nv = F.length / 5, vb = new ArrayBuffer(nv * 28), f32 = new Float32Array(vb), i8 = new Int8Array(vb), u8 = new Uint8Array(vb); for (let i = 0; i < nv; i++) { for (let c = 0; c < 5; c++) f32[i * 7 + c] = F[i * 5 + c]; for (let c = 0; c < 4; c++) i8[i * 28 + 20 + c] = Math.round(B[i * 8 + c]); for (let c = 0; c < 4; c++) u8[i * 28 + 24 + c] = B[i * 8 + 4 + c]; }
  return { vb, nv, houses, trees: TI, list, top, ground: gd.data.buffer, y: H(.5, .5) };
}
onmessage = async e => { const m = e.data;
  if (m.t === 'open') { W = m; dem.clear(); return; } const my = W;
  if (m.t === 'dem') { const h = await height(m.z, m.x, m.y).catch(() => null), c = h && h !== 404 ? h.slice() : null; postMessage({ t: 'dem', id: my?.id, z: m.z, x: m.x, y: m.y, h: c, miss: h === 404 }, c ? [c.buffer] : []); }
  else if (m.t === 'cell') { let r = null; try { r = await cell(m.x, m.y); } catch (x) { console.warn('map square', x.message); } postMessage({ t: 'cell', id: my?.id, x: m.x, y: m.y, r }, r ? [r.vb, r.trees.buffer, r.ground, r.top.buffer] : []); } };
