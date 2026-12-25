// Plays the main paths in WebKit, the engine behind Safari and every iPhone browser. Needs a Mac with swiftc.
// It is not a phone: nothing here opens the on-screen keyboard or uses real touches.
// usage: node tools/webkit.cjs [screenshot-dir] [--only name,name]
const { execFileSync, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const { site, serve } = require('./chrome.cjs');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i < 0 ? '' : args.splice(i, 2)[1]; };
const only = opt('--only').split(',').filter(Boolean), shots = args[0];
const PLAYED = { v: 1, learned: true, geo: true, mi: true, pool: 'c', region: 'All', st: { d: { played: 5, won: 4, streak: 2, best: 3, lastWin: -9, dist: [0, 1, 2, 1, 0, 0, 0, 0] }, f: { won: 0, lost: 0, sum: 0 } } };
const free = (t, g, more) => ({ hash: '#free', state: { ...PLAYED, ...more, free: { t, g, h: 0, hs: [], end: '' } } });
const LAPTOP = { w: 1280, h: 800 };

/* These run inside the page, ahead of each scenario's own steps. */
const helpers = `
const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ok = (what, pass, more) => log(pass ? 'ok\\t' + what : 'FAIL ' + what + (more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more))));
const until = async (f, what) => { for (let i = 0; i < 200; i++) { if (f()) return; await wait(50); } throw new Error('waited too long for ' + what); };
const ready = n => until(() => $('#flag').style.width && !/Loading/.test($('#q').placeholder) && $$('.gb').length === n && !$('#dye.go'), n + ' guesses');
const search = name => { const q = $('#q'); q.focus(); q.value = name; q.dispatchEvent(new Event('input', { bubbles: true })); };
const type = async name => { search(name); await wait(30); $('#ask .go').click(); };
const text = s => $(s).textContent, saved = () => JSON.parse(localStorage['hoist.v1']);
const fits = () => ok('no sideways scroll', document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollWidth);
/* the share of a canvas that is each of these colors */
const share = (sel, ...want) => { const c = $(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = want.map(() => 0); let t = 0; for (let i = 0; i < d.length; i += 28) { if (d[i + 3] < 128) continue; t++; const k = want.findIndex(w => [0, 1, 2].every(j => Math.abs(d[i + j] - parseInt(w.slice(1 + j * 2, 3 + j * 2), 16)) < 8)); if (k >= 0) n[k]++; } return n.map(v => v / t); };
if ($('#atlasView').hidden) await ready($$('.gb').length);
`;
const scenarios = {
  'practice levels': { state: null, play: async () => {
    ok('a first visit starts there', location.hash === '#learn');
    $('[data-pick=fr]').click(); await ready(1); await shot('practice-1');
    ok('France colors in two stripes', text('.pc') === '67%', text('.pc'));
    ok('in real colors', share('#cv', '#ffffff')[0] > 0.2, share('#cv', '#ffffff'));
    $('[data-pick=it]').click(); await ready(2); $('[data-act=level]').click(); await ready(0);
    $('[data-pick=id]').click(); await ready(1); $('[data-pick=pl]').click(); await ready(2); $('[data-act=level]').click(); await ready(0);
    await type('Germany'); await ready(1); await wait(400); await shot('practice-3');
    $('[data-act=play]').click(); await wait(300); await ready(0);
    ok('then comes the daily flag', location.hash === '#daily', location.hash);
  } },
  'a whole game': { ...free('it', ['fr']), play: async () => {
    $('#look [data-look=green]').click(); await wait(200);
    ok('two stripes turn green', Math.abs(share('#cv', '#108443')[0] - 0.67) < 0.02, share('#cv', '#108443')); await shot('green');
    $('#look [data-look=real]').click(); $('#shape').click(); await wait(500);
    ok('it hangs at its true shape', Math.abs($('#flag').offsetHeight / $('#flag').offsetWidth - 2 / 3) < 0.01);
    await type('Ireland'); await ready(2); await type('Italy'); await ready(3); await wait(1000); await shot('won');
    ok('won', /Found in 3 guesses/.test(text('#result')), text('#result').slice(0, 80));
  } },
  'flags that look the same': { ...free('td', ['fr', 'it']), ...LAPTOP, play: async () => {
    const top = $$('.opt').map(e => Math.round(e.getBoundingClientRect().top)); fits(); await shot('laptop');
    ok('the switches share a line above the guesses', new Set(top).size === 1 && $('#set').getBoundingClientRect().bottom <= $('.gb').getBoundingClientRect().top, top);
    search('ma'); await wait(200); ok('flags show in the search', $$('#list img').length === 8);
    $('label[for=peek]').click(); await wait(300); await shot('names-only');
    ok('and go when switched off, with the list still open', !$('#list').hidden && !$$('#list img').length && $$('#list [data-c]').length === 8);
    await type('Romania'); await ready(3); await wait(1500); await shot('same-flag');
    ok('Romania counts for Chad', saved().free.end === 'won' && /You said Romania: same flag/.test(text('#result')), text('#result').slice(0, 120));
    ok('Enter would bring the next flag', document.activeElement.dataset.act === 'next');
    location.hash = '#atlas'; await wait(300); ok('both are in the atlas', $$('.ac.got').map(e => e.dataset.info).sort().join() === 'ro,td');
  } },
  'on a phone': { ...free('mc', ['fr']), play: async () => {
    const box = s => $(s).getBoundingClientRect(); fits(); await shot('phone');
    ok('the settings follow the guesses', box('#look').top >= box('.gb').bottom && box('#set').top >= box('#look').bottom);
    ok('and are big enough to tap', $$('.opt').every(e => e.offsetHeight >= 44), $$('.opt').map(e => e.offsetHeight));
    await type('Indonesia'); await ready(2); ok('Indonesia counts for Monaco', saved().free.end === 'won', text('#result').slice(0, 120));
  } },
  'on the smallest phone': { ...free('vc', ['fr', 'cf', 'io']), w: 320, h: 568, look: 'dark', play: async () => {
    fits(); ok('long names are shown whole', $$('.nm').every(e => e.scrollWidth <= e.clientWidth + 1)); $('.gb').scrollIntoView(); scrollBy(0, -300); await wait(200); await shot('small');
  } },
  'progress from another tab': { ...free('it', []), play: async () => {
    const s = saved(); s.st.d.won = 77; s.free.g = ['fr', 'ie']; localStorage['hoist.v1'] = JSON.stringify(s);
    dispatchEvent(new Event('focus')); await wait(200); await ready(2); await type('Kenya'); await ready(3);
    ok('is picked up and kept', saved().st.d.won === 77 && saved().free.g.join() === 'fr,ie,ke', saved().free.g);
  } },
  'the outline of Nepal': { ...free('np', ['fr', 'jp', 'us'], { shape: true }), ...LAPTOP, look: 'dark', play: async () => {
    await wait(500); await shot('nepal'); ok('is cut out', $('#cv').getContext('2d').getImageData($('#cv').width - 3, 3, 1, 1).data[3] === 0);
  } },
  'the atlas': { hash: '#atlas', state: { ...PLAYED, found: { br: 4 } }, ...LAPTOP, play: async () => {
    await wait(500); await shot('atlas'); ok('shows every flag', $$('.ac').length === 255); $('[data-info=gq]').click(); await wait(200); ok('details open', $('#infoDlg').open);
  } },
  'every flag is drawn as in Chrome': { ...free('it', []), play: async () => {
    const P = await (await fetch('places.json')).json(), G = {}, off = [], apart = [];
    await Promise.all(P.map(async p => { G[p.c] = await HoistMatch.grid(await (await fetch('f/' + p.c + '.svg')).text(), 480, 320); })); // the size the game compares at
    for (const p of P) {
      for (const [c, v] of p.like) { const d = Math.abs(HoistMatch.compare(G[p.c], G[c]).pct * 100 - v); if (d > 2) off.push(p.c + '/' + c + ' ' + d.toFixed(1)); } // places.json has the numbers from Chrome
      for (const c of p.same || []) if (HoistMatch.compare(G[p.c], G[c]).pct < 1) apart.push(p.c + '/' + c);
    }
    ok('matches agree within 2 points', !off.length, off);
    ok('flags that count for each other can’t be told apart', !apart.length, apart);
  } }
};

