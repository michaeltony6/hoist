// Shared by the tools: a local server for this project and headless Chrome.
// puppeteer-core is looked up in node_modules, or at the path in PUPPETEER. CHROME overrides the browser.
const path = require('path'), http = require('http'), fs = require('fs');
const root = path.resolve(__dirname, '..'), site = path.join(root, 'site');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const CHROME = process.env.CHROME || { darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }[process.platform] || 'google-chrome';

function serve(dir) {
  const server = http.createServer((q, r) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (name === '/blank') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!DOCTYPE html><title>blank</title>'); }
    let f = path.join(dir, name);
    if (!f.startsWith(dir)) { r.writeHead(403); return r.end(); }
    if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': (TYPES[f.split('.').pop()] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(e ? 'not found' : b); });
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.close(); server.closeAllConnections(); } })));
}
async function chrome() {
  let puppeteer;
  try { puppeteer = require(process.env.PUPPETEER || 'puppeteer-core'); } catch (e) { console.error('Install puppeteer-core (npm install puppeteer-core) or point PUPPETEER at a copy.'); process.exit(1); }
  return puppeteer.launch({ executablePath: CHROME, headless: 'new' });
}
module.exports = { root, site, serve, chrome };
