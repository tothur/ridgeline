// Lists English text without a Hungarian translation, and translations nothing uses: node tools/check-language.js
const fs = require('fs'), Lang = require('../i18n.js'), at = f => fs.readFileSync(__dirname + '/../' + f, 'utf8'), HU = Lang.HU, used = new Set(), code = ['app.js','dial.js', 'core.js', 'insight.js', 'lifts.js', 'weather.js', 'garmin.js', 'photos.js', 'plan.js', 'backup.js', 'film.js', 'snow.js', 'card.js', 'segs.js', 'fitness.js', 'pack.js'].map(at).join('\n');
for (const m of code.matchAll(/\$t\(\s*(?:[^'`(),]*\?\s*)?'((?:[^'\\]|\\.)*)'/g)) used.add(m[1]);
const html = at('index.html').replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<svg[\s\S]*?<\/svg>/g, '').replace(/<p[^>]*data-t=[\s\S]*?<\/p>/g, '').split('<body')[1];
for (const m of html.matchAll(/aria-label="([^"]+)"/g)) used.add(m[1]); for (const m of html.matchAll(/>([^<>]+)</g)) if (/[A-Za-z]{2}/.test(m[1])) used.add(m[1].trim());
const same = /^(Ridgeline|English|Magyar|km\/h|bpm|W|km|m)$/, miss = [...used].filter(s => !HU[s] && !same.test(s)), all = code + html, idle = Object.keys(HU).filter(k => !used.has(k) && !all.includes(k.replace(/^cam\|/, '')));
const slots = s => (s.match(/\{\w+\}/g) || []).sort().join(), bad = Object.entries(HU).filter(([k, v]) => slots(k) !== slots(v)).map(x => x[0]);
console.log('missing', miss, '\nunused', idle, '\nplaceholders differ', bad); process.exit(miss.length || bad.length ? 1 : 0);
