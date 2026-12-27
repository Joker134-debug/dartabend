-- Datenbank der Runde. Zugangscodes liegen nur als Prüfsumme hier, nie im Klartext.
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, into_id TEXT,
  claimed INTEGER NOT NULL DEFAULT 0, chief INTEGER NOT NULL DEFAULT 0,
  rescue TEXT, created INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_chief ON people (chief) WHERE chief = 1;
CREATE INDEX IF NOT EXISTS people_rescue ON people (rescue);
CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY, person TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS devices_person ON devices (person);
-- kind: 'invite' (Einladung in die Runde) oder 'device' (weiteres Gerät für person)
CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, kind TEXT NOT NULL, person TEXT, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY, seq INTEGER NOT NULL UNIQUE, at INTEGER NOT NULL, person TEXT NOT NULL,
  cfg TEXT NOT NULL, events TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS tries (who TEXT NOT NULL, slot INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, slot));
