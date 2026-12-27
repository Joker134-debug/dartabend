# Dartabend (Arbeitstitel)

Dart-Zähler für Laptop, iPad (ab iPadOS 15) und iPhone. Eine Web-App ohne Framework und ohne Laufzeit-Abhängigkeiten.

- `src/engine.js` Spielregeln, Checkout-Wege, Statistik. Ohne Oberfläche, läuft auch in Node.
- `src/store.js` Speicherung auf dem Gerät, Export und Import.
- `src/board.js`, `src/app.js`, `src/style.css` Oberfläche.
- `dist/Dartabend.html` fertige Einzeldatei zum Doppelklicken.
- `docs/` installierbare Fassung mit Offline-Betrieb, ausgeliefert über GitHub Pages: https://joker134-debug.github.io/dartabend/

Bauen: `node tools/build.js` (nur Node nötig). Testen: `npm i`, `npm test`, `CHROME=/pfad/zu/chrome npm run test:ui`.

## Regeln für Änderungen
- Syntax höchstens ES2015, kein CSS/JS, das Safari 15.0 nicht kennt (`:has`, `dvh`, `color-mix`, Verschachtelung, `.at()`, `structuredClone`).
- Ein Spiel ist `cfg` plus Ereignisliste, der Stand wird immer neu berechnet. Online-Spiel soll dieselbe Liste übertragen.
- Überworfen zählt als 3 Pfeile mit 0 Punkten. Rest 50 zählt bei Einzelpfeilen als Doppelversuch, wenn 25/Bull getroffen wurde oder es der letzte Pfeil war.
- Speicherschlüssel `dart.v1`: bestehende Daten müssen nach Updates lesbar bleiben.
