/* Server der Runde: Einladung, Obergrenze, Rechte, Angriffe */
const test = require('node:test'), a = require('node:assert/strict'), path = require('path'), d1 = require('./d1');
const SETUP = 'SETUPCODE234', load = import(path.join(__dirname, '../server/worker.js'));
async function server(max) {
  const w = (await load).default, env = { DB: d1(), SETUP_CODE: SETUP, MAX_MEMBERS: max };
  const call = async (what, body, token, ip = '1.1.1.1') => {
    const r = await w.fetch(new Request('https://x/' + what, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body || {}), headers: { 'cf-connecting-ip': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) } }), env);
    return { status: r.status, ...(await r.json()) };
  };
  const chief = await call('join', { code: SETUP, name: 'Florian' });
  const join = async (name, id) => call('join', { code: (await call('invite', {}, chief.token)).code, name, id });
  return { call, chief, join, env };
}
const game = (id, ...ids) => ({ id, at: 5, cfg: { game: 'x01', start: 301, in: 'single', out: 'double', legs: 1, sets: 1, players: ids.map(i => ({ id: i, name: 'N' + i })) }, events: ['#60'] });

test('Chef wird nur der Erste mit Einrichtungscode', async () => {
  const { call, chief } = await server();
  a.equal(chief.me.chief, true); a.equal(chief.token.length, 40); a.equal(chief.rescue.length, 16);
  a.equal((await call('join', { code: SETUP, name: 'Zweiter' })).status, 403);
  const w = (await load).default, r = await w.fetch(new Request('https://x/join', { method: 'POST', body: '{"code":"","name":"X"}' }), { DB: d1() }); a.equal(r.status, 403, 'ohne Einrichtungscode kommt niemand hinein');
});
test('Ohne Einladung kommt niemand hinein, Einladungen lassen sich sperren', async () => {
  const { call, chief } = await server(), i = await call('invite', {}, chief.token);
  a.equal((await call('join', { code: 'FALSCH2345', name: 'X' })).status, 403);
  a.equal((await call('code', { code: i.code.toLowerCase().replace(/(.{4})/, '$1 ') })).kind, 'invite');
  const b = await call('join', { code: i.code, name: 'Ben' }); a.equal(b.me.chief, false);
  a.equal((await call('invite', {}, b.token)).status, 403); a.equal((await call('invite')).status, 401);
  for (let n = 0; n < 4; n++) await call('invite', {}, chief.token);
  a.equal((await call('join', { code: i.code, name: 'Cem' })).me.name, 'Cem', 'neue Einladungen lassen alte gültig');
  const l = await call('invite', {}, chief.token); a.equal((await call('code', { code: i.code })).status, 403, 'höchstens fünf sind offen'); a.equal((await call('code', { code: l.code })).kind, 'invite');
  a.equal((await call('invite', { off: true }, b.token)).status, 403); await call('invite', { off: true }, chief.token); a.equal((await call('join', { code: l.code, name: 'Dan' })).status, 403);
});
test('Obergrenze hält auch bei gleichzeitigen Anfragen', async () => {
  const { call, chief } = await server(4), i = (await call('invite', {}, chief.token)).code;
  const r = await Promise.all(Array.from({ length: 12 }, (_, n) => call('join', { code: i, name: 'P' + n })));
  a.equal(r.filter(x => x.token).length, 3); a.ok(r.filter(x => !x.token).every(x => x.why === 'full'));
});
test('Raten wird gebremst, andere Anschlüsse bleiben frei', async () => {
  const { call, chief, env } = await server(); const i = (await call('invite', {}, chief.token)).code;
  for (let n = 0; n < 20; n++) a.equal((await call('code', { code: 'AAAA' + n })).status, 403);
  a.equal((await call('code', { code: i })).status, 429); a.equal((await call('code', { code: i }, null, '2.2.2.2')).status, 200);
  a.ok(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM tries').all()).includes('1.1.1.1'));
});
test('Zweites Gerät: Code gilt einmal und läuft ab, Notfall-Code bleibt', async () => {
  const { call, chief, join, env } = await server(), b = await join('Ben');
  const l = await call('link', {}, b.token), g = await call('code', { code: l.code });
  a.equal(g.me.id, b.me.id); a.notEqual(g.token, b.token); a.equal((await call('code', { code: l.code })).status, 403);
  const k = await call('link', {}, b.token); env.DB.raw.exec('UPDATE codes SET until = 1'); a.equal((await call('code', { code: k.code })).status, 403);
  a.equal((await call('code', { code: b.rescue })).me.id, b.me.id);
  a.equal((await call('link', { id: chief.me.id }, b.token)).status, 403); a.ok((await call('link', { id: b.me.id }, chief.token)).code);
  for (let n = 0; n < 12; n++) await call('code', { code: b.rescue }, null, '9.9.9.' + n);
  a.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM devices WHERE person = ?').get(b.me.id).n, 10);
});
test('Name nur einmal je Runde, Spieler ohne Profil lässt sich übernehmen, aber nur einmal', async () => {
  const { call, chief, join } = await server();
  a.equal((await join('florian')).why, 'name');
  await call('sync', { people: [{ id: 'gast', name: 'Max' }], matches: [game('g', 'gast', chief.me.id)] }, chief.token);
  const m = await join('Max', 'gast'); a.equal(m.me.id, 'gast'); a.equal((await join('Moritz', 'gast')).why, 'taken'); a.equal((await join('Moritz', chief.me.id)).why, 'taken');
});
test('Abgleich: jedes Spiel zählt einmal, Seiten, Löschen nur durch Eintragenden oder Chef', async () => {
  const { call, chief, join } = await server(), b = await join('Ben'), c = await join('Cem');
  await call('sync', { matches: [game('g1', 'a', 'b')] }, b.token); await call('sync', { matches: [game('g1', 'x', 'y'), game('g2', 'a')] }, c.token);
  let s = await call('sync', { since: 0 }, chief.token); a.deepEqual(s.matches.map(m => m.id), ['g1', 'g2']); a.equal(s.matches[0].by, b.me.id); a.equal(s.matches[0].cfg.players[0].id, 'a');
  await call('sync', { gone: ['g1'] }, c.token); a.equal((await call('sync', { since: s.seq }, b.token)).matches.length, 0);
  await call('sync', { gone: ['g1'] }, b.token); a.deepEqual((await call('sync', { since: s.seq }, c.token)).matches, [{ id: 'g1', gone: true }]);
  a.equal((await call('sync', { matches: [game('g1', 'a')] }, c.token)).matches.filter(m => !m.gone).length, 1, 'gelöschte Spiele kommen nicht zurück');
  for (let n = 0; n < 5; n++) await call('sync', { matches: Array.from({ length: 50 }, (_, i) => game('m' + n + '-' + i, 'a')) }, b.token);
  s = await call('sync', { since: 0 }, c.token); a.equal(s.matches.length, 200); a.equal(s.more, true); a.equal((await call('sync', { since: s.seq }, c.token)).more, false);
});
test('Zusammenführen: Gäste darf jeder, Leute mit Profil nur der Chef, keine Kreise', async () => {
  const { call, chief, join } = await server(), b = await join('Ben'), c = await join('Cem');
  await call('sync', { people: [{ id: 'g', name: 'Flo' }, { id: 'h', name: 'Fl', into: 'g' }, { id: 'i', name: 'Z', into: 'weg' }] }, b.token);
  a.equal((await call('merge', { id: 'g', into: chief.me.id }, c.token)).status, 200);
  const at = (await call('sync', {}, c.token)).people; a.equal(at.find(p => p.id === 'h').into, chief.me.id, 'Kette wird direkt'); a.equal(at.find(p => p.id === 'i').into, undefined);
  a.equal((await call('merge', { id: chief.me.id, into: 'g' }, chief.token)).status, 409); a.equal((await call('merge', { id: b.me.id, into: c.me.id }, c.token)).status, 403);
  a.equal((await call('merge', { id: b.me.id, into: c.me.id }, chief.token)).status, 200); a.equal((await call('sync', {}, b.token)).me.id, c.me.id);
  a.equal((await call('merge', { id: 'g', into: null }, c.token)).status, 200);
});
test('Entfernen und Löschen: Geräte sind sofort draußen, Name verschwindet überall', async () => {
  const { call, chief, join, env } = await server(), b = await join('Benjamin'), c = await join('Cem');
  await call('sync', { matches: [{ ...game('g', b.me.id, c.me.id), cfg: { ...game('g', b.me.id, c.me.id).cfg, players: [{ id: b.me.id, name: 'Benjamin' }, { id: c.me.id, name: 'Cem' }] } }] }, c.token);
  a.equal((await call('kick', { id: b.me.id }, c.token)).status, 403); await call('kick', { id: c.me.id }, chief.token); a.equal((await call('sync', {}, c.token)).status, 401); a.equal((await call('code', { code: c.rescue })).status, 403);
  await call('leave', {}, b.token); a.equal((await call('sync', {}, b.token)).status, 401);
  const all = ['people', 'matches', 'devices', 'codes'].map(t => JSON.stringify(env.DB.raw.prepare('SELECT * FROM ' + t).all())).join(); a.ok(!all.includes('Benjamin')); a.ok(all.includes('Cem'));
  a.equal((await call('leave', {}, chief.token)).why, 'chief'); await call('wipe', {}, chief.token); a.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM matches').get().n, 0);
});
test('Schlüssel liegen nie im Klartext in der Datenbank', async () => {
  const { call, chief, env } = await server(), i = await call('invite', {}, chief.token);
  const all = ['people', 'devices', 'codes'].map(t => JSON.stringify(env.DB.raw.prepare('SELECT * FROM ' + t).all())).join();
  for (const x of [chief.token, chief.rescue, i.code, SETUP]) a.ok(!all.includes(x));
});
test('Unsinn wird abgewiesen, der Server bleibt stehen', async () => {
  const { call, chief } = await server(), X = "'; DROP TABLE people;--";
  for (const b of ['{kaputt', '[]', 'null', '5']) a.equal((await call('sync', b, chief.token)).status, 400);
  a.equal((await call('sync', 'x'.repeat(1e6 + 1), chief.token)).status, 413);
  const bad = [null, 5, {}, game(X, 'a'), game('b1', X), game('b2', 'bot-45'), game('b3', 'a', 'a'), { ...game('b4', 'a'), events: [X] }, { ...game('b5', 'a'), events: 'M' }, { ...game('b6', 'a'), at: '5' }, { ...game('b7', 'a'), cfg: { ...game('b7', 'a').cfg, start: 5 } }];
  await call('sync', { matches: bad, people: [null, { id: X, name: 'x' }, { id: 'p', name: '\u202e' }, { id: 'bot-1', name: 'B' }], gone: [X, null], since: X }, chief.token);
  const s = await call('sync', { since: -1 }, chief.token); a.equal(s.matches.length, 0); a.equal(s.people.length, 1);
  for (const w of ['rename', 'merge', 'kick', 'link']) a.ok([400, 404].includes((await call(w, { id: X, name: 'x', into: X }, chief.token)).status), w);
  a.equal((await call('gibtsnicht', {}, chief.token)).status, 404); a.equal((await call('sync', {}, X)).status, 401); a.equal((await call('join', { code: { a: 1 }, name: 'x' })).status, 403);
});
