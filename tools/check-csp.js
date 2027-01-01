// The page only runs its own scripts. This checks that the fingerprint of the inline one in index.html still fits after an edit.
const h = require('fs').readFileSync(__dirname + '/../index.html', 'utf8'), c = require('crypto'), csp = /Content-Security-Policy" content="([^"]+)/.exec(h)[1];
let bad = 0; for (const [, b] of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) { const k = "'sha256-" + c.createHash('sha256').update(b).digest('base64') + "'"; if (!csp.includes(k)) { bad++; console.log('missing', k); } }
console.log(bad ? 'NOT FITTING' : 'csp ok'); process.exit(bad ? 1 : 0);
