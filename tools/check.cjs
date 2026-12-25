// Plays Hoist in headless Chrome and checks what a player would see. Scenarios are independent and
// run side by side. Every page gets its own local server, so its saved progress is its own too.
// usage: node tools/check.cjs [screenshot-dir] [--url https://live-site/] [--only name,name]
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { site, serve, chrome } = require('./chrome.cjs');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i < 0 ? '' : args.splice(i, 2)[1]; };
const live = opt('--url'), only = opt('--only').split(',').filter(Boolean), shots = args[0];
if (shots) fs.mkdirSync(shots, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const P = JSON.parse(fs.readFileSync(path.join(site, 'places.json'), 'utf8')), BY = Object.fromEntries(P.map(p => [p.c, p]));
const PLAYED = { v: 1, learned: true, geo: true, mi: false, pool: 'c', region: 'All', st: { d: { played: 5, won: 4, streak: 2, best: 3, lastWin: -9, dist: [0, 1, 2, 1, 0, 0, 0, 0] }, f: { won: 0, lost: 0, sum: 0 } } };
let browser, failed = 0;

const scenarios = {
  async 'first visit: practice levels lead into the daily flag'({ open, ok, shot, ready }) {
    const p = await open({ phone: true, state: null });
    ok('starts in the practice levels', await p.evaluate(() => location.hash) === '#learn' && /level 1 of 3/i.test(await text(p, '#sub')));
    ok('level 1 has no guess box to distract', !await visible(p, '#ask'));
    await shot(p, 'learn-1');
    await p.tap('[data-pick=fr]'); await ready(p, 1);
    ok('France colors in two stripes', await match(p, 0) === 67);
    await shot(p, 'learn-1b');
    await p.tap('[data-pick=be]'); await ready(p, 2);
    ok('a wrong pick gets its own explanation', /Belgium shares only the red/.test(await text(p, '#coach')));
    await p.tap('[data-pick=it]'); await ready(p, 3);
    await p.tap('[data-act=level]'); await ready(p, 0);
    await p.tap('[data-pick=id]'); await ready(p, 1);
    ok('Indonesia matches nothing on Poland', await match(p, 0) === 0);
    await shot(p, 'learn-2');
    await p.tap('[data-pick=pl]'); await ready(p, 2);
    await p.tap('[data-act=level]'); await ready(p, 0);
    ok('level 3 shows the guess box', await visible(p, '#ask'));
    await p.tap('[data-pick=be]'); await ready(p, 1);
    ok('level 3 explains the distance', /east of Belgium/.test(await text(p, '#coach')), await text(p, '#coach'));
    await shot(p, 'learn-3');
    await type(p, 'Germany'); await ready(p, 2);
    ok('it ends with a way on', /Play today/.test(await text(p, '#coach')));
    await shot(p, 'learn-4');
    await p.tap('[data-act=play]'); await wait(400); await ready(p, 0);
    ok('then the daily flag', await p.evaluate(() => location.hash) === '#daily' && /today/.test(await text(p, '#title')));
    const s = await state(p);
    ok('the three flags are in the collection and the streak is untouched', Object.keys(s.found).sort().join() === 'de,it,pl' && s.st.d.played === 0);
    await p.goto(p.base); await ready(p, 0);
    ok('a second visit goes straight to the daily flag', !await visible(p, '#coach') && await visible(p, '#ask'));
  },
  async 'first visit: skipping, and leaving by a tab'({ open, ok, ready }) {
    const p = await open({ state: null });
    await p.click('[data-act=skip]'); await wait(300); await ready(p, 0);
    ok('skip goes to the daily flag', await visible(p, '#ask') && (await state(p)).learned);
    const q = await open({ state: null });
    await q.click('.tabs [data-v=free]'); await wait(300); await ready(q, 0);
    ok('a tab leaves the lesson too', await visible(q, '#freeOpts') && (await state(q)).learned);
    const a = await open({ state: null, hash: '#atlas', plain: true });
    ok('the atlas opens without a lesson, header in view', await visible(a, '#atlasView') && await a.evaluate(() => scrollY) === 0);
    await a.click('.tabs [data-v=free]'); await wait(300); await ready(a, 0);
    ok('but the first game after it starts with one', /level 1/i.test(await text(a, '#sub')) && !(await state(a)).learned);
    const before = await a.evaluate(() => history.length);
    await a.click('[data-act=skip]'); await wait(300); await ready(a, 0);
    ok('then goes where they were heading, and Back won’t reopen it', await a.evaluate(() => location.hash) === '#free' && await a.evaluate(() => history.length) === before);
  },
  async 'level 3 rescues a player who is lost'({ open, ok, ready }) {
    const p = await open({ state: { ...PLAYED, learned: false, learn: { i: 2, t: 'de', g: [], h: 0, hs: [], end: '' } } });
    await type(p, 'Japan'); await ready(p, 1); await type(p, 'Brazil'); await ready(p, 2); await type(p, 'United Nations'); await ready(p, 3);
    ok('an organization has no distance', /isn’t a place/.test(await text(p, '#coach')), await text(p, '#coach'));
    ok('after three misses it offers three flags', await p.$$eval('[data-pick]', x => x.length) === 3);
    await p.click('#hintBtn'); await wait(200);
    ok('hints work in the lesson', /Region/.test(await text(p, '#hints')));
  },
  async 'daily: guess, hint, win, share'({ open, ok, shot, ready }) {
    const p = await open({}), t = (await state(p)).daily.t, a = BY[t];
    const wrong = ['France', 'Japan', 'Brazil', 'Germany'].filter(n => n !== a.n).slice(0, 3);
    for (const [i, n] of wrong.entries()) { await type(p, n); await ready(p, i + 1); }
    ok('colors found are named', /Colors found/.test(await text(p, '#know')) || await match(p, 0) < 2);
    await shot(p, 'daily-laptop');
    for (let i = 0; i < 4 && !await p.$eval('#hintBtn', b => b.disabled); i++) { await p.click('#hintBtn'); await wait(1100); }
    ok('hints never contain the answer', !(await text(p, '#hints')).includes(a.n), await text(p, '#hints'));
    const alias = a.a.find(x => /^[A-Za-z' ]+$/.test(x) && x.length > 4) || a.n;
    await type(p, alias); await ready(p, 4);
    ok('another name for the flag is accepted', await visible(p, '#result') && /Found in 4 guesses/.test(await text(p, '#result')), alias);
    ok('the guess box is gone once it is over', !await visible(p, '#ask'));
    ok('its name flies in signal flags', await p.$$eval('#dress .sf', x => x.length) === a.n.normalize('NFD').replace(/[^A-Za-z]/g, '').length);
    await wait(1800); await shot(p, 'daily-won');
    await p.click('[data-act=share]'); await wait(300);
    const s = await p.evaluate(() => window.copied || document.querySelector('#acts textarea')?.value);
    ok('the result has a score, squares and a link, not the answer', /^Hoist \d+: 4 guesses \(\d hints?\)\n\S+\nhttps:\/\/\S+$/.test(s) && !s.includes(a.n), JSON.stringify(s));
    const st = (await state(p)).st.d;
    ok('the win is counted once', st.played === 6 && st.won === 5 && st.dist[3] === 2);
    await p.reload(); await ready(p, 4);
    ok('the finished game is still there after a reload', await visible(p, '#result') && (await state(p)).st.d.played === 6);
  },
  async 'daily: giving up takes two taps'({ open, ok, shot, ready }) {
    const p = await open({ phone: true, dark: true });
    await type(p, 'Kenya'); await ready(p, 1);
    ok('each guess is read out', /^Kenya, \d+% match, answer /.test(await text(p, '#say')), await text(p, '#say'));
    await p.tap('#giveBtn'); await wait(200);
    ok('the first tap only asks', /again/.test(await text(p, '#giveBtn')) && !(await state(p)).daily.end);
    await type(p, 'Peru'); await ready(p, 2);
    await p.tap('#giveBtn'); await wait(200);
    ok('a guess in between takes it back', /again/.test(await text(p, '#giveBtn')) && !(await state(p)).daily.end);
    await p.tap('#giveBtn'); await wait(1300);
    const s = await state(p);
    ok('the second one ends it and the streak', s.daily.end === 'lost' && s.st.d.streak === 0 && s.st.d.played === 6);
    ok('no signal flags for a flag not found', !await p.$('#dress .sf'));
    await shot(p, 'dark-phone-given-up');
  },
  async 'free play and challenge links'({ open, ok, shot, ready }) {
    const p = await open({ hash: '#free', dark: true });
    await p.click('[data-pool=e]'); await wait(300); await ready(p, 0);
    const t = (await state(p)).free.t;
    await type(p, t === 'td' ? 'Mali' : 'Chad'); await ready(p, 1);
    await shot(p, 'dark-free');
    await type(p, BY[t].n); await ready(p, 2);
    ok('a famous flag, found in two', BY[t].k === 'c' && (await state(p)).st.f.won === 1);
    await p.click('[data-act=dare]'); await wait(300);
    const s = await p.evaluate(() => window.copied || document.querySelector('#acts textarea')?.value), hash = s.match(/#c-\w+$/)?.[0];
    ok('the challenge does not name the flag', !!hash && !s.includes(BY[t].n) && /2 guesses/.test(s), s);
    const q = await open({ state: null, hash });
    ok('a friend new to the game gets the lesson first', /level 1/i.test(await text(q, '#sub')));
    await q.click('[data-act=skip]'); await wait(300); await ready(q, 0);
    const d = await state(q);
    ok('then the same flag and the score to beat', d.dare.t === t && d.dare.by === 2 && /needed 2/.test(await text(q, '#sub')), JSON.stringify(d.dare));
    await type(q, BY[t].n); await ready(q, 1);
    ok('beating it says so', /beat your friend/.test(await text(q, '#result')));
    const bad = await open({ hash: '#c-zzzzz' });
    ok('a broken link falls back to the daily flag', /today/.test(await text(bad, '#title')) && /broken/.test(await text(bad, '#toast')));
  },
  async 'challenge links decode for every flag'({ open, ok }) {
    const p = await open({}), codes = P.filter(q => !q.dup).map(q => q.c);
    const bad = await p.evaluate(async codes => { // drive the real links through the address bar's hash
      const out = [], click = c => { const b = document.createElement('button'); b.dataset.send = c; document.body.append(b); b.click(); b.remove(); };
      for (const c of codes) {
        window.copied = ''; click(c); await new Promise(r => setTimeout(r, 0));
        const h = (window.copied || '').match(/#c-[0-9a-z]{5}$/);
        if (!h) { out.push(c + ' no link'); continue; }
        location.hash = h[0]; await new Promise(r => addEventListener('hashchange', r, { once: true })); await new Promise(r => setTimeout(r, 0));
        const d = JSON.parse(localStorage['hoist.v1']).dare;
        if (!d || d.t !== c || d.by !== 0) out.push(c + ' became ' + (d && d.t));
      }
      return out;
    }, codes);
    ok(`all ${codes.length} answers survive the round trip`, !bad.length, bad.slice(0, 5).join('; '));
  },
  async 'earlier flags'({ open, ok, shot, ready }) {
    const p = await open({ phone: true });
    await p.tap('[data-act=past]'); await wait(300);
    const n = await p.$$eval('.cal button', x => x.length), today = (await state(p)).daily.day;
    ok('every day so far is on the calendar', n === today, `${n} of ${today}`);
    await p.tap('[data-day="3"]'); await wait(400); await ready(p, 0);
    const t = (await state(p)).past[3].t;
    await type(p, BY[t].n); await ready(p, 1);
    const s = await state(p);
    ok('an old flag can be found without touching the record', s.past[3].end === 'won' && s.st.d.played === 5 && s.found[t] === 1);
    await p.tap('#result [data-act=past]'); await wait(300);
    ok('and it is marked', await p.$eval('[data-day="3"]', b => b.className.includes('won')));
    await shot(p, 'calendar');
  },
  async 'midnight and the streak'({ open, ok, ready }) {
    const p = await open({}), day = (await state(p)).daily.day, t = (await state(p)).daily.t, prev = { ...PLAYED, st: { ...PLAYED.st, d: { ...PLAYED.st.d, streak: 7, best: 7, lastWin: day - 1 } }, daily: { day: day - 1, t: 'fr', g: ['it'], h: 0, hs: [], end: '' } };
    const q = await open({ state: prev });
    const s = await state(q);
    ok('a new day brings a new flag and keeps the unfinished one', s.daily.day === day && s.past[day - 1].g[0] === 'it');
    await type(q, BY[t].n); await ready(q, 1);
    ok('winning on consecutive days extends the streak', (await state(q)).st.d.streak === 8 && (await state(q)).st.d.best === 8);
  },
  async 'progress saved by the first version still loads'({ open, ok, ready }) {
    const old = { v: 1, geo: true, pool: 'c', region: 'All', recent: ['ad'], daily: null, free: { t: 'se', g: ['fr', 'dk'], h: 2, end: '' }, st: { d: { played: 3, won: 3, streak: 3, best: 3, lastWin: 15, dist: [0, 0, 1, 2, 0, 0, 0, 0] }, f: { won: 1, lost: 0, sum: 5 } } };
    const p = await open({ state: old, hash: '#free' });
    ok('no lesson for someone who has played', !await visible(p, '#coach'));
    ok('the game under way is intact', await p.$$eval('.gb', x => x.length) === 2 && /Capital starts with S/.test(await text(p, '#hints')));
    const s = await state(p);
    ok('the record is intact', s.st.d.played === 3 && s.st.f.sum === 5 && s.st.d.pure === 0);
    const q = await open({ state: { v: 1, junk: true } });
    ok('a damaged save starts afresh', await visible(q, '#coach'));
  },
  async 'typing on a phone with the keyboard open'({ open, ok, shot, ready }) {
    const p = await open({ phone: true });
    await type(p, 'Türkiye'); await ready(p, 1);
    await p.setViewport({ width: 390, height: 380, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.tap('#q'); await wait(300); await p.type('#q', 'ma'); await wait(500);
    const b = await p.evaluate(() => { const r = s => { const x = document.querySelector(s).getBoundingClientRect(); return [x.top, x.bottom]; }; return { flag: r('#flag'), box: r('#q'), second: r('#o1'), h: innerHeight }; });
    ok('flag, box and matches all fit above it', b.flag[0] >= 0 && b.box[1] < b.h && b.second[1] < b.h, JSON.stringify(b));
    await shot(p, 'phone-typing');
    await p.evaluate(() => document.querySelector('#q').blur()); await wait(300);
    ok('the scene grows back afterwards', !await p.evaluate(() => document.documentElement.style.getPropertyValue('--sh')));
  },
  async 'finding names'({ open, ok }) {
    const p = await open({}), first = async q => { await p.$eval('#q', e => { e.value = ''; }); await p.type('#q', q); await wait(60); return p.evaluate(() => [...document.querySelectorAll('#list [data-c]')].map(e => e.dataset.c)); };
    for (const [q, c] of [['Niger', 'ne'], ['Guinea', 'gn'], ['Turkey', 'tr'], ['ivory', 'ci'], ['cote d', 'ci'], ['holland', 'nl'], ['usa', 'us'], ['uk', 'gb'], ['st lucia', 'lc'], ['Sao Tome', 'st'], ['Swaziland', 'sz'], ['Cape V', 'cv'], ['Philipines', 'ph'], ['Columbia', 'co'], ['Kazakstan', 'kz'], ['Lichtenstein', 'li'], ['Argentnia', 'ar'], ['Morroco', 'ma'], ['Czech', 'cz'], ['england', 'gb-eng']]) {
      const got = await first(q); ok(`“${q}” finds ${BY[c].n}`, got[0] === c, got.join(' '));
    }
    ok('nonsense finds nothing', !(await first('xqzzt')).length);
  },
  async 'gray cloth says what is ruled out'({ open, ok, ready }) {
    const p = await open({ state: { ...PLAYED, free: { t: 'pl', g: ['id', 'fr'], h: 0, hs: [], end: '' } }, hash: '#free' });
    const at = async (x, y) => { const r = await p.$eval('#flag', e => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }); await p.mouse.move(r[0] + r[2] * x - 2, r[1] + r[3] * y); await p.mouse.move(r[0] + r[2] * x, r[1] + r[3] * y); await wait(120); return text(p, '#tip'); };
    ok('undyed part', /Ruled out here:\s*red\s*dark blue/.test(await at(0.15, 0.25)), await text(p, '#tip'));
    ok('dyed part', (await at(0.5, 0.25)).trim() === 'white', await text(p, '#tip'));
    await p.click('.gb'); await wait(200);
    ok('a guess can be looked at alone', await p.$eval('.gb', b => b.getAttribute('aria-pressed')) === 'true');
  },
  async 'atlas, details and stats'({ open, ok, shot, ready }) {
    const p = await open({ state: { ...PLAYED, found: { br: 4 } }, hash: '#atlas', plain: true });
    ok('all flags listed', await p.$$eval('.ac', x => x.length) === P.length);
    ok('found ones marked', await p.$$eval('.ac.got', x => x.map(e => e.dataset.info).join()) === 'br');
    await shot(p, 'atlas');
    await p.select('#af', 'y'); ok('filter by found', await p.$$eval('.ac', x => x.length) === 1); await p.select('#af', '');
    await p.type('#aq', 'guinea'); await wait(100); ok('search', await p.$$eval('.ac', x => x.length) >= 4);
    await p.click('[data-info=gq]'); await wait(300);
    ok('details', /Ciudad de la Paz/.test(await text(p, '#infoBody')) && await p.$$eval('#infoBody .sigs svg', x => x.length) === 16);
    await shot(p, 'details');
    await p.keyboard.press('Escape'); await p.evaluate(() => scrollTo(0, 2000)); await p.evaluate(() => { location.hash = '#daily'; }); await wait(300); await ready(p, 0);
    ok('coming back from far down the atlas starts at the top', await p.evaluate(() => scrollY) === 0);
    await p.keyboard.press('Escape'); await p.click('#statsBtn'); await wait(200);
    ok('stats', /1 of 250 flags/.test(await text(p, '#statsBody')));
    await shot(p, 'stats');
  },
  'layout on phones': t => layout(t, [[320, 568], [360, 640], [390, 700], [430, 800]]),
  'layout on tablets': t => layout(t, [[699, 900], [700, 900], [844, 390]]),
  'layout on computers': t => layout(t, [[1024, 768], [1440, 900], [1920, 1080]]),
  async 'the order of daily flags has not changed'({ open, ok }) {
    const p = await open({}), codes = await p.evaluate(P => { const a = P.filter(p => p.k === 'c').map(p => p.c).sort(), r = HoistScene.rng(20261208); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, P);
    const s = await state(p), print = crypto.createHash('sha256').update(codes.join()).digest('hex').slice(0, 16);
    ok('same shuffle as at launch', print === '6e1c10f8a5e8107c', print);
    ok('today follows it', codes[(s.daily.day - 1) % codes.length] === s.daily.t);
  },
  async 'plays even if the font server never answers'({ open, ok, ready }) {
    const p = await open({ state: null, noFonts: true });
    await p.click('[data-pick=fr]'); await ready(p, 1);
    ok('the first level works in plain lettering', await match(p, 0) === 67);
  },
  async 'a release is one matching set of files'({ open, ok }) {
    const p = await open({}), r = await p.evaluate(async () => {
      const page = await (await fetch('./')).text(), sw = await (await fetch('sw.js')).text(), v = [...page.matchAll(/\?v=(\w+)/g)].map(m => m[1]).concat(/const V = '(\w+)'/.exec(sw)[1]);
      const need = [...page.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]).concat('og.png', 'icon-512.png', 'places.json');
      return { v: [...new Set(v)], missing: (await Promise.all(need.map(async u => (await fetch(u)).ok ? '' : u))).filter(Boolean), icons: (await (await fetch('manifest.webmanifest')).json()).icons.length };
    });
    ok('one version everywhere', r.v.length === 1, r.v.join(' '));
    ok('every file it points to exists', !r.missing.length && r.icons === 4, r.missing.join(' '));
  },
  async 'works offline once visited'({ open, ok, ready }) {
    if (live) return ok('checked against a local copy only', true);
    const p = await open({});
    await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })); });
    await p.reload(); await ready(p, 0); await type(p, 'France'); await ready(p, 1);
    ok('the lettering is kept for later too', await p.evaluate(async () => !!await caches.match(document.querySelector('link[href*="googleapis.com/css"]').href)));
    p.server.close(); p.quiet = true;
    ok('the server is really gone', await p.evaluate(() => fetch('robots.txt?' + Math.random()).then(() => false, () => true)));
    await p.reload(); await ready(p, 1);
    ok('the page, the flag and the guess come back with no connection', await p.$$eval('.gb', x => x.length) === 1 && await p.$eval('#cv', c => c.width > 0));
  }
};

async function layout({ open, ok, shot }, sizes) {
  const p = await open({ state: { ...PLAYED, free: { t: 'vc', g: ['fr', 'jp', 'br'], h: 2, hs: ['region', 'color:green'], end: 'won' } }, hash: '#free' });
  for (const [w, h] of sizes) {
    await p.setViewport({ width: w, height: h }); await wait(150);
    for (const hash of ['#daily', '#free', '#learn', '#atlas']) {
      await p.evaluate(x => { location.hash = x; }, hash); await wait(120);
      const r = await p.evaluate(() => { const f = document.querySelector('#flag').getBoundingClientRect(), s = document.querySelector('#scene').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, out: s.width ? Math.max(f.right - s.right, f.bottom - s.bottom, s.left - f.left) : 0, cut: [...document.querySelectorAll('.rh h2')].filter(e => { e.style.overflowWrap = 'normal'; const bad = e.scrollWidth > e.clientWidth + 1; e.style.overflowWrap = ''; return bad; }).length }; });
      if (r.over > 0 || r.out > 0 || r.cut) ok(`${w}px ${hash}`, false, JSON.stringify(r));
    }
    if (shots) { await p.evaluate(() => { location.hash = '#free'; }); await wait(1500); await shot(p, 'width-' + w); }
  }
  ok('no sideways scroll, no word cut in two, flag always inside its scene', true);
}

