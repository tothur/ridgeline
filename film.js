// Ridgeline film: turns a canvas into an MP4 file on this device, frame by frame, and holds the lettering drawn over the picture.
const Film = (() => {
  /* ---------- MP4 container: one H.264 track, index in front so it plays while loading ---------- */
  const enc = s => [...s].map(c => c.charCodeAt(0)), u16 = v => [v >> 8 & 255, v & 255], u32 = v => [v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255];
  const box = (name, ...parts) => { const p = parts.map(x => x instanceof Uint8Array ? x : Uint8Array.from(x)), n = p.reduce((a, x) => a + x.length, 8), o = new Uint8Array(n); o.set(u32(n)); o.set(enc(name), 4); let at = 8; for (const x of p) { o.set(x, at); at += x.length; } return o; };
  const words = a => { const o = new Uint8Array(a.length * 4), v = new DataView(o.buffer); a.forEach((x, i) => v.setUint32(i * 4, x >>> 0)); return o; };
  // list: [{d: bytes, ts: microseconds, key}] in coding order; frames may be shown in another order
  function mux(list, { w, h, fps, avcC, color }) {
    const N = list.length, SC = 600 * fps, D = 600, cts = list.map((f, i) => Math.round(f.ts * SC / 1e6 / D) * D - i * D), lead = -Math.min(0, ...cts), off = cts.map(c => c + lead), plain = off.every(c => !c), M = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000], dur = N * D;
    const P = { bt709: 1, smpte170m: 6, bt470bg: 5, 'iec61966-2-1': 13, rgb: 0, smpte432: 12, bt2020: 9 }, col = color && color.primaries ? box('colr', enc('nclx'), u16(P[color.primaries] ?? 1), u16(P[color.transfer] ?? 1), u16(P[color.matrix] ?? 1), [color.fullRange ? 128 : 0]) : [];
    const sample = box('avc1', [0, 0, 0, 0, 0, 0], u16(1), new Uint8Array(16), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), [255, 255], box('avcC', avcC), col);
    const runs = []; for (const c of off) { const l = runs[runs.length - 1]; if (l && l[1] === c) l[0]++; else runs.push([1, c]); }
    const per = fps, chunks = Math.ceil(N / per), rest = N - (chunks - 1) * per, stsc = rest === per || chunks === 1 ? [[1, chunks === 1 ? N : per]] : [[1, per], [chunks, rest]];
    const moov = base => { const co = []; let at = base; list.forEach((f, i) => { if (i % per === 0) co.push(at); at += f.d.length; });
      return box('moov', box('mvhd', words([0, 0, 0, SC, dur, 0x10000, 0x1000000, 0, 0, ...M, 0, 0, 0, 0, 0, 0, 2])),
        box('trak', box('tkhd', words([3, 0, 0, 1, 0, dur, 0, 0, 0, 0, ...M, w * 65536, h * 65536])), box('edts', box('elst', words([0, 1, dur, lead, 0x10000]))),
          box('mdia', box('mdhd', words([0, 0, 0, SC, dur]), u16(0x55c4), u16(0)), box('hdlr', words([0, 0]), enc('vide'), new Uint8Array(12), enc('Ridgeline\0')),
            box('minf', box('vmhd', words([1, 0, 0])), box('dinf', box('dref', words([0, 1]), box('url ', words([1])))),
              box('stbl', box('stsd', words([0, 1]), sample), box('stts', words([0, 1, N, D])), plain ? [] : box('ctts', words([0, runs.length, ...runs.flat()])), box('stss', words([0, list.filter(f => f.key).length, ...list.flatMap((f, i) => f.key ? [i + 1] : [])])),
                box('stsc', words([0, stsc.length, ...stsc.flatMap(s => [...s, 1])])), box('stsz', words([0, 0, N, ...list.map(f => f.d.length)])), box('stco', words([0, co.length, ...co]))))))); };
    const ftyp = box('ftyp', enc('isom'), u32(512), enc('isomiso2avc1mp41')), size = list.reduce((a, f) => a + f.d.length, 0), head = ftyp.length + moov(0).length + 8;
    return [ftyp, moov(head), Uint8Array.from([...u32(size + 8), ...enc('mdat')]), ...list.map(f => f.d)];
  }
  /* ---------- the device's own video chip ---------- */
  const setup = async (w, h, fps) => { if (typeof VideoEncoder === 'undefined') return null; const big = w * h > 2.3e6; for (const codec of big ? ['avc1.640033', 'avc1.640034', 'avc1.4d0033'] : ['avc1.640028', 'avc1.64002a', 'avc1.4d0028', 'avc1.42e028']) { const c = { codec, width: w, height: h, framerate: fps, bitrate: Math.round(w * h * fps * (big ? .15 : .2)), avc: { format: 'avc' }, latencyMode: 'quality' }; try { const r = await VideoEncoder.isConfigSupported(c); if (r.supported) return c; } catch (e) { /* next profile */ } } return null; };
  async function open(w, h, fps) {
    const cfg = await setup(w, h, fps); if (!cfg) throw Error('This browser cannot make videos. Update it, or try Safari or Chrome.');
    const list = []; let info = null, bad = null, n = 0; const E = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); list.push({ d, ts: c.timestamp, key: c.type === 'key' }); if (m?.decoderConfig?.description) { const s = m.decoderConfig.description; info = info || { avcC: new Uint8Array(ArrayBuffer.isView(s) ? s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength) : s.slice(0)), color: m.decoderConfig.colorSpace }; } }, error: e => { bad = e; } });
    E.configure(cfg);
    return { async add(cv) { if (bad) throw bad; const f = new VideoFrame(cv, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) }); E.encode(f, { keyFrame: n % (fps * 2) === 0 }); f.close(); n++; while (E.encodeQueueSize > 5 && !bad) await new Promise(r => setTimeout(r, 2)); },
      async end() { await E.flush(); if (bad) throw bad; E.close(); if (!info) throw Error('This browser cannot make videos. Update it, or try Safari or Chrome.'); return new Blob(mux(list, { w, h, fps, ...info }), { type: 'video/mp4' }); },
      stop() { try { E.close(); } catch (e) { /* already closed */ } } };
  }
  /* ---------- lettering: sizes are for a picture 1080 wide on its short side ---------- */
  const FONT = '-apple-system,BlinkMacSystemFont,"SF Pro Display",Inter,"Segoe UI",sans-serif', ease = t => { t = Math.min(1, Math.max(0, t)); return 1 - (1 - t) ** 3; };
  function pen(x, w, h) { const k = Math.min(w, h) / 1080, tall = h > w * 1.5, L = 72 * k, B = h - (tall ? 250 : 74) * k, font = (s, b) => { x.font = `${b} ${s * k}px ${FONT}`; };
    const P = { k, w, h, L, B, tall, R: w - L, font,
      // a and dy ease every line in on its own beat
      line(s, px, y, size, weight, a = 1, col = '#fff') { if (a <= 0) return 0; font(size, weight); x.globalAlpha = a; x.fillStyle = col; if ('letterSpacing' in x) x.letterSpacing = size > 60 ? `${-size * k * .03}px` : '0px'; x.fillText(s, px, y + (1 - a) * 22 * k); const m = x.measureText(s).width; if ('letterSpacing' in x) x.letterSpacing = '0px'; x.globalAlpha = 1; return m; },
      width(s, size, weight) { font(size, weight); if ('letterSpacing' in x) x.letterSpacing = size > 60 ? `${-size * k * .03}px` : '0px'; const m = x.measureText(s).width; if ('letterSpacing' in x) x.letterSpacing = '0px'; return m; },
      fit(s, size, weight, max) { const m = P.width(s, size, weight); return m > max ? size * max / m : size; },
      wrap(s, size, weight, max, rows) { const o = ['']; for (const t of String(s).split(/\s+/)) { const c = o[o.length - 1], n = c ? c + ' ' + t : t; if (P.width(n, size, weight) <= max || !c) o[o.length - 1] = n; else o.push(t); } if (o.length > rows) { o.length = rows; let c = o[rows - 1]; while (c && P.width(c + '…', size, weight) > max) c = c.slice(0, -1); o[rows - 1] = c.trimEnd() + '…'; } return o; },
      shade(from, a) { if (a <= 0) return; const g = x.createLinearGradient(0, from, 0, h); g.addColorStop(0, 'rgba(8,18,34,0)'); g.addColorStop(.55, `rgba(8,18,34,${.42 * a})`); g.addColorStop(1, `rgba(8,18,34,${.68 * a})`); x.fillStyle = g; x.fillRect(0, from, w, h - from); },
      roof(to, a) { if (a <= 0) return; const g = x.createLinearGradient(0, 0, 0, to); g.addColorStop(0, `rgba(8,18,34,${.5 * a})`); g.addColorStop(1, 'rgba(8,18,34,0)'); x.fillStyle = g; x.fillRect(0, 0, w, to); },
      stats(L_, y, max, a) { const n = L_.length, cw = max / n; L_.forEach(([v, l], i) => { const q = a(i), s = P.fit(String(v), 78, 700, cw * .9); P.line(String(v), P.L + i * cw, y - 40 * k, s, 700, q); P.line(l, P.L + i * cw, y, P.fit(l, 34, 550, cw * .94), 550, q * .85); }); },
      // a picture grows from its place on the mountain to the middle of the frame
      photo(im, from, to, u, push) { if (u <= 0) return; const e = ease(u), m = (a, b) => a + (b - a) * e, X = m(from.x, to.x), Y = m(from.y, to.y), Q = m(from.w, to.w), H = m(from.h, to.h), rim = Math.max(3, 7 * k * e), r = m(12 * k, 34 * k); x.save(); x.globalAlpha = Math.min(1, u * 5); x.shadowColor = 'rgba(4,12,26,.5)'; x.shadowBlur = 50 * k * e; x.shadowOffsetY = 16 * k * e; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(X - Q / 2, Y - H / 2, Q, H, r); x.fill(); x.shadowColor = 'transparent'; x.beginPath(); x.roundRect(X - Q / 2 + rim, Y - H / 2 + rim, Q - 2 * rim, H - 2 * rim, Math.max(1, r - rim)); x.clip(); P.cover(im, X - Q / 2 + rim, Y - H / 2 + rim, Q - 2 * rim, H - 2 * rim, 1 + .05 * push); x.restore(); },
      cover(im, X, Y, W, H, z = 1) { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(W / iw, H / ih) * z, cw = W / s, ch = H / s; x.imageSmoothingQuality = 'high'; x.drawImage(im, (iw - cw) / 2, (ih - ch) / 2, cw, ch, X, Y, W, H); } };
    return P; }
  return { mux, open, setup, pen, ease, FONT };
})();
if (typeof module !== 'undefined') module.exports = Film;
