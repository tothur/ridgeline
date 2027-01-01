// Ridgeline offline support. The page is fetched fresh when online; versioned scripts and map tiles come from the cache.
const SHELL = 'ridgeline-shell-v66', TILES = 'ridgeline-tiles-v1', MAX_TILES = 7000;
const CORE = ['./', './app.js?v=66', './core.js?v=66', './geo.js?v=66', './world.js?v=66', './figure.js?v=66', './lifts.js?v=66', './sights.js?v=66', './kitz.js?v=66', './swiss.js?v=66', './jungfrau.js?v=66', './weather.js?v=66', './insight.js?v=66', './fitness.js?v=66', './pack.js?v=66', './photos.js?v=66', './plan.js?v=66', './backup.js?v=66', './film.js?v=66', './snow.js?v=66', './card.js?v=66', './segs.js?v=66', './live.js?v=66', './edit.js?v=66', './ar.js?v=66', './i18n.js?v=66', './models/bike.bin?v=66', './models/cyclist.bin?v=66', './models/boarder.bin?v=66', './models/seated.bin?v=66', './models/hiker.bin?v=66', './models/hikerw.bin?v=66', './worker.js?v=66', './garmin.js?v=66', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-dark.svg', './icons/icon-light.svg', './icons/apple-touch-icon.png'];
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
  if (req.mode === 'navigate' && !/\/next\//.test(req.url)) return e.respondWith(fetch(req).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(SHELL).then(c => c.put('./', k))); } return r; }).catch(() => caches.match('./')));
  e.respondWith(cacheFirst(SHELL, req, e));
});
