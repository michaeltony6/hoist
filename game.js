/* Hoist: name the hidden flag. Plain JavaScript, no build step. */
(function () {
'use strict';
const $ = s => document.querySelector(s), HM = window.HoistMatch, HS = window.HoistScene;
const V = new URL(document.currentScript.src).search; // "?v=..." keeps every file on the same release
const HOME = $('link[rel=canonical]').href;
/* The lettering arrives in its own time, so a slow font server never holds up the game. */
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', crossOrigin: 'anonymous', href: $('link[as=style]').href }));
const KEY = 'hoist.v1', LAUNCH = Date.UTC(2026, 11, 8), SIZE = 480, HINTS = ['region', 'color', 'capital', 'name'];
const FRAME = 2 / 3, CLOTH = '#c8cfdb', GREEN = '#108443';   // the shape every flag hangs at, undyed cloth, and a match in the green version
const reduce = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)'), narrow = matchMedia('(max-width: 699px)');
const FAMOUS = new Set('ar at au be br ca ch cl cn co cu cz de dk eg es et fi fr gb gh gr hu id ie il in it jm jp ke kr lb ma mx my ng nl no nz pe ph pk pl pt ro ru sa se sg th tr ua us uy vn za'.split(' '));
const E = { play: $('#play'), stage: $('#stage'), scene: $('#scene'), svg: $('#sceneSvg'), flag: $('#flag'), cv: $('#cv'), dye: $('#dye'), tip: $('#tip'), q: $('#q'), list: $('#list'), rows: $('#guesses'), coach: $('#coach'), res: $('#result') };

let P = [], BY = {}, IDX = new Map();   // places, by code, and their searchable names
let S = null, mode = 'daily', view = '', pastDay = 0, after = '', coachHeld = false;
let T = null, masks = [], focus = -1;   // the hidden flag, what each guess matched, and the guess being looked at
let busy = true, turn = 0, opts = [], sel = -1, dressed = '';
const svgs = new Map();

/* ---------- small helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Names as they are compared: "The U.S." is us, "St. Kitts & Nevis" is saint kitts and nevis, "N Korea" is north korea. */
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bst\b\.?/g, 'saint ').replace(/&/g, ' and ').replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the (?=.)/, '').replace(/^([ns]) (?=.)/, (m, d) => d === 'n' ? 'north ' : 'south ');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;
const src = c => 'f/' + c + '.svg' + V;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const hex = n => '#' + n.toString(16).padStart(6, '0');
const dayNo = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - LAUNCH) / 864e5) + 1;
const today = () => dayNo(new Date());
const dateOf = n => { const d = new Date(LAUNCH + (n - 1) * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const dayText = (n, short) => dateOf(n).toLocaleDateString(undefined, short ? { day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' });
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3000); }

/* A flag at its true shape, as large as fits in w x h. */
function thumb(c, w, h, alt) {
  const p = BY[c], k = Math.min(w / p.w, h / p.h);
  return `<span class="thumb${p.pr === 'pennant' ? ' odd' : ''}" style="width:${w}px;height:${h}px"><img src="${src(c)}" alt="${esc(alt || '')}" loading="lazy" style="width:${(p.w * k).toFixed(1)}px;height:${(p.h * k).toFixed(1)}px"></span>`;
}
const swatch = (name, color) => `<span class="cs"><i style="background:${color}"></i>${name}</span>`;

/* ---------- saved progress ---------- */
const blank = () => ({
  v: 1, learned: false, learn: null, geo: true, mi: /-(US|GB|LR)\b/i.test(navigator.language || ''), pool: 'e', region: 'All', recent: [],
  look: 'real', shape: false, peek: true, // matches in real colors or 'green'; true proportions as a clue; flags beside the names in the search
  daily: null, past: {}, free: null, dare: null, found: {},
  st: { d: { played: 0, won: 0, streak: 0, best: 0, lastWin: -9, pure: 0, dist: [0, 0, 0, 0, 0, 0, 0, 0] }, f: { won: 0, lost: 0, sum: 0 } }
});
let kept = null; // the save as this tab last read or wrote it
function load() {
  const b = blank();
  let s = null;
  try { kept = localStorage.getItem(KEY); s = JSON.parse(kept); } catch (e) { /* unreadable: start afresh */ }
  if (!s || s.v !== 1 || !s.st || !s.st.d || !Array.isArray(s.st.d.dist)) return b;
  const out = { ...b, ...s, st: { d: { ...b.st.d, ...s.st.d }, f: { ...b.st.f, ...s.st.f } } };
  if (!('learned' in s)) out.learned = true; // played before there were practice levels
  for (const g of [out.daily, out.free]) if (g && !g.hs) g.hs = ['region', 'capital', 'name'].slice(0, g.h);
  return out;
}
function save() { const s = JSON.stringify(S); try { localStorage.setItem(KEY, s); kept = s; } catch (e) { /* private mode: play on without saving */ } }
const cur = () => mode === 'past' ? S.past[pastDay] : S[mode];
/* The practice levels always show real colors, give no proportions, and show flags in the search. */
const green = () => S.look === 'green' && mode !== 'learn';
const shaped = () => !!S.shape && mode !== 'learn';
const peeks = () => !!S.peek || mode === 'learn';
const game = (t, more) => ({ t, g: [], h: 0, hs: [], end: '', saw: [], ...more });
/* Note a clue the game was played with. Games begun before this was kept have no list, and make no claim. */
const saw = (g, clue, on) => { if (on && g.saw && !g.saw.includes(clue)) g.saw.push(clue); };

/* ---------- which flag ---------- */
const pool = (kind, region) => P.filter(p => !p.dup && (kind === 'all' || (p.k === 'c' && (kind === 'c' || FAMOUS.has(p.c)))) && (region === 'All' || p.r === region));
/* The daily order is a fixed shuffle. Changing it, or the list of countries, changes every daily flag. */
function dailyCode(n) {
  const a = P.filter(p => p.k === 'c').map(p => p.c).sort(), r = HS.rng(20261208);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a[((n - 1) % a.length + a.length) % a.length];
}
function ensureDaily() {
  const n = today(), d = S.daily;
  if (d && d.day === n && BY[d.t]) return;
  if (d && d.g.length) S.past[d.day] = d; // an unfinished flag can still be finished later
  S.daily = S.past[n] || game(dailyCode(n), { day: n });
}
function newFree() {
  let c = pool(S.pool, S.region).map(p => p.c);
  if (!c.length) c = pool('all', 'All').map(p => p.c);
  const left = c.filter(x => !S.recent.includes(x)), fresh = left.filter(x => !got(BY[x])); // mostly flags not found yet
  const from = fresh.length && Math.random() < 0.7 ? fresh : left.length ? left : c, t = from[Math.floor(Math.random() * from.length)];
  S.recent = [t, ...S.recent].slice(0, Math.min(40, c.length - 1));
  S.free = game(t);
  save();
}
/* Flags that look the same count for each other, such as Chad and Romania: as a guess, and in the collection. */
const solves = (c, t) => c === t || (BY[t].same || []).includes(c);
const got = p => [p.c, ...(p.same || [])].map(c => S.found[c]).filter(Boolean).sort((a, b) => a - b)[0];
const haul = () => P.filter(p => !p.dup && got(p)).length;
const twinNote = (c, t) => c === t ? '' : ` You said ${BY[c].n}: same flag, so it counts.`;

/* Challenge links carry the flag and the sender's score, scrambled so the link gives nothing away. */
const MOD = 36 ** 5, MUL = 23456789, ADD = 7654321, INV = 55196477, ODD = ['gb-eng', 'gb-sct', 'gb-wls'];
function token(c, by) {
  const n = c.length === 2 ? (c.charCodeAt(0) - 97) * 26 + c.charCodeAt(1) - 97 : 676 + ODD.indexOf(c), b = Math.min(by, 39);
  const v = n + 700 * (b + 40 * (7 * Math.floor(Math.random() * 285) + (n + b) % 7));
  return ((v * MUL + ADD) % MOD).toString(36).padStart(5, '0');
}
function untoken(s) {
  const v = (parseInt(s, 36) - ADD + MOD) % MOD * INV % MOD, n = v % 700, rest = Math.floor(v / 700), by = rest % 40;
  const c = n < 676 ? String.fromCharCode(97 + Math.floor(n / 26), 97 + n % 26) : ODD[n - 676];
  return Math.floor(rest / 40) % 7 === (n + by) % 7 && BY[c] ? { t: c, by } : null;
}

/* ---------- practice levels ---------- */
const LEVELS = [
  { t: 'it', first: 'fr', picks: ['be', 'it', 'ie'], name: 'Same color, same place',
    open: 'A flag is hidden on this mast. Guess a flag, and every part that matches it gets colored in. Start with France.',
    say: {
      fr: 'France has white and red in the same places as the hidden flag, so those stripes got colored in. The left stripe stayed gray, so it isn’t blue. Which flag is it?',
      ie: 'Ireland’s green matched too, so now you can see all three stripes. Which flag is it?',
      be: 'Belgium shares only the red stripe, and you already had that one. So the left stripe isn’t black either.'
    },
    won: 'Italy. You guess, look at what got colored in, and guess again. That’s the whole game.' },
  { t: 'pl', first: 'id', picks: ['mc', 'pl', 'ua'], name: 'No match is a clue too',
    open: 'This flag has two stripes. Try Indonesia, which is red on top and white below.',
    say: {
      id: 'Nothing matched, and that tells you a lot: the top isn’t red and the bottom isn’t white. Point at the gray cloth, or tap it, to see what’s ruled out there. Which flag fits?',
      mc: 'Monaco is red over white as well, so it can’t match either. You need a flag with white on top.',
      ua: 'It isn’t blue over yellow. Think of Indonesia’s flag turned upside down.'
    },
    won: 'Poland, white over red. The right colors only count when they’re in the right place.' },
  { t: 'de', first: 'be', picks: ['at', 'de', 'ch'], name: 'Follow the arrow', typed: true,
    open: 'Now type a guess yourself. Belgium is a good one to start with, but any flag will do.',
    won: 'That’s everything: the colors, the gray parts and the distance. One choice before a real flag: should matches show their real colors, or just turn green? Green is harder.' }
];
const learnGame = i => ({ ...game(LEVELS[i].t), i });
function coachSay(L, g) {
  const n = g.g.length, c = g.g[n - 1];
  if (g.end) return L.won;
  if (!n) return L.open;
  if (L.say) return L.say[c];
  const to = geoOf(BY[c], BY[g.t]);
  if (!to) return `${BY[c].n} isn’t a place, so there’s no distance to give. Try a country.`;
  const where = `The answer is ${far(to.km, true)} ${DIRS[Math.round(to.br / 45) % 8]} of ${BY[c].n}`;
  if (n > 2) return `${where}, and it’s one of these three. Pick one, or keep typing.`;
  return n > 1 ? `${where}. If you’re stuck, try a hint.` : `${where}. Every guess shows that distance, with an arrow pointing the way. What’s your next guess?`;
}
function renderCoach() {
  const g = S.learn, L = LEVELS[g.i], n = g.g.length, held = E.coach.contains(document.activeElement) || coachHeld && document.activeElement === document.body;
  const picks = g.end || busy ? [] : !n ? [L.first] : !L.typed || n > 2 ? L.picks : [];
  const next = !g.end ? '' : g.i < LEVELS.length - 1 ? '<button class="btn red" type="button" data-act="level">Next level</button>'
    : `<button class="btn red" type="button" data-act="play">${after.startsWith('c-') ? 'Play your friend’s flag' : after.startsWith('day-') ? 'Play that day’s flag' : after === 'free' ? 'Start free play' : 'Play today’s flag'}</button><button class="btn" type="button" data-act="famous">Practice on famous flags</button>`;
  const last = g.end && g.i === LEVELS.length - 1, looks = !last ? '' : `<div class="picks" role="group" aria-label="Show matches in">${[['real', 'Real colors', '#000', '#d00', '#ffce00'], ['green', 'Green only', GREEN, GREEN, GREEN]].map(([k, name, a, b, c]) => `<button class="pick" type="button" data-look="${k}" aria-pressed="${S.look === k}"><svg viewBox="0 0 9 6" aria-hidden="true"><path fill="${CLOTH}" d="M0 0h9v6H0z"/><path fill="${a}" d="M0 0h3v2H0z"/><path fill="${b}" d="M6 2h3v2H6z"/><path fill="${c}" d="M3 4h3v2H3z"/></svg>${name}</button>`).join('')}</div>`;
  E.coach.innerHTML = `<h2>${last ? 'You know the ropes' : g.end ? 'You got it' : L.name}</h2><p>${esc(coachSay(L, g))}</p>${looks}<div class="picks">`
    + picks.map(c => `<button class="pick${picks.length === 1 ? ' one' : ''}" type="button" data-pick="${c}"${g.g.includes(c) ? ' disabled' : ''}>${thumb(c, 60, 40)}${picks.length === 1 ? 'Guess ' : ''}${esc(BY[c].n)}</button>`).join('') + next + '</div>';
  const b = held && E.coach.querySelector('button:not(:disabled)');
  coachHeld = held && !b; // the buttons are gone while a level loads
  if (b) b.focus({ preventScroll: true });
}

/* ---------- the scene ---------- */
function drawScene() {
  const W = E.scene.clientWidth, H = E.scene.clientHeight;
  if (!W || !H) return;
  HS.draw(E.svg, W, H);
  dressed = '';
  place();
}
const best = () => { const g = cur(); return g && g.end === 'won' ? 1 : masks.reduce((m, x) => Math.max(m, x.pct), 0); };
/* Size the flag to the scene and lift it as the best match grows. */
function place() {
  const g = T && cur();
  if (!g || T.code !== g.t) return;
  const W = E.scene.clientWidth, H = E.scene.clientHeight, s = HS.plan(W, H), r = T.real || g.end ? T.p.h / T.p.w : FRAME, x = s.px + 5;
  const w = Math.round(Math.max(40, Math.min(W - x - s.edge, (H - s.top - s.lift - s.foot) / r))), h = Math.round(w * r);
  Object.assign(E.flag.style, { left: x + 'px', top: s.top + 'px', width: w + 'px', height: h + 'px', transform: `translateY(${Math.round(s.lift * (1 - best()))}px)` });
  E.flag.classList.toggle('odd', T.p.pr === 'pennant' && !!(T.real || g.end));
  E.flag.classList.toggle('reshape', !!g.end && !T.real);
  const key = g.end === 'won' && !busy ? T.code + W + 'x' + H : '';
  if (key !== dressed) { dressed = key; HS.dress(E.svg, W, H, key ? T.p.n : '', s.top + h); }
}
new ResizeObserver(drawScene).observe(E.scene);

/* ---------- the flag on the mast ---------- */
function svgText(c) {
  if (!svgs.has(c)) {
    const p = fetch(src(c)).then(r => { if (!r.ok) throw new Error('missing flag ' + c); return r.text(); });
    p.catch(() => svgs.delete(c)); // let a failed download be tried again
    svgs.set(c, p);
  }
  return svgs.get(c);
}
/* Load the hidden flag, at its true shape or at the one they all share. */
async function hidden(c, real) {
  const p = BY[c], r = real ? p.h / p.w : FRAME, w = r <= 1 ? SIZE : Math.round(SIZE / r), h = r <= 1 ? Math.max(1, Math.round(SIZE * r)) : SIZE;
  const q = Math.min(4, Math.max(2, Math.ceil(E.scene.clientWidth * 0.85 * (window.devicePixelRatio || 1) / w - 0.15))), W = w * q, H = h * q; // drawn as sharp as the screen can show
  const svg = await svgText(c), [grid, im] = await Promise.all([HM.grid(svg, w, h), HM.image(svg, W, H)]);
  const cloth = canvas(W, H), x = cloth.getContext('2d');
  x.fillStyle = CLOTH;
  x.fillRect(0, 0, W, H);
  x.strokeStyle = '#b3bccb';
  x.lineWidth = q;
  x.beginPath();
  for (let i = -H; i < W; i += 7 * q) { x.moveTo(i, 0); x.lineTo(i + H, H); x.moveTo(i, H); x.lineTo(i + H, 0); }
  x.stroke();
  if (real) { x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, W, H); }
  return Object.assign(grid, { code: c, p, q, im, cloth, real });
}
async function maskFor(c, t) {
  if (solves(c, t.code)) return { mask: new Uint8Array(t.n).fill(1), pct: 1, rgb: t.rgb };
  const G = await HM.grid(await svgText(c), t.w, t.h);
  return { ...HM.compare(t, G), rgb: G.rgb };
}
/* Everything found so far: each guess's matches, plus the color a hint filled in (the green version only names it). */
function found() {
  const g = cur(), tint = green() ? '' : (g.hs.find(k => k.startsWith('color:')) || '').slice(6), key = [turn, g.end, masks.length, tint].join();
  if (T.seen && T.seen.key === key) return T.seen.u;
  let u = new Uint8Array(T.n);
  if (g.end) u.fill(1);
  else {
    for (const m of masks) for (let i = 0; i < T.n; i++) if (m.mask[i]) u[i] = 1;
    if (tint) for (let i = 0; i < T.n; i++) if (T.rgb[i] >= 0 && HM.name(T.rgb[i]) === tint) u[i] = 1;
    u = HM.clean(u, T.w, T.h, T.rgb);
  }
  T.seen = { key, u };
  return u;
}
const shown = () => focus >= 0 && masks[focus] ? HM.clean(masks[focus].mask, T.w, T.h, T.rgb) : found();
const stencil = canvas(1, 1);
function cut(show) {
  const { w, h } = T, m = stencil.getContext('2d'), d = m.createImageData(w, h), a = HM.soften(show, w, h);
  for (let i = 0; i < T.n; i++) d.data[i * 4 + 3] = a[i];
  stencil.width = w; stencil.height = h;
  m.putImageData(d, 0, 0);
  return stencil;
}
/* Draw the shown parts, in the flag's own colors or in one ink, with undyed cloth behind them if wanted. */
function paint(cv, show, cloth, ink) {
  const W = T.w * T.q, H = T.h * T.q, x = cv.getContext('2d');
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  x.imageSmoothingQuality = 'high';
  x.globalCompositeOperation = 'copy';
  x.drawImage(cut(show), 0, 0, W, H);
  x.globalCompositeOperation = 'source-in';
  if (ink) { x.fillStyle = ink; x.fillRect(0, 0, W, H); } else x.drawImage(T.im, 0, 0, W, H);
  if (cloth) {
    x.globalCompositeOperation = 'destination-over';
    x.drawImage(T.cloth, 0, 0, W, H);
    if (cur().end) { x.globalCompositeOperation = 'destination-in'; x.drawImage(T.im, 0, 0, W, H); } // a finished flag has its own outline
  }
  x.globalCompositeOperation = 'source-over';
}
/* What one guess matched, as a small picture for the list in the green version. */
function matchMap(m) {
  if (m.map) return m.map;
  const k = Math.min(58 / T.w, 40 / T.h), w = Math.round(T.w * k), h = Math.round(T.h * k), cv = m.map = canvas(w * 3, h * 3), x = cv.getContext('2d');
  cv.style.cssText = `width:${w}px;height:${h}px`;
  x.imageSmoothingQuality = 'high';
  x.drawImage(cut(m.mask), 0, 0, w * 3, h * 3);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = GREEN;
  x.fillRect(0, 0, w * 3, h * 3);
  x.globalCompositeOperation = 'destination-over';
  x.fillStyle = CLOTH;
  x.fillRect(0, 0, w * 3, h * 3);
  if (T.real) { x.globalCompositeOperation = 'destination-in'; x.drawImage(T.im, 0, 0, w * 3, h * 3); }
  return cv;
}
function drawBoard(prev) {
  if (!T) return;
  const u = shown(), g = cur(), solved = !!g.end && focus < 0, ink = green() && !solved ? GREEN : '';
  const settle = () => { paint(E.cv, u, true, ink); E.dye.getContext('2d').clearRect(0, 0, E.dye.width, E.dye.height); E.dye.classList.remove('go'); };
  E.flag.setAttribute('aria-label', g.end ? `The flag of ${T.p.n}` : `Hidden flag, best match ${pct(best())}%`);
  hideTip();
  place();
  E.dye.onanimationend = null;
  if (prev && !reduce.matches) {
    const fresh = green() && solved ? u : u.map((v, i) => v && !prev[i] ? 1 : 0); // a solved green board takes on real colors all over
    if (fresh.some(v => v)) {
      paint(E.cv, prev, true, green() ? GREEN : '');
      paint(E.dye, fresh, false, ink);
      E.dye.classList.remove('go');
      void E.dye.offsetWidth;
      E.dye.classList.add('go');
      E.dye.onanimationend = settle;
      return;
    }
  }
  settle();
}
/* Put the current game on the mast. When only its shape changes, the old board stays up until the new one is ready. */
async function setBoard(same) {
  const my = ++turn, g = cur(), real = shaped() || !!g.end;
  busy = true;
  if (!same) { masks = []; focus = -1; render(); }
  try {
    const t = T && T.code === g.t && T.real === real ? T : await hidden(g.t, real), ms = await Promise.all(g.g.map(c => maskFor(c, t)));
    if (my !== turn) return;
    T = t; masks = ms;
  } catch (e) {
    if (my === turn) $('#sub').textContent = 'The flag did not load. Check your connection and reload the page.';
    return;
  }
  busy = false;
  drawBoard(null);
  render();
  if (!same) ready();
  rehang();
}
/* Follow the Proportions switch, as soon as nothing else is loading. */
function rehang() { if (!busy && !cur().end && T.real !== shaped()) setBoard(true); }
/* On a computer, put the cursor in the guess box so you can just type. */
function ready() {
  const a = document.activeElement;
  if (!touch.matches && !$('#ask').hidden && (a === document.body || !a || a.closest('.tabs,.head,.panel,.brand')) && !document.querySelector('dialog[open]') && scrollY < 80) E.q.focus({ preventScroll: true });
}

/* Which colors are ruled out at this spot, or what color was found there. */
function showTip(e) {
  if (!T || busy || !cur() || cur().end) return hideTip();
  const r = E.flag.getBoundingClientRect(), s = E.scene.getBoundingClientRect();
  const X = Math.floor((e.clientX - r.left) / r.width * T.w), Y = Math.floor((e.clientY - r.top) / r.height * T.h), i = Y * T.w + X;
  if (X < 0 || Y < 0 || X >= T.w || Y >= T.h || T.rgb[i] < 0 && T.real) return hideTip();
  let html = '';
  if (found()[i] && T.rgb[i] >= 0) {
    const who = masks.map((m, j) => m.mask[i] ? BY[cur().g[j]].n : '').filter(Boolean);
    if (green() && !who.length) return hideTip();
    html = green() ? `Matches ${esc(who.length > 3 ? `${who.slice(0, 3).join(', ')} and ${who.length - 3} more` : who.join(', ').replace(/, ([^,]*)$/, ' and $1'))}` : swatch(HM.name(T.rgb[i]), hex(T.rgb[i]));
  } else {
    const no = new Map();
    for (const m of masks) if (!m.mask[i] && m.rgb[i] >= 0) no.set(HM.name(m.rgb[i]), hex(m.rgb[i]));
    html = no.size ? 'Ruled out here: ' + [...no].map(([k, v]) => swatch(k, v)).join('') : 'Guess a flag to color this in';
  }
  E.tip.innerHTML = html;
  E.tip.hidden = false;
  const w = E.tip.offsetWidth, h = E.tip.offsetHeight, x = e.clientX - s.left, y = e.clientY - s.top;
  E.tip.style.left = Math.max(4, Math.min(s.width - w - 4, x - w / 2)) + 'px';
  E.tip.style.top = (y - h - 14 < 2 ? Math.min(s.height - h - 2, y + 20) : y - h - 14) + 'px';
}
function hideTip() { E.tip.hidden = true; clearTimeout(hideTip.h); }
let tipFrame = 0;
E.flag.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || tipFrame) return; tipFrame = requestAnimationFrame(() => { tipFrame = 0; showTip(e); }); });
E.flag.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { cancelAnimationFrame(tipFrame); tipFrame = 0; hideTip(); } });
E.flag.addEventListener('click', e => { showTip(e); clearTimeout(hideTip.h); if (touch.matches) hideTip.h = setTimeout(hideTip, 3500); });