const text = (p, s) => p.$eval(s, e => e.textContent);
const visible = (p, s) => p.$eval(s, e => !!e.offsetParent && !e.hidden);
const state = p => p.evaluate(() => JSON.parse(localStorage['hoist.v1']));
const match = (p, i) => p.$$eval('.pc', (x, i) => parseInt(x[i].textContent, 10), i);
async function type(p, name) { await p.focus('#q'); await p.type('#q', name); await p.keyboard.press('Enter'); }
/* Wait until the board is loaded, holds n guesses and has finished coloring in. */
const ready = (p, n) => p.waitForFunction(n => document.querySelector('#flag').style.width && !/Loading/.test(document.querySelector('#q').placeholder) && document.querySelectorAll('.gb').length === n && !document.querySelector('#dye.go'), { timeout: 15000 }, n);

async function run(name, fn) {
  const errors = [], lines = [], opened = [], t0 = Date.now();
  const ok = (what, pass, more) => { if (!pass) { failed++; lines.push(`    FAIL ${what}${more ? ': ' + more : ''}`); } else ok.n = (ok.n || 0) + 1; };
  const shot = (p, file) => shots ? p.screenshot({ path: path.join(shots, file + '.png'), captureBeyondViewport: false }) : null;
  async function open({ phone, dark, state = PLAYED, hash = '', plain, noFonts }) {
    const server = live ? null : await serve(site), c = live ? await browser.createBrowserContext() : browser, p = await c.newPage();
    Object.assign(p, { server, base: live || server.url });
    await (await p.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true }); // background tabs would pause animations
    opened.push(live ? c : p, server);
    p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !p.quiet) errors.push(m.text() + ' ' + (m.location().url || '')); });
    p.on('pageerror', e => errors.push(String(e)));
    await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
    await p.setViewport(phone ? { width: 390, height: 700, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 860 });
    await p.evaluateOnNewDocument(s => {
      if (s && !localStorage['hoist.v1']) localStorage['hoist.v1'] = JSON.stringify(s);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } } });
      Object.defineProperty(navigator, 'share', { value: async d => { window.copied = d.text; } });
    }, state);
    if (noFonts) { await p.setRequestInterception(true); p.on('request', r => { if (!/googleapis|gstatic/.test(r.url())) r.continue(); }); }
    await p.goto(p.base + hash, noFonts ? { waitUntil: 'domcontentloaded' } : {});
    if (plain) await p.waitForSelector('.ac'); else await p.waitForFunction(() => document.querySelector('#flag').style.width && !/Loading/.test(document.querySelector('#q').placeholder), { timeout: 15000 });
    return p;
  }
  try { await fn({ open, ok, shot, ready }); } catch (e) { failed++; lines.push('    FAIL stopped: ' + e.message.split('\n')[0]); }
  if (errors.length) { failed++; lines.push('    FAIL console: ' + [...new Set(errors)].slice(0, 4).join(' | ')); }
  await Promise.all(opened.filter(Boolean).map(async x => { try { await x.close(); } catch (e) { /* already closed */ } }));
  console.log(`${lines.length ? 'FAIL' : 'ok  '} ${name} (${ok.n || 0} checks, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  if (lines.length) console.log(lines.join('\n'));
}

(async () => {
  const t0 = Date.now();
  browser = await chrome();
  const queue = Object.entries(scenarios).filter(([n]) => !only.length || only.some(o => n.includes(o)));
  try { await Promise.all(Array.from({ length: 5 }, async () => { for (let s; (s = queue.shift());) await run(...s); })); }
  finally { await browser.close(); }
  console.log(`${failed ? failed + ' problems' : 'all good'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(failed ? 1 : 0);
})();
