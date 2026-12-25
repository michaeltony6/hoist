// Writes a fingerprint of the site's files into index.html and sw.js, so that browsers
// always load one release as a matching set. usage: node tools/stamp.cjs
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const site = path.resolve(__dirname, '..', 'site'), hash = crypto.createHash('sha256');
const STAMP = { 'index.html': /(\?v=)\w+/g, 'sw.js': /(const V = ')\w+/g };
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === '.DS_Store' ? [] : [path.join(dir, e.name)]);
const put = (name, version) => fs.readFileSync(path.join(site, name), 'utf8').replace(STAMP[name], (m, before) => before + version);

for (const name of walk(site).map(f => path.relative(site, f)).sort()) hash.update(name + '\0').update(STAMP[name] ? put(name, '0') : fs.readFileSync(path.join(site, name)));
const version = hash.digest('hex').slice(0, 8);
for (const name of Object.keys(STAMP)) { const text = put(name, version); fs.writeFileSync(path.join(site, name), text); }
console.log('release', version);