/* ---------- playing ---------- */
const pct = v => v >= 1 ? 100 : Math.min(99, Math.round(v * 100)); // only the answer reads 100
async function guess(c) {
  const g = cur();
  if (!g || g.end || busy || !BY[c]) return;
  if (g.g.includes(c)) return toast(`You already guessed ${BY[c].n}`);
  busy = true;
  const prev = found(), my = turn;
  let m;
  try { m = await maskFor(c, T); } catch (e) { if (my === turn) { busy = false; rehang(); } return toast('That flag did not load. Try again.'); }
  if (my !== turn) return;
  g.g.push(c);
  if (S.geo) g.geo = 1;
  saw(g, 'color', !green());
  saw(g, 'flags', peeks());
  masks.push(m);
  focus = -1;
  busy = false;
  if (touch.matches) E.q.blur(); // close the keyboard to show the whole flag
  const won = solves(c, g.t);
  if (mode !== 'learn') $('#say').textContent = won ? `${BY[g.t].n}. Found in ${plural(g.g.length, 'guess')}.${twinNote(c, g.t)}` : `${BY[c].n}, ${pct(m.pct)}% match${S.geo ? clue(c, g.t) : ''}.`;
  if (won) finish('won');
  else { save(); if (m.pct >= 0.96) toast('Very close. Only a small part of the flag is different.'); }
  drawBoard(prev);
  render();
  rehang();
  if (won && mode === 'free' && !touch.matches) setTimeout(() => { // on a computer, Enter then brings the next flag
    const b = E.res.querySelector('[data-act=next]');
    if (b && document.activeElement === document.body) b.focus({ preventScroll: true });
  }, 1200);
}
function finish(end) {
  const g = cur(), n = g.g.length, won = end === 'won', d = S.st.d, f = S.st.f;
  g.end = end;
  if (won) S.found[g.t] = Math.min(S.found[g.t] || 99, n);
  if (mode === 'daily') {
    d.played++;
    if (won) {
      d.won++;
      d.streak = d.lastWin === g.day - 1 ? d.streak + 1 : 1;
      d.lastWin = g.day;
      d.best = Math.max(d.best, d.streak);
      d.dist[n <= 6 ? n - 1 : n <= 9 ? 6 : 7]++;
      if (!g.geo) d.pure++;
    } else d.streak = 0;
    S.past[g.day] = g;
  } else if (mode === 'free') { if (won) { f.won++; f.sum += n; } else f.lost++; }
  save();
  if (narrow.matches) scrollTo({ top: E.stage.parentElement.offsetTop + $('.head').offsetHeight, behavior: reduce.matches ? 'auto' : 'smooth' });
}

