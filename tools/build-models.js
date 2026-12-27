// Sculpts the figures once and packs them for the app: node tools/build-models.js
const Fig = require('../figure.js'), fs = require('fs'), zlib = require('zlib');
for (const k of process.argv[2] ? process.argv.slice(2) : ['bike', 'cyclist', 'boarder', 'seated', 'hiker', 'hikerw', 'runner', 'runnerw', 'moto', 'mrider', 'longboard', 'skater', 'scooter', 'scootist', 'skis', 'skier']) { const m = Fig.make[k](), n = m.verts, f = new Float32Array(m.vb), b = new Uint8Array(m.vb), o = Buffer.alloc(8 + n * 20 + m.n * 2); if (n > 65535) throw Error(k + ' is too large'); o.writeUInt32LE(n, 0); o.writeUInt32LE(m.n, 4);
  // columns compress far better than rows
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o.writeInt16LE(Math.round(f[i * 6 + c] * 16383), 8 + (c * n + i) * 2); for (let c = 0; c < 12; c++) o[8 + n * 6 + c * n + i] = b[i * 24 + 12 + c]; }
  let p = 0; for (let i = 0; i < m.n; i++) { o.writeInt16LE(((m.ix[i] - p) << 16) >> 16, 8 + n * 18 + i * 2); p = m.ix[i]; }
  const z = zlib.gzipSync(o.subarray(0, 8 + n * 18 + m.n * 2), { level: 9 }); fs.writeFileSync(__dirname + `/../models/${k}.bin`, z); console.log(k, n, m.n / 3, (z.length / 1024 | 0) + ' KB'); }
