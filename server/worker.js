/* Server der Runde für Cloudflare Workers mit D1. Nimmt nur Leute mit Einladung auf und höchstens MAX_MEMBERS.
   Alle Anfragen sind POST mit JSON. Angemeldet wird mit einem Geräteschlüssel im Kopf "Authorization: Bearer …".

   Ohne Anmeldung:  code {code}                 Einladung prüfen oder Gerät anmelden
                    join {code, name, id?}      Profil anlegen, mit id einen Spieler ohne Profil übernehmen
   Angemeldet:      sync {since, people, matches, gone}   Spiele und Spieler abgleichen
                    link {id?}  rename {id, name}  merge {id, into}  logout  leave
   Nur Chef:        invite {off?}  kick {id}  wipe     (off macht alle offenen Einladungen ungültig)   */
const MIN = 60e3, DAY = 86400e3, MAX_MEMBERS = 30;
const MAX = { body: 1e6, people: 400, devices: 10, matches: 50000, events: 4000, batch: 50, page: 200, page_bytes: 2e6 };
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class No extends Error { constructor(status, why) { super(why); this.status = status; } }
const no = (status, why) => { throw new No(status, why); };
const random = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => ABC[b & 31]).join('');
const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const goodId = x => typeof x === 'string' && /^[\w-]{1,40}$/.test(x) && !/^bot-/.test(x);
const whole = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const code = x => typeof x === 'string' && x.length < 60 ? x.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
/* Gleiche Regeln wie cleanName in src/store.js */
const name = x => typeof x === 'string' ? x.slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20).trim() : '';

