// Draws the PNG icons and the link-preview picture (site/og.png) from the game's own artwork.
// usage: node tools/images.cjs
const path = require('path'), fs = require('fs');
const { site, serve, chrome } = require('./chrome.cjs');

(async () => {
  const server = await serve(site), browser = await chrome();
  try {
    const icon = fs.readFileSync(path.join(site, 'icon.svg'), 'utf8'), square = icon.replace('rx="14"', '');
    // 180: iPhone home screen. 512 also serves as a maskable icon, so its picture sits inside the safe middle.
    const inset = square.replace(/<rect width="64" height="64"[^>]*>/, m => m + '<g transform="translate(6.4 6.4) scale(.8)">').replace('</svg>', '</g></svg>');
    await Promise.all([[180, square], [192, icon], [512, inset]].map(async ([size, svg]) => {
      const page = await browser.newPage();
      await page.setViewport({ width: size, height: size });
      await page.setContent(`<!DOCTYPE html><style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
      await page.screenshot({ path: path.join(site, `icon-${size}.png`), omitBackground: true });
    }));

    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 630 });
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
    await page.goto(server.url + 'blank');
    await page.setContent(`<!DOCTYPE html><link rel="stylesheet" href="${server.url}style.css">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:wght@500;600&family=Saira+Stencil+One&display=block">
      <style>body{display:block;width:1200px;height:630px;overflow:hidden;position:relative}body>svg{position:absolute;inset:0}
      .flag{left:101px;top:62px;width:600px;height:400px}
      .words{position:absolute;left:752px;top:118px;color:#fff;width:400px}
      .code{width:max-content;gap:7px;padding-top:9px}.code::before{top:4px;height:3px;left:-12px;right:-12px}.code svg{width:44px;height:44px;box-shadow:3px 4px 0 rgba(0,0,0,.22)}
      .big{font:400 128px/1 "Saira Stencil One";margin:18px 0 10px -4px}.words p{margin:0;font:600 35px/1.25 Saira}</style>
      <svg id="s" width="1200" height="630"></svg><div class="flag"><canvas id="c"></canvas><div class="folds"></div></div>
      <div class="words"><div class="code" id="code"></div><div class="big">Hoist</div><p>Name the hidden flag.<br>A new one every day.</p></div>`);
    await page.addScriptTag({ url: server.url + 'match.js' });
    await page.addScriptTag({ url: server.url + 'scene.js' });
    await page.evaluate(async () => {
      HoistScene.draw(document.querySelector('#s'), 1200, 630);
      document.querySelector('#code').innerHTML = HoistScene.row('Hoist');
      const W = 600, H = 400, get = async c => (await fetch('f/' + c + '.svg')).text(), target = await get('za');
      const T = await HoistMatch.grid(target, W, H), u = new Uint8Array(T.n);
      for (const c of ['nl', 'jm']) { const m = HoistMatch.compare(T, await HoistMatch.grid(await get(c), W, H)).mask; for (let i = 0; i < T.n; i++) u[i] |= m[i]; }
      const a = HoistMatch.soften(HoistMatch.clean(u, W, H, T.rgb), W, H), im = await HoistMatch.image(target, W, H);
      const cv = Object.assign(document.querySelector('#c'), { width: W, height: H }), x = cv.getContext('2d'), d = x.createImageData(W, H);
      for (let i = 0; i < T.n; i++) d.data[i * 4 + 3] = a[i];
      x.putImageData(d, 0, 0);
      x.globalCompositeOperation = 'source-in'; x.drawImage(im, 0, 0, W, H);
      x.globalCompositeOperation = 'destination-over';
      x.strokeStyle = '#b3bccb'; x.lineWidth = 1; x.beginPath();
      for (let i = -H; i < W; i += 7) { x.moveTo(i, 0); x.lineTo(i + H, H); x.moveTo(i, H); x.lineTo(i + H, 0); }
      x.stroke();
      x.fillStyle = '#c8cfdb'; x.fillRect(0, 0, W, H);
      await document.fonts.ready;
    });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: path.join(site, 'og.png') });
    for (const f of ['icon-180.png', 'icon-192.png', 'icon-512.png', 'og.png']) console.log(f, Math.round(fs.statSync(path.join(site, f)).size / 1024), 'KB');
  } finally { await browser.close(); server.close(); }
})();
