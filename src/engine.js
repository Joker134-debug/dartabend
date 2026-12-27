/* Spiellogik ohne Oberfläche. Ein Spiel besteht aus einer Konfiguration und einer
   Liste kurzer Text-Ereignisse. Der Spielstand wird immer daraus neu berechnet:
   Rückgängig = letztes Ereignis entfernen, Online = dieselbe Liste übertragen.

   Ereignisse:  "S20" "D16" "T19" "S25" "D25" "M"   ein einzelner Pfeil
                "#60"                               ganze Aufnahme als Summe
                "#40/2/1"                           Summe / benutzte Pfeile / Pfeile auf Doppel */
(function (root) {
  'use strict';

  var CRICKET = [20, 19, 18, 17, 16, 15, 25];
  var IMPOSSIBLE = [163, 166, 169, 172, 173, 175, 176, 178, 179];

  function parseDart(code) {
    if (code === 'M') return { code: code, n: 0, m: 0, v: 0 };
    var x = /^([SDT])(\d+)$/.exec(code);
    if (!x) throw new Error('Unbekannter Pfeil: ' + code);
    var n = +x[2], m = 'SDT'.indexOf(x[1]) + 1;
    if (!((n >= 1 && n <= 20) || (n === 25 && m < 3))) throw new Error('Unbekannter Pfeil: ' + code);
    return { code: code, n: n, m: m, v: n * m };
  }

  function dartLabel(code) {
    if (code === 'M') return '0';
    if (code === 'S25') return '25';
    if (code === 'D25') return 'Bull';
    return code.charAt(0) === 'S' ? code.slice(1) : code;
  }

  /* ---------- Checkout ---------- */

  var ALL = ['D25', 'S25'];
  for (var i = 20; i >= 1; i--) ALL.push('T' + i, 'S' + i, 'D' + i);
  ALL = ALL.map(parseDart);

  var LAST = { 20: 0, 16: 0, 18: 0.8, 12: 1, 8: 1, 10: 1.2, 4: 1.4, 6: 1.6, 14: 1.8, 2: 2, 25: 6 };
  var TREBLE = { 20: 2, 19: 2.4, 18: 2.8, 17: 2.9, 16: 3.4, 15: 3.5 };

  function setupCost(d) {
    if (d.n === 25) return d.m === 2 ? 6 : 3;
    if (d.m === 1) return 1 + (20 - d.n) * 0.01;
    if (d.m === 2) return 7;
    return TREBLE[d.n] || 4 + (15 - d.n) * 0.05;
  }
  function lastCost(d, out) {
    if (out === 'single') return d.m === 1 ? 0.5 : setupCost(d);
    if (d.m === 2) return LAST[d.n] === undefined ? 3 : LAST[d.n];
    return 2.5 + setupCost(d);
  }
  function mayFinish(d, out) {
    return out === 'single' ? d.m > 0 : out === 'master' ? d.m > 1 : d.m === 2;
  }

  var memo = {};
  /* Bester Weg, um "score" mit höchstens "darts" Pfeilen zu beenden, sonst null */
  function checkout(score, darts, out) {
    for (var k = 1; k <= darts; k++) {
      var r = route(score, k, out);
      if (r) return r.path;
    }
    return null;
  }
  function route(score, k, out) {
    if (score < 1 || score > 60 * k) return null;
    var key = out + score + '/' + k;
    if (memo[key] !== undefined) return memo[key];
    var best = null;
    ALL.forEach(function (d) {
      var c, p;
      if (k === 1) {
        if (d.v !== score || !mayFinish(d, out)) return;
        c = lastCost(d, out); p = [d.code];
      } else {
        var rest = route(score - d.v, k - 1, out);
        if (!rest) return;
        c = setupCost(d) + rest.cost; p = [d.code].concat(rest.path);
      }
      if (!best || c < best.cost) best = { cost: c, path: p };
    });
    return (memo[key] = best);
  }
  function minDarts(score, out) {
    var p = checkout(score, 3, out);
    return p ? p.length : 0;
  }

  /* ---------- Stellweg ---------- */

  /* Reihenfolge auf der Scheibe: Wer ein Feld verfehlt, trifft meist den Nachbarn */
  var RING = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  var BUST = 12;
  /* Wie gern lässt man diesen Rest für die nächste Aufnahme stehen? 0 ist am besten. Gerade
     Hälften wie 40, 32, 24 und 16 verzeihen einen Fehlwurf ins einfache Feld. */
  var LEAVE = { 40: 0, 32: 0, 24: 0.3, 36: 0.3, 16: 0.3, 20: 0.4, 8: 0.6, 12: 0.7, 28: 0.9, 4: 1, 2: 1.6 };

  function leaveCost(r, out) {
    if (r < (out === 'single' ? 1 : 2)) return BUST;
    var need = checkout(r, 3, out), n = need ? need.length : 0;
    if (n === 1 && out === 'single') return r <= 20 ? 0 : 1;
    if (n === 1 && r <= 40 && r % 2 === 0) return LEAVE[r] === undefined ? 1.1 : LEAVE[r];
    if (n === 1) return 1.8;
    if (n && r <= 60) return 2 + r / 200;
    /* Weit weg vom Doppel zählen vor allem Punkte, und der Rest soll ausgehen */
    return (n === 2 ? 2.5 : n ? 3 : 4.5) + (r - 60) / 40;
  }
  /* Was passiert, wenn man auf dieses Feld zielt: [Wahrscheinlichkeit, Punkte] */
  function outcomes(d) {
    var i = RING.indexOf(d.n), a = RING[(i + 1) % 20], b = RING[(i + 19) % 20];
    return d.m === 1 ? [[0.9, d.n], [0.05, a], [0.05, b]]
      : [[0.3, 3 * d.n], [0.56, d.n], [0.05, a], [0.05, b], [0.02, 3 * a], [0.02, 3 * b]];
  }
  var AIMS = ALL.filter(function (d) { return d.n !== 25 && d.m !== 2; }), plans = {};
  function plan(score, k, out) {
    var key = out + score + '/' + k;
    if (plans[key]) return plans[key];
    if (score < 2 || !k) return { cost: leaveCost(score, out), dart: null };
    var best = null;
    AIMS.forEach(function (d) {
      if (leaveCost(score - d.v, out) === BUST) return;
      var c = outcomes(d).reduce(function (sum, o) { return sum + o[0] * plan(score - o[1], k - 1, out).cost; }, 0);
      if (!best || c < best.cost - 1e-9) best = { cost: c, dart: d };
    });
    return (plans[key] = best || { cost: BUST, dart: null });
  }
  /* Kein Finish mehr mit "darts" Pfeilen: Was wirft man, damit ein gutes Doppel stehen bleibt?
     Liefert { path, rest } oder null, wenn ein Finish möglich oder der Rest noch zu hoch ist. */
  function setup(score, darts, out) {
    if (!darts || score > Math.max(190, 60 * darts + 40) || checkout(score, darts, out)) return null;
    var path = [], rest = score;
    for (var k = darts; k > 0; k--) {
      var d = plan(rest, k, out).dart;
      if (!d) return null;
      path.push(d.code); rest -= d.v;
    }
    return checkout(rest, 3, out) ? { path: path, rest: rest } : null;
  }

  /* Wie viele der drei Pfeile konnten höchstens auf ein Doppel gehen? */
  function maxDoubleDarts(score) {
    var need = minDarts(score, 'double');
    return need ? 4 - need : 0;
  }

  /* Genauer, wenn die geworfene Summe bekannt ist: Mit k Pfeilen aufs Doppel müssen die
     übrigen 3-k Pfeile vorher auf einen Rest gestellt haben, der mit einem Pfeil ausgeht. */
  var SUMS = [{ 0: true }];
  for (var j = 1; j <= 3; j++) {
    SUMS[j] = {};
    Object.keys(SUMS[j - 1]).forEach(function (s) {
      SUMS[j][s] = true;
      ALL.forEach(function (d) { SUMS[j][+s + d.v] = true; });
    });
  }
  function doubleDarts(score, total) {
    for (var k = 3; k > 0; k--) {
      for (var s = 0; s <= total; s++) {
        var r = score - s;
        if (SUMS[3 - k][s] && SUMS[k][total - s] && (r === 50 || (r > 0 && r <= 40 && r % 2 === 0))) return k;
      }
    }
    return 0;
  }

  /* ---------- Spielstand ---------- */

  function emptyStats() {
    return { pts: 0, darts: 0, f9p: 0, f9d: 0, b60: 0, b100: 0, b140: 0, b180: 0,
      hs: 0, hf: 0, coA: 0, coH: 0, legs: 0, sets: 0, best: 0, marks: 0 };
  }

  function mergeStats(a, b) {
    var r = emptyStats();
    Object.keys(r).forEach(function (k) {
      var x = a[k] || 0, y = b[k] || 0;
      r[k] = k === 'hs' || k === 'hf' ? Math.max(x, y) : k === 'best' ? (x && y ? Math.min(x, y) : x || y) : x + y;
    });
    return r;
  }

  function avg(p, d) { return d ? p / d * 3 : 0; }

  function newState(cfg) {
    var s = { cfg: cfg, turn: 0, legNo: 0, setNo: 0, legInSet: 0, winner: -1, visit: null, legLog: [], log: [], last: null };
    s.players = cfg.players.map(function (p) {
      return { id: p.id, name: p.name, legs: 0, sets: 0, st: emptyStats() };
    });
    startLeg(s);
    return s;
  }

  function startLeg(s) {
    s.turn = (s.setNo + s.legInSet) % s.players.length;
    s.starter = s.turn;
    s.log = [];
    s.players.forEach(function (p) {
      p.score = s.cfg.game === 'x01' ? s.cfg.start : 0;
      p.open = s.cfg.game !== 'x01' || s.cfg.in !== 'double';
      p.legDarts = 0; p.legPts = 0; p.visits = 0; p.lastVisit = null;
      p.marks = {};
      CRICKET.forEach(function (n) { p.marks[n] = 0; });
    });
    startVisit(s);
  }

  function startVisit(s) {
    var p = s.players[s.turn];
    s.visit = { darts: [], from: p.score, open: p.open, pts: 0, marks: 0, att: 0 };
  }

  function apply(s, ev) {
    if (s.winner >= 0) throw new Error('Das Spiel ist schon beendet');
    s.last = null;
    if (ev.charAt(0) === '#') applySum(s, ev);
    else if (s.cfg.game === 'cricket') cricketDart(s, parseDart(ev));
    else x01Dart(s, parseDart(ev));
    return s;
  }

  function finishes(left, d, out) { return left === 0 && mayFinish(d, out); }
  function dead(left, out) { return left < 0 || (left === 1 && out !== 'single'); }

  function x01Dart(s, d) {
    var p = s.players[s.turn], v = s.visit, out = s.cfg.out, before = p.score;
    var lastDart = v.darts.length === 2;
    v.darts.push(d.code);
    if (!p.open && d.m === 2) p.open = true;
    if (p.open) {
      if (out === 'double') {
        /* Bei Rest 50 zählt der Wurf nur als Doppelversuch, wenn er aufs Bull ging
           oder der letzte Pfeil war, sonst wird meist erst gestellt. */
        if (before <= 40 && before % 2 === 0) v.att++;
        else if (before === 50 && (d.n === 25 || lastDart)) v.att++;
      }
      var left = before - d.v;
      if (finishes(left, d, out)) {
        p.score = 0; v.pts += d.v;
        return endVisit(s, { used: v.darts.length, win: true });
      }
      if (dead(left, out) || left === 0) return endVisit(s, { used: 3, bust: true });
      p.score = left; v.pts += d.v;
    }
    if (v.darts.length === 3) endVisit(s, { used: 3 });
  }

  function parseSum(ev) {
    var x = /^#(\d+)(?:\/([123])\/([0-3]))?$/.exec(ev);
    if (!x) throw new Error('Unbekannte Eingabe: ' + ev);
    return { total: +x[1], used: x[2] ? +x[2] : 3, dbl: x[3] ? +x[3] : 0 };
  }

  /* Prüft eine Summe, bevor sie gebucht wird. Liefert Fehlertext oder was passieren wird. */
  function checkSum(s, total) {
    var p = s.players[s.turn], out = s.cfg.out;
    if (s.cfg.game !== 'x01') return { error: 'Summen gibt es nur bei X01.' };
    if (s.visit.darts.length) return { error: 'Erst die angefangene Aufnahme mit einzelnen Pfeilen beenden.' };
    if (total > 180 || IMPOSSIBLE.indexOf(total) >= 0) return { error: total + ' geht mit drei Pfeilen nicht.' };
    if (!p.open && total > 170) return { error: 'Mit Doppel-In sind höchstens 170 möglich.' };
    var left = p.score - total;
    if (total && dead(left, out)) return { bust: true };
    if (left === 0) {
      var need = minDarts(p.score, out);
      if (!need) return { error: 'Rest ' + p.score + ' lässt sich nicht in einer Aufnahme beenden.' };
      return { win: true, minDarts: need };
    }
    return { left: left, maxDbl: out === 'double' && p.open ? doubleDarts(p.score, total) : 0 };
  }

  function applySum(s, ev) {
    var e = parseSum(ev), c = checkSum(s, e.total), p = s.players[s.turn], v = s.visit;
    if (c.error) throw new Error(c.error);
    v.sum = true; v.att = s.cfg.out === 'double' ? e.dbl : 0;
    if (c.bust) return endVisit(s, { used: 3, bust: true });
    if (e.total) p.open = true;
    v.pts = e.total; p.score -= e.total;
    if (c.win) {
      if (s.cfg.out === 'double' && !v.att) v.att = 1;
      return endVisit(s, { used: Math.max(e.used, c.minDarts), win: true });
    }
    endVisit(s, { used: 3 });
  }

  function cricketDart(s, d) {
    var p = s.players[s.turn], v = s.visit, cut = s.cfg.variant === 'cutthroat';
    v.darts.push(d.code);
    if (d.n >= 15) {
      var had = p.marks[d.n], extra = Math.max(0, had + d.m - 3), pts = 0;
      p.marks[d.n] = Math.min(3, had + d.m);
      var openFor = s.players.filter(function (o) { return o !== p && o.marks[d.n] < 3; });
      if (extra && openFor.length) {
        pts = extra * d.n;
        if (cut) openFor.forEach(function (o) { o.score += pts; });
        else { p.score += pts; v.pts += pts; }
      }
      v.marks += d.m - (pts ? 0 : extra);
    }
    var closed = CRICKET.every(function (n) { return p.marks[n] === 3; });
    var ahead = s.players.every(function (o) { return cut ? p.score <= o.score : p.score >= o.score; });
    if (closed && ahead) return endVisit(s, { used: v.darts.length, win: true });
    if (v.darts.length === 3) endVisit(s, { used: 3 });
  }

  function endVisit(s, r) {
    var p = s.players[s.turn], v = s.visit, st = p.st, x01 = s.cfg.game === 'x01';
    if (r.bust) { p.score = v.from; p.open = v.open; v.pts = 0; }
    p.visits++;
    p.legDarts += r.used; st.darts += r.used;
    if (x01) {
      p.legPts += v.pts; st.pts += v.pts;
      if (p.visits <= 3) { st.f9p += v.pts; st.f9d += r.used; }
      if (v.pts === 180) st.b180++;
      else if (v.pts >= 140) st.b140++;
      else if (v.pts >= 100) st.b100++;
      else if (v.pts >= 60) st.b60++;
      st.hs = Math.max(st.hs, v.pts);
      st.coA += v.att;
      if (r.win && s.cfg.out === 'double') st.coH++;
      if (r.win) st.hf = Math.max(st.hf, v.from);
    } else st.marks += v.marks;
    p.lastVisit = { pts: v.pts, marks: v.marks, bust: !!r.bust, darts: v.darts };
    s.last = { player: s.turn, pts: v.pts, marks: v.marks, bust: !!r.bust, win: !!r.win, from: v.from, darts: p.legDarts };
    s.log.push({ player: s.turn, pts: v.pts, marks: v.marks, bust: !!r.bust, left: p.score, darts: v.darts });
    if (r.win) return winLeg(s, p);
    s.turn = (s.turn + 1) % s.players.length;
    startVisit(s);
  }

  function winLeg(s, p) {
    var i = s.turn;
    p.legs++; p.st.legs++;
    if (s.cfg.game === 'x01' && (!p.st.best || p.legDarts < p.st.best)) p.st.best = p.legDarts;
    s.legLog.push({ winner: i, darts: p.legDarts, finish: s.visit.from });
    s.legNo++;
    s.last.leg = true;
    if (p.legs >= s.cfg.legs) {
      p.sets++; p.st.sets++;
      s.last.set = true;
      if (p.sets >= s.cfg.sets) { s.winner = i; s.visit = null; s.last.match = true; return; }
      s.players.forEach(function (o) { o.legs = 0; });
      s.setNo++; s.legInSet = 0;
    } else s.legInSet++;
    startLeg(s);
  }

  function replay(cfg, events) {
    var s = newState(cfg);
    events.forEach(function (e) { apply(s, e); });
    return s;
  }

  var api = { CRICKET: CRICKET, parseDart: parseDart, dartLabel: dartLabel, checkout: checkout, setup: setup, minDarts: minDarts,
    maxDoubleDarts: maxDoubleDarts, checkSum: checkSum, replay: replay, emptyStats: emptyStats, mergeStats: mergeStats, avg: avg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
