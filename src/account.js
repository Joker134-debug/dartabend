/* Profil in der Runde und Abgleich mit dem Server (server/worker.js). Ohne Oberfläche.
   Zugang und Stand liegen getrennt von den Spielen unter "dart.konto" und nie in einer Sicherung.

   Der Server kennt Leute und fertige Spiele. Für Leute, die er kennt, gilt sein Name und seine Zuordnung.
   Spiele gegen den Computer bleiben auf dem Gerät. */
(function (root) {
  'use strict';
  var KEY = 'dart.konto', S = root.Store, GONE = 'Ehemaliger Spieler';
  var api = { url: root.DART_API || '', busy: false, problem: null }, k = load(), again = false;

  function load() {
    try {
      var x = JSON.parse(root.localStorage.getItem(KEY));
      if (!x || !/^[A-Z2-9]{40}$/.test(x.token) || !x.me || !S.goodId(x.me.id)) return null;
      return { token: x.token, me: person(x.me), seq: x.seq > 0 ? Math.floor(x.seq) : 0, limit: x.limit || 0, people: people(x.people), at: x.at || 0,
        sent: Object.assign(Object.create(null), x.sent), ok: Object.assign(Object.create(null), x.ok), gone: Array.isArray(x.gone) ? x.gone.filter(S.goodId) : [] };
    } catch (e) { return null; }
  }
  function store() { try { if (k) root.localStorage.setItem(KEY, JSON.stringify(k)); else root.localStorage.removeItem(KEY); } catch (e) { /* kein Platz: beim nächsten Mal wird neu abgeglichen */ } }
  /* Auch der Server gilt als fremd */
  function person(p) {
    var name = p && S.cleanName(p.name);
    if (!name || !S.goodId(p.id) || S.isBot(p.id)) return null;
    var r = { id: p.id, name: name, claimed: !!p.claimed, chief: !!p.chief };
    if (S.goodId(p.into)) r.into = p.into;
    return r;
  }
  function people(l) { return Array.isArray(l) ? l.map(person).filter(Boolean) : []; }

  function post(what, body) {
    var h = { 'content-type': 'application/json' }, timer;
    if (k) h.authorization = 'Bearer ' + k.token;
    var late = new Promise(function (_, no) { timer = setTimeout(function () { no(fail('net')); }, 20000); });
    var got = root.fetch(api.url + '/' + what, { method: 'POST', headers: h, body: JSON.stringify(body || {}), credentials: 'omit', cache: 'no-store' }).then(function (r) {
      return r.json().then(function (x) {
        if (r.ok && x) return x;
        if (r.status === 401) { k = null; store(); }
        throw fail(x && typeof x.why === 'string' ? x.why : 'server');
      });
    }, function () { throw fail('net'); });
    return Promise.race([got, late]).then(function (x) { clearTimeout(timer); return x; }, function (e) { clearTimeout(timer); throw e.why ? e : fail('server'); });
  }
  function fail(why) { var e = new Error(why); e.why = why; return e; }

  function enter(x) {
    var me = person(x.me);
    if (!me || !/^[A-Z2-9]{40}$/.test(x.token)) throw fail('server');
    k = { token: x.token, me: me, seq: 0, limit: 0, people: [], at: 0, sent: Object.create(null), ok: Object.create(null), gone: [] };
    try { root.localStorage.setItem('dart.v1.vorher', root.localStorage.getItem('dart.v1')); } catch (e) { /* kein Platz für die Kopie, die Spiele selbst ändern sich nicht */ }
    store();
    return x;
  }
  function known(id) { return !!k && k.people.some(function (p) { return p.id === id; }); }
  function against(m) { return m.cfg.players.some(function (p) { return S.isBot(p.id); }); }

  /* Wem aus der Runde ähnelt dieser Spieler, der bisher nur auf dem Gerät steht? */
  function twinOf(d, p) {
    if (!p || known(p.id) || k.ok[p.id]) return null;
    return S.lookalike({ players: d.players.filter(function (x) { return x === p || known(x.id); }), history: d.history, current: d.current, tour: d.tour }, p.name, p.id);
  }
  /* Die nächste offene Frage. Bis sie geklärt ist, warten die Spiele dieses Spielers. */
  function doubt(d) {
    var hit = null, seen = Object.create(null);
    if (!k || !k.at) return null;
    d.history.some(function (m) {
      return !k.sent[m.id] && !against(m) && m.cfg.players.some(function (q) {
        var p = S.rootOf(d.players, q.id), twin = p && !seen[p.id] && twinOf(d, p);
        if (p) seen[p.id] = true;
        if (twin) hit = { who: p, twin: twin };
        return !!twin;
      });
    });
    return hit;
  }

  /* Was der Server noch nicht hat */
  function outbox(d) {
    var ids = Object.create(null), ppl = [], wait = Object.create(null);
    function add(id, name) {
      var p = d.players.filter(function (x) { return x.id === id; })[0] || { id: id, name: name }, r = S.rootId(d.players, id);
      if (ids[id]) return;
      ids[id] = true;
      if (r !== id) add(r, name);
      if (!known(id)) ppl.push(r !== id ? { id: id, name: p.name, into: r } : { id: id, name: p.name });
    }
    var games = !k.at ? [] : d.history.filter(function (m) {
      return !k.sent[m.id] && !against(m) && !m.cfg.players.some(function (q) {
        var r = S.rootId(d.players, q.id);
        if (wait[r] === undefined) wait[r] = !!twinOf(d, S.rootOf(d.players, q.id));
        return wait[r];
      });
    }), size = 0;
    var now = games.slice(0, 50).filter(function (m, i) { size += JSON.stringify(m.events).length + 900; return !i || size < 6e5; });
    now.forEach(function (m) { m.cfg.players.forEach(function (p) { add(p.id, p.name); }); });
    return { people: ppl, matches: now.map(function (m) { return { id: m.id, at: m.at, cfg: m.cfg, events: m.events }; }), more: games.length > now.length };
  }

  function take(d, x, out) {
    var was = JSON.stringify([d.players, d.history.length]), ppl = people(x.people), gone = Object.create(null), fresh = [];
    out.matches.forEach(function (m) { k.sent[m.id] = k.sent[m.id] || 1; });
    k.gone = k.gone.filter(function (id) { return out.gone.indexOf(id) < 0; });
    (Array.isArray(x.matches) ? x.matches : []).forEach(function (m) {
      if (!m || !S.goodId(m.id)) return;
      if (m.gone) { gone[m.id] = true; k.sent[m.id] = 2; return; }
      k.sent[m.id] = m.by === x.me.id ? 1 : 2;
      if (k.gone.indexOf(m.id) < 0) fresh.push(m);
    });
    d.history = d.history.filter(function (m) { return !gone[m.id]; });
    S.addMatches(d, fresh);
    ppl.forEach(function (p) {
      var q = d.players.filter(function (y) { return y.id === p.id; })[0];
      if (!q) { q = { id: p.id, hidden: false }; d.players.push(q); }
      q.name = p.name;
      if (p.into) q.into = p.into; else delete q.into;
      if (p.name === GONE) q.hidden = true;
    });
    S.untangle(d.players);
    d.picked = d.picked.map(function (id) { return S.rootId(d.players, id); }).filter(function (id, i, all) { return all.indexOf(id) === i; });
    k.people = ppl; k.me = person(x.me) || k.me; k.limit = +x.limit || 0; k.at = Date.now();
    if (x.seq >= k.seq) k.seq = x.seq;
    return was !== JSON.stringify([d.players, d.history.length]);
  }

  /* o: { db, save(), changed() } */
  function sync(o) {
    if (!k || !api.url) return Promise.resolve(false);
    if (api.busy) { again = true; return api.run; }
    api.busy = true; again = false;
    var changed = false, rounds = 0;
    function step() {
      var token = k.token, first = !k.at, out = outbox(o.db);
      out.gone = k.gone.slice(0, 50);
      return post('sync', { since: k.seq, people: out.people, matches: out.matches, gone: out.gone }).then(function (x) {
        if (!k || k.token !== token) return;
        if (!person(x.me)) throw fail('server');
        changed = take(o.db, x, out) || changed;
        o.save(); store();
        if ((x.more || out.more || first || again) && rounds++ < 400) { again = false; return step(); }
      });
    }
    api.run = step().then(function () { api.problem = null; }, function (e) { api.problem = e.why || 'server'; if (!e.why && root.console) root.console.error(e); }).then(function () {
      api.busy = false; o.changed(changed);
      return !api.problem;
    });
    return api.run;
  }

  Object.assign(api, {
    on: function () { return !!api.url && !!root.fetch; },
    me: function () { return k && k.me; },
    info: function () { return k && { me: k.me, limit: k.limit, at: k.at, people: k.people, members: k.people.filter(function (p) { return p.claimed; }) }; },
    known: known, doubt: doubt, sync: sync,
    settle: function (id) { if (k) { k.ok[id] = 1; store(); } },
    /* Wie viele Spiele noch nicht beim Server sind */
    waiting: function (d) { return k ? d.history.filter(function (m) { return !k.sent[m.id] && !against(m); }).length : 0; },
    code: function (c) { return post('code', { code: c }).then(function (x) { return x.kind === 'device' ? enter(x) : { kind: 'invite', people: people(x.people) }; }); },
    join: function (c, name, id) { return post('join', id ? { code: c, name: name, id: id } : { code: c, name: name }).then(enter); },
    mayDelete: function (id) { return !k || !k.sent[id] || k.sent[id] === 1 || k.me.chief; },
    deleted: function (id) { if (k && k.sent[id]) { k.gone.push(id); store(); } },
    call: post,
    out: function () { k = null; api.problem = null; store(); }
  });
  root.Account = api;
})(typeof self !== 'undefined' ? self : this);
