/* Sprachausgabe: fertig aufgenommene Ansagen statt der Browserstimme, damit sie auf jedem Gerät gleich klingt.
   Hier stehen alle Texte. Nach einer Änderung die Aufnahmen neu erzeugen, siehe tools/stimme.py. */
(function (root) {
  'use strict';
  /* Sprüche nach Doppel, 25 ist das Bull. Der erste Eintrag kommt beim ersten Mal, danach geht es reihum.
     Echte Namen vor einer bezahlten Fassung entfernen oder erlauben lassen. */
  var QUIPS = {
    1: ['Doppel 1! Das Irrenhaus hat jetzt Sprechstunde!', 'Doppel 1! Pack die Zahnbürste ein, das kann hier länger dauern!', 'Doppel 1! Von hier ist noch keiner freiwillig weggekommen!'],
    2: ['Doppel 2! Das Madhouse winkt schon!', 'Doppel 2! Kleiner geht es kaum, peinlicher auch nicht!', 'Doppel 2! Da wollte wohl jemand die ganze Scheibe kennenlernen!'],
    3: ['Doppel 3! Aller guten Dinge sind drei. Na ja, fast aller!', 'Doppel 3! Tiefer geht es nur noch in den Keller!', 'Doppel 3! Wer hat dich denn hier ausgesetzt?'],
    4: ['Doppel 4! Vier gewinnt! Theoretisch!', 'Doppel 4! Triff, sonst wird es gleich richtig albern!', 'Doppel 4! Augen auf und durch! Augen auf ist wichtig!'],
    5: ['Doppel 5! Das beste Doppel von Luke Littler! Und deins?', 'Doppel 5! High Five, wenn er steckt!', 'Doppel 5! Fünf Euro ins Phrasenschwein, wenn das klappt!'],
    6: ['Doppel 6! Ganz rechts! Nein, das andere Rechts!', 'Doppel 6! Ein Sechser im Lotto wäre wahrscheinlicher!', 'Doppel 6! Mensch ärgere dich nicht, wirf einfach!'],
    7: ['Doppel 7! Sieben auf einen Streich! Einer reicht!', 'Doppel 7! Wer hat dir denn diesen Weg empfohlen?', 'Doppel 7! Hinter den sieben Bergen steckt sonst nur der Pfeil!'],
    8: ['Doppel 8! Mach mir den van Veen!', 'Doppel 8! Volle Achtung, bitte!', 'Doppel 8! Gute Nacht, wenn der jetzt danebengeht!'],
    9: ['Doppel 9! Alle Neune! Ach nein, falscher Sport!', 'Doppel 9! Das stellt sich doch keiner freiwillig!', 'Doppel 9! Mutig! Oder verrechnet?'],
    10: ['Mach mir den Littler!', 'Doppel 10! Komm schon, mach mir den Littler!', 'Zwanzig Rest! Mach mir den Littler, aber zackig!'],
    11: ['Doppel 11! Elfmeter! Und der Torwart holt gerade Bier!', 'Doppel 11! Helau und Alaaf, jetzt aber rein damit!', 'Doppel 11! Elf Freunde sollt ihr sein! Einer muss treffen!'],
    12: ['Doppel 12! High Noon! Zieh, Cowboy!', 'Doppel 12! Zwölf Uhr mittags, und der Arm wackelt!', 'Doppel 12! Ein Dutzend Ausreden zählt nicht!'],
    13: ['Doppel 13! Bitte jetzt keine schwarze Katze!', 'Doppel 13! Freitag der Dreizehnte, nur mit Pfeilen!', 'Doppel 13! Jetzt schlägt es aber dreizehn!'],
    14: ['Doppel 14! Links außen, da wohnt sonst nur die Wand!', 'Doppel 14! Romantisch! Wie der Valentinstag, nur mit Bier!', 'Doppel 14! In vierzehn Tagen hast du ihn bestimmt!'],
    15: ['Doppel 15! Ausrede schon fertig?', 'Doppel 15! Die Viertelstunde der Wahrheit!', 'Doppel 15! Unten links! Wie der Knopf für den Notausgang!'],
    16: ['Doppel 16! Das Wohnzimmer der Profis! Schuhe aus!', 'Doppel 16! Einmal halbieren geht noch. Und noch mal. Und noch mal!', 'Doppel 16! Den trifft sogar meine Oma. Also streng dich an!'],
    17: ['Doppel 17! Hast du dich verlaufen?', 'Doppel 17! Da hilft nur noch Glück! Viel Glück!', 'Doppel 17! Siebzehn und vier wäre einfacher gewesen!'],
    18: ['Doppel 18! Mach mir den van Gerwen!', 'Doppel 18! Endlich volljährig! Jetzt benimm dich auch so!', 'Doppel 18! Und danach gibt es Freibier! Von dir!'],
    19: ['Doppel 19! Die Zwanzig hatte wohl schon zu?', 'Doppel 19! Exotisch! Dazu passt ein Schirmchen im Bier!', 'Doppel 19! Kreativ gerechnet! Jetzt kreativ treffen!'],
    20: ['Doppel 20! Tops! Und bitte nicht wieder in die Eins!', 'Doppel 20! Tops! Alle mal kurz das Bier festhalten!', 'Doppel 20! Tops oder Flop, mein Freund!'],
    25: ['Bull! Mitten rein! Wie die Gabel in die Currywurst!', 'Bull! Jetzt bloß nicht den Rahmen treffen!', 'Bull! Rot, klein und gemein! Hau ihn rein!']
  };
  /* Sprüche nach Spielsituation. Die Punktzahl selbst wird vorher angesagt. Wann was kommt, steht in react() */
  var LINES = {
    hello: ['So! Ab jetzt rede ich hier mit!'],
    welcome: ['Welcome, welcome, meine Freunde!'],
    start: ['Pfeile raus, Bäuche rein, los geht es!', 'Auf geht es! Und denkt dran: Die Scheibe ist das Runde an der Wand!', 'Game on! Möge der Bessere gewinnen. Oder der Nüchterne!', 'Los geht es! Wer verliert, holt Getränke!'],
    startherm: ['Gegen Hermanski! Bringt euch in Sicherheit!', 'Hermanski wirft mit! Bitte alle Haustiere aus dem Raum!'],
    c180: ['Alter Schwede, die Scheibe braucht jetzt erst mal einen Schnaps!', 'Leck mich fett! Ruft den Ally Pally an!', 'Ist das hier ein Dartabend oder eine Machtdemonstration?', 'Drei Pfeile, ein Wohnzimmer! Wahnsinn!', 'Schnell, macht ein Foto! Das glaubt euch keiner!'],
    top: ['Meine Fresse, war das gut!', 'Hallo? Dopingkontrolle, bitte!', 'Da muss sogar die Scheibe schlucken!', 'Sauber! Wer bist du, und was hast du mit unserem Freund gemacht?', 'Nicht schlecht für jemanden mit nur zwei Händen!'],
    ton: ['Dreistellig! Mama wäre stolz!', 'Aha! Geht doch!', 'Da hat aber einer heimlich geübt!', 'Schön! Jetzt bloß nicht übermütig werden!', 'Läuft bei dir!'],
    s26: ['Die Waschmaschine läuft, Schleudergang inklusive!', 'Der Klassiker! Frisch gewaschen und gebügelt!', 'Und jetzt bitte Weichspüler nachfüllen!', 'Ein Frühstück mit Ei, bitte!', 'Zwanzig, Eins, Fünf! Das ganze Elend auf einen Blick!'],
    zero: ['Die Wand sagt danke für die Aufmerksamkeit!', 'Nichts! Aber mit viel Gefühl!', 'War das schon der Wurf, oder hast du gewunken?', 'Die Scheibe hängt übrigens da vorne!', 'Null! Immerhin fehlerfrei danebengeworfen!'],
    low: ['Das war Abrissarbeit, kein Darten!', 'Mein Beileid an die Pfeile!', 'Hast du die mit links geworfen? Oder mit dem Fuß?', 'Das zählt bei uns noch als Einwerfen!', 'Wenig Punkte, aber die Frisur sitzt!', 'Trink was! Oder trink nichts mehr! Eins von beiden!'],
    miss: ['Knapp daneben ist auch vorbei!', 'Das Doppel lebt noch! Und lacht!', 'Checkst du schon, oder stellst du noch?', 'Der Draht sagt nein!', 'Doppel buchstabiert man übrigens nicht D, R, A, H, T!', 'So nah dran! Und doch so weit weg vom Bier!'],
    bust: ['Überworfen! Mathe war wohl auch nicht dein Fach, was?', 'Überworfen! Zu viel des Guten!', 'Überworfen! Taschenrechner gefällig?', 'Überworfen! Zurück auf Los, und kein Geld für dich!', 'Überworfen! Gierig, gierig!'],
    bust2: ['Schon wieder überworfen! Du machst das mit Absicht, oder?', 'Und wieder überworfen! Dafür gibt es bald eine Rabattkarte!', 'Überworfen, die Zweite! Und Klappe!'],
    same: ['Schon wieder genau dasselbe! Hast du das auswendig gelernt?', 'Déjà-vu! Das hatten wir doch gerade!', 'Beständig! Leider!'],
    ahead: ['Da vorne ist es ganz schön einsam, was?', 'Der Vorsprung hat bald eine eigene Postleitzahl!', 'Lass den anderen auch noch was übrig!', 'Du kannst ja schon mal die Siegerrunde bestellen!'],
    behind: ['Du liegst nicht hinten, du nimmst nur Anlauf!', 'Soll ich schon mal ein Taxi rufen?', 'Von hinten sieht man wenigstens alles!', 'Dabei sein ist alles! Hat man mir gesagt!'],
    pass: ['Und vorbei! Wer bremst, verliert!', 'Führungswechsel! Tschüss, war schön mit dir!', 'Überholt! Blinker hat er vergessen!'],
    leg: ['Leg gewonnen! Rein, raus, Applaus!', 'Leg gewonnen! Der Nächste, bitte!', 'Leg gewonnen! Und keiner hat sich verletzt!', 'Leg gewonnen! Das gibt einen Strich auf dem Deckel!'],
    comeback: ['Leg gewonnen! Von den Toten auferstanden!', 'Leg gewonnen! Was für eine Aufholjagd! Da war doch schon alles verloren!', 'Leg gewonnen! Totgesagte werfen länger!'],
    bigout: ['Ausgemacht! Was für ein Finish! Ich brauche ein Sauerstoffzelt!', 'Ausgemacht! Dreistellig! Einfach mal frech weggecheckt!', 'Ausgemacht! Das war ja unverschämt gut!'],
    slowleg: ['Leg gewonnen! Endlich! Ich hatte schon Spinnweben!', 'Leg gewonnen! Das hat länger gedauert als meine Steuererklärung!', 'Leg gewonnen! Weckt die anderen auf!'],
    fastleg: ['Leg gewonnen! Hattest du noch was vor?', 'Leg gewonnen! Schneller als der Pizzabote!'],
    match: ['Spiel gewonnen! Runde aufs Haus! Also, auf dein Haus!', 'Spiel gewonnen! Verneigt euch, ihr Amateure!', 'Spiel gewonnen! Der Verlierer spült die Gläser!', 'Spiel gewonnen! Bitte keine Autogramme vor dem ersten Bier!', 'Spiel gewonnen! Heute Kneipe, morgen Ally Pally!'],
    botgood: ['Der Computer trinkt halt nichts! Unfair!', 'Und dabei hat der nicht mal Arme!', 'Zieht dem mal einer den Stecker?'],
    botwin: ['Der Computer gewinnt! Er hat nicht mal geschwitzt!', 'Der Computer gewinnt! Und du hast ihn auch noch aufgeladen!', 'Der Computer gewinnt! Schieb es einfach auf das Internet!'],
    herm: ['Oh, Hermanski! Der Arme!', 'Hermanski, die Scheibe! Nicht die Lampe!', 'Typisch Hermanski! Hauptsache dabei!', 'Hermanski hat wieder den Schirmständer im Visier!', 'Bitte nicht lachen! Hermanski gibt sein Bestes!'],
    hermgood: ['Moment mal! Das war Hermanski?', 'Hermanski trifft! Schreibt das Datum auf!'],
    hermwin: ['Hermanski gewinnt! Ihr solltet euch alle schämen!', 'Hermanski gewinnt! Darüber reden wir nie wieder!'],
    idle: ['Hallo? Ist da noch jemand?', 'Bist du beim Wurf eingeschlafen?', 'Ich will ja nicht drängeln. Doch, eigentlich schon!', 'Holst du die Pfeile oder schnitzt du neue?', 'Das Bier läuft nicht weg! Das Spiel schon!'],
    undo: ['Aha! Da wird getrickst!', 'Rückgängig! Das Leben müsste so einen Knopf haben!', 'Ich habe das genau gesehen!'],
    done: ['Geschafft! Das Training ist durch, und du auch!', 'Geschafft! Dafür darfst du dir jetzt selbst auf die Schulter klopfen!'],
    cgood: ['Die Kreide glüht!', 'Da räumt aber einer auf!', 'Alles zu! Wie die Kneipe am Montag!'],
    n3: ['Drei Pfeile, drei Punkte! Fairer Tausch!'], n7: ['Glückszahl! Merkt man leider nicht!'], n11: ['Schnapszahl! Du weißt, was das heißt!'], n13: ['Unglückszahl! Erklärt einiges!'],
    n22: ['Schnapszahl! Prost!'], n33: ['Schnapszahl! Weg damit!'], n42: ['Die Antwort auf alles! Nur nicht auf Dart!'], n44: ['Schnapszahl! Ich halte dir das Glas!'], n45: ['Ein Klassiker der Mittelmäßigkeit!'],
    n60: ['Solide! Wie ein Schrank von Oma!'], n66: ['Route Sechsundsechzig! Bitte rechts halten!'], n69: ['Da kichert doch wieder einer!', 'Ich sage dazu nichts! Kicher!'], n77: ['Schnapszahl! Und eine schöne dazu!'], n99: ['Neunundneunzig Luftballons, und kein einziger getroffen!'],
    n111: ['Dreimal die Eins! Schnapszahl für Fortgeschrittene!'],
    /* Schlicht, wenn die Sprüche ausgeschaltet sind */
    xbust: ['Überworfen.'], xleg: ['Leg gewonnen.'], xmatch: ['Spiel gewonnen.'], xdone: ['Geschafft.'], bull: ['Bull.'], any: ['Bull oder fünfundzwanzig.']
  };
  /* Wie oft ein Spruch kommt, wenn er passt. Alles andere kommt immer. */
  var ODDS = { ton: .6, low: .6, s26: .85, same: .8, ahead: .3, behind: .3, herm: .5, botgood: .5, undo: .35, n45: .4, n60: .25, n7: .5 };
  var FAR = 150;

  /* Größter Rückstand eines Spielers im laufenden Leg, aus dem Verlauf */
  function deficit(log, i, start, count) {
    var left = [], worst = 0, k;
    for (k = 0; k < count; k++) left.push(start);
    log.forEach(function (l) {
      left[l.player] = l.left;
      /* erst vergleichen, wenn die Runde für alle durch ist */
      if (l.player === count - 1 || l.player === i) worst = Math.max(worst, left[i] - Math.min.apply(null, left));
    });
    return worst;
  }
  /* Welche Situation ist gerade eingetreten? was: Stand vorher, now: Stand danach, level(id): Average des Computergegners oder 0.
     Liefert den Namen aus LINES oder null. */
  function react(was, now, level) {
    var l = now.last, x01 = now.cfg.game === 'x01', count = now.players.length;
    if (!l) return null;
    var i = l.player, id = now.players[i].id, bot = level(id), herm = id === 'bot-18';
    var own = was.log.filter(function (o) { return o.player === i; }), prev = own[own.length - 1];
    if (l.leg) {
      if (l.match && herm) return 'hermwin';
      if (l.match && bot) return 'botwin';
      if (x01 && l.from > 100) return 'bigout';
      if (l.match) return 'match';
      if (x01 && deficit(was.log, i, now.cfg.start, count) >= FAR) return 'comeback';
      if (x01 && l.darts > 60) return 'slowleg';
      if (x01 && now.cfg.start >= 501 && l.darts <= 21) return 'fastleg';
      return 'leg';
    }
    if (l.bust) return prev && prev.bust ? 'bust2' : 'bust';
    if (!x01) return l.marks >= 6 ? 'cgood' : l.marks === 0 && l.pts === 0 ? herm ? 'herm' : 'zero' : null;
    if (l.pts === 180) return 'c180';
    if (herm) return l.pts >= 60 ? 'hermgood' : l.pts <= 15 ? 'herm' : null;
    if (bot) return l.pts >= 100 ? 'botgood' : null;
    if (now.cfg.out !== 'single' && was.players[i].open && doubleFor(l.from)) return 'miss';
    if (l.pts >= 140) return 'top';
    if (l.pts === 111) return 'n111';
    if (l.pts >= 100) return 'ton';
    if (l.pts === 26) return 's26';
    if (l.pts === 0) return 'zero';
    if (prev && !prev.bust && prev.pts === l.pts) return 'same';
    if (LINES['n' + l.pts]) return 'n' + l.pts;
    if (l.pts <= 20) return 'low';
    if (count < 2) return null;
    var others = now.players.filter(function (p, k) { return k !== i; }).map(function (p) { return p.score; }), best = Math.min.apply(null, others);
    if (l.from > best && now.players[i].score < best && own.length) return 'pass';
    if (best - now.players[i].score >= FAR) return 'ahead';
    if (now.players[i].score - best >= FAR) return 'behind';
    return null;
  }

  /* Häufige Vornamen (Heike und Jörg klangen auch nach mehreren Anläufen falsch). Wer nicht dabei ist, wird ohne Namen angesagt. */
  var NAMES = ('Alex Alexander Alexandra Ali Andrea Andreas Andi Angelika Anja Anna Anne Anton Antonia Ben Benjamin Bernd Birgit Björn Carina Carsten Chris Christian Christina ' +
    'Christoph Claudia Clemens Daniel Daniela David Dennis Dieter Dirk Dominik Elias Emil Emma Erik Fabian Felix Finn Flo Florian Frank Franziska Franz Fritz Georg Gerd Günther ' +
    'Hannah Hannes Hans Heinz Helmut Henrik Holger Ina Ines Ingo Jakob Jan Jana Janine Jannik Jens Jessica Joachim Johanna Johannes Jonas Josef Julia Julian Jürgen ' +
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
    for (i = 1; i <= 180; i++) if (out['p' + i]) out['n' + i] = i === 170 ? 'Noch 170! Der Big Fish! Angel raus!' : 'Noch ' + i + '.';
    for (i = 1; i <= 20; i++) { out['D' + i] = 'Doppel ' + i + '.'; out['T' + i] = 'Dreifach ' + i + '.'; }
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
      joke: function (l) { var k = pick(l, LINES[l].length); return { key: k, text: LINES[l][+k.split('.')[1]] }; },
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
  var api = { QUIPS: QUIPS, LINES: LINES, ODDS: ODDS, react: react, deficit: deficit, NAMES: NAMES, script: script, doubleFor: doubleFor, nameKey: nameKey, player: player, last: null };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Voice = api;
})(typeof self !== 'undefined' ? self : this);
