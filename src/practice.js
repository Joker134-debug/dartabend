/* Trainingsspiele ohne Oberfläche: Around the Clock und Hit the Target.
   Wie beim normalen Spiel wird der Stand immer aus Regeln und Ereignisliste neu berechnet.

   Ereignisse:  "H" Treffer, "M" daneben, je ein Pfeil
   Ziele:       "20" irgendein Teil der 20, "25" Bull oder 25, "D16" "T19" "D25" genau dieses Feld */
(function (root) {
  'use strict';
  var FIELDS = ['any', 'D', 'T'], LEVELS = ['easy', 'mixed', 'hard'], ROUNDS = [10, 20];

  function numbers(prefix) {
    var r = [];
    for (var n = 1; n <= 20; n++) r.push(prefix + n);
    return r;
  }
  /* Felder von Around the Clock in ihrer Reihenfolge. Ein dreifaches Bull gibt es nicht. */
  function path(cfg) {
    return numbers(cfg.field === 'any' ? '' : cfg.field).concat(cfg.bull ? (cfg.field === 'D' ? 'D25' : '25') : []);
  }
  function pool(level) {
    if (level === 'easy') return numbers('').concat('25');
    if (level === 'hard') return numbers('D').concat(numbers('T'), 'D25');
    return null;
  }
  /* Zufällige Ziele, keines doppelt. Mittel: zur Hälfte Zahlen, dazu Double und Triple. */
  function draw(level, rounds, rnd) {
    rnd = rnd || Math.random;
    function take(from, n) {
      var l = from.slice(), r = [];
      while (r.length < n) r.push(l.splice(Math.floor(rnd() * l.length), 1)[0]);
      return r;
    }
    if (level !== 'mixed') return take(pool(level), rounds);
    return take(take(pool('easy'), rounds / 2).concat(take(pool('hard'), rounds / 2)), rounds);
  }
  function validGoal(t) { return typeof t === 'string' && /^([DT]?([1-9]|1\d|20)|D?25)$/.test(t); }
  function label(t) { return t === 'D25' ? 'Bull' : t; }
  /* Zählt dieser Pfeil ("S20", "D16", "M") für das Ziel? */
  function counts(goal, dart) { return dart === goal || dart.slice(1) === goal; }

  function goal(s, i) {
    var c = s.cfg, p = s.players[i];
    return c.kind === 'clock' ? s.path[Math.min(p.at, s.path.length - 1)] : c.targets[Math.min(s.round, c.targets.length - 1)];
  }
  function apply(s, ev) {
    if (s.over) throw new Error('Das Training ist schon beendet');
    if (ev !== 'H' && ev !== 'M') throw new Error('Unbekannte Eingabe: ' + ev);
    var p = s.players[s.turn], clock = s.cfg.kind === 'clock', hit = ev === 'H';
    s.visit.push(ev); p.darts++;
    if (hit) {
      p.hits++;
      if (clock) p.at++; else p.pts += 4 - s.visit.length;
    }
    if (clock && p.at === s.path.length) { s.over = true; s.leaders = [s.turn]; return; }
    if (s.visit.length < 3 && (clock || !hit)) return;
    s.visit = [];
    s.turn = (s.turn + 1) % s.players.length;
    if (clock || s.turn || ++s.round < s.cfg.targets.length) return;
    s.over = true;
    var top = Math.max.apply(null, s.players.map(function (q) { return q.pts; }));
    s.players.forEach(function (q, i) { if (q.pts === top) s.leaders.push(i); });
  }
  function replay(cfg, events) {
    var s = { cfg: cfg, path: cfg.kind === 'clock' ? path(cfg) : null, turn: 0, round: 0, visit: [], over: false, leaders: [],
      players: cfg.players.map(function (p) { return { id: p.id, name: p.name, at: 0, darts: 0, hits: 0, pts: 0 }; }) };
    events.forEach(function (e) { apply(s, e); });
    return s;
  }

  /* Bestwerte gelten nur unter gleichen Regeln, deshalb stecken die Regeln im Schlüssel */
  function key(c) { return c.kind === 'clock' ? 'clock-' + c.field + '-' + (c.bull ? 1 : 0) : 'target-' + c.level + '-' + (c.targets ? c.targets.length : c.rounds); }
  function validKey(k) { return typeof k === 'string' && /^(clock-(any|D|T)-[01]|target-(easy|mixed|hard)-(10|20))$/.test(k); }
  /* Around the Clock: weniger Pfeile sind besser, Hit the Target: mehr Punkte */
  function better(k, a, b) { return k.indexOf('clock') === 0 ? a < b : a > b; }
  /* Was am Ende in die Bestwerte kommt. Bei Around the Clock nur, wer durch ist. */
  function results(s) {
    if (!s.over) return [];
    if (s.cfg.kind === 'clock') return [{ p: s.players[s.leaders[0]].id, v: s.players[s.leaders[0]].darts }];
    return s.players.map(function (p) { return { p: p.id, v: p.pts }; });
  }

  var api = { FIELDS: FIELDS, LEVELS: LEVELS, ROUNDS: ROUNDS, path: path, draw: draw, validGoal: validGoal, label: label, counts: counts, goal: goal,
    replay: replay, key: key, validKey: validKey, better: better, results: results };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Practice = api;
})(typeof self !== 'undefined' ? self : this);