(async () => {
  const t0 = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hoist-webkit-')), bin = path.join(tmp, 'webkit');
  let bad = 0;
  try {
    if (process.platform !== 'darwin') return console.log('skipped: WebKit needs a Mac');
    execFileSync('swiftc', [path.join(__dirname, 'webkit.swift'), '-o', bin], { stdio: 'inherit' });
    if (shots) fs.mkdirSync(shots, { recursive: true });
    const queue = Object.entries(scenarios).filter(([n]) => !only.length || only.some(o => n.includes(o)));
    await Promise.all(Array.from({ length: 4 }, async (_, i) => {
      for (let s; (s = queue.shift());) {
        const [name, { w = 390, h = 664, look = 'light', hash = '', state, play }] = s, server = await serve(site), t1 = Date.now(); // its own server, so its own saved progress
        const start = path.join(tmp, i + '-start.js'), script = path.join(tmp, i + '.js');
        fs.writeFileSync(start, (state ? `localStorage['hoist.v1'] = ${JSON.stringify(JSON.stringify(state))};` : '') + (shots ? '' : 'window.shot = () => {};'));
        fs.writeFileSync(script, `${helpers}\nawait (${play})();`);
        const out = await new Promise(done => {
          const p = spawn(bin, [server.url + hash, w, h, look, start, script, shots || tmp].map(String)); let t = '';
          p.stdout.on('data', d => { t += d; }); p.on('close', c => done(t + (c ? `stopped with ${c}\n` : '')));
        });
        server.close();
        const lines = out.split('\n').filter(Boolean), good = lines.filter(l => l.startsWith('ok\t')).length, rest = lines.filter(l => !l.startsWith('ok\t'));
        if (!good && !rest.length) rest.push('nothing was checked');
        bad += rest.length;
        console.log(`${rest.length ? 'FAIL' : 'ok  '} WebKit: ${name} (${good} checks, ${Math.round((Date.now() - t1) / 1000)} s)${rest.map(l => '\n    ' + l).join('')}`);
      }
    }));
    console.log(`WebKit: ${bad ? bad + ' problems' : 'all good'} in ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  process.exitCode = bad ? 1 : 0;
})();
