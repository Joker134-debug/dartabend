# Dartabend

Dart-Zähler für Laptop, iPad (ab iPadOS 15) und iPhone. Eine Web-App ohne Framework. Einzige mitgelieferte Bibliothek ist PeerJS für das Online-Spiel (`src/vendor/`, MIT).

- `src/engine.js` Spielregeln, Checkout-Wege, Statistik. Ohne Oberfläche, läuft auch in Node.
- `src/bot.js` Computergegner: Zielwahl und Streuung. Die Gegner stehen in `FUN` und `TOP`. Kennungen beginnen mit `bot-`, sind für Menschen gesperrt und dürfen sich nie ändern, weil gespeicherte Spiele daran hängen. Rangliste und Averages in `TOP` ab und zu nachziehen, samt `TOP_DATE`. Echte Namen vor einer bezahlten Fassung entfernen oder erlauben lassen.
- `src/practice.js` Trainingsspiele Around the Clock und Hit the Target: Regeln, Zufallsziele, Bestwert-Schlüssel. Ohne Oberfläche.
- `src/voice.js` Texte der Ansagen und Doppel-Sprüche samt Abspielen, `src/stimme/` die fertigen Aufnahmen.
- `src/store.js` Speicherung auf dem Gerät, Export und Import.
- `src/net.js` Online-Spiel: Raum, Übertragung, Prüfung fremder Nachrichten. Ohne Oberfläche.
- `src/board.js`, `src/app.js`, `src/style.css` Oberfläche.
- `dist/Dartabend.html` fertige Einzeldatei zum Doppelklicken.
- `docs/` installierbare Fassung mit Offline-Betrieb, ausgeliefert über GitHub Pages: https://joker134-debug.github.io/dartabend/

Bauen: `node tools/build.js` (nur Node nötig). Testen: `npm i`, `npm test`, `CHROME=/pfad/zu/chrome npm run test:ui`.

## Regeln für Änderungen
- Syntax höchstens ES2015, kein CSS/JS, das Safari 15.0 nicht kennt (`:has`, `dvh`, `color-mix`, Verschachtelung, `.at()`, `structuredClone`).
- Ein Spiel ist `cfg` plus Ereignisliste, der Stand wird immer neu berechnet. Online überträgt dieselbe Liste.
- Überworfen zählt als 3 Pfeile mit 0 Punkten. Rest 50 zählt bei Einzelpfeilen als Doppelversuch, wenn 25/Bull getroffen wurde oder es der letzte Pfeil war.
- Speicherschlüssel `dart.v1`: bestehende Daten müssen nach Updates lesbar bleiben.

## Finishweg und Stellweg
- Geht mit den übrigen Pfeilen kein Finish, zeigt die Karte des Spielers am Zug den Stellweg (`setup()` in `src/engine.js`), umrandet statt gefüllt. Die Vorlieben für Reste stehen in `LEAVE`, Fehlwürfe ins Nachbarfeld sind eingerechnet.
- Bei Summeneingabe gibt es keine einzelnen Pfeile: Tippt man die ersten zwei Pfeile ein, erscheint der Weg für den dritten.

## Turnier und Einblendungen
- `db.tour` hält Spieler, Regeln und Paarungen (jeder gegen jeden). Ein Spiel gehört über seine Kennung dazu und wird in `archive()` eingetragen.
- Bildschirmfüllende Einblendungen (180, Madhouse bei 2 Rest) laufen über `splash()` neben `#app`, damit sie das Neuzeichnen überstehen.
- Spiele gegen den Computer zählen für Average und Bestwerte, nicht für die Siege in der Rangliste.

## Sprachausgabe
- Alle Texte stehen in `src/voice.js`: `QUIPS` (Sprüche je Doppel), `LINES` (Sprüche je Spielsituation), `react()` (welche Situation ist da), `ODDS` (wie oft), `NAMES` (Vornamen, die angesagt werden). Nach jeder Änderung dort oder an den Dartbots `python tools/stimme.py MODELLORDNER` laufen lassen (rund eine Minute), dann bauen. `test/voice.test.js` merkt, wenn Aufnahmen fehlen.
- Die Stimme ist Thorsten-Voice „emotional“ (Aufnahmen CC0, vom Sprecher selbst freigegeben) als Piper-Modell, je Ansage amüsiert, überrascht, genervt oder neutral (`MOOD`). Das Grundmodell wurde mit englischen Lessac-Aufnahmen vortrainiert: vor einer bezahlten Fassung deren Bedingungen prüfen. Neue Aufnahmen immer gegenhören: „Triple 5“ klang wie ein Schimpfwort, deshalb sagt die Stimme „Dreifach 5“.
- Im Web liegen die Aufnahmen in `docs/ansage-….bin`, geladen erst bei eingeschalteter Ansage und danach offline verfügbar. In `dist/Dartabend.html` sind sie eingebettet.
- In den Sprüchen stehen echte Spielernamen: vor einer bezahlten Fassung entfernen oder erlauben lassen.

