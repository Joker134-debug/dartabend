const test = require('node:test'), a = require('node:assert/strict'), E = require('../src/engine.js'), B = require('../src/bot.js');
const X = (o = {}) => Object.assign({ game: 'x01', start: 501, in: 'single', out: 'double', legs: 1, sets: 1, players: [{ id: 'bot-45', name: 'Bot' }] }, o);
const C = (variant, n = 2) => ({ game: 'cricket', variant, legs: 1, sets: 1, players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })) });
const aim = (c, ev = '') => B.aim(E.replay(c, ev.split(' ').filter(Boolean)));
/* Fester Zufall, damit die Tests immer gleich laufen */
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* Spielt bis zum Ende. levels[i] ist die Stärke von Spieler i. */
function match(cfg, levels, rnd) {
  const ev = [];
  let s = E.replay(cfg, ev);
  while (s.winner < 0) {
    ev.push(B.dart(s, levels[s.turn], rnd).code);
    a.ok(ev.length < 3000, 'Spiel endet nicht');
    s = E.replay(cfg, ev);
  }
  return s;
}

test('Bot: jeder Zielpunkt liegt im richtigen Feld', () => {
  for (let n = 1; n <= 20; n++) for (const m of 'SDT') a.equal(B.land(...B.point(m + n)), m + n);
  a.equal(B.land(...B.point('S25')), 'S25'); a.equal(B.land(...B.point('D25')), 'D25'); a.equal(B.land(0, 171), 'M');
});
test('Bot: Stärke nur aus gültiger Kennung', () => {
  a.equal(B.levelOf('bot-60'), 60); a.equal(B.levelOf('bot-61'), 0); a.equal(B.levelOf('xbot-60'), 0); a.equal(B.levelOf('bot-littler'), 101.23);
});
test('Bot: Aufstellung ist vollständig und bleibt mit alten Spielen lesbar', () => {
  const all = B.FUN.concat(B.TOP), uniq = k => new Set(all.map(b => b[k])).size;
  a.equal(B.TOP.length, 10); a.equal(B.FUN[0].name, 'Hermanski'); a.equal(uniq('id'), all.length); a.equal(uniq('name'), all.length);
  for (const b of all) { a.match(b.id, /^bot-[\w-]{1,30}$/); a.ok(b.name.length <= 20, b.name); a.equal(B.find(b.id), b); }
  /* Diese Kennungen stecken in gespeicherten Spielen */
  for (const n of [30, 45, 60, 80]) a.equal(B.levelOf('bot-' + n), n);
});
test('Bot: Zielwahl bei X01', () => {
  a.equal(aim(X()), 'T20'); a.equal(aim(X({ start: 40 })), 'D20'); a.equal(aim(X({ start: 32 })), 'D16');
  a.equal(aim(X({ start: 50 })), 'S18'); a.equal(aim(X({ start: 50 }), 'M M'), 'D25');
  a.equal(aim(X({ start: 40, out: 'single' })), 'S20'); a.equal(aim(X({ start: 60, out: 'master' })), 'T20');
  a.match(aim(X({ in: 'double' })), /^D/); a.equal(aim(X({ in: 'double' }), 'D20'), 'T20');
});
test('Bot: Zielfeld selbst überwirft nie', () => {
  for (const out of ['single', 'double', 'master']) for (let start = 2; start <= 501; start++) for (const ev of [[], ['M'], ['M', 'M']]) {
    const s = E.replay(X({ start, out }), ev), code = B.aim(s), after = E.replay(X({ start, out }), ev.concat(code));
    a.ok(!(after.last && after.last.bust), `${out} ${start} nach ${ev.length} Pfeilen: ${code}`);
  }
});
test('Bot: Zielwahl bei Cricket', () => {
  a.equal(aim(C('standard')), 'T20');
  a.equal(aim(C('standard'), 'T20 M M'), 'T20');
  a.equal(aim(C('standard'), 'T20 M M M M M'), 'T19');
  /* Zurück nach Punkten: erst auf dem eigenen geschlossenen Feld aufholen */
  a.equal(aim(C('standard'), 'T19 M M T20 T20 M'), 'T19');
});
test('Bot: Cut-Throat holt den Führenden dort ein, wo er noch offen ist', () => {
  /* P0 hat 20 und 19 zu und 60 Punkte. Es führt P1 mit 0, zu bei 20, offen bei 19. P2 ist überall offen. */
  const s = E.replay(C('cutthroat', 3), []);
  s.players[0].marks[20] = s.players[0].marks[19] = s.players[1].marks[20] = 3;
  s.players[0].score = 60; s.players[2].score = 30;
  a.equal(B.aim(s), 'T19');
});
test('Bot: wirft im Schnitt ungefähr den angegebenen Average', () => {
  for (const level of [18, 24, 30, 38, 45, 52, 60, 70, 80, 95.04, 98.33, 101.23]) {
    const rnd = random(level * 100);
    let t = E.emptyStats();
    for (let i = 0; i < 600; i++) t = E.mergeStats(t, match(X(), [level], rnd).players[0].st);
    const avg = E.avg(t.pts, t.darts);
    a.ok(Math.abs(avg - level) < 2.5, `Stärke ${level} spielt ${avg.toFixed(1)}`);
  }
});
test('Bot: Spiele enden in jeder Spielart, der stärkere gewinnt meistens', () => {
  const rnd = random(5);
  for (const cfg of [X({ out: 'master' }), X({ out: 'single' }), X({ in: 'double' }), C('standard'), C('cutthroat'), C('standard', 3), C('cutthroat', 4)]) {
    if (cfg.players.length === 1) cfg.players = C('standard').players;
    let wins = 0;
    for (let i = 0; i < 60; i++) if (match(cfg, [30, 80, 30, 30], rnd).winner === 1) wins++;
    a.ok(wins > 45, `${JSON.stringify(cfg)}: ${wins} von 60`);
  }
});