/* Nur die Form prüfen. Ob ein Spiel nach den Regeln aufgeht, rechnet jedes Gerät selbst nach. */
function match(m) {
  const c = m && m.cfg, e = m && m.events;
  if (!c || !goodId(m.id) || !whole(m.at, 0, 8.64e15) || !Array.isArray(e) || !e.length || e.length > MAX.events || !Array.isArray(c.players) || !c.players.length || c.players.length > 8) return null;
  if (!e.every(x => typeof x === 'string' && /^(M|[SDT]\d{1,2}|#\d{1,3}(\/[123]\/[0-3])?)$/.test(x)) || !whole(c.legs, 1, 15) || !whole(c.sets, 1, 15)) return null;
  const players = c.players.map(p => p && goodId(p.id) && name(p.name) ? { id: p.id, name: name(p.name) } : null);
  if (!players.every(Boolean) || new Set(players.map(p => p.id)).size !== players.length) return null;
  const cfg = { game: c.game, legs: c.legs, sets: c.sets, players };
  if (c.game === 'x01') {
    if (![301, 501, 701].includes(c.start) || !['single', 'double'].includes(c.in) || !['single', 'double', 'master'].includes(c.out)) return null;
    Object.assign(cfg, { start: c.start, in: c.in, out: c.out });
  } else if (c.game === 'cricket' && ['standard', 'cutthroat'].includes(c.variant)) cfg.variant = c.variant;
  else return null;
  return { id: m.id, at: m.at, cfg: JSON.stringify(cfg), events: JSON.stringify(e) };
}

export async function handle(req, env, now = Date.now()) {
  const db = env.DB, sql = (q, ...v) => db.prepare(q).bind(...v), one = (q, ...v) => sql(q, ...v).first(), all = async (q, ...v) => (await sql(q, ...v).all()).results;
  const limit = Math.min(200, Math.max(1, +env.MAX_MEMBERS || MAX_MEMBERS));
  const what = new URL(req.url).pathname.slice(1);
  if (req.method !== 'POST') no(405, 'method');
  if (+req.headers.get('content-length') > MAX.body) no(413, 'size');
  const text = await req.text();
  if (text.length > MAX.body) no(413, 'size');
  let b; try { b = JSON.parse(text || '{}'); } catch (e) { no(400, 'json'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) no(400, 'json');

  /* Falsche Codes werden je Anschluss und insgesamt gezählt. Die Adresse wird nur als Prüfsumme und höchstens zwei Stunden gemerkt. */
  const slot = Math.floor(now / (60 * MIN));
  const ip = req.headers.get('cf-connecting-ip') || '?', who = (await hash('ip|' + slot + '|' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip))).slice(0, 24);
  async function mayTry() {
    const rows = await all('SELECT who, n FROM tries WHERE slot = ? AND who IN (?, ?)', slot, who, '*');
    if (rows.some(r => r.n >= (r.who === '*' ? 500 : 20))) no(429, 'tries');
  }
  async function wrong() {
    const add = w => sql('INSERT INTO tries (who, slot, n) VALUES (?, ?, 1) ON CONFLICT (who, slot) DO UPDATE SET n = n + 1', w, slot);
    await db.batch([sql('DELETE FROM tries WHERE slot < ?', slot - 1), add(who), add('*')]);
    no(403, 'code');
  }
  const members = async () => (await one('SELECT COUNT(*) AS n FROM people WHERE claimed = 1')).n;
  async function device(person) {
    const token = random(40);
    /* Mehr als zehn Geräte braucht niemand, das älteste fällt heraus */
    await db.batch([sql('INSERT INTO devices (token, person, created) VALUES (?, ?, ?)', await hash(token), person, now),
      sql('DELETE FROM devices WHERE person = ? AND token NOT IN (SELECT token FROM devices WHERE person = ? ORDER BY created DESC LIMIT ?)', person, person, MAX.devices)]);
    return token;
  }
  const profile = p => ({ id: p.id, name: p.name, chief: !!p.chief });

  if (what === 'code' || what === 'join') {
    await mayTry();
    const c = code(b.code), h = c && await hash(c);
    if (!c) return wrong();
    const setup = code(env.SETUP_CODE), first = setup.length >= 12 && c === setup && !(await one('SELECT 1 AS x FROM people WHERE chief = 1'));
    const hit = first ? { kind: 'invite' } : await one('SELECT * FROM codes WHERE code = ? AND until > ?', h, now);
    if (what === 'code' && !hit) {
      const p = c.length === 16 && await one('SELECT * FROM people WHERE rescue = ? AND claimed = 1', h);
      return p ? { kind: 'device', token: await device(p.id), me: profile(p) } : wrong();
    }
    if (!hit) return wrong();
    if (hit.kind === 'device') {
      if (what === 'join') return wrong();
      /* Der Code gilt genau einmal, auch bei zwei gleichzeitigen Anfragen */
      const used = await one('DELETE FROM codes WHERE code = ? RETURNING person', h), p = used && await one('SELECT * FROM people WHERE id = ? AND claimed = 1', used.person);
      return p ? { kind: 'device', token: await device(p.id), me: profile(p) } : wrong();
    }
    if (await members() >= limit) no(409, 'full');
    if (what === 'code') return { kind: 'invite', first, people: await all('SELECT id, name FROM people WHERE claimed = 0 AND into_id IS NULL AND name <> ? ORDER BY name', GONE) };

    const n = name(b.name), id = b.id === undefined ? random(20) : b.id, rescue = random(16);
    if (!n || !goodId(id)) no(400, 'name');
    if (await one('SELECT 1 AS x FROM people WHERE claimed = 1 AND id <> ? AND lower(name) = lower(?)', id, n)) no(409, 'name');
    /* Obergrenze und Übernahme in einer Anweisung, damit gleichzeitige Anfragen sie nicht umgehen */
    const room = '(SELECT COUNT(*) FROM people WHERE claimed = 1) < ?';
    const r = b.id === undefined
      ? await one(`INSERT INTO people (id, name, claimed, chief, rescue, created) SELECT ?, ?, 1, ?, ?, ? WHERE ${room} RETURNING *`, id, n, first ? 1 : 0, await hash(rescue), now, limit)
      : await one(`UPDATE people SET name = ?, claimed = 1, chief = ?, rescue = ? WHERE id = ? AND claimed = 0 AND into_id IS NULL AND ${room} RETURNING *`, n, first ? 1 : 0, await hash(rescue), id, limit);
    if (!r) no(409, b.id === undefined ? 'full' : 'taken');
    return { kind: 'device', token: await device(id), me: profile(r), rescue };
  }

  const auth = /^Bearer ([A-Z2-9]{40})$/.exec(req.headers.get('authorization') || ''), key = auth && await hash(auth[1]);
  const me = key && await one('SELECT p.* FROM devices d JOIN people p ON p.id = d.person WHERE d.token = ? AND p.claimed = 1', key);
  if (!me) no(401, 'login');
  const chief = () => { if (!me.chief) no(403, 'chief'); };
  const person = async id => (goodId(id) && await one('SELECT * FROM people WHERE id = ?', id)) || no(404, 'person');
  const free = 'UPDATE people SET claimed = 0, chief = 0, rescue = NULL';
  const forget = id => [sql('DELETE FROM devices WHERE person = ?', id), sql('DELETE FROM codes WHERE person = ?', id)];

  if (what === 'sync') {
    const since = whole(b.since, 0, 1e12) ? b.since : 0, list = x => Array.isArray(x) ? x : [], jobs = [sql('DELETE FROM tries WHERE slot < ?', slot - 1)];
    if (list(b.people).length > MAX.people || list(b.matches).length > MAX.batch || list(b.gone).length > MAX.batch) no(413, 'size');
    const fresh = list(b.people).filter(p => p && goodId(p.id) && name(p.name));
    if (fresh.length) {
      const known = new Set((await all('SELECT id FROM people')).map(p => p.id)), add = fresh.filter(p => !known.has(p.id));
      if (known.size + add.length > MAX.people) no(409, 'people');
      add.forEach(p => jobs.push(sql('INSERT OR IGNORE INTO people (id, name, created) VALUES (?, ?, ?)', p.id, name(p.name), now)));
      /* Verweise erst setzen, wenn alle da sind. Ein Ziel, das selbst weiterzeigt, würde Ketten und Kreise erlauben. */
      add.filter(p => goodId(p.into) && p.into !== p.id).forEach(p => jobs.push(sql('UPDATE people SET into_id = ? WHERE id = ? AND claimed = 0 AND EXISTS (SELECT 1 FROM people WHERE id = ? AND into_id IS NULL) AND NOT EXISTS (SELECT 1 FROM people WHERE into_id = ?)', p.into, p.id, p.into, p.id)));
    }
    const good = list(b.matches).map(match).filter(Boolean);
    if (good.length && (await one('SELECT COUNT(*) AS n FROM matches')).n + good.length > MAX.matches) no(409, 'matches');
    good.forEach(m => jobs.push(sql('INSERT OR IGNORE INTO matches (id, seq, at, person, cfg, events) VALUES (?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM matches), ?, ?, ?, ?)', m.id, m.at, me.id, m.cfg, m.events)));
    list(b.gone).filter(goodId).forEach(id => jobs.push(sql(`UPDATE matches SET gone = 1, cfg = '{}', events = '[]', seq = (SELECT MAX(seq) + 1 FROM matches) WHERE id = ? AND gone = 0 AND (person = ? OR ? = 1)`, id, me.id, me.chief)));
    await db.batch(jobs);
    const rows = await all('SELECT id, seq, at, person, cfg, events, gone FROM matches WHERE seq > ? ORDER BY seq LIMIT ?', since, MAX.page + 1);
    let bytes = 0, n = 0;
    while (n < rows.length && n < MAX.page && (!n || bytes + rows[n].events.length < MAX.page_bytes)) bytes += rows[n++].events.length;
    return { me: profile(me), limit, more: n < rows.length, seq: n ? rows[n - 1].seq : since,
      people: (await all('SELECT id, name, into_id, claimed, chief FROM people')).map(p => ({ id: p.id, name: p.name, into: p.into_id || undefined, claimed: !!p.claimed, chief: !!p.chief })),
      matches: rows.slice(0, n).map(m => m.gone ? { id: m.id, gone: true } : { id: m.id, at: m.at, by: m.person, cfg: JSON.parse(m.cfg), events: JSON.parse(m.events) }) };
  }
  if (what === 'invite') {
    chief();
    if (b.off) { await sql("DELETE FROM codes WHERE kind = 'invite'").run(); return {}; }
    /* Eine neue Einladung macht schon verschickte nicht kaputt, es bleiben aber höchstens fünf offen */
    const c = random(8), until = now + 7 * DAY;
    await db.batch([sql("DELETE FROM codes WHERE until < ? OR (kind = 'invite' AND code NOT IN (SELECT code FROM codes WHERE kind = 'invite' ORDER BY until DESC, rowid DESC LIMIT 4))", now), sql("INSERT INTO codes (code, kind, until) VALUES (?, 'invite', ?)", await hash(c), until)]);
    return { code: c, until };
  }
  if (what === 'link') {
    const p = b.id === undefined || b.id === me.id ? me : (chief(), await person(b.id)), own = p === me, c = random(own ? 6 : 8), until = now + (own ? 10 * MIN : DAY);
    if (!p.claimed) no(409, 'person');
    await db.batch([sql("DELETE FROM codes WHERE (kind = 'device' AND person = ?) OR until < ?", p.id, now), sql("INSERT INTO codes (code, kind, person, until) VALUES (?, 'device', ?, ?)", await hash(c), p.id, until)]);
    return { code: c, until };
  }
  if (what === 'rename') {
    const p = await person(b.id), n = name(b.name);
    if (!n) no(400, 'name');
    if (p.claimed && p.id !== me.id) chief();
    if (await one('SELECT 1 AS x FROM people WHERE claimed = 1 AND id <> ? AND lower(name) = lower(?)', p.id, n)) no(409, 'name');
    await sql('UPDATE people SET name = ? WHERE id = ?', n, p.id).run();
    return {};
  }
  if (what === 'merge') {
    const p = await person(b.id);
    /* Leute mit Profil führt nur der Chef zusammen, und nie sich selbst weg */
    if (p.claimed) { chief(); if (p.chief) no(409, 'chief'); }
    if (b.into === null) { await sql('UPDATE people SET into_id = NULL WHERE id = ?', p.id).run(); return {}; }
    const q = await person(b.into);
    if (p.id === q.id || p.into_id || q.into_id) no(409, 'person');
    /* Wer auf p zeigte, zeigt danach direkt auf q. Die Geräte von p gehören danach zu q, falls q ein Profil hat. */
    const jobs = [sql('UPDATE people SET into_id = ? WHERE id = ? OR into_id = ?', q.id, p.id, p.id)];
    if (p.claimed) jobs.push(...(q.claimed ? [sql('UPDATE devices SET person = ? WHERE person = ?', q.id, p.id), sql('DELETE FROM codes WHERE person = ?', p.id), sql(free + ' WHERE id = ?', p.id)]
      : [sql('UPDATE people SET claimed = 1, rescue = ? WHERE id = ?', p.rescue, q.id), sql('UPDATE devices SET person = ? WHERE person = ?', q.id, p.id), sql('DELETE FROM codes WHERE person = ?', p.id), sql(free + ' WHERE id = ?', p.id)]));
    await db.batch(jobs);
    return {};
  }
  if (what === 'logout') { await sql('DELETE FROM devices WHERE token = ?', key).run(); return {}; }
  if (what === 'kick') {
    chief();
    const p = await person(b.id);
    if (p.id === me.id) no(409, 'chief');
    await db.batch([...forget(p.id), sql(free + ' WHERE id = ?', p.id)]);
    return {};
  }
  if (what === 'leave') {
    /* Der Name verschwindet überall, die Spiele bleiben für die anderen ohne Namen erhalten */
    if (me.chief) no(409, 'chief');
    const ids = (await all('SELECT id FROM people WHERE id = ? OR into_id = ?', me.id, me.id)).map(p => p.id);
    const jobs = [...forget(me.id), sql(free + ', name = ? WHERE id = ? OR into_id = ?', GONE, me.id, me.id)];
    for (const id of ids) jobs.push(sql(`UPDATE matches SET cfg = (SELECT json_set(cfg, '$.players[' || e.key || '].name', ?) FROM json_each(cfg, '$.players') e WHERE json_extract(e.value, '$.id') = ?) WHERE gone = 0 AND EXISTS (SELECT 1 FROM json_each(cfg, '$.players') e WHERE json_extract(e.value, '$.id') = ?)`, GONE, id, id));
    await db.batch(jobs);
    return {};
  }
  if (what === 'wipe') {
    chief();
    await db.batch(['people', 'devices', 'codes', 'matches', 'tries'].map(t => sql('DELETE FROM ' + t)));
    return {};
  }
  no(404, 'path');
}
const GONE = 'Ehemaliger Spieler';

/* Jede Herkunft ist erlaubt: Es gibt keine Cookies, ohne Geräteschlüssel kommt niemand an Daten. */
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400',
  'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
    try { return new Response(JSON.stringify(await handle(req, env)), { headers: HEAD }); } catch (e) {
      if (!(e instanceof No)) console.error(e && e.stack);
      return new Response(JSON.stringify({ why: e instanceof No ? e.message : 'server' }), { status: e instanceof No ? e.status : 500, headers: HEAD });
    }
  }
};