/* ---------- hints ---------- */
const hintsLeft = g => HINTS.filter(k => !g.hs.some(x => x.split(':')[0] === k));
/* The most common color that isn't showing yet. */
function missingColor(u) {
  const n = {};
  let top = '';
  for (let i = 0; i < T.n; i++) if (!u[i] && T.rgb[i] >= 0) { const k = HM.name(T.rgb[i]); n[k] = (n[k] || 0) + 1; if (!top || n[k] > n[top]) top = k; }
  return n[top] > T.n * 0.008 ? top : '';
}
function takeHint() {
  const g = cur();
  if (!g || g.end || busy) return;
  const prev = found();
  let k = hintsLeft(g)[0];
  if (k === 'color') {
    const c = missingColor(prev);
    if (c) k += ':' + c; else { g.hs.push(k); k = hintsLeft(g)[0]; } // every color is already showing
  }
  if (!k) return;
  g.hs.push(k);
  g.h++;
  save();
  if (k.startsWith('color:')) { focus = -1; drawBoard(prev); }
  render();
}
function hintText(k, p) {
  if (k === 'region') {
    const a = norm(p.s || ''), n = norm(p.n); // some subregions name the answer
    return p.k === 'o' ? 'It’s an organization, not a place' : 'Region: ' + (!a || a.includes(n) || n.includes(a) || a.includes('new zealand') ? p.r : p.s);
  }
  if (k === 'capital') return p.k === 'c' && p.cap.length ? `Capital starts with ${p.cap[0][0]}` : p.st;
  if (k === 'name') return `Name starts with ${p.n[0]} and has ${p.n.replace(/[^\p{L}]/gu, '').length} letters`;
  return k.startsWith('color:') ? (green() ? `Has ${k.slice(6)} in it` : `Colored in: ${k.slice(6)}`) : '';
}

