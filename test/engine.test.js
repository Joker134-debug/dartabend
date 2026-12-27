const test = require('node:test'), a = require('node:assert/strict'), E = require('../src/engine.js');
const P = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const X = (o = {}) => Object.assign({ game: 'x01', start: 501, in: 'single', out: 'double', legs: 1, sets: 1, players: P(2) }, o);
const run = (c, s) => E.replay(c, s.trim().split(/\s+/));

test('9-Darter', () => {
  const s = run(X(), '#180 #60 T20 T20 T20 #60 T20 T19 D12');
  a.equal(s.winner, 0); const t = s.players[0].st;
  a.equal(t.darts, 9); a.equal(E.avg(t.pts, t.darts), 167); a.equal(t.b180, 2); a.equal(t.b140, 1);
  a.equal(t.hf, 141); a.equal(t.best, 9); a.equal(t.coA, 1); a.equal(t.coH, 1); a.equal(E.avg(t.f9p, t.f9d), 167);
});
test('Überworfen: Rest zurück, 3 Pfeile, 0 Punkte', () => {
  for (const ev of ['T20', 'S20 S19', 'S20 S20', '#41', '#39', '#60']) {
    const s = run(X({ start: 40 }), ev);
    a.equal(s.players[0].score, 40, ev); a.equal(s.turn, 1, ev); a.equal(s.last.bust, true, ev);
    a.equal(s.players[0].st.darts, 3); a.equal(s.players[0].st.pts, 0);
  }
});
test('Bust nach Punkten in derselben Aufnahme setzt auf den Anfang zurück', () => {
  const s = run(X({ start: 101 }), 'T20 S20 T20'); a.equal(s.players[0].score, 101);
});
test('Master- und Single-Out', () => {
  a.equal(run(X({ start: 60, out: 'master' }), 'T20').winner, 0);
  a.equal(run(X({ start: 20, out: 'master' }), 'S20').winner, -1);
  a.equal(run(X({ start: 20, out: 'single' }), 'S19 S1').winner, 0);
});
test('Doppel-In', () => {
  let s = run(X({ in: 'double' }), 'T20 D20 T20'); a.equal(s.players[0].score, 401); a.equal(s.players[0].st.pts, 100);
  s = run(X({ in: 'double' }), 'T20 T20 T20'); a.equal(s.players[0].score, 501); a.equal(s.players[0].open, false);
  s = run(X({ start: 41, in: 'double' }), 'D20'); a.equal(s.last.bust, true); a.equal(s.players[0].open, false);
});
test('Summen-Prüfung', () => {
  const s = E.replay(X(), []);
  for (const n of [163, 166, 169, 172, 173, 175, 176, 178, 179, 181]) a.ok(E.checkSum(s, n).error, n);
  a.ok(E.checkSum(E.replay(X({ start: 159 }), []), 159).error);
  a.equal(E.checkSum(E.replay(X({ start: 170 }), []), 170).minDarts, 3);
  a.ok(E.checkSum(E.replay(X(), ['T20']), 60).error);
  a.throws(() => E.replay(X(), ['#179'])); a.throws(() => E.replay(X(), ['T25']));
});
test('Mögliche Summen stimmen mit Durchprobieren überein', () => {
  const v = new Set([0, 25, 50]); for (let i = 1; i <= 20; i++) [1, 2, 3].forEach(m => v.add(i * m));
  const ok = new Set(); for (const x of v) for (const y of v) for (const z of v) ok.add(x + y + z);
  const s = E.replay(X(), []);
  for (let n = 0; n <= 180; n++) a.equal(!E.checkSum(s, n).error, ok.has(n), n);
});
test('Checkout: Wege gültig, Bogey-Zahlen ohne Weg', () => {
  for (let n = 2; n <= 180; n++) {
    const p = E.checkout(n, 3, 'double');
    if (n > 170 || [169, 168, 166, 165, 163, 162, 159].includes(n)) { a.equal(p, null, n); continue; }
    a.ok(p, 'kein Weg für ' + n); a.equal(p.reduce((q, c) => q + E.parseDart(c).v, 0), n); a.equal(p[p.length - 1][0], 'D');
  }
  a.deepEqual(E.checkout(170, 3, 'double'), ['T20', 'T20', 'D25']);
  a.deepEqual(E.checkout(167, 3, 'double'), ['T20', 'T19', 'D25']);
  a.deepEqual(E.checkout(100, 3, 'double'), ['T20', 'D20']);
  a.deepEqual(E.checkout(40, 1, 'double'), ['D20']);
  a.equal(E.checkout(100, 1, 'double'), null); a.equal(E.checkout(1, 3, 'double'), null);
});
test('Stellweg: lässt ein gutes Doppel stehen', () => {
  for (const [n, k, path, rest] of [[60, 1, 'S20', 40], [52, 1, 'S12', 40], [72, 1, 'T16', 24], [100, 1, 'T20', 40], [35, 1, 'S3', 32], [120, 2, 'T20 S20', 40], [169, 3, 'T20 T20 S9', 40]])
    a.deepEqual(E.setup(n, k, 'double'), { path: path.split(' '), rest }, n + ' mit ' + k);
  a.equal(E.setup(40, 1, 'double'), null); a.equal(E.setup(100, 2, 'double'), null); a.equal(E.setup(501, 3, 'double'), null); a.equal(E.setup(60, 0, 'double'), null);
});
test('Stellweg: nie überworfen, nie ein Rest ohne Finish, nur wenn kein Finish geht', () => {
  for (const out of ['double', 'master', 'single']) for (let k = 1; k <= 3; k++) for (let n = 1; n <= 230; n++) {
    const s = E.setup(n, k, out); if (!s) { if (n > 2 && n <= 190) a.ok(E.checkout(n, k, out), `kein Weg: ${n} mit ${k}, ${out}`); continue; }
    a.equal(E.checkout(n, k, out), null); a.equal(s.path.length, k);
    a.equal(s.path.reduce((q, c) => q - E.parseDart(c).v, n), s.rest); a.ok(E.checkout(s.rest, 3, out), n + ' lässt ' + s.rest);
    if (k === 1 && n <= 98 && out === 'double') a.ok(s.rest <= 40 && s.rest % 2 === 0, n + ' lässt ' + s.rest);
  }
});
test('Doppelquote', () => {
  let t = run(X({ start: 40 }), 'M S20 D10').players[0].st; a.deepEqual([t.coA, t.coH], [3, 1]);
  t = run(X({ start: 50 }), 'S10 M D20').players[0].st; a.deepEqual([t.coA, t.coH], [2, 1]);
  t = run(X({ start: 40 }), '#0/3/3 #0 #40/2/2').players[0].st; a.deepEqual([t.coA, t.coH, t.darts], [5, 1, 5]);
  a.deepEqual([170, 100, 60, 40, 32, 159].map(E.maxDoubleDarts), [1, 2, 2, 3, 3, 0]);
});
test('Legs, Sätze und wechselnder Anwurf', () => {
  const c = X({ start: 40, legs: 2, sets: 2 });
  let s = run(c, 'D20'); a.equal(s.starter, 1); a.equal(s.players[0].legs, 1);
  s = run(c, 'D20 M M M D20'); a.equal(s.players[0].sets, 1); a.equal(s.players[0].legs, 0); a.equal(s.starter, 1); a.equal(s.legLog.length, 2);
  s = run(c, 'D20 M M M D20 M M M D20 D20'); a.equal(s.winner, 0); a.equal(s.players[0].st.legs, 4); a.equal(s.players[0].st.sets, 2);
  a.throws(() => run(c, 'D20 M M M D20 M M M D20 D20 M'));
});
test('Cricket: schließen, punkten, gewinnen', () => {
  const c = { game: 'cricket', variant: 'standard', legs: 1, sets: 1, players: P(2) };
  let s = run(c, 'T20 T20 S20'); a.equal(s.players[0].score, 80); a.equal(s.players[0].st.marks, 7);
  s = run(c, 'T20 M M T20 S20 M'); a.equal(s.players[1].score, 0); a.equal(s.players[1].st.marks, 3);
  s = run(c, 'S14 T1 D3'); a.equal(s.players[0].st.marks, 0);
  s = run(c, 'T20 T19 T18 M M M T17 T16 T15 M M M D25 S25'); a.equal(s.winner, 0); a.equal(s.players[0].st.darts, 8);
  s = run(c, 'T20 S20 M T19 S19 S19 T19 T18 T17 M M M T16 T15 D25 M M M S25'); // 20 Punkte gegen 38: noch kein Sieg
  a.equal(s.winner, -1);
});
test('Cut-Throat: Punkte gehen an offene Gegner, wenig gewinnt', () => {
  const c = { game: 'cricket', variant: 'cutthroat', legs: 1, sets: 1, players: P(3) };
  const s = run(c, 'M M M T20 M M T20 S20 M'); a.deepEqual(s.players.map(p => p.score), [20, 0, 0]);
});
test('Zufallsspiele laufen immer sauber durch', () => {
  let seed = 7; const r = n => (seed = (seed * 48271) % 2147483647) % n;
  const code = () => { const k = r(12); return k === 0 ? 'M' : k === 1 ? ['S25', 'D25'][r(2)] : 'SDT'[r(3)] + (1 + r(20)); };
  for (let g = 0; g < 60; g++) {
    const c = g % 3 ? X({ start: 101 + 100 * r(5), players: P(1 + r(4)), legs: 2, sets: 1 + r(2), out: ['double', 'master', 'single'][r(3)], in: ['single', 'double'][r(2)] })
      : { game: 'cricket', variant: ['standard', 'cutthroat'][r(2)], legs: 1, sets: 1, players: P(1 + r(4)) };
    const ev = []; let s;
    for (let i = 0; i < 700; i++) {
      ev.push(code()); s = E.replay(c, ev);
      for (const p of s.players) { a.ok(p.score >= 0); a.ok(c.game !== 'x01' || p.score <= c.start); }
      if (s.winner >= 0) break;
    }
    if (c.game === 'x01') s.players.forEach(p => a.ok(E.avg(p.st.pts, p.st.darts) <= 180));
  }
});
test('Abfrage nach Doppelpfeilen nur, wenn sie möglich waren', () => {
  const m = (start, total) => E.checkSum(E.replay(X({ start }), []), total).maxDbl;
  a.deepEqual([m(501, 180), m(170, 60), m(121, 60), m(121, 81), m(40, 0), m(40, 20), m(100, 60), m(100, 20)], [0, 0, 0, 1, 3, 3, 2, 0]);
});
