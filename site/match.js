/* Hoist color matching.
   Draws flag SVGs onto a canvas and compares them pixel by pixel. Two colors
   count as the same when their CIEDE2000 distance is under 18. */
var HoistMatch = (function () {
  'use strict';
  var TH = 18, labs = new Map(), pairs = new Map(), names = new Map(), D = Math.PI / 180, P7 = Math.pow(25, 7);

  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function f(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
  function lab(rgb) {
    var v = labs.get(rgb);
    if (v) return v;
    var r = lin(rgb >> 16 & 255), g = lin(rgb >> 8 & 255), b = lin(rgb & 255);
    var x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
    var y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
    var z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    v = [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    labs.set(rgb, v);
    return v;
  }
  function hue(b, a) { var h = Math.atan2(b, a) / D; return h < 0 ? h + 360 : h; }
  /* CIEDE2000 distance between two Lab colors. */
  function de(p, q) {
    var C1 = Math.hypot(p[1], p[2]), C2 = Math.hypot(q[1], q[2]), Cb = (C1 + C2) / 2, Cb7 = Math.pow(Cb, 7);
    var G = 0.5 * (1 - Math.sqrt(Cb7 / (Cb7 + P7)));
    var a1 = (1 + G) * p[1], a2 = (1 + G) * q[1];
    var c1 = Math.hypot(a1, p[2]), c2 = Math.hypot(a2, q[2]);
    var h1 = hue(p[2], a1), h2 = hue(q[2], a2), dh = 0;
    if (c1 * c2 !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
    var dL = q[0] - p[0], dC = c2 - c1, dH = 2 * Math.sqrt(c1 * c2) * Math.sin(dh * D / 2);
    var Lb = (p[0] + q[0]) / 2, Cp = (c1 + c2) / 2, hb = h1 + h2;
    if (c1 * c2 !== 0) hb = Math.abs(h1 - h2) <= 180 ? hb / 2 : (hb < 360 ? (hb + 360) / 2 : (hb - 360) / 2);
    var T = 1 - 0.17 * Math.cos((hb - 30) * D) + 0.24 * Math.cos(2 * hb * D) + 0.32 * Math.cos((3 * hb + 6) * D) - 0.2 * Math.cos((4 * hb - 63) * D);
    var L5 = (Lb - 50) * (Lb - 50), SL = 1 + 0.015 * L5 / Math.sqrt(20 + L5), SC = 1 + 0.045 * Cp, SH = 1 + 0.015 * Cp * T;
    var Cp7 = Math.pow(Cp, 7), e = (hb - 275) / 25;
    var RT = -2 * Math.sqrt(Cp7 / (Cp7 + P7)) * Math.sin(60 * Math.exp(-(e * e)) * D);
    var x = dL / SL, y = dC / SC, z = dH / SH;
    return Math.sqrt(x * x + y * y + z * z + RT * y * z);
  }
  function dist(a, b) {
    if (a === b) return 0;
    var k = a * 16777216 + b, d = pairs.get(k);
    if (d === undefined) {
      if (pairs.size > 1500000) pairs.clear();
      d = de(lab(a), lab(b));
      pairs.set(k, d);
    }
    return d;
  }
  function hex(s) { return parseInt(s.slice(1), 16); }

  /* Plain names, picked by the nearest of these samples. */
  var SAMPLES = {
    'red': '#c8102e #e4002b #ff0000 #ef3340 #d52b1e #b31942 #ae1c28', 'dark red': '#8a1538 #7b1e2b #99233a', 'orange': '#ff6a13 #ff8200 #ff9933 #e05206',
    'yellow': '#fcd116 #ffcd00 #ffff00 #ffb81c #f7e017', 'gold': '#d0a650 #c8a165 #b08d57',
    'dark green': '#006400 #006633 #00702d #046a38 #006a4e #01411c #00534e', 'green': '#009a44 #00843d #169b62 #009e60 #008751 #009639',
    'light green': '#43b02a #1eb53a #34b233 #12ad2b #78be20 #8fd14f', 'teal': '#00778b #008c95 #00abc2',
    'light blue': '#41b6e6 #75aadb #9bcbeb #00bce4 #009edb #418fde #3399ff', 'blue': '#0033a0 #0047ab #0055a4 #003893 #0051ba #005eb8 #0072ce',
    'dark blue': '#012169 #00205b #002868 #000066 #0a1f44', 'purple': '#7b3f98 #5b2c83', 'pink': '#f4a6b8 #e87ba4',
    'brown': '#8b5a2b #6b3e1e #7a4a21', 'white': '#ffffff #f4f4f4 #e8e8ea', 'gray': '#8c8c8c #b0b3b8 #6a6d72', 'black': '#000000 #1d1d1b #2b2b2b #404040'
  }, table = null;
  function name(rgb) {
    var n = names.get(rgb);
    if (n) return n;
    if (!table) { table = []; for (var k in SAMPLES) SAMPLES[k].split(' ').forEach(function (h) { table.push([k, lab(hex(h))]); }); }
    var p = lab(rgb), min = 1e9;
    for (var i = 0; i < table.length; i++) { var d = de(p, table[i][1]); if (d < min) { min = d; n = table[i][0]; } }
    names.set(rgb, n);
    return n;
  }

  /* Load an SVG string as an image with its own size set to w x h, so every browser draws it sharp. */
  function image(svg, w, h) {
    return new Promise(function (res, rej) {
      var s = svg.replace(/\swidth="[^"]*"/, ' width="' + w + '"').replace(/\sheight="[^"]*"/, ' height="' + h + '"');
      var u = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })), im = new Image();
      im.onload = function () { res(im); URL.revokeObjectURL(u); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('flag image failed to load')); };
      im.src = u;
    });
  }
  /* Draw a flag at w x h (stretched) and return its pixels; -1 marks a pixel outside the flag. */
  function grid(svg, w, h) {
    return image(svg, w, h).then(function (im) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0, w, h);
      return pixels(x.getImageData(0, 0, w, h).data, w, h);
    });
  }
  function pixels(px, w, h) {
    var n = w * h, rgb = new Int32Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) rgb[i] = px[j + 3] < 128 ? -1 : px[j] << 16 | px[j + 1] << 8 | px[j + 2];
    return { w: w, h: h, n: n, rgb: rgb };
  }

  /* Which pixels of target T does guess G share: same color, same place? */
  function compare(T, G, th) {
    th = th || TH;
    var n = T.n, mask = new Uint8Array(n), m = 0, tot = 0;
    for (var i = 0; i < n; i++) {
      if (T.rgb[i] < 0) continue;
      tot++;
      if (G.rgb[i] >= 0 && dist(T.rgb[i], G.rgb[i]) < th) { mask[i] = 1; m++; }
    }
    return { mask: mask, pct: tot ? m / tot : 0 };
  }

  /* Fill hairlines and drop specks: an edge pixel follows most of its neighbors. For display only.
     Given the flag's colors, also pull the edge back a pixel from any hidden part, or a hairline of its color would show. */
  function clean(u, w, h, rgb) {
    var out = new Uint8Array(u);
    for (var y = 0, i = 0; y < h; y++) for (var x = 0; x < w; x++, i++) {
      var s = 0, k = 0;
      for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) {
        if ((dx || dy) && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) { k++; s += u[i + dy * w + dx]; }
      }
      if (u[i] ? s < k * 0.3 : s > k * 0.7) out[i] = u[i] ? 0 : 1;
    }
    if (!rgb) return out;
    var trim = new Uint8Array(out);
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      if (!out[i]) continue;
      for (dy = -1; dy < 2; dy++) for (dx = -1; dx < 2; dx++) {
        var X = x + dx, Y = y + dy, far = x - 4 * dx, low = y - 4 * dy, d = dy * w + dx;
        if (!d || X < 0 || X >= w || Y < 0 || Y >= h || far < 0 || far >= w || low < 0 || low >= h) continue;
        if (!out[i + d] && rgb[i + d] >= 0 && out[i - d] && out[i - 2 * d] && out[i - 3 * d] && out[i - 4 * d]) trim[i] = 0; // thin lines keep every pixel
      }
    }
    return trim;
  }

  /* Turn a mask into alpha values with softened edges, so slanted ones don't look stepped when enlarged. */
  function soften(u, w, h) {
    var out = new Uint8ClampedArray(u.length), K = [1, 2, 1, 2, 4, 2, 1, 2, 1];
    for (var y = 0, i = 0; y < h; y++) for (var x = 0; x < w; x++, i++) {
      var s = 0, k = 0;
      for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++, k++) {
        s += K[k] * (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h ? u[i] : u[i + dy * w + dx]);
      }
      out[i] = (s / 16 - 0.5) * 400 + 128;
    }
    return out;
  }

  return {
    TH: TH, soften: soften, grid: grid, image: image, pixels: pixels, compare: compare, clean: clean, name: name,
    same: function (a, b) { return a === b || (a >= 0 && b >= 0 && dist(a, b) < TH); },
    distance: function (a, b) { return dist(hex(a), hex(b)); }
  };
})();
