// Ridgeline photos: reads when and where a picture was taken, finds its place on the ride, keeps it on this device only.
const Photos = (() => {
  /* ---------- time, place and camera from the file itself (JPEG, HEIC, PNG, WebP, AVIF all carry the same TIFF block) ---------- */
  function exif(buf) {
    const b = new Uint8Array(buf), v = new DataView(buf); let o = -1;
    const mark = i => { const t = String.fromCharCode(b[i - 6], b[i - 5], b[i - 4], b[i - 3]), u = String.fromCharCode(b[i - 4], b[i - 3], b[i - 2], b[i - 1]), z = String.fromCharCode(b[i - 8], b[i - 7], b[i - 6], b[i - 5]); return t === 'Exif' && !b[i - 2] && !b[i - 1] || u === 'eXIf' || z === 'EXIF'; };
    for (let i = 8, n = b.length - 16; i < n; i++) { const c = b[i]; if (c !== 73 && c !== 77 || b[i + 1] !== c) continue; if ((c === 73 ? b[i + 2] === 42 && !b[i + 3] : !b[i + 2] && b[i + 3] === 42) && mark(i)) { o = i; break; } }
    if (o < 0) return {}; const le = b[o] === 73, u16 = p => v.getUint16(o + p, le), u32 = p => v.getUint32(o + p, le), out = {};
    const text = (p, n) => { let s = ''; for (let i = 0; i < n && b[o + p + i]; i++) s += String.fromCharCode(b[o + p + i]); return s.trim(); };
    const dir = p => { const T = {}; if (!p) return T; const n = u16(p); for (let i = 0; i < n && i < 400; i++) { const e = p + 2 + i * 12, ty = u16(e + 2), c = u32(e + 4), sz = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 })[ty] || 1; T[u16(e)] = { ty, c, at: sz * c > 4 ? u32(e + 8) : e + 8 }; } return T; };
    const str = t => t ? text(t.at, t.c) : '', num = t => t ? (t.ty === 3 ? u16(t.at) : u32(t.at)) : 0, rat = (t, i) => u32(t.at + i * 8) / (u32(t.at + i * 8 + 4) || 1);
    try {
      const I = dir(u32(4)), E = dir(num(I[0x8769])), G = dir(num(I[0x8825]));
      out.cam = [str(I[0x10f]), str(I[0x110])].filter(Boolean).join(' ').slice(0, 60);
      const d = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(str(E[0x9003]) || str(E[0x9004])), z = /^([+-])(\d\d):?(\d\d)/.exec(str(E[0x9011]) || str(E[0x9012]) || str(E[0x9010]));
      if (d && +d[1] > 1990) { const a = d.slice(1).map(Number); if (z) { out.ms = Date.UTC(a[0], a[1] - 1, a[2], a[3], a[4], a[5]) - (z[1] === '-' ? -1 : 1) * (z[2] * 60 + +z[3]) * 6e4; out.sure = true; } else out.ms = new Date(a[0], a[1] - 1, a[2], a[3], a[4], a[5]).getTime(); }
      if (G[2] && G[4]) { const deg = t => rat(t, 0) + rat(t, 1) / 60 + rat(t, 2) / 3600, la = deg(G[2]) * (str(G[1]) === 'S' ? -1 : 1), lo = deg(G[4]) * (str(G[3]) === 'W' ? -1 : 1); if (isFinite(la) && isFinite(lo) && (la || lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) { out.la = la; out.lo = lo; }
        // the satellites' own clock settles the time zone when the camera does not say it
        const q = /^(\d{4}):(\d\d):(\d\d)/.exec(str(G[29])); if (q && G[7] && !out.sure) { const g = Date.UTC(q[1], q[2] - 1, q[3], rat(G[7], 0), rat(G[7], 1), rat(G[7], 2)); if (isFinite(g)) { out.ms = g; out.sure = true; } } }
    } catch (e) { /* a damaged block: keep what was read so far */ }
    return out;
  }
  /* ---------- where on the ride ---------- */
  // T: x, z, t of the ride; t0 its start; m: what exif() found. Gives seconds into the ride, or why not
  function place(T, t0, m) {
    const n = T.n, end = T.t[n - 1], tp = m.ms == null ? null : (m.ms - t0) / 1000, inn = tp != null && tp > -900 && tp < end + 900;
    if (m.la != null) { const [x, z] = T.proj(m.la, m.lo); let o = null; for (let i = 0; i < n; i++) { const d = Math.hypot(T.x[i] - x, T.z[i] - z), s = d / 60 + (inn ? Math.min(8, Math.abs(T.t[i] - tp) / 60) : 0); if (!o || s < o.s) o = { s, d, i }; }
      if (o.d < 400 && (tp == null || Math.abs(tp - Math.min(Math.max(tp, 0), end)) < 12 * 3600)) { const near = inn && Math.abs(T.t[o.i] - tp) < 120; return { t: near ? Math.min(Math.max(tp, 0), end) : T.t[o.i], by: 'gps' }; }
      if (!inn) return { out: true }; }
    if (inn) return { t: Math.min(Math.max(tp, 0), end), by: 'time' };
    return tp == null ? { none: true } : { out: true };
  }
  // a camera that never heard of summer time is off by whole hours: find the shift that puts every picture on the ride
  function shift(T, t0, L) { const end = T.t[T.n - 1]; for (const h of [1, -1, 2, -2]) if (L.length && L.every(m => { const t = (m.ms - t0) / 1000 + h * 3600; return t >= 0 && t <= end; })) return h * 36e5; return 0; }

  /* ---------- two sizes of every picture ---------- */
  async function open(file) { const url = URL.createObjectURL(file), im = new Image(); try { im.src = url; await im.decode(); return im; } catch (e) { throw Error('This picture cannot be opened here.'); } finally { setTimeout(() => URL.revokeObjectURL(url), 20000); } }
  async function shrink(im, side, q) { const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, side / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)), o = { w: c.width, h: c.height, buf: await b.arrayBuffer() }; c.width = c.height = 1; return o; }
  async function read(file) { const m = exif(await file.arrayBuffer()), im = await open(file), L = await shrink(im, 2560, .9), s = await shrink(im, 420, .84); im.src = ''; return { m, w: L.w, h: L.h, full: L.buf, th: s.buf }; }

  /* ---------- a store of their own, so an older Ridgeline in another window keeps working ---------- */
  let con = null;
  const db = () => con = con || new Promise((ok, no) => { const r = indexedDB.open('ridgeline-photos', 1); r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta', { keyPath: 'id' }).createIndex('ride', 'ride'); d.createObjectStore('full'); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); con = null; }; r.result.onclose = () => { con = null; }; ok(r.result); }; r.onerror = () => { con = null; no(r.error); }; });
  const run = async (names, mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(names, mode); let out; const r = f(...names.map(n => t.objectStore(n))); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error || Error('Storage is not available.')); }); };
  const both = f => run(['meta', 'full'], 'readwrite', f), ids = ride => run(['meta'], 'readonly', s => s.index('ride').getAllKeys(ride));
  const store = {
    list: ride => run(['meta'], 'readonly', s => s.index('ride').getAll(ride)),
    add: (o, full) => both((m, f) => { m.put(o); f.put(full, o.id); }),
    // everything but the pictures
    heads: async () => { const d = await db(); return new Promise((ok, no) => { const o = [], t = d.transaction('meta'); t.objectStore('meta').openCursor().onsuccess = e => { const c = e.target.result; if (c) { const { th, ...m } = c.value; o.push(m); c.continue(); } }; t.oncomplete = () => ok(o); t.onerror = () => no(t.error); }); },
    get: id => run(['meta'], 'readonly', s => s.get(id)), setFull: (id, full) => run(['full'], 'readwrite', f => { f.put(full, id); }),
    set: o => run(['meta'], 'readwrite', m => { m.put(o); }),
    full: id => run(['full'], 'readonly', f => f.get(id)),
    del: id => both((m, f) => { m.delete(id); f.delete(id); }),
    drop: async ride => { const L = await ids(ride); if (L.length) await both((m, f) => { for (const id of L) { m.delete(id); f.delete(id); } }); },
    move: async (a, b) => { const L = await store.list(a); if (L.length) await run(['meta'], 'readwrite', m => { for (const o of L) m.put({ ...o, ride: b }); }); } };
  return { exif, place, shift, read, store };
})();
if (typeof module !== 'undefined') module.exports = Photos;
