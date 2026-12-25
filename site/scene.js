/* The harbor behind the flag, and the international code of signals:
   every letter has a flag, and a solved flag's name is strung across the water in them. */
var HoistScene = (function () {
  'use strict';
  var R = '#d4252d', B = '#1f4fbf', Y = '#ffc21a', W = '#ffffff', K = '#14171e';
  function box(x, y, w, h, f) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + f + '"/>'; }
  function shape(d, f) { return '<path d="' + d + '" fill="' + f + '"/>'; }
  function rows() { var n = arguments.length, s = ''; for (var i = 0; i < n; i++) s += box(0, 24 / n * i, 24, 24 / n, arguments[i]); return s; }
  function cols() { var n = arguments.length, s = ''; for (var i = 0; i < n; i++) s += box(24 / n * i, 0, 24 / n, 24, arguments[i]); return s; }
  function checks() { var s = box(0, 0, 24, 24, W); for (var i = 0; i < 16; i++) if ((i % 4 + (i >> 2)) % 2 === 0) s += box(i % 4 * 6, (i >> 2) * 6, 6, 6, B); return s; }
  function slants() {
    var s = box(0, 0, 24, 24, Y), w = 4.8;
    for (var i = 1; i < 10; i += 2) {
      var a = i * w, b = a + w;
      s += shape(b <= 24.01 ? 'M' + a + ' 0H' + b + 'L0 ' + b + 'V' + a + 'Z' : 'M24 ' + (a - 24) + 'V' + (b - 24) + 'L' + (b - 24) + ' 24H' + (a - 24) + 'Z', R);
    }
    return s;
  }
  var ALL = [0, 0, 24, 24], X = 'M0 0H4L12 8 20 0H24V4L16 12 24 20V24H20L12 16 4 24H0V20L8 12 0 4Z', PLUS = 'M9.5 0h5v9.5H24v5h-9.5V24h-5v-9.5H0v-5h9.5Z';
  function on(f, extra) { return box(ALL[0], ALL[1], ALL[2], ALL[3], f) + extra; }
  var SIGNALS = {
    A: shape('M0 0H12V24H0Z', W) + shape('M12 0H24L18 12 24 24H12Z', B), B: shape('M0 0H24L18 12 24 24H0Z', R),
    C: rows(B, W, R, W, B), D: on(Y, box(0, 5, 24, 14, B)), E: rows(B, R), F: on(W, shape('M12 0 24 12 12 24 0 12Z', R)),
    G: cols(Y, B, Y, B, Y, B), H: cols(W, R), I: on(Y, '<circle cx="12" cy="12" r="6.5" fill="' + K + '"/>'), J: rows(B, W, B),
    K: cols(Y, B), L: on(Y, box(12, 0, 12, 12, K) + box(0, 12, 12, 12, K)), M: on(B, shape(X, W)), N: checks(),
    O: shape('M0 0H24V24Z', R) + shape('M0 0V24H24Z', Y), P: on(B, box(7, 7, 10, 10, W)), Q: on(Y, ''), R: on(R, shape(PLUS, Y)),
    S: on(W, box(7, 7, 10, 10, B)), T: cols(R, W, B), U: on(W, box(0, 0, 12, 12, R) + box(12, 12, 12, 12, R)), V: on(W, shape(X, R)),
    W: on(B, box(4.5, 4.5, 15, 15, W) + box(9, 9, 6, 6, R)), X: on(W, shape(PLUS, B)), Y: slants(),
    Z: shape('M0 0H24L12 12Z', Y) + shape('M24 0V24L12 12Z', B) + shape('M0 24H24L12 12Z', R) + shape('M0 0V24L12 12Z', K)
  };
  /* A name as letters A to Z, with '' for the gaps between words. */
  function letters(name) {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]+/g, ' ').trim().split('').map(function (c) { return c === ' ' ? '' : c; });
  }

  /* Where things go in a scene of W x H: a laptop, a phone, and a phone with its keyboard open. */
  function plan(W, H) {
    var small = H < 325, tiny = H < 205;
    return {
      small: small, tiny: tiny,
      px: Math.round(small ? Math.max(22, W * 0.06) : Math.max(34, W * 0.08)),
      top: tiny ? 9 : small ? 15 : 28, ball: small ? 5.5 : 8,
      lift: tiny ? 5 : small ? 20 : Math.round(Math.min(62, H * 0.11)),
      foot: tiny ? 14 : small ? 27 : 54,
      edge: small ? 16 : Math.max(24, Math.round(W * 0.085)),
      hz: Math.round(H - (tiny ? 30 : small ? 48 : Math.max(76, H * 0.18))), quay: tiny ? 9 : small ? 15 : 26
    };
  }
  function rng(a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function draw(svg, W, H) {
    var p = plan(W, H), r = rng(11), px = p.px, hz = p.hz, qy = H - p.quay, i, x, y, k;
    var stars = '', clouds = '', waves = '', far = '', near = '';
    for (i = 0; i < 46; i++) stars += '<circle cx="' + Math.round(r() * W) + '" cy="' + Math.round(r() * hz * 0.92) + '" r="' + (0.6 + r() * 0.9).toFixed(1) + '"/>';
    for (i = 0; i < 4; i++) {
      x = Math.round(W * (0.16 + 0.25 * i) + r() * 40); y = Math.round(H * (0.09 + 0.3 * r()));
      clouds += '<g transform="translate(' + x + ' ' + y + ') scale(' + (0.55 + r() * 0.6).toFixed(2) + ')"><ellipse cx="6" cy="26" rx="60" ry="8"/><circle cx="-26" cy="8" r="16"/><circle cx="2" cy="0" r="24"/><circle cx="30" cy="8" r="17"/><rect x="-44" y="8" width="90" height="16" rx="8"/></g>';
    }
    for (y = hz + 12, k = 0; y < H; y += 13, k++) for (x = (k % 2) * 22 + 8; x < W; x += 44) waves += 'M' + x + ' ' + y + 'q6 -4 12 0';
    if (p.edge > 48) {
      var lx = W - Math.round(p.edge * 0.47), s = Math.min(1.25, H / 480).toFixed(2);
      far = '<g transform="translate(' + lx + ' ' + (hz + 9) + ') scale(' + s + ')"><g class="glow"><circle cy="-137" r="44"/><circle cy="-137" r="24"/></g><path class="rock" d="M-46 6Q-36 -13 -17 -11L17 -13Q38 -11 60 6Z"/><path fill="#f4f6fa" d="M-13 -10L-9 -124H9L13 -10Z"/><path fill="' + R + '" d="M-12.2 -34L-11.2 -62H11.2L12.2 -34ZM-10.3 -88L-9.4 -112H9.4L10.3 -88Z"/><path class="rock" d="M-13 -129h26v5h-26z"/><path fill="' + Y + '" d="M-7 -145H7v16H-7z"/><path fill="' + R + '" d="M-10 -145L0 -158 10 -145Z"/><path fill="#1c2432" d="M-3 -20h6v10h-6z"/></g>';
      near = '<g id="boat"><g transform="translate(' + Math.round(W * 0.5) + ' ' + Math.round(hz + (H - hz) * 0.6) + ') scale(-' + s + ' ' + s + ')"><path fill="#f4f6fa" d="M2 -5V-52L25 -10Z"/><path fill="#d5deee" d="M-2 -7V-44L-19 -10Z"/><path fill="#e9edf4" d="M-1 -56h2v56h-2z"/><path fill="' + R + '" d="M-26 -3H28L19 8H-19Z"/><path class="wv" d="M-32 11q6 -4 12 0t12 0 12 0 12 0 12 0"/></g></g>';
    }
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = '<defs><linearGradient id="gs" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky)"/><stop offset="1" style="stop-color:var(--sky3)"/></linearGradient><linearGradient id="gw" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sea1)"/><stop offset="1" style="stop-color:var(--sea2)"/></linearGradient><linearGradient id="gp"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#959eae"/></linearGradient></defs>'
      + '<rect width="' + W + '" height="' + hz + '" fill="url(#gs)"/><g class="stars">' + stars + '</g><g class="cl">' + clouds + '</g>'
      + '<path class="hill" d="M' + W * 0.3 + ' ' + hz + 'Q' + W * 0.5 + ' ' + (hz - 30) + ' ' + W * 0.68 + ' ' + (hz - 12) + 'T' + W + ' ' + (hz - 22) + 'V' + hz + 'Z"/>'
      + '<rect y="' + hz + '" width="' + W + '" height="' + (H - hz) + '" fill="url(#gw)"/><path class="wv" d="' + waves + '"/>' + far + near
      + '<path class="quay" d="M0 ' + qy + 'H' + (px + (p.small ? 40 : 74)) + 'l14 ' + p.quay + 'H0Z"/><rect class="quayl" y="' + qy + '" width="' + (px + (p.small ? 40 : 74)) + '" height="3"/>'
      + (p.small ? '' : '<path class="rock" d="M' + (px + 38) + ' ' + qy + 'v-11h-4v-6h20v6h-4v11z"/>')
      + '<path fill="#c3c9d4" d="M' + (px - 12) + ' ' + qy + 'l4 -' + (p.small ? 6 : 10) + 'h16l4 ' + (p.small ? 6 : 10) + 'Z"/>'
      + '<rect x="' + (px - 4) + '" y="' + (p.ball + 6) + '" width="8" height="' + (qy - p.ball - 12) + '" fill="url(#gp)"/>'
      + '<line class="rope" x1="' + (px + 7) + '" y1="' + (p.ball * 2 + 2) + '" x2="' + (px + 7) + '" y2="' + (qy - (p.small ? 12 : 34)) + '"/>'
      + (p.small ? '' : '<rect x="' + (px + 3) + '" y="' + (qy - 36) + '" width="9" height="4" rx="2" fill="#c3c9d4"/>')
      + '<circle cx="' + px + '" cy="' + (p.ball + 2) + '" r="' + p.ball + '" fill="' + Y + '"/><circle cx="' + (px - p.ball * 0.35) + '" cy="' + (p.ball * 0.65 + 2) + '" r="' + p.ball * 0.3 + '" fill="#fff" opacity=".8"/>'
      + '<g id="dress"></g>';
    return p;
  }

  /* String the name between the mast and the far side, in the gap under a flag that ends at y. */
  function dress(svg, W, H, name, y) {
    var g = svg.querySelector('#dress'), boat = svg.querySelector('#boat'), p = plan(W, H), ls = name ? letters(name) : [];
    if (!g) return;
    if (boat) boat.style.transform = ls.length ? 'translateX(' + Math.round(W * 0.62) + 'px)' : ''; // sail off to make room for the name
    if (!ls.length || p.tiny) { g.innerHTML = ''; return; }
    var x0 = p.px + 6, x1 = p.edge > 48 ? W - p.edge * 0.47 : W + 4, y0 = y + (p.small ? 5 : 12), room = H - y0 - (p.small ? 3 : 10);
    var n = ls.reduce(function (a, c) { return a + (c ? 1 : 0.55); }, 0), pad = p.small ? 10 : 34;
    var s = Math.min(p.small ? 24 : 36, room * 0.62, (x1 - x0 - pad * 2) / (n * 1.16)), sag = Math.min(p.small ? 12 : 30, room - s);
    function at(t) { return y0 + 4 * sag * t * (1 - t); }
    var t0 = 0.5 - n * 1.16 * s / (x1 - x0) / 2, x = x0 + t0 * (x1 - x0), out = '<path class="rope line" d="M' + x0 + ' ' + y0 + 'Q' + (x0 + x1) / 2 + ' ' + (y0 + 2 * sag) + ' ' + x1 + ' ' + y0 + '"/>';
    ls.forEach(function (c, i) {
      var w = c ? s * 1.16 : s * 0.64, t = (x + s / 2 - x0) / (x1 - x0), a = Math.atan(4 * sag * (1 - 2 * t) / (x1 - x0)) * 180 / Math.PI;
      if (c) out += '<g transform="translate(' + x.toFixed(1) + ' ' + at((x - x0) / (x1 - x0)).toFixed(1) + ') rotate(' + a.toFixed(1) + ') scale(' + (s / 24).toFixed(3) + ')"><g class="sf" style="animation-delay:' + (450 + i * 55) + 'ms">' + SIGNALS[c] + '</g></g>';
      x += w;
    });
    g.innerHTML = out;
  }
  /* The name as a row of small signal flags, for the atlas. */
  function row(name) {
    return letters(name).map(function (c) { return c ? '<svg viewBox="0 0 24 24">' + SIGNALS[c] + '</svg>' : '<i></i>'; }).join('');
  }
  return { draw: draw, dress: dress, plan: plan, row: row, rng: rng, SIGNALS: SIGNALS };
})();
