/* Oberfläche. Zeichnet bei jeder Aktion den aktuellen Bildschirm neu. */
(function () {
  'use strict';
  var E = window.Engine, S = window.Store, el = document.getElementById('app');
  var db = S.load(), saveFailed = false;
  var ui = { view: 'home', num: '', mult: 'S', msg: '', modal: null, detail: null, player: null, toast: null, hits: [], fx: null };
  var state = null, toastTimer = 0, lock = null, roll = 0;
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };

  /* ---------- Hilfen ---------- */
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function dec(n, k) { return n.toFixed(k === undefined ? 1 : k).replace('.', ','); }
  function btn(a, v, label, cls, extra) {
    return '<button type="button" data-a="' + a + '" data-v="' + esc(v) + '" class="' + (cls || '') + '"' + (extra || '') + '>' + label + '</button>';
  }
  function seg(a, value, options, label) {
    return '<div class="seg" role="group" aria-label="' + esc(label) + '">' + options.map(function (o) {
      var on = String(o[0]) === String(value);
      return btn(a, o[0], esc(o[1]), on ? 'on' : '', ' aria-pressed="' + on + '"');
    }).join('') + '</div>';
  }
  function save() { saveFailed = !S.save(db); }
  function byId(id) { return db.players.filter(function (p) { return p.id === id; })[0]; }
  function nameOf(p) { var x = byId(p.id); return x ? x.name : p.name; }
  /* Jeder Spieler hat feste Flights in eigener Farbe */
  var FLIGHTS = ['#d2312a', '#2f7fd0', '#e8b93a', '#27a06a', '#8a56c9', '#ef7f2d', '#2ab3b8', '#d9559a'];
  function flight(id) {
    var i = db.players.map(function (p) { return p.id; }).indexOf(id);
    return '<svg class="flight" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 30 11 25 30H7L2 11Z" fill="' + FLIGHTS[Math.max(0, i) % 8] + '"/><path d="M16 2 30 11 25 30H16Z" fill="#000" fill-opacity=".2"/><path d="M16 2V30" stroke="#fff" stroke-opacity=".7" stroke-width="1.6"/></svg>';
  }
  function cfgText(c) {
    var t = c.game === 'x01'
      ? c.start + ', ' + { double: 'Double Out', master: 'Master Out', single: 'Single Out' }[c.out] + (c.in === 'double' ? ', Double In' : '')
      : c.variant === 'cutthroat' ? 'Cricket Cut-Throat' : 'Cricket';
    if (c.sets > 1) return t + ' · bis ' + c.sets + ' Sätze à ' + c.legs + (c.legs > 1 ? ' Legs' : ' Leg');
    return t + ' · bis ' + c.legs + (c.legs > 1 ? ' Legs' : ' Leg');
  }
  function pct(h, a) { return a ? dec(100 * h / a, 0) + ' %' : '–'; }
  function statRows(game) {
    if (game === 'cricket') return [
      ['Marks pro Aufnahme', function (t) { return dec(E.avg(t.marks, t.darts), 2); }],
      ['Legs gewonnen', function (t) { return t.legs; }],
      ['Pfeile', function (t) { return t.darts; }]];
    return [
      ['Average (3 Pfeile)', function (t) { return dec(E.avg(t.pts, t.darts), 2); }],
      ['Average erste 9', function (t) { return dec(E.avg(t.f9p, t.f9d), 2); }],
      ['Doppelquote', function (t) { return pct(t.coH, t.coA) + (t.coA ? ' (' + t.coH + '/' + t.coA + ')' : ''); }],
      ['Höchstes Finish', function (t) { return t.hf || '–'; }],
      ['Höchste Aufnahme', function (t) { return t.hs; }],
      ['180er', function (t) { return t.b180; }],
      ['140 bis 179', function (t) { return t.b140; }],
      ['100 bis 139', function (t) { return t.b100; }],
      ['60 bis 99', function (t) { return t.b60; }],
      ['Bestes Leg', function (t) { return t.best ? t.best + ' Pfeile' : '–'; }],
      ['Legs gewonnen', function (t) { return t.legs; }],
      ['Pfeile', function (t) { return t.darts; }]];
  }
  function statTable(game, names, stats) {
    return '<div class="scroll"><table class="stats"><thead><tr><th></th>' + names.map(function (n) { return '<th>' + esc(n) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + statRows(game).map(function (r) {
        return '<tr><th>' + r[0] + '</th>' + stats.map(function (t) { return '<td>' + r[1](t) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ---------- Startseite ---------- */
  function nav() {
    return '<header class="top"><b class="brand">Dartabend</b><nav>' +
      btn('view', 'home', 'Spielen', ui.view === 'home' ? 'on' : '') + btn('view', 'stats', 'Statistik', ui.view === 'stats' ? 'on' : '') + '</nav></header>';
  }
  function home() {
    var c = db.setup, cur = db.current, n = db.picked.length;
    var chips = db.players.filter(function (p) { return !p.hidden; }).map(function (p) {
      var i = db.picked.indexOf(p.id);
      return btn('pick', p.id, (i >= 0 ? '<i>' + (i + 1) + '</i>' : '') + flight(p.id) + '<span>' + esc(p.name) + '</span>', 'chip' + (i >= 0 ? ' on' : ''), ' aria-pressed="' + (i >= 0) + '"');
    }).join('');
    return nav() + '<main class="home"><div class="art">' + window.Board.svg(false) + '</div><div class="setup">' +
      (cur ? '<div class="resume"><div><b>Es läuft noch ein Spiel</b><span>' + esc(cur.cfg.players.map(nameOf).join(' gegen ')) + '</span></div>' + btn('resume', '', 'Weiterspielen', 'primary') + '</div>' : '') +
      '<h1>Neues Spiel</h1>' +
      '<section><h2>Wer spielt?</h2>' + (chips ? '<div class="chips">' + chips + '</div>' : '<p>Trag zuerst ein, wer mitspielt. Die Namen bleiben gespeichert.</p>') +
      '<form class="add"><input id="newname" name="n" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="Name" aria-label="Neuer Name"><button class="">Hinzufügen</button></form>' +
      (n > 1 ? '<div class="order"><span>' + esc(byId(db.picked[0]).name) + ' wirft zuerst.</span>' + btn('rotate', '', 'Reihenfolge drehen', 'link') + btn('shuffle', '', 'Auslosen', 'link') + '</div>' : '') + '</section>' +
      '<section><h2>Was wird gespielt?</h2>' +
      seg('mode', c.game === 'cricket' ? 'cricket' : c.start, [[301, '301'], [501, '501'], [701, '701'], ['cricket', 'Cricket']], 'Spielart') +
      (c.game === 'x01'
        ? '<div class="row"><label>Ende</label>' + seg('out', c.out, [['double', 'Double Out'], ['master', 'Master Out'], ['single', 'Single Out']], 'Ende') + '</div>' +
          '<div class="row"><label>Anfang</label>' + seg('in', c.in, [['single', 'Straight In'], ['double', 'Double In']], 'Anfang') + '</div>'
        : '<div class="row"><label>Regel</label>' + seg('variant', c.variant, [['standard', 'Standard'], ['cutthroat', 'Cut-Throat']], 'Regel') + '</div>') +
      '<div class="row"><label>Legs zum Satz</label>' + stepper('legs', c.legs) + '</div>' +
      '<div class="row"><label>Sätze zum Sieg</label>' + stepper('sets', c.sets) + '</div></section>' +
      btn('start', '', n ? 'Spiel starten' : 'Erst Spieler antippen', 'primary big', n ? '' : ' disabled') +
      (saveFailed ? '<p class="warn">Dieser Browser speichert nichts. Nach dem Schließen sind Namen und Statistik weg.</p>' : '') + '</div></main>';
  }
  function stepper(k, v) {
    return '<div class="step">' + btn('dec', k, '−', '', ' aria-label="weniger"' + (v <= 1 ? ' disabled' : '')) + '<b>' + v + '</b>' +
      btn('inc', k, '+', '', ' aria-label="mehr"' + (v >= 15 ? ' disabled' : '')) + '</div>';
  }

  /* ---------- Spiel ---------- */
  function game() {
    if (state.winner >= 0) return result();
    var c = state.cfg;
    return '<div class="game"><header class="top"><span class="what">' + esc(cfgText(c)) + '</span><nav>' +
      btn('undo', '', 'Rückgängig', '', db.current.events.length ? '' : ' disabled') + btn('menu', '', 'Menü') + '</nav></header>' +
      '<div class="scores n' + state.players.length + (c.game === 'cricket' ? ' crick' : '') + '">' + (c.game === 'x01' ? x01Cards() : cricketTable()) +
      (ui.fx === '180' ? '<div class="boom" aria-hidden="true"><b>180</b></div>' : '') + (ui.toast ? '<div class="toast" role="status">' + esc(ui.toast) + '</div>' : '') + '</div>' +
      '<div class="pad">' + slots() + (c.game === 'x01' ? x01Pad() : cricketPad()) + '</div></div>';
  }
  function pips(label, n, of) {
    if (of > 5) return '<span>' + label + ' <b>' + n + '</b></span>';
    var h = '';
    for (var i = 0; i < of; i++) h += '<i class="' + (i < n ? 'full' : '') + '"></i>';
    return '<span class="pips" aria-label="' + label + ' ' + n + ' von ' + of + '"><small class="lg">' + label + '</small>' + h + '</span>';
  }
  function legsText(p) {
    var c = state.cfg;
    return (c.sets > 1 ? pips('Sätze', p.sets, c.sets) : '') + pips('Legs', p.legs, c.legs);
  }
  /* Balken für die letzten Aufnahmen im laufenden Leg */
  function trend(i) {
    var v = state.log.filter(function (l) { return l.player === i; }).slice(-8);
    if (!v.length) return '<div class="trend"></div>';
    return '<div class="trend" aria-hidden="true">' + v.map(function (l) {
      return '<span class="' + (l.bust ? 'bust' : l.pts >= 100 ? 'hi' : '') + '"><b>' + (l.bust ? 'Bust' : l.pts) + '</b><i style="height:' + Math.max(4, Math.round(l.pts / 180 * 100)) + '%"></i></span>';
    }).join('') + '</div>';
  }
  function x01Cards() {
    return state.players.map(function (p, i) {
      var on = i === state.turn, left = 3 - (on ? state.visit.darts.length : 0);
      var way = p.open ? E.checkout(p.score, left, state.cfg.out) : null;
      var lv = p.lastVisit;
      return '<article class="card' + (on ? ' on' : '') + '"' + (on ? ' aria-current="true"' : '') + '><header><h2>' + flight(p.id) + esc(nameOf(p)) + (i === state.starter ? ' <em title="hat das Leg begonnen">●</em>' : '') + '</h2><div class="legs">' + legsText(p) + '</div></header>' +
        '<div class="left">' + p.score + '</div>' + trend(i) +
        '<div class="way">' + (way && (on || way.length < 4) ? way.map(function (d) { return '<b>' + E.dartLabel(d) + '</b>'; }).join('') : !p.open ? 'Doppel zum Reinkommen' : '&nbsp;') + '</div>' +
        '<footer><span><i class="lg">Average</i><i class="sm" aria-label="Average">Ø</i> <b>' + dec(E.avg(p.st.pts, p.st.darts)) + '</b></span><span>Letzte <b>' + (lv ? (lv.bust ? 'Bust' : lv.pts) : '–') + '</b></span><span>Pfeile <b>' + p.legDarts + '</b></span></footer></article>';
    }).join('');
  }
  var MARK = ['', '<path d="M6 26 26 6"/>', '<path d="M6 26 26 6M6 6l20 20"/>', '<path d="M9 23 23 9M9 9l14 14"/><circle cx="16" cy="16" r="13"/>'];
  function mark(n) { return '<svg class="mark m' + n + '" viewBox="0 0 32 32" role="img" aria-label="' + n + ' Treffer">' + MARK[n] + '</svg>'; }
  function cricketTable() {
    var ps = state.players, mid = ps.length === 2;
    function row(cells, label, tag) {
      var out = cells.map(function (c, i) { return '<' + tag + ' class="' + (i === state.turn ? 'on' : '') + '">' + c + '</' + tag + '>'; });
      out.splice(mid ? 1 : 0, 0, '<th class="num">' + label + '</th>');
      return '<tr>' + out.join('') + '</tr>';
    }
    return '<table class="cricket"><thead>' + row(ps.map(function (p) {
      return '<h2>' + flight(p.id) + esc(nameOf(p)) + '</h2><div class="left">' + p.score + '</div><div class="legs">' + legsText(p) + '<span>MPR <b>' + dec(E.avg(p.st.marks, p.st.darts), 2) + '</b></span></div>';
    }), '', 'th') + '</thead><tbody>' + E.CRICKET.map(function (n) {
      var shut = ps.every(function (p) { return p.marks[n] === 3; });
      return row(ps.map(function (p) { return mark(p.marks[n]); }), (n === 25 ? 'Bull' : n), 'td').replace('<tr', '<tr class="' + (shut ? 'shut' : '') + '"');
    }).join('') + '</tbody></table>';
  }
  function slots() {
    var d = state.visit.darts, h = '';
    if (state.cfg.game === 'x01' && db.settings.input === 'sum' && !d.length) {
      return '<div class="entry"><span>' + esc(nameOf(state.players[state.turn])) + ' wirft</span><output class="' + (ui.num ? '' : 'empty') + '">' + (ui.num || '0') + '</output></div>' +
        '<p class="msg" role="alert">' + esc(ui.msg) + '</p>';
    }
    for (var i = 0; i < 3; i++) h += '<b class="' + (d[i] ? 'hit' : i === d.length ? 'next' : '') + '">' + (d[i] ? E.dartLabel(d[i]) : '') + '</b>';
    return '<div class="darts"><span>' + esc(nameOf(state.players[state.turn])) + ' wirft</span>' + h + '</div>';
  }
  function x01Pad() {
    var mode = db.settings.input, mid = state.visit.darts.length > 0;
    if (mode === 'sum' && mid) mode = 'keys';
    var h = seg('input', mode, [['sum', 'Summe'], ['keys', 'Tasten'], ['board', 'Scheibe']], 'Eingabe');
    if (mode === 'board') return h + '<div class="boardpad">' + window.Board.svg(true, ui.hits) + '</div>' + btn('dart', 'M', 'Daneben', 'wide');
    if (mode === 'keys') {
      var nums = '';
      for (var n = 1; n <= 20; n++) nums += btn('num', n, (ui.mult === 'S' ? '' : ui.mult) + n);
      return h + seg('mult', ui.mult, [['S', 'Einfach'], ['D', 'Double'], ['T', 'Triple']], 'Feld') +
        '<div class="grid5">' + nums + '</div><div class="grid3">' + btn('dart', 'M', 'Daneben') + btn('dart', 'S25', '25') + btn('dart', 'D25', 'Bull') + '</div>';
    }
    var p = state.players[state.turn], canOut = p.open && E.checkout(p.score, 3, state.cfg.out);
    return h + '<div class="sumpad"><div class="quick">' + [26, 41, 45, 60, 81, 85, 100, 140, 180].map(function (q) { return btn('quick', q, q); }).join('') + '</div>' +
      '<div class="keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (k) { return btn('digit', k, k); }).join('') +
      btn('del', '', '⌫', '', ' aria-label="Ziffer löschen"') + btn('digit', 0, 0) + btn('ok', '', ui.num ? 'OK' : 'Kein Score', 'primary') + '</div></div>' +
      (canOut ? btn('quick', p.score, 'Rest ' + p.score + ' ausgemacht', 'wide finish') : btn('ok', 'bust', 'Überworfen', 'wide'));
  }
  function cricketPad() {
    return '<div class="grid3 cpad">' + E.CRICKET.map(function (n) {
      return n === 25 ? btn('dart', 'S25', '25') + btn('dart', 'D25', 'Bull') + btn('dart', 'M', 'Daneben')
        : ['S', 'D', 'T'].map(function (m) { return btn('dart', m + n, (m === 'S' ? '' : m) + n); }).join('');
    }).join('') + '</div>';
  }
  function confetti() {
    var h = '';
    for (var i = 0; i < 46; i++) {
      h += '<i style="left:' + (i * 37 % 100) + '%;background:' + FLIGHTS[i % 8] + ';animation-delay:' + (i * 53 % 90) / 100 + 's;animation-duration:' + (2 + i * 29 % 16 / 10) + 's"></i>';
    }
    return '<div class="confetti" aria-hidden="true">' + h + '</div>';
  }
  /* Direkter Vergleich zweier Spieler, Balken im Verhältnis der Werte */
  function duel(g, ps) {
    var a = ps[0].st, b = ps[1].st;
    function num(x) { var m = /[\d,]+/.exec(String(x)); return m ? parseFloat(m[0].replace(',', '.')) : 0; }
    return '<div class="duel"><div class="who"><b>' + esc(nameOf(ps[0])) + '</b><b>' + esc(nameOf(ps[1])) + '</b></div>' + statRows(g).map(function (r) {
      var x = r[1](a), y = r[1](b), n = num(x), m = num(y), less = r[0] === 'Bestes Leg' || r[0] === 'Pfeile', sum = n + m;
      var better = less ? 0 : n === m ? 0 : n > m ? 1 : 2;
      return '<div class="vs"><b class="' + (better === 1 ? 'up' : '') + '">' + x + '</b><span>' + r[0] + '</span><b class="' + (better === 2 ? 'up' : '') + '">' + y + '</b>' +
        (less || !sum ? '<div class="bar none"></div>' : '<div class="bar"><i class="' + (better === 1 ? 'up' : '') + '" style="width:' + 100 * n / sum + '%"></i><i class="' + (better === 2 ? 'up' : '') + '" style="width:' + 100 * m / sum + '%"></i></div>') + '</div>';
    }).join('') + '</div>';
  }
  function result() {
    var w = state.players[state.winner], c = state.cfg;
    var tally = state.players.map(function (p) { return c.sets > 1 ? p.sets : p.st.legs; }).join(' : ');
    return '<div class="page result"><div class="winner"><div class="art">' + window.Board.svg(false) + '</div>' + (ui.fx === 'win' ? confetti() : '') + '<span>' + (state.players.length > 1 ? 'Sieg für' : 'Geschafft') + '</span><h1>' + flight(w.id) + esc(nameOf(w)) + '</h1>' +
      (state.players.length > 1 ? '<div class="tally">' + tally + '</div>' : '') + '<p>' + esc(cfgText(c)) + '</p></div>' +
      '<div class="body">' + (state.players.length === 2 ? duel(c.game, state.players) : statTable(c.game, state.players.map(nameOf), state.players.map(function (p) { return p.st; }))) +
      '<div class="actions">' + btn('rematch', '', 'Revanche', 'primary big') + btn('finish', '', 'Fertig', 'big') + btn('undo', '', 'Letzte Eingabe zurücknehmen', 'link') + '</div></div></div>';
  }

  /* ---------- Statistik ---------- */
  function totals(id, g) {
    var t = E.emptyStats(), games = 0, wins = 0;
    db.history.forEach(function (m) {
      if (m.cfg.game !== g) return;
      m.cfg.players.forEach(function (p, i) {
        if (p.id !== id) return;
        t = E.mergeStats(t, m.stats[i]);
        if (m.cfg.players.length > 1) { games++; if (m.winner === i) wins++; }
      });
    });
    return { t: t, games: games, wins: wins };
  }
  function stats() {
    if (ui.detail) return detail();
    if (ui.player) return playerPage();
    var ps = db.players.filter(function (p) { return !p.hidden; });
    var rows = ps.map(function (p) { return { p: p, x: totals(p.id, 'x01'), c: totals(p.id, 'cricket') }; });
    rows.sort(function (a, b) { return E.avg(b.x.t.pts, b.x.t.darts) - E.avg(a.x.t.pts, a.x.t.darts); });
    return nav() + '<main class="page"><h1>Statistik</h1>' +
      (rows.length ? '<div class="scroll"><table class="stats rank"><thead><tr><th>Spieler</th><th>Average</th><th>Siege</th><th>Doppel</th><th>180er</th><th>Finish</th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><th>' + btn('player', r.p.id, esc(r.p.name), 'link') + '</th><td>' + (r.x.t.darts ? dec(E.avg(r.x.t.pts, r.x.t.darts)) : '–') + '</td><td>' + (r.x.wins + r.c.wins) + ' / ' + (r.x.games + r.c.games) +
          '</td><td>' + pct(r.x.t.coH, r.x.t.coA) + '</td><td>' + r.x.t.b180 + '</td><td>' + (r.x.t.hf || '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p>Noch keine Spieler angelegt.</p>') +
      '<h2>Letzte Spiele</h2>' + (db.history.length ? '<div class="matches">' + db.history.slice(-50).reverse().map(function (m) {
        var res = m.cfg.players.map(function (p, i) { return (i === m.winner ? '<b>' : '') + esc(nameOf(p)) + ' ' + (m.cfg.sets > 1 ? m.stats[i].sets : m.stats[i].legs) + (i === m.winner ? '</b>' : ''); }).join(' · ');
        return btn('detail', m.id, '<span>' + res + '</span><small>' + new Date(m.at).toLocaleDateString('de-DE') + ' · ' + esc(cfgText(m.cfg)) + '</small>');
      }).join('') + '</div>' : '<p>Fertige Spiele erscheinen hier.</p>') +
      '<h2>Daten sichern und übertragen</h2><p>Alles liegt nur auf diesem Gerät. So kommt es auf ein anderes: hier kopieren, dort einfügen. Gleiche Namen werden zusammengeführt.</p>' +
      '<div class="actions">' + btn('export', '', 'Daten kopieren') + btn('import', '', 'Daten einfügen') + '</div></main>';
  }
  function detail() {
    var m = db.history.filter(function (x) { return x.id === ui.detail; })[0];
    return nav() + '<main class="page">' + btn('back', '', '‹ Zurück', 'link') + '<h1>' + esc(m.cfg.players.map(nameOf).join(' gegen ')) + '</h1><p>' +
      new Date(m.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + esc(cfgText(m.cfg)) + '</p>' +
      statTable(m.cfg.game, m.cfg.players.map(nameOf), m.stats) + '<div class="actions">' + btn('delmatch', m.id, 'Spiel löschen', 'link') + '</div></main>';
  }
  function playerPage() {
    var p = byId(ui.player), x = totals(p.id, 'x01'), c = totals(p.id, 'cricket');
    return nav() + '<main class="page">' + btn('back', '', '‹ Zurück', 'link') + '<h1>' + esc(p.name) + '</h1><p>' + (x.wins + c.wins) + ' Siege in ' + (x.games + c.games) + ' Spielen</p>' +
      '<h2>X01</h2>' + statTable('x01', [''], [x.t]) + '<h2>Cricket</h2>' + statTable('cricket', [''], [c.t]) +
      '<form class="rename add"><input id="rename" name="n" maxlength="20" value="' + esc(p.name) + '" aria-label="Name"><button>Umbenennen</button></form>' +
      '<div class="actions">' + btn('hide', p.id, 'Spieler entfernen', 'link') + '</div></main>';
  }

  /* ---------- Dialog ---------- */
  function modal() {
    var m = ui.modal;
    if (!m) return '';
    return '<div class="veil"><div class="dialog" role="dialog" aria-modal="true" aria-label="' + esc(m.title) + '"><h2>' + esc(m.title) + '</h2>' + (m.text ? '<p>' + esc(m.text) + '</p>' : '') + (m.html || '') +
      '<div class="' + (m.row ? 'choices' : 'stack') + '">' + m.buttons.map(function (b, i) { return btn('m', i, esc(b[0]), b[2] || ''); }).join('') + '</div></div></div>';
  }
  function ask(title, buttons, more) { ui.modal = Object.assign({ title: title, buttons: buttons }, more); }

  /* Restpunkte so groß wie möglich: man liest sie aus gut zwei Metern Entfernung */
  function fit() {
    var box = el.querySelectorAll('.card .left'), size = 999;
    [].forEach.call(box, function (b) { size = Math.min(size, b.clientHeight / 0.8, b.clientWidth / 1.42); });
    if (box.length) box[0].parentNode.parentNode.style.setProperty('--fit', Math.floor(size) + 'px');
    var on = el.querySelector('.card.on'), list = on && on.parentNode;
    if (list && list.scrollHeight > list.clientHeight + 4) list.scrollTop = on.offsetTop - (list.clientHeight - on.clientHeight) / 2;
  }
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  /* Zählt den Rest sichtbar herunter */
  function countDown(i, from, to) {
    var t0 = 0, id = ++roll;
    if (calm.matches || from === to || !window.requestAnimationFrame) return;
    function put(n) { var c = el.querySelectorAll('.card .left')[i]; if (c) c.textContent = n; }
    put(from);
    requestAnimationFrame(function step(t) {
      if (id !== roll) return;
      t0 = t0 || t;
      var k = Math.min(1, (t - t0) / 450);
      put(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    });
  }

  function render() {
    roll++;
    var f = document.activeElement, key = f && f.dataset && f.dataset.a ? '[data-a="' + f.dataset.a + '"][data-v="' + f.dataset.v + '"]' : null;
    el.innerHTML = (ui.view === 'game' && state ? game() : ui.view === 'stats' ? stats() : home()) + modal();
    fit();
    ui.fx = null;
    if (ui.roll) { countDown(ui.roll[0], ui.roll[1], ui.roll[2]); ui.roll = null; }
    var next = ui.modal ? el.querySelector('.dialog button, .dialog textarea') : key && el.querySelector(key);
    if (next) next.focus({ preventScroll: true });
  }

  /* ---------- Spielzüge ---------- */
  function say(t) {
    if (!db.settings.voice || !window.speechSynthesis) return;
    var u = new SpeechSynthesisUtterance(t);
    u.lang = 'de-DE';
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  }
  function toast(t) {
    ui.toast = t; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast = null; var n = el.querySelector('.toast'); if (n) n.remove(); }, 4500);
  }
  function play(ev) {
    var next, who = state.turn, before = state.players[who].score, wasLeg = state.legNo;
    try { next = E.replay(db.current.cfg, db.current.events.concat(ev)); } catch (e) { ui.msg = e.message; return; }
    db.current.events.push(ev); state = next; ui.fx = null;
    if (state.cfg.game === 'x01' && state.legNo === wasLeg) ui.roll = [who, before, state.players[who].score]; ui.num = ''; ui.msg = ''; ui.mult = 'S'; ui.toast = null;
    var l = state.last;
    if (l) {
      ui.hits = [];
      who = nameOf(state.players[l.player]);
      var x01 = state.cfg.game === 'x01';
      if (l.match) { ui.fx = 'win'; say('Spiel für ' + who); }
      else if (l.leg) {
        toast((l.set && state.cfg.sets > 1 ? 'Satz' : 'Leg') + ' für ' + who + ' mit ' + l.darts + ' Pfeilen' + (x01 ? ', Finish ' + l.from : ''));
        say('Leg für ' + who);
      } else if (l.bust) { toast(who + ' hat überworfen'); say('Überworfen'); }
      else if (x01) {
        if (l.pts === 180) { ui.fx = '180'; toast('180 für ' + who); }
        var p = state.players[state.turn];
        say(l.pts + (p.open && E.checkout(p.score, 3, state.cfg.out) ? '. ' + nameOf(p) + ', Rest ' + p.score : ''));
      }
    }
    save();
  }
  function submitSum(total) {
    var c = E.checkSum(state, total), p = state.players[state.turn];
    if (c.error) { ui.msg = c.error; ui.num = ''; return; }
    var dbl = db.settings.askDoubles && state.cfg.out === 'double';
    if (c.win) {
      var used = [], names = ['', '1. Pfeil', '2. Pfeil', '3. Pfeil'];
      for (var u = c.minDarts; u <= 3; u++) used.push(u);
      var step2 = function (u) {
        var max = u - c.minDarts + 1;
        if (!dbl || max < 2) return play('#' + total + '/' + u + '/1');
        ask('Wie viele Pfeile gingen aufs Doppel?', [1, 2, 3].slice(0, max).map(function (k) { return [String(k), function () { play('#' + total + '/' + u + '/' + k); }]; }), { row: true });
      };
      if (used.length === 1) return step2(3);
      return ask('Mit welchem Pfeil war Schluss?', used.map(function (u) { return [names[u], function () { step2(u); }]; }), { row: true });
    }
    var max = c.bust ? (p.open ? E.maxDoubleDarts(p.score) : 0) : c.maxDbl;
    if (dbl && max) {
      return ask('Wie viele Pfeile gingen aufs Doppel?', [0, 1, 2, 3].slice(0, max + 1).map(function (k) {
        return [String(k), function () { play('#' + total + '/3/' + k); }];
      }), { row: true, text: 'Für die Doppelquote. Im Menü abschaltbar.' });
    }
    play('#' + total);
  }
  function begin(cfg) {
    db.current = { id: S.uid(), at: Date.now(), cfg: cfg, events: [] };
    state = E.replay(cfg, []);
    ui.view = 'game'; ui.num = ''; ui.msg = ''; ui.toast = null; ui.hits = []; save(); wake();
  }
  function archive() {
    var c = db.current;
    db.history.push({ id: c.id, at: c.at, cfg: c.cfg, events: c.events, winner: state.winner, stats: state.players.map(function (p) { return p.st; }) });
    db.current = null; save();
  }
  function wake() {
    if (navigator.wakeLock && ui.view === 'game' && !document.hidden) {
      navigator.wakeLock.request('screen').then(function (l) { if (lock) lock.release(); lock = l; }, function () {});
    }
  }
  function home_() { ui.view = 'home'; state = null; if (lock) { lock.release(); lock = null; } }
  function cancel() { return ['Abbrechen', function () {}, 'link']; }

  var act = {
    view: function (v) { ui.view = v; ui.detail = ui.player = null; window.scrollTo(0, 0); },
    pick: function (id) { var i = db.picked.indexOf(id); if (i >= 0) db.picked.splice(i, 1); else if (db.picked.length < 8) db.picked.push(id); save(); },
    rotate: function () { db.picked.push(db.picked.shift()); save(); },
    shuffle: function () {
      for (var i = db.picked.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = db.picked[i]; db.picked[i] = db.picked[j]; db.picked[j] = t; }
      save();
    },
    mode: function (v) { if (v === 'cricket') db.setup.game = v; else { db.setup.game = 'x01'; db.setup.start = +v; } save(); },
    out: function (v) { db.setup.out = v; save(); }, in: function (v) { db.setup.in = v; save(); }, variant: function (v) { db.setup.variant = v; save(); },
    inc: function (k) { db.setup[k]++; save(); }, dec: function (k) { db.setup[k]--; save(); },
    start: function () {
      var c = db.setup, cfg = { game: c.game, legs: c.legs, sets: c.sets, players: db.picked.map(function (id) { return { id: id, name: byId(id).name }; }) };
      if (c.game === 'x01') { cfg.start = c.start; cfg.in = c.in; cfg.out = c.out; } else cfg.variant = c.variant;
      if (db.current) return ask('Laufendes Spiel verwerfen?', [['Verwerfen und neu starten', function () { begin(cfg); }, 'primary'], cancel()], { text: 'Es fließt dann nicht in die Statistik ein.' });
      begin(cfg);
    },
    resume: function () { state = E.replay(db.current.cfg, db.current.events); ui.view = 'game'; wake(); },
    undo: function () {
      if (ui.num) { ui.num = ''; return; }
      if (!db.current.events.length) return;
      db.current.events.pop(); state = E.replay(db.current.cfg, db.current.events); ui.hits.pop(); ui.msg = ''; ui.toast = null; save();
    },
    menu: function () {
      ask('Menü', [
        ['Weiterspielen', function () {}, 'primary'],
        ['Statistik zu diesem Spiel', function () {
          ask('Zwischenstand', [['Schließen', function () {}]], { html: statTable(state.cfg.game, state.players.map(nameOf), state.players.map(function (p) { return p.st; })) });
        }],
        ['Ansage: ' + (db.settings.voice ? 'an' : 'aus'), function () { db.settings.voice = !db.settings.voice; save(); say('Ansage an'); act.menu(); }],
        ['Pfeile auf Doppel abfragen: ' + (db.settings.askDoubles ? 'an' : 'aus'), function () { db.settings.askDoubles = !db.settings.askDoubles; save(); act.menu(); }],
        ['Zur Startseite, Spiel bleibt gespeichert', home_],
        ['Spiel abbrechen', function () {
          ask('Spiel wirklich abbrechen?', [['Abbrechen und löschen', function () { db.current = null; save(); home_(); }, 'primary'], ['Weiterspielen', function () {}]], { text: 'Es fließt dann nicht in die Statistik ein.' });
        }, 'link']]);
    },
    input: function (v) {
      if (v === 'sum' && state.visit.darts.length) { toast('Summe geht wieder ab der nächsten Aufnahme'); }
      db.settings.input = v; ui.num = ''; ui.msg = ''; save();
    },
    mult: function (v) { ui.mult = v; },
    num: function (v) { play(ui.mult + v); },
    dart: function (v) { play(v); },
    digit: function (v) { ui.msg = ''; var n = (ui.num + v).replace(/^0+(?=\d)/, ''); if (n.length <= 3) ui.num = n; },
    del: function () { ui.num = ui.num.slice(0, -1); },
    quick: function (v) { ui.msg = ''; submitSum(+v); },
    ok: function (v) { submitSum(v === 'bust' ? 0 : +ui.num || 0); },
    rematch: function () {
      var c = Object.assign({}, state.cfg, { players: state.cfg.players.slice(1).concat(state.cfg.players[0]) });
      archive(); begin(c);
    },
    finish: function () { archive(); home_(); },
    detail: function (v) { ui.detail = v; window.scrollTo(0, 0); }, player: function (v) { ui.player = v; window.scrollTo(0, 0); },
    back: function () { ui.detail = ui.player = null; },
    delmatch: function (id) {
      ask('Spiel löschen?', [['Löschen', function () { db.history = db.history.filter(function (m) { return m.id !== id; }); ui.detail = null; save(); }, 'primary'], cancel()], { text: 'Es verschwindet auch aus der Statistik.' });
    },
    hide: function (id) {
      ask('Spieler entfernen?', [['Entfernen', function () { byId(id).hidden = true; db.picked = db.picked.filter(function (x) { return x !== id; }); ui.player = null; save(); }, 'primary'], cancel()],
        { text: 'Alte Spiele bleiben erhalten. Wer den Namen wieder einträgt, bekommt seine Statistik zurück.' });
    },
    export: function () {
      ask('Daten kopieren', [['Kopieren', function () {
        var t = el.querySelector('textarea'); t.select();
        var done = function () { ask('Kopiert', [['OK', function () {}]]); render(); };
        var old = function () { if (document.execCommand('copy')) done(); };
        ui.keep = true;
        if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(done, old); else old();
      }, 'primary'], ['Schließen', function () {}, 'link']], { html: '<textarea id="data" readonly aria-label="Daten">' + esc(S.exportText(db)) + '</textarea>' });
    },
    import: function () {
      ask('Daten einfügen', [['Übernehmen', function () {
        var players = db.players, history = db.history;
        try {
          var n = S.importText(db, el.querySelector('textarea').value.trim());
          if (!S.save(db)) {
            db.players = players; db.history = history; save();
            return ask('Zu wenig Speicherplatz', [['OK', function () {}]], { text: 'Die Sicherung passt nicht auf dieses Gerät. Deine bisherigen Daten sind unverändert.' });
          }
          saveFailed = false;
          ask(n + (n === 1 ? ' Spiel' : ' Spiele') + ' übernommen', [['OK', function () {}]]);
        } catch (e) { ask('Das hat nicht geklappt', [['Nochmal', act.import], cancel()], { text: 'Der Text ist keine vollständige Sicherung aus dieser App.' }); }
      }, 'primary'], cancel()], { html: '<textarea id="data" aria-label="Daten" placeholder="Hier einfügen"></textarea>' });
    },
    m: function (i) {
      var f = ui.modal.buttons[+i][1], was = ui.modal;
      ui.modal = null; f();
      if (ui.keep) { ui.keep = false; if (!ui.modal) ui.modal = was; }
    }
  };

  el.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    var svg = b.ownerSVGElement;
    if (svg && svg.getScreenCTM) {
      var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      p = p.matrixTransform(svg.getScreenCTM().inverse());
      ui.hits = ui.hits.slice(0, state.visit.darts.length).concat({ x: p.x.toFixed(1), y: p.y.toFixed(1) });
    }
    act[b.dataset.a](b.dataset.v); render();
  });
  el.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = S.cleanName(e.target.n.value);
    if (!name) return;
    var hit = db.players.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })[0];
    if (e.target.classList.contains('rename')) {
      if (hit && hit.id !== ui.player) ask('Den Namen gibt es schon', [['OK', function () {}]]);
      else byId(ui.player).name = name;
      save(); return render();
    }
    if (!hit) { hit = { id: S.uid(), name: name }; db.players.push(hit); }
    hit.hidden = false;
    if (db.picked.indexOf(hit.id) < 0 && db.picked.length < 8) db.picked.push(hit.id);
    save(); render();
    document.getElementById('newname').focus();
  });
  document.addEventListener('keydown', function (e) {
    if (ui.view !== 'game' || !state || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (ui.modal) {
      var hit = /^\d$/.test(e.key) && ui.modal.row ? ui.modal.buttons.map(function (b) { return parseInt(b[0], 10); }).indexOf(+e.key) : -1;
      if (hit >= 0) { act.m(hit); render(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { act.undo(); e.preventDefault(); return render(); }
    if (e.ctrlKey || e.metaKey || e.altKey || state.winner >= 0 || state.cfg.game !== 'x01' || db.settings.input !== 'sum' || state.visit.darts.length) return;
    if (/^\d$/.test(e.key)) act.digit(e.key);
    else if (e.key === 'Backspace') act.del();
    else if (e.key === 'Enter' && ui.num) act.ok();
    else return;
    e.preventDefault(); render();
  });
  document.addEventListener('visibilitychange', wake);

  if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel=manifest]')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  save();
  if (db.current && db.current.events.length) act.resume();
  render();
})();
