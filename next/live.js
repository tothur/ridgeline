'use strict';
// Open lifts and pistes today, for two regions: Grindelwald, Wengen, First and Mürren; Kitzsteinhorn and Maiskogel.
// The resort's own report gives the state of each piste and lift; the shapes on the map stay those of OpenStreetMap.
// The two are brought together here by area, number, name and colour. Where that is not certain the answer is null, never a guess.
const Live = (() => {
  const DF = { PISTE_EASY: 'e', PISTE_MEDIUM: 'i', PISTE_HARD: 'a', PISTE_VARIANT: 'f', PISTE_COMBINED: 'e', VALLEY_RUN: 'v' };
  const TOW = /^CHAIR|^SKI_LIFT|^CONVEYOR/, RIDE = /^CHAIR|^SKI_LIFT|^CONVEYOR|^CABLE|^AERIAL|^FUNI|^RACK/;
  const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), words = s => [...new Set(plain(s).split(/[^a-z0-9]+/).filter(w => w.length > 2))];
  // numbers start again in each area
  const AREA = { jungfrau: (la, lo) => lo < 7.912 ? '2' : la > 46.623 && lo > 8.0255 ? '3' : '1', kitz: () => 'K' };

  const pack = (A, T, L) => { if (!A.length || !T.length) throw Error('empty'); return { A, T, L, by: new Map([...T, ...L].filter(t => t.id).map(t => [(t.t ? 'L' : 'P') + t.id, t])), when: Date.now() }; };
  function readJ(j) {
    const A = [], T = [], L = [];
    for (const r of j.resorts || []) {
      const id = String(r.resort?.sismediaId || ''), s = r.summary || {}, ls = Object.entries(s.liftsByType || {}).filter(([k]) => TOW.test(k)), sum = k => ls.reduce((a, [, v]) => a + (v[k] || 0), 0), p = s.peakSnow || {}; if (!id) continue;
      A.push({ id, n: r.resort.name, at: Date.parse(r.lastUpdated) || 0, km: (s.pistes?.metersOpen || 0) / 1000, kmAll: (s.pistes?.metersTotal || 0) / 1000, lifts: sum('open'), liftsAll: sum('total'), top: p.heightInCm || 0, fresh: p.last24hInCm || 0 });
      for (const t of r.tracks || []) { const d = DF[t.trackType]; if (!d) continue; const m = /^(\d+[a-z]?)\s+(.*)$/.exec(t.name) || [0, '', t.name]; T.push({ id: t.sismediaTrackId ? id + ':' + t.sismediaTrackId : '', a: id, no: m[1], n: m[2].replace('➔', ' – ').trim(), d, open: t.status === 'OPEN', rep: !!t.showInReport, o: t.orderInReport || 0, w: words(m[2]) }); }
      for (const l of r.lifts || []) if (RIDE.test(l.liftType)) L.push({ id: id + ':' + l.sismediaLiftId, a: id, n: l.name, t: l.liftType, open: l.status === 'OPEN', rep: !!l.showInReport });
    }
    return pack(A, T, L);
  }
  // Kitzsteinhorn: the list behind the resort's own live map. It says open or closed, but no lengths and no snow depth
  function readK(j) {
    const D4 = { easy: 'e', medium: 'i', difficult: 'a' }, T = [], L = [], ok = s => s === 'open' || s === 'closed', said = s => ok(s) ? {} : { no4: 1 };
    (j.slopes || []).forEach((t, i) => { const n = t.popup?.title || '', m = /^(\d+[a-z]?|X\d+)\s+(.*)$/i.exec(n) || [0, '', n], x = /^X/i.test(m[1]), nm = x ? m[2].toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()) : m[2]; T.push({ id: ok(t.status) ? 'K:' + t.id : '', a: 'K', no: m[1], n: nm, d: x ? 'f' : D4[t.popup?.difficulty] || 'e', open: t.status === 'open', rep: true, o: i, w: words(nm), ...said(t.status) }); });
    for (const l of j.lifts || []) L.push({ id: ok(l.status) ? 'K:' + l.id : '', a: 'K', n: l.popup?.title || '', t: 'LIFT', open: l.status === 'open', rep: true, ...said(l.status) });
    const P = T.filter(t => t.d !== 'f'), F = T.filter(t => t.d === 'f'), up = L => L.filter(t => t.open).length, s = String(j.lastUpdate || ''), mo = +s.slice(5, 7);
    return pack([{ id: 'K', n: 'Kitzsteinhorn – Maiskogel', at: Date.parse(/Z|[+-]\d\d:\d\d$/.test(s) ? s : s + (mo > 3 && mo < 11 ? '+02:00' : '+01:00')) || 0, lifts: up(L), liftsAll: L.length, runs: up(P), runsAll: P.length, free: up(F), freeAll: F.length }], T, L);
  }
  const REG = [
    { id: 'jungfrau', box: [46.53, 7.85, 46.69, 8.10], src: 'https://www.jungfrau.ch/api/live-data/resort?locale=en', page: 'https://www.jungfrau.ch/en-gb/jungfrau-ski-region/slope-report/', who: 'Jungfraubahnen', read: readJ },
    { id: 'kitz', box: [47.16, 12.64, 47.285, 12.785], src: 'https://winter.intermaps.com/kitzsteinhorn/data?lang=en', page: 'https://www.kitzsteinhorn.at/en/winter/information/ski-map-opening-times', who: 'Kitzsteinhorn', read: readK }];
  const region = (la, lo, h = 0) => REG.find(({ box: b }) => la + h > b[0] && la - h < b[2] && lo + h * 1.45 > b[1] && lo - h * 1.45 < b[3]) || null;
  const area = (la, lo) => { const r = region(la, lo); return r ? AREA[r.id](la, lo) : ''; };
  async function load(r0) { const c = new AbortController(), k = setTimeout(() => c.abort(), 15000); try { const r = await fetch(r0.src, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw Error(r.status); return Object.assign(r0.read(await r.json()), { r: r0 }); } finally { clearTimeout(k); } }

  // the two arms of piste 36 above Allmend
  const WEST = la => la < 46.5797 ? 7.933 : la < 46.5804 ? 7.93 : la < 46.5819 ? 7.9296 - (la - 46.5804) * 1.07 : la < 46.5834 ? 7.9275 : 7.92715;
  // Where the open map and the report disagree on number or name, or where one way on the map runs over several sections
  const FIX = [
    ['1', (no, w, la, lo) => no === '3' && lo > 7.9792, '1:1'], ['1', (no, w, la, lo) => no === '3' && lo > 7.9645, '1:2'], ['1', no => no === '3', '1:3'],
    ['1', (no, w) => no === '1' && !w.length, '1:100'],
    ['1', (no, w) => no === '21' && w.includes('aspen') && w.includes('grund') && !w.includes('scheidegg'), '1:1'], ['1', (no, w, la, lo) => no === '21' && !w.length && lo > 7.985, '1:7'],
    ['1', no => no === '45', (la, lo) => lo < 7.932 && la > 46.5867 ? '1:125' : '1:129'],
    ['1', (no, w, la, lo) => no === '36' && w.includes('allmend') && w.includes('wengernalp') && la > 46.57935 && la < 46.5846, (la, lo) => lo < WEST(la) ? '1:102302' : '1:102303'],
    ['1', (no, w, la, lo) => no === '6' && la < 46.607 && lo > 7.953, '1:106'], ['1', no => no === '8', (la, lo) => lo < 7.9531 ? '1:104' : la > 46.6064 ? '1:105' : '1:106'],
    ['1', (no, w, la, lo) => no === '26' && !w.includes('gummi') && (la > 46.584 || la > 46.5768 && lo > 7.9722), (la, lo) => la > 46.584 ? '1:1021316' : la > 46.5795 && lo < 7.97385 ? '1:1021315' : ''],
    ['1', (no, w, la, lo) => no === '21' && w.includes('tschuggen') && w.includes('arven') && la > 46.6025 && la < 46.605 && lo < 7.9752, '1:107'], ['1', (no, w, la, lo) => no === '44' && la > 46.5866 && lo > 7.9474, '1:1021310'],
    ['3', (no, w, la, lo) => no === '3' && w.includes('berme') && la > 46.6615 && la < 46.6622 && lo > 8.059, '3:173'],
    ['3', no => no === '55', '3:172'], ['3', no => no === '53', '3:175'], ['3', (no, w) => w.includes('oberjoch') && w.includes('rot'), '3:181'], ['3', (no, w) => w.includes('stahlisboden') && w.includes('kirche'), '3:130'],
    ['2', (no, w) => no === '25' && w.includes('apollo'), '2:8'], ['2', (no, w, la, lo, d) => !no && !w.length && d === 'i' && la > 46.5815 && lo > 7.894, '2:7']
  ];
  function piste(D, no, n, d, la, lo) {
    const a = area(la, lo); if (!a) return null; no = String(no || '').toLowerCase(); const w = words(n); 
    for (const f of FIX) if (f[0] === a && f[1](no, w, la, lo, d)) return D.by.get('P' + (typeof f[2] === 'function' ? f[2](la, lo) : f[2])) || null; if (!no && !w.length) return null;
    const all = D.T.filter(t => t.a === a && t.id), hit = t => w.filter(x => t.w.some(y => x === y || x.length > 4 && y.length > 4 && (x.startsWith(y) || y.startsWith(x)))).length, col = t => t.d === d ? .5 : 0;
    const pick = L => { if (!L.length) return null; const S = L.map(t => [hit(t) / Math.max(1, t.w.length, w.length) * 3 + col(t) + (t.rep ? .25 : 0), t]).sort((x, y) => y[0] - x[0]), top = S.filter(s => s[0] > S[0][0] - .01); return top.every(s => s[1].open === top[0][1].open) ? top[0][1] : null; };
    let C = no ? all.filter(t => t.no.toLowerCase() === no) : []; if (C.some(t => t.rep)) C = C.filter(t => t.rep);
    // the same number with an entirely different name is another piste
    if (w.length) { const same = C.filter(hit); return pick(same.length ? same : all.filter(t => t.rep && hit(t) / Math.max(t.w.length, w.length) > .5)); }
    return pick(C);
  }

  const LF = { 1: [[/mannlichenbahn/, (la, lo) => lo > 7.9791 ? 15 : 16], [/sesselbahn mannlichen/, 21], [/lager/, 24], [/gummi/, 19], [/honegg/, 27], [/innerwengen/, 23], [/arven/, 18], [/lauberhorn/, 20], [/^wixi$/, 25], [/tschuggen/, 29], [/bumps/, 26], [/eigernordwand/, 28], [/wengiboden/, 30], [/figell?er/, 31], [/wengen lwm|wengen.*mannlichen/, 17], [/eiger express/, 600], [/^$|^lift$/, (la, lo) => Math.hypot(la - 46.6095, (lo - 7.943) * .69) < .002 ? 32 : 0]],
    3: [[/firstbahn/, la => la < 46.638 ? 4 : la < 46.6568 ? 3 : 5], [/oberjoch/, 6], [/schilt/, 8], [/grindel$/, 7], [/bargelegg/, 9], [/hohwald/, 11], [/bodmi/, 12], [/pfingstegg/, 201163]],
    2: [[/riggli/, 17], [/muttleren/, 14], [/kandahar/, 12], [/gimmeln/, 18], [/maulerhubel/, 13], [/winteregg/, 15], [/schiltgrat/, 11], [/stechelberg.*gimmelwald/, 6], [/stechelberg.*murren/, 5], [/gimmelwald.*murren/, 7], [/murren.*birg/, 8], [/birg.*schilthorn/, 9], [/murrenbahn/, 2], [/allmendhubel/, (la, lo, t) => /chair/.test(t) ? 19 : /platter|drag|t-bar/.test(t) ? 16 : 0]] };
  // on the open map with Roman numerals, in the report with Arabic ones
  const LK = [[/gletscherjet (i|1)$/, 'gletscherjet 1'], [/gletscherjet (ii|2)$/, 'gletscherjet 2'], [/gletscherjet 3/, 'gletscherjet 3'], [/gletscherjet 4/, 'gletscherjet 4'], [/sonnenkarbahn (i|1)$/, 'sonnenkarbahn 1'], [/sonnenkarbahn (ii|2)$/, 'sonnenkarbahn 2'], [/kitzlift (i|1)$/, 'kitzlift 1'], [/kitzlift (ii|2)$/, 'kitzlift 2'], [/maisilift/, 'maisilifte'], [/almbahn/, 'almbahn'], [/lechnerberg 1/, 'lechnerberglifte'], [/lechnerberg 2/, 'lechnerberglift 2'], [/magnetkopf/, 'magnetkopfllift'], [/maiskogelbahn/, 'mk maiskogelbahn'], [/k-onnection/, '3k k-onnection']];
  function lift(D, n, t, la, lo) { const a = area(la, lo), s = plain(n).trim(); if (a === 'K') { const f = LK.find(x => x[0].test(s)), nm = f ? f[1] : s; return D.L.find(l => l.id && plain(l.n).trim() === nm) || null; } for (const [re, id] of LF[a] || []) if (re.test(s)) { const i = typeof id === 'function' ? id(la, lo, t) : id; return i ? D.by.get('L' + a + ':' + i) || null : null; } return null; }

  return { region, area, load, piste, lift };
})();
if (typeof module !== 'undefined') module.exports = Live;
