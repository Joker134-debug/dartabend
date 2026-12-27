/* Raumlogik ohne Netz: Gäste sind hier nur Attrappen, die Nachrichten schicken. */
const test = require('node:test'), a = require('node:assert/strict');
const N = require('../src/net.js'), E = require('../src/engine.js');
const T = c => c.repeat(24), setup = { game: 'x01', start: 501, in: 'single', out: 'double', legs: 1, sets: 1 };

function table() {
  const t = { game: null, prev: null, changes: 0 };
  t.room = N.hostRoom({ me: [{ id: 'anna', name: 'Anna' }], setup: () => setup, game: () => t.game, prev: () => t.prev,
    play: ev => { t.game.events.push(ev); t.room.publish(); }, undo: () => { t.game.events.pop(); t.room.publish(); }, change: () => t.changes++ });
  t.guest = (token, players) => {
    const g = { got: [], open: true };
    const link = t.room.connect({ send: x => g.got.push(JSON.parse(x)), close: () => { if (g.open) { g.open = false; if (link) link.closed(); } } });
    g.raw = x => link.receive(x); g.say = m => g.raw(JSON.stringify(m)); g.last = () => g.got[g.got.length - 1]; g.drop = () => { g.open = false; link.closed(); };
    if (token) g.say({ t: 'hello', token, players });
    return g;
  };
  t.start = () => { t.game = { id: 'g1', at: 1, cfg: Object.assign({}, setup, { players: t.room.players() }), events: [] }; t.room.publish(); };
  return t;
}

test('Beitreten, abwechselnd werfen, zurücknehmen', () => {
  const t = table(), g = t.guest(T('A'), [{ id: 'ben', name: 'Ben' }]);
  a.deepEqual(g.last().cfg.players.map(p => p.name), ['Anna', 'Ben']);
  t.start();
  g.say({ t: 'play', id: 'g1', n: 0, ev: '#60' }); a.equal(t.game.events.length, 0, 'Anna ist dran');
  t.game.events.push('#100'); t.room.publish();
  g.say({ t: 'undo', id: 'g1', n: 1 }); a.equal(t.game.events.length, 1, 'fremde Eingabe bleibt');
  g.say({ t: 'play', id: 'g1', n: 1, ev: '#60' }); g.say({ t: 'play', id: 'g1', n: 1, ev: '#60' });
  a.deepEqual(t.game.events, ['#100', '#60'], 'Doppelsendung zählt einmal');
  g.say({ t: 'undo', id: 'g1', n: 2 }); a.deepEqual(t.game.events, ['#100']);
});

test('Ungültige Würfe und Nachrichten', () => {
  const t = table(), g = t.guest(T('A'), [{ id: 'ben', name: 'Ben' }]);
  t.start(); t.game.events.push('#0');
  for (const ev of ['#179', '#999', 'T25', 'S0', '__proto__', '<b>', 5, null, ['#60']]) g.say({ t: 'play', id: 'g1', n: 1, ev });
  a.deepEqual(t.game.events, ['#0']); a.ok(g.open);
  for (const raw of ['{', 'null', '[]', '"x"', 'x'.repeat(5000)]) { const x = t.guest(); x.raw(raw); a.equal(x.open, false, raw.slice(0, 9)); }
  const flood = t.guest(T('C'), [{ id: 'c', name: 'C' }]);
  for (let i = 0; i < 30; i++) flood.say({ t: 'ping' });
  a.equal(flood.open, false, 'zu viele Nachrichten');
});

