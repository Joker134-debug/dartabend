/* Dartscheibe als SVG. Die Ringe sind breiter als in echt, damit man sie mit dem Finger trifft. */
(function (root) {
  'use strict';
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  var R = { bull: 13, outer: 28, t0: 88, t1: 112, d0: 148, d1: 174, edge: 216 };

  function pt(r, deg) {
    var a = (deg - 90) * Math.PI / 180;
    return (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2);
  }
  function seg(r0, r1, a0, a1) {
    return 'M' + pt(r0, a0) + 'L' + pt(r1, a0) + 'A' + r1 + ' ' + r1 + ' 0 0 1 ' + pt(r1, a1) +
      'L' + pt(r0, a1) + 'A' + r0 + ' ' + r0 + ' 0 0 0 ' + pt(r0, a0) + 'Z';
  }
  var DEFS = '<defs><linearGradient id="b-light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient>' +
    '<linearGradient id="b-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#b9bcc4"/><stop offset="1" stop-color="#6d7078"/></linearGradient></defs>';

  /* Steckender Pfeil, Spitze bei 0/0, für die Schmuckscheibe */
  function dart(x, y, turn, color) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + turn + ')"><path class="b-shadow" d="M0 0 60 26 128 44 176 74 190 62 134 34 62 16Z"/>' +
      '<rect x="0" y="-1.2" width="30" height="2.4" fill="#d8d8d2"/><path fill="url(#b-metal)" d="M26-3 34-5.5H82L90-3V3L82 5.5H34L26 3Z"/>' +
      '<path d="M42-5.5V5.5M48-5.5V5.5M54-5.5V5.5M60-5.5V5.5M66-5.5V5.5" stroke="#3c3f3c" stroke-width="1.6"/><rect x="90" y="-2" width="46" height="4" fill="#15191a"/>' +
      '<path fill="' + color + '" d="M126 0 142-19H172L164 0 172 19H142Z"/><path d="M126 0H164" stroke="#000" stroke-opacity=".45" stroke-width="2"/><path fill="#fff" fill-opacity=".22" d="M126 0 142-19H172L164 0Z"/></g>';
  }

  /* active: antippbar. hits: Treffer der laufenden Aufnahme als Punkte. goal: Funktion, die sagt, ob ein Feld leuchten soll. */
  function svg(active, hits, goal) {
    var h = '<svg class="dartboard" viewBox="-220 -220 440 440"' + (active ? ' role="group" aria-label="Dartscheibe"' : ' aria-hidden="true"') + '>' + DEFS;
    function hit(code) { return active ? ' data-a="dart" data-v="' + code + '"' : ''; }
    function cls(base, code) { return base + (goal ? (goal(code) ? ' b-goal' : ' b-dim') : ''); }
    h += '<circle r="' + R.edge + '" class="b-edge"' + hit('M') + '/>';
    ORDER.forEach(function (n, i) {
      var a = i * 18 - 9, b = a + 18, dark = i % 2 === 0;
      var plain = dark ? 'b-black' : 'b-sisal', ring = dark ? 'b-red' : 'b-green';
      h += '<path class="' + cls(plain, 'S' + n) + '" d="' + seg(R.outer, R.t0, a, b) + '"' + hit('S' + n) + '/>' +
        '<path class="' + cls(ring, 'T' + n) + '" d="' + seg(R.t0, R.t1, a, b) + '"' + hit('T' + n) + '/>' +
        '<path class="' + cls(plain, 'S' + n) + '" d="' + seg(R.t1, R.d0, a, b) + '"' + hit('S' + n) + '/>' +
        '<path class="' + cls(ring, 'D' + n) + '" d="' + seg(R.d0, R.d1, a, b) + '"' + hit('D' + n) + '/>';
      var p = pt(195, i * 18).split(' ');
      h += '<text x="' + p[0] + '" y="' + p[1] + '" dy=".35em">' + n + '</text>';
    });
    h += '<circle r="' + R.outer + '" class="' + cls('b-green', 'S25') + '"' + hit('S25') + '/><circle r="' + R.bull + '" class="' + cls('b-red', 'D25') + '"' + hit('D25') + '/>' +
      '<circle r="' + R.edge + '" class="b-lit" fill="url(#b-light)"/>';
    (hits || []).forEach(function (p, i) {
      h += '<g class="b-hit" transform="translate(' + p.x + ' ' + p.y + ')"><circle r="10"/><text dy=".35em">' + (i + 1) + '</text></g>';
    });
    if (!active && !hits && !goal) h += dart(-9, -101, 124, '#ff375f') + dart(1, -95, 98, '#ff9f0a') + dart(8, -102, 72, '#0a7dff');
    return h + '</svg>';
  }
  root.Board = { svg: svg };
})(typeof self !== 'undefined' ? self : this);
