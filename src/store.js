/* Speichert alles lokal auf dem Gerät. Ohne Speicherzugriff läuft die App trotzdem, nur ohne Gedächtnis. */
(function (root) {
  'use strict';
  var KEY = 'dart.v1';

  function fresh() {
    return { v: 1, players: [], picked: [], current: null, history: [],
      setup: { game: 'x01', start: 501, in: 'single', out: 'double', variant: 'standard', legs: 2, sets: 1 },
      settings: { input: 'sum', askDoubles: true, voice: false, theme: 'auto' } };
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function load() {
    var d = fresh();
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1) {
        d = Object.assign(d, raw, { setup: Object.assign(d.setup, raw.setup), settings: Object.assign(d.settings, raw.settings) });
      }
    } catch (e) { /* leerer oder gesperrter Speicher */ }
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
    var x = JSON.parse(text), map = {}, added = 0;
    if (!x || x.app !== 'dart' || !Array.isArray(x.players) || !Array.isArray(x.history)) throw new Error('Keine gültige Sicherung');
    var players = d.players.slice(), history = d.history.slice();
    x.players.forEach(function (p) {
      var name = String(p.name).slice(0, 20), id = String(p.id);
      var hit = players.filter(function (q) { return q.id === id || q.name.toLowerCase() === name.toLowerCase(); })[0];
      if (!hit) { hit = { id: id, name: name, hidden: !!p.hidden }; players.push(hit); }
      map[id] = hit.id;
    });
    x.history.forEach(function (m) {
      if (history.some(function (h) { return h.id === m.id; })) return;
      var cfg = Object.assign({}, m.cfg, { players: m.cfg.players.map(function (p) {
        return { id: map[p.id] || String(p.id), name: String(p.name).slice(0, 20) };
      }) });
      /* Statistik neu berechnen, damit eine kaputte Datei nichts verfälscht */
      var s = root.Engine.replay(cfg, m.events);
      if (s.winner < 0) return;
      history.push({ id: String(m.id), at: +m.at || 0, cfg: cfg, events: m.events, winner: s.winner,
        stats: s.players.map(function (p) { return p.st; }) });
      added++;
    });
    history.sort(function (a, b) { return a.at - b.at; });
    d.players = players; d.history = history;
    return added;
  }

  root.Store = { load: load, save: save, uid: uid, exportText: exportText, importText: importText };
})(typeof self !== 'undefined' ? self : this);
