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
  // Radar terrain sees rooftops. In flat, built-up country this finds the ground between them: bumps narrower than a few hundred metres go,
  // slopes and real hills stay. h is w x v samples, m metres apart.
  function bare(h, w, v, m) {
    const N = w * v, dq = new Int32Array(Math.max(w, v) + 8);
    // running minimum (s = 1) or maximum (s = -1) over 2r + 1 samples, along rows then columns
    const pass = (a, r, s) => { const o = new Float32Array(N); let src = a; for (const [n, k, st, ln] of [[v, w, 1, w], [w, v, w, 1]]) { const d = src === a ? new Float32Array(N) : o; for (let q = 0; q < n; q++) { const b = q * ln; let hd = 0, tl = 0; for (let i = 0; i < k + r; i++) { if (i < k) { const x = src[b + i * st] * s; while (tl > hd && src[b + dq[tl - 1] * st] * s >= x) tl--; dq[tl++] = i; } while (dq[hd] < i - 2 * r) hd++; if (i >= r) d[b + (i - r) * st] = src[b + dq[hd] * st]; } } src = d; } return src; };
    // two box passes stand in for a soft blur
    const blur = (a, r) => { let src = a; if (r < 1) return a; for (let q = 0; q < 2; q++) for (const [n, k, st, ln] of [[v, w, 1, w], [w, v, w, 1]]) { const d = new Float32Array(N); for (let c = 0; c < n; c++) { const b = c * ln, g = i => src[b + (i < 0 ? 0 : i >= k ? k - 1 : i) * st]; let s = 0; for (let i = -r; i <= r; i++) s += g(i); for (let i = 0; i < k; i++) { d[b + i * st] = s / (2 * r + 1); s += g(i + r + 1) - g(i - r); } } src = d; } return src; };
    const px = R => Math.max(1, Math.round(R / m)), soft = blur(h, px(60)), sl = new Float32Array(N), far = blur(h, px(130));
    for (let j = 0; j < v; j++) for (let i = 0; i < w; i++) { const k = j * w + i, x = far[k + (i < w - 1 ? 1 : 0)] - far[k - (i ? 1 : 0)], y = far[k + (j < v - 1 ? w : 0)] - far[k - (j ? w : 0)]; sl[k] = Math.max(0, Math.hypot(x, y) / (2 * m) - .035); }
    const steep = blur(pass(sl, px(120), -1), px(60)); let z = h;
    { const o = pass(pass(soft, px(340), 1), px(340), -1), t = new Float32Array(N); for (let k = 0; k < N; k++) t[k] = soft[k] - o[k]; const T = blur(pass(t, px(200), -1), px(110)); for (let k = 0; k < N; k++) { const u = (T[k] - 27) / 14; steep[k] = steep[k] * 2.2 + (u > 0 ? Math.min(u, 1) : 0); } }
    for (const R of [50, 90, 150, 215]) { const r = px(R), o = pass(pass(z, r, 1), r, -1), d = new Float32Array(N); for (let k = 0; k < N; k++) d[k] = Math.min(z[k], o[k] + .6 + steep[k] * r * m); z = d; }
    // soften only where something was taken away
    const g = blur(blur(z, px(90)), px(90)), ch = new Float32Array(N); for (let k = 0; k < N; k++) ch[k] = Math.min(1, (h[k] - z[k]) / 5); const c = blur(ch, px(40)), out = new Float32Array(N); for (let k = 0; k < N; k++) { const f = Math.min(1, c[k] * 1.5); out[k] = z[k] + (g[k] - z[k]) * f; } return out;
  }
  // the filter needs surroundings: w x h window around tile (x, y) from get(x, y), filtered, then cut back to the tile
  // From level 12 on the picture is finer than the radar's 30 m, so the search runs at half the size and only what it takes away is scaled up.
  function bareTile(get, z, x, y, la) {
    const P = 72, n = 512 + 2 * P, a = win((q, tx, ty) => get(tx, ty), z, x * 512 - P, y * 512 - P, n), o = new Float32Array(262144), m = 40075016 / 2 ** z / 512 * Math.cos(la * Math.PI / 180); if (!a) return null;
    if (z < 12) { const b = bare(a, n, n, m); for (let j = 0; j < 512; j++) o.set(b.subarray((j + P) * n + P, (j + P) * n + P + 512), j * 512); return o; }
    const h = n / 2, s = new Float32Array(h * h); for (let j = 0; j < h; j++) for (let i = 0; i < h; i++) { const k = 2 * j * n + 2 * i; s[j * h + i] = (a[k] + a[k + 1] + a[k + n] + a[k + n + 1]) / 4; } const b = bare(s, h, h, 2 * m);
    for (let j = 0; j < 512; j++) { const v = (j + P - .5) / 2, y0 = v | 0, f = v - y0; for (let i = 0; i < 512; i++) { const u = (i + P - .5) / 2, x0 = u | 0, e = u - x0, k = y0 * h + x0, q = (1 - e) * (1 - f), r = e * (1 - f), t = (1 - e) * f, w = e * f, lo = b[k] * q + b[k + 1] * r + b[k + h] * t + b[k + h + 1] * w, up = s[k] * q + s[k + 1] * r + s[k + h] * t + s[k + h + 1] * w, d = up - lo; o[j * 512 + i] = lo + (a[(j + P) * n + i + P] - up) * Math.max(0, 1 - Math.abs(d) / 2); } }
    return o; }
  // cleaned tiles are kept on the device: height(z, x, y) gives a raw tile, 404 or null
  const SHELF = 'rl-bare-1'; let shelf = null;
  async function bareAt(height, z, x, y, la, turn) {
    const u = 'https://ridgeline.local/' + z + '/' + x + '/' + y, own = typeof caches !== 'undefined'; if (own) try { shelf = shelf || caches.open(SHELF); const r = await (await shelf).match(u); if (r) { const q = new Uint16Array(await r.arrayBuffer()), h = new Float32Array(262144); for (let i = 0; i < 262144; i++) h[i] = q[i] * .04 - 100; return h; } } catch (e) { }
    const h = await height(z, x, y); if (!h || h === 404) return h; const m = new Map([[x + '/' + y, h]]); let all = 1; await Promise.all([-1, 0, 1].flatMap(j => [-1, 0, 1].map(async i => { if (i || j) { const q = await height(z, x + i, y + j).catch(() => null); if (q && q !== 404) m.set((x + i) + '/' + (y + j), q); else if (!q) all = 0; } })));
    if (turn) await turn(); const o = bareTile((a, b) => m.get(a + '/' + b), z, x, y, la);
    if (own && o && all) { const q = new Uint16Array(262144); for (let i = 0; i < 262144; i++) q[i] = Math.max(0, Math.min(65535, Math.round((o[i] + 100) * 25))); shelf.then(async c => { await c.put(u, new Response(q)); if (Math.random() < .1) { const k = await c.keys(); for (const r of k.slice(0, Math.max(0, k.length - 90))) await c.delete(r); } }).catch(() => { }); }
    return o; }
  const HU = [45.73, 16.11, 48.59, 22.9], inHu = (la, lo) => la > HU[0] && la < HU[2] && lo > HU[1] && lo < HU[3];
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
    // 2016 covers the middle of the country, 2015 all of it
    { n: 'Lechner Tudásközpont 2015–2016, openstreetmap.hu', max: 18, box: [45.73, 16.11, 48.59, 22.9], u: 'https://orto1.tile.openstreetmap.hu/fomi_2016/{z}/{x}/{y}.webp', alt: 'https://orto1.tile.openstreetmap.hu/fomi_2015/{z}/{x}/{y}.webp' },
    { n: 'basemap.at', max: 19, box: [46.37, 9.53, 49.02, 17.16], u: 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg' }];
  const S2 = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg', url = (u, z, x, y) => u.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  const airAt = (la, lo) => AIR.filter(a => la > a.box[0] && la < a.box[2] && lo > a.box[1] && lo < a.box[3]);
  async function img(u, ms = 20000) { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) return r.status === 404 || r.status === 204 ? 404 : null; const b = await r.blob(); return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(b)); } catch (e) { return null; } finally { clearTimeout(k); } }
  // a busy server gets a second chance
  const shot = async (s, z, x, y) => { let i = await img(url(s.u, z, x, y)); if (!i) { await new Promise(r => setTimeout(r, 500 + Math.random() * 900)); i = await img(url(s.u, z, x, y)); } return s.alt && (!i || i === 404) ? img(url(s.alt, z, x, y)) : i; };
  // shading by steepness, direction, flat spots or extreme ground, and height lines: one piece of shader code for near and far terrain
  // g: normal of the bare terrain, y: height, li: how much light falls on it
  const OVER = `uniform vec3 uOv;uniform sampler2D uOvT;uniform float uOvE;
vec3 over(vec3 l,vec3 g,vec3 p,float sh,float li){float y=p.y,s=degrees(acos(clamp(g.y,0.,1.))),a=0.;vec3 c=vec3(0.);
 if(uOv.x>.5&&uOv.x<1.5){c=s<35.?vec3(1.,.65,.013):s<40.?vec3(1.,.19,.007):s<45.?vec3(.81,.017,.011):vec3(.27,.024,.44);a=smoothstep(29.4,30.6,s);}
 else if(uOv.x>1.5&&uOv.x<2.5){vec2 q=normalize(g.xz+vec2(1e-5)),w=q*q;c=w.x*(q.x>0.?vec3(.02,.45,.12):vec3(.48,.07,.74))+w.y*(q.y>0.?vec3(1.,.19,.01):vec3(.028,.147,1.));a=smoothstep(5.,9.,s);}
 else if(uOv.x>2.5&&uOv.x<3.5){c=mix(vec3(.012,.153,1.),vec3(.27,.63,1.),smoothstep(3.7,4.3,s));a=1.-smoothstep(6.6,7.4,s);}
 else if(uOv.x>3.5&&uOv.x<4.5){c=s<50.?vec3(1.,.35,.013):s<60.?vec3(.81,.017,.011):vec3(.195,.005,.11);a=smoothstep(44.4,45.6,s);}
 // sun and snow: a picture laid over the ground, lit evenly so that it reads the same in shade
 else if(uOv.x>4.5){vec2 u=p.xz/uOvE+.5;float v=texture(uOvT,u).r,e=1.-smoothstep(.470,.496,max(abs(u.x-.5),abs(u.y-.5)));li=mix(li,.62,.72);
  if(uOv.x<5.5){c=v<.25?mix(vec3(.012,.028,.20),vec3(.05,.19,.68),v*4.):v<.5?mix(vec3(.05,.19,.68),vec3(.34,.57,.55),v*4.-1.):v<.75?mix(vec3(.34,.57,.55),vec3(1.,.55,.07),v*4.-2.):mix(vec3(1.,.55,.07),vec3(1.,.76,.20),v*4.-3.);a=.92*e;}
  else if(uOv.x<6.5){float d=v*v*400.;c=mix(vec3(.60,.84,1.),vec3(.13,.45,1.),clamp((d-5.)/25.,0.,1.));c=mix(c,vec3(.022,.13,.89),clamp((d-30.)/30.,0.,1.));c=mix(c,vec3(.10,.02,.62),clamp((d-60.)/40.,0.,1.));c=mix(c,vec3(.30,.004,.20),clamp((d-100.)/100.,0.,1.));float k=smoothstep(3.,7.,d);c=mix(vec3(.17,.125,.065),c,k);a=mix(.80,.95,k)*e;}
  else if(uOv.x<7.5){float w=v*2.-1.;c=w>0.?vec3(.145,.047,.87):vec3(.74,.20,.014);a=smoothstep(.10,.62,abs(w))*e;}
  else{float k=smoothstep(.0,.10,dot(g,normalize(uSun)))*sh;c=mix(vec3(.025,.07,.34),vec3(1.,.50,.055),k);a=mix(.86,.60,k);}}
 l=mix(l,c*(.10+.95*li),a*.76*uOv.y);
 if(uOv.z>.01){float f=max(fwidth(y),1e-4),p=abs(fract(y/20.-.5)-.5)*20./f,q=abs(fract(y/100.-.5)-.5)*100./f,k=max((1.-smoothstep(.5,1.4,p))*.42*smoothstep(12.,4.,f),(1.-smoothstep(.8,1.9,q))*.72*smoothstep(60.,20.,f));l=mix(l,vec3(.09,.055,.03)*(.25+li),k*uOv.z);}
 return l;}
`;
  return { OVER, shot, bare, bareTile, bareAt, inHu, mvt, area, polys, ears, DEM, decode, win, spline, AIR, S2, url, airAt, img };
})();
if (typeof module !== 'undefined') module.exports = Geo;
