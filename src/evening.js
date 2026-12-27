/* Abendfazit und Bilder zum Teilen. Rechnet und zeichnet nur, die Seiten dazu stehen in app.js. */
(function (root) {
  'use strict';
  var E = root.Engine || require('./engine.js');

  /* Ein Dartabend geht bis 6 Uhr morgens */
  function night(at) { return new Date(at - 6 * 36e5).toDateString(); }
  /* Spiele zwischen Menschen am letzten Abend, an dem gespielt wurde */
  function games(history) {
    var l = history.filter(function (m) {
      return m.cfg.players.length > 1 && !m.cfg.players.some(function (p) { return /^bot-/.test(p.id); });
    }), last = l.reduce(function (t, m) { return Math.max(t, m.at); }, 0);
    return l.filter(function (m) { return night(m.at) === night(last); });
  }

  /* rootId ordnet zusammengeführte Spieler zu. Ergebnis: Spieler nach Siegen, die Führenden und die Bestleistungen */
  function summary(list, rootId) {
    var by = Object.create(null), rows = [], top = {};
    function best(k, v, id, low) {
      if (v && (!top[k] || (low ? v < top[k].v : v > top[k].v))) top[k] = { v: v, ids: [id] };
      else if (v && top[k].v === v && top[k].ids.indexOf(id) < 0) top[k].ids.push(id);
    }
    list.forEach(function (m) {
      m.cfg.players.forEach(function (p, i) {
        var id = rootId(p.id), r = by[id], t = m.stats[i];
        if (!r) { r = by[id] = { id: id, name: p.name, n: 0, w: 0, t: E.emptyStats() }; rows.push(r); }
        r.n++; if (m.winner === i) r.w++;
        if (m.cfg.game !== 'x01') return;
        r.t = E.mergeStats(r.t, t);
        best('avg', Math.round(100 * E.avg(t.pts, t.darts)) / 100, id); best('hf', t.hf, id); best('hs', t.hs, id);
        if (m.cfg.start === 501) best('leg', t.best, id, true);
      });
    });
    rows.forEach(function (r) { best('b180', r.t.b180, r.id); });
    rows.sort(function (a, b) { return b.w - a.w || a.n - b.n; });
    return { games: list.length, rows: rows, top: top, lead: rows.filter(function (r) { return r.w === rows[0].w && r.n === rows[0].n; }) };
  }

  /* ---------- Bild ---------- */
  var W = 1080, FONT = 'Inter, -apple-system, "Segoe UI", sans-serif';
  /* o: { over, title, sub, big, colors: ['r,g,b', 'r,g,b'], rows: [{ name, color, value, small }], facts: [[label, wert, wer]] } */
  function picture(o) {
    var H = 640 + o.rows.length * 120 + (o.facts.length ? 40 + Math.ceil(o.facts.length / 2) * 170 : 0) + 110;
    var c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = W; c.height = H;
    function font(w, s) { x.font = w + ' ' + s + 'px ' + FONT; }
    function text(t, px, py, w, s, max, align, color) {
      font(w, s);
      while (max && s > 20 && x.measureText(t).width > max) font(w, s -= 2);
      while (max && t.length > 2 && x.measureText(t).width > max) t = t.slice(0, -2) + '…';
      x.textAlign = align || 'left'; x.fillStyle = color || '#fff'; x.fillText(t, px, py);
    }
    function box(px, py, w, h, r) {
      x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); x.fill();
    }
    function fade(from, to, y0, y1) { var g = x.createLinearGradient(0, y0, W * 0.4, y1); g.addColorStop(0, from); g.addColorStop(1, to); return g; }
    var soft = 'rgba(235,236,250,.68)', a = o.colors[0], b = o.colors[1];
    x.fillStyle = '#0a0a10'; x.fillRect(0, 0, W, H);
    x.fillStyle = fade('rgba(' + a + ',.45)', 'rgba(' + a + ',0)', 0, H * 0.7); x.fillRect(0, 0, W, H);
    x.fillStyle = fade('rgb(' + a + ')', 'rgb(' + b + ')', 60, 540); box(60, 60, W - 120, 500, 64);
    /* Scheibe als Andeutung im Hintergrund */
    x.save(); x.clip(); x.strokeStyle = 'rgba(255,255,255,.13)';
    [90, 180, 270, 360].forEach(function (r) { x.lineWidth = r === 90 ? 34 : 22; x.beginPath(); x.arc(W - 150, 130, r, 0, 7); x.stroke(); });
    x.restore();
    text(o.over, W / 2, 180, 600, 40, 860, 'center', 'rgba(255,255,255,.88)');
    text(o.title, W / 2, 300, 800, 110, 860, 'center');
    text(o.big, W / 2, 425, 700, 84, 860, 'center');
    text(o.sub, W / 2, 500, 500, 32, 860, 'center', 'rgba(255,255,255,.85)');
    var y = 620;
    o.rows.forEach(function (r) {
      x.fillStyle = 'rgba(255,255,255,.08)'; box(60, y, W - 120, 104, 40);
      x.fillStyle = 'rgb(' + r.color + ')'; x.beginPath(); x.arc(126, y + 52, 32, 0, 7); x.fill();
      text(r.initials, 126, y + 62, 700, 28, 56, 'center');
      text(r.name, 184, y + 65, 700, 38, 330);
      text(r.value, W - 100, y + 65, 700, 40, 200, 'right');
      text(r.small, W - 320, y + 64, 500, 30, 260, 'right', soft);
      y += 120;
    });
    if (o.facts.length) y += 24;
    o.facts.forEach(function (f, i) {
      var px = i % 2 ? W / 2 + 10 : 60, w = (W - 140) / 2, one = i === o.facts.length - 1 && !(i % 2);
      if (one) w = W - 120;
      x.fillStyle = 'rgba(255,255,255,.08)'; box(px, y, w, 150, 40);
      text(f[0], px + 32, y + 50, 500, 28, w - 64, 'left', soft);
      text(f[1], px + 32, y + 116, 800, 54, 170);
      text(f[2] || '', px + w - 32, y + 114, 600, 32, w - 250, 'right');
      if (i % 2 || one) y += 170;
    });
    text('Dartabend', W / 2, H - 50, 700, 34, 0, 'center', soft);
    return c;
  }
  /* Erst wenn die eingebettete Schrift geladen ist, stimmt das Bild */
  function draw(o) {
    var ready = document.fonts && document.fonts.load ? Promise.all(['500 32px Inter', '700 40px Inter', '800 110px Inter'].map(function (f) { return document.fonts.load(f); })).catch(function () {}) : Promise.resolve();
    return ready.then(function () { return picture(o); });
  }

  var api = { night: night, games: games, summary: summary, draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Evening = api;
})(typeof self !== 'undefined' ? self : this);
