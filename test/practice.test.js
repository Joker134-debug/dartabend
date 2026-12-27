/* Trainingsspiele: Regeln, Zufallsziele und Prüfung gespeicherter Daten */
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), P = require('../src/practice.js');
const ps = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const clock = (o, n = 1) => ({ kind: 'clock', field: 'any', bull: true, players: ps(n), ...o });
const target = (targets, n = 1) => ({ kind: 'target', level: 'easy', targets, players: ps(n) });
const ev = s => s.split('');

test('Around the Clock: der Reihe nach, Ende mit dem letzten Feld', () => {
  let s = P.replay(clock(), ev('HMH')); a.equal(P.goal(s, 0), '3'); a.equal(s.players[0].darts, 3); a.deepEqual(s.visit, []);
  s = P.replay(clock(), ev('H'.repeat(20))); a.equal(P.goal(s, 0), '25'); a.equal(s.over, false);
  s = P.replay(clock(), ev('M' + 'H'.repeat(21))); a.ok(s.over); a.deepEqual(P.results(s), [{ p: 'p0', v: 22 }]);
  a.ok(P.replay(clock({ bull: false }), ev('H'.repeat(20))).over); a.throws(() => P.replay(clock({ bull: false }), ev('H'.repeat(21))));
  a.equal(P.path(clock({ field: 'D' })).pop(), 'D25'); a.equal(P.path(clock({ field: 'T' })).pop(), '25'); a.throws(() => P.replay(clock(), ['X']));
});
test('Around the Clock zu zweit: Wechsel nach drei Pfeilen, nur der Sieger bekommt einen Wert', () => {
  let s = P.replay(clock({}, 2), ev('HHHMMM')); a.equal(s.turn, 0); a.equal(P.goal(s, 0), '4'); a.equal(P.goal(s, 1), '1');
  s = P.replay(clock({}, 2), ev('HHHMMM'.repeat(6) + 'HHH')); a.ok(s.over); a.deepEqual(s.leaders, [0]); a.equal(P.results(s).length, 1);
});
test('Hit the Target: 3, 2, 1 Punkte, Treffer beendet die Aufnahme, Gleichstand', () => {
  let s = P.replay(target(['5', 'D16', '25']), ev('HMHMMH')); a.ok(s.over); a.equal(s.players[0].pts, 6); a.equal(s.players[0].darts, 6);
  s = P.replay(target(['5', '7'], 2), ev('HMMM')); a.equal(s.round, 1); a.equal(s.turn, 0); a.equal(P.goal(s, 1), '7');
  s = P.replay(target(['5'], 2), ev('HH')); a.deepEqual(s.leaders, [0, 1]); a.deepEqual(P.results(s).map(r => r.v), [3, 3]);
});
test('Treffer auf der Scheibe', () => {
  for (const d of ['S20', 'D20', 'T20']) a.ok(P.counts('20', d)); a.ok(!P.counts('20', 'S2')); a.ok(!P.counts('2', 'S20')); a.ok(!P.counts('20', 'M'));
  a.ok(P.counts('D16', 'D16')); a.ok(!P.counts('D16', 'S16')); a.ok(P.counts('25', 'D25')); a.ok(P.counts('25', 'S25')); a.ok(!P.counts('D25', 'S25'));
});
test('Zufallsziele: gültig, ohne Dopplung, jede Stufe', () => {
  for (const l of P.LEVELS) for (const n of P.ROUNDS) for (let i = 0; i < 200; i++) {
    const t = P.draw(l, n); a.equal(new Set(t).size, n); a.ok(t.every(P.validGoal));
    if (l === 'easy') a.ok(t.every(x => /^\d+$/.test(x))); if (l === 'hard') a.ok(t.every(x => /^[DT]/.test(x))); if (l === 'mixed') a.equal(t.filter(x => /^\d/.test(x)).length, n / 2);
  }
  a.notDeepEqual(P.draw('easy', 20), P.draw('easy', 20));
  for (const x of ['0', '21', 'T25', 'S20', 'D0', '', '05', 5, null, '"><img>']) a.ok(!P.validGoal(x), String(x));
});

function app(stored) {
  const mem = {}, w = { localStorage: { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); } } };
  if (stored) mem['dart.v1'] = JSON.stringify({ v: 1, players: ps(2), history: [], ...stored });
  w.self = w; vm.createContext(w);
  for (const f of ['engine', 'bot', 'practice', 'store']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), w);
  return w.Store;
}
const plain = x => JSON.parse(JSON.stringify(x));
test('Speicher: alte Auswahl der Computergegner zieht um, Gültiges bleibt', () => {
  let d = plain(app({ picked: ['p0', 'bot-45', 'bot-99'] }).load()); a.deepEqual(d.picked, ['p0']); a.deepEqual(d.practice.bots, ['bot-45']);
  const x = { kind: 'target', bots: ['bot-80'], first: 'bot', field: 'D', bull: false, level: 'hard', rounds: 20, current: { id: 'c', at: 5, cfg: clock(), events: ev('HM') }, log: [{ id: 'l', at: 3, k: 'clock-any-1', p: 'p0', v: 40 }] };
  a.deepEqual(plain(app({ practice: x }).load()).practice, x);
});
test('Speicher: Fremdes fliegt raus', () => {
  const X = '"><img src=x onerror=alert(1)>', load = p => plain(app({ practice: p }).load()).practice, cur = (cfg, events = []) => load({ current: { id: 'c', at: 1, cfg, events } }).current;
  a.deepEqual(load(X), load({})); a.equal(load({ kind: X, field: X, level: X, bots: [X, 'p0'], rounds: '10' }).rounds, 10); a.deepEqual(load({ bots: [X, 'p0'] }).bots, []);
  for (const c of [clock({ field: X }), clock({ bull: X }), target([X]), target(Array(10).fill(X)), { ...target(Array(10).fill('5')), level: X }, clock({ players: [{ id: 'bot-45', name: 'B' }] }), { kind: X, players: ps(1) }, null]) a.equal(cur(c), null);
  a.equal(cur(clock(), [X]), null); a.equal(cur(clock({ players: [{ id: X, name: 'A' }] })), null);
  a.deepEqual(load({ log: [null, { id: 'a', k: X, p: 'p0', v: 1 }, { id: 'a', k: 'clock-any-1', p: X, v: 1 }, { id: 'a', k: 'clock-any-1', p: 'p0', v: X }, { id: 'a', k: 'clock-any-1', p: 'bot-45', v: 1 }] }).log, []);
});
test('Sicherung nimmt Bestwerte mit, zweimal einfügen verdoppelt nichts', () => {
  const S = app({ practice: { log: [{ id: 'l', at: 3, k: 'target-easy-10', p: 'p0', v: 12 }] } }), text = S.exportText(S.load()), T = app({}), d = T.load();
  T.importText(d, text); T.importText(d, text); a.deepEqual(plain(d.practice.log), [{ id: 'l', at: 3, k: 'target-easy-10', p: 'p0', v: 12 }]);
});
