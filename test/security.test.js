/* Fremde oder kaputte Daten dürfen weder Code einschleusen noch die App lahmlegen */
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const X = '"><img src=x onerror=alert(1)>';
function app(stored) {
  const mem = {}, w = { localStorage: { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); } } };
  if (stored !== undefined) mem['dart.v1'] = typeof stored === 'string' ? stored : JSON.stringify(stored);
  w.self = w; vm.createContext(w);
  for (const f of ['engine', 'bot', 'practice', 'store']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), w);
  return { S: w.Store, mem };
}
const P = [{ id: 'p1', name: 'Anna' }, { id: 'p2', name: 'Ben' }];
const cfg = o => ({ game: 'x01', start: 40, in: 'single', out: 'double', legs: 1, sets: 1, players: P, ...o });
const match = (o, c) => ({ id: 'g1', at: 5, cfg: cfg(c), events: ['D20'], ...o });
const pack = (history, players = P) => JSON.stringify({ app: 'dart', v: 1, players, history });
const plain = x => JSON.parse(JSON.stringify(x));

test('Gültige Sicherung kommt an, zweimal einfügen verdoppelt nichts', () => {
  const { S } = app(), d = S.load();
  a.equal(S.importText(d, pack([match()])), 1); a.equal(S.importText(d, pack([match()])), 0);
  a.equal(d.history[0].winner, 0); a.equal(d.players.length, 2);
});

const bad = { 'Code in der Spiel-ID': match({ id: X }), 'Code in den Regeln': match({}, { out: X }), 'Code im Startwert': match({}, { start: X }),
  'Startwert als Liste': match({}, { start: ['40'] }), 'Code als Spielart': match({}, { game: X }), 'Text statt Zahl bei Legs': match({}, { legs: '1' }), 'halbe Legs': match({}, { legs: 0.5 }),
  '3000 Spieler': match({}, { players: Array.from({ length: 3000 }, (_, i) => ({ id: 'p' + i, name: 'n' + i })) }), 'keine Spieler': match({}, { players: [] }),
  'Ereignisse sind keine Liste': match({ events: { length: 1 } }), 'unbekanntes Ereignis': match({ events: ['ZZZ'] }), 'Zug nach Spielende': match({ events: ['D20', 'D20'] }),
  'zu viele Ereignisse': match({ events: Array(20001).fill('M') }), 'leeres Objekt': {}, 'null': null };
for (const [name, m] of Object.entries(bad)) test('Sicherung abgewiesen: ' + name, () => {
  const { S } = app(), d = S.load();
  a.equal(S.importText(d, pack([m, match({ id: 'gut' })])), 1); a.deepEqual(plain(d.history.map(h => h.id)), ['gut']);
});

test('Gefälschte Statistik und Sieger werden neu berechnet, unsinniges Datum wird 0', () => {
  const { S } = app(), d = S.load();
  S.importText(d, pack([match({ winner: 1, at: 1e300, stats: [{ hs: X }, { b180: 999 }] })]));
  const m = d.history[0]; a.equal(m.winner, 0); a.equal(m.at, 0); a.equal(m.stats[0].hs, 40); a.equal(m.stats[1].b180, 0);
});

test('Namen: leer, unsichtbar, Schreibrichtung, Objekt-Tricks', () => {
  const { S } = app(), d = S.load();
  S.importText(d, `{"app":"dart","players":[null,{"id":"a"},{"id":"b","name":" \\u200b "},{"id":"c","name":"\\u202elive\\u0000"},{"id":"__proto__","name":"P"}],"history":[]}`);
  a.deepEqual(plain(d.players.map(p => p.name)), ['live', 'P']); a.equal({}.name, undefined);
});

test('Zu große Sicherung wird abgelehnt', () => {
  const { S } = app(); a.throws(() => S.importText(S.load(), ' '.repeat(4e6 + 1)), /zu groß/);
});

test('Kaputter Speicher: App startet, Brauchbares bleibt, Original liegt als Kopie da', () => {
  const good = { ...match(), winner: 0, stats: [{ hs: X, pts: 40 }, {}] };
  const { S, mem } = app({ v: 1, players: [...P, null], picked: ['weg', 'p2', 'p2'], history: [good, {}], current: { id: 'c', cfg: cfg(), events: ['ZZZ'] }, setup: { legs: X, start: 301 }, settings: { input: X, voice: true, theme: X } });
  const before = mem['dart.v1'], d = S.load();
  a.equal(d.players.length, 2); a.equal(d.history.length, 1); a.deepEqual(plain(d.picked), ['p2']); a.equal(d.current, null);
  a.equal(d.setup.legs, 2); a.equal(d.setup.start, 301); a.equal(d.settings.input, 'sum'); a.equal(d.settings.theme, 'auto'); a.equal(d.settings.voice, true);
  a.equal(d.history[0].stats[0].hs, 0); a.equal(d.history[0].stats[0].pts, 40); a.equal(mem['dart.v1.defekt'], before);
  for (const s of ['{kaputt', 'null', '[]', '{"v":1,"players":null}']) a.deepEqual(plain(app(s).S.load().players), []);
});

test('Heiler Speicher wird unverändert geladen, ohne Kopie', () => {
  const x = { v: 1, players: P.map(p => ({ ...p, hidden: false })), picked: ['p1'], current: { id: 'c', at: 9, cfg: cfg({ start: 501 }), events: ['#60', 'T20'] }, history: [],
    setup: { game: 'cricket', start: 701, in: 'double', out: 'master', variant: 'cutthroat', legs: 3, sets: 2 }, tour: null, settings: { input: 'board', askDoubles: false, voice: true, quips: false, theme: 'dark' },
    practice: { kind: 'clock', bots: ['bot-45'], first: 'me', field: 'T', bull: true, level: 'mixed', rounds: 20, current: null, log: [] } };
  const { S, mem } = app(x); a.deepEqual(plain(S.load()), x); a.equal(mem['dart.v1.defekt'], undefined);
});

test('Turnier und Computer: Gültiges bleibt, Fremdes fliegt raus', () => {
  const ps = [...P, { id: 'p3', name: 'Cem' }], rules = { game: 'x01', start: 501, in: 'single', out: 'double', legs: 1, sets: 1 };
  const games = [{ a: 0, b: 1, id: 'g1', r: [1, 0], w: 0 }, { a: 0, b: 2 }, { a: 1, b: 2 }], ok = { players: ps, cfg: rules, games };
  const load = o => plain(app({ v: 1, players: ps, picked: ['p1', 'bot-45', 'bot-80', 'bot-99'], history: [], ...o }).S.load());
  a.deepEqual(load({ tour: ok }).tour, ok); a.deepEqual(load({}).picked, ['p1']); a.deepEqual(load({}).practice.bots, ['bot-45', 'bot-80']);
  a.deepEqual(load({ setup: { legs: 3, bot: 60 } }).setup.bot, undefined); a.equal(load({ setup: { legs: 3, bot: 60 } }).setup.legs, 3);
  for (const t of [X, {}, { ...ok, games: games.slice(1) }, { ...ok, cfg: { ...rules, out: X } }, { ...ok, players: P }, { ...ok, games: [{ a: 0, b: 9 }, ...games.slice(1)] }]) a.equal(load({ tour: t }).tour, null);
  a.deepEqual(load({ tour: { ...ok, games: [{ a: 0, b: 1, r: [X, 0], w: 0 }, ...games.slice(1)] } }).tour.games[0], { a: 0, b: 1 });
  a.equal(load({ players: [...ps, { id: 'bot-45', name: 'Falsch' }] }).players.length, 3);
});
