/* Speichert alles lokal auf dem Gerät. Ohne Speicherzugriff läuft die App trotzdem, nur ohne Gedächtnis. */
(function (root) {
  'use strict';
  var KEY = 'dart.v1';

  function fresh() {
    return { v: 1, players: [], picked: [], current: null, tour: null, history: [], practice: freshPractice(),
      setup: { game: 'x01', start: 501, in: 'single', out: 'double', variant: 'standard', legs: 2, sets: 1 },
      settings: { input: 'sum', askDoubles: true, voice: false, quips: true, theme: 'auto' } };
  }

  /* Practice-Bereich: letzte Auswahl, laufendes Training und Ergebnisse (log) für die Bestwerte */
  function freshPractice() {
    return { kind: 'bots', bots: [], first: 'me', field: 'any', bull: true, level: 'easy', rounds: 10, current: null, log: [] };
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Prüfung ----------
     Alles, was aus dem Speicher oder aus einer eingefügten Sicherung kommt, gilt als fremd.
     Unbekannte Werte fliegen raus, bevor die Oberfläche sie sieht. Neue Spielarten hier eintragen. */
  var MAX_TEXT = 4e6, MAX_EVENTS = 20000;

  function whole(x, min, max) { return typeof x === 'number' && x % 1 === 0 && x >= min && x <= max; }
  function oneOf(x, list) { return list.indexOf(x) >= 0; }
  /* Kennungen der Form bot-45 gehören dem Computergegner (src/bot.js) und nie einem Menschen */
  function isBot(id) { return /^bot-/.test(id); }
  function goodId(x) { return typeof x === 'string' && /^[\w-]{1,40}$/.test(x); }
  function list(x) { return Array.isArray(x) ? x : []; }

  /* Ohne Steuerzeichen und Zeichen, die die Schreibrichtung umdrehen oder unsichtbar sind */
  function cleanName(x) {
    if (typeof x !== 'string') return '';
    return x.slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20);
  }
  function cleanPlayer(p) {
    var name = p && cleanName(p.name);
    if (!name || !goodId(p.id)) return null;
    var r = { id: p.id, name: name, hidden: !!p.hidden };
    if (goodId(p.into) && p.into !== p.id) r.into = p.into;
    return r;
  }

  /* ---------- Doppelte Spieler ----------
     Zusammenführen ändert keine Spiele: Der Doppelgänger zeigt mit "into" auf den Spieler, für den er zählt.
     So bleiben alte Kennungen und Schreibweisen bekannt, und Trennen geht jederzeit. */
  function find(players, id) { return players.filter(function (p) { return p.id === id; })[0]; }
  function rootOf(players, id) {
    var p = find(players, id), n = 0;
    while (p && p.into && n++ < 50) { var q = find(players, p.into); if (!q) break; p = q; }
    return p;
  }
  function rootId(players, id) { var p = rootOf(players, id); return p ? p.id : id; }
  /* Verweise ins Leere und Kreise lösen */
  function untangle(players) {
    players.forEach(function (p) {
      var q = p, n = 0;
      while (q && q.into && n++ < 50) q = find(players, q.into);
      if (!q || n > 50) delete p.into;
    });
    return players;
  }
  /* Wer gegeneinander gespielt hat, ist nicht dieselbe Person */
  function met(d, a, b) {
    a = rootId(d.players, a); b = rootId(d.players, b);
    return a !== b && d.history.concat(d.current || [], d.tour ? { cfg: d.tour } : []).some(function (m) {
      var ids = m.cfg.players.map(function (p) { return rootId(d.players, p.id); });
      return ids.indexOf(a) >= 0 && ids.indexOf(b) >= 0;
    });
  }
  function merge(d, from, to) {
    var a = rootOf(d.players, from), b = rootOf(d.players, to);
    if (!a || !b || a === b || met(d, a.id, b.id)) return false;
    a.into = b.id;
    d.picked = d.picked.map(function (id) { return rootId(d.players, id); }).filter(function (id, i, all) { return all.indexOf(id) === i; });
    return true;
  }
  /* Stehen beide in einem Spiel, war das Zusammenführen falsch */
  function split(d, cfg) {
    var seen = Object.create(null);
    cfg.players.forEach(function (p) {
      var id = rootId(d.players, p.id);
      if (seen[id]) {
        var wrong = [seen[id], p.id].filter(function (x) { return x !== id; })[0], w = wrong && find(d.players, wrong);
        if (w) delete w.into;
      }
      seen[id] = p.id;
    });
  }
  function words(name) {
    var t = name.toLowerCase();
    if (t.normalize) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return t.replace(/ß/g, 'ss').split(/[^a-z0-9]+/).filter(function (w) { return w && !/^\d+$/.test(w); });
  }
  /* Könnten zwei Namen denselben Menschen meinen? "Flo" und "Florian" ja, "Max M." und "Max B." nein */
  function similar(a, b) {
    if (a.toLowerCase() === b.toLowerCase()) return true;
    var x = words(a), y = words(b);
    if (!x.length || !y.length) return false;
    if (x[1] && y[1] && x[1].indexOf(y[1]) !== 0 && y[1].indexOf(x[1]) !== 0) return false;
    var s = x[0].length <= y[0].length ? x[0] : y[0], l = s === x[0] ? y[0] : x[0];
    return s === l || (s.length >= 3 && l.indexOf(s) === 0) || (s.length >= 5 && typo(s, l));
  }
  /* Genau ein Buchstabe anders, zu viel oder vertauscht */
  function typo(s, l) {
    var i = 0;
    if (l.length - s.length > 1) return false;
    while (i < s.length && s[i] === l[i]) i++;
    if (s.length < l.length) return s.slice(i) === l.slice(i + 1);
    return s.slice(i + 1) === l.slice(i + 1) || (s[i] === l[i + 1] && s[i + 1] === l[i] && s.slice(i + 2) === l.slice(i + 2));
  }
  /* Der beste Treffer für einen Namen unter den sichtbaren Spielern, genaue Treffer zuerst */
  function lookalike(d, name, not) {
    var c = d.players.filter(function (p) {
      var r = rootOf(d.players, p.id);
      return similar(p.name, name) && !(not && (r.id === rootId(d.players, not) || met(d, r.id, not)));
    });
    var hit = c.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })[0] || c[0];
    return hit ? rootOf(d.players, hit.id) : null;
  }
  /* Ein freier Name für jemanden, der nur zufällig gleich heißt */
  function freeName(d, name, id) {
    var n = 2, t = name;
    var taken = function (p) { return p.id !== id && p.name.toLowerCase() === t.toLowerCase(); };
    while (d.players.some(taken)) t = name.slice(0, 17) + ' ' + n++;
    return t;
  }
  function cleanCfg(c) {
    if (!c || !whole(c.legs, 1, 15) || !whole(c.sets, 1, 15) || !Array.isArray(c.players) || !c.players.length || c.players.length > 8) return null;
    var r = { game: c.game, legs: c.legs, sets: c.sets, players: c.players.map(cleanPlayer) };
    if (!r.players.every(Boolean)) return null;
    r.players = r.players.map(function (p) { return { id: p.id, name: p.name }; });
    if (c.game === 'x01') {
      if (!whole(c.start, 2, 1001) || !oneOf(c.in, ['single', 'double']) || !oneOf(c.out, ['single', 'double', 'master'])) return null;
      r.start = c.start; r.in = c.in; r.out = c.out;
    } else if (c.game === 'cricket' && oneOf(c.variant, ['standard', 'cutthroat'])) r.variant = c.variant;
    else return null;
    return r;
  }
  function cleanTime(x) { return whole(x, 0, 8.64e15) ? x : 0; }
  function cleanEvents(x) {
    return Array.isArray(x) && x.length <= MAX_EVENTS && x.every(function (e) { return typeof e === 'string' && e.length <= 8; }) ? x : null;
  }
  function cleanStats(t) {
    var r = root.Engine.emptyStats();
    Object.keys(r).forEach(function (k) { if (t && whole(t[k], 0, 1e9)) r[k] = t[k]; });
    return r;
  }
  function cleanMatch(m) {
    var cfg = m && cleanCfg(m.cfg), ev = m && cleanEvents(m.events);
    if (!cfg || !ev || !goodId(m.id) || !whole(m.winner, 0, cfg.players.length - 1) || list(m.stats).length !== cfg.players.length) return null;
    return { id: m.id, at: cleanTime(m.at), cfg: cfg, events: ev, winner: m.winner, stats: m.stats.map(cleanStats) };
  }
  function cleanCurrent(c) {
    var cfg = c && cleanCfg(c.cfg), ev = c && cleanEvents(c.events);
    if (!cfg || !ev || !goodId(c.id)) return null;
    try { root.Engine.replay(cfg, ev); } catch (e) { return null; }
    var r = { id: c.id, at: cleanTime(c.at), cfg: cfg, events: ev };
    if (c.net !== undefined) { r.net = cleanNet(c.net); if (!r.net) return null; }
    return r;
  }
  /* Zugang zum Raum eines Online-Spiels, damit es nach dem Neuladen weitergeht. Bleibt auf dem Gerät. */
  function cleanPlayers(l) {
    var r = list(l).map(cleanPlayer), seen = Object.create(null);
    if (!r.length || r.length > 8 || !r.every(function (p) { return p && !seen[p.id] && (seen[p.id] = true); })) return null;
    return r.map(function (p) { return { id: p.id, name: p.name }; });
  }
  function goodToken(x) { return typeof x === 'string' && /^[A-Z2-9]{24}$/.test(x); }
  function cleanNet(n) {
    var me = n && cleanPlayers(n.me);
    if (!me || !oneOf(n.role, ['host', 'guest']) || !/^[A-Z2-9]{8}$/.test(n.code) || !goodToken(n.secret)) return null;
    return { role: n.role, code: String(n.code), secret: n.secret, me: me, members: list(n.members).map(function (m) {
      var ps = m && goodToken(m.token) && cleanPlayers(m.players);
      return ps ? { token: m.token, players: ps } : null;
    }).filter(Boolean).slice(0, 8) };
  }
  function pickValid(base, raw, rules) {
    Object.keys(rules).forEach(function (k) { if (raw && rules[k](raw[k])) base[k] = raw[k]; });
    return base;
  }
  function among(l) { return function (x) { return oneOf(x, l); }; }
  function upTo15(x) { return whole(x, 1, 15); }

  function human(p) { return !!p && !isBot(p.id); }
  function cleanTour(t) {
    var ps = t && cleanPlayers(t.players), cfg = ps && ps.length > 2 && ps.every(human) && cleanCfg(Object.assign({}, t.cfg, { players: ps }));
    if (!cfg) return null;
    delete cfg.players;
    var n = ps.length, games = list(t.games).map(function (g) {
      if (!g || !whole(g.a, 0, n - 1) || !whole(g.b, 0, n - 1) || g.a === g.b) return null;
      var r = { a: g.a, b: g.b };
      if (goodId(g.id)) r.id = g.id;
      if (list(g.r).length === 2 && g.r.every(function (x) { return whole(x, 0, 999); }) && whole(g.w, 0, 1)) { r.r = g.r.slice(); r.w = g.w; }
      return r;
    });
    return games.length === n * (n - 1) / 2 && games.every(Boolean) ? { players: ps, cfg: cfg, games: games } : null;
  }

  function cleanTraining(c) {
    var g = c && c.cfg, ps = g && cleanPlayers(g.players), ev = c && cleanEvents(c.events), P = root.Practice, cfg;
    if (!ps || !ps.every(human) || !ev || !goodId(c.id)) return null;
    if (g.kind === 'clock' && oneOf(g.field, P.FIELDS) && typeof g.bull === 'boolean') cfg = { kind: g.kind, field: g.field, bull: g.bull, players: ps };
    else if (g.kind === 'target' && oneOf(g.level, P.LEVELS) && oneOf(list(g.targets).length, P.ROUNDS) && g.targets.every(P.validGoal)) cfg = { kind: g.kind, level: g.level, targets: g.targets.slice(), players: ps };
    else return null;
    try { P.replay(cfg, ev); } catch (e) { return null; }
    return { id: c.id, at: cleanTime(c.at), cfg: cfg, events: ev };
  }
  var MAX_LOG = 1000;
  function cleanLog(l) {
    var seen = Object.create(null);
    return list(l).map(function (r) {
      if (!r || !goodId(r.id) || !goodId(r.p) || isBot(r.p) || !root.Practice.validKey(r.k) || !whole(r.v, 0, 1e6) || seen[r.id + '/' + r.p]) return null;
      seen[r.id + '/' + r.p] = true;
      return { id: r.id, at: cleanTime(r.at), k: r.k, p: r.p, v: r.v };
    }).filter(Boolean).sort(function (a, b) { return a.at - b.at; }).slice(-MAX_LOG);
  }
  function cleanBots(l) { return list(l).filter(function (id, i, all) { return all.indexOf(id) === i && root.Bot.find(id); }).slice(0, 7); }
  function cleanPractice(raw, picked) {
    var P = root.Practice, r = pickValid(freshPractice(), raw, { kind: among(['bots', 'clock', 'target']), first: among(['me', 'bot']), field: among(P.FIELDS), bull: among([true, false]), level: among(P.LEVELS), rounds: among(P.ROUNDS) });
    /* Bis zur Einführung des Practice-Bereichs standen gewählte Computergegner zwischen den Spielern */
    r.bots = cleanBots(raw ? raw.bots : picked);
    r.current = cleanTraining(raw && raw.current);
    r.log = cleanLog(raw && raw.log);
    return r;
  }

  function clean(raw) {
    var d = Object.assign(fresh(), raw), base = fresh();
    d.players = untangle(list(raw.players).map(cleanPlayer).filter(human));
    d.history = list(raw.history).map(cleanMatch).filter(Boolean);
    d.picked = list(raw.picked).filter(function (id, i, all) {
      return all.indexOf(id) === i && d.players.some(function (p) { return p.id === id && !p.into; });
    }).slice(0, 8);
    d.tour = cleanTour(raw.tour);
    d.practice = cleanPractice(raw.practice, raw.picked);
    d.current = cleanCurrent(raw.current);
    d.setup = pickValid(base.setup, raw.setup, { game: among(['x01', 'cricket']), start: among([301, 501, 701]), in: among(['single', 'double']),
      out: among(['single', 'double', 'master']), variant: among(['standard', 'cutthroat']), legs: upTo15, sets: upTo15 });
    d.settings = pickValid(base.settings, raw.settings, { input: among(['sum', 'keys', 'board']), askDoubles: among([true, false]), voice: among([true, false]), quips: among([true, false]), theme: among(['auto', 'light', 'dark']) });
    return d;
  }

  function load() {
    var text = null, raw = null, d = fresh();
    try { text = localStorage.getItem(KEY); raw = JSON.parse(text); } catch (e) { /* leerer, kaputter oder gesperrter Speicher */ }
    if (raw && raw.v === 1) d = clean(raw);
    /* Geht beim Prüfen etwas verloren, bleibt das Original als Kopie liegen */
    var lost = text && (!raw || raw.v !== 1 || d.players.length !== list(raw.players).length || d.history.length !== list(raw.history).length || (raw.current && !d.current));
    if (lost) try { localStorage.setItem(KEY + '.defekt', text); } catch (e) { /* kein Platz */ }
    return d;
  }

  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  }

  function exportText(d) {
    return JSON.stringify({ app: 'dart', v: 1, players: d.players, history: d.history, practice: d.practice.log });
  }

  /* Führt eine Sicherung mit den vorhandenen Daten zusammen. Gleiche Namen gelten als dieselbe Person,
     außer die beiden haben schon gegeneinander gespielt. */
  function importText(d, text) {
    if (text.length > MAX_TEXT) throw new Error('Sicherung zu groß');
    var x = JSON.parse(text);
    if (!x || x.app !== 'dart' || !Array.isArray(x.players) || !Array.isArray(x.history)) throw new Error('Keine gültige Sicherung');
    var had = d.players, t = { players: d.players.map(function (p) { return Object.assign({}, p); }), history: d.history.slice(), current: d.current, tour: d.tour, picked: d.picked };
    var added = addPlayers(t, x.players), n = addMatches(t, x.history);
    added.forEach(function (p) {
      var twin = !p.into && had.filter(function (q) { return q.name.toLowerCase() === p.name.toLowerCase(); })[0];
      if (twin && !merge(t, p.id, twin.id)) p.name = freeName(t, p.name, p.id);
    });
    d.players = t.players; d.history = t.history; d.picked = t.picked;
    d.practice.log = cleanLog(d.practice.log.concat(list(x.practice)));
    return n;
  }
  /* Neue Spieler anlegen und fremde Zusammenführungen übernehmen, wo hier noch nichts entschieden ist */
  function addPlayers(d, raw) {
    var fresh = [];
    raw.map(cleanPlayer).filter(human).forEach(function (p) {
      var old = find(d.players, p.id);
      if (!old) { d.players.push(p); fresh.push(p); } else if (p.into && !old.into) old.into = p.into;
    });
    untangle(d.players);
    d.picked = d.picked.map(function (id) { return rootId(d.players, id); }).filter(function (id, i, all) { return all.indexOf(id) === i; });
    return fresh;
  }
  /* Ergebnis und Statistik neu berechnen, damit eine kaputte oder gefälschte Datei nichts verfälscht */
  function addMatches(d, raw) {
    var known = Object.create(null), n = 0;
    d.history.forEach(function (h) { known[h.id] = true; });
    raw.forEach(function (m) {
      var cfg = m && cleanCfg(m.cfg), ev = m && cleanEvents(m.events), s;
      if (!cfg || !ev || !goodId(m.id) || known[m.id]) return;
      try { s = root.Engine.replay(cfg, ev); } catch (e) { return; }
      if (s.winner < 0) return;
      known[m.id] = true; n++;
      split(d, cfg);
      d.history.push({ id: m.id, at: cleanTime(m.at), cfg: cfg, events: ev, winner: s.winner, stats: s.players.map(function (p) { return p.st; }) });
    });
    d.history.sort(function (a, b) { return a.at - b.at; });
    return n;
  }

  root.Store = { load: load, save: save, uid: uid, cleanName: cleanName, cleanPlayers: cleanPlayers, cleanCfg: cleanCfg, goodId: goodId, cleanTime: cleanTime, goodToken: goodToken, exportText: exportText, importText: importText, isBot: isBot,
    rootOf: rootOf, rootId: rootId, met: met, merge: merge, split: split, untangle: untangle, similar: similar, lookalike: lookalike, freeName: freeName, addPlayers: addPlayers, addMatches: addMatches };
})(typeof self !== 'undefined' ? self : this);
