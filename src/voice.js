/* Sprachausgabe: fertig aufgenommene Ansagen statt der Browserstimme, damit sie auf jedem Gerät gleich klingt.
   Hier stehen alle Texte. Nach einer Änderung die Aufnahmen neu erzeugen, siehe tools/stimme.py. */
(function (root) {
  'use strict';
  /* Sprüche nach Doppel, 25 ist das Bull. Der erste Eintrag kommt beim ersten Mal, danach geht es reihum.
     Echte Namen vor einer bezahlten Fassung entfernen oder erlauben lassen. */
  var QUIPS = {
    1: ['Doppel 1. Das Irrenhaus hat jetzt Sprechstunde.', 'Doppel 1. Willkommen in der Anstalt, Sir.'],
    2: ['Doppel 2. Von hier aus sieht man das Madhouse schon.', 'Doppel 2. Wie es so weit kommen konnte, besprechen wir später.'],
    3: ['Doppel 3. Ganz unten. Auf der Scheibe, meine ich.', 'Doppel 3. Klein, aber dafür schwer zu treffen.'],
    4: ['Doppel 4. Vier gewinnt. Theoretisch.', 'Doppel 4. Der Weg zum Madhouse ist ausgeschildert.'],
    5: ['Doppel 5. Das beste Doppel von Luke Littler. Nur zur Einordnung.', 'Doppel 5. High Five, sobald er steckt.'],
    6: ['Doppel 6. Ganz rechts. Das andere Rechts, Sir.', 'Doppel 6. Ein Sechser im Lotto wäre wahrscheinlicher. Überraschen Sie mich.'],
    7: ['Doppel 7. Ein gewisser Geheimagent hätte längst getroffen.', 'Doppel 7. Sieben auf einen Streich. Einer würde genügen.'],
    8: ['Doppel 8. Mach mir den van Veen!', 'Doppel 8. Halbieren ist erlaubt. Verzweifeln auch.'],
    9: ['Doppel 9. Das hat sich niemand freiwillig gestellt.', 'Doppel 9. Alle Neune gibt es beim Kegeln. Hier reicht einer.'],
    10: ['Mach mir den Littler!', 'Doppel 10. Mach mir den Littler!'],
    11: ['Doppel 11. Ein Elfmeter. Und der Torwart ist nicht da.', 'Doppel 11. Elf Freunde sollt ihr sein. Einer, der trifft, würde reichen.'],
    12: ['Doppel 12. High Noon an der Scheibe.', 'Doppel 12. Fünf vor zwölf war gestern.'],
    13: ['Doppel 13. Aberglaube ist etwas für Leute, die danebenwerfen.', 'Doppel 13. Freitag der Dreizehnte, nur mit Pfeilen.'],
    14: ['Doppel 14. Links außen. Da steckt sonst nur die Wand voller Löcher.', 'Doppel 14. Wie der Valentinstag. Etwas Liebe für das Doppel, bitte.'],
    15: ['Doppel 15. Die Viertelstunde der Wahrheit.', 'Doppel 15. Ich hoffe, die Ausrede liegt schon bereit.'],
    16: ['Doppel 16. Viermal halbiert, und wir sehen uns im Madhouse.', 'Doppel 16. Das Wohnzimmer der Profis. Schuhe bitte ausziehen.'],
    17: ['Doppel 17. Eine mutige Entscheidung. Falls es eine war.', 'Doppel 17. Hier hilft nur noch Talent. Oder Glück. Eher Glück.'],
    18: ['Doppel 18. Mach mir den van Gerwen!', 'Doppel 18. Ab hier wird es erwachsen.'],
    19: ['Doppel 19. Knapp vorbei an der schönen Zwanzig.', 'Doppel 19. Exotisch. Ich habe die Statistik dazu lieber gelöscht.'],
    20: ['Doppel 20. Tops. Und bitte nicht wieder die Eins.', 'Doppel 20. Tops. Das Publikum erhebt sich. Also ich.'],
    25: ['Bull. Mitten ins Schwarze. Es ist rot, aber Sie verstehen mich.', 'Bull. Falls es danebengeht, habe ich nichts gesehen.']
  };
  /* Ansagen mit mehreren Fassungen */
  var LINES = {
    hello: ['Zu Ihren Diensten, Sir. Ich zähle mit.'],
    welcome: ['Welcome, welcome, meine Freunde!'],
    bust: ['Überworfen. Ich habe es kommen sehen.', 'Überworfen. Sehr großzügig von Ihnen.', 'Überworfen. Rechnen übernehme besser ich.'],
    leg: ['Leg gewonnen. Sauber gemacht.', 'Leg gewonnen. Das war Präzision.'],
    match: ['Spiel gewonnen. Es war mir ein Vergnügen.', 'Spiel gewonnen. Ich lasse den Champagner kaltstellen.'],
    done: ['Geschafft. Ich bin stolz, soweit mir das möglich ist.'],
    bull: ['Bull.'], any: ['Bull oder fünfundzwanzig.'],
    s0: ['Null. Ich lösche die Aufzeichnung.', 'Null Punkte. Der Wand geht es gut.'],
    s26: ['Sechsundzwanzig. Die Waschmaschine läuft.', 'Sechsundzwanzig. Frühstück ist fertig.'],
    s100: ['Einhundert. Sehr ordentlich.'],
    s140: ['Einhundertvierzig. Jetzt wird es ernst.'],
    s180: ['Einhundertachtzig! Meine Sensoren sind begeistert.', 'Einhundertachtzig! Bemerkenswert, Sir.']
  };
  /* Häufige Vornamen. Wer nicht dabei ist, wird ohne Namen angesagt. */
  var NAMES = ('Alex Alexander Alexandra Ali Andrea Andreas Andi Angelika Anja Anna Anne Anton Antonia Ben Benjamin Bernd Birgit Björn Carina Carsten Chris Christian Christina ' +
    'Christoph Claudia Clemens Daniel Daniela David Dennis Dieter Dirk Dominik Elias Emil Emma Erik Fabian Felix Finn Flo Florian Frank Franziska Franz Fritz Georg Gerd Günther ' +
    'Hannah Hannes Hans Heike Heinz Helmut Henrik Holger Ina Ines Ingo Jakob Jan Jana Janine Jannik Jens Jessica Joachim Johanna Johannes Jonas Jörg Josef Julia Julian Jürgen ' +
    'Kai Karin Karl Katharina Kathrin Kevin Klaus Konstantin Lara Laura Lea Lena Leon Leonie Lisa Louis Luca Lukas Manfred Manuel Manuela Marc Marcel Marco Maria Marie Mario Marius ' +
    'Markus Martin Martina Marvin Matthias Max Maximilian Melanie Micha Michael Michi Mike Mia Moritz Nadine Nico Nicole Niklas Nils Nina Noah Oliver Olli Oskar Pascal Patrick Paul ' +
    'Paula Peter Petra Philipp Ralf Rainer Rene Robert Robin Roland Sabine Sandra Sara Sascha Sebastian Silke Simon Sina Sophie Stefan Stefanie Steffen Susanne Sven Tanja Theo Thomas ' +
    'Thorsten Till Tim Timo Tina Tobias Tobi Tom Toni Udo Ulrich Uwe Vanessa Viktor Volker Werner Wolfgang Yannick Papa Mama Opa Oma').split(' ');

  function plain(t) { return String(t).trim().toLowerCase().replace(/^dr\.? /, ''); }
  /* Aufnahme zu einem Namen: erst der ganze (Computergegner), dann der Vorname */
  function nameKey(name, has) {
    var t = plain(name), first = t.split(/[\s-]+/)[0];
    return has('@' + t) ? '@' + t : has('@' + first) ? '@' + first : null;
  }
  /* Welches einzelne Doppel macht den Rest aus? 0 heißt: keins */
  function doubleFor(score) { return score === 50 ? 25 : score >= 2 && score <= 40 && score % 2 === 0 ? score / 2 : 0; }

  /* Alles, was aufgenommen wird: Schlüssel und Text. "p60" Punkte, "n40" Rest, "q10.0" Spruch, "D5" und "T5" Trainingsziel */
  function script(bots) {
    var out = {}, i;
    for (i = 0; i <= 180; i++) if ([163, 166, 169, 172, 173, 175, 176, 178, 179].indexOf(i) < 0) out['p' + i] = i + '.';
    for (i = 1; i <= 180; i++) if (out['p' + i]) out['n' + i] = i === 170 ? 'Sie benötigen 170. Der Big Fish, Sir.' : 'Sie benötigen ' + i + '.';
    for (i = 1; i <= 20; i++) { out['D' + i] = 'Doppel ' + i + '.'; out['T' + i] = 'Triple ' + i + '.'; }
    Object.keys(QUIPS).forEach(function (d) { QUIPS[d].forEach(function (t, k) { out['q' + d + '.' + k] = t; }); });
    Object.keys(LINES).forEach(function (l) { LINES[l].forEach(function (t, k) { out[l + '.' + k] = t; }); });
    NAMES.concat(bots || []).forEach(function (n) { out['@' + plain(n)] = n + '.'; });
    return out;
  }

  /* Abspielen. pack: { index: { Schlüssel: [Anfang, Länge] }, load: function (fertig(ArrayBuffer oder null)) } */
  function player(pack) {
    var Ctx = root.AudioContext || root.webkitAudioContext, ctx = null, data = null, loading = false, wanted = null, running = null, turn = 0, seen = {};
    function has(k) { return Object.prototype.hasOwnProperty.call(pack.index, k); }
    function load() {
      if (data || loading || !Ctx) return;
      loading = true;
      pack.load(function (buf) {
        loading = false; data = buf;
        /* Kam die Ansage während des Ladens, ist sie nach ein paar Sekunden überholt */
        if (data && wanted && Date.now() - wanted.at < 4000) play(wanted.keys);
        wanted = null;
      });
    }
    /* iPhone und iPad geben den Ton erst nach einer Berührung frei und nehmen ihn nach Anrufen oder Sperren wieder weg */
    function unlock() {
      if (!Ctx) return;
      if (!ctx) ctx = new Ctx();
      if (ctx.state !== 'running' && ctx.resume) { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
      load();
    }
    function stop() {
      turn++;
      if (!running) return;
      var now = ctx.currentTime, r = running; running = null;
      r.gain.gain.setValueAtTime(1, now); r.gain.gain.linearRampToValueAtTime(0, now + .06);
      r.list.forEach(function (s) { try { s.stop(now + .07); } catch (e) { /* schon zu Ende */ } });
    }
    function play(keys) {
      stop();
      var mine = turn, bufs = [], open = keys.length;
      if (!open) return;
      function ready() {
        if (--open || mine !== turn) return;
        var gain = ctx.createGain(), at = ctx.currentTime + .03, list = [];
        gain.connect(ctx.destination);
        bufs.forEach(function (b) {
          if (!b) return;
          var s = ctx.createBufferSource(); s.buffer = b; s.connect(gain); s.start(at); at += b.duration; list.push(s);
        });
        running = { gain: gain, list: list };
      }
      keys.forEach(function (k, i) {
        var p = pack.index[k];
        /* Safari 15 kennt decodeAudioData zuverlässig nur mit Rückrufen */
        var job = ctx.decodeAudioData(data.slice(p[0], p[0] + p[1]), function (b) { bufs[i] = b; ready(); }, ready);
        if (job && job.catch) job.catch(function () {});
      });
    }
    /* Reihum durch die Fassungen, damit sich nichts sofort wiederholt */
    function pick(key, n) { seen[key] = key in seen ? (seen[key] + 1) % n : key.charAt(0) === 'q' ? 0 : Math.floor(Math.random() * n); return key + '.' + seen[key]; }
    return {
      unlock: unlock, stop: function () { wanted = null; stop(); }, has: has,
      line: function (l) { return pick(l, LINES[l].length); },
      points: function (n) { return LINES['s' + n] ? pick('s' + n, LINES['s' + n].length) : 'p' + n; },
      quip: function (d) { var k = pick('q' + d, QUIPS[d].length); return { key: k, text: QUIPS[d][+k.split('.')[1]] }; },
      name: function (n) { return nameKey(n, has); },
      say: function (keys) {
        keys = keys.filter(function (k) { return k && has(k); });
        if (!Ctx || !keys.length) return;
        unlock(); api.last = keys;
        if (data) play(keys); else wanted = { keys: keys, at: Date.now() };
      },
      state: function () { return { loaded: !!data, playing: !!running, audio: ctx ? ctx.state : 'none' }; }
    };
  }
  var api = { QUIPS: QUIPS, LINES: LINES, NAMES: NAMES, script: script, doubleFor: doubleFor, nameKey: nameKey, player: player, last: null };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Voice = api;
})(typeof self !== 'undefined' ? self : this);
