/* Sprachausgabe: Texte und Aufnahmen passen zusammen. Aufruf: node --test test/voice.test.js */
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), path = require('path');
const V = require('../src/voice.js'), B = require('../src/bot.js'), E = require('../src/engine.js');
const dir = path.join(__dirname, '../src/stimme'), index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'))), bin = fs.readFileSync(path.join(dir, 'stimme.bin'));
const has = k => k in index;

test('Zu jedem Text gibt es genau eine Aufnahme', () => {
  a.deepEqual(Object.keys(index), Object.keys(V.script(B.FUN.concat(B.TOP).map(b => b.name))));
  let at = 0;
  for (const [k, [from, len]] of Object.entries(index)) { a.equal(from, at, k); a.ok(len > 1000, k); a.equal(bin[from], 0xff, k + ' beginnt mit einem MP3-Rahmen'); at += len; }
  a.equal(at, bin.length);
});
test('Jeder mögliche Wurf und jedes Finish hat eine Ansage', () => {
  const s = E.replay({ game: 'x01', start: 501, in: 'single', out: 'double', legs: 1, sets: 1, players: [{ id: 'a', name: 'A' }] }, []);
  for (let n = 0; n <= 180; n++) if (!E.checkSum(s, n).error) a.ok(has('p' + n), 'p' + n);
  for (const out of ['single', 'double', 'master']) for (let n = 1; n <= 180; n++) if (E.checkout(n, 3, out)) a.ok(has('n' + n), out + ' ' + n);
});
test('Jedes Doppel hat Sprüche, die Doppel-10 immer den Littler', () => {
  for (let d = 1; d <= 20; d++) { a.equal(V.doubleFor(d * 2), d); a.ok(V.QUIPS[d].length > 1); }
  a.equal(V.doubleFor(50), 25); a.ok(V.QUIPS[25]);
  for (const n of [0, 1, 3, 41, 42, 60]) a.equal(V.doubleFor(n), 0);
  V.QUIPS[10].forEach(t => a.match(t, /Mach mir den Littler!/));
});
test('Namen: Vorname reicht, Unbekannte bleiben ohne Namen', () => {
  a.equal(V.nameKey('Florian Muster', has), '@florian'); a.equal(V.nameKey(' JÖRG ', has), '@jörg');
  a.equal(V.nameKey('Luke Littler', has), '@luke littler'); a.equal(V.nameKey('Xyzzy', has), null); a.equal(V.nameKey('constructor', has), null);
});
