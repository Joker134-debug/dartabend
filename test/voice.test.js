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
  V.QUIPS[10].forEach(t => a.match(t, /mach mir den Littler/i));
});
test('Namen: Vorname reicht, Unbekannte bleiben ohne Namen', () => {
  a.equal(V.nameKey('Florian Muster', has), '@florian'); a.equal(V.nameKey(' BJÖRN ', has), '@björn');
  a.equal(V.nameKey('Luke Littler', has), '@luke littler'); a.equal(V.nameKey('Xyzzy', has), null); a.equal(V.nameKey('constructor', has), null);
});
const cfg = (o, ...ids) => Object.assign({ game: 'x01', start: 501, in: 'single', out: 'double', legs: 2, sets: 1, players: ids.map(id => ({ id, name: id })) }, o);
/* Situation nach dem letzten Ereignis */
const last = (c, ev) => V.react(E.replay(c, ev.slice(0, -1)), E.replay(c, ev), B.levelOf);
test('Situationen lösen den passenden Spruch aus', () => {
  const c = cfg({}, 'a', 'b'), t = (want, ...ev) => a.equal(last(c, ev), want, ev.join(' '));
  t('c180', '#180'); t('top', '#140'); t('ton', '#100'); t('s26', '#26'); t('zero', '#0'); t('low', '#9'); t('n69', '#69'); t(null, '#50');
  t('same', '#41', '#50', '#41');
  t('ahead', '#180', '#0', '#61'); t('behind', '#0', '#180', '#30'); t('pass', '#61', '#100', '#85');
  t('bust', '#180', '#0', '#180', '#0', '#180'); t('bust2', '#180', '#0', '#180', '#0', '#180', '#0', '#180');
  t('miss', '#180', '#0', '#180', '#0', '#101', '#0', '#20'); t('miss', '#180', '#0', '#180', '#0', '#101', '#0', '#0');
  t('bigout', '#180', '#0', '#180', '#0', '#141'); t('fastleg', '#180', '#180', '#180', '#180', '#101', '#101', '#40/1/1');
  a.equal(last(cfg({ start: 301 }, 'a', 'b'), ['#180', '#180', '#81', '#81', '#40/1/1']), 'leg'); a.equal(last(cfg({ legs: 1, start: 301 }, 'a', 'b'), ['#180', '#180', '#81', '#81', '#40/1/1']), 'match');
  t('comeback', '#0', '#180', '#0', '#180', '#180', '#0', '#180', '#0', '#101', '#0', '#40/1/1');
});
test('Computergegner bekommen eigene Sprüche', () => {
  const h = cfg({ legs: 1, start: 301 }, 'bot-18', 'a'), b = cfg({ legs: 1, start: 301 }, 'bot-80', 'a');
  a.equal(last(h, ['#3']), 'herm'); a.equal(last(h, ['#60']), 'hermgood'); a.equal(last(h, ['#30']), null); a.equal(last(b, ['#100']), 'botgood'); a.equal(last(b, ['#0']), null);
  a.equal(last(h, ['#180', '#0', '#81', '#0', '#40/1/1']), 'hermwin'); a.equal(last(b, ['#180', '#0', '#81', '#0', '#40/1/1']), 'botwin');
});
test('Jede Situation hat Sprüche, die sich nicht wiederholen', () => {
  const all = [].concat(...Object.values(V.LINES), ...Object.values(V.QUIPS));
  a.equal(new Set(all).size, all.length); a.ok(all.length > 180);
  Object.keys(V.ODDS).forEach(k => a.ok(V.LINES[k], k));
});