test('Wer hinein darf', () => {
  const t = table(), why = g => g.last().why;
  a.equal(why(t.guest('kurz', [{ id: 'x', name: 'X' }])), 'bad');
  a.equal(why(t.guest(T('A'), [{ id: 'x"><', name: 'X' }])), 'bad');
  a.equal(why(t.guest(T('A'), [{ id: 'anna', name: 'Nicht Anna' }])), 'twice');
  a.equal(why(t.guest(T('A'), Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, name: 'P' })))), 'full');
  const g = t.guest(T('A'), [{ id: 'a2', name: 'anna' }]);
  a.deepEqual(g.last().cfg.players.map(p => p.name), ['Anna', 'anna 2']);
  a.ok(!JSON.stringify(g.got).includes(T('A')), 'Schlüssel wird nie verschickt');
  t.start();
  a.equal(why(t.guest(T('B'), [{ id: 'b', name: 'B' }])), 'running');
  g.drop(); a.deepEqual(t.room.off(), ['a2']);
  const again = t.guest(T('A'), [{ id: 'x', name: 'Anderer' }]);
  a.deepEqual(t.room.off(), []); a.equal(again.last().id, 'g1'); a.equal(t.room.players()[1].id, 'a2');
});

test('Entfernte, stumme und hektische Gäste', t0 => {
  t0.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const t = table(), x = t.guest(T('A'), [{ id: 'x', name: 'Fremder' }]);
  t.room.kick('x'); a.equal(x.last().why, 'out'); a.equal(t.room.players().length, 1);
  a.equal(t.guest(T('A'), [{ id: 'y', name: 'Wieder' }]).last().why, 'out');
  const silent = Array.from({ length: 40 }, () => t.guest());
  a.equal(silent.filter(s => s.open).length, 16);
  t0.mock.timers.tick(2000);
  const g = t.guest(T('B'), [{ id: 'ben', name: 'Ben' }]); a.equal(g.last().t, 'lobby');
  t0.mock.timers.tick(1500); t.room.tick(); a.equal(silent.filter(s => s.open).length, 0); a.ok(g.open);
  t.start();
  let links = 0;
  for (let i = 0; i < 100; i++) { const r = t.guest(T('B'), [{ id: 'ben', name: 'Ben' }]); if (r.open) links++; }
  a.ok(links <= 20, 'Neuverbinden umgeht die Grenze nicht: ' + links);
  t0.mock.timers.tick(2000);
  const b = t.guest(T('B'), [{ id: 'ben', name: 'Ben' }]), before = b.got.length;
  for (let i = 0; i < 15; i++) b.say({ t: 'play', id: 'g1', n: 7, ev: '#60' });
  t0.mock.timers.tick(100); a.equal(b.got.length, before + 1, 'ganzer Stand nur einmal pro Sekunde');
});

test('Voriges Spiel zählt nur, wenn es hier lief', () => {
  const cfg = Object.assign({}, setup, { players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }), g = { id: 'g', cfg, events: ['#60'] };
  a.equal(N.continues(g, { ...g, events: ['#60', '#45'] }), true);
  for (const p of [{ ...g, id: 'h' }, { ...g, events: ['#61'] }, { ...g, events: [] }, { ...g, cfg: { ...cfg, legs: 2 } }]) a.equal(N.continues(g, p), false);
  a.equal(N.continues(null, g), false);
});

test('Gast glaubt keinem Spielstand, der nach den Regeln nicht aufgeht', () => {
  const cfg = Object.assign({}, setup, { players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
  const g = { id: 'g', at: 1, cfg, events: ['#60'], winner: 1 };
  a.equal(N.cleanGame(g).winner, undefined);
  a.equal(N.cleanGame({ ...g, events: ['#179'] }), null);
  a.equal(N.cleanGame({ ...g, events: Array(4001).fill('#0') }), null);
  for (const bad of [{ start: 1e9 }, { legs: 0 }, { legs: '2' }, { sets: 99 }, { game: 'x' }, { out: 'constructor' }, { players: [] }, { players: 'ab' }]) a.equal(N.cleanCfg({ ...cfg, ...bad }), null, JSON.stringify(bad));
  a.match(N.newCode(), /^[A-HJ-NP-Z2-9]{8}$/); a.equal(N.cleanCode('k7pm-3xqa'), 'K7PM3XQA'); a.equal(N.cleanCode('K7PM3XQ0'), null);
});
