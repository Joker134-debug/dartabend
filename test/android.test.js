/* Was auf Android anders ist als am iPad: Größen, Zurück-Taste, schlechtes Netz, Installation.
   Aufruf: CHROME=/pfad/zu/chrome node --test test/android.test.js */
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const root = path.join(__dirname, '..'), file = 'file://' + path.join(root, 'dist/Dartabend.html'), shots = process.env.SHOTS;
/* Ohne die Leisten des Browsers bleibt weniger Höhe übrig, deshalb auch die niedrigen Maße */
const sizes = [[320, 658], [360, 560], [360, 640], [360, 800], [412, 915], [600, 960], [673, 841], [768, 1024], [740, 320], [800, 360], [915, 412], [800, 1280]];
let b;
test.before(async () => { b = await chromium.launch({ executablePath: process.env.CHROME }); });
test.after(() => b.close());
async function open(size, url = file, init) {
  const c = await b.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', colorScheme: 'dark',
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  if (init) await c.addInitScript(init);
  const p = await c.newPage();
  p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(url);
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.players = async names => { await p.t('Spieler hinzufügen'); for (const n of names) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig'); };
  p.fits = async n => a.deepEqual(await p.evaluate(() => {
    const bad = [], W = document.documentElement.clientWidth, pad = document.querySelector('.pad');
    if (document.documentElement.scrollWidth > W) bad.push('Seite zu breit');
    if (pad && pad.scrollHeight > pad.clientHeight + 1) bad.push('Eingabe zu hoch: ' + pad.scrollHeight + '/' + pad.clientHeight);
    document.querySelectorAll('.card,.scores.crick').forEach(e => { if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) bad.push('Punkte abgeschnitten: ' + e.scrollHeight + '/' + e.clientHeight); });
    const tab = document.querySelector('.cricket'), box = document.querySelector('.cwrap');
    if (tab && tab.offsetHeight > box.clientHeight + 1) bad.push('Cricket-Tafel abgeschnitten: ' + tab.offsetHeight + '/' + box.clientHeight);
    return bad;
  }), [], n);
  return p;
}

for (const size of sizes) test('Passt auf ' + size.join(' x '), async () => {
  const p = await open(size), shot = n => shots && p.screenshot({ path: path.join(shots, 'android_' + size.join('x') + '_' + n + '.png') });
  await p.players(['Alexandra', 'Maximilian']); await p.fits('Start'); await p.t('Spiel starten'); await p.t('180');
  for (const n of ['Summe', 'Tasten', 'Scheibe']) { await p.t(n); await p.fits(n); await shot(n); }
  await p.t('Menü'); await p.t('Zur Startseite'); await p.t('Cricket'); await p.t('Spiel starten'); await p.t('Verwerfen und neu starten');
  await p.fits('Cricket'); await shot('Cricket'); a.deepEqual(p.errs, []); await p.context().close();
});

test('Zurück-Taste führt durch die App und beendet kein Spiel', async () => {
  const p = await open([360, 800]), back = async () => { await p.evaluate(() => new Promise(r => { addEventListener('popstate', () => setTimeout(r, 50), { once: true }); history.back(); })); };
  const depth = d => p.waitForFunction(d => (history.state && history.state.depth || 0) === d, d);
  await p.t('Spieler hinzufügen'); await depth(3); await back(); a.equal(await p.locator('.sheet').count(), 0); await depth(0);
  await p.players(['Anna', 'Ben']); await depth(0);
  await p.locator('[data-a=dec][data-v=legs]').click(); await p.t('Spiel starten'); await depth(3); await p.t('180');
  /* Zweimal hintereinander ohne Antippen: Menü auf, Menü zu */
  await back(); await p.getByRole('button', { name: 'Zur Startseite' }).waitFor();
  await back(); a.equal(await p.locator('.sheet').count(), 0);
  a.equal(await p.locator('.card .left').first().textContent(), '321');
  await p.t('180'); await depth(3);
  await p.reload(); await depth(3); await back(); await p.t('Zur Startseite'); await depth(0);
  await p.t('Statistik'); await depth(3); await p.locator('.rank .cell').first().click(); await p.getByText('Umbenennen').waitFor();
  await back(); await p.getByText('Rangliste').waitFor(); await back(); await p.getByText('Neues Spiel').waitFor(); await depth(0);
  /* Schnell weitergetippt, während der Verlauf noch zurückläuft */
  await p.t('Einstellungen'); await depth(3);
  await p.evaluate(() => { document.querySelector('.tabs [data-v=home]').click(); document.querySelector('.tabs [data-v=stats]').click(); });
  await depth(3); await p.getByText('Rangliste').waitFor(); a.deepEqual(p.errs, []);
});

test('Zurück nach dem Sieg speichert das Spiel', async () => {
  const p = await open([360, 800]);
  await p.players(['Anna']); await p.locator('[data-a=dec][data-v=legs]').click(); await p.t('301'); await p.t('Spiel starten');
  await p.t('180'); await p.t('Rest 121 ausgemacht'); while (await p.locator('.sheet').count()) await p.locator('.sheet button').first().click();
  await p.getByText('Geschafft').waitFor(); await p.goBack().catch(() => {}); await p.getByText('Neues Spiel').waitFor();
  await p.t('Statistik'); a.equal(await p.locator('[data-a=detail]').count(), 1); a.deepEqual(p.errs, []);
});

test('Bei hängendem Netz startet die gespeicherte Fassung', async () => {
  const types = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
  let stuck = false;
  const srv = http.createServer((q, r) => {
    if (stuck) return;
    const f = path.join(root, 'docs', q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[f.split('.').pop()] }); r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const p = await open([360, 800], 'http://localhost:' + srv.address().port + '/');
  await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await p.waitForFunction(() => navigator.serviceWorker.controller);
  stuck = true; const t = Date.now();
  await p.reload({ timeout: 9000 }); await p.getByText('Willkommen beim Dartabend').waitFor();
  a.ok(Date.now() - t < 7000, 'zu langsam: ' + (Date.now() - t)); a.deepEqual(p.errs, []);
  await p.context().close(); srv.closeAllConnections(); srv.close();
});

test('Installieren-Knopf, einfache Darstellung für schwache Geräte, Symbole', async () => {
  const offer = p => p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; }; dispatchEvent(e); });
  const p = await open([360, 800], file, () => Object.defineProperty(navigator, 'deviceMemory', { value: 4 }));
  a.equal(await p.evaluate(() => document.documentElement.className), 'lite');
  await p.t('Einstellungen'); a.equal(await p.getByRole('button', { name: 'App installieren' }).count(), 0);
  await offer(p); await p.t('App installieren'); a.equal(await p.evaluate(() => window.asked), true);
  a.equal(await p.getByRole('button', { name: 'App installieren' }).count(), 0);
  const q = await open([360, 800], file, () => Object.defineProperty(navigator, 'deviceMemory', { value: 8 }));
  a.equal(await q.evaluate(() => document.documentElement.className), '');
  const m = JSON.parse(fs.readFileSync(path.join(root, 'docs/manifest.webmanifest')));
  m.icons.forEach(i => { const f = fs.readFileSync(path.join(root, 'docs', i.src)); a.equal(f.readUInt32BE(16) + 'x' + f.readUInt32BE(20), i.sizes); });
  a.ok(m.icons.some(i => i.purpose === 'maskable')); a.deepEqual([...p.errs, ...q.errs], []);
});
