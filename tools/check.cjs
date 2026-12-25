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
    ok('and a choice of version, real colors first', await pressed(p, '#coach [data-look]') === 'real');
    await p.tap('#coach [data-look=green]'); await wait(150);
    await shot(p, 'learn-4');
    await p.tap('[data-act=play]'); await wait(400); await ready(p, 0);
    ok('then the daily flag', await p.evaluate(() => location.hash) === '#daily' && /today/.test(await text(p, '#title')));
    const s = await state(p);
    ok('in the version just picked, without proportions, with flags in the search', s.look === 'green' && s.shape === false && s.peek === true && await pressed(p, '#look [data-look]') === 'green' && !await p.$eval('#shape', e => e.checked));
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
    for (let i = 0; i < 4 && !await p.$eval('#hintBtn', b => b.disabled); i++) { await p.click('#hintBtn'); await wait(60); await ready(p, 3); }
    ok('hints never contain the answer', !(await text(p, '#hints')).includes(a.n), await text(p, '#hints'));
    const alias = a.a.find(x => /^[A-Za-z' ]+$/.test(x) && x.length > 4) || a.n;
    await type(p, alias); await ready(p, 4);
    ok('another name for the flag is accepted', await visible(p, '#result') && /Found in 4 guesses/.test(await text(p, '#result')), alias);
    ok('the guess box is gone once it is over', !await visible(p, '#ask'));
    ok('its name flies in signal flags', await p.$$eval('#dress .sf', x => x.length) === a.n.normalize('NFD').replace(/[^A-Za-z]/g, '').length);
    if (shots) { await wait(1800); await shot(p, 'daily-won'); }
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
    await p.tap('[data-day="4"]'); await wait(400); await ready(p, 0);
    await p.tap('#giveBtn'); await wait(150);
    ok('one stray tap does not use up an old flag', !(await state(p)).past[4].end && /again/.test(await text(p, '#giveBtn')));
    await p.tap('#giveBtn'); await wait(150);
    ok('a second one gives up', (await state(p)).past[4].end === 'lost');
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
    ok('new settings start as asked: real colors, no proportions, flags in the search', s.look === 'real' && s.shape === false && s.peek === true);
    ok('the record is intact', s.st.d.played === 3 && s.st.f.sum === 5 && s.st.d.pure === 0);
    const odd = await open({ state: { ...PLAYED, look: 7, shape: null, free: old.free }, hash: '#free' });
    await wait(300);
    ok('nonsense settings are read as the defaults', await odd.$eval('#flag', e => e.offsetHeight / e.offsetWidth) < 0.67 && !await odd.evaluate(() => /Loading/.test(document.querySelector('#q').placeholder)));
    const q = await open({ state: { v: 1, junk: true } });
    ok('a damaged save starts afresh', await visible(q, '#coach'));
  },
  async 'on an iPhone-sized screen the choice and the newest guess are in view'({ open, ok, shot, ready }) {
    const p = await open({ phone: true }), foot = s => p.$eval(s, e => Math.round(e.getBoundingClientRect().bottom - innerHeight));
    await p.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(300);
    ok('a daily starts with the version picker in view', await foot('#look') <= 0, `${await foot('#look')}px below`);
    await shot(p, 'iphone-start');
    for (const [i, n] of ['South Africa', 'Brazil', 'France'].entries()) { await type(p, n); await ready(p, i + 1); }
    for (const look of ['real', 'green']) {
      await p.evaluate(k => { document.querySelector(`#look [data-look=${k}]`).click(); scrollTo(0, 0); }, look); await wait(200);
      ok(`the newest guess is in view (${look})`, await foot('.gb') <= 0, `${await foot('.gb')}px below`);
      await shot(p, 'iphone-' + look);
    }
    await p.evaluate(() => { location.hash = '#free'; }); await wait(300); await ready(p, 0); await type(p, 'Kenya'); await wait(200);
    ok('and in free play', await foot('.gb') <= 0, `${await foot('.gb')}px below`);
    await shot(p, 'iphone-free');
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
    for (const [q, c] of [['Niger', 'ne'], ['Guinea', 'gn'], ['Turkey', 'tr'], ['ivory', 'ci'], ['cote d', 'ci'], ['holland', 'nl'], ['usa', 'us'], ['uk', 'gb'], ['st lucia', 'lc'], ['Sao Tome', 'st'], ['Swaziland', 'sz'], ['Cape V', 'cv'], ['Philipines', 'ph'], ['Columbia', 'co'], ['Kazakstan', 'kz'], ['Lichtenstein', 'li'], ['Argentnia', 'ar'], ['Morroco', 'ma'], ['Czech', 'cz'], ['england', 'gb-eng'], ['U.S.', 'us'], ['the united states', 'us'], ['US Virgin Islands', 'vi'], ['U.K.', 'gb'], ['N Korea', 'kp'], ['S. Korea', 'kr'], ['Republic of Congo', 'cg'], ['Trinidad & Tobago', 'tt'], ['St.Lucia', 'lc'], ['the gambia', 'gm'], ['hk', 'hk'], ['Tahiti', 'pf']]) {
      const got = await first(q); ok(`“${q}” finds ${BY[c].n}`, got[0] === c, got.join(' '));
    }
    ok('nonsense finds nothing', !(await first('xqzzt')).length);
    const lost = await p.evaluate(P => P.filter(x => { const e = document.querySelector('#q'); e.value = x.n; e.dispatchEvent(new Event('input')); return document.querySelector('#list [data-c]')?.dataset.c !== x.c; }).map(x => x.n), P);
    ok('every place comes first when its own name is typed', !lost.length, lost.join(', '));
  },
  async 'flags that look the same count for each other'({ open, ok, shot, ready }) {
    const free = (t, g, more) => ({ state: { ...PLAYED, ...more, free: { t, g, h: 0, hs: [], end: '' } }, hash: '#free' });
    ok('the lists agree with each other, and every country is still asked', !P.some(p => (p.same || []).some(c => !BY[c].same.includes(p.c)) || p.k === 'c' && p.dup));
    await Promise.all([['td', 'ro'], ['ro', 'td'], ['id', 'mc', { shape: true }], ['mc', 'id'], ['no', 'sj'], ['us', 'um']].map(async ([t, c, more]) => {
      const p = await open(free(t, ['br'], more));
      await type(p, BY[c].n); await ready(p, 2);
      const r = await text(p, '#result'), s = await state(p);
      ok(`${BY[c].n} counts for ${BY[t].n}`, s.free.end === 'won' && s.st.f.won === 1 && r.startsWith(BY[t].n) && r.includes(`Found in 2 guesses. You said ${BY[c].n}: same flag`) && /Same flag/.test(await text(p, '.win')), r.slice(0, 120));
      ok('the page about it links the other one', await p.$$eval('#result .chip', (x, c) => x.some(b => b.dataset.info === c && !/%/.test(b.textContent)), c));
      if (t === 'td') await shot(p, 'same-flag');
      await p.click('[data-act=dare]'); await wait(200);
      ok('and it is a green square', /🟩\n/.test(await p.evaluate(() => window.copied)), await p.evaluate(() => window.copied));
      if (BY[c].k !== 'c') return;
      await p.evaluate(() => { location.hash = '#atlas'; }); await wait(200);
      ok('finding one adds both to the atlas', (await p.$$eval('.ac.got', x => x.map(e => e.dataset.info).sort().join())) === [t, c].sort().join() && /found 2 of 250/.test(await text(p, '#anote')), await text(p, '#anote'));
    }));
    await Promise.all([['ie', 'ci'], ['nl', 'lu'], ['eh', 'ps', 1], ['sg', 'id', 1]].map(async ([t, c, close]) => {
      const p = await open(free(t, []));
      await type(p, BY[c].n); await ready(p, 1);
      ok(`${BY[c].n} does not count for ${BY[t].n}`, !(await state(p)).free.end);
      ok('and only a near miss is called close', /Very close/.test(await text(p, '#toast')) === !!close, await text(p, '#toast'));
    }));
    const p = await open(free('pl', ['ro']));
    await p.type('#q', 'Chad'); await wait(100);
    ok('the search says so before a guess is wasted', /Same flag as Romania/.test(await text(p, '#o0')), await text(p, '#o0'));
    const q = await open(free('td', ['fr', 'ro', 'it']));
    ok('a saved game that already had it is finished, once', await q.$$eval('.gb', x => x.length) === 2 && /Found in 2 guesses/.test(await text(q, '#result')) && (await state(q)).st.f.won === 1);
    await q.reload(); await ready(q, 2);
    ok('and not counted again', (await state(q)).st.f.won === 1);
  },
  async 'flags in the search can be switched off'({ open, ok, shot, ready }) {
    const p = await open({ state: { ...PLAYED, free: { t: 'it', g: [], h: 0, hs: [], end: '', saw: [] } }, hash: '#free' });
    const list = async q => { await p.$eval('#q', e => { e.value = ''; }); await p.type('#q', q); await wait(80); return p.evaluate(() => [document.querySelectorAll('#list [data-c]').length, document.querySelectorAll('#list img').length].join()); };
    ok('they show at first', await list('ma') === '8,8', await list('ma'));
    await p.click('label[for=peek]'); await wait(250); // the open list lies over the switch itself
    ok('switching them off changes the open list at once', await p.evaluate(() => [document.querySelectorAll('#list [data-c]').length, document.querySelectorAll('#list img').length, document.activeElement.id].join()) === '8,0,q');
    ok('and the next one shows only names', await list('ma') === '8,0', await list('ma'));
    await shot(p, 'names-only');
    await p.$eval('#q', e => { e.value = ''; }); await type(p, 'France'); await ready(p, 1);
    ok('a guess still shows its flag', await p.$$eval('.gb img', x => x.length) === 1);
    await p.reload(); await ready(p, 1);
    ok('the choice is remembered', await list('ma') === '8,0' && !await p.$eval('#peek', e => e.checked));
    await p.$eval('#q', e => { e.value = ''; }); await type(p, 'Italy'); await ready(p, 2);
    ok('the result says how it was done', /Found in 2 guesses \(no flags in search\)\./.test(await text(p, '#result')), await text(p, '#result'));
    const hard = await open({ state: { ...PLAYED, look: 'green', geo: false, peek: false, free: { t: 'it', g: [], h: 0, hs: [], end: '', saw: [] } }, hash: '#free' });
    await type(hard, 'Italy'); await ready(hard, 1); await hard.click('[data-act=dare]'); await wait(200);
    ok('so does a shared one', /in 1 guess \(green only, no distance, no flags in search\)\. Can you/.test(await hard.evaluate(() => window.copied)), await hard.evaluate(() => window.copied));
    const learn = await open({ state: { ...PLAYED, peek: false, learned: false, learn: { i: 2, t: 'de', g: [], h: 0, hs: [], end: '' } } });
    await learn.type('#q', 'be'); await wait(80);
    ok('the practice levels always show them', await learn.$$eval('#list img', x => x.length) > 0 && !await visible(learn, '#set'));
  },
  async 'the atlas shows the percentages the game gives'({ open, ok }) {
    await Promise.all(['us', 'ro', 'np', 'za', 'uy', 'gb'].map(async t => {
      const like = BY[t].like.filter(([c]) => !(BY[t].same || []).includes(c)).slice(0, 3), p = await open({ state: { ...PLAYED, free: { t, g: like.map(x => x[0]), h: 0, hs: [], end: '' } }, hash: '#free' });
      const here = await p.$$eval('.pc', x => x.map(e => parseInt(e.textContent, 10)).reverse());
      ok(`closest to ${BY[t].n}`, here.join() === like.map(x => Math.min(99, x[1])).join(), `${like.map(x => x.join(' ')).join(', ')} in the atlas, ${here.join(', ')} in the game`);
    }));
  },
  async 'a tab left open picks up what was played in another'({ open, ok, ready }) {
    const a = await open({}), b = await open({ from: a }), t = (await state(a)).daily.t;
    await type(b, BY[t].n); await ready(b, 1);
    await a.evaluate(() => dispatchEvent(new Event('focus'))); await ready(a, 1);
    ok('the win shows in the first tab', await visible(a, '#result') && (await state(a)).st.d.won === 5);
    await a.evaluate(() => { location.hash = '#free'; }); await wait(300); await ready(a, 0); await type(a, 'Kenya'); await ready(a, 1);
    const s = await state(a);
    ok('and playing on there keeps it', s.st.d.won === 5 && s.daily.end === 'won' && s.free.g.join() === 'ke', JSON.stringify([s.st.d.won, s.daily.end, s.free.g]));
  },
  async 'free play keeps moving'({ open, ok, ready }) {
    const p = await open({ state: { ...PLAYED, free: { t: 'it', g: [], h: 0, hs: [], end: '' } }, hash: '#free' });
    await type(p, 'Italy'); await ready(p, 1); await p.keyboard.press('Enter'); await wait(200);
    ok('an extra Enter does not skip the answer', await visible(p, '#result'));
    await p.waitForFunction(() => document.activeElement.dataset.act === 'next', { timeout: 4000 }); await p.keyboard.press('Enter'); await wait(200); await ready(p, 0);
    ok('but after a moment it brings the next flag, ready to type', await p.evaluate(() => document.activeElement.id) === 'q');
    await p.click('[data-pool=e]'); await wait(200); await ready(p, 0);
    const famous = await p.evaluate(() => parseInt(document.querySelector('#sub').textContent.replace(/\D+/g, ''), 10)), missing = ['fr', 'jp', 'br'];
    const q = await open({ state: { ...PLAYED, pool: 'e', found: Object.fromEntries(P.filter(x => !x.dup && !missing.includes(x.c)).map(x => [x.c, 3])) }, hash: '#free' });
    const first = (await state(q)).free.t, drawn = await q.evaluate(n => Array.from({ length: n }, () => { document.querySelector('[data-pool=e]').click(); return JSON.parse(localStorage['hoist.v1']).free.t; }), 16);
    ok(`flags not found yet come up first (${famous} to draw from)`, famous > 50 && missing.every(c => c === first || drawn.includes(c)), [first, ...drawn].join(' '));
  },
  async 'green only: matches are green and nothing else shows a color'({ open, ok, shot, ready }) {
    const p = await open({ state: { ...PLAYED, free: { t: 'it', g: [], h: 0, hs: [], end: '' } }, hash: '#free' });
    await p.click('#look [data-look=green]');
    await type(p, 'France'); await ready(p, 1);
    let m = await inks(p, '#cv');
    ok('two of Italy’s stripes are green', Math.abs(m.green - 2 / 3) < 0.02, JSON.stringify(m));
    ok('no other color on the mast', m.other === 0, JSON.stringify(m));
    m = await inks(p, '.map canvas');
    ok('the guess has its own green map', Math.abs(m.green - 2 / 3) < 0.03 && m.other === 0, JSON.stringify(m));
    ok('the found colors are not named', !await visible(p, '#know'), await text(p, '#know'));
    ok('pointing at green names the guess, not the color', await point(p, 0.5, 0.5) === 'Matches France', await text(p, '#tip'));
    ok('pointing at gray still says what is ruled out', /Ruled out here:\s*dark blue/.test(await point(p, 0.1, 0.5)), await text(p, '#tip'));
    await p.click('#hintBtn'); await p.click('#hintBtn'); await wait(200);
    ok('the color hint names it and leaves the mast alone', /Has green in it/.test(await text(p, '#hints')) && (await inks(p, '#cv')).green < 0.7, await text(p, '#hints'));
    await type(p, 'Ireland'); await ready(p, 2);
    ok('several matches are listed', await point(p, 0.5, 0.5) === 'Matches France and Ireland', await text(p, '#tip'));
    await shot(p, 'green-laptop');
    await p.click('#look [data-look=real]'); await wait(100);
    ok('switching back shows the colors', (await inks(p, '#cv')).other > 0.5 && /Colors found/.test(await text(p, '#know')) && !await p.$('.map'));
    await p.click('#look [data-look=green]'); await wait(100); await p.reload(); await ready(p, 2);
    ok('the choice is remembered', (await inks(p, '#cv')).other === 0 && await pressed(p, '#look [data-look]') === 'green');
    await type(p, 'Italy'); await ready(p, 3);
    ok('the answer is shown in full color, and the settings are put away', (await inks(p, '#cv')).other > 0.9 && !await visible(p, '#set') && !await visible(p, '#look'));
    ok('no claim to green only after a look at the real colors', !/green only/.test(await text(p, '#result')), await text(p, '#result'));
  },
  async 'proportions stay secret until switched on'({ open, ok, shot, ready }) {
    await Promise.all([['ch', 1], ['gb', 0.5], ['np', 885 / 726], ['qa', 11 / 28], ['be', 13 / 15]].map(async ([t, real]) => {
      const p = await open({ state: { ...PLAYED, free: { t, g: ['fr', 'jp'], h: 0, hs: [], end: '' } }, hash: '#free' }), n = BY[t].n;
      const look = () => p.evaluate(() => { const b = document.querySelector('#flag').getBoundingClientRect(), c = document.querySelector('#cv'), x = c.getContext('2d'), a = (i, j) => x.getImageData(i, j, 1, 1).data[3]; return { r: b.height / b.width, corners: [a(1, 1), a(c.width - 2, 1), a(1, c.height - 2), a(c.width - 2, c.height - 2)], odd: document.querySelector('#flag').className.includes('odd'), know: document.querySelector('#know').textContent, pc: [...document.querySelectorAll('.pc')].map(e => e.textContent).join() }; });
      const off = await look();
      ok(`${n} hangs like every other flag`, Math.abs(off.r - 2 / 3) < 0.005 && off.corners.every(v => v === 255) && !off.odd && !/Shape/.test(off.know), JSON.stringify(off));
      if (t === 'np') ok('even outside its outline', /Ruled out here/.test(await point(p, 0.95, 0.05)), await text(p, '#tip'));
      await p.click('#shape'); await wait(500); await ready(p, 2);
      const on = await look();
      ok(`${n} takes its true shape`, Math.abs(on.r - real) < 0.01 && /Shape/.test(on.know), JSON.stringify(on));
      ok(`${n} scores the same either way`, on.pc === off.pc, on.pc + ' / ' + off.pc);
      if (t === 'np') await shot(p, 'shape-on');
      ok('the cursor stays on the switch', await p.evaluate(() => document.activeElement.id) === 'shape');
      await p.click('#shape'); await wait(500); await p.click('#giveBtn'); await wait(1900);
      const end = await look();
      ok(`${n} is shown at its true shape in the end`, Math.abs(end.r - real) < 0.01 && end.odd === (t === 'np'), JSON.stringify(end));
      if (t === 'np') ok('with nothing left around it', end.corners[1] === 0, JSON.stringify(end));
    }));
  },
  async 'flipping switches while a guess is still loading loses nothing'({ open, ok, ready }) {
    const p = await open({ state: { ...PLAYED, free: { t: 'ch', g: ['fr'], h: 0, hs: [], end: '' } }, hash: '#free' });
    let let_go; const held = new Promise(r => { let_go = r; });
    await p.setRequestInterception(true);
    p.on('request', async r => { if (/\/f\/jp\.svg/.test(r.url())) await held; r.continue(); });
    await type(p, 'Japan'); await wait(100);
    await p.click('#shape'); await p.click('#look [data-look=green]'); await wait(200);
    ok('nothing changes until it has loaded', await p.$$eval('.gb', x => x.length) === 1);
    let_go(); await ready(p, 2); await p.waitForFunction(() => { const b = document.querySelector('#flag').getBoundingClientRect(); return Math.abs(b.height / b.width - 1) < 0.01; }, { timeout: 5000 });
    ok('then the guess counts, at the true shape and in green', (await state(p)).free.g.join() === 'fr,jp' && (await inks(p, '#cv')).other === 0 && await p.$$eval('.map canvas', x => x.length) === 2);
  },
  async 'gray cloth says what is ruled out'({ open, ok, ready }) {
    const p = await open({ state: { ...PLAYED, free: { t: 'pl', g: ['id', 'fr'], h: 0, hs: [], end: '' } }, hash: '#free' });
    ok('undyed part', /Ruled out here:\s*red\s*dark blue/.test(await point(p, 0.15, 0.25)), await text(p, '#tip'));
    ok('dyed part', (await point(p, 0.5, 0.25)).trim() === 'white', await text(p, '#tip'));
    await p.click('.gb'); await wait(200);
    ok('a guess can be looked at alone', await p.$eval('.gb', b => b.getAttribute('aria-pressed')) === 'true');
  },
  async 'atlas, details and stats'({ open, ok, shot, ready }) {
    const p = await open({ state: { ...PLAYED, found: { br: 4 } }, hash: '#atlas', plain: true });
    ok('all flags listed', await p.$$eval('.ac', x => x.length) === P.length);
    ok('found ones marked', await p.$$eval('.ac.got', x => x.map(e => e.dataset.info).join()) === 'br');
    await shot(p, 'atlas');
    await p.select('#af', 'y'); ok('filter by found', await p.$$eval('.ac', x => x.length) === 1); await p.select('#af', '');
    await p.type('#aq', 'ro'); await wait(100); ok('best match first', await p.$eval('.ac', x => x.dataset.info) === 'ro'); await p.$eval('#aq', e => { e.value = ''; });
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
  ...Object.fromEntries([[320, 568], [360, 640], [390, 700], [430, 800], [699, 900], [700, 900], [844, 390], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]].map(([w, h]) => [`layout at ${w}px`, t => layout(t, w, h)])),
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

/* Runs in the page: which parts of a guess, or which controls beside each other, touch or stick out? Text counts as its letters, line by line. */
function clashes() {
  const out = [];
  const parts = e => [...e.children].flatMap((c, i) => {
    const half = parseFloat(getComputedStyle(c).fontSize) * 0.38, g = document.createRange(), kind = c.className || c.id || c.tagName, edge = getComputedStyle(c).overflow === 'hidden' ? c.getBoundingClientRect() : { right: Infinity, bottom: Infinity }; // a long name is cut short
    g.selectNodeContents(c);
    const box = c.querySelector('img,canvas,i') || c.matches('.bar,button,label,input,select,.seg') ? [c.querySelector('img,canvas') || c] : null;
    const rs = box ? box.map(x => x.getBoundingClientRect()) : [...g.getClientRects()].map(r => ({ left: r.left, right: Math.min(r.right, edge.right), top: (r.top + r.bottom) / 2 - half, bottom: (r.top + r.bottom) / 2 + half })).filter(r => r.bottom <= edge.bottom + half);
    return rs.filter(r => r.right > r.left).map(r => ({ i, kind, l: r.left, r: r.right, t: r.top, b: r.bottom }));
  });
  for (const e of document.querySelectorAll('.gb,.do,#tools,#set,.opt,.opts')) {
    const m = e.getBoundingClientRect(), b = parts(e);
    if (!m.width) continue;
    for (const x of b) {
      if (x.l < m.left - 1 || x.r > m.right + 1 || x.t < m.top - 1 || x.b > m.bottom + 1) out.push(`${x.kind} sticks out of ${e.id || e.className}`);
      for (const y of b) if (y.i > x.i && x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1) out.push(`${x.kind} on ${y.kind}`);
    }
  }
  return [...new Set(out)];
}
async function layout({ open, ok, shot }, w, h) {
  const now = new Date(), day = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 8)) / 864e5) + 1;
  const p = await open({ size: [w, h], state: { ...PLAYED, daily: { day, t: 'vc', g: ['fr', 'li', 'cf', 'io'], h: 0, hs: [], end: '' }, free: { t: 'vc', g: ['fr', 'jp', 'vc'], h: 2, hs: ['region', 'color:green'], end: 'won' } }, hash: '#free' });
  await p.evaluate(`window.clashes = ${clashes}`);
  for (const hash of ['#free', '#daily', '#daily green', '#learn', '#atlas']) {
    await p.evaluate(x => { location.hash = x.split(' ')[0]; }, hash); await wait(120);
    if (hash.startsWith('#daily')) {
      await p.waitForFunction(() => document.querySelectorAll('.gb').length === 4 && !/Loading/.test(document.querySelector('#q').placeholder));
      await p.click(`#look [data-look=${hash.endsWith('green') ? 'green' : 'real'}]`); await p.click('#giveBtn'); await wait(120); // its longest wording
      await shot(p, `${hash.endsWith('green') ? 'green' : 'real'}-${w}`);
    }
    const r = await p.evaluate(() => { const f = document.querySelector('#flag').getBoundingClientRect(), s = document.querySelector('#scene').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, out: s.width ? Math.max(f.right - s.right, f.bottom - s.bottom, s.left - f.left) : 0, clash: clashes(), cut: [...document.querySelectorAll('.rh h2,.nm')].filter(e => { e.style.overflowWrap = 'normal'; const bad = e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).overflow !== 'visible'; e.style.overflowWrap = ''; return bad; }).map(e => e.textContent).join() }; });
    ok(`${hash}: no sideways scroll, no word cut in two, nothing overlapping, flag inside its scene`, r.over <= 0 && r.out <= 0 && !r.cut && !r.clash.length, JSON.stringify(r));
  }
  if (shots) { await p.evaluate(() => { location.hash = '#free'; }); await wait(1500); await shot(p, 'width-' + w); }
}