/* ---------- distance ---------- */
const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true" style="transform:rotate(DEGdeg)"><path d="M8 1l5.5 7H10v7H6V8H2.5z"/></svg>';
function geoOf(a, b) {
  if (!a.ll || !b.ll) return null;
  const rad = Math.PI / 180, [la1, lo1] = a.ll.map(v => v * rad), [la2, lo2] = b.ll.map(v => v * rad), dlo = lo2 - lo1;
  const s = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dlo / 2) ** 2;
  const br = Math.atan2(Math.sin(dlo) * Math.cos(la2), Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dlo)) / rad;
  return { km: 12742 * Math.asin(Math.min(1, Math.sqrt(s))), br: (br + 360) % 360 };
}
function far(km, words) {
  const v = S.mi ? km * 0.621371 : km, u = S.mi ? (words ? 'miles' : 'mi') : 'km';
  return v < 50 ? `under 50 ${u}` : `${(v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100).toLocaleString()} ${u}`;
}

const clue = (c, t) => { const to = geoOf(BY[c], BY[t]); return to ? `, answer ${far(to.km, true)} to the ${DIRS[Math.round(to.br / 45) % 8]}` : ''; };

/* ---------- the panel ---------- */
function facts(p) {
  const rows = [[p.k === 'o' ? 'Seat' : p.cap && p.cap.length > 1 ? 'Capitals' : 'Capital', (p.cap || []).join(', ')], ['Region', p.s || p.r], ['Status', p.st], ['Proportions', p.pr === 'pennant' ? 'Two stacked pennants' : p.pr || 'Irregular']];
  const chips = (label, list) => list.length ? `<div class="likes"><p>${label}</p><div class="chips">${list.map(([c, v]) => `<button class="chip" type="button" data-info="${esc(c)}">${thumb(c, 34, 24)}<span>${esc(BY[c].n)}${v ? ` <b>${Math.min(99, v)}%</b>` : ''}</span></button>`).join('')}</div></div>` : '';
  return `${p.o && p.o !== p.n ? `<p class="off">${esc(p.o)}</p>` : ''}<dl class="facts">${rows.filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
    + (p.note ? `<p class="note">${esc(p.note)}</p>` : '')
    + chips('Counts as the same flag', (p.same || []).map(c => [c]))
    + chips('Closest matches by color', (p.like || []).filter(([c, v]) => BY[c] && v >= 40 && !solves(c, p.c)).slice(0, 3));
}
const link = (act, text) => `<button class="lnk" type="button" data-act="${act}">${text}</button>`;
function renderHead() {
  const g = cur(), n = mode === 'free' ? pool(S.pool, S.region).length : 0;
  const [title, sub, links] = {
    daily: () => ['Name today’s flag', `Daily ${g.day} · ${dayText(g.day, narrow.matches)}`, link('past', 'Earlier flags') + link('learn', 'How to play')],
    past: () => ['Name an earlier flag', `Day ${g.day} · ${dayText(g.day, narrow.matches)}`, link('past', 'All days') + link('daily', 'Today’s flag')],
    free: () => ['Name the flag on the mast', narrow.matches ? '' : `Drawn from ${n} ${S.pool === 'e' ? 'famous flags' : S.pool === 'c' ? 'countries' : 'flags'}`, ''], // a phone needs the room for the newest guess
    dare: () => ['Name your friend’s flag', g.by ? `Your friend needed ${plural(g.by, 'guess')}` : 'Your friend picked this one for you', link('daily', 'Today’s flag') + link('learn', 'How to play')],
    learn: () => ['Learn the ropes', `Practice level ${g.i + 1} of ${LEVELS.length}`, g.i === LEVELS.length - 1 && g.end ? '' : link('skip', 'Skip')]
  }[mode]();
  $('#title').textContent = title;
  $('#sub').textContent = sub;
  $('#links').innerHTML = links;
  $('#freeOpts').hidden = mode !== 'free';
  document.querySelectorAll('[data-pool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pool === S.pool)));
  $('#region').value = S.region;
}
/* What is known so far: the true shape if that's switched on, and the colors found unless matches only show green. */
function renderKnow() {
  const p = T.p, r = p.h / p.w, group = mode === 'daily' || mode === 'past' ? pool('c', 'All') : mode === 'free' ? pool(S.pool, S.region) : pool('all', 'All');
  const kin = group.filter(q => q.c !== p.c && (q.pr === 'pennant') === (p.pr === 'pennant') && Math.abs(q.h / q.w - r) / r < 0.012).length;
  const u = found(), n = new Map();
  let tot = 0;
  for (let i = 0; i < T.n; i++) if (T.rgb[i] >= 0) {
    tot++;
    if (!u[i]) continue;
    const k = HM.name(T.rgb[i]);
    let e = n.get(k);
    if (!e) n.set(k, e = { n: 0, c: new Map() });
    e.n++;
    e.c.set(T.rgb[i], (e.c.get(T.rgb[i]) || 0) + 1);
  }
  const cs = [...n].filter(([, e]) => e.n > tot * 0.006).sort((a, b) => b[1].n - a[1].n).map(([k, e]) => swatch(k, hex([...e.c].sort((a, b) => b[1] - a[1])[0][0])));
  $('#know').innerHTML = (shaped() ? `<span>Shape <b>${p.pr === 'pennant' ? 'not a rectangle' : p.pr || 'irregular'}</b>, ${kin ? `like ${plural(kin, 'other flag')}` : 'the only one'}</span>` : '') + (cs.length && !green() ? `<span class="kc">Colors found ${cs.join('')}</span>` : '');
}
/* Hints used, and for a win the clues that were done without: said in the result and in what gets shared. */
function asides(g) {
  const bare = g.end === 'won' ? [g.saw && !g.saw.includes('color') && 'green only', !g.geo && 'no distance', g.saw && !g.saw.includes('flags') && 'no flags in search'] : [];
  const all = [g.h && plural(g.h, 'hint'), ...bare].filter(Boolean);
  return all.length ? ` (${all.join(', ')})` : '';
}
function renderResult() {
  const g = cur(), p = BY[g.t], n = g.g.length, won = g.end === 'won';
  let line = won ? `Found in ${plural(n, 'guess')}${asides(g)}.${twinNote(g.g[n - 1], g.t)}` : n ? `Shown after ${plural(n, 'guess')}${asides(g)}.` : 'Shown without a guess.';
  if (won && mode === 'dare' && g.by) line += n < g.by ? ` You beat your friend’s ${g.by}.` : n === g.by ? ' Same as your friend.' : ` Your friend needed ${g.by}.`;
  const btn = (act, text, red) => `<button class="btn${red ? ' red' : ''}" type="button" data-act="${act}">${text}</button>`;
  const acts = {
    daily: () => btn('share', 'Share result', 1) + btn('free', 'Free play') + '<p class="next" id="cd"></p>',
    past: () => btn('share', 'Share result', 1) + btn('past', 'Earlier flags'),
    free: () => btn('next', 'Next flag', 1) + btn('dare', 'Challenge a friend'),
    dare: () => btn('daily', 'Play today’s flag', 1) + btn('dare', 'Pass it on')
  }[mode]();
  E.res.innerHTML = `<div class="res"><div class="rh">${thumb(g.t, 112, 80, 'Flag of ' + p.n)}<div><h2>${esc(p.n)}</h2><p class="rl">${esc(line)}</p></div></div><div class="acts" id="acts">${acts}</div>${facts(p)}</div>`;
  countdown();
}
function renderRows() {
  const g = cur(), p = BY[g.t], n = g.g.length, geoOn = mode === 'learn' ? LEVELS[g.i].typed : S.geo;
  E.rows.innerHTML = g.g.map((c, i) => {
    const q = BY[c], m = masks[i], v = m ? pct(m.pct) : 0, win = g.end === 'won' && i === n - 1, to = geoOn && !win ? geoOf(q, p) : null;
    const text = win ? (c === g.t ? 'Found' : 'Same flag') : to ? `<span>${far(to.km)}</span>${ARROW.replace('DEG', to.br.toFixed(0))}` : '';
    return `<li class="${win ? 'win' : ''}"><button class="gb${green() ? ' g' : ''}" type="button" data-i="${i}" aria-pressed="${focus === i}" aria-label="${esc(q.n)}, ${v}% match${to ? clue(c, g.t) : ''}. Show only what it matched.">${thumb(c, 58, 40)}<span class="nm">${esc(q.n)}</span><span class="pc">${v}%</span>${green() ? '<span class="map"></span>' : `<span class="bar"><i style="width:${v}%"></i></span>`}<span class="geo">${text}</span></button></li>`;
  }).reverse().join('') || (busy || mode === 'learn' ? '' : '<li class="empty">Start with a flag you know well, like Japan or Brazil, and see which parts match.</li>');
  E.rows.querySelectorAll('.map').forEach(el => { const m = masks[el.parentNode.dataset.i]; if (m) el.append(matchMap(m)); });
}
function render() {
  const g = cur(), done = !!g.end, learn = mode === 'learn', typed = !learn || LEVELS[g.i].typed, left = hintsLeft(g).length;
  renderHead();
  E.coach.hidden = !learn;
  if (learn) renderCoach(); else E.coach.innerHTML = '';
  $('#ask').hidden = done || !typed;
  $('#tools').hidden = done || !typed;
  $('#look').hidden = learn;
  $('#set').hidden = done || learn;
  $('#know').hidden = done || !typed || busy;
  $('#how').hidden = learn;
  $('#ask .go').disabled = busy;
  E.q.placeholder = busy ? 'Loading the flag…' : g.g.length ? `Guess ${g.g.length + 1}` : 'Country or territory';
  $('#hintBtn').disabled = !left || busy;
  $('#hintBtn').textContent = left ? `Hint (${left} left)` : 'No hints left';
  $('#giveBtn').hidden = learn;
  $('#giveBtn').disabled = busy;
  $('#giveBtn').textContent = 'Give up';
  sure = 0; // a new guess takes back a half-made decision
  $('#geo').checked = S.geo;
  $('#shape').checked = S.shape;
  $('#peek').checked = S.peek;
  markLook();
  $('#unit').textContent = S.mi ? 'miles' : 'km';
  $('#unit').setAttribute('aria-label', `Distances in ${S.mi ? 'miles' : 'kilometers'}. Switch.`);
  $('#unit').hidden = !S.geo;
  $('#hints').innerHTML = g.hs.map(k => hintText(k, BY[g.t])).filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('');
  if (!$('#know').hidden && T && T.code === g.t) renderKnow();
  E.res.hidden = !done || learn;
  if (done && !learn && !busy) renderResult(); else if (busy) E.res.innerHTML = '';
  renderRows();
}
function countdown() {
  const el = $('#cd');
  if (!el) return;
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), min = Math.ceil((next - now) / 6e4), h = Math.floor(min / 60);
  el.textContent = `Next flag in ${h ? `${h} h ` : ''}${min % 60} min`;
}

/* ---------- sharing ---------- */
function shareText() {
  const g = cur(), n = g.g.length, won = g.end === 'won';
  const squares = g.g.map((c, i) => solves(c, g.t) ? '🟩' : (v => v >= 75 ? '🟨' : v >= 50 ? '🟧' : v >= 25 ? '🟥' : '⬛')(masks[i] ? pct(masks[i].pct) : 0)).join('') + (won ? '' : '🏳️');
  if (mode === 'daily' || mode === 'past') return `Hoist ${g.day}: ${won ? plural(n, 'guess') : 'gave up'}${asides(g)}\n${squares}\n${HOME}${mode === 'past' ? '#day-' + g.day : ''}`;
  return `${won ? `I named this flag in ${plural(n, 'guess')}${asides(g)}. Can you beat that?` : 'This flag beat me. Can you name it?'}\n${squares}\n${HOME}#c-${token(g.t, won ? n : 0)}`;
}
async function send(text, box) {
  if (touch.matches && navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it anywhere.'); } catch (e) {
    if (box.querySelector('textarea')) return;
    const a = document.createElement('textarea');
    a.readOnly = true; a.value = text; a.setAttribute('aria-label', 'Text to copy');
    box.append(a); a.select();
    toast('Select the text and copy it');
  }
}

