/* Oberfläche. Zeichnet bei jeder Aktion den aktuellen Bildschirm neu. */
(function () {
  'use strict';
  var E = window.Engine, S = window.Store, N = window.Net, A = window.Account, R = window.Round, B = window.Bot, P = window.Practice, V = window.Evening, Sound = window.Voice.player(window.VOICE_PACK), root = document.documentElement, el = document.getElementById('app'), bg = document.getElementById('bg');
  var db = S.load(), saveFailed = false;
  var ui = { view: 'home', num: '', mult: 'S', msg: '', modal: null, detail: null, player: null, range: 'all', rules: false, toast: null, hits: [], fx: null, quips: {} };
  var state = null, drill = null, room = null, toastTimer = 0, lock = null, roll = 0;
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };

  /* Ältere Geräte (vor Safari 16) bekommen dieselbe Oberfläche ohne Weichzeichner */
  if (!(window.CSS && CSS.supports && CSS.supports('container-type', 'inline-size'))) root.classList.add('lite');
  /* Einfache Android-Handys ebenso, dort ruckelt der Weichzeichner */
  if (/Android/.test(navigator.userAgent) && navigator.deviceMemory <= 4) root.classList.add('lite');

  /* ---------- Hilfen ---------- */
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function dec(n, k) { return n.toFixed(k === undefined ? 1 : k).replace('.', ','); }
  function btn(a, v, label, cls, extra) {
    return '<button type="button" data-a="' + a + '" data-v="' + esc(v) + '" class="' + (cls || '') + '"' + (extra || '') + '>' + label + '</button>';
  }
  var ICONS = {
    play: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
    stats: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
    settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
    undo: '<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', minus: '<path d="M5 12h14"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
    cross: '<path d="M6 6l12 12M18 6 6 18"/>',
    del: '<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/>',
    shuffle: '<path d="M3 7h4l9 10h5M3 17h4l3-3.300M13 10.300 16 7h5M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    rotate: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>',
    bot: '<rect x="4.500" y="8" width="15" height="11" rx="3.500"/><path d="M12 8V4.500M9 13v1.500M15 13v1.500"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.500 6 3.500 9S15 18 12 21c-3-3-3.500-6-3.500-9S9 6 12 3"/>',
    share: '<path d="M12 15V3.500M7.500 7.500 12 3l4.500 4.500M6 11.500H5V21h14v-9.500h-1"/>', down: '<path d="M5 9l7 7 7-7"/>',
    trophy: '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3.500c0 3 1.500 5 4 5M17 6h3.500c0 3-1.500 5-4 5M12 15v4M8 20h8"/>'
  };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>'; }

  /* Segmentschalter. Der Schieber gleitet beim Neuzeichnen von der alten zur neuen Stelle. */
  function seg(a, value, options, label) {
    var at = -1, h = options.map(function (o, i) {
      var on = String(o[0]) === String(value);
      if (on) at = i;
      return btn(a, o[0], esc(o[1]), on ? 'on' : '', ' aria-pressed="' + on + '"');
    }).join('');
    return '<div class="seg" data-seg="' + a + '" data-at="' + at + '" role="group" aria-label="' + esc(label) + '">' +
      (at < 0 ? '' : '<i class="thumb" style="width:calc((100% - 6px)/' + options.length + ');left:calc(3px + (100% - 6px)/' + options.length + '*' + at + ')"></i>') + h + '</div>';
  }
  function save() { saveFailed = !S.save(db); }
  function isBot(id) { return !!B.levelOf(id); }
  /* Zusammengeführte Spieler führen immer zu dem, für den sie zählen */
  function byId(id) { return isBot(id) ? B.find(id) : S.rootOf(db.players, id); }
  function visible() { return db.players.filter(function (p) { return !p.hidden && !p.into; }); }
  function nameOf(p) { var x = byId(p.id); return x ? x.name : p.name; }

  /* Jeder Spieler hat eine feste Farbe: hell für Flächen, dunkel für den Verlauf */
  var COLORS = [['10,125,255', '0,74,200'], ['255,55,95', '196,12,60'], ['32,166,84', '8,108,52'], ['255,122,20', '196,72,0'],
    ['168,80,240', '110,32,186'], ['14,154,178', '4,96,120'], ['104,98,245', '62,52,200'], ['196,142,0', '136,92,0']];
  /* Computergegner tragen gedecktere Farben als die Menschen */
  var BOT_COLORS = [['122,134,92', '72,84,48'], ['150,108,84', '96,62,42'], ['112,116,136', '62,66,84'], ['150,92,116', '98,48,70'], ['84,128,134', '40,78,86'], ['142,122,72', '90,72,30'], ['112,100,152', '66,54,104']];
  function colorOf(id) {
    if (id === 'bot') return ['112,116,136', '62,66,84'];
    if (isBot(id)) return BOT_COLORS[B.FUN.concat(B.TOP).map(function (b) { return b.id; }).indexOf(id) % BOT_COLORS.length];
    id = S.rootId(db.players, id);
    function at(ps) { return ps.map(function (p) { return p.id; }).indexOf(id); }
    var i = at(db.players.filter(function (p) { return !p.into; })), guests = state ? state.players : ui.lobby ? ui.lobby.players : room && room.players ? room.players() : [];
    return COLORS[(i >= 0 ? i : db.players.length + Math.max(0, at(guests))) % COLORS.length];
  }
  function tint(id) { var c = colorOf(id); return '--a:' + c[0] + ';--b:' + c[1]; }
  function initials(name) {
    var w = name.split(' ');
    return Array.from(w[0])[0].toUpperCase() + (w[1] ? Array.from(w[w.length - 1])[0].toUpperCase() : '');
  }
  function avatar(p) { return '<span class="avatar" style="' + tint(p.id) + '" aria-hidden="true">' + (p.id === 'bot' ? ic('bot') : esc(initials(nameOf(p)))) + '</span>'; }

  function cfgText(c) {
    var t = c.game === 'x01'
      ? c.start + ' ' + { double: 'Double Out', master: 'Master Out', single: 'Single Out' }[c.out] + (c.in === 'double' ? ', Double In' : '')
      : c.variant === 'cutthroat' ? 'Cricket Cut-Throat' : 'Cricket';
    if (c.sets > 1) return t + ', bis ' + c.sets + ' Sätze à ' + c.legs + (c.legs > 1 ? ' Legs' : ' Leg');
    return t + ', bis ' + c.legs + (c.legs > 1 ? ' Legs' : ' Leg');
  }
  function pct(h, a) { return a ? dec(100 * h / a, 0) + ' %' : '–'; }
  function statRows(game) {
    if (game === 'cricket') return [
      ['Marks pro Aufnahme', function (t) { return dec(E.avg(t.marks, t.darts), 2); }],
      ['Legs gewonnen', function (t) { return t.legs; }],
      ['Pfeile', function (t) { return t.darts; }]];
    return [
      ['Average', function (t) { return dec(E.avg(t.pts, t.darts), 2); }],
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
  function statTable(game, ps, stats) {
    return '<div class="list scroll"><table class="stats"><thead><tr><th></th>' + ps.map(function (p) { return '<th>' + esc(nameOf(p)) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + statRows(game).map(function (r) {
        return '<tr><th>' + r[0] + '</th>' + stats.map(function (t) { return '<td>' + r[1](t) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  /* Direkter Vergleich zweier Spieler, Balken im Verhältnis der Werte */
  function duel(g, ps, stats) {
    function num(x) { var m = /[\d,]+/.exec(String(x)); return m ? parseFloat(m[0].replace(',', '.')) : 0; }
    return '<div class="list duel"><div class="who">' + avatar(ps[0]) + '<b>' + esc(nameOf(ps[0])) + '</b><b>' + esc(nameOf(ps[1])) + '</b>' + avatar(ps[1]) + '</div><div class="cols">' + statRows(g).map(function (r) {
      var x = r[1](stats[0]), y = r[1](stats[1]), n = num(x), m = num(y), sum = n + m, plain = r[0] === 'Bestes Leg' || r[0] === 'Pfeile' || !sum;
      return '<div class="vs"><b>' + x + '</b><span>' + r[0] + '</span><b>' + y + '</b>' + (plain ? '' : '<div class="bar"><i style="' + tint(ps[0].id) + ';width:' + 100 * n / sum + '%"></i><i style="' + tint(ps[1].id) + ';width:' + 100 * m / sum + '%"></i></div>') + '</div>';
    }).join('') + '</div></div>';
  }
  function compare(g, ps, stats) { return ps.length === 2 ? duel(g, ps, stats) : statTable(g, ps, stats); }

  /* ---------- Startseite ---------- */
  function tabs() {
    var at = { online: 'home', tour: 'home', round: 'settings', privacy: 'settings' }[ui.view] || ui.view;
    return '<nav class="tabs glass">' + [['home', 'play', 'Spielen'], ['practice', 'aim', 'Practice'], ['stats', 'stats', 'Statistik'], ['settings', 'settings', 'Einstellungen']].map(function (t) {
      return btn('view', t[0], ic(t[1]) + '<span>' + t[2] + '</span>', at === t[0] ? 'on' : '', at === t[0] ? ' aria-current="page"' : '');
    }).join('') + '</nav>';
  }
  function cell(label, control, cls) { return '<div class="cell ' + (cls || '') + '"><span>' + label + '</span>' + control + '</div>'; }
  function stepper(k, v) {
    return '<div class="step"><b>' + v + '</b><div>' + btn('dec', k, ic('minus'), '', ' aria-label="' + (k === 'legs' ? 'Legs' : 'Sätze') + ' weniger"' + (v <= 1 ? ' disabled' : '')) +
      btn('inc', k, ic('plus'), '', ' aria-label="' + (k === 'legs' ? 'Legs' : 'Sätze') + ' mehr"' + (v >= 15 ? ' disabled' : '')) + '</div></div>';
  }
  function people() {
    return '<div class="people">' + visible().map(function (p) {
      var i = db.picked.indexOf(p.id);
      return btn('pick', p.id, avatar(p) + (i >= 0 ? '<i>' + (i + 1) + '</i>' : '') + '<span>' + esc(p.name) + '</span>', 'person' + (i >= 0 ? ' on' : ''), ' style="' + tint(p.id) + '" aria-pressed="' + (i >= 0) + '"');
    }).join('') + btn('add', '', '<span class="avatar">' + ic('plus') + '</span><span>Neu</span>', 'person new', ' aria-label="Spieler hinzufügen"') + '</div>';
  }
  function order(n) {
    return n > 1 ? '<div class="chips">' + btn('shuffle', '', ic('shuffle') + 'Auslosen') + btn('rotate', '', ic('rotate') + 'Reihenfolge drehen') + '</div>' : '';
  }
  /* Legs ändert man oft, den Rest fast nie: Der steht zusammengefasst in einer Zeile und klappt auf */
  function rules() {
    var c = db.setup, x01 = c.game === 'x01', open = ui.rules;
    var short = (x01 ? { double: 'Double Out', master: 'Master Out', single: 'Single Out' }[c.out] + (c.in === 'double' ? ', Double In' : '') : c.variant === 'cutthroat' ? 'Cut-Throat' : 'Standard') + (c.sets > 1 ? ', ' + c.sets + ' Sätze' : '');
    return '<div class="modes">' + [[301, '301'], [501, '501'], [701, '701'], ['cricket', 'Cricket']].map(function (m) {
        var on = String(m[0]) === String(c.game === 'cricket' ? 'cricket' : c.start);
        return btn('mode', m[0], m[1], 'glass' + (on ? ' on' : ''), ' aria-pressed="' + on + '"');
      }).join('') + '</div><div class="list">' + cell(c.sets > 1 ? 'Legs zum Satz' : 'Legs zum Sieg', stepper('legs', c.legs)) +
      btn('rules', '', '<span>Regeln</span><small>' + short + '</small>' + ic('down'), 'cell fold' + (open ? ' open' : ''), ' aria-expanded="' + open + '"') +
      (!open ? '' : (x01
        ? cell('Ende', seg('out', c.out, [['double', 'Double'], ['master', 'Master'], ['single', 'Single']], 'Ende')) +
          cell('Anfang', seg('in', c.in, [['single', 'Straight'], ['double', 'Double']], 'Anfang'))
        : cell('Regel', seg('variant', c.variant, [['standard', 'Standard'], ['cutthroat', 'Cut-Throat']], 'Regel'))) +
      cell('Sätze zum Sieg', stepper('sets', c.sets))) + '</div>';
  }
  /* Kurzer Stand des laufenden Dartabends, führt zum Abendfazit */
  function tonight() {
    var l = V.games(db.history);
    if (l.length < 2 || V.night(l[0].at) !== V.night(Date.now())) return '';
    var x = evening(l), lead = x.lead;
    return btn('tonight', '', '<span class="avatars">' + lead.slice(0, 3).map(avatar).join('') + '</span><span class="txt"><b>Dartabend heute</b><small>' + l.length + ' Spiele, ' +
      (lead.length > 1 ? 'Gleichstand an der Spitze' : esc(nameOf(lead[0])) + ' führt mit ' + wins(lead[0].w)) + '</small></span>' + ic('next'), 'resume glass');
  }
  function home() {
    var cur = db.current, n = db.picked.length, first = !visible().length && !cur;
    if (first) return '<main class="page home"><div class="hero">' + window.Board.svg(false) + '</div><div class="setup"><h1>Willkommen beim Dartabend</h1><p class="lead">Die App zählt mit, rechnet den Finishweg aus und merkt sich, wer der Beste ist. Trag dich und deine Freunde ein, dann geht es los.</p><div class="small-board">' + window.Board.svg(false) + '</div><div class="first">' + btn('add', '', 'Spieler hinzufügen', 'primary big') + '</div>' + R.home() + '</div></main>' + tabs();
    return '<main class="page home"><div class="hero">' + window.Board.svg(false) + '</div><div class="setup"><h1>Neues Spiel</h1><div class="chips extra">' + btn('tour', '', ic('trophy') + (db.tour ? 'Turnier fortsetzen' : 'Turnier'), 'glass', ' aria-label="' + (db.tour ? 'Turnier fortsetzen' : 'Turnier, jeder gegen jeden') + '"') +
      (N.available() ? btn('view', 'online', ic('globe') + 'Online', 'glass', ' aria-label="Online gegen Freunde"') : '') + '</div>' +
      (cur ? btn('resume', '', '<span class="avatars">' + cur.cfg.players.slice(0, 4).map(avatar).join('') + '</span><span class="txt"><b>Weiterspielen</b><small>' + esc(cur.cfg.players.map(nameOf).join(' gegen ')) + '</small></span>' + ic('next'), 'resume glass') : tonight()) +
      R.home() + '<h2>Spieler</h2>' + people() + order(n) +
      '<h2>Spiel</h2>' + rules() +
      '<div class="go">' + btn('start', '', n ? 'Spiel starten' : 'Erst Spieler auswählen', 'primary big', n ? '' : ' disabled') + '</div>' +
      (saveFailed ? '<p class="warn">Dieser Browser speichert nichts. Nach dem Schließen sind Namen und Statistik weg.</p>' : '') + '</div></main>' + tabs();
  }

  /* ---------- Practice: Dartbots und Trainingsspiele ---------- */
  function drillText(c) {
    if (c.kind === 'clock') return 'Around the Clock' + { any: '', D: ', nur Double', T: ', nur Triple' }[c.field] + (c.bull ? '' : ', ohne Bull');
    return 'Hit the Target, ' + { easy: 'leicht', mixed: 'mittel', hard: 'schwer' }[c.level];
  }
  function drillCfg() {
    var t = db.practice, ps = myPlayers();
    return t.kind === 'clock' ? { kind: t.kind, field: t.field, bull: t.bull, players: ps } : { kind: t.kind, level: t.level, targets: P.draw(t.level, t.rounds), players: ps };
  }
  /* Bestwert eines Spielers, zusammengeführte zählen mit. skip: Kennung eines Trainings, das nicht mitzählt */
  function drillBest(key, id, skip) {
    var r = { n: 0, v: 0 };
    db.practice.log.forEach(function (l) {
      if (l.k !== key || l.id === skip || S.rootId(db.players, l.p) !== S.rootId(db.players, id)) return;
      if (!r.n++ || P.better(key, l.v, r.v)) r.v = l.v;
    });
    return r;
  }
  function drillValue(key, v) { return v + (key.indexOf('clock') === 0 ? (v === 1 ? ' Pfeil' : ' Pfeile') : v === 1 ? ' Punkt' : ' Punkte'); }
  function drillBoard(key) {
    var rows = visible().map(function (p) { return { p: p, b: drillBest(key, p.id) }; }).filter(function (r) { return r.b.n; });
    rows.sort(function (a, b) { return P.better(key, a.b.v, b.b.v) ? -1 : P.better(key, b.b.v, a.b.v) ? 1 : 0; });
    return rows.length ? '<h2>Bestwerte</h2><div class="list">' + rows.map(function (r) {
      return '<div class="cell">' + avatar(r.p) + '<span class="txt pad-l"><b>' + esc(r.p.name) + '</b><small>' + r.b.n + (r.b.n === 1 ? ' Training' : ' Trainings') + '</small></span><b class="score">' + drillValue(key, r.b.v) + '</b></div>';
    }).join('') + '</div>' : '';
  }
  function practice() {
    var t = db.practice, n = db.picked.length, all = n + t.bots.length, cur = t.current, h, go;
    if (t.kind === 'bots') {
      h = '<h2>Dartbots</h2><div class="people">' + t.bots.map(byId).map(function (b) {
          return btn('drop', b.id, avatar(b) + '<span>' + esc(b.name) + '</span>', 'person on', ' style="' + tint(b.id) + '" aria-label="' + esc(b.name) + ' abwählen"');
        }).join('') + btn('bots', '', avatar({ id: 'bot', name: '' }) + '<span>Auswählen</span>', 'person new bot', ' aria-label="Dartbots auswählen"') + '</div>' +
        '<h2>Spiel</h2>' + rules() + (n && t.bots.length ? '<div class="list">' + cell('Es beginnt', seg('first', t.first, [['me', n > 1 ? 'Ihr' : 'Du'], ['bot', 'Dartbot']], 'Es beginnt')) + '</div>' : '');
      go = all < 2 ? 'Erst Spieler auswählen' : all > 8 ? 'Höchstens 8 zusammen' : '';
      h += '<div class="go">' + (t.bots.length ? btn('botstart', '', go || 'Spiel starten', 'primary big', go ? ' disabled' : '') : btn('bots', 'go', 'Dartbot auswählen', 'primary big')) + '</div>';
    } else {
      var clock = t.kind === 'clock';
      h = '<h2>' + (clock ? 'Around the Clock' : 'Hit the Target') + '</h2><p class="foot">' + (clock
          ? 'Triff erst die 1, dann die 2 und so weiter bis zur 20. ' + (n > 1 ? 'Wer zuerst durch ist, gewinnt.' : 'Je weniger Pfeile du brauchst, desto besser.')
          : 'Die App gibt zufällige Felder vor. Für jedes hast du drei Pfeile: Triffst du mit dem ersten, gibt es 3 Punkte, mit dem zweiten 2, mit dem dritten 1.') + '</p><div class="list">' +
        (clock ? cell('Was zählt', seg('field', t.field, [['any', 'Alles'], ['D', 'Double'], ['T', 'Triple']], 'Was zählt')) +
            btn('bull', '', '<span>Zum Schluss Bull</span><i class="switch"></i>', 'cell' + (t.bull ? ' yes' : ''), ' role="switch" aria-checked="' + t.bull + '"')
          : cell('Stufe', seg('level', t.level, [['easy', 'Leicht'], ['mixed', 'Mittel'], ['hard', 'Schwer']], 'Stufe')) + cell('Felder', seg('rounds', t.rounds, [[10, '10'], [20, '20']], 'Felder'))) + '</div>' +
        (clock ? '' : '<p class="foot">' + { easy: 'Leicht: Gesucht ist nur die Zahl, jeder Teil davon zählt.', mixed: 'Mittel: Zur Hälfte ganze Zahlen, dazu Double, Triple und Bull.', hard: 'Schwer: Nur Double, Triple und Bull.' }[t.level] + '</p>') +
        '<div class="go">' + btn('drillstart', '', n ? 'Training starten' : 'Erst Spieler auswählen', 'primary big', n ? '' : ' disabled') + '</div>' +
        drillBoard(P.key(t)) + '<p class="foot">Trainings zählen nicht für Average und Rangliste.</p>';
    }
    return '<main class="page home"><div class="hero">' + window.Board.svg(false) + '</div><div class="setup"><h1>Practice</h1>' +
      (cur ? btn('drillresume', '', '<span class="avatars">' + cur.cfg.players.slice(0, 4).map(avatar).join('') + '</span><span class="txt"><b>Weitertrainieren</b><small>' + esc(drillText(cur.cfg)) + '</small></span>' + ic('next'), 'resume glass') : '') +
      '<div class="modes kinds">' + [['bots', 'Dartbots'], ['clock', 'Around the Clock'], ['target', 'Hit the Target']].map(function (k) {
        return btn('kind', k[0], k[1], 'glass' + (t.kind === k[0] ? ' on' : ''), ' aria-pressed="' + (t.kind === k[0]) + '"');
      }).join('') + '</div><h2>Wer wirft?</h2>' + people() + order(n) + h + '</div></main>' + tabs();
  }

  /* Laufendes Training. Das Ziel steht dort, wo sonst der Rest steht: groß genug für die Abwurflinie. */
  function training() {
    if (drill.over) return drillResult();
    var c = drill.cfg, clock = c.kind === 'clock', who = drill.players[drill.turn], goal = P.goal(drill, drill.turn), t = ui.toast, slots = '';
    for (var i = 0; i < 3; i++) slots += '<b class="' + (i < drill.visit.length ? 'miss' : i === drill.visit.length ? 'next' : '') + '">' + (i < drill.visit.length ? ic(drill.visit[i] === 'H' ? 'check' : 'cross') : '') + '</b>';
    var h = '<div class="game drill"><header class="bar-top">' + btn('drillmenu', '', ic('more'), 'round glass', ' aria-label="Menü"') + '<span class="title">' + esc(drillText(c)) + '</span>' +
      btn('drillundo', '', ic('undo'), 'round glass', ' aria-label="Rückgängig"' + (db.practice.current.events.length ? '' : ' disabled')) + '</header>' +
      '<div class="scores n' + drill.players.length + '">' + drill.players.map(function (p, i) {
        var on = i === drill.turn, done = clock ? p.at : drill.round, of = clock ? drill.path.length : c.targets.length;
        return '<article class="card glass' + (on ? ' on' : '') + '" style="' + tint(p.id) + '"' + (on ? ' aria-current="true"' : '') + '><header>' + avatar(p) + '<h2>' + esc(nameOf(p)) + '</h2></header>' +
          '<div class="mid"><div class="left">' + P.label(P.goal(drill, i)) + '</div></div>' +
          '<div class="way prog" role="img" aria-label="' + done + ' von ' + of + ' Feldern"><div><i style="width:' + 100 * done / of + '%"></i></div></div>' +
          '<footer><span><small>Feld</small><b>' + Math.min(done + 1, of) + '/' + of + '</b></span>' + (clock ? '<span><small>Pfeile</small><b>' + p.darts + '</b></span>' : '<span><small>Punkte</small><b>' + p.pts + '</b></span>') +
          '<span class="lg"><small>Trefferquote</small><b>' + pct(p.hits, p.darts) + '</b></span></footer></article>';
      }).join('') + '</div><div class="pad glass"><div class="darts"><span>' + esc(nameOf(who)) + '</span>' + slots + '</div>' +
      '<div class="boardpad">' + window.Board.svg(true, null, function (d) { return P.counts(goal, d); }) + '</div>' +
      '<div class="two hitmiss">' + btn('hit', 'M', ic('cross') + 'Daneben', 'big') + btn('hit', 'H', ic('check') + 'Getroffen', 'big primary') + '</div></div>' +
      (t ? '<div class="toast' + (t.seen ? '' : ' pop') + '" role="status">' + avatar(t.who) + '<span>' + esc(t.text) + '</span></div>' : '') + '</div>';
    if (t) t.seen = true;
    return h;
  }
  function drillResult() {
    var c = drill.cfg, key = P.key(c), clock = c.kind === 'clock', duo = drill.players.length > 1, tie = drill.leaders.length > 1, w = drill.players[drill.leaders[0]], id = db.practice.current.id;
    function value(p) { return clock ? p.darts : p.pts; }
    var fresh = P.results(drill).map(function (r) {
      var b = drillBest(key, r.p, id), p = drill.players.filter(function (q) { return q.id === r.p; })[0];
      return b.n && P.better(key, r.v, b.v) ? '<div class="cell">' + avatar(p) + '<span class="txt pad-l"><b>' + esc(nameOf(p)) + '</b><small>' + drillValue(key, r.v) + ', bisher ' + b.v + '</small></span>' + ic('trophy') + '</div>' : '';
    }).join('');
    return (ui.fx === 'win' ? confetti() : '') + '<main class="page narrow result"><div class="winner" style="' + tint(w.id) + '">' + avatar(w) + '<span>' + (tie ? 'Gleichstand zwischen' : duo ? 'Sieg für' : 'Geschafft') + '</span><h1>' +
      esc(drill.leaders.map(function (i) { return nameOf(drill.players[i]); }).join(', ')) + '</h1><div class="tally">' + drillValue(key, value(w)) + '</div><p>' + esc(drillText(c)) + (clock ? '' : ', höchstens ' + 3 * c.targets.length) + '</p></div>' +
      (fresh ? '<h2>Neuer Bestwert</h2><div class="list bests">' + fresh + '</div>' : '') +
      '<h2>Treffer</h2><div class="list">' + drill.players.map(function (p) {
        return '<div class="cell">' + avatar(p) + '<span class="txt pad-l"><b>' + esc(nameOf(p)) + '</b><small>' + p.hits + ' Treffer' + ' mit ' + p.darts + (p.darts === 1 ? ' Pfeil' : ' Pfeilen') + ', ' + pct(p.hits, p.darts) + '</small></span><b class="score">' + (clock ? p.at + '/' + drill.path.length : drillValue(key, p.pts)) + '</b></div>';
      }).join('') + '</div><div class="go two">' + btn('drillfinish', '', 'Fertig', 'big') + btn('drillagain', '', 'Nochmal', 'primary big') + '</div>' +
      '<div class="center">' + btn('drillundo', '', 'Letzte Eingabe zurücknehmen', 'link') + '</div></main>';
  }
  function sayGoal() {
    if (drill.over) return;
    var g = P.goal(drill, drill.turn);
    say([drill.players.length > 1 && !drill.visit.length ? Sound.name(nameOf(drill.players[drill.turn])) : null, g === 'D25' ? Sound.line('bull') : g === '25' ? Sound.line('any') : /^\d/.test(g) ? 'p' + g : g]);
  }
  function drillBegin(cfg) {
    db.practice.current = { id: S.uid(), at: Date.now(), cfg: cfg, events: [] };
    drill = P.replay(cfg, []); ui.view = 'train'; ui.toast = null; save(); wake(); sayGoal();
  }
  function drillThrow(ev) {
    if (drill.over) return;
    var i = drill.turn, p = drill.players[i], was = P.goal(drill, i), pts = p.pts;
    db.practice.current.events.push(ev); drill = P.replay(drill.cfg, db.practice.current.events); ui.toast = null;
    if (navigator.vibrate) navigator.vibrate(ev === 'H' ? 30 : 8);
    if (drill.over) { ui.fx = 'win'; say([Sound.line(db.settings.quips ? 'done' : 'xdone')]); }
    else {
      var got = drill.players[i].pts - pts;
      if (got) toast('+' + drillValue('target', got) + ' für ' + nameOf(p), p);
      if (drill.turn !== i || P.goal(drill, i) !== was) sayGoal();
    }
    save();
  }
  /* Fertiges Training in die Bestwerte übernehmen */
  function drillArchive() {
    var c = db.practice.current;
    if (drill.over) P.results(drill).forEach(function (r) { db.practice.log.push({ id: c.id, at: c.at, k: P.key(drill.cfg), p: r.p, v: r.v }); });
    db.practice.log = db.practice.log.slice(-1000);
    db.practice.current = null; save();
  }
  function toPractice() { ui.view = 'practice'; ui.toast = null; drill = null; state = null; if (lock) { lock.release(); lock = null; } window.scrollTo(0, 0); }

  /* ---------- Einstellungen ---------- */
  function sw(k, label) {
    return btn('toggle', k, '<span>' + label + '</span><i class="switch"></i>', 'cell' + (db.settings[k] ? ' yes' : ''), ' role="switch" aria-checked="' + !!db.settings[k] + '"');
  }
  function settings() {
    return '<main class="page narrow"><h1>Einstellungen</h1><h2>Darstellung</h2>' + seg('theme', db.settings.theme, [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], 'Darstellung') +
      '<h2>Im Spiel</h2><div class="list">' + sw('voice', 'Punkte ansagen') + sw('quips', 'Sprüche') + sw('askDoubles', 'Nach Pfeilen auf Doppel fragen') + '</div><p class="foot">Die Frage nach den Doppelpfeilen kommt nur bei Eingabe als Summe und macht die Doppelquote genau.</p>' +
      '<p class="foot">Die Stimme ist computererzeugt und kein echter Mensch. Bleibt sie auf iPhone oder iPad stumm: Stummschalter lösen und lauter stellen.</p>' +
      (navigator.wakeLock ? '' : '<p class="foot">Dieses Gerät kann den Bildschirm nicht von selbst anlassen. Stell dafür in den Geräte-Einstellungen unter „Anzeige &amp; Helligkeit“ die automatische Sperre auf „Nie“.</p>') +
      R.section() + '<h2>Daten</h2><div class="list">' + btn('export', '', '<span>Daten kopieren</span>' + ic('next'), 'cell') + btn('import', '', '<span>Daten einfügen</span>' + ic('next'), 'cell') + '</div>' +
      '<p class="foot">' + (A.me() ? 'Eine Kopie zum Aufheben.' : 'Alles liegt nur auf diesem Gerät. So kommt es auf ein anderes: hier kopieren, dort einfügen.') + ' Gleiche Namen gelten als dieselbe Person.</p>' +
      (installer ? '<h2>App</h2><div class="list">' + btn('install', '', '<span>App installieren</span>' + ic('next'), 'cell') + '</div>' : '') + '<div class="list">' + btn('view', 'privacy', '<span>Datenschutz</span>' + ic('next'), 'cell') + '</div></main>' + tabs();
  }

  /* ---------- Installieren und Zurück-Taste (Android) ---------- */
  /* Chrome meldet hier, dass sich die App installieren lässt. Aus Samsung Internet heraus blockiert Play Protect das oft. */
  var installer = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    if (/SamsungBrowser/.test(navigator.userAgent)) return;
    e.preventDefault(); installer = e;
    if (ui.view === 'settings' && !ui.modal) render();
  });
  window.addEventListener('appinstalled', function () { installer = null; if (ui.view === 'settings' && !ui.modal) render(); });

  /* Zurück schließt den Dialog oder führt eine Ansicht zurück, statt die App zu verlassen.
     Dafür liegen Einträge im Verlauf auf Vorrat. Chrome überspringt Einträge, die ohne Antippen entstehen,
     deshalb wird der Vorrat nur beim Antippen aufgefüllt. */
  var STOCK = 3, unwinding = false, depth = depthNow();
  function depthNow() { return history.state && history.state.depth || 0; }
  function inside() { return !!ui.modal || ui.view !== 'home'; }
  function stock() {
    if (unwinding) return;
    depth = depthNow();
    try {
      if (inside()) while (depth < STOCK) history.pushState({ depth: ++depth }, '');
      else if (depth) { unwinding = true; history.go(-depth); }
    } catch (e) { /* Verlauf gesperrt: Dann verhält sich Zurück wie im Browser üblich */ }
  }
  function goBack() {
    if (ui.modal) { if (!ui.modal.must) ui.modal = null; }
    else if (ui.detail || ui.player) act.back();
    else if (ui.view === 'round' || ui.view === 'privacy') act.view('settings');
    else if (ui.view === 'train') { if (drill.over) act.drillfinish(); else act.drillmenu(); }
    else if (ui.view !== 'game') act.view('home');
    else if (state.winner >= 0) act.finish();
    else act.menu();
  }
  document.addEventListener('click', stock);
  window.addEventListener('popstate', function () {
    var before = depth;
    depth = depthNow();
    if (unwinding) { unwinding = false; return stock(); }
    if (location.hash || depth >= before || !inside()) return;
    goBack(); render();
    if (!inside()) stock();
  });

  /* ---------- Online ---------- */
  var PAGE = 'https://joker134-debug.github.io/dartabend/';
  var REFUSED = { out: 'Du wurdest aus diesem Raum entfernt.', running: 'In diesem Raum läuft schon ein Spiel.', full: 'Der Raum ist voll. Es passen höchstens acht Spieler hinein.',
    twice: 'Einer der gewählten Spieler ist in diesem Raum schon dabei. Wähle, wer wirklich an diesem Gerät wirft.',
    bad: 'Die Geräte verstehen sich nicht. Lade die App auf beiden Geräten neu, damit beide dieselbe Fassung haben.' };
  var PROBLEM = { closed: 'Unter diesem Code ist gerade kein Raum offen. Wer eröffnet hat, muss die App offen lassen. Ich versuche es weiter.',
    slow: 'Der Raum ist da, aber die Geräte erreichen sich nicht. Oft hilft WLAN statt Mobilfunk. Ich versuche es weiter.',
    net: 'Keine Verbindung ins Internet. Ich versuche es weiter.', lost: 'Die Verbindung ist weg. Ich verbinde neu.' };

  function net() { return db.current && db.current.net; }
  function isGuest() { return !!net() && net().role === 'guest'; }
  function isMine(id) { return !net() || net().me.some(function (p) { return p.id === id; }); }
  function botTurn() { return !!state && !net() && state.winner < 0 && isBot(state.players[state.turn].id); }
  function mayThrow() { return !net() ? !botTurn() : isMine(state.players[state.turn].id) && !ui.sent && (!isGuest() || !!room && room.online); }
  function mayUndo() {
    if (!db.current.events.length || !state.players.some(function (p) { return !isBot(p.id); })) return false;
    if (!net() && !state.legNo && !state.players.some(function (p, i) { return !isBot(p.id) && (p.visits || (i === state.turn && state.visit.darts.length)); })) return false;
    return !net() || (isMine(N.lastBy(db.current)) && !ui.sent && (!isGuest() || !!room && room.online));
  }
  function code(c) { return c.slice(0, 4) + ' ' + c.slice(4); }
  function netLine() {
    if (!net() || !room) return '';
    var gone = room.off().filter(function (id) { return !isMine(id); }).map(function (id) {
      return state.players.filter(function (p) { return p.id === id; }).map(nameOf)[0];
    });
    var t = !room.online ? (isGuest() ? PROBLEM[room.problem] || 'Verbinde …' : gone.length ? 'Verbinde …' : '') : gone.length ? gone.join(' und ') + ' ist gerade nicht verbunden.' : '';
    return t ? '<p class="msg" role="status">' + esc(t) + '</p>' : '';
  }
  function waiting() {
    var p = state.players[state.turn], d = state.visit.darts, me = isMine(p.id);
    if (botTurn()) return slots() + '<div class="boardpad watch">' + window.Board.svg(false, ui.hits) + '</div><p class="hint">' + esc(nameOf(p)) + ' wirft.</p>';
    return '<div class="wait" style="' + tint(p.id) + '">' + avatar(p) + '<b>' + esc(nameOf(p)) + (me ? ' ist dran' : ' wirft') + '</b><span>' +
      (d.length ? d.map(E.dartLabel).join(', ') : me ? 'Einen Moment …' : 'Die Eingabe kommt vom anderen Gerät.') + '</span></div>';
  }
  function online() {
    var ready = db.picked.length > 0, h = '<main class="page narrow">';
    if (!room) {
      return h + btn('view', 'home', ic('back'), 'round glass back', ' aria-label="Zurück"') + '<h1>Online spielen</h1><p class="foot">Einer eröffnet einen Raum und schickt den anderen den Code. Jeder trägt auf seinem Gerät die eigenen Würfe ein.</p>' +
        '<h2>Wer wirft an diesem Gerät?</h2>' + people() +
        '<h2>Raum eröffnen</h2>' + btn('host', '', 'Raum eröffnen', 'primary big', ready ? '' : ' disabled') + '<p class="foot">Gespielt wird ' + esc(cfgText(db.setup)) + '. Ändern kannst du das unter „Spielen“.</p>' +
        '<h2>Raum beitreten</h2><form class="field join"><input name="n" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Code" value="' + esc(ui.code || '') + '"><button class="primary"' + (ready ? '' : ' disabled') + '>Beitreten</button></form>' +
        (ui.msg ? '<p class="warn" role="alert">' + esc(ui.msg) + '</p>' : '') +
        '<p class="foot">Die Geräte verbinden sich direkt miteinander. Mitspieler könnten dabei deine Internetadresse sehen. Gib den Code also nur Leuten, die du kennst.</p></main>' + tabs();
    }
    var host = room.role === 'host', list = host ? room.players() : ui.lobby ? ui.lobby.players : [], full = host && list.length > room.mine;
    return h + '<h1>' + (host ? 'Dein Raum' : 'Raum ' + code(room.code)) + '</h1>' +
      (host ? '<div class="code glass" aria-label="Code">' + code(room.code) + '</div>' + btn('share', '', 'Einladung verschicken', 'big') : '') +
      (room.online ? '' : '<p class="warn" role="status">' + esc((!host && PROBLEM[room.problem]) || 'Verbinde …') + '</p>') +
      (list.length ? '<h2>Reihenfolge</h2><div class="list">' + list.map(function (p) { return '<div class="cell">' + avatar(p) + '<span class="txt pad-l">' + esc(p.name) + '</span>' + (host && !room.info.me.some(function (q) { return q.id === p.id; }) ? btn('kick', p.id, 'Entfernen', 'link', ' aria-label="' + esc(p.name) + ' entfernen"') : '') + '</div>'; }).join('') + '</div>' : '') +
      (host ? '<div class="chips">' + btn('netshuffle', '', ic('shuffle') + 'Auslosen', '', list.length > 1 ? '' : ' disabled') + '</div><p class="foot">' + esc(cfgText(db.setup)) + '</p><div class="go">' +
        btn('netstart', '', full ? 'Spiel starten' : 'Warte auf Mitspieler', 'primary big', full ? '' : ' disabled') + '</div>'
        : ui.lobby ? '<p class="foot">' + esc(cfgText(ui.lobby)) + '. Es geht los, sobald der Raum gestartet wird.</p>' : '') +
      '<div class="center">' + btn('leave', '', host ? 'Raum schließen' : 'Raum verlassen', 'link') + '</div></main>' + tabs();
  }
  function setupCfg() {
    var c = db.setup, r = { game: c.game, legs: c.legs, sets: c.sets };
    if (c.game === 'x01') { r.start = c.start; r.in = c.in; r.out = c.out; } else r.variant = c.variant;
    return r;
  }
  function myPlayers() { return db.picked.map(function (id) { return { id: id, name: byId(id).name }; }); }
  function plain(g) { return { id: g.id, at: g.at, cfg: g.cfg, events: g.events }; }
  /* Nur neu zeichnen, wenn dabei keine angefangene Eingabe verloren geht */
  function refresh() {
    if (ui.view === 'game' || (ui.view === 'online' && room)) render();
  }
  function closeAsk() { if (ui.modal && ui.modal.row) ui.modal = null; }
  function openHost(info) {
    room = N.host({ code: info.code, secret: info.secret, me: info.me, members: info.members, setup: setupCfg,
      game: function () { return net() ? plain(db.current) : null; }, prev: function () { return ui.prev || null; },
      play: function (ev) { commit(ev); room.publish(); render(); }, undo: function () { takeBack(); room.publish(); render(); },
      change: refresh });
    room.mine = info.me.length;
    room.info = info;
  }
  function openGuest(info) {
    ui.lobby = null;
    room = N.join({ code: info.code, token: info.secret, me: info.me, change: function () { ui.sent = false; refresh(); },
      lobby: function (cfg) { ui.lobby = cfg; refresh(); },
      game: function (g, prev) { receive(g, prev, info); },
      refused: function (why) { drop(REFUSED.hasOwnProperty(why) ? REFUSED[why] : REFUSED.bad); },
      ended: function () { drop('Der Raum wurde geschlossen.'); } });
  }
  /* Der Raum ist zu: Ein fertiges Spiel bleibt stehen, ein laufendes kann nicht weitergehen */
  function drop(why) {
    room = null; ui.sent = false; ui.lobby = null; closeAsk();
    if (net() && state && state.winner >= 0) return render();
    if (net()) { db.current = null; save(); }
    home_(); ask('Online-Spiel beendet', [['OK', function () {}, 'primary']], { text: why }); render();
  }
  function receive(g, prev, info) {
    var old = db.current, n = g.events.length;
    /* Das vorige Spiel zählt nur, wenn es hier wirklich lief. Kein Dartspiel dauert unter 20 Sekunden. */
    if (prev && N.continues(old, prev) && Date.now() - (ui.recorded || 0) > 20000 && record(prev, true)) ui.recorded = Date.now();
    ui.sent = false;
    if (old && old.id === g.id && n === old.events.length + 1 && old.events.every(function (e, i) { return e === g.events[i]; })) {
      closeAsk(); commit(g.events[n - 1]);
    } else if (!old || old.id !== g.id || old.events.join() !== g.events.join()) {
      closeAsk(); g.net = info; db.current = g; state = E.replay(g.cfg, g.events);
      ui.view = 'game'; ui.num = ''; ui.msg = ''; ui.toast = null; ui.hits = []; save(); wake();
    }
    render();
  }
  function leave() { if (room) room.close(true); room = null; ui.lobby = null; ui.prev = null; ui.sent = false; }
  function joinRoom(text) {
    var c = N.cleanCode(text);
    ui.code = text; ui.msg = '';
    if (!c) { ui.msg = 'Der Code hat acht Zeichen, zum Beispiel K7PM 3XQA. Null, Eins, I und O kommen darin nicht vor.'; return; }
    discard(function () { ui.code = ''; openGuest({ role: 'guest', code: c, secret: N.newToken(), me: myPlayers() }); });
  }
  function discard(next) {
    if (!db.current) return next();
    ask('Laufendes Spiel verwerfen?', [['Verwerfen', function () { db.current = null; state = null; save(); next(); }, 'primary'], cancel()], { text: 'Es fließt dann nicht in die Statistik ein.' });
  }
  /* Einladungslink: ...#raum=CODE */
  function invited() {
    if (R.invited()) return true;
    var m = /^#raum=([A-Za-z0-9]{8})$/.exec(location.hash);
    if (!m || room) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (!N.available()) return false;
    ui.view = 'online'; ui.code = m[1].toUpperCase(); state = null;
    return true;
  }

  /* ---------- Spiel ---------- */
  function game() {
    if (state.winner >= 0) return result();
    var c = state.cfg, t = ui.toast, h;
    h = '<div class="game' + (c.game === 'x01' && db.settings.input === 'sum' && !botTurn() ? ' roomy' : '') + '"><header class="bar-top">' + btn('menu', '', ic('more'), 'round glass', ' aria-label="Menü"') + '<span class="title">' + esc(cfgText(c)) + '</span>' +
      btn('undo', '', ic('undo'), 'round glass', ' aria-label="Rückgängig"' + (mayUndo() ? '' : ' disabled')) + '</header>' +
      '<div class="scores n' + state.players.length + (c.game === 'cricket' ? ' crick' : '') + '">' + (c.game === 'x01' ? x01Cards() : cricketTable()) + '</div>' +
      '<div class="pad glass">' + netLine() + (mayThrow() ? slots() + (c.game === 'x01' ? x01Pad() : cricketPad()) : waiting()) + '</div>' +
      (t ? '<div class="toast' + (t.seen ? '' : ' pop') + '" role="status">' + avatar(t.who) + '<span>' + esc(t.text) + '</span></div>' : '') + '</div>';
    if (t) t.seen = true;
    return h;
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
    var v = state.log.filter(function (l) { return l.player === i; }).slice(-6);
    return '<div class="trend" aria-hidden="true">' + v.map(function (l) {
      return '<span><b>' + (l.bust ? '×' : l.pts) + '</b><i style="height:' + Math.max(6, Math.round(l.pts / 180 * 100)) + '%"></i></span>';
    }).join('') + '</div>';
  }
  /* Madhouse: 2 Rest, nur noch die Doppel-1 hilft */
  function madhouse(p) { return state.cfg.game === 'x01' && state.cfg.out !== 'single' && p.open && p.score === 2; }
  /* Zeile unter dem Rest: Finishweg, sonst Stellweg für die übrigen Pfeile. Bei Summeneingabe kennt die App
     einzelne Pfeile nicht. Wer dort die ersten zwei Pfeile eintippt, sieht den Weg für den dritten. */
  function wayRow(p, on, left) {
    var out = state.cfg.out, score = p.score, pre = '';
    if (madhouse(p)) pre = '<b class="mad">Madhouse</b>';
    if (!p.open) return '<small>Doppel zum Reinkommen</small>';
    if (on && ui.num && +ui.num <= 120 && left === 3 && db.settings.input === 'sum' && mayThrow()) {
      var c = E.checkSum(state, +ui.num);
      if (!c.error && !c.bust && !c.win && c.left <= 100) { score = c.left; left = 1; pre = '<small>3. Dart</small>'; }
    }
    var way = E.checkout(score, left, out), set = !way && on ? E.setup(score, left, out) : null;
    return pre + (way || (set ? set.path : [])).map(function (d) { return '<b' + (set ? ' class="set"' : '') + '>' + E.dartLabel(d) + '</b>'; }).join('') +
      (set ? '<small' + (set.path.length > 2 ? ' class="tight"' : '') + '><span>stellt </span>' + set.rest + '</small>' : '');
  }
  function x01Cards() {
    return state.players.map(function (p, i) {
      var on = i === state.turn, left = 3 - (on ? state.visit.darts.length : 0);
      var lv = p.lastVisit;
      return '<article class="card glass' + (on ? ' on' : '') + '" style="' + tint(p.id) + '"' + (on ? ' aria-current="true"' : '') + '><header>' + avatar(p) + '<h2>' + esc(nameOf(p)) + '</h2>' +
        (i === state.starter ? '<em title="hat das Leg begonnen" aria-label="hat das Leg begonnen"></em>' : '') + '<div class="legs">' + legsText(p) + '</div></header>' +
        '<div class="mid"><div class="left">' + p.score + '</div>' + trend(i) + '</div>' +
        '<div class="way">' + wayRow(p, on, left) + '</div>' +
        '<footer><span><small>Average</small><b>' + dec(E.avg(p.st.pts, p.st.darts)) + '</b></span><span><small>Letzte</small><b>' + (lv ? (lv.bust ? 'Bust' : lv.pts) : '–') + '</b></span><span class="lg"><small>Pfeile</small><b>' + p.legDarts + '</b></span></footer></article>';
    }).join('');
  }
  var MARK = ['', '<path d="M7 25 25 7"/>', '<path d="M7 25 25 7M7 7l18 18"/>', '<path d="M10 22 22 10M10 10l12 12"/><circle cx="16" cy="16" r="13"/>'];
  function mark(n) { return '<svg class="mark m' + n + '" viewBox="0 0 32 32" role="img" aria-label="' + n + ' Treffer">' + MARK[n] + '</svg>'; }
  function cricketTable() {
    var ps = state.players, mid = ps.length === 2;
    function row(cells, label, tag) {
      var out = cells.map(function (c, i) { return '<' + tag + ' class="' + (i === state.turn ? 'on' : '') + '" style="' + tint(ps[i].id) + '">' + c + '</' + tag + '>'; });
      out.splice(mid ? 1 : 0, 0, '<th class="num">' + label + '</th>');
      return '<tr>' + out.join('') + '</tr>';
    }
    return '<div class="glass cwrap"><table class="cricket"><thead>' + row(ps.map(function (p) {
      return '<h2>' + avatar(p) + '<span>' + esc(nameOf(p)) + '</span></h2><div class="left">' + p.score + '</div><div class="legs">' + legsText(p) + '<span class="lg">MPR <b>' + dec(E.avg(p.st.marks, p.st.darts), 2) + '</b></span></div>';
    }), '', 'th') + '</thead><tbody>' + E.CRICKET.map(function (n) {
      var shut = ps.every(function (p) { return p.marks[n] === 3; });
      return row(ps.map(function (p) { return mark(p.marks[n]); }), (n === 25 ? 'Bull' : n), 'td').replace('<tr', '<tr class="' + (shut ? 'shut' : '') + '"');
    }).join('') + '</tbody></table></div>';
  }
  function slots() {
    var d = state.visit.darts, h = '', who = '<span>' + esc(nameOf(state.players[state.turn])) + '</span>';
    if (ui.num) {
      var c = E.checkSum(state, +ui.num);
      who = '<span class="soon">' + (c.error ? 'Geht nicht' : c.bust ? 'Überworfen' : c.win ? 'Ausgemacht!' : 'Dann Rest ' + c.left) + '</span>';
    }
    if (state.cfg.game === 'x01' && db.settings.input === 'sum' && !d.length) {
      return '<div class="entry">' + (ui.msg ? '<p class="msg" role="alert">' + esc(ui.msg) + '</p>' : who) + '<output class="' + (ui.num ? '' : 'empty') + '">' + (ui.num || '0') + '</output></div>';
    }
    for (var i = 0; i < 3; i++) h += '<b class="' + (d[i] ? 'hit' : i === d.length ? 'next' : '') + '">' + (d[i] ? E.dartLabel(d[i]) : '') + '</b>';
    return '<div class="darts">' + who + h + '</div>';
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
        '<div class="grid5 keyset">' + nums + '</div><div class="grid3 keyset">' + btn('dart', 'M', 'Daneben', 'word') + btn('dart', 'S25', '25') + btn('dart', 'D25', 'Bull', 'word') + '</div>';
    }
    var p = state.players[state.turn], canOut = p.open && E.checkout(p.score, 3, state.cfg.out);
    return h + '<div class="sumpad"><div class="quick keyset">' + [26, 41, 45, 60, 81, 85, 100, 140, 180].map(function (q) { return btn('quick', q, q); }).join('') + '</div>' +
      '<div class="keys keyset">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (k) { return btn('digit', k, k); }).join('') +
      btn('del', '', ic('del'), '', ' aria-label="Ziffer löschen"') + btn('digit', 0, 0) + btn('ok', '', ui.num ? 'OK' : 'Kein Score', ui.num ? 'primary word' : 'word') + '</div></div>' +
      (canOut ? btn('quick', p.score, 'Rest ' + p.score + ' ausgemacht', 'wide primary') : btn('ok', 'bust', 'Überworfen', 'wide'));
  }
  function cricketPad() {
    return '<div class="grid3 cpad keyset">' + E.CRICKET.map(function (n) {
      return n === 25 ? btn('dart', 'S25', '25') + btn('dart', 'D25', 'Bull', 'word') + btn('dart', 'M', 'Daneben', 'word')
        : ['S', 'D', 'T'].map(function (m) { return btn('dart', m + n, (m === 'S' ? '' : m) + n); }).join('');
    }).join('') + '</div>';
  }
  function confetti() {
    var h = '';
    for (var i = 0; i < 46; i++) {
      h += '<i style="left:' + (i * 37 % 100) + '%;background:rgb(' + COLORS[i % 8][0] + ');animation-delay:' + (i * 53 % 90) / 100 + 's;animation-duration:' + (2 + i * 29 % 16 / 10) + 's"></i>';
    }
    return '<div class="confetti" aria-hidden="true">' + h + '</div>';
  }
  function result() {
    var w = state.players[state.winner], c = state.cfg, duo = state.players.length > 1;
    var tally = state.players.map(function (p) { return c.sets > 1 ? p.sets : p.st.legs; }).join(' : ');
    return (ui.fx === 'win' ? confetti() : '') + '<main class="page narrow result"><div class="winner" style="' + tint(w.id) + '">' + avatar(w) + '<span>' + (duo ? 'Sieg für' : 'Geschafft') + '</span><h1>' + esc(nameOf(w)) + '</h1>' +
      (duo ? '<div class="tally">' + tally + '</div>' : '') + '<p>' + esc(cfgText(c)) + '</p></div>' + (duo ? shareBtn(db.current.id) : '') +
      bests() + compare(c.game, state.players, state.players.map(function (p) { return p.st; })) + legs(state) +
      (tourGame() ? '<div class="go">' + btn('finish', '', 'Weiter im Turnier', 'primary big') + '</div>' : isGuest() ? '<p class="foot center">' + (room ? 'Eine Revanche startet, wer den Raum eröffnet hat.' : 'Der Raum ist geschlossen.') + '</p><div class="go">' + btn('finish', '', 'Fertig', 'primary big') + '</div>'
        : '<div class="go two">' + btn('finish', '', 'Fertig', 'big') + btn('rematch', '', 'Revanche', 'primary big') + '</div>') +
      (mayUndo() ? '<div class="center">' + btn('undo', '', 'Letzte Eingabe zurücknehmen', 'link') + '</div>' : '') + '</main>';
  }

  /* Neue persönliche Bestwerte in diesem Spiel. Erst ab dem zweiten Spiel, sonst wäre alles ein Rekord. */
  function bests() {
    if (state.cfg.game !== 'x01') return '';
    var rows = [];
    state.players.forEach(function (p) {
      if (isBot(p.id) || !byId(p.id)) return;
      var hf = 0, best = 0, av = 0, n = 0;
      db.history.forEach(function (m) {
        if (m.cfg.game !== 'x01' || m.id === db.current.id) return;
        m.cfg.players.forEach(function (q, i) {
          if (S.rootId(db.players, q.id) !== S.rootId(db.players, p.id)) return;
          var t = m.stats[i];
          n++; hf = Math.max(hf, t.hf); av = Math.max(av, E.avg(t.pts, t.darts));
          if (m.cfg.start === state.cfg.start && t.best) best = best ? Math.min(best, t.best) : t.best;
        });
      });
      if (!n) return;
      var a = E.avg(p.st.pts, p.st.darts), got = [];
      if (a > av) got.push('Bester Average ' + dec(a));
      if (p.st.hf > hf) got.push('Höchstes Finish ' + p.st.hf);
      if (best && p.st.best && p.st.best < best) got.push('Kürzestes Leg mit ' + p.st.best + ' Pfeilen');
      if (got.length) rows.push('<div class="cell">' + avatar(p) + '<span class="txt pad-l"><b>' + esc(nameOf(p)) + '</b><small>' + got.join(', ') + '</small></span>' + ic('trophy') + '</div>');
    });
    return rows.length ? '<h2>Neue Bestwerte</h2><div class="list bests">' + rows.join('') + '</div>' : '';
  }

  /* ---------- Turnier ---------- */
  function tourGame() { return db.tour && db.current ? db.tour.games.filter(function (g) { return g.id === db.current.id && !g.r; })[0] : null; }
  /* Jeder gegen jeden nach dem Kreisverfahren, damit niemand lange warten muss */
  function pairings(n) {
    var ring = [], out = [];
    for (var i = 0; i < n + n % 2; i++) ring.push(i);
    for (var k = 1; k < ring.length; k++) {
      for (var j = 0; j < ring.length / 2; j++) {
        var a = ring[j], b = ring[ring.length - 1 - j];
        if (a < n && b < n) out.push(k % 2 ? { a: a, b: b } : { a: b, b: a });
      }
      ring.splice(1, 0, ring.pop());
    }
    return out;
  }
  /* Tabelle: Siege, dann Leg-Differenz, dann direkter Vergleich. Danach ist es ein Gleichstand. */
  function table(t) {
    var rows = t.players.map(function (p, i) { return { i: i, p: p, n: 0, w: 0, d: 0 }; });
    t.games.forEach(function (g) {
      if (!g.r) return;
      var a = rows[g.a], b = rows[g.b];
      a.n++; b.n++; a.d += g.r[0] - g.r[1]; b.d += g.r[1] - g.r[0];
      (g.w ? b : a).w++;
    });
    /* h: Siege nur gegen die, die nach Siegen und Legs gleichauf liegen */
    rows.forEach(function (x) {
      x.h = t.games.filter(function (g) {
        var o = g.r && (g.w ? g.b : g.a) === x.i && rows[g.w ? g.a : g.b];
        return o && o.w === x.w && o.d === x.d;
      }).length;
    });
    return rows.sort(function (x, y) { return y.w - x.w || y.d - x.d || y.h - x.h || x.i - y.i; });
  }
  function tour() {
    var t = db.tour, rows = table(t), next = t.games.filter(function (g) { return !g.r; })[0], left = t.games.filter(function (g) { return !g.r; }).length, top = rows[0].p;
    var tie = rows.filter(function (r) { return r.w === rows[0].w && r.d === rows[0].d && r.h === rows[0].h; });
    function side(i) { return esc(nameOf(t.players[i])); }
    return '<main class="page narrow">' + btn('view', 'home', ic('back'), 'round glass back', ' aria-label="Zurück"') + '<h1>Turnier</h1><p class="foot">' + esc(cfgText(t.cfg)) + (left ? ', noch ' + left + (left === 1 ? ' Spiel' : ' Spiele') : '') + '</p>' +
      (next ? '<div class="list duel next"><small>Nächstes Spiel</small><div class="who">' + avatar(t.players[next.a]) + '<b>' + side(next.a) + '</b><b>' + side(next.b) + '</b>' + avatar(t.players[next.b]) + '</div>' + btn('tourplay', '', tourRunning() ? 'Weiterspielen' : 'Spiel starten', 'primary big') + '</div>'
        : '<div class="winner champ" style="' + tint(top.id) + '">' + avatar(top) + '<span>' + (tie.length > 1 ? 'Gleichstand zwischen' : 'Turniersieg für') + '</span><h1>' + esc(tie.map(function (r) { return nameOf(r.p); }).join(', ')) + '</h1></div>') +
      '<h2>Tabelle</h2><div class="list scroll"><table class="stats"><thead><tr><th></th><th>Spiele</th><th>Siege</th><th>Legs</th></tr></thead><tbody>' + rows.map(function (r, i) {
        return '<tr><th><span class="tname">' + (i + 1) + '. ' + avatar(r.p) + esc(nameOf(r.p)) + '</span></th><td>' + r.n + '</td><td>' + r.w + '</td><td>' + (r.d > 0 ? '+' : r.d < 0 ? '−' : '') + Math.abs(r.d) + '</td></tr>';
      }).join('') + '</tbody></table></div><h2>Spiele</h2><div class="list">' + t.games.map(function (g) {
        return '<div class="cell"><span class="txt"><span>' + (g.r && !g.w ? '<b>' + side(g.a) + '</b>' : side(g.a)) + ' gegen ' + (g.r && g.w ? '<b>' + side(g.b) + '</b>' : side(g.b)) + '</span></span><b>' + (g.r ? g.r[0] + ' : ' + g.r[1] : '–') + '</b></div>';
      }).join('') + '</div><div class="list">' + btn('tourend', '', left ? 'Turnier abbrechen' : 'Turnier beenden', 'cell danger') + '</div></main>' + tabs();
  }
  function tourRunning() { return !!tourGame(); }
  function toTour() { ui.view = 'tour'; state = null; if (lock) { lock.release(); lock = null; } window.scrollTo(0, 0); }

  /* ---------- Statistik ---------- */
  function totals(id, g, list) {
    var t = E.emptyStats(), games = 0, wins = 0, line = [], duels = Object.create(null);
    (list || db.history).forEach(function (m) {
      if (m.cfg.game !== g) return;
      m.cfg.players.forEach(function (p, i) {
        if (S.rootId(db.players, p.id) !== id) return;
        t = E.mergeStats(t, m.stats[i]);
        line.push(E.avg(m.stats[i].pts, m.stats[i].darts));
        if (m.cfg.players.length > 1 && !m.cfg.players.some(function (q) { return isBot(q.id); })) { games++; if (m.winner === i) wins++; }
        if (m.cfg.players.length === 2) {
          var o = m.cfg.players[1 - i], k = isBot(o.id) ? o.id : S.rootId(db.players, o.id), d = duels[k] = duels[k] || { p: o, w: 0, l: 0 };
          if (m.winner === i) d.w++; else d.l++;
        }
      });
    });
    return { t: t, games: games, wins: wins, line: line, duels: duels };
  }
  function stats() {
    if (ui.detail) return detail();
    if (ui.player) return playerPage();
    var range = ui.range, month = Date.now() - 30 * 864e5;
    var head = '<main class="page narrow"><h1>Statistik</h1>' + (db.history.length ? '<div class="ranges">' + seg('range', range, [['all', 'Gesamt'], ['month', '30 Tage'], ['night', 'Dartabend']], 'Zeitraum') + '</div>' : '');
    if (range === 'night' && db.history.length) return head + nightPage() + '</main>' + tabs();
    var list = range === 'month' ? db.history.filter(function (m) { return m.at > month; }) : db.history;
    var rows = visible().map(function (p) { return { p: p, x: totals(p.id, 'x01', list), c: totals(p.id, 'cricket', list) }; });
    if (list !== db.history) rows = rows.filter(function (r) { return r.x.line.length + r.c.line.length; });
    rows.sort(function (a, b) { return E.avg(b.x.t.pts, b.x.t.darts) - E.avg(a.x.t.pts, a.x.t.darts); });
    return head +
      (rows.length ? '<h2>Rangliste</h2><div class="list rank">' + rows.map(function (r) {
        var g = r.x.games + r.c.games;
        return btn('player', r.p.id, avatar(r.p) + '<span class="txt"><b>' + esc(r.p.name) + '</b><small>' + (r.x.wins + r.c.wins) + ' von ' + g + ' gewonnen</small></span><span class="fig"><b>' +
          (r.x.t.darts ? dec(E.avg(r.x.t.pts, r.x.t.darts)) : '–') + '</b><small>Average</small></span>' + ic('next'), 'cell');
      }).join('') + '</div>' + (rows.length > 1 ? '<p class="foot">Steht jemand doppelt drin? Tippe den Doppelgänger an und führe ihn zusammen.</p>' : '') : '<p class="foot">' + (range === 'month' ? 'In den letzten 30 Tagen hat niemand gespielt.' : 'Noch keine Spieler angelegt.') + '</p>') +
      '<h2>Letzte Spiele</h2>' + (list.length ? '<div class="list">' + list.slice(-50).reverse().map(matchRow).join('') + '</div>' : '<p class="foot">Fertige Spiele erscheinen hier.</p>') + '</main>' + tabs();
  }
  function matchRow(m) {
        var res = m.cfg.players.map(function (p, i) { return (i === m.winner ? '<b>' : '') + esc(nameOf(p)) + ' ' + (m.cfg.sets > 1 ? m.stats[i].sets : m.stats[i].legs) + (i === m.winner ? '</b>' : ''); }).join(' · ');
        return btn('detail', m.id, '<span class="txt"><span>' + res + '</span><small>' + new Date(m.at).toLocaleDateString('de-DE') + ', ' + esc(cfgText(m.cfg)) + '</small></span>' + ic('next'), 'cell');
  }

  /* ---------- Dartabend ---------- */
  function wins(n) { return n + (n === 1 ? ' Sieg' : ' Siegen'); }
  function names(ids) { return ids.map(function (id) { return nameOf({ id: id, name: '?' }); }).join(', '); }
  function evening(l) { return V.summary(l, function (id) { return S.rootId(db.players, id); }); }
  /* Bestleistungen als [Name, Wert, wer] */
  function heroes(top) {
    return [['Bester Average', top.avg && dec(top.avg.v), top.avg], ['Höchstes Finish', top.hf && String(top.hf.v), top.hf], ['Höchste Aufnahme', top.hs && String(top.hs.v), top.hs],
      ['Meiste 180er', top.b180 && String(top.b180.v), top.b180], ['Kürzestes 501-Leg', top.leg && top.leg.v + ' Pfeile', top.leg]]
      .filter(function (f) { return f[2]; }).map(function (f) { return [f[0], f[1], names(f[2].ids)]; });
  }
  function nightDate(l) { return new Date(l[0].at - 6 * 36e5).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }); }
  function nightPage() {
    var l = V.games(db.history);
    if (!l.length) return '<p class="foot">Sobald ihr gegeneinander spielt, steht hier, wer den Abend gewinnt.</p>';
    var x = evening(l), lead = x.lead[0], today = V.night(l[0].at) === V.night(Date.now());
    return '<div class="winner night" style="' + tint(lead.id) + '">' + avatar(lead) + '<span>' + (x.lead.length > 1 ? 'Gleichstand zwischen' : today ? 'Vorn liegt' : 'Den Abend gewann') + '</span><h1>' + esc(names(x.lead.map(function (r) { return r.id; }))) + '</h1><p>' +
      esc(nightDate(l)) + ', ' + l.length + (l.length === 1 ? ' Spiel' : ' Spiele') + '</p></div>' + shareBtn('night') +
      '<h2>Siege</h2><div class="list rank">' + x.rows.map(function (r) {
        return btn('player', r.id, avatar(r) + '<span class="txt"><b>' + esc(nameOf(r)) + '</b><small>' + r.n + (r.n === 1 ? ' Spiel' : ' Spiele') + (r.t.darts ? ', Average ' + dec(E.avg(r.t.pts, r.t.darts)) : '') + '</small></span><b class="score">' + r.w + '</b>' + ic('next'), 'cell');
      }).join('') + '</div>' +
      (x.top.avg ? '<h2>Bestleistungen</h2><div class="list">' + heroes(x.top).map(function (f) { return '<div class="cell"><span class="txt"><b>' + f[0] + '</b><small>' + esc(f[2]) + '</small></span><b class="score">' + f[1] + '</b></div>'; }).join('') + '</div>' : '') +
      '<h2>Spiele</h2><div class="list">' + l.slice().reverse().map(matchRow).join('') + '</div>';
  }

  /* Verlauf: wer welches Leg geholt hat */
  function replayed(m) { try { return E.replay(m.cfg, m.events); } catch (e) { return null; } }
  function legs(s) {
    if (!s || s.legLog.length < 2) return '';
    return '<h2>Legs</h2><div class="list">' + s.legLog.map(function (l, i) {
      var p = s.players[l.winner];
      return '<div class="cell leg"><small>' + (i + 1) + '.</small>' + avatar(p) + '<span class="txt pad-l"><b>' + esc(nameOf(p)) + '</b></span><small>' + (s.cfg.game === 'x01' ? 'Finish ' + l.finish + ', ' : '') + l.darts + ' Pfeile</small></div>';
    }).join('') + '</div>';
  }

  /* ---------- Als Bild teilen ---------- */
  function shareBtn(id) { return '<div class="chips mid-chips">' + btn('picture', id, ic('share') + 'Als Bild teilen') + '</div>'; }
  function pictureOf(id) {
    function line(p, value, small) { var n = nameOf(p); return { name: n, initials: initials(n), color: colorOf(p.id)[0], value: value, small: small }; }
    if (id === 'night') {
      var l = V.games(db.history), x = evening(l);
      return { over: x.lead.length > 1 ? 'Gleichstand zwischen' : 'Den Dartabend gewinnt', title: names(x.lead.map(function (r) { return r.id; })), big: x.lead[0].w + (x.lead[0].w === 1 ? ' Sieg' : ' Siege'), sub: nightDate(l) + ', ' + l.length + (l.length === 1 ? ' Spiel' : ' Spiele'), colors: colorOf(x.lead[0].id),
        rows: x.rows.map(function (r) { return line(r, String(r.w), r.t.darts ? 'Average ' + dec(E.avg(r.t.pts, r.t.darts)) : ''); }), facts: heroes(x.top) };
    }
    var cur = db.current && db.current.id === id, m = cur ? db.current : db.history.filter(function (h) { return h.id === id; })[0];
    var st = cur ? state.players.map(function (p) { return p.st; }) : m.stats, w = cur ? state.winner : m.winner, c = m.cfg, ps = c.players, x01 = c.game === 'x01';
    var sum = V.summary([{ cfg: c, stats: st, winner: w }], function (i) { return i; });
    return { over: 'Sieg für', title: nameOf(ps[w]), big: st.map(function (t) { return c.sets > 1 ? t.sets : t.legs; }).join(' : '), sub: cfgText(c) + ', ' + new Date(m.at).toLocaleDateString('de-DE'), colors: colorOf(ps[w].id),
      rows: ps.map(function (p, i) { var t = st[i]; return line(p, x01 ? dec(E.avg(t.pts, t.darts)) : dec(E.avg(t.marks, t.darts), 2), x01 ? 'Average' : 'Marks'); }), facts: heroes(sum.top).filter(function (f) { return f[0] !== 'Bester Average'; }) };
  }
  function sharePicture(id) {
    V.draw(pictureOf(id)).then(function (c) {
      var show = function () {
        var url = c.toDataURL('image/png');
        ask('Bild zum Teilen', [['Schließen', function () {}]], { focus: '.save', text: 'Speichern, oder das Bild gedrückt halten und kopieren.', html: '<img class="shot" src="' + url + '" alt="Ergebnis als Bild"><a class="save" download="Dartabend.png" href="' + url + '">Bild speichern</a>' });
        render();
      };
      c.toBlob(function (blob) {
        var f = null;
        try { f = new File([blob], 'Dartabend.png', { type: 'image/png' }); } catch (e) { /* ältere Browser */ }
        if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function (e) { if (e.name !== 'AbortError') show(); });
        else show();
      }, 'image/png');
    });
  }
  function backBar() { return btn('back', '', ic('back'), 'round glass back', ' aria-label="Zurück"'); }
  function detail() {
    var m = db.history.filter(function (x) { return x.id === ui.detail; })[0];
    return '<main class="page narrow">' + backBar() + '<h1>' + esc(m.cfg.players.map(nameOf).join(' gegen ')) + '</h1><p class="foot">' +
      new Date(m.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + ', ' + esc(cfgText(m.cfg)) + '</p>' +
      (m.cfg.players.length > 1 ? shareBtn(m.id) : '') + compare(m.cfg.game, m.cfg.players, m.stats) + legs(replayed(m)) + '<div class="list">' + btn('delmatch', m.id, 'Spiel löschen', 'cell danger') + '</div></main>' + tabs();
  }
  /* Siege gegen jeden einzelnen Gegner, nur Spiele zu zweit */
  function balance(a, b) {
    var all = Object.create(null);
    [a, b].forEach(function (l) { Object.keys(l).forEach(function (k) {
      var d = all[k] = all[k] || { p: l[k].p, w: 0, l: 0 };
      d.w += l[k].w; d.l += l[k].l;
    }); });
    var rows = Object.keys(all).map(function (k) { return all[k]; }).sort(function (x, y) { return y.w + y.l - x.w - x.l; });
    return rows.length ? '<h2>Direkte Duelle</h2><div class="list">' + rows.map(function (d) {
      return '<div class="cell">' + avatar(d.p) + '<span class="txt pad-l">' + esc(nameOf(d.p)) + '</span><b class="score">' + d.w + ' : ' + d.l + '</b></div>';
    }).join('') + '</div>' : '';
  }
  function tile(label, v) { return '<div class="tile glass"><small>' + label + '</small><b>' + v + '</b></div>'; }
  function playerPage() {
    var p = byId(ui.player), x = totals(p.id, 'x01'), c = totals(p.id, 'cricket'), t = x.t, line = x.line.slice(-12), top = Math.max.apply(null, line.concat(1));
    return '<main class="page narrow">' + backBar() + '<div class="profile">' + avatar(p) + '<div><h1>' + esc(p.name) + '</h1><p>' + (x.wins + c.wins) + ' von ' + (x.games + c.games) + (x.games + c.games === 1 ? ' Spiel' : ' Spielen') + ' gewonnen, ohne Computer</p></div></div>' +
      '<div class="tiles">' + tile('Average', t.darts ? dec(E.avg(t.pts, t.darts)) : '–') + tile('Doppelquote', pct(t.coH, t.coA)) + tile('180er', t.b180) + tile('Höchstes Finish', t.hf || '–') + '</div>' +
      (line.length > 1 ? '<h2>Average der letzten Spiele</h2><div class="list form" style="' + tint(p.id) + '">' + line.map(function (a) { return '<span><b>' + dec(a, 0) + '</b><i style="height:' + Math.round(100 * a / top) + '%"></i></span>'; }).join('') + '</div>' : '') +
      balance(x.duels, c.duels) +
      '<h2>X01</h2>' + statTable('x01', [], [t]) + (c.t.darts ? '<h2>Cricket</h2>' + statTable('cricket', [], [c.t]) : '') +
      '<h2>Name</h2><form class="rename field"><input id="rename" name="n" maxlength="20" value="' + esc(p.name) + '" aria-label="Name"><button>Umbenennen</button></form>' + twins(p) +
      '<div class="list">' + btn('hide', p.id, 'Spieler entfernen', 'cell danger') + '</div></main>' + tabs();
  }

  /* Doppelgänger: wer für diesen Spieler mitzählt und wer noch dazukommen kann */
  function twins(p) {
    var mine = db.players.filter(function (q) { return q.into && byId(q.id) === p; });
    return '<h2>Doppelt angelegt?</h2><div class="list">' + mine.map(function (q) {
      return '<div class="cell"><span>Zählt mit: ' + esc(q.name) + '</span>' + btn('unmerge', q.id, 'Trennen', 'link', ' aria-label="' + esc(q.name) + ' trennen"') + '</div>';
    }).join('') + btn('twin', p.id, '<span>Ist dieselbe Person wie …</span>' + ic('next'), 'cell') + '</div>';
  }
  /* Fragt bei ähnlichen Namen nach, statt zu raten */
  function askTwin(name, hit, yes, no) {
    var same = name.toLowerCase() === hit.name.toLowerCase();
    ask('Ist das derselbe Mensch?', [['Ja, dieselbe Person', yes, 'primary'], ['Nein, jemand anderes', no]],
      { text: same ? 'Es gibt schon einen Spieler namens ' + hit.name + '.' : name + ' klingt wie ' + hit.name + ' aus deiner Liste.', must: true });
  }
  /* Neue Mitspieler aus Online-Spielen, die jemandem auf der Liste ähneln */
  function checkNew() {
    if (ui.modal) return;
    if (!ui.unsure || !ui.unsure.length) return R.check(askTwin);
    var p = S.rootOf(db.players, ui.unsure[0]), hit = p && S.lookalike(db, p.name, p.id);
    ui.unsure.shift();
    if (!hit) return checkNew();
    askTwin(p.name, hit, function () { S.merge(db, p.id, hit.id); save(); }, function () { p.name = S.freeName(db, p.name, p.id); save(); });
  }

  /* ---------- Dialog ---------- */
  function modal() {
    var m = ui.modal;
    if (!m) return '';
    var fresh = !m.seen; m.seen = true;
    return '<div class="veil' + (fresh ? ' fresh' : '') + '"><div class="sheet glass ' + (m.cls || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(m.title) + '"><h2>' + esc(m.title) + '</h2>' + (m.text ? '<p>' + esc(m.text) + '</p>' : '') + (m.html || '') +
      '<div class="' + (m.row ? 'choices' : 'stack') + '">' + m.buttons.map(function (b, i) { return btn('m', i, esc(b[0]), b[2] || ''); }).join('') + '</div></div></div>';
  }
  function ask(title, buttons, more) { ui.modal = Object.assign({ title: title, buttons: buttons }, more); }
  function addSheet() {
    var full = db.picked.length >= 8;
    ask('Wer spielt mit?', [['Fertig', function () {}]], { text: ui.added || (full ? 'Es können höchstens 8 gleichzeitig spielen.' : ''), focus: '#newname',
      html: '<form class="field"><input id="newname" name="n" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="Name" aria-label="Name"><button class="primary">Hinzufügen</button></form>' });
    ui.added = '';
  }

  /* Auswahl der Dartbots. Bleibt nach dem Antippen offen, damit man mehrere nehmen kann. */
  function botSheet(again) {
    function rows(l, top) {
      return '<div class="list">' + l.map(function (b, i) {
        var on = db.practice.bots.indexOf(b.id) >= 0;
        return btn('foe', b.id, avatar(b) + '<span class="txt pad-l"><b>' + esc(b.name) + '</b><small>' + (top ? 'Platz ' + (i + 1) + ' der Welt' : esc(b.text)) + '</small></span><b class="score">' + dec(b.avg, 0) + '</b><i class="tick">' + (on ? ic('check') : '') + '</i>',
          'cell foe' + (on ? ' chosen' : ''), ' style="' + tint(b.id) + '" aria-pressed="' + on + '"');
      }).join('') + '</div>';
    }
    ask('Dartbots', [['Fertig', function () {}, 'primary']], { cls: 'bots', seen: again,
      text: db.picked.length + db.practice.bots.length >= 8 ? 'Es können höchstens 8 gleichzeitig spielen.' : 'Die Zahl ist der ungefähre Average bei 501 mit Double Out.',
      html: '<h3>Für die Kneipe</h3>' + rows(B.FUN) + '<h3>Top 10 der Welt</h3>' + rows(B.TOP, true) +
        '<p class="foot">PDC-Rangliste vom ' + B.TOP_DATE + ', Averages der letzten zwölf Monate laut Darts Orakel. Computer mit der Stärke dieser Spieler. Sie haben mit dieser App nichts zu tun.</p>' });
  }

  /* Restpunkte so groß wie möglich: man liest sie aus gut zwei Metern Entfernung */
  var probe = document.getElementById('probe');
  function fit() {
    var box = el.querySelectorAll('.card .left'), size = 400, w = probe.offsetWidth / 100;
    [].forEach.call(box, function (b) { size = Math.min(size, b.clientHeight / 0.8, b.clientWidth / w); });
    if (box.length) el.querySelector('.scores').style.setProperty('--fit', Math.floor(size) + 'px');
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

  /* Hintergrund leuchtet in der Farbe dessen, der dran ist, und blendet beim Wechsel über */
  var glow = '';
  function ambient() {
    var ids = ui.view === 'train' && drill ? [drill.players[drill.over ? drill.leaders[0] : drill.turn].id] : ui.view === 'game' && state ? [state.players[state.winner >= 0 ? state.winner : state.turn].id] : ui.player ? [ui.player] : ui.view === 'tour' && db.tour ? [table(db.tour)[0].p.id] : ui.view === 'stats' && ui.range === 'night' && !ui.detail && V.games(db.history).length ? [evening(V.games(db.history)).lead[0].id] : db.picked;
    var a = ids.length ? colorOf(ids[0]) : COLORS[0], b = ids.length > 1 ? colorOf(ids[1]) : a, key = a[0] + '/' + b[0];
    root.style.setProperty('--ta', a[0]); root.style.setProperty('--tb', a[1]);
    if (key === glow) return;
    glow = key;
    var next = bg.children[bg.children[0].className ? 1 : 0], old = bg.children[next === bg.children[0] ? 1 : 0];
    next.style.cssText = '--a:' + a[0] + ';--b:' + b[0];
    next.className = 'show'; old.className = '';
  }
  function theme() {
    var t = db.settings.theme;
    if (t === 'auto') root.removeAttribute('data-look'); else root.setAttribute('data-look', t);
  }

  var was = {};
  function move(node, frames, ms, ease) {
    if (node && node.animate && !calm.matches) node.animate(frames, { duration: ms, easing: ease || 'cubic-bezier(.3,1.2,.4,1)' });
  }
  function motion() {
    var place = ui.view + '/' + (ui.detail || ui.player || '') + (state && state.winner >= 0 || drill && drill.over ? '/end' : '');
    if (was.place !== place) move(el.querySelector('.page,.game'), [{ opacity: 0, transform: 'translateY(14px) scale(.985)' }, { opacity: 1, transform: 'none' }], 320, 'cubic-bezier(.2,.8,.2,1)');
    var seen = {};
    [].forEach.call(el.querySelectorAll('.seg'), function (s) {
      var k = s.getAttribute('data-seg'), at = +s.getAttribute('data-at'), old = was.place === place && was.seg ? was.seg[k] : undefined;
      seen[k] = at;
      if (old !== undefined && old !== at && old >= 0) move(s.querySelector('.thumb'), [{ transform: 'translateX(' + (old - at) * 100 + '%)' }, { transform: 'none' }], 320);
    });
    var turn = ui.view === 'game' && state ? state.turn : ui.view === 'train' ? drill.turn : -1;
    if (was.place === place && turn >= 0 && was.turn !== turn) move(el.querySelector('.card.on'), [{ opacity: 0.4, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], 360);
    was = { place: place, seg: seen, turn: turn };
  }

  function render() {
    roll++;
    var f = document.activeElement, key = f && f.dataset && f.dataset.a ? '[data-a="' + f.dataset.a + '"][data-v="' + f.dataset.v + '"]' : null;
    if (ui.view !== 'game' && ui.view !== 'train') checkNew();
    theme(); ambient();
    var sheet = el.querySelector('.sheet.bots'), down = sheet ? sheet.scrollTop : 0;
    var y = ui.view === 'game' ? 0 : (el.querySelector('.people') || {}).scrollLeft;
    el.innerHTML = (ui.view === 'game' && state ? game() : ui.view === 'stats' ? stats() : ui.view === 'settings' ? settings() : ui.view === 'online' ? online() : ui.view === 'tour' && db.tour ? tour() : ui.view === 'practice' ? practice() : ui.view === 'train' && drill ? training() : R.page(ui.view) || home()) + modal();
    if (y && el.querySelector('.people')) el.querySelector('.people').scrollLeft = y;
    if (down && (sheet = el.querySelector('.sheet.bots'))) sheet.scrollTop = down;
    fit(); motion(); botNext();
    ui.fx = null;
    if (ui.roll) { countDown(ui.roll[0], ui.roll[1], ui.roll[2]); ui.roll = null; }
    var next = ui.modal ? el.querySelector(ui.modal.focus || '.sheet button, .sheet textarea') : key && el.querySelector(key);
    if (next) next.focus({ preventScroll: true });
  }

  /* Bildschirmfüllende Einblendung. Liegt neben der Oberfläche und übersteht deshalb das Neuzeichnen. */
  var splashEnd = 0;
  function splash(html, id, ms) {
    var box = document.getElementById('splash');
    box.innerHTML = '<div class="boom" style="' + tint(id) + ';animation-duration:' + ms + 'ms">' + html + '</div>';
    splashEnd = Date.now() + ms;
    var now = box.firstChild;
    setTimeout(function () { if (now.parentNode) now.parentNode.removeChild(now); }, ms);
  }
  function clearSplash() { document.getElementById('splash').innerHTML = ''; splashEnd = 0; }

  /* Der Computer wirft Pfeil für Pfeil, macht Pause bei offenem Dialog und wartet Einblendungen ab */
  var botTimer = 0;
  function botNext() {
    clearTimeout(botTimer);
    if (ui.view !== 'game' || ui.modal || !botTurn()) return;
    var first = !state.visit.darts.length;
    botTimer = setTimeout(function () {
      if (ui.view !== 'game' || ui.modal || !botTurn()) return;
      var p = state.players[state.turn], d = B.dart(state, B.levelOf(p.id));
      ui.hits = ui.hits.slice(0, state.visit.darts.length).concat({ x: d.x, y: d.y });
      if (first) ui.hits = ui.hits.slice(-1);
      commit(d.code);
      if (state.last && !ui.toast && state.winner < 0 && state.cfg.game === 'x01') toast(nameOf(p) + ' wirft ' + state.last.pts, p);
      render();
    }, Math.max(0, splashEnd - Date.now()) + (first ? 1100 : 750));
  }

  /* ---------- Spielzüge ---------- */
  /* Spielt Aufnahmen hintereinander, Schlüssel siehe script() in src/voice.js */
  function say(keys) { if (db.settings.voice) Sound.say(keys); }
  ['pointerup', 'touchend', 'click'].forEach(function (e) {
    document.addEventListener(e, function () { if (db.settings.voice) Sound.unlock(); }, true);
  });
  /* Spruch zu einer Spielsituation, als Ton und als Einblendung. Ohne Sprüche die schlichte Ansage, falls es eine gibt. */
  function joke(kind, p, always) {
    if (!kind) return null;
    if (!db.settings.quips) return window.Voice.LINES['x' + kind] ? Sound.line('x' + kind) : null;
    if (!always && Math.random() > (kind in window.Voice.ODDS ? window.Voice.ODDS[kind] : 1)) return null;
    var j = Sound.joke(kind);
    if (p) toast(j.text, p);
    return j.key;
  }
  /* Lange nichts passiert? Zweimal pro Zug nachfragen, dann Ruhe geben. */
  var idleTimer = 0;
  function idle(n) {
    clearTimeout(idleTimer);
    if (n > 2) return;
    idleTimer = setTimeout(function () {
      if (ui.view !== 'game' || !state || state.winner >= 0 || botTurn() || document.hidden) return;
      if (db.settings.quips && !ui.modal && !ui.num) { say([joke('idle', state.players[state.turn])]); render(); }
      idle(n + 1);
    }, n > 1 ? 180000 : 90000);
  }
  /* Spruch, wenn ein Mensch auf einem Doppel steht. Pro Spieler, Leg und Rest nur einmal. */
  function quipKey(p) { return [db.current.id, state.legNo, p.id, p.score].join(); }
  function fresh(p) {
    return db.settings.quips && state.cfg.game === 'x01' && state.cfg.out !== 'single' && p.open && !isBot(p.id) && !ui.quips[quipKey(p)] ? window.Voice.doubleFor(p.score) : 0;
  }
  function quip(p) {
    var d = fresh(p);
    if (!d) return null;
    ui.quips[quipKey(p)] = true;
    var q = Sound.quip(d);
    if (!ui.toast) toast(q.text, p);
    return q.key;
  }
  function toast(t, who) {
    ui.toast = { text: t, who: who }; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast = null; var n = el.querySelector('.toast'); if (n) n.remove(); }, 4500);
  }
  /* Als Gast geht die Eingabe erst an den Gastgeber und zählt, wenn sie von dort zurückkommt */
  function play(ev) {
    if (!mayThrow()) return;
    if (!isGuest()) { if (commit(ev) && room) room.publish(); return; }
    try { E.replay(db.current.cfg, db.current.events.concat(ev)); } catch (e) { ui.msg = e.message; return; }
    ui.sent = true; room.play(db.current, ev);
  }
  function takeBack() {
    /* Pfeile des Computers gehen mit zurück, bis wieder ein Mensch dran ist */
    do { db.current.events.pop(); state = E.replay(db.current.cfg, db.current.events); } while (botTurn() && db.current.events.length);
    clearSplash(); Sound.stop(); ui.hits.pop(); ui.msg = ''; ui.toast = null; closeAsk(); save(); idle(1);
    say([joke('undo')]);
  }
  function commit(ev) {
    clearSplash(); idle(1);
    var next, was = state, who = state.turn, before = state.players[who].score, wasLeg = state.legNo;
    try { next = E.replay(db.current.cfg, db.current.events.concat(ev)); } catch (e) { ui.msg = e.message; return false; }
    db.current.events.push(ev); state = next; ui.fx = null;
    if (state.cfg.game === 'x01' && state.legNo === wasLeg) ui.roll = [who, before, state.players[who].score]; ui.num = ''; ui.msg = ''; ui.mult = 'S'; ui.toast = null;
    var l = state.last, hero = state.players[who], says = [], up = state.players[state.turn], x01 = state.cfg.game === 'x01';
    if (navigator.vibrate) navigator.vibrate(8);
    if (l) {
      ui.hits = [];
      var by = state.players[l.player], kind = window.Voice.react(was, state, B.levelOf);
      who = nameOf(by);
      if (l.match) { ui.fx = 'win'; says = [Sound.name(who), joke(kind) || Sound.line('xmatch')]; }
      else if (l.leg) {
        says = [Sound.name(who), joke(kind) || Sound.line('xleg')];
        toast((l.set && state.cfg.sets > 1 ? 'Satz' : 'Leg') + ' für ' + who + ' mit ' + l.darts + ' Pfeilen' + (x01 ? ', Finish ' + l.from : ''), by);
      } else {
        if (l.pts === 180 && x01) splash('<b>180</b>', by.id, 1600);
        /* Steht der Nächste auf einem Doppel oder dieser im Madhouse, gehört dem die Bühne */
        var stage = before !== 2 && madhouse(by) || up && fresh(up);
        says = [l.bust || !x01 ? null : 'p' + l.pts, stage && !l.bust && l.pts !== 180 ? null : joke(kind, by)];
        if (!ui.toast && l.bust) toast(who + ' hat überworfen', by);
        if (!ui.toast && x01 && l.pts === 180) toast('180 für ' + who, by);
      }
    }
    if (before !== 2 && state.legNo === wasLeg && madhouse(hero)) {
      splash('<p class="welcome"><span>WELCOME</span><span>WELCOME</span><span>MEINE FREUNDE</span><small>' + esc(nameOf(hero)) + ' ist im Madhouse</small></p>', hero.id, 3000);
      says.push(Sound.line('welcome'));
    }
    /* Wer jetzt wirft und auf einem Finish steht, hört seinen Rest oder den Spruch zum Doppel */
    if (x01 && state.legNo === wasLeg && state.winner < 0) {
      var line = l || !madhouse(up) ? quip(up) : null;
      if (l && !isBot(up.id) && up.open && E.checkout(up.score, 3, state.cfg.out)) says.push(Sound.name(nameOf(up)), line || 'n' + up.score);
      else if (line) says.push(line);
    }
    if (says.length) say(says);
    save();
    return true;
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
      }), { row: true, text: 'Für die Doppelquote. In den Einstellungen abschaltbar.' });
    }
    play('#' + total);
  }
  function begin(cfg, info) {
    db.current = { id: S.uid(), at: Date.now(), cfg: cfg, events: [] };
    if (info) db.current.net = info;
    state = E.replay(cfg, []);
    ui.view = 'game'; ui.num = ''; ui.msg = ''; ui.toast = null; ui.hits = []; save(); wake(); idle(1);
    say([joke(cfg.players.some(function (p) { return p.id === 'bot-18'; }) ? 'startherm' : 'start')]);
  }
  /* Schreibt ein fertiges Spiel in die Statistik. Online-Mitspieler werden über ihre
     Kennung zugeordnet und sonst neu angelegt. Bei ähnlichen Namen fragt die App danach, wer es ist. */
  function record(g, foreign) {
    if (db.history.some(function (m) { return m.id === g.id; })) return false;
    var s = E.replay(g.cfg, g.events), cfg = g.cfg;
    if (s.winner < 0) return false;
    if (foreign) {
      var fresh = S.addPlayers(db, cfg.players);
      S.split(db, cfg);
      ui.unsure = (ui.unsure || []).concat(fresh.map(function (p) { return p.id; }));
    }
    db.history.push({ id: g.id, at: g.at, cfg: cfg, events: g.events, winner: s.winner, stats: s.players.map(function (p) { return p.st; }) });
    save(); R.sync();
    return true;
  }
  function archive() {
    var g = tourGame();
    if (g && state.winner >= 0) { g.r = state.players.map(function (p) { return p.st.legs; }); g.w = state.winner; }
    record(db.current, !!net());
    db.current = null; save();
  }
  function wake() {
    if (navigator.wakeLock && (ui.view === 'game' || ui.view === 'train') && !document.hidden) {
      navigator.wakeLock.request('screen').then(function (l) { if (lock) lock.release(); lock = l; }, function () {});
    }
  }
  function home_() { clearSplash(); if (room) room.close(); room = null; ui.view = 'home'; state = drill = null; if (lock) { lock.release(); lock = null; } }
  function cancel() { return ['Abbrechen', function () {}]; }

  var act = {
    view: function (v) { ui.view = v; ui.msg = ''; if (v === 'online' && room && room.publish) room.publish(); ui.detail = ui.player = null; window.scrollTo(0, 0); },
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
      if (room) { ui.view = 'online'; return; }
      var cfg = Object.assign(setupCfg(), { players: myPlayers() });
      if (db.current) return ask('Laufendes Spiel verwerfen?', [['Verwerfen und neu starten', function () { begin(cfg); }, 'primary'], cancel()], { text: 'Es fließt dann nicht in die Statistik ein.' });
      begin(cfg);
    },
    resume: function () {
      state = E.replay(db.current.cfg, db.current.events); ui.view = 'game'; wake();
      if (net() && !room && N.available()) { if (isGuest()) openGuest(net()); else openHost(net()); }
    },
    host: function () { discard(function () { openHost({ role: 'host', code: N.newCode(), secret: N.newToken(), me: myPlayers() }); }); },
    netstart: function () {
      var cfg = Object.assign(setupCfg(), { players: room.players().map(function (p) { return { id: p.id, name: p.name }; }) });
      room.info.members = room.saved();
      begin(cfg, room.info); room.publish();
    },
    kick: function (id) { room.kick(id); },
    netshuffle: function () { room.shuffle(); },
    leave: function () { leave(); },
    share: function () {
      var url = (location.protocol === 'https:' ? location.origin + location.pathname : PAGE) + '#raum=' + room.code, text = 'Komm in meinen Dart-Raum, Code ' + code(room.code) + ':';
      var show = function () { ask('Einladung', [['Schließen', function () {}, 'primary']], { text: 'Schick diesen Text weiter.', html: '<textarea id="data" readonly aria-label="Einladung">' + esc(text + ' ' + url) + '</textarea>' }); render(); };
      if (navigator.share) navigator.share({ text: text, url: url }).catch(function (e) { if (e.name !== 'AbortError') show(); });
      else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + url).then(function () { ask('Einladung kopiert', [['OK', function () {}, 'primary']], { text: 'Füg sie in eurem Chat ein.' }); render(); }, show);
      else show();
    },
    undo: function () {
      if (ui.num) { ui.num = ''; return; }
      if (!mayUndo()) return;
      if (isGuest()) { ui.sent = true; room.undo(db.current); return; }
      takeBack(); if (room) room.publish();
    },
    menu: function () {
      ask('Spiel', [
        ['Weiterspielen', function () {}, 'primary'],
        ['Zwischenstand', function () {
          ask('Zwischenstand', [['Schließen', function () {}]], { html: compare(state.cfg.game, state.players, state.players.map(function (p) { return p.st; })) });
        }],
        [db.settings.voice ? 'Ansage ausschalten' : 'Ansage einschalten', function () { act.toggle('voice'); }],
        ['Zur Startseite', home_],
        ['Spiel abbrechen', function () {
          ask('Spiel wirklich abbrechen?', [['Abbrechen und löschen', function () { leave(); db.current = null; save(); home_(); }, 'danger'], ['Weiterspielen', function () {}]], { text: 'Es fließt dann nicht in die Statistik ein.' + (net() ? (isGuest() ? ' Die anderen können ohne dich nicht weiterspielen.' : ' Der Raum wird für alle geschlossen.') : '') });
        }, 'danger']], { text: 'Auf der Startseite bleibt das Spiel gespeichert.' });
    },
    add: addSheet,
    rules: function () { ui.rules = !ui.rules; }, range: function (v) { ui.range = v; }, picture: sharePicture,
    tonight: function () { ui.range = 'night'; act.view('stats'); },
    install: function () { var e = installer; installer = null; if (e) e.prompt(); },
    bots: function () { botSheet(); },
    foe: function (id) {
      var l = db.practice.bots, i = l.indexOf(id);
      if (i >= 0) l.splice(i, 1); else if (l.length < 7 && l.length + db.picked.length < 8) l.push(id);
      save(); botSheet(true);
    },
    drop: function (id) { db.practice.bots = db.practice.bots.filter(function (x) { return x !== id; }); save(); },
    kind: function (v) { db.practice.kind = v; save(); }, first: function (v) { db.practice.first = v; save(); },
    field: function (v) { db.practice.field = v; save(); }, bull: function () { db.practice.bull = !db.practice.bull; save(); },
    level: function (v) { db.practice.level = v; save(); }, rounds: function (v) { db.practice.rounds = +v; save(); },
    botstart: function () {
      if (room) { ui.view = 'online'; return; }
      var me = myPlayers(), foes = db.practice.bots.map(function (id) { return { id: id, name: byId(id).name }; });
      var cfg = Object.assign(setupCfg(), { players: db.practice.first === 'bot' ? foes.concat(me) : me.concat(foes) });
      discard(function () { begin(cfg); });
    },
    drillstart: function () {
      if (room) { ui.view = 'online'; return; }
      var go = function () { drillBegin(drillCfg()); };
      if (!db.practice.current) return go();
      ask('Laufendes Training verwerfen?', [['Verwerfen und neu starten', go, 'primary'], cancel()], { text: 'Es zählt dann nicht für die Bestwerte.' });
    },
    drillresume: function () { var c = db.practice.current; drill = P.replay(c.cfg, c.events); ui.view = 'train'; ui.toast = null; wake(); },
    hit: drillThrow,
    drillundo: function () {
      var c = db.practice.current;
      if (!c.events.length) return;
      c.events.pop(); drill = P.replay(c.cfg, c.events); ui.toast = null; save();
    },
    drillmenu: function () {
      ask('Training', [['Weitertrainieren', function () {}, 'primary'],
        [db.settings.voice ? 'Ansage ausschalten' : 'Ansage einschalten', function () { act.toggle('voice'); }],
        ['Zurück zu Practice', toPractice],
        ['Training abbrechen', function () { db.practice.current = null; save(); toPractice(); }, 'danger']], { text: 'Unter „Practice“ bleibt das Training gespeichert. Abgebrochen zählt es nicht.' });
    },
    drillfinish: function () { drillArchive(); toPractice(); },
    drillagain: function () {
      var c = drill.cfg, ps = c.players.slice(1).concat(c.players[0]);
      drillArchive(); drillBegin(Object.assign({}, c, { players: ps }, c.kind === 'target' ? { targets: P.draw(c.level, c.targets.length) } : {})); window.scrollTo(0, 0);
    },
    tour: function () {
      if (db.tour) return act.view('tour');
      var ids = db.picked;
      if (ids.length < 3) return ask('Turnier', [['OK', function () {}, 'primary']], { text: 'Wähle oben mindestens drei Spieler aus. Dann spielt jeder einmal gegen jeden, und die Tabelle führt sich von selbst.' });
      var n = ids.length * (ids.length - 1) / 2;
      ask('Turnier starten?', [['Turnier starten', function () {
        db.tour = { players: myPlayers(), cfg: setupCfg(), games: pairings(ids.length) }; save(); toTour();
      }, 'primary'], cancel()], { text: ids.length + ' Spieler, ' + n + ' Spiele, ' + cfgText(db.setup) + '. Der Computer spielt nicht mit.' });
    },
    tourplay: function () {
      if (tourRunning()) return act.resume();
      if (room) { ui.view = 'online'; return; }
      discard(function () {
        var t = db.tour, g = t.games.filter(function (x) { return !x.r; })[0];
        begin(Object.assign({}, t.cfg, { players: [t.players[g.a], t.players[g.b]] })); g.id = db.current.id; save();
      });
    },
    tourend: function () {
      var open = db.tour.games.some(function (g) { return !g.r; });
      var end = function () { if (tourRunning()) db.current = null; db.tour = null; save(); home_(); };
      if (!open) return end();
      ask('Turnier abbrechen?', [['Turnier abbrechen', end, 'danger'], ['Weiterspielen', function () {}]], { text: 'Die Tabelle geht verloren. Fertige Spiele bleiben in der Statistik.' });
    },
    toggle: function (k) { db.settings[k] = !db.settings[k]; save(); if (k === 'voice') { if (db.settings.voice) say([Sound.line('hello')]); else Sound.stop(); } },
    theme: function (v) { db.settings.theme = v; save(); },
    input: function (v) {
      if (v === 'sum' && state.visit.darts.length) { toast('Summe geht wieder ab der nächsten Aufnahme', state.players[state.turn]); }
      db.settings.input = v; ui.num = ''; ui.msg = ''; save();
    },
    mult: function (v) { ui.mult = v; },
    num: function (v) { play(ui.mult + v); },
    dart: function (v) { if (ui.view === 'train') drillThrow(P.counts(P.goal(drill, drill.turn), v) ? 'H' : 'M'); else play(v); },
    digit: function (v) { ui.msg = ''; var n = (ui.num + v).replace(/^0+(?=\d)/, ''); if (n.length <= 3) ui.num = n; },
    del: function () { ui.num = ui.num.slice(0, -1); },
    quick: function (v) { ui.msg = ''; submitSum(+v); },
    ok: function (v) { submitSum(v === 'bust' ? 0 : +ui.num || 0); },
    rematch: function () {
      var c = Object.assign({}, state.cfg, { players: state.cfg.players.slice(1).concat(state.cfg.players[0]) });
      var info = net();
      if (info) ui.prev = plain(db.current);
      archive(); begin(c, info); if (room) room.publish();
    },
    finish: function () {
      var t = !!tourGame(), bots = state.players.some(function (p) { return isBot(p.id); });
      archive(); leave(); if (t) toTour(); else if (bots) toPractice(); else home_();
    },
    detail: function (v) { ui.detail = v; window.scrollTo(0, 0); }, player: function (v) { if (!byId(v)) return; ui.player = v; window.scrollTo(0, 0); },
    back: function () { if (ui.view === 'round' || ui.view === 'privacy') return act.view('settings'); ui.detail = ui.player = null; },
    delmatch: function (id) {
      if (!A.mayDelete(id)) return ask('Das Spiel gehört der Runde', [['OK', function () {}]], { text: 'Löschen kann es nur, wer es eingetragen hat, oder wer die Runde leitet.' });
      ask('Spiel löschen?', [['Löschen', function () { db.history = db.history.filter(function (m) { return m.id !== id; }); ui.detail = null; save(); A.deleted(id); R.sync(); }, 'danger'], cancel()], { text: 'Es verschwindet auch aus der Statistik' + (A.me() ? ', bei allen in der Runde.' : '.') });
    },
    twin: function (id) {
      var p = byId(id), list = visible().filter(function (q) { return q !== p; }), free = list.filter(function (q) { return !S.met(db, id, q.id); });
      ask('Wer ist ' + p.name + ' wirklich?', [cancel()], { text: free.length ? 'Alle Spiele von ' + p.name + ' zählen dann für diesen Spieler. Du kannst es später wieder trennen.' : 'Hier kommt niemand infrage.' + (list.length ? ' Wer schon gegen ' + p.name + ' gespielt hat, ist jemand anderes.' : ''),
        html: free.length ? '<div class="list pick">' + free.map(function (q) { return btn('merge', q.id, avatar(q) + '<span class="txt pad-l"><b>' + esc(q.name) + '</b></span>', 'cell'); }).join('') + '</div>' : '' });
    },
    merge: function (id) {
      var from = ui.player;
      ui.modal = null;
      /* Wen die Runde kennt, führt der Server zusammen, damit es auf allen Geräten gilt */
      if (A.known(from) && A.known(id)) return R.change('merge', { id: from, into: id }, function () { ui.player = byId(id).id; });
      if (A.known(from)) { var t = from; from = id; id = t; }
      if (S.merge(db, from, id)) { ui.player = byId(id).id; save(); window.scrollTo(0, 0); R.sync(); }
    },
    unmerge: function (id) {
      var p = db.players.filter(function (q) { return q.id === id; })[0];
      if (A.known(id)) return R.change('merge', { id: id, into: null });
      delete p.into; p.hidden = false; p.name = S.freeName(db, p.name, p.id); save();
    },
    hide: function (id) {
      ask('Spieler entfernen?', [['Entfernen', function () { byId(id).hidden = true; db.picked = db.picked.filter(function (x) { return x !== id; }); ui.player = null; save(); }, 'danger'], cancel()],
        { text: 'Alte Spiele bleiben erhalten. Wer den Namen wieder einträgt, bekommt seine Statistik zurück.' });
    },
    export: function () {
      ask('Daten kopieren', [['Kopieren', function () {
        var t = el.querySelector('textarea'); t.select();
        var done = function () { ask('Kopiert', [['OK', function () {}]]); render(); };
        var old = function () { if (document.execCommand('copy')) done(); };
        ui.keep = true;
        if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(done, old); else old();
      }, 'primary'], ['Schließen', function () {}]], { html: '<textarea id="data" readonly aria-label="Daten">' + esc(S.exportText(db)) + '</textarea>' });
    },
    import: function () {
      ask('Daten einfügen', [['Übernehmen', function () {
        var players = db.players, history = db.history, log = db.practice.log;
        try {
          var n = S.importText(db, el.querySelector('textarea').value.trim());
          if (!S.save(db)) {
            db.players = players; db.history = history; db.practice.log = log; save();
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

  /* Profil und Runde, siehe round.js */
  R.init({ db: db, ui: ui, save: save, render: render, ask: ask, btn: btn, ic: ic, esc: esc, avatar: avatar, tabs: tabs, backBar: backBar, byId: byId, visible: visible, cancel: cancel, page: PAGE });
  Object.assign(act, R.act);

  el.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    if (!b && e.target.classList.contains('veil') && !ui.modal.row && !ui.modal.must) { ui.modal = null; return render(); }
    if (!b || b.disabled) return;
    var svg = b.ownerSVGElement;
    if (svg && state && svg.getScreenCTM) {
      var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      p = p.matrixTransform(svg.getScreenCTM().inverse());
      ui.hits = ui.hits.slice(0, state.visit.darts.length).concat({ x: p.x.toFixed(1), y: p.y.toFixed(1) });
    }
    if (b.dataset.a !== 'm') clearSplash();
    act[b.dataset.a](b.dataset.v); render();
  });
  el.addEventListener('submit', function (e) {
    e.preventDefault();
    if (R.submit(e.target)) return render();
    var name = S.cleanName(e.target.n.value);
    if (!name) return;
    if (e.target.classList.contains('join')) { joinRoom(name); return render(); }
    var twin = db.players.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })[0], hit = twin && byId(twin.id);
    if (e.target.classList.contains('rename')) {
      var me = byId(ui.player);
      if ((!hit || hit === me) && A.known(me.id)) return R.change('rename', { id: me.id, name: name }), render();
      if (!hit || hit === me) me.name = name;
      else if (S.met(db, me.id, hit.id)) ask('Den Namen gibt es schon', [['OK', function () {}]], { text: 'Die beiden haben schon gegeneinander gespielt, also braucht jeder einen eigenen Namen.' });
      else askTwin(name, hit, function () { act.merge(hit.id); }, function () {});
      save(); return render();
    }
    var add = function (p) {
      p.hidden = false;
      if (db.picked.indexOf(p.id) < 0 && db.picked.length < 8) db.picked.push(p.id);
      ui.added = p.name + (db.picked.indexOf(p.id) < 0 ? ' ist angelegt. Es spielen schon 8.' : ' ist dabei.');
      addSheet(); save();
    };
    var make = function () { var p = { id: S.uid(), name: name }; db.players.push(p); return p; };
    var like = hit || S.lookalike(db, name);
    if (hit || !like) add(hit || make());
    /* Der zweite Name bleibt bekannt, damit die Frage nur einmal kommt */
    else askTwin(name, like, function () { make().into = like.id; add(like); }, function () { add(make()); });
    render();
  });
  document.addEventListener('keydown', function (e) {
    if (ui.view !== 'game' || !state || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (ui.modal) {
      var hit = /^\d$/.test(e.key) && ui.modal.row ? ui.modal.buttons.map(function (b) { return parseInt(b[0], 10); }).indexOf(+e.key) : -1;
      if (hit >= 0) { act.m(hit); render(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { act.undo(); e.preventDefault(); return render(); }
    if (e.ctrlKey || e.metaKey || e.altKey || state.winner >= 0 || !mayThrow() || state.cfg.game !== 'x01' || db.settings.input !== 'sum' || state.visit.darts.length) return;
    if (/^\d$/.test(e.key)) act.digit(e.key);
    else if (e.key === 'Backspace') act.del();
    else if (e.key === 'Enter' && ui.num) act.ok();
    else return;
    e.preventDefault(); render();
  });
  document.addEventListener('visibilitychange', function () { wake(); if (room && !document.hidden) room.wake(); if (!document.hidden) R.sync(); });
  window.addEventListener('online', function () { if (room) room.wake(); R.sync(); });
  window.addEventListener('hashchange', function () { if (ui.view !== 'game' && ui.view !== 'train' && invited()) render(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel=manifest]')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  save();
  if (!invited() && db.current && (db.current.events.length || net())) act.resume();
  else if (ui.view === 'home' && db.practice.current && db.practice.current.events.length) act.drillresume();
  render();
})();
