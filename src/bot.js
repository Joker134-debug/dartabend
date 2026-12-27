/* Computergegner. Zielt wie ein Mensch und streut um den Zielpunkt, gerechnet auf der echten Scheibe in Millimetern.
   Jeder Gegner hat eine feste Kennung, an der gespeicherte Spiele hängen: Kennungen nie umbenennen oder neu vergeben. */
(function (root) {
  'use strict';
  var E = root.Engine || (typeof require !== 'undefined' && require('./engine.js'));
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  /* [Average, Streuung in mm] bei 501 Double Out, ermittelt über je 5.000 bis 12.000 Legs, Kontrolle in test/bot.test.js */
  var SPREAD = [[18, 40.2], [24, 31.5], [30, 26], [38, 20.7], [45, 17.6], [52, 15.27], [60, 13.1], [70, 10.96], [80, 9.3], [90, 7.68], [95, 7.01], [98, 6.64], [102, 6.18]];

  /* Erfundene Gegner, vom Anfänger bis zum Profi */
  var FUN = [
    { id: 'bot-18', name: 'Hermanski', avg: 18, text: 'Für Noobs. Trifft die Scheibe, meistens.' },
    { id: 'bot-24', name: 'Wackel-Werner', avg: 24, text: 'Zielt auf die 20, trifft die Lampe.' },
    { id: 'bot-30', name: 'Bierdeckel-Bernd', avg: 30, text: 'Wird mit jedem Bier besser, sagt er.' },
    { id: 'bot-38', name: 'Kneipen-Kalle', avg: 38, text: 'Wirft seit 30 Jahren. Merkt man kaum.' },
    { id: 'bot-45', name: 'Triple-Toni', avg: 45, text: 'Redet nur von der einen 180.' },
    { id: 'bot-52', name: 'Doppel-Doris', avg: 52, text: 'Lächelt nett und macht dann aus.' },
    { id: 'bot-60', name: 'Checkout-Chantal', avg: 60, text: 'Kennt jeden Weg nach Hause.' },
    { id: 'bot-70', name: 'Bullseye-Bärbel', avg: 70, text: 'Hat ihre eigenen Pfeile dabei. Immer.' },
    { id: 'bot-80', name: 'Robo-Rudi', avg: 80, text: 'Blinzelt nicht. Schwitzt nicht.' }];
  /* Weltspitze: Reihenfolge nach der PDC Order of Merit (Setzliste der WM, Stand 30.11.2026), Averages der letzten
     12 Monate laut dartsorakel.com, abgerufen am 27.12.2026. Nur Namen und Zahlen, keine Bilder oder Logos.
     Vor einer bezahlten Fassung oder Werbung die echten Namen entfernen oder erlauben lassen. */
  var TOP_DATE = '30.11.2026';
  var TOP = [
    { id: 'bot-littler', name: 'Luke Littler', avg: 101.23 }, { id: 'bot-van-veen', name: 'Gian van Veen', avg: 95.33 },
    { id: 'bot-price', name: 'Gerwyn Price', avg: 98.33 }, { id: 'bot-humphries', name: 'Luke Humphries', avg: 99.78 },
    { id: 'bot-clayton', name: 'Jonny Clayton', avg: 95.56 }, { id: 'bot-van-gerwen', name: 'Michael van Gerwen', avg: 96.38 },
    { id: 'bot-ross-smith', name: 'Ross Smith', avg: 96.15 }, { id: 'bot-wade', name: 'James Wade', avg: 95.04 },
    { id: 'bot-aspinall', name: 'Nathan Aspinall', avg: 96.07 }, { id: 'bot-bunting', name: 'Stephen Bunting', avg: 95.04 }];
  /* Ringgrenzen: echte Scheibe und gezeichnete Scheibe (src/board.js) */
  var REAL = [0, 6.35, 15.9, 99, 107, 162, 170, 225], DRAWN = [0, 13, 28, 88, 112, 148, 174, 216];

  function find(id) { return FUN.concat(TOP).filter(function (b) { return b.id === id; })[0] || null; }
  function levelOf(id) { var b = find(id); return b ? b.avg : 0; }
  function spread(avg) {
    var i = 1;
    while (i < SPREAD.length - 1 && SPREAD[i][0] < avg) i++;
    var x = SPREAD[i - 1], y = SPREAD[i];
    return x[1] + (y[1] - x[1]) * (avg - x[0]) / (y[0] - x[0]);
  }

  function point(code) {
    if (code === 'D25') return [0, 0];
    if (code === 'S25') return [0, 11];
    var d = E.parseDart(code), r = d.m === 3 ? 103 : d.m === 2 ? 166 : 134, w = ORDER.indexOf(d.n) * Math.PI / 10;
    return [r * Math.sin(w), -r * Math.cos(w)];
  }
  function land(x, y) {
    var r = Math.sqrt(x * x + y * y);
    if (r <= REAL[1]) return 'D25';
    if (r <= REAL[2]) return 'S25';
    if (r > REAL[6]) return 'M';
    var n = ORDER[Math.floor(((Math.atan2(x, -y) * 10 / Math.PI) + 20.5) % 20)];
    return (r >= REAL[3] && r <= REAL[4] ? 'T' : r >= REAL[5] ? 'D' : 'S') + n;
  }
  function drawn(x, y) {
    var r = Math.min(224, Math.sqrt(x * x + y * y)), i = 1;
    if (!r) return { x: 0, y: 0 };
    while (r > REAL[i]) i++;
    var to = DRAWN[i - 1] + (r - REAL[i - 1]) / (REAL[i] - REAL[i - 1]) * (DRAWN[i] - DRAWN[i - 1]), k = to / Math.sqrt(x * x + y * y);
    return { x: (x * k).toFixed(1), y: (y * k).toFixed(1) };
  }

  function aimX01(s) {
    var p = s.players[s.turn], left = 3 - s.visit.darts.length, out = s.cfg.out, best = 'T20', top = -1;
    if (!p.open) return p.score % 2 ? 'D20' : 'D16';
    var way = E.checkout(p.score, left, out);
    if (way) {
      /* Mit Pfeilen in Reserve ist ein Doppel leichter als das Bull */
      if (p.score === 50 && left > 1 && out !== 'single') return 'S18';
      /* Bei Single Out ist das große Feld leichter als der Doppelring */
      if (out === 'single' && left > 1 && way[0].charAt(0) === 'D' && way[0] !== 'D25') return 'S' + way[0].slice(1);
      return way[0];
    }
    /* Kein Finish mehr in dieser Aufnahme: möglichst viel werfen, aber einen Rest stehen lassen, der ausgeht */
    for (var n = 20; n >= 1; n--) ['T', 'S'].forEach(function (m) {
      var v = E.parseDart(m + n).v, rest = p.score - v;
      if (rest < 2 || (rest <= 170 && !E.checkout(rest, 3, out))) return;
      var worth = p.score > 230 ? v : v + ([40, 32, 36, 24, 20, 16].indexOf(rest) >= 0 ? 40 : 0) - (m === 'T' && p.score < 100 ? 15 : 0);
      if (worth > top) { top = worth; best = m + n; }
    });
    return top < 0 ? 'S1' : best;
  }
  function aimCricket(s) {
    var p = s.players[s.turn], cut = s.cfg.variant === 'cutthroat', others = s.players.filter(function (o) { return o !== p; });
    /* Wer führt? Beim Cut-Throat der mit den wenigsten Punkten. Nur wo der Führende noch offen ist, holt man ihn dort ein. */
    var lead = others.slice().sort(function (a, b) { return cut ? a.score - b.score : b.score - a.score; })[0];
    var behind = !!lead && (cut ? lead.score < p.score : lead.score > p.score);
    var open = E.CRICKET.filter(function (n) { return p.marks[n] < 3; });
    var pays = E.CRICKET.filter(function (n) { return p.marks[n] === 3 && (cut && behind ? [lead] : others).some(function (o) { return o.marks[n] < 3; }); });
    var n = (behind || !open.length) && pays.length ? pays[0] : open.length ? open[0] : 20;
    return n === 25 ? 'D25' : 'T' + n;
  }
  function aim(s) { return s.cfg.game === 'cricket' ? aimCricket(s) : aimX01(s); }

  /* Ein Wurf: { code, x, y }, x und y in den Maßen der gezeichneten Scheibe */
  function dart(s, avg, rnd) {
    rnd = rnd || Math.random;
    var t = point(aim(s)), a = Math.sqrt(-2 * Math.log(1 - rnd())) * spread(avg), w = 2 * Math.PI * rnd();
    var x = t[0] + a * Math.cos(w), y = t[1] + a * Math.sin(w), at = drawn(x, y);
    return { code: land(x, y), x: at.x, y: at.y };
  }

  var api = { FUN: FUN, TOP: TOP, TOP_DATE: TOP_DATE, find: find, levelOf: levelOf, aim: aim, dart: dart, point: point, land: land };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Bot = api;
})(typeof self !== 'undefined' ? self : this);