/* ---------- the guess box ---------- */
/* Places by how well a name fits what was typed: the whole name, its start, the start of a word, then anywhere in it. */
function find(q) {
  const out = [];
  if (!q) return out;
  for (const p of P) {
    let top = 0, alias = '';
    IDX.get(p.c).forEach(([k, name], j) => {
      const s = (k === q ? 100 : k.startsWith(q) ? 80 : k.includes(' ' + q) ? 60 : q.length > 2 && k.includes(q) ? 30 : 0) - (j ? 5 : 0);
      if (s > top) { top = s; alias = j ? name : ''; }
    });
    if (top > 0) out.push({ p, s: top, alias });
  }
  return (out.length || q.length < 4 ? out : near(q)).sort((a, b) => b.s - a.s || a.p.n.localeCompare(b.p.n));
}
const search = raw => find(norm(raw)).slice(0, 8);
/* Names within a slip or two of what was typed. */
function near(q) {
  const max = q.length < 6 ? 1 : q.length < 10 ? 2 : 3, out = [];
  for (const p of P) {
    let d = 9;
    for (const [k] of IDX.get(p.c)) for (const n of [q.length - 1, q.length, q.length + 1, k.length]) if (Math.abs(n - q.length) <= max) d = Math.min(d, slips(q, k.slice(0, n)) + (n < k.length ? 0.5 : 0));
    if (d <= max + 0.5) out.push({ p, s: -d, alias: '', maybe: true });
  }
  return out;
}
/* Letters to add, drop, change or swap to turn a into b. */
function slips(a, b) {
  let two = [], one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    two = one; one = row;
  }
  return one[b.length];
}
function drawList() {
  if (!opts.length) { E.list.hidden = true; E.list.innerHTML = ''; E.q.setAttribute('aria-expanded', 'false'); E.q.removeAttribute('aria-activedescendant'); return; }
  const used = new Set(cur().g), row = (o, i) => {
    const done = used.has(o.p.c), twin = (o.p.same || []).find(c => used.has(c)), more = done ? 'Already guessed' : twin ? `Same flag as ${BY[twin].n}` : o.alias;
    return `<li id="o${i}" role="option" aria-selected="${i === sel}" data-c="${esc(o.p.c)}" class="${done ? 'used' : ''}">${peeks() ? thumb(o.p.c, 44, 30) : ''}<span>${esc(o.p.n)}${more ? `<small>${esc(more)}</small>` : ''}</span></li>`;
  };
  E.list.innerHTML = (opts[0].maybe ? '<li class="maybe" role="presentation">Did you mean</li>' : '') + opts.map(row).join('');
  E.list.hidden = false;
  E.q.setAttribute('aria-expanded', 'true');
  E.q.setAttribute('aria-activedescendant', 'o' + sel);
  const s = $('#o' + sel);
  if (s) s.scrollIntoView({ block: 'nearest' });
}
function closeList() { opts = []; sel = -1; drawList(); }
function pick(c) { E.q.value = ''; closeList(); guess(c); }
E.q.addEventListener('input', () => { opts = search(E.q.value); sel = opts.length ? 0 : -1; E.list.scrollTop = 0; drawList(); });
E.q.addEventListener('keydown', e => {
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length; drawList(); }
  else if (e.key === 'Escape') closeList();
});
E.q.addEventListener('focus', () => { if (E.q.value) { opts = search(E.q.value); sel = opts.length ? 0 : -1; drawList(); } });
E.q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== E.q) closeList(); }, 150));
E.list.addEventListener('mousedown', e => e.preventDefault()); // keep the cursor in the box
E.list.addEventListener('click', e => { const li = e.target.closest('[data-c]'); if (li) pick(li.dataset.c); });
$('#ask').addEventListener('submit', e => {
  e.preventDefault();
  const r = sel >= 0 && opts[sel] ? opts[sel] : search(E.q.value)[0];
  if (r) return pick(r.p.c);
  if (E.q.value.trim()) toast(`No flag matches “${E.q.value.trim()}”`);
});

