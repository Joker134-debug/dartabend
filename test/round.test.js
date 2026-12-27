/* Login und gemeinsame Statistik auf mehreren Geräten, mit dem echten Server-Code an einer Test-Datenbank.
   Aufruf: CHROME=/pfad/zu/chrome node --test test/round.test.js */
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright-core'), d1 = require('./d1'), shots = process.env.SHOTS;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'runde-')), SETUP = 'SETUPCODE234';
let b, srv, env, down = false;
test.before(async () => {
  const w = (await import(path.join(__dirname, '../server/worker.js'))).default; env = { DB: d1(), SETUP_CODE: SETUP };
  srv = http.createServer((q, s) => { const c = []; q.on('data', d => c.push(d)); q.on('end', async () => {
    if (down) return s.destroy();
    const r = await w.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: q.method === 'POST' ? Buffer.concat(c) : undefined }), env); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  execFileSync('node', [path.join(__dirname, '../tools/build.js')], { env: { ...process.env, DART_API: 'http://127.0.0.1:' + srv.address().port, DART_OUT: out } });
  b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-proxy-server'] });
});
test.after(async () => { await b.close(); srv.closeAllConnections(); srv.close(); fs.rmSync(out, { recursive: true }); });
async function device(w = 390, h = 844, hash = '', init) {
  const c = await b.newContext({ colorScheme: 'dark', reducedMotion: 'reduce', viewport: { width: w, height: h } }), p = await c.newPage(); if (init) await p.addInitScript(init);
  p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|status of 4/.test(m.text()) && p.errs.push(m.text()));
  await p.goto('file://' + path.join(out, 'dist/Dartabend.html') + hash);
  p.t = t => p.getByRole('button', { name: t, exact: true }).click(); p.see = t => p.getByText(t).first().waitFor();
  p.shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  p.add = async (...l) => { await p.t('Spielen'); await p.t('Spieler hinzufügen'); for (const n of l) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig'); };
  p.code = async c => { await p.fill('#round', c); await p.t('Weiter'); };
  p.login = async c => { await p.t('Einstellungen'); await p.t('In der Runde mitmachen'); await p.code(c); };
  p.start = async () => { await p.see('Du bist dabei'); await p.t('Los geht’s'); };
  p.shown = async () => (await p.locator('.code.small').textContent()).replace(/ /g, '');
  /* Schnelles Spiel: 301, ein Leg, der erste gewinnt */
  p.game = async () => { await p.t('301'); while (await p.locator('[data-a=dec][data-v=legs]').isEnabled()) await p.locator('[data-a=dec][data-v=legs]').click(); await p.t('Spiel starten'); await p.t('180'); await p.t('26'); await p.t('Rest 121 ausgemacht'); while (await p.locator('.sheet').count()) await p.locator('.sheet button').first().click(); await p.see('Sieg für'); await p.t('Fertig'); };
  p.rank = async () => { await p.t('Statistik'); return p.locator('.rank .cell b:first-child').evaluateAll(l => l.filter(e => e.parentNode.className === 'txt').map(e => e.textContent).sort()); };
  p.synced = async () => { await p.t('Einstellungen'); await p.locator('.cell[data-v=round]').click(); await p.t('Jetzt abgleichen'); await p.see('Alles abgeglichen'); };
  return p;
}
test('Von zwei Geräten mit eigenen Spielen zu einer Statistik, in der jeder einmal steht', async () => {
  const f = await device(1366, 768); await f.add('Florian', 'Ben'); await f.game();
  await f.login(SETUP); await f.see('Wie heißt du?'); await f.shot('runde_name'); await f.fill('#round', 'florian'); await f.t('Mitmachen');
  await f.see('Dein Notfall-Code'); await f.shot('runde_notfall'); await f.t('Ich habe ihn notiert');
  /* Gleicher Name auf dem Gerät: Die App fragt nicht nach */
  await f.see('Du bist dabei'); await f.shot('runde_dabei'); await f.start(); await f.synced(); await f.see('Leitet die Runde'); await f.shot('runde_seite');
  a.deepEqual(await f.rank(), ['Ben', 'florian']);
  await f.locator('.rank .cell', { hasText: 'florian' }).click(); await f.fill('#rename', 'Florian'); await f.t('Umbenennen'); await f.getByRole('heading', { name: 'Florian' }).waitFor();
  await f.t('Einstellungen'); await f.locator('.cell[data-v=round]').click(); await f.t('Freund einladen'); const inv = await f.shown(); await f.shot('runde_einladung'); await f.t('Schließen');

  /* Ben hat auf seinem Handy schon gegen "Flo" gespielt */
  const p = await device(); await p.add('Benni', 'Flo'); await p.game();
  await p.login(inv); await p.see('Steht dein Name schon'); await p.shot('runde_liste'); await p.locator('.pick button', { hasText: 'Ben' }).click(); await p.see('Hast du hier schon gespielt?'); await p.shot('runde_wer'); a.equal(await p.getByText('Notfall-Code').count(), 0);
  await p.locator('.pick button', { hasText: 'Benni' }).click(); await p.start(); await p.see('Flo klingt wie Florian'); await p.shot('runde_frage'); await p.t('Ja, dieselbe Person');
  await p.synced(); a.deepEqual(await p.rank(), ['Ben', 'Florian']); a.match(await p.locator('.rank').textContent(), /Ben1 von 2/);
  await f.synced(); a.deepEqual(await f.rank(), ['Ben', 'Florian']); a.match(await f.locator('.rank').textContent(), /Ben1 von 2/);

  /* Bens iPad: Code vom Handy, ohne Netz spielen, später abgleichen */
  await p.t('Einstellungen'); await p.locator('.cell[data-v=round]').click(); await p.t('Weiteres Gerät anmelden'); const c = await p.shown(); a.equal(c.length, 6); await p.shot('runde_geraet'); await p.t('Schließen');
  const i = await device(768, 1024); await i.login(c); await i.start(); a.deepEqual(await i.rank(), ['Ben', 'Florian']);
  await i.t('Spielen'); for (const n of ['Florian', 'Ben']) await i.locator('.person', { hasText: n }).click(); down = true; await i.game(); await i.t('Einstellungen'); await i.locator('.cell[data-v=round]').click(); await i.see('Keine Verbindung zum Server'); down = false; await i.synced();
  await f.synced(); a.deepEqual(await f.rank(), ['Ben', 'Florian']); a.match(await f.locator('.rank').textContent(), /Florian2 von 3/);
  /* Umbenennen und Spiel löschen gelten überall */
  await f.locator('.rank .cell', { hasText: 'Ben' }).click(); await f.fill('#rename', 'Benno'); await f.t('Umbenennen'); await f.getByRole('heading', { name: 'Benno' }).waitFor();
  await f.t('Zurück'); await f.locator('[data-a=detail]').first().click(); await f.t('Spiel löschen'); await f.t('Löschen');
  await f.synced(); await p.synced(); a.deepEqual(await p.rank(), ['Benno', 'Florian']); a.equal(await p.locator('[data-a=detail]').count(), 2);
  await p.locator('[data-a=detail]').last().click(); await p.t('Spiel löschen'); await p.see('Das Spiel gehört der Runde'); await p.t('OK');
  /* Neuer Zugang von der Leitung als Link, dann Profil löschen */
  await f.t('Einstellungen'); await f.locator('.cell[data-v=round]').click(); await f.locator('.cell', { hasText: 'Benno' }).click(); await f.t('Neuen Zugang geben'); const again = await f.shown(); await f.t('Schließen');
  const n = await device(390, 844, '#geraet=' + again); await n.see('Dieses Gerät anmelden?'); await n.t('Anmelden'); await n.start(); await n.t('Einstellungen'); await n.locator('.cell[data-v=round]').click(); await n.t('Profil löschen'); await n.locator('.sheet button.danger').click(); await n.t('In der Runde mitmachen'); await n.t('Abbrechen');
  await p.reload(); await p.see('Du bist abgemeldet'); await p.t('OK'); await p.shot('runde_abgemeldet');
  await f.synced(); a.deepEqual(await f.rank(), ['Florian']); a.ok(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM matches').all()).includes('Ben'));
  for (const x of [f, p, i, n]) a.deepEqual(x.errs, []);
});
test('Falscher Code, Einladungslink, Datenschutz, belegter Name', async () => {
  const p = await device(); await p.login('FALSCH'); await p.see('Der Code stimmt nicht'); await p.t('OK'); await p.t('Datenschutz'); await p.see('Cloudflare'); await p.shot('datenschutz'); await p.t('Zurück'); await p.see('Darstellung');
  const chief = env.DB.raw.prepare('SELECT id FROM people WHERE chief = 1').get().id, { createHash } = require('crypto');
  env.DB.raw.prepare("INSERT INTO codes VALUES (?, 'invite', NULL, 9e15)").run(createHash('sha256').update('EINLADUNG2').digest('hex')); a.ok(chief);
  const q = await device(375, 667, '#runde=EINLADUNG2'); await q.see('Wie heißt du?'); await q.shot('runde_link'); await q.fill('#round', 'florian'); await q.t('Mitmachen'); await q.see('hat in der Runde schon jemand'); await q.fill('#round', 'Cem'); await q.t('Mitmachen'); await q.start(); await q.t('Einstellungen'); await q.locator('.cell[data-v=round]').click(); await q.see('Mit Profil dabei');
  a.equal(await q.getByText('Freund einladen').count(), 0); a.deepEqual([...p.errs, ...q.errs], []);
});
test('iPhone: Einladung in Safari kopieren und in der App auf dem Home-Bildschirm einfügen', async () => {
  const { createHash } = require('crypto'); env.DB.raw.prepare("INSERT INTO codes VALUES (?, 'invite', NULL, 9e15)").run(createHash('sha256').update('SAFARI22').digest('hex'));
  /* Chromium kennt navigator.standalone nicht, die Zwischenablage steht hier als Variable im Fenster */
  const phone = (standalone, text) => `Object.defineProperty(navigator, 'standalone', { value: ${standalone} }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); window.clip = ${JSON.stringify(text)};
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.clip = t; return Promise.resolve(); }, readText: () => window.clip === null ? Promise.reject(new Error('nein')) : Promise.resolve(window.clip) } });`;
  const s = await device(390, 844, '#runde=SAFARI22', phone(false, '')); await s.see('Du bist eingeladen'); await s.shot('safari'); await s.t('Einladung für die App kopieren'); await s.see('Kopiert. So geht es weiter'); await s.shot('safari_kopiert');
  const link = await s.evaluate(() => window.clip); a.match(link, /#runde=SAFARI22$/); await s.t('Verstanden'); a.equal(await s.getByText('In der Runde mitmachen').count(), 0, 'in Safari nicht auf der Startseite');
  const h = await device(390, 844, '', phone(true, null)); await h.shot('app_start'); await h.t('In der Runde mitmachen'); await h.shot('app_mitmachen'); await h.t('Einladung einfügen'); await h.see('wurde nicht erlaubt');
  await h.evaluate(() => { window.clip = 'Hallo'; }); await h.t('Einladung einfügen'); await h.see('keine Einladung dabei');
  await h.evaluate(t => { window.clip = 'Komm in unsere Dart-Runde! Tippe auf den Link: ' + t + '\nBis Freitag'; }, link); await h.t('Einladung einfügen'); await h.fill('#round', 'Dana'); a.equal(await h.locator('#round').evaluate(e => getComputedStyle(e).textTransform), 'none'); await h.t('Mitmachen'); await h.start();
  a.equal(await h.getByText('In der Runde mitmachen').count(), 0, 'nach dem Anmelden weg'); a.deepEqual([...s.errs, ...h.errs], []);
});