const text = (p, s) => p.$eval(s, e => e.textContent);
const visible = (p, s) => p.$eval(s, e => !!e.offsetParent && !e.hidden);
const state = p => p.evaluate(() => JSON.parse(localStorage['hoist.v1']));
const pressed = (p, s) => p.$$eval(s, x => x.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.look).join());
/* Point the mouse at a spot on the flag, given as fractions of its width and height, and read the tip. */
async function point(p, x, y) {
  const r = await p.$eval('#flag', e => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; });
  await p.mouse.move(r[0] + r[2] * x - 2, r[1] + r[3] * y); await p.mouse.move(r[0] + r[2] * x, r[1] + r[3] * y); await wait(120);
  return text(p, '#tip');
}
/* How much of a canvas is the match green, and how much is neither that, cloth, nor a mix of the two. */
const inks = (p, s) => p.$eval(s, c => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, G = [16, 132, 67], ends = [[200, 207, 219], [179, 188, 203]];
  let n = 0, green = 0, other = 0;
  for (let i = 0; i < d.length; i += 4 * 7) {
    if (d[i + 3] < 128) continue;
    n++;
    const px = [d[i], d[i + 1], d[i + 2]];
    if (px.every((v, k) => Math.abs(v - G[k]) < 5)) { green++; continue; }
    if (!ends.some(e => { const t = Math.max(-0.1, Math.min(1.1, (px[1] - G[1]) / (e[1] - G[1]))); return px.every((v, k) => Math.abs(v - (G[k] + t * (e[k] - G[k]))) < 14); })) other++;
  }
  return { green: +(green / n).toFixed(3), other: +(other / n).toFixed(4) };
});
const match = (p, i) => p.$$eval('.pc', (x, i) => parseInt(x[i].textContent, 10), i);
async function type(p, name) { await p.focus('#q'); await p.type('#q', name); await p.keyboard.press('Enter'); }
/* Wait until the board is loaded, holds n guesses and has finished coloring in. */
const ready = (p, n) => p.waitForFunction(n => document.querySelector('#flag').style.width && !/Loading/.test(document.querySelector('#q').placeholder) && document.querySelectorAll('.gb').length === n && !document.querySelector('#dye.go'), { timeout: 15000 }, n);

