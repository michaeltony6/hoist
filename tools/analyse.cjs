// Adds look-alike and twin data to site/places.json by running tools/analyse.html in Chrome.
// usage: node tools/analyse.cjs [output-file]   (after tools/build.py)
//   like: the four closest flags, with how much of each matches
//   same: other places whose flag can't be told apart in the game, so any of them counts
//   dup:  for a territory that flies another country's flag, the country that is asked instead
const path = require('path'), fs = require('fs');
const { root, site, serve, chrome } = require('./chrome.cjs');
const file = path.join(site, 'places.json'), out = process.argv[2] || file;

(async () => {
  const server = await serve(root), browser = await chrome();
  try {
    const page = await browser.newPage(), t0 = Date.now();
    await page.goto(server.url + 'tools/analyse.html');
    const { like, twins } = await page.evaluate(() => analyse());
    console.log(`compared all pairs in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const list = JSON.parse(fs.readFileSync(file, 'utf8')), P = Object.fromEntries(list.map(p => [p.c, p])), group = {};
    for (const p of list) { p.like = like[p.c]; delete p.same; delete p.dup; }
    for (const [a, b, ab, ba] of twins) {
      const same = ab === 100 && ba === 100;
      console.log(`  ${P[a].n} / ${P[b].n}: ${Math.min(ab, ba)}%${same ? ', the same flag' : ''}`);
      if (same) for (const c of (group[a] = group[b] = new Set([a, b, ...(group[a] || []), ...(group[b] || [])]))) group[c] = group[a];
    }
    for (const g of new Set(Object.values(group))) {
      const all = [...g].sort((x, y) => (P[y].k === 'c') - (P[x].k === 'c') || P[x].n.localeCompare(P[y].n)); // countries first
      for (const c of all) { P[c].same = all.filter(x => x !== c); if (P[c].k !== 'c' && c !== all[0]) P[c].dup = all[0]; }
      console.log(`  asked: ${all.filter(c => !P[c].dup).map(c => P[c].n).join(', ')}; counts too: ${all.filter(c => P[c].dup).map(c => P[c].n).join(', ') || 'each for the other'}`);
    }
    fs.writeFileSync(out, '[\n' + list.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
    console.log('wrote', path.basename(out), (fs.statSync(out).size / 1024).toFixed(0), 'KB');
  } finally {
    await browser.close();
    server.close();
  }
})();
