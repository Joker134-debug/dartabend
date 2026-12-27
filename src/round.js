/* Oberfläche für Profil, Runde und Datenschutz. Die Hilfen kommen über init() aus app.js. */
(function (root) {
  'use strict';
  var A = root.Account, S = root.Store, h = null, asked = false;
  var WHY = { net: 'Keine Verbindung zum Server. Versuch es später noch einmal.', code: 'Der Code stimmt nicht oder ist abgelaufen. Lass dir eine neue Einladung schicken.',
    tries: 'Zu viele falsche Versuche. Warte eine Stunde und probier es dann noch einmal.', full: 'Die Runde ist voll.', name: 'Den Namen hat in der Runde schon jemand.',
    taken: 'Diesen Spieler hat inzwischen jemand anderes übernommen.', chief: 'Das darf nur, wer die Runde leitet.', login: 'Dieses Gerät ist nicht mehr angemeldet.', people: 'Die Runde hat zu viele Spieler. Führt doppelte zusammen.', person: 'Das geht bei diesem Spieler nicht.' };

  function okay() { return ['OK', function () {}, 'primary']; }
  function why(e) { return WHY.hasOwnProperty(e.why) ? WHY[e.why] : 'Der Server antwortet gerade nicht richtig. Versuch es später noch einmal.'; }
  function failed(e) { h.ask('Das hat nicht geklappt', [okay()], { text: why(e) }); h.render(); }
  function wait() { h.ask('Einen Moment …', [], { must: true }); }
  /* Zeigt "Einen Moment", bis der Server geantwortet hat */
  function during(job, done) {
    wait(); h.render();
    job.then(function (x) { h.ui.modal = null; done(x); h.render(); }, function (e) { h.ui.modal = null; failed(e); });
  }
  function sync() {
    if (!A.on() || !A.me()) return;
    var was = A.me().id;
    A.sync({ db: h.db, save: h.save, changed: function () {
      if (!A.me()) { h.ask('Du bist abgemeldet', [okay()], { text: 'Dieses Gerät gehört nicht mehr zur Runde. Deine Spiele bleiben hier gespeichert.' }); if (h.ui.view === 'round') h.ui.view = 'settings'; return h.render(); }
      if (h.ui.view === 'game' || h.ui.view === 'train' || h.ui.modal || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return;
      /* Die offene Seite kann nach dem Abgleich ins Leere zeigen */
      if (h.ui.player) h.ui.player = (h.byId(h.ui.player) || {}).id || null;
      if (h.ui.detail && !h.db.history.some(function (m) { return m.id === h.ui.detail; })) h.ui.detail = null;
      if (h.ui.view !== 'online' || was !== A.me().id) h.render();
    } });
  }
  /* Änderung, die für die ganze Runde gilt */
  function change(what, body, done) {
    during(A.call(what, body).then(function () { return A.sync({ db: h.db, save: h.save, changed: function () {} }); }), done || function () {});
  }

  /* ---------- Mitmachen ---------- */
  /* Links in die Runde: #runde=CODE für neue Leute, #geraet=CODE für ein weiteres Gerät */
  var LINK = /#(runde|geraet)=([A-Za-z0-9]{6,16})(?![A-Za-z0-9])/;
  /* Findet den Code in einem Link, in einer ganzen Nachricht oder so, wie ihn jemand abtippt */
  function read(text) {
    var m = LINK.exec(text = String(text));
    if (m) return m[2].toUpperCase();
    text = text.toUpperCase().replace(/[\s-]/g, '');
    return /^[A-Z0-9]{6,24}$/.test(text) ? text : '';
  }
  /* In Safari auf iPhone und iPad. Die App auf dem Home-Bildschirm hat dort einen eigenen Speicher, eine Anmeldung in Safari gilt für sie nicht. */
  function inSafari() { return navigator.standalone !== true && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.standalone === false && navigator.maxTouchPoints > 0)); }
  function mayPaste() { return !!(navigator.clipboard && navigator.clipboard.readText); }
  function login(text) {
    var paste = mayPaste();
    h.ask('In der Runde mitmachen', [h.cancel()], { cls: 'roundsheet', focus: paste ? '' : '#round',
      text: text || (paste ? 'Kopiere die Nachricht mit der Einladung und tippe hier auf „Einladung einfügen“. Einen Code kannst du auch eintippen.' : 'Gib den Code aus deiner Einladung oder von deinem anderen Gerät ein.'),
      html: (paste ? '<div class="stack">' + h.btn('roundpaste', '', 'Einladung einfügen', 'primary') + '</div>' : '') +
        '<form class="field roundcode"><input id="round" name="n" maxlength="400" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Code"><button' + (paste ? '' : ' class="primary"') + '>Weiter</button></form>' });
  }
  function paste() {
    navigator.clipboard.readText().then(function (t) {
      var c = read(t);
      if (c) enter(c); else { login('Da war keine Einladung dabei. Kopiere die ganze Nachricht mit dem Link und versuch es noch einmal.'); h.render(); }
    }, function () { login('Das Einfügen wurde nicht erlaubt. Halte den Finger auf das Feld und tippe auf „Einsetzen“.'); h.render(); });
  }
  /* Jemand hat einen Link geöffnet */
  function opened(kind, code) {
    var own = kind === 'geraet';
    if (inSafari()) return h.ask(own ? 'Gerät anmelden' : 'Du bist eingeladen', [['Einladung für die App kopieren', function () { carry(kind, code); }, 'primary'], ['Hier im Browser mitmachen', function () { enter(code); }], h.cancel()],
      { text: 'Am besten geht es mit der App auf dem Home-Bildschirm. Kopiere die Einladung, dann musst du dort nichts abtippen.' });
    if (own) return h.ask('Dieses Gerät anmelden?', [['Anmelden', function () { enter(code); }, 'primary'], h.cancel()], { text: 'Danach gehört es zu deinem Profil in der Runde.' });
    enter(code);
  }
  function carry(kind, code) {
    var steps = function (ok) {
      h.ask(ok ? 'Kopiert. So geht es weiter:' : 'So geht es weiter:', [['Verstanden', function () {}, 'primary']], { html: (ok ? '' : '<div class="code small" aria-label="Code">' + pretty(code) + '</div>') +
        '<ol class="steps"><li>Noch kein Dartabend-Symbol? Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“.</li><li>Öffne Dartabend über das Symbol.</li><li>Tippe dort auf „In der Runde mitmachen“.</li><li>' +
        (ok ? 'Tippe auf „Einladung einfügen“ und erlaube das Einsetzen.' : 'Gib den Code von oben ein.') + '</li></ol>' });
      h.render();
    };
    if (!navigator.clipboard) return steps(false);
    navigator.clipboard.writeText(h.page + '#' + kind + '=' + code).then(function () { steps(true); }, function () { steps(false); });
  }
  var invite = null;
  function enter(code) {
    during(A.code(code), function (x) {
      if (x.kind === 'device') return welcome();
      invite = { code: code, people: x.people }; who();
    });
  }
  function who(text) {
    var l = invite.people;
    h.ask('Wie heißt du?', [h.cancel()], { cls: 'roundsheet', focus: l.length ? '' : '#round', text: text || (l.length ? 'Steht dein Name schon hier? Dann tippe ihn an.' : 'So sehen dich die anderen. Ein Spitzname reicht.'),
      html: (l.length ? '<div class="list pick">' + l.map(function (p) { return h.btn('roundclaim', p.id, '<span>' + h.esc(p.name) + '</span>' + h.ic('next'), 'cell'); }).join('') + '</div>' : '') +
        '<form class="field roundname"><input id="round" name="n" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="' + (l.length ? 'Oder neuer Name' : 'Dein Name') + '" aria-label="Dein Name"><button class="primary">Mitmachen</button></form>' });
  }
  function join(name, id) {
    wait(); h.render();
    A.join(invite.code, name, id).then(function (x) {
      invite = null;
      /* Allen anderen hilft die Leitung mit einem neuen Link, nur sie selbst braucht einen Notfall-Code */
      if (A.me().chief) rescue(x.rescue); else welcome();
      h.render();
    }, function (e) { h.ui.modal = null; if (e.why === 'name') { who(WHY.name + ' Nimm einen anderen, zum Beispiel mit Nachnamen.'); h.render(); } else failed(e); });
  }
  function pretty(c) { c = String(c).replace(/[^A-Z0-9]/g, ''); var n = c.length === 10 ? 5 : c.length === 6 ? 3 : 4, r = []; for (var i = 0; i < c.length; i += n) r.push(c.slice(i, i + n)); return r.join(' '); }
  function rescue(c) {
    h.ask('Dein Notfall-Code', [['Ich habe ihn notiert', welcome, 'primary']], { must: true, text: 'Du leitest die Runde. Mit diesem Code kommst du wieder hinein, wenn dein Gerät weg ist. Mach ein Foto davon oder schreib ihn auf. Er wird nur jetzt gezeigt.',
      html: '<div class="code small" aria-label="Notfall-Code">' + pretty(c) + '</div>' });
  }
  /* Nach dem Anmelden: Wer auf diesem Gerät bist du? Bei genau gleichem Namen ist das klar, und ohne Spiele ist es egal. */
  function welcome() {
    var first = A.sync({ db: h.db, save: h.save, changed: function () {} });
    wait();
    first.then(function () {
      h.ui.modal = null;
      if (!A.me()) return failed({ why: 'login' });
      var me = h.byId(A.me().id), l = !me ? [] : h.visible().filter(function (p) {
        return !A.known(p.id) && !S.met(h.db, p.id, me.id) && h.db.history.some(function (m) { return m.cfg.players.some(function (q) { return S.rootId(h.db.players, q.id) === p.id; }); });
      });
      var same = l.filter(function (p) { return p.name.toLowerCase() === me.name.toLowerCase(); });
      if (same.length === 1) mine(same[0].id);
      else if (l.length) h.ask('Hast du hier schon gespielt?', [['Nein, ich bin nicht dabei', ready]], { must: true, text: 'Tippe auf deinen Namen, dann zählen diese Spiele für dich.',
        html: '<div class="list pick">' + l.map(function (p) { return h.btn('roundme', p.id, h.avatar(p) + '<span class="txt pad-l"><b>' + h.esc(p.name) + '</b></span>', 'cell'); }).join('') + '</div>' });
      else ready();
      h.render();
    });
  }
  function mine(id) { S.merge(h.db, id, A.me().id); h.save(); ready(); }
  function ready() {
    h.ui.player = h.ui.detail = null; h.ui.view = 'home'; root.scrollTo(0, 0);
    h.ask('Du bist dabei, ' + A.me().name + '!', [['Los geht’s', function () { sync(); }, 'primary']], { must: true, text: A.problem ? 'Deine Spiele werden abgeglichen, sobald der Server erreichbar ist.' : 'Ab jetzt zählen deine Spiele in der gemeinsamen Statistik. Mehr musst du nicht tun.' });
  }

  /* ---------- Seiten ---------- */
  function section() {
    if (!A.on()) return '';
    var me = A.me();
    return '<h2>Deine Runde</h2><div class="list">' + (me ? h.btn('view', 'round', h.avatar(me) + '<span class="txt pad-l"><b>' + h.esc(me.name) + '</b><small>Angemeldet</small></span>' + h.ic('next'), 'cell')
      : h.btn('roundlogin', '', '<span>In der Runde mitmachen</span>' + h.ic('next'), 'cell')) + '</div><p class="foot">' + (me ? 'Deine Spiele zählen auf allen deinen Geräten und in der gemeinsamen Rangliste.' : 'Mit einer Einladung habt ihr eine gemeinsame Statistik auf allen Geräten, und jeder steht nur einmal drin. Ohne Anmeldung geht alles andere wie bisher.') + '</p>';
  }
  function row(a, v, label, cls) { return h.btn(a, v, '<span>' + label + '</span>' + (cls ? '' : h.ic('next')), 'cell' + (cls ? ' ' + cls : '')); }
  function round() {
    var x = A.info(), n = A.waiting(h.db), me = x.me;
    var state = A.busy ? 'Wird abgeglichen …' : A.problem ? why({ why: A.problem }) : n ? n + (n === 1 ? ' Spiel wartet' : ' Spiele warten') + ' noch auf den Abgleich.' : x.at ? 'Alles abgeglichen, ' + new Date(x.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.' : '';
    return '<main class="page narrow">' + h.backBar() + '<h1>Deine Runde</h1><p class="foot" role="status">' + h.esc(state) + '</p>' +
      '<h2>Mit Profil dabei</h2><div class="list">' + x.members.map(function (p) {
        var t = h.avatar(p) + '<span class="txt pad-l"><b>' + h.esc(p.name) + '</b>' + (p.chief || p.id === me.id ? '<small>' + [p.id === me.id ? 'Du' : '', p.chief ? 'Leitet die Runde' : ''].filter(Boolean).join(' · ') + '</small>' : '') + '</span>';
        return me.chief && p.id !== me.id ? h.btn('roundperson', p.id, t + h.ic('next'), 'cell') : '<div class="cell">' + t + '</div>';
      }).join('') + '</div>' + (x.limit ? '<p class="foot">' + x.members.length + ' von höchstens ' + x.limit + ' Plätzen.</p>' : '') +
      '<div class="list">' + (me.chief ? row('roundinvite', '', 'Freund einladen') : '') + row('roundlink', me.id, 'Weiteres Gerät anmelden') + row('roundsync', '', 'Jetzt abgleichen') + '</div>' +
      '<p class="foot">Trainings und Spiele gegen Dartbots bleiben nur auf diesem Gerät.</p>' +
      '<div class="list">' + row('roundout', '', 'Auf diesem Gerät abmelden', 'danger') + (me.chief ? row('roundoff', '', 'Verschickte Einladungen sperren', 'danger') + row('roundwipe', '', 'Runde für alle löschen', 'danger') : row('roundleave', '', 'Profil löschen', 'danger')) + '</div></main>' + h.tabs();
  }
  function privacy() {
    var p = function (t, x) { return '<h2>' + t + '</h2><p class="foot">' + x + '</p>'; };
    return '<main class="page narrow">' + h.backBar() + '<h1>Datenschutz</h1><p class="foot">Dartabend ist ein privates Projekt für eine Freundesrunde. Es gibt keine Werbung und keine Auswertung deines Verhaltens. Fragen beantwortet dir, wer dir die App gegeben hat.</p>' +
      p('Auf deinem Gerät', 'Namen, Spiele und Einstellungen speichert die App auf deinem Gerät. Du löschst sie, indem du die App oder die Daten der Webseite entfernst.') +
      p('Beim Laden der App', 'Die App liegt bei GitHub Pages (GitHub, USA). GitHub sieht beim Laden deine Internetadresse.') +
      p('Beim Online-Spiel', 'Der Vermittler PeerJS bringt die Geräte zusammen und sieht dabei die Internetadressen. Danach reden die Geräte direkt miteinander. Namen und Würfe gehen nur an die Mitspieler im Raum.') +
      (A.on() ? p('Mit Profil in der Runde', 'Nur wenn du dich anmeldest: Spitzname, Spielergebnisse mit Uhrzeit und die Namen der Mitspieler liegen in einer Datenbank in der EU. Betreiber ist Cloudflare, ein Anbieter aus den USA. Alle in der Runde können sie sehen. Eine E-Mail-Adresse fragen wir nicht ab. Zugangscodes werden nur als Prüfsumme gespeichert. Bei falschen Codes merkt sich der Server für kurze Zeit eine Prüfsumme deiner Internetadresse, damit niemand Codes durchprobieren kann. Cloudflare selbst sieht wie jeder Anbieter deine Internetadresse.') +
        p('Löschen', 'Unter „Deine Runde“ kannst du dein Profil jederzeit löschen. Dein Name verschwindet dann aus der Datenbank, in alten Spielen steht „Ehemaliger Spieler“. Auf Geräten der anderen passiert das beim nächsten Abgleich.') : '') +
      '</main>' + h.tabs();
  }

  function show(title, text, code, kind) {
    var link = h.page + '#' + kind + '=' + code;
    h.ask(title, [['Link verschicken', function () { share(kind, link); }, 'primary'], ['Schließen', function () {}]], { text: text, html: root.QR.svg(link) + '<div class="code small" aria-label="Code">' + pretty(code) + '</div>' });
  }
  function share(kind, link) {
    var t = (kind === 'runde' ? 'Komm in unsere Dart-Runde! Tippe auf den Link: ' : 'Dein Zugang zur Dart-Runde, nur für dich. Tippe auf den Link: ') + link;
    var copy = function () { h.ask('Text zum Weiterschicken', [okay()], { html: '<textarea id="data" readonly aria-label="Text">' + h.esc(t) + '</textarea>' }); h.render(); };
    if (navigator.share) navigator.share({ text: t }).catch(function (e) { if (e.name !== 'AbortError') copy(); });
    else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { h.ask('Kopiert', [okay()], { text: 'Füg den Text in eurem Chat ein.' }); h.render(); }, copy);
    else copy();
  }
  function sure(title, label, text, go) { h.ask(title, [[label, go, 'danger'], h.cancel()], { text: text }); }
  function gone(what) { during(A.call(what), function () { A.out(); h.ui.view = 'settings'; }); }

  root.Round = {
    init: function (x) { h = x; setTimeout(sync, 0); },
    section: section, sync: sync, change: change,
    /* Auf dem Home-Bildschirm von iPhone und iPad kommt kein Link an, deshalb steht der Einstieg dort auf der Startseite */
    home: function () { return A.on() && !A.me() && navigator.standalone === true ? '<div class="list joinrow">' + h.btn('roundlogin', '', '<span>In der Runde mitmachen</span>' + h.ic('next'), 'cell') + '</div>' : ''; },
    page: function (view) { return view === 'privacy' ? privacy() : view === 'round' && A.me() ? round() : ''; },
    /* Offene Frage, ob ein Spieler von diesem Gerät jemand aus der Runde ist */
    check: function (askTwin) {
      var q = A.doubt(h.db);
      if (!q) { if (asked) { asked = false; sync(); } return; }
      asked = true;
      askTwin(q.who.name, q.twin, function () { S.merge(h.db, q.who.id, q.twin.id); h.save(); }, function () { q.who.name = S.freeName(h.db, q.who.name, q.who.id); A.settle(q.who.id); h.save(); });
    },
    invited: function () {
      var m = /^#(runde|geraet)=([A-Za-z0-9]{6,16})$/.exec(location.hash);
      if (!m) return false;
      history.replaceState(null, '', location.pathname + location.search);
      if (!A.on()) return false;
      if (A.me()) { h.ask('Du bist schon dabei', [okay()], { text: 'Dieses Gerät ist als ' + A.me().name + ' angemeldet.' }); return true; }
      opened(m[1], m[2].toUpperCase());
      return true;
    },
    submit: function (form) {
      var v = form.n.value;
      if (form.classList.contains('roundcode')) { if (read(v)) enter(read(v)); else if (v.trim()) login('Das ist keine Einladung. Prüf den Code oder füg die ganze Nachricht ein.'); return true; }
      if (form.classList.contains('roundname')) { if (S.cleanName(v)) join(S.cleanName(v)); return true; }
      return false;
    },
    act: {
      roundlogin: function () { login(); }, roundpaste: paste,
      roundoff: function () { sure('Einladungen sperren?', 'Sperren', 'Alle Links zum Mitmachen, die du verschickt hast, funktionieren dann nicht mehr. Wer schon dabei ist, bleibt dabei.', function () { during(A.call('invite', { off: true }), function () { h.ask('Einladungen gesperrt', [okay()], {}); }); }); },
      roundclaim: function (id) { join(invite.people.filter(function (p) { return p.id === id; })[0].name, id); },
      roundme: mine,
      roundsync: sync,
      roundinvite: function () { during(A.call('invite'), function (x) { show('Freund einladen', 'Dein Freund scannt das Bild mit der Kamera, oder du schickst ihm den Link. Er gilt sieben Tage und für mehrere Freunde.', x.code, 'runde'); }); },
      roundlink: function (id) {
        var own = id === A.me().id;
        during(A.call('link', { id: id }), function (x) { show(own ? 'Weiteres Gerät' : 'Neuer Zugang', own ? 'Halte die Kamera des anderen Geräts auf das Bild. Oder tippe dort auf „In der Runde mitmachen“ und gib den Code ein. Er gilt zehn Minuten.' : 'Schick den Link nur an die Person, der das Profil gehört. Er gilt einen Tag und nur einmal.', x.code, 'geraet'); });
      },
      roundperson: function (id) {
        var p = A.info().members.filter(function (x) { return x.id === id; })[0];
        h.ask(p.name, [['Neuen Zugang geben', function () { root.Round.act.roundlink(id); }], ['Aus der Runde entfernen', function () {
          sure(p.name + ' entfernen?', 'Entfernen', 'Alle Geräte von ' + p.name + ' werden abgemeldet. Die Spiele bleiben in der Statistik.', function () { change('kick', { id: id }); });
        }, 'danger'], h.cancel()], {});
      },
      roundout: function () { sure('Abmelden?', 'Abmelden', 'Die Spiele bleiben auf diesem Gerät. Zum Anmelden brauchst du wieder einen Link oder Code.' + (A.me().chief ? ' Du leitest die Runde: Melde dich nur ab, wenn du deinen Notfall-Code hast.' : ''), function () { gone('logout'); }); },
      roundleave: function () { sure('Profil endgültig löschen?', 'Profil löschen', 'Dein Name verschwindet bei allen in der Runde. Auf diesem Gerät bleiben deine Spiele erhalten.', function () { gone('leave'); }); },
      roundwipe: function () { sure('Runde für alle löschen?', 'Alles löschen', 'Alle Profile und Spiele verschwinden vom Server und lassen sich nicht zurückholen. Auf den Geräten bleibt, was dort gespeichert ist.', function () { gone('wipe'); }); }
    }
  };
})(typeof self !== 'undefined' ? self : this);
