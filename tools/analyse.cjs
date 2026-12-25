// Adds look-alike and twin data to site/places.json by running tools/analyse.html in Chrome.
// usage: node tools/analyse.cjs [output-file]   (after tools/build.py)
const path = require('path'), fs = require('fs');
const { root, site, serve, chrome } = require('./chrome.cjs');
const file = path.join(site, 'places.json'), out = process.argv[2] || file;

// Flags that are the same design: the first code is the one that can be an answer.
// Same flag drawn with slightly different shades by flagcdn.
const ALSO_SAME = [['au', 'hm']];
const KEEP_FIRST = (a, b, P) => (P[a].k === 'c' ? 0 : 1) - (P[b].k === 'c' ? 0 : 1) || P[a].n.localeCompare(P[b].n);

(async () => {
  const server = await serve(root), browser = await chrome();
  try {
    const page = await browser.newPage();
    await page.goto(server.url + 'tools/analyse.html');
    const t0 = Date.now();
    const { like, twins, probe } = await page.evaluate(() => analyse());
    console.log(`compared all pairs in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const list = JSON.parse(fs.readFileSync(file, 'utf8')), P = Object.fromEntries(list.map(p => [p.c, p]));
    for (const p of list) { p.like = like[p.c]; delete p.same; delete p.dup; }
    console.log('twin candidates (perceptual %, strict %):');
    const group = {}; // code -> shared group array
    for (const [a, b, pct, strict] of twins) {
      const same = strict >= 97 || ALSO_SAME.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
      console.log(`  ${a} ${P[a].n} / ${b} ${P[b].n}: ${pct} / ${strict}${same ? '  -> same flag' : ''}`);
      if (!same) continue;
      const g = [...new Set([...(group[a] || [a]), ...(group[b] || [b])])];
      for (const c of g) group[c] = g;
    }
    for (const g of new Set(Object.values(group))) {
      const [keep, ...rest] = g.sort((x, y) => KEEP_FIRST(x, y, P));
      P[keep].same = rest;
      for (const c of rest) P[c].dup = keep;
      console.log(`  answer ${keep}; also accepted: ${rest.join(' ')}`);
    }
    console.log('probe pairs:', probe.map(x => x.join(' ')).join(' | '));
    fs.writeFileSync(out, '[\n' + list.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
    console.log('wrote', path.basename(out), (fs.statSync(out).size / 1024).toFixed(0), 'KB');
  } finally {
    await browser.close();
    server.close();
  }
})();