/* On a phone, the scene shrinks while the keyboard is open so the flag, the box and the matches all fit above it. */
function fit() {
  const on = narrow.matches && touch.matches && document.activeElement === E.q, st = document.documentElement.style;
  if (!on) { if (st.getPropertyValue('--sh')) { st.removeProperty('--sh'); st.removeProperty('--lh'); } return; }
  const vis = window.visualViewport ? visualViewport.height : innerHeight, box = 14 + 52 + 10;
  const sh = Math.round(Math.max(120, Math.min(innerWidth * 0.7, 310, vis - box - 150)));
  st.setProperty('--sh', sh + 'px');
  st.setProperty('--lh', Math.max(96, Math.round(vis - sh - box - 4)) + 'px');
  scrollTo(0, E.play.offsetTop + $('.head').offsetHeight);
}
E.q.addEventListener('focus', fit);
E.q.addEventListener('blur', () => setTimeout(fit, 60));
if (window.visualViewport) visualViewport.addEventListener('resize', fit);

/* ---------- buttons ---------- */
let sure = 0;
$('#hintBtn').addEventListener('click', takeHint);
$('#giveBtn').addEventListener('click', e => {
  const g = cur();
  if (g.end || busy) return;
  if (mode !== 'free' && Date.now() - sure > 5000) { // one stray tap shouldn't end a streak, or a flag that comes only once
    sure = Date.now();
    e.target.innerHTML = 'Tap again<span class="sr"> to give up</span>';
    setTimeout(() => { if (Date.now() - sure >= 5000) e.target.textContent = 'Give up'; }, 5050);
    return;
  }
  sure = 0;
  const prev = found();
  focus = -1;
  finish('lost');
  drawBoard(prev);
  render();
});
$('#geo').addEventListener('change', e => { S.geo = e.target.checked; const g = cur(); if (S.geo && g.g.length) g.geo = 1; save(); render(); });
$('#shape').addEventListener('change', e => { S.shape = e.target.checked; save(); rehang(); });
$('#peek').addEventListener('change', e => { S.peek = e.target.checked; save(); if (!E.list.hidden) { drawList(); E.q.focus(); } }); // an open list stays open and changes at once
$('#set').addEventListener('mousedown', e => { if (!E.list.hidden) e.preventDefault(); });
document.querySelectorAll('.opt').forEach(o => { o.title = o.querySelector('small').textContent; }); // a wide panel has no room for the explanations
const markLook = () => document.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === S.look)));
function setLook(k) { S.look = k; if (cur().g.length) saw(cur(), 'color', !green()); save(); markLook(); if (mode !== 'learn' && !busy) { drawBoard(null); render(); } }
$('#unit').addEventListener('click', () => { S.mi = !S.mi; save(); render(); });
document.querySelectorAll('[data-pool]').forEach(b => b.addEventListener('click', () => { S.pool = b.dataset.pool; newFree(); setBoard(); }));
$('#region').addEventListener('change', e => { S.region = e.target.value; newFree(); setBoard(); });
E.rows.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b || busy) return; const i = +b.dataset.i; focus = focus === i ? -1 : i; drawBoard(null); render(); const k = E.rows.querySelector(`[data-i="${i}"]`); if (k) k.focus({ preventScroll: true }); });

