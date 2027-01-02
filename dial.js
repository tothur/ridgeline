/* The wheel: one control that moves through whatever is on the screen, a ride, a season, the hours of a day.
   It draws itself in five forms: strip (lying, in the bottom bar), edge (standing, at the side), arc (the large dial under a thumb), rim (the same dial rising from the side) and ring (a whole wheel on a table).
   What it shows comes from get(): { n ticks, v place now 0..n-1, sp points per tick, h(i) height 0..1, c(i) colour or 0..1, all lit, fl [{i,k,c}] flags, lb [{i,t}] labels, snap, stops [], wrap, say } */
const Dial = (() => {
  const RAD = Math.PI / 180, TAU = Math.PI * 2, NOW = '#f2501f', lim = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const RAMP = [[0, 36, 118, 255], [.28, 0, 190, 228], [.55, 250, 196, 20], [.8, 255, 98, 28], [1, 242, 24, 64]];
  const TINT = Array.from({ length: 65 }, (_, k) => { const t = k / 64, j = Math.max(1, RAMP.findIndex(r => r[0] >= t)), a = RAMP[j - 1], b = RAMP[j], f = (t - a[0]) / (b[0] - a[0]); return `rgb(${[1, 2, 3].map(i => Math.round(a[i] + (b[i] - a[i]) * f)).join()})`; });
  const heat = t => TINT[Math.round(lim(t, 0, 1) * 64)];
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  // degrees between two ticks of the large dial, and its radius for a given width
  const step = sp => sp > 12 ? sp / 5.76 : sp > 7 ? 1.5 : 1, radius = w => lim(w * .82, 290, 460);
  const sweep = s => s.wrap ? 360 / s.n : 344 / Math.max(1, s.n - 1), from = s => s.wrap ? 0 : 8;

  function make(el, o) {
    const cv = el.tagName === 'CANVAS' ? el : el.appendChild(document.createElement('canvas')), x = cv.getContext('2d');
    const D = { p: 0, v: 0, goal: null, held: false, mode: 'strip' };
    let s = null, W = 0, H = 0, k = 0, raf = 0, last = 0, pt = null, wheelT = 0, said = '';
    const top = () => Math.max(0, s.n - 1), fit = p => s.wrap ? ((p % s.n) + s.n) % s.n : lim(p, 0, top());
    const busy = () => D.held || D.v !== 0 || D.goal != null;
    const rest = p => { if (s.stops?.length) { let b = s.stops[0]; for (const q of s.stops) if (Math.abs(q - p) < Math.abs(b - p)) b = q; return b; } return s.snap ? Math.round(p) : p; };
    const pxPer = () => D.mode === 'arc' || D.mode === 'rim' || o.raised?.() ? step(s.sp) * RAD * (radius(D.mode === 'arc' ? W : D.mode === 'rim' ? H : D.mode === 'edge' ? innerHeight : innerWidth) - 11) : s.sp;
    const mid = () => o.mid?.() || H / 2;
    const go = p => { if (!Number.isFinite(p)) return; const q = fit(p); if (!s.wrap && q !== p) D.v = 0; const was = Math.round(D.p); D.p = q; o.move?.(q, D.held); if (Math.round(q) !== was) o.tick?.(Math.round(q)); };
    const settle = () => { const r = rest(D.p); if (Math.abs(r - D.p) > .004) D.goal = r; else if (D.goal == null) o.end?.(D.p); };
    function frame(now) {
      raf = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      if (!D.held && D.goal != null) { const d = D.goal - D.p; if (Math.abs(d) < .01 || still()) { go(D.goal); D.goal = null; o.end?.(D.p); } else go(D.p + d * (1 - Math.exp(-dt * 11))); }
      else if (!D.held && D.v) { D.v *= Math.exp(-dt * 3.1); go(D.p + D.v * dt); if (Math.abs(D.v) * pxPer() < 9) { D.v = 0; settle(); } }
      draw(); if (busy() && !D.held) run();
    }
    function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    /* ---------- drawing ---------- */
    function size() { const d = Math.min(3, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return false; if (w !== W || h !== H || d !== k) { W = w; H = h; k = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); } return true; }
    const paint = (i, ink) => { const c = s.c?.(i); return c == null ? ink : typeof c === 'number' ? heat(c) : c; };
    const line = (a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
    const dot = (a, b, r, c) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fillStyle = c; x.fill(); };
    function draw() {
      s = o.get(); D.mode = o.mode?.() || 'strip'; if (!s || !s.n || !size()) return;
      if (!busy()) D.p = fit(s.v || 0);
      const st = getComputedStyle(cv), ink = st.color, p = D.p, lit = i => s.all || i <= p + .5 ? 1 : .36;
      x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); x.lineCap = 'round'; x.globalAlpha = 1;
      if (D.mode === 'ring') ring(ink, p, lit, st); else if (D.mode === 'arc') arc(ink, p, lit, st); else if (D.mode === 'rim') rim(ink, p, lit, st); else bar(ink, p, lit);
      x.globalAlpha = 1; aria();
    }
    function each(half, f) { const a = Math.floor(D.p - half), b = Math.ceil(D.p + half); for (let j = a; j <= b; j++) { if (s.wrap) f(((j % s.n) + s.n) % s.n, j - D.p); else if (j >= 0 && j < s.n) f(j, j - D.p); } }
    const near = i => { let d = i - D.p; if (s.wrap) d -= Math.round(d / s.n) * s.n; return d; };
    function bar(ink, p, lit) {
      const up = D.mode === 'edge', slim = !up && H < 40, L = up ? H : W, C = up ? 26 : slim ? H / 2 : 28, F = up ? 47 : 6, N = slim ? 10 : 18, m = L / 2, fade = q => Math.min(ease(.02, .2, q / L), ease(.02, .2, 1 - q / L)), put = (a, b) => up ? [b, a] : [a, b];
      x.lineWidth = Math.min(3.5, s.sp * .62);
      each(m / s.sp + 1, (i, d) => { const q = m + d * s.sp, l = (3 + 12 * (s.h?.(i) ?? .3)) * (slim ? .6 : 1), f = fade(q); if (f <= 0) return; x.globalAlpha = f * lit(i); x.strokeStyle = paint(i, ink); line(...put(q, C - l), ...put(q, C + l)); });
      if (!slim) for (const g of s.fl || []) { const q = m + near(g.i) * s.sp, f = fade(q); if (q < 0 || q > L || f <= 0) continue; x.globalAlpha = f; dot(...put(q, F), 3.2, g.c || ink); }
      x.globalAlpha = 1; x.strokeStyle = '#fff'; x.lineWidth = 7.5; line(...put(m, C - N), ...put(m, C + N)); x.strokeStyle = NOW; x.lineWidth = 3.5; line(...put(m, C - N), ...put(m, C + N));
    }
    function arc(ink, p, lit, st) {
      const R = radius(W), cx = W / 2, cy = 36 + R, g = step(s.sp), at = (a, r) => [cx + Math.sin(a * RAD) * r, cy - Math.cos(a * RAD) * r], fade = a => 1 - ease(28, 42, Math.abs(a));
      x.lineWidth = Math.min(4, g * 3.4);
      each(42 / g + 1, (i, d) => { const a = d * g, f = fade(a); if (f <= 0) return; x.globalAlpha = f * lit(i); x.strokeStyle = paint(i, ink); line(...at(a, R - 11), ...at(a, R - 16 - 30 * (s.h?.(i) ?? .3))); });
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const t of s.lb || []) { const a = near(t.i) * g, f = fade(a); if (f <= 0) continue; x.save(); x.globalAlpha = f * .8; x.translate(...at(a, R - 66)); x.rotate(a * RAD); x.font = '600 12px ' + st.fontFamily; x.fillStyle = ink; x.fillText(t.t, 0, 0); x.restore(); }
      for (const t of s.fl || []) { const a = near(t.i) * g, f = fade(a); if (f <= 0) continue; x.globalAlpha = f; const q = at(a, R + 18); if (t.t) { dot(...q, 12, t.c || ink); x.font = '700 11px ' + st.fontFamily; x.fillStyle = '#fff'; x.fillText(t.t, q[0], q[1] + .5); } else dot(...q, 5, t.c || ink); }
      x.globalAlpha = 1; const e = 60 + 24 * (s.h?.(Math.round(p)) ?? .3); x.strokeStyle = '#fff'; x.lineWidth = 10; line(cx, 30, cx, e); x.strokeStyle = NOW; x.lineWidth = 5.5; line(cx, 30, cx, e);
    }
    // the large dial from the side: its left rim shows, later lies further down as on the standing strip
    function rim(ink, p, lit, st) {
      const R = radius(H), cx = 36 + R, cy = mid(), g = step(s.sp), at = (a, r) => [cx - Math.cos(a * RAD) * r, cy + Math.sin(a * RAD) * r], fade = a => 1 - ease(28, 42, Math.abs(a));
      x.lineWidth = Math.min(4, g * 3.4);
      each(42 / g + 1, (i, d) => { const a = d * g, f = fade(a); if (f <= 0) return; x.globalAlpha = f * lit(i); x.strokeStyle = paint(i, ink); line(...at(a, R - 11), ...at(a, R - 16 - 30 * (s.h?.(i) ?? .3))); });
      x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '600 12px ' + st.fontFamily; x.fillStyle = ink;
      // the middle belongs to the large reading
      for (const t of s.lb || []) { const a = near(t.i) * g, f = fade(a) * ease(6, 9, Math.abs(a)); if (f <= 0) continue; x.globalAlpha = f * .8; x.fillText(t.t, ...at(a, R - 56)); }
      x.textAlign = 'center'; x.font = '700 11px ' + st.fontFamily;
      for (const t of s.fl || []) { const a = near(t.i) * g, f = fade(a); if (f <= 0) continue; x.globalAlpha = f; const q = at(a, R + 18); if (t.t) { dot(...q, 12, t.c || ink); x.fillStyle = '#fff'; x.fillText(t.t, q[0], q[1] + .5); } else dot(...q, 5, t.c || ink); }
      x.globalAlpha = 1; const e = 60 + 24 * (s.h?.(Math.round(p)) ?? .3); x.strokeStyle = '#fff'; x.lineWidth = 10; line(30, cy, e, cy); x.strokeStyle = NOW; x.lineWidth = 5.5; line(30, cy, e, cy);
    }
    function ring(ink, p, lit, st) {
      const z = Math.min(W, H) / 424, cx = W / 2, cy = H / 2, g = sweep(s), a0 = from(s), at = (a, r) => [cx + Math.sin(a * RAD) * r * z, cy - Math.cos(a * RAD) * r * z], m = Math.max(1, Math.ceil(s.n / 110));
      x.lineWidth = Math.min(5, 1180 / (s.n / m) * .42) * z;
      for (let i = 0; i < s.n; i += m) { let q = 0; for (let j = i; j < Math.min(s.n, i + m); j++) q = Math.max(q, s.h?.(j) ?? .3); const a = a0 + i * g; x.globalAlpha = lit(i); x.strokeStyle = paint(i, ink); line(...at(a, 196), ...at(a, 190 - 34 * q)); }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${Math.max(11, 12 * z)}px ${st.fontFamily}`; x.fillStyle = ink; let b = -99;
      for (const t of s.lb || []) { const a = a0 + t.i * g; if (a - b < 15 || a - a0 > 343) continue; b = a; x.globalAlpha = .75; x.fillText(t.t, ...at(a, 144)); }
      x.globalAlpha = 1; for (const t of s.fl || []) dot(...at(a0 + t.i * g, 206), 4.5 * z, t.c || ink);
      const a = a0 + p * g; x.strokeStyle = '#fff'; x.lineWidth = 12 * z; line(...at(a, 203), ...at(a, 151)); x.strokeStyle = NOW; x.lineWidth = 7 * z; line(...at(a, 203), ...at(a, 151));
    }
    /* ---------- hands, mouse and keys ---------- */
    const place = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const angle = ([a, b]) => Math.atan2(a - W / 2, H / 2 - b) / RAD, turn = d => d - Math.round(d / 360) * 360;
    // ticks between two points of a drag; away from the wheel the same movement counts for less, for exact work
    function moved(a, b) { if (D.mode === 'ring') return turn(angle(b) - angle(a)) / sweep(s); const up = D.mode === 'edge' || D.mode === 'rim', off = up ? Math.max(-b[0], b[0] - W) : Math.max(-b[1], b[1] - H); D.fine = off > (D.mode === 'edge' && o.raised?.() ? 200 : 90); return -(up ? b[1] - a[1] : b[0] - a[0]) / pxPer() * (D.fine ? .2 : 1); }
    function under(q) { if (D.mode === 'ring') { const a = (angle(q) + 360) % 360; return (a - from(s)) / sweep(s); } if (D.mode === 'arc') { const R = radius(W); return D.p + Math.atan2(q[0] - W / 2, 36 + R - q[1]) / RAD / step(s.sp); } if (D.mode === 'rim') return D.p + Math.atan2(q[1] - mid(), 36 + radius(H) - q[0]) / RAD / step(s.sp); return D.p + (D.mode === 'edge' ? q[1] - H / 2 : q[0] - W / 2) / s.sp; }
    function jump(p) { if (!s) draw(); if (!s) return; D.v = 0; let q = p; if (!s.wrap) q = lim(p, 0, top()); D.goal = rest(q); run(); }
    el.addEventListener('pointerdown', e => { if (e.button || pt) return; draw(); if (!s?.n) return; e.preventDefault(); el.focus?.({ preventScroll: true, focusVisible: false }); el.setPointerCapture(e.pointerId); D.v = 0; D.goal = null; D.held = true; pt = { id: e.pointerId, q: place(e), go: 0, t: e.timeStamp, v: 0 }; o.hold?.(true); });
    el.addEventListener('pointermove', e => { if (pt?.id !== e.pointerId || !s) return; const q = place(e), d = moved(pt.q, q), dt = Math.max(1, e.timeStamp - pt.t) / 1000; pt.go += Math.hypot(q[0] - pt.q[0], q[1] - pt.q[1]); pt.q = q; if (pt.go < 5) return; pt.v += (d / dt - pt.v) * Math.min(1, dt * 22); pt.t = e.timeStamp; go(D.p + d); draw(); });
    const up = e => { if (pt?.id !== e.pointerId) return; const q = pt; pt = null; D.held = false; if (!s) return; if (e.type === 'pointerup' && q.go < 5) jump(under(q.q)); else if (e.timeStamp - q.t > 90 || still() || D.fine) settle(); else { D.v = lim(q.v, -2600 / pxPer(), 2600 / pxPer()); } D.fine = false; o.hold?.(false); run(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); if (!s) draw(); if (!s?.n || D.held) return; D.v = 0; D.goal = null; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; o.hold?.(true); go(D.p + d * (e.deltaMode ? 16 : 1) / Math.max(6, pxPer())); draw(); clearTimeout(wheelT); wheelT = setTimeout(() => { settle(); o.hold?.(false); run(); }, 160); }, { passive: false });
    el.addEventListener('keydown', e => { if (!s) draw(); if (!s?.n || e.metaKey || e.ctrlKey || e.altKey) return; const one = s.by || 1, base = D.goal ?? D.p, next = d => { if (s.stops?.length) return d > 0 ? s.stops.find(q => q > base + .01) ?? base : [...s.stops].reverse().find(q => q < base - .01) ?? base; return base + d * one; }; const to = { ArrowRight: () => next(1), ArrowUp: () => next(1), ArrowLeft: () => next(-1), ArrowDown: () => next(-1), PageUp: () => base + one * 10, PageDown: () => base - one * 10, Home: () => 0, End: top }[e.key]; if (!to) return; e.preventDefault(); e.stopPropagation(); jump(to()); });
    el.setAttribute('role', 'slider'); if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    function aria() { const t = s.say || ''; const a = Math.round(D.p) + '|' + s.n + '|' + t; if (a === said) return; said = a; el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', top()); el.setAttribute('aria-valuenow', Math.round(D.p)); el.setAttribute('aria-valuetext', t); el.setAttribute('aria-orientation', D.mode === 'edge' || D.mode === 'rim' ? 'vertical' : 'horizontal'); }
    return Object.assign(D, { draw, jump, busy, stop() { D.v = 0; D.goal = null; D.held = false; pt = null; } });
  }
  return { make, heat, radius };
})();
if (typeof module !== 'undefined') module.exports = Dial;
