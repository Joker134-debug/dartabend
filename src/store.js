/* Speichert alles lokal auf dem Gerät. Ohne Speicherzugriff läuft die App trotzdem, nur ohne Gedächtnis. */
(function (root) {
  'use strict';
  var KEY = 'dart.v1';

  function fresh() {
    return { v: 1, players: [], picked: [], current: null, tour: null, history: [],
      setup: { game: 'x01', start: 501, in: 'single', out: 'double', variant: 'standard', legs: 2, sets: 1, bot: 45 },
      settings: { input: 'sum', askDoubles: true, voice: false, theme: 'auto' } };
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
    return name && goodId(p.id) ? { id: p.id, name: name, hidden: !!p.hidden } : null;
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

  function clean(raw) {
    var d = Object.assign(fresh(), raw), base = fresh();
    d.players = list(raw.players).map(cleanPlayer).filter(human);
    d.history = list(raw.history).map(cleanMatch).filter(Boolean);
    d.picked = list(raw.picked).filter(function (id, i, all) {
      return all.indexOf(id) === i && (/^bot-(30|45|60|80)$/.test(id) || d.players.some(function (p) { return p.id === id; }));
    }).filter(function (id, i, all) { return !isBot(id) || all.filter(isBot)[0] === id; }).slice(0, 8);
    d.tour = cleanTour(raw.tour);
    d.current = cleanCurrent(raw.current);
    d.setup = pickValid(base.setup, raw.setup, { game: among(['x01', 'cricket']), start: among([301, 501, 701]), in: among(['single', 'double']),
      out: among(['single', 'double', 'master']), variant: among(['standard', 'cutthroat']), legs: upTo15, sets: upTo15, bot: among([30, 45, 60, 80]) });
    d.settings = pickValid(base.settings, raw.settings, { input: among(['sum', 'keys', 'board']), askDoubles: among([true, false]), voice: among([true, false]), theme: among(['auto', 'light', 'dark']) });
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
    return JSON.stringify({ app: 'dart', v: 1, players: d.players, history: d.history });
  }

  /* Führt eine Sicherung mit den vorhandenen Daten zusammen. Gleiche Namen gelten als dieselbe Person. */
  function importText(d, text) {
    if (text.length > MAX_TEXT) throw new Error('Sicherung zu groß');
    var x = JSON.parse(text), map = Object.create(null), added = 0;
    if (!x || x.app !== 'dart' || !Array.isArray(x.players) || !Array.isArray(x.history)) throw new Error('Keine gültige Sicherung');
    var players = d.players.slice(), history = d.history.slice(), known = Object.create(null);
    history.forEach(function (h) { known[h.id] = true; });
    x.players.map(cleanPlayer).filter(human).forEach(function (p) {
      var hit = players.filter(function (q) { return q.id === p.id || q.name.toLowerCase() === p.name.toLowerCase(); })[0];
      if (!hit) { hit = p; players.push(hit); }
      map[p.id] = hit.id;
    });
    x.history.forEach(function (m) {
      var cfg = m && cleanCfg(m.cfg), ev = m && cleanEvents(m.events), s;
      if (!cfg || !ev || !goodId(m.id) || known[m.id]) return;
      cfg.players.forEach(function (p) { p.id = map[p.id] || p.id; });
      /* Statistik neu berechnen, damit eine kaputte oder gefälschte Datei nichts verfälscht */
      try { s = root.Engine.replay(cfg, ev); } catch (e) { return; }
      if (s.winner < 0) return;
      known[m.id] = true;
      history.push({ id: m.id, at: cleanTime(m.at), cfg: cfg, events: ev, winner: s.winner,
        stats: s.players.map(function (p) { return p.st; }) });
      added++;
    });
    history.sort(function (a, b) { return a.at - b.at; });
    d.players = players; d.history = history;
    return added;
  }

  root.Store = { load: load, save: save, uid: uid, cleanName: cleanName, cleanPlayers: cleanPlayers, cleanCfg: cleanCfg, goodId: goodId, cleanTime: cleanTime, goodToken: goodToken, exportText: exportText, importText: importText };
})(typeof self !== 'undefined' ? self : this);
