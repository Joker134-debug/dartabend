/* Jeder Mensch steht genau einmal in der Statistik: zusammenführen, trennen, erkennen */
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
function app(stored) {
  const mem = stored ? { 'dart.v1': JSON.stringify(stored) } : {}, w = { localStorage: { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); } } };
  w.self = w; vm.createContext(w);
  for (const f of ['engine', 'bot', 'practice', 'store']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), w);
  return w.Store;
}
const P = (...n) => n.map(x => ({ id: x.toLowerCase().replace(/\W/g, ''), name: x }));
const game = (id, ...n) => ({ id, at: 1, cfg: { game: 'x01', start: 40, in: 'single', out: 'double', legs: 1, sets: 1, players: P(...n) }, events: ['D20'] });
const pack = (players, history) => JSON.stringify({ app: 'dart', v: 1, players, history });

test('Ähnliche Namen', () => {
  const { similar } = app();
  for (const [x, y] of [['Flo', 'Florian'], ['FLO', 'flo'], ['Flo F.', 'Florian Fredrich'], ['Flo 2', 'Flo'], ['Jürgen', 'Jurgen'], ['Florian', 'Florain'], ['Steffen', 'Stefen'], ['Max', 'Max M.']]) a.ok(similar(x, y), x + '/' + y);
  for (const [x, y] of [['Max M.', 'Max B.'], ['Anna', 'Ben'], ['Jo', 'Jonas'], ['Tim', 'Tom'], ['Lena', 'Lea'], ['🎯', 'Flo']]) a.ok(!similar(x, y), x + '/' + y);
});
test('Zusammenführen ist umkehrbar und verträgt Ketten', () => {
  const S = app(), d = S.load(); d.players = P('Flo', 'Florian', 'Floh', 'Ben'); d.picked = ['flo', 'florian', 'ben'];
  S.addMatches(d, [game('g1', 'Flo', 'Ben')]);
  a.ok(S.merge(d, 'flo', 'florian')); a.ok(S.merge(d, 'florian', 'floh'));
  a.equal(S.rootId(d.players, 'flo'), 'floh'); a.equal(d.picked.join(), 'floh,ben'); a.equal(d.history[0].cfg.players[0].id, 'flo');
  a.ok(!S.merge(d, 'floh', 'flo'), 'kein Kreis'); a.ok(!S.merge(d, 'floh', 'ben'), 'haben gegeneinander gespielt');
  delete d.players[0].into; a.equal(S.rootId(d.players, 'flo'), 'flo');
});
test('Kaputte Verweise werden beim Laden gelöst', () => {
  const S = app({ v: 1, players: [{ id: 'a', name: 'A', into: 'b' }, { id: 'b', name: 'B', into: 'a' }, { id: 'c', name: 'C', into: 'weg' }, { id: 'd', name: 'D', into: 'e' }, { id: 'e', name: 'E' }], picked: ['d'], history: [] }), d = S.load();
  for (const p of d.players) a.ok(S.rootOf(d.players, p.id)); a.equal(S.rootId(d.players, 'd'), 'e'); a.equal(S.rootId(d.players, 'c'), 'c'); a.equal(d.picked.length, 0);
});
test('Sicherung: gleiche Namen werden eins, Gegner mit gleichem Namen nicht', () => {
  const S = app(), d = S.load(); d.players = [{ id: 'x1', name: 'Flo' }];
  a.equal(S.importText(d, pack(P('flo', 'Ben'), [game('g1', 'flo', 'Ben')])), 1); a.equal(S.rootId(d.players, 'flo'), 'x1');
  const e = S.load(); e.players = P('Flo');
  S.importText(e, pack([{ id: 'z', name: 'FLO' }], [{ ...game('g2', 'Flo'), cfg: { ...game('g2').cfg, players: [{ id: 'flo', name: 'Flo' }, { id: 'z', name: 'FLO' }] } }]));
  a.equal(S.rootId(e.players, 'z'), 'z'); a.equal(e.players[1].name, 'FLO 2');
});
test('Zusammengeführte Spieler kommen mit der Sicherung mit', () => {
  const S = app(), d = S.load(); d.players = P('Flo', 'Florian'); S.merge(d, 'flo', 'florian');
  const e = S.load(); S.importText(e, S.exportText(d)); a.equal(S.rootId(e.players, 'flo'), 'florian');
});
test('Treffen sich zwei zusammengeführte in einem Spiel, werden sie wieder getrennt', () => {
  const S = app(), d = S.load(); d.players = P('Flo', 'Florian'); S.merge(d, 'flo', 'florian');
  S.addMatches(d, [game('g', 'Flo', 'Florian')]); a.equal(S.rootId(d.players, 'flo'), 'flo');
  const f = S.load(); f.players = P('Flo', 'Florian'); S.merge(f, 'flo', 'florian');
  S.addMatches(f, [game('g', 'Florian', 'Flo')]); a.equal(S.rootId(f.players, 'flo'), 'flo');
});
test('Im selben Turnier und als Computer: nicht zusammenführen', () => {
  const S = app(), d = S.load(); d.players = P('Flo', 'Florian', 'Ben'); d.tour = { players: P('Flo', 'Florian', 'Ben') };
  a.ok(!S.merge(d, 'flo', 'florian')); a.ok(!S.merge(d, 'bot-45', 'flo'));
  S.addPlayers(d, [{ id: 'bot-45', name: 'Computer' }]); a.equal(d.players.length, 3);
});
test('QR-Code für Einladungen: geprüftes Muster, zu lange Texte abgelehnt', () => {
  const c = {}; c.self = c; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/qr.js'), 'utf8'), c);
  /* Die Prüfsumme gehört zu einem Bild, das ein fremder Leser (jsQR) richtig gelesen hat */
  a.equal(require('crypto').createHash('sha256').update(JSON.stringify(c.QR.grid('https://joker134-debug.github.io/dartabend/#runde=ABCD2345'))).digest('hex'), 'fc4279f6dcf51bd12f70c19ea6251d75c0c91e953914dc72844ce7b5bc306e8e');
  a.equal(c.QR.grid('x'.repeat(79)), null); a.equal(c.QR.svg('x'.repeat(79)), '');
});