const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
const ACTS = {
  past: openPast, learn: () => go('learn'), daily: () => go('daily'), free: () => go('free'),
  next: () => { newFree(); setBoard(); },
  share: () => send(shareText(), $('#acts')), dare: () => send(shareText(), $('#acts')),
  level: () => { S.learn = learnGame(S.learn.i + 1); save(); setBoard(); scrollTo(0, 0); },
  skip: () => endLearn(after || 'daily'), play: () => endLearn(after || 'daily'),
  famous: () => { S.pool = 'e'; S.region = 'All'; newFree(); endLearn('free'); }
};
function endLearn(to) { S.learned = true; S.learn = null; after = ''; save(); history.replaceState(null, '', '#' + to); route(); } // so Back doesn't reopen the lesson
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.act) ACTS[b.dataset.act]();
  else if (b.dataset.info) openInfo(b.dataset.info);
  else if (b.dataset.pick) guess(b.dataset.pick);
  else if (b.dataset.look) setLook(b.dataset.look);
  else if (b.dataset.send) { const p = BY[b.dataset.send]; send(`Can you name this flag?\n${HOME}#c-${token(p.dup || p.c, 0)}`, $('#infoBody')); }
  else if (b.dataset.day) { $('#pastDlg').close(); go(+b.dataset.day === today() ? 'daily' : 'day-' + b.dataset.day); }
});