## Dartabend und Bilder
- `src/evening.js` rechnet das Abendfazit aus (`games`, `summary`) und zeichnet die Bilder zum Teilen (`draw`). Ein Abend geht bis 6 Uhr morgens. Es zählen nur Spiele zwischen Menschen.
- Vorn liegt, wer die meisten Siege hat, bei gleich vielen der mit weniger Spielen. Danach ist es ein Gleichstand.
- Teilen geht über das Teilen-Menü des Geräts. Kann es keine Bilder, zeigt die App das Bild zum Speichern.
- Auf der Startseite steht nur, was man oft ändert. Alles andere klappt unter „Regeln“ auf.

## Practice
- `db.practice` hält Auswahl, laufendes Training (`current`) und Ergebnisse (`log`, höchstens 1.000). Dartbots stehen in `db.practice.bots`, nie in `db.picked`.
- Ein Training ist wie ein Spiel Regeln plus Ereignisliste (`H` Treffer, `M` daneben). Bestwerte gelten nur unter gleichen Regeln, siehe `key()`.
- Trainings stehen nicht in `db.history` und zählen nicht für Average und Rangliste. „Daten kopieren“ nimmt die Ergebnisse mit.

## Online-Spiel
- Ein Gerät eröffnet den Raum und führt das Spiel, die anderen treten mit dem Code bei. Die Geräte reden direkt miteinander (WebRTC), der kostenlose öffentliche Vermittler von PeerJS bringt sie nur zusammen. Es gibt keinen eigenen Server.
- Der Gastgeber nimmt nur Würfe von dem an, der am Zug ist. Nach dem Start kommt niemand Neues mehr hinein, wer schon dabei war, kommt mit seinem geheimen Schlüssel zurück.
- Die App des Gastgebers muss offen bleiben. Lädt sie neu, geht das Spiel weiter.
- Wird der Vermittler unzuverlässig: eigenen PeerServer aufsetzen, Adresse in `newPeer` (`src/net.js`) und `SERVER` (`tools/build.js`) eintragen.
- `test/online.test.js` spielt mit zwei Browsern über einen örtlichen Vermittler.

## Sicherheit
- Alles aus Speicher, Sicherung oder Netz ist fremd: erst durch die Prüfung in `src/store.js`, Anzeige immer über `esc()`. Neue Spielarten, Startwerte oder Einstellungen dort eintragen, sonst werden sie beim Laden verworfen (Original bleibt unter `dart.v1.defekt`).
- `tools/build.js` setzt eine Content-Security-Policy mit Prüfsummen. Keine `onclick`-Attribute, keine fremden Skripte. Server-Adressen für Online in `SERVER` eintragen.
- Der Service Worker speichert nur die Dateien aus `FILES`.
- Keine Schlüssel oder Passwörter ins Repository, es ist öffentlich.

## Doppelte Spieler
- Zusammenführen ändert keine Spiele. Der Doppelgänger bekommt `into` mit der Kennung des Spielers, für den er zählt. Überall über `Store.rootId` oder `byId` auflösen, nie Kennungen direkt vergleichen.
- Wer im selben Spiel oder Turnier steht, lässt sich nicht zusammenführen. Kennungen `bot-…` sind nie Menschen.

## Login und Runde
- `src/account.js` Anmeldung und Abgleich, `src/round.js` Oberfläche dazu, `server/` der Server. Ohne Adresse in `tools/build.js` (`API`) bleibt der Login unsichtbar.
- Links: `#runde=CODE` lädt ein, `#geraet=CODE` meldet ein weiteres Gerät an. `src/qr.js` zeichnet sie als QR-Code. In Safari auf iPhone und iPad kopiert die App die Einladung, weil die App auf dem Home-Bildschirm einen eigenen Speicher hat.
- Den Notfall-Code sieht nur, wer die Runde leitet. Alle anderen bekommen über "Neuen Zugang geben" einen neuen Link.
- Der Zugang liegt unter `dart.konto`, getrennt von den Spielen, und kommt nie in eine Sicherung.
- Für Leute, die der Server kennt, gilt dessen Name und Zuordnung. Trainings und Spiele gegen Dartbots werden nicht übertragen.