async function run(name, fn) {
  const errors = [], lines = [], opened = [], t0 = Date.now();
  const ok = (what, pass, more) => { if (!pass) { failed++; lines.push(`    FAIL ${what}${more ? ': ' + more : ''}`); } else ok.n = (ok.n || 0) + 1; };
  const shot = (p, file) => shots ? p.screenshot({ path: path.join(shots, file + '.png'), captureBeyondViewport: false }) : null;
  async function open({ phone, dark, size = [1280, 860], state = PLAYED, hash = '', plain, noFonts, from }) { // from: another tab beside this one
    const server = live || from ? null : await serve(site), c = from ? from.home : live ? await browser.createBrowserContext() : browser, p = await c.newPage();
    Object.assign(p, { server, home: c, base: from ? from.base : live || server.url });
    await (await p.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true }); // background tabs would pause animations
    opened.push(live ? !from && c : p, server);
    p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !p.quiet) errors.push(m.text() + ' ' + (m.location().url || '')); });
    p.on('pageerror', e => errors.push(String(e)));
    await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
    await p.setViewport(phone ? { width: 390, height: 700, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: size[0], height: size[1] });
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
  const slow = ['daily: guess', 'first visit: practice', 'finding names', 'iPhone', 'look the same'], rank = ([n]) => slow.some(x => n.includes(x)) ? 0 : 1; // the long ones first, or they'd hold up the end
  const queue = Object.entries(scenarios).filter(([n]) => !only.length || only.some(o => n.includes(o))).sort((a, b) => rank(a) - rank(b));
  try { await Promise.all(Array.from({ length: Math.max(3, Math.min(8, require('os').cpus().length - 2)) }, async () => { for (let s; (s = queue.shift());) await run(...s); })); }
  finally { await browser.close(); }
  console.log(`${failed ? failed + ' problems' : 'all good'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(failed ? 1 : 0);
})();