/* ---------- atlas and dialogs ---------- */
const real = () => P.filter(p => !p.dup).length;
function renderAtlas() {
  const q = norm($('#aq').value), r = $('#ar').value, k = $('#ak').value, f = $('#af').value;
  const list = (q ? find(q).map(o => o.p) : P).filter(p => (!r || p.r === r) && (!k || (k === 'x' ? p.k === 'o' || p.k === 'n' : p.k === k)) && (!f || (f === 'y') === !!got(p)));
  $('#atitle').textContent = `Atlas of ${plural(list.length, 'flag')}`;
  $('#anote').textContent = `You have found ${haul()} of ${real()} flags. Name one in any game to add it.`;
  $('#agrid').innerHTML = list.map(p => `<button class="ac${got(p) ? ' got' : ''}" type="button" data-info="${esc(p.c)}"><span class="afl">${thumb(p.c, 96, 68)}</span><span>${esc(p.n)}</span>${got(p) ? `<small>Found in ${got(p)}</small>` : ''}</button>`).join('') || '<p class="empty">No flags match.</p>';
}
['#aq', '#ar', '#ak', '#af'].forEach(s => $(s).addEventListener('input', renderAtlas));
function openInfo(c) {
  const p = BY[c], d = $('#infoDlg');
  if (!p) return;
  $('#inH').textContent = p.n;
  $('#infoBody').innerHTML = `<div class="big">${thumb(c, Math.min(320, innerWidth - 90), 200, 'Flag of ' + p.n)}</div>${facts(p)}<div class="sigs" role="img" aria-label="${esc(p.n)} in signal flags">${HS.row(p.n)}</div><div class="acts"><button class="btn" type="button" data-send="${esc(c)}">Challenge a friend with this flag</button></div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
function openStats() {
  const d = S.st.d, f = S.st.f, streak = d.lastWin >= today() - 1 ? d.streak : 0, max = Math.max(1, ...d.dist), labels = ['1', '2', '3', '4', '5', '6', '7–9', '10+'];
  $('#statsBody').innerHTML = `<div class="nums"><div><b>${d.played}</b><span>Dailies played</span></div><div><b>${d.played ? Math.round(100 * d.won / d.played) : 0}%</b><span>Found</span></div><div><b>${streak}</b><span>Streak</span></div><div><b>${d.best}</b><span>Best streak</span></div></div>
    <h3>Guesses per daily flag</h3><div class="dist">${labels.map((l, i) => `<div class="dr"><span>${l}</span><span><i${d.dist[i] ? '' : ' class="z"'} style="width:${Math.max(2, d.dist[i] / max * 100)}%"></i></span><b>${d.dist[i]}</b></div>`).join('')}</div>
    <h3>Collection</h3><p>${haul()} of ${real()} flags found${d.pure ? `, ${plural(d.pure, 'daily flag')} without distance` : ''}.</p>
    <h3>Free play</h3><p>${plural(f.won, 'flag')} found, ${f.lost} given up${f.won ? `, ${(f.sum / f.won).toFixed(1)} guesses on average` : ''}.</p><p class="small">Kept in this browser only.</p>`;
  $('#statsDlg').showModal();
}
$('#statsBtn').addEventListener('click', openStats);
/* A calendar of every daily flag so far. */
function openPast() {
  const n = today(), wd = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
  let html = '<p class="small">Catch up on any day. These don’t change your streak. Yellow days are found, gray ones given up.</p>';
  for (let day = n; day >= 1;) {
    const d = dateOf(day), y = d.getFullYear(), m = d.getMonth(), cells = [];
    for (; day >= 1 && dateOf(day).getMonth() === m && dateOf(day).getFullYear() === y; day--) {
      const g = day === n ? S.daily && S.daily.day === n ? S.daily : null : S.past[day];
      const state = !g || !g.g.length && !g.end ? '' : g.end === 'won' ? 'won' : g.end ? 'lost' : 'part';
      const say = { won: () => `, found in ${plural(g.g.length, 'guess')}`, lost: () => ', given up', part: () => ', started' }[state];
      cells.unshift([dateOf(day), `<button type="button" class="${state}${day === n ? ' now' : ''}" data-day="${day}" aria-label="${esc(dayText(day))}${day === n ? ', today' : ''}${say ? say() : ''}"`]);
    }
    html += `<h3 class="mon">${esc(d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</h3><div class="cal">${wd.map(w => `<span aria-hidden="true">${esc(w)}</span>`).join('')}${cells.map(([x, b], i) => `${b}${i ? '' : ` style="grid-column-start:${x.getDay() + 1}"`}>${x.getDate()}</button>`).join('')}</div>`;
  }
  $('#pastBody').innerHTML = html;
  $('#pastDlg').showModal();
}
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }));

/* ---------- moving between views ---------- */
function route() {
  const h = location.hash.slice(1), d = /^day-(\d{1,5})$/.exec(h), c = /^c-([0-9a-z]{5})$/.exec(h), was = view;
  let v = ['free', 'atlas', 'learn'].includes(h) ? h : 'daily';
  if (d && +d[1] >= 1 && +d[1] < today()) { v = 'past'; pastDay = +d[1]; }
  else if (h.startsWith('c-')) {
    const r = c && untoken(c[1]);
    if (r) { v = 'dare'; if (!S.dare || S.dare.tok !== c[1]) S.dare = game(r.t, { tok: c[1], by: r.by }); }
    else toast('That challenge link is broken. Here’s today’s flag instead.');
  }
  if (was === 'learn' && v !== 'learn') S.learned = true; // left by choice
  else if (!S.learned && v !== 'learn' && v !== 'atlas') { // a newcomer's first game: practice levels, then wherever the link pointed
    after = v === 'daily' ? '' : h;
    history.replaceState(null, '', '#learn');
    v = 'learn';
  }
  view = v;
  document.title = v === 'atlas' ? 'Flag atlas | Hoist' : v === 'learn' ? 'Learn the ropes | Hoist' : 'Hoist: name the hidden flag';
  document.querySelectorAll('.tabs a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.querySelectorAll('dialog[open]').forEach(x => x.close());
  E.play.hidden = v === 'atlas';
  $('#atlasView').hidden = v !== 'atlas';
  if (v === 'atlas') { $('#how').hidden = true; renderAtlas(); save(); scrollTo(0, 0); return; }
  mode = v;
  if (v === 'daily') ensureDaily();
  else if (v === 'past') { if (!S.past[pastDay]) S.past[pastDay] = game(dailyCode(pastDay), { day: pastDay }); }
  else if (v === 'free') { if (!S.free || !BY[S.free.t]) newFree(); }
  else if (v === 'learn' && (!S.learn || !LEVELS[S.learn.i] || was !== 'learn' && S.learned)) S.learn = learnGame(0);
  const g = cur(), i = g.end ? -1 : g.g.findIndex(c => solves(c, g.t)); // saved before flags that look the same counted for each other
  if (i >= 0) { g.g.length = i + 1; finish('won'); } else save();
  E.q.value = '';
  closeList();
  if (was !== v) scrollTo(0, 0);
  setBoard();
}
addEventListener('hashchange', route);
/* At midnight move on to the new flag, unless a game is under way. */
function tick() {
  if (!S || document.hidden) return;
  countdown();
  if (mode === 'daily' && !E.play.hidden && S.daily.day !== today() && (S.daily.end || !S.daily.g.length)) route();
}
setInterval(tick, 20000);
/* Coming back to this tab: pick up what was played in another one, or this one would save over it. */
function wake() {
  if (!S || document.hidden) return;
  let now = kept;
  try { now = localStorage.getItem(KEY); } catch (e) { /* nothing is being saved */ }
  if (now && now !== kept) { S = load(); route(); } else tick();
}
document.addEventListener('visibilitychange', wake);
['focus', 'pageshow'].forEach(k => addEventListener(k, wake));
narrow.addEventListener('change', () => { if (T && !busy && !E.play.hidden) render(); });

/* Some privacy settings hand pages scrambled pixels. Then nothing would match, so say so instead. */
function readable() {
  const x = canvas(2, 1).getContext('2d', { willReadFrequently: true });
  ['#d4252d', '#1f4fbf'].forEach((c, i) => { x.fillStyle = c; x.fillRect(i, 0, 1, 1); });
  const d = x.getImageData(0, 0, 2, 1).data;
  return Math.abs(d[0] - 212) + Math.abs(d[1] - 37) + Math.abs(d[6] - 191) < 60;
}
async function start() {
  const pairs = [['#ce1126', '#ef3340', 'Two flag reds'], ['#002868', '#0055a4', 'Navy and royal blue'], ['#0055a4', '#75aadb', 'Royal and sky blue'], ['#ff9933', '#fcd116', 'Saffron and gold']];
  $('#sw').innerHTML = pairs.map(([a, b, l]) => { const d = HM.distance(a, b); return `<div><i style="background:${a}"></i><i style="background:${b}"></i><span>${l}: <b>${d.toFixed(1)}, ${d < HM.TH ? 'a match' : 'no match'}</b></span></div>`; }).join('');
  if (!readable()) { $('#sub').textContent = 'Your browser is hiding image colors from this page, so no flag could ever match. Allow canvas access for this site, then reload.'; return; }
  try {
    const r = await fetch('places.json' + V);
    if (!r.ok) throw new Error(r.status);
    P = await r.json();
  } catch (e) { $('#sub').textContent = 'The flag list did not load. Check your connection and reload the page.'; return; }
  BY = Object.fromEntries(P.map(p => [p.c, p]));
  for (const p of P) IDX.set(p.c, [p.n, ...(p.a || [])].map(a => [norm(a), a]));
  S = load();
  $('#poolNote').textContent = `A new daily flag arrives at midnight, your time, drawn from ${P.filter(p => p.k === 'c').length} countries. Free play can also include territories, home nations and organizations: ${P.length} flags in all.`;
  route();
}
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* plays fine without it */ }));
})();
