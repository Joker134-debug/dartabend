const test = require('node:test'), a = require('node:assert/strict'), E = require('../src/engine.js'), V = require('../src/evening.js');
const at = (d, h) => new Date(2026, 11, d, h).getTime();
function match(id, time, ids, events, start = 101) {
  const cfg = { game: 'x01', start, in: 'single', out: 'double', legs: 1, sets: 1, players: ids.map(i => ({ id: i, name: i.toUpperCase() })) }, s = E.replay(cfg, events);
  return { id, at: time, cfg, events, winner: s.winner, stats: s.players.map(p => p.st) };
}
const quick = ['#61', '#20', '#40/1/1'], late = ['#0', '#61', '#0', '#40/1/1'];

test('Abend: geht über Mitternacht, frühere Abende und Spiele gegen Bots zählen nicht', () => {
  const l = [match('1', at(20, 21), ['a', 'b'], quick), match('2', at(26, 22), ['a', 'b'], quick), match('3', at(27, 2), ['a', 'c'], quick), match('4', at(27, 3), ['a', 'bot-45'], quick), match('5', at(27, 4), ['a'], ['#61', '#40/1/1'])];
  a.deepEqual(V.games(l).map(m => m.id), ['2', '3']);
  a.deepEqual(V.games([]), []); a.deepEqual(V.games([l[3]]), []);
});
test('Abend: Siege, Bestleistungen und zusammengeführte Spieler', () => {
  const l = [match('1', 1, ['a', 'b'], quick), match('2', 2, ['a2', 'c'], quick), match('3', 3, ['c', 'b'], late)];
  const x = V.summary(l, id => id === 'a2' ? 'a' : id);
  a.deepEqual(x.rows.map(r => [r.id, r.w, r.n]), [['a', 2, 2], ['b', 1, 2], ['c', 0, 2]]);
  a.deepEqual(x.lead.map(r => r.id), ['a']); a.equal(x.top.hs.v, 61); a.deepEqual(x.top.hs.ids, ['a', 'b']);
  a.equal(x.top.hf.v, 40); a.equal(x.top.leg, undefined, 'nur 501 zählt'); a.equal(x.top.b180, undefined);
});
test('Abend: gleich viele Siege, dann weniger Spiele, sonst Gleichstand', () => {
  const l = [match('1', 1, ['a', 'b'], quick), match('2', 2, ['c', 'b'], quick)];
  a.deepEqual(V.summary(l, x => x).lead.map(r => r.id), ['a', 'c']);
  a.deepEqual(V.summary(l.concat(match('3', 3, ['b', 'c'], quick)), x => x).lead.map(r => r.id), ['a']);
});
