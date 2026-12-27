/* Cloudflares Datenbank D1 zum Testen, nachgebildet mit dem SQLite aus Node (ab Version 22) */
const { DatabaseSync } = require('node:sqlite'), fs = require('fs'), path = require('path');
module.exports = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '../server/schema.sql'), 'utf8'));
  const st = (q, v = []) => ({ bind: (...x) => st(q, x), first: async () => db.prepare(q).get(...v) || null, all: async () => ({ results: db.prepare(q).all(...v) }), run: async () => db.prepare(q).run(...v), now: () => db.prepare(q).all(...v) });
  return { raw: db, prepare: q => st(q), batch: async l => { db.exec('BEGIN'); try { const r = l.map(s => ({ results: s.now() })); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
};
