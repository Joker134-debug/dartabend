# Server der Runde

Ein Cloudflare Worker mit D1-Datenbank für Profile und die gemeinsame Statistik. Der kostenlose Tarif reicht. Regeln und Endpunkte stehen oben in `worker.js`.

Einrichten:
1. D1-Datenbank `dartabend` anlegen, Speicherort (jurisdiction) `eu`. Das geht nur beim Anlegen. Danach `schema.sql` ausführen.
2. Kennung der Datenbank in `wrangler.toml` eintragen und den Worker veröffentlichen.
3. Secret `SETUP_CODE` setzen: mindestens 12 Zeichen aus A bis Z (ohne I und O) und 2 bis 9. Wer sich damit als Erster anmeldet, leitet die Runde. Danach ist der Code wertlos.
4. Adresse des Workers in `tools/build.js` bei `API` eintragen und bauen. Solange dort nichts steht, zeigt die App keinen Login.

`MAX_MEMBERS` begrenzt die Profile (Vorgabe 30, höchstens 200). Hinein kommt nur, wer eine Einladung hat.
Tests: `test/server.test.js` (Regeln und Angriffe), `test/round.test.js` (App und Server zusammen).
