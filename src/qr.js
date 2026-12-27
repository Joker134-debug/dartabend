/* Kleiner QR-Code als SVG, für Einladungslinks bis 78 Zeichen.
   Immer Version 4 (33 x 33 Felder), Fehlerkorrektur L und Maske 0. Mehr braucht die App nicht. */
(function (root) {
  'use strict';
  var N = 33, DATA = 80, EC = 20, FORMAT = 0x77C4;

  /* Rechnen im Körper GF(256) für die Fehlerkorrektur */
  function times(a, b) { var r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = a << 1 ^ (a & 128 ? 0x11D : 0); } return r; }
  function check(data) {
    var gen = [1], rest = data.slice(), i, k, f, next;
    for (i = 0, f = 1; i < EC; i++, f = times(f, 2)) {
      next = gen.concat(0);
      for (k = 0; k < gen.length; k++) next[k + 1] ^= times(gen[k], f);
      gen = next;
    }
    for (i = 0; i < EC; i++) rest.push(0);
    for (i = 0; i < data.length; i++) for (f = rest[i], k = 0; k <= EC; k++) rest[i + k] ^= times(gen[k], f);
    return rest.slice(data.length);
  }
  function bytes(text) {
    var t = unescape(encodeURIComponent(text)), bits = [], out = [], i;
    function put(v, n) { while (n--) bits.push(v >> n & 1); }
    if (t.length > DATA - 2) return null;
    put(4, 4); put(t.length, 8);
    for (i = 0; i < t.length; i++) put(t.charCodeAt(i), 8);
    put(0, 4);
    for (i = 0; i < bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (i = 0; out.length < DATA; i++) out.push(i % 2 ? 17 : 236);
    return out.concat(check(out));
  }
  /* Felder als Zeilen mit true für dunkel, oder null bei zu langem Text */
  function grid(text) {
    var all = bytes(text), g = [], fixed = [], x, y, i, n = 0, up = true;
    if (!all) return null;
    for (y = 0; y < N; y++) { g.push([]); fixed.push([]); for (x = 0; x < N; x++) g[y].push(false); }
    function set(x, y, on) { if (x >= 0 && y >= 0 && x < N && y < N) { g[y][x] = !!on; fixed[y][x] = true; } }
    function square(cx, cy, r) {
      for (var b = -r; b <= r; b++) for (var a = -r; a <= r; a++) { var d = Math.max(Math.abs(a), Math.abs(b)); set(cx + a, cy + b, r === 4 ? d !== 2 && d !== 4 : d !== 1); }
    }
    for (i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    square(3, 3, 4); square(N - 4, 3, 4); square(3, N - 4, 4); square(26, 26, 2);
    for (i = 0; i < 15; i++) {
      var on = FORMAT >> i & 1;
      if (i < 6) set(8, i, on); else if (i < 8) set(8, i + 1, on); else if (i === 8) set(7, 8, on); else set(14 - i, 8, on);
      if (i < 8) set(N - 1 - i, 8, on); else set(8, N - 15 + i, on);
    }
    set(8, N - 8, true);
    for (x = N - 1; x > 0; x -= 2, up = !up) {
      if (x === 6) x = 5;
      for (i = 0; i < N; i++) for (var s = 0; s < 2; s++) {
        y = up ? N - 1 - i : i;
        if (fixed[y][x - s]) continue;
        var bit = n < all.length * 8 ? all[n >> 3] >> 7 - n % 8 & 1 : 0;
        g[y][x - s] = !!(bit ^ ((x - s + y) % 2 === 0 ? 1 : 0)); n++;
      }
    }
    return g;
  }
  function svg(text) {
    var g = grid(text), d = '';
    if (!g) return '';
    g.forEach(function (row, y) { row.forEach(function (on, x) { if (on) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }); });
    return '<svg class="qr" viewBox="0 0 41 41" role="img" aria-label="QR-Code" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h41v41H0z"/><path fill="#000" d="' + d + '"/></svg>';
  }
  root.QR = { grid: grid, svg: svg };
})(typeof self !== 'undefined' ? self : this);
