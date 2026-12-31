// Ridgeline offline support. The page is fetched fresh when online; versioned scripts and map tiles come from the cache.
const SHELL = 'ridgeline-shell-v57', TILES = 'ridgeline-tiles-v1', MAX_TILES = 7000;
const CORE = ['./', './app.js?v=57', './core.js?v=57', './geo.js?v=57', './world.js?v=57', './figure.js?v=57', './lifts.js?v=57', './sights.js?v=57', './kitz.js?v=57', './swiss.js?v=57', './jungfrau.js?v=57', './weather.js?v=57', './insight.js?v=57', './fitness.js?v=57', './pack.js?v=57', './photos.js?v=57', './plan.js?v=57', './backup.js?v=57', './film.js?v=57', './snow.js?v=57', './card.js?v=57', './segs.js?v=57', './live.js?v=57', './edit.js?v=57', './i18n.js?v=57', './models/bike.bin?v=57', './models/cyclist.bin?v=57', './models/boarder.bin?v=57', './models/seated.bin?v=57', './models/hiker.bin?v=57', './models/hikerw.bin?v=57', './worker.js?v=57', './garmin.js?v=57', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-dark.svg', './icons/icon-light.svg', './icons/apple-touch-icon.png'];
const MAPS = /^https:\/\/((tiles\.mapterhorn\.com|tiles\.maps\.eox\.at|wmts\.geo\.admin\.ch|mapsneu\.wien\.gv\.at|orto1\.tile\.openstreetmap\.hu)\/|tiles\.openfreemap\.org\/planet\/)/;

self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ridgeline-') && k !== SHELL && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())));

let trimming = false;
async function trim() {
  if (trimming) return; trimming = true;
  try { const c = await caches.open(TILES), k = await c.keys(); for (const r of k.slice(0, Math.max(0, k.length - MAX_TILES))) await c.delete(r); } finally { trimming = false; }
}
const shelf = {}, open = n => shelf[n] || (shelf[n] = caches.open(n));
async function cacheFirst(name, req, e) {
  const c = await open(name), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) e.waitUntil(c.put(req, res.clone()).then(() => name === TILES && Math.random() < .02 ? trim() : 0).catch(() => {}));
  return res;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (MAPS.test(req.url)) return e.respondWith(cacheFirst(TILES, req.url, e));
  if (new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') return e.respondWith(fetch(req).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(SHELL).then(c => c.put('./', k))); } return r; }).catch(() => caches.match('./')));
  e.respondWith(cacheFirst(SHELL, req, e));
});
