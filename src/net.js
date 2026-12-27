/* Online-Spiel: Ein Gerät eröffnet einen Raum und führt das Spiel, bis zu sieben weitere treten bei.
   Die Geräte reden direkt miteinander (WebRTC). Ein Vermittler (PeerServer) bringt sie nur zusammen.

   Übertragen wird immer Konfiguration plus Ereignisliste. Jede Seite rechnet und prüft selbst:
   Der Gastgeber nimmt nur Ereignisse von dem an, der am Zug ist, der Gast nur eine Liste, die nach den Regeln aufgeht.

   Gast -> Gastgeber:  hello {token, players}  play {id, n, ev}  undo {id, n}  ping  bye
   Gastgeber -> Gast:  lobby {cfg}  game {id, at, cfg, events, off, prev}  no {why}  pong  bye        */
(function (root) {
  'use strict';
  var E = root.Engine || require('./engine.js'), S = root.Store || require('./store.js').Store;

  var ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PREFIX = 'dartabend-1-';
  var MAX_IN = 4096, MAX_GAME = 200000, MAX_EVENTS = 4000, MAX_PLAYERS = 8;
  var PING = 4000, DEAD = 13000, HELLO = 3000, RATE = 20, HELLOS = 10, SILENT = 16;
  var EVENT = /^(M|[SDT]\d{1,2}|#\d{1,3}(\/[123]\/[0-3])?)$/;

  /* ---------- Prüfungen: Alles, was von außen kommt, wird neu aufgebaut statt übernommen ---------- */
  function random(n) {
    var b = new Uint8Array(n), s = '';
    root.crypto.getRandomValues(b);
    for (var i = 0; i < n; i++) s += ABC.charAt(b[i] & 31);
    return s;
  }
  function cleanCode(t) {
    var c = String(t).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return c.length === 8 && /^[A-HJ-NP-Z2-9]+$/.test(c) ? c : null;
  }
  function cleanCfg(c) {
    var r = S.cleanCfg(c);
    return r && S.cleanPlayers(r.players) && (r.game !== 'x01' || [301, 501, 701].indexOf(r.start) >= 0) ? r : null;
  }
  function cleanGame(g) {
    if (!g || !S.goodId(g.id) || !Array.isArray(g.events) || g.events.length > MAX_EVENTS) return null;
    var cfg = cleanCfg(g.cfg);
    if (!cfg || !g.events.every(function (e) { return typeof e === 'string' && EVENT.test(e); })) return null;
    try { E.replay(cfg, g.events); } catch (e) { return null; }
    return { id: g.id, at: S.cleanTime(g.at), cfg: cfg, events: g.events.slice() };
  }
  function parse(text, max) {
    if (typeof text !== 'string' || text.length > max) return null;
    try { var m = JSON.parse(text); return m && typeof m.t === 'string' ? m : null; } catch (e) { return null; }
  }
  /* Wer hat das letzte Ereignis eingegeben? Nur der darf es zurücknehmen. */
  function lastBy(game) {
    if (!game.events.length) return null;
    var s = E.replay(game.cfg, game.events.slice(0, -1));
    return s.players[s.turn].id;
  }
  function turnOf(game) {
    var s = E.replay(game.cfg, game.events);
    return s.winner >= 0 ? null : s.players[s.turn].id;
  }
  /* Ist b die Fortsetzung des Spiels a, das hier schon lief? */
  function continues(a, b) {
    return !!a && !!b && a.id === b.id && JSON.stringify(cleanCfg(a.cfg)) === JSON.stringify(cleanCfg(b.cfg)) && a.events.every(function (e, i) { return e === b.events[i]; });
  }
  function has(players, id) { return players.some(function (p) { return p.id === id; }); }

  /* ---------- Raum des Gastgebers, unabhängig vom Übertragungsweg ----------
     o: { me, members, setup(), game(), prev(), play(ev), undo(), change() } */
  function hostRoom(o) {
    var members = (o.members || []).map(function (m) { return { token: m.token, players: m.players, link: null }; });
    var links = [], order = [], banned = Object.create(null), rates = Object.create(null), hellos = { since: 0, count: 0 };

    function everyone() {
      var all = o.me.slice();
      members.forEach(function (m) { all = all.concat(m.players); });
      all.forEach(rank);
      all.sort(function (a, b) { return rank(a) - rank(b); });
      return all;
    }
    function rank(p) {
      if (order.indexOf(p.id) < 0) order.push(p.id);
      return order.indexOf(p.id);
    }
    function off() {
      var r = [];
      members.forEach(function (m) { if (!m.link) m.players.forEach(function (p) { r.push(p.id); }); });
      return r;
    }
    function message() {
      var g = o.game(), p = g && o.prev();
      if (!g) return { t: 'lobby', cfg: Object.assign({}, o.setup(), { players: everyone() }) };
      return { t: 'game', id: g.id, at: g.at, cfg: g.cfg, events: g.events, off: off(),
        prev: p ? { id: p.id, at: p.at, cfg: p.cfg, events: p.events } : null };
    }
    function publish() {
      var t = JSON.stringify(message());
      members.forEach(function (m) { if (m.link) m.link.send(t); });
    }
    function refuse(link, why) { link.send(JSON.stringify({ t: 'no', why: why })); setTimeout(link.close, 500); }

    function many(r, max) {
      var now = Date.now();
      if (now - r.since > 1000) { r.since = now; r.count = 0; }
      return ++r.count > max;
    }
    /* Schickt den ganzen Stand zurück, je Gast höchstens einmal pro Sekunde */
    function correct(m) {
      if (m.timer) return;
      m.timer = setTimeout(function () { m.timer = 0; m.sent = Date.now(); if (m.link) m.link.send(JSON.stringify(message())); }, Math.max(0, 1000 - (Date.now() - (m.sent || 0))));
    }

    function hello(link, m) {
      var players = S.cleanPlayers(m.players), g = o.game();
      if (!S.goodToken(m.token) || !players) return refuse(link, 'bad');
      if (banned[m.token]) return refuse(link, 'out');
      /* Gezählt wird je Schlüssel, damit Neuverbinden die Grenze nicht zurücksetzt */
      if (many(rates[m.token] = rates[m.token] || { since: 0, count: 0 }, RATE)) return link.close();
      var old = members.filter(function (x) { return x.token === m.token; })[0];
      if (g && !old) return refuse(link, 'running');
      if (!g) {
        var others = o.me.slice();
        members.forEach(function (x) { if (x !== old) others = others.concat(x.players); });
        if (others.length + players.length > MAX_PLAYERS) return refuse(link, 'full');
        if (players.some(function (p) { return has(others, p.id); })) return refuse(link, 'twice');
        players.forEach(function (p) {
          var base = p.name.slice(0, 17), n = 2;
          var taken = function (q) { return q !== p && q.name.toLowerCase() === p.name.toLowerCase(); };
          while (others.some(taken) || players.some(taken)) p.name = base + ' ' + n++;
        });
      }
      if (!old) { old = { token: m.token }; members.push(old); }
      if (!g) old.players = players;
      if (old.link && old.link !== link) { var before = old.link; old.link = null; before.close(); }
      old.link = link; link.member = old;
      publish(); o.change();
    }

    function receive(link, text) {
      var now = Date.now();
      if (link.member ? many(rates[link.member.token], RATE) : many(link, RATE) || many(hellos, HELLOS)) return link.close();
      var m = parse(text, MAX_IN), g = o.game();
      if (!m) return link.close();
      link.seen = now;
      if (m.t === 'ping') return link.send('{"t":"pong"}');
      if (m.t === 'hello' && !link.member) return hello(link, m);
      if (!link.member || link.member.link !== link) return link.close();
      if (m.t === 'bye') return link.close();
      if ((m.t !== 'play' && m.t !== 'undo') || !g || m.id !== g.id) return;
      /* Passt die laufende Nummer nicht, war es eine Doppelsendung oder ein veralteter Stand */
      var ok = m.n === g.events.length;
      if (ok && m.t === 'play') {
        ok = typeof m.ev === 'string' && EVENT.test(m.ev) && g.events.length < MAX_EVENTS && has(link.member.players, turnOf(g));
        if (ok) { try { E.replay(g.cfg, g.events.concat(m.ev)); } catch (e) { ok = false; } }
        if (ok) return o.play(m.ev);
      } else if (ok && has(link.member.players, lastBy(g))) return o.undo();
      correct(link.member);
    }

    function drop(link) {
      links = links.filter(function (l) { return l !== link; });
      var m = link.member;
      if (!m || m.link !== link) return;
      m.link = null;
      if (!o.game()) members = members.filter(function (x) { return x !== m; });
      publish(); o.change();
    }

    return {
      /* wire: { send(text), close() }. Liefert { receive(text), closed() }. */
      connect: function (wire) {
        /* Wer sich nicht vorstellt, macht Platz für den Nächsten */
        var silent = links.filter(function (l) { return !l.member; });
        if (silent.length >= SILENT) silent[0].close();
        var link = { send: wire.send, close: wire.close, member: null, seen: Date.now(), since: 0, count: 0 };
        links.push(link);
        return { receive: function (t) { receive(link, t); }, closed: function () { drop(link); } };
      },
      tick: function () {
        var now = Date.now();
        Object.keys(rates).forEach(function (t) { if (now - rates[t].since > 5000 && !members.some(function (m) { return m.token === t; })) delete rates[t]; });
        links.slice().forEach(function (l) { if (now - l.seen > (l.member ? DEAD : HELLO)) l.close(); });
      },
      kick: function (id) {
        members.filter(function (m) { return has(m.players, id); }).forEach(function (m) {
          var l = m.link;
          banned[m.token] = true;
          if (l) { refuse(l, 'out'); drop(l); }
        });
      },
      shuffle: function () {
        for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
        publish();
      },
      bye: function () { members.forEach(function (m) { if (m.link) m.link.send('{"t":"bye"}'); }); },
      publish: publish, players: everyone, off: off,
      saved: function () { return members.map(function (m) { return { token: m.token, players: m.players }; }); }
    };
  }

  /* ---------- Übertragung mit PeerJS ---------- */
  function newPeer(id, token) {
    var opt = { debug: 0 };
    if (token) opt.token = token;
    return id ? new root.Peer(id, opt) : new root.Peer(opt);
  }
  function wireOf(conn) {
    return { send: function (t) { if (conn.open) { try { conn.send(t); } catch (e) { /* Verbindung geht gerade zu */ } } },
      close: function () { conn.close(); } };
  }

  /* o wie bei hostRoom, dazu code und secret */
  function host(o) {
    var room = hostRoom(o), peer = null, timer = 0, open = 0, done = false, tries = 0;
    var self = { role: 'host', code: o.code, online: false, players: room.players, off: room.off, publish: room.publish, shuffle: room.shuffle, kick: room.kick, saved: room.saved };

    function status(on) { if (self.online !== on) { self.online = on; o.change(); } }
    function again() {
      if (done) return;
      status(false); clearTimeout(timer);
      timer = setTimeout(start, Math.min(8000, 1000 * Math.pow(2, tries++)));
    }
    function start() {
      if (done) return;
      /* Laufende Verbindungen überleben den Verlust des Vermittlers, dann nur dort neu anmelden */
      if (peer && !peer.destroyed && open) { if (peer.disconnected) { try { peer.reconnect(); } catch (e) { /* nächster Versuch folgt */ } again(); } return; }
      var old = peer; peer = null;
      if (old) old.destroy();
      /* Mit demselben Schlüssel gibt der Vermittler den Raum nach einem Abbruch sofort wieder frei */
      var p = peer = newPeer(PREFIX + o.code, o.secret);
      p.on('open', function () { if (p === peer) { tries = 0; clearTimeout(timer); status(true); } });
      p.on('disconnected', function () { if (p === peer) again(); });
      p.on('error', function (e) { if (p === peer && e.type !== 'webrtc' && e.type !== 'peer-unavailable') again(); });
      p.on('connection', function (conn) {
        var link = null, over = false;
        function gone() { if (over) return; over = true; if (link) { open--; link.closed(); } }
        conn.on('open', function () {
          if (done || over) return conn.close();
          link = room.connect(wireOf(conn));
          if (link) open++;
        });
        conn.on('data', function (d) { if (link && !over) link.receive(d); });
        conn.on('close', gone); conn.on('error', gone);
      });
    }
    var beat = setInterval(room.tick, 1000);
    start();
    self.wake = function () { if (!self.online || !peer || peer.disconnected || peer.destroyed) { tries = 0; clearTimeout(timer); start(); } };
    self.close = function (final) {
      if (done) return;
      if (final) room.bye();
      done = true; clearInterval(beat); clearTimeout(timer);
      setTimeout(function () { if (peer) peer.destroy(); }, final ? 400 : 0);
    };
    return self;
  }

  /* o: { code, token, me, lobby(cfg), game(game, prev), refused(why), ended(), change() } */
  function join(o) {
    var peer = null, conn = null, timer = 0, seen = 0, done = false, tries = 0, off = [];
    var self = { role: 'guest', code: o.code, online: false, problem: null, off: function () { return off; } };

    function send(m) { if (conn && conn.open) { try { conn.send(JSON.stringify(m)); } catch (e) { again('lost'); } } }
    function again(problem) {
      if (done) return;
      self.online = false; self.problem = problem; clearTimeout(timer);
      timer = setTimeout(start, Math.min(8000, 1000 * Math.pow(2, tries++)));
      o.change();
    }
    function finish(call, why) { self.close(); call(why); }
    function start() {
      if (done) return;
      var old = peer; peer = conn = null;
      if (old) old.destroy();
      var p = peer = newPeer();
      clearTimeout(timer);
      timer = setTimeout(function () { again('slow'); }, 15000);
      p.on('error', function (e) { if (p === peer) again(e.type === 'peer-unavailable' ? 'closed' : e.type === 'webrtc' ? 'slow' : 'net'); });
      p.on('open', function () {
        if (p !== peer || conn) return;
        var c = conn = p.connect(PREFIX + o.code, { serialization: 'raw', reliable: true });
        c.on('open', function () {
          if (c !== conn) return;
          clearTimeout(timer); seen = Date.now();
          send({ t: 'hello', token: o.token, players: o.me });
        });
        c.on('data', function (d) { if (c === conn && !done) receive(d); });
        c.on('close', function () { if (c === conn) again('lost'); });
        c.on('error', function () { if (c === conn) again('lost'); });
      });
    }
    function receive(text) {
      var m = parse(text, MAX_GAME);
      if (!m) return again('lost');
      seen = Date.now();
      if (m.t === 'no') return finish(o.refused, String(m.why));
      if (m.t === 'bye') return finish(o.ended);
      if (m.t !== 'lobby' && m.t !== 'game') return;
      self.online = true; self.problem = null; tries = 0;
      /* Nur Spiele, in denen die eigenen Spieler vorkommen */
      var mine = function (c) { return o.me.every(function (p) { return has(c.players, p.id); }); };
      if (m.t === 'lobby') { var cfg = cleanCfg(m.cfg); return cfg && mine(cfg) ? o.lobby(cfg) : finish(o.refused, 'bad'); }
      var g = cleanGame(m);
      if (!g || !mine(g.cfg)) return finish(o.refused, 'bad');
      off = Array.isArray(m.off) ? m.off.filter(function (id) { return has(g.cfg.players, id); }) : [];
      o.game(g, m.prev ? cleanGame(m.prev) : null);
    }
    var beat = setInterval(function () {
      if (!conn || !conn.open) return;
      if (Date.now() - seen > DEAD) return again('lost');
      send({ t: 'ping' });
    }, PING);
    self.play = function (g, ev) { send({ t: 'play', id: g.id, n: g.events.length, ev: ev }); };
    self.undo = function (g) { send({ t: 'undo', id: g.id, n: g.events.length }); };
    self.wake = function () { if (!self.online || Date.now() - seen > DEAD) { tries = 0; start(); } };
    self.close = function (final) {
      if (done) return;
      if (final) send({ t: 'bye' });
      done = true; clearInterval(beat); clearTimeout(timer);
      setTimeout(function () { if (peer) peer.destroy(); }, final ? 400 : 0);
    };
    start();
    return self;
  }

  var api = { available: function () { return !!(root.Peer && root.RTCPeerConnection && root.crypto); },
    newCode: function () { return random(8); }, newToken: function () { return random(24); }, cleanCode: cleanCode,
    cleanCfg: cleanCfg, cleanGame: cleanGame, lastBy: lastBy, turnOf: turnOf, continues: continues, hostRoom: hostRoom, host: host, join: join };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Net = api;
})(typeof self !== 'undefined' ? self : globalThis);
