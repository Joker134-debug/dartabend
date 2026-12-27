/* Bedient die gebaute App in Chromium. Aufruf: CHROME=/pfad/zu/chrome node --test test/ui.test.js */
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const dist = path.join(__dirname, '../dist'), shots = process.env.SHOTS;
const sizes = { laptop: [1366, 768], ipad_quer: [1024, 768], ipad_hoch: [768, 1024], iphone: [390, 844], iphone_klein: [375, 667], iphone_quer: [844, 390] };
let b;
test.before(async () => { b = await chromium.launch({ executablePath: process.env.CHROME }); });
test.after(() => b.close());
async function open(size, url, motion = 'reduce', scheme = 'dark') {
  const c = await b.newContext({ colorScheme: scheme, reducedMotion: motion, viewport: { width: size[0], height: size[1] } }), p = await c.newPage();
  p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(url || 'file://' + path.join(dist, 'Dartabend.html'));
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.d = v => p.locator(`.pad [data-a="dart"][data-v="${v}"]`).last().click();
  p.shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  p.fits = async n => a.deepEqual(await p.evaluate(() => {
    const bad = [], W = innerWidth, H = innerHeight, g = document.querySelector('.game');
    if (document.documentElement.scrollWidth > W) bad.push('Seite zu breit');
    if (g) document.querySelectorAll('.pad button,.card .left,.card footer,.cricket tr').forEach(e => { const r = e.getBoundingClientRect(); if (r.right > W + 1 || (r.bottom > H + 1 && H > 500) || r.left < -1) bad.push(e.textContent.slice(0, 20) + ' ragt raus ' + Math.round(r.bottom)); });
    document.querySelectorAll('.card').forEach(e => { if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) bad.push('Karte läuft über: ' + e.scrollHeight + '/' + e.clientHeight + ' ' + e.scrollWidth + '/' + e.clientWidth); });
    const cr = document.querySelector('.scores.crick'); if (cr && cr.scrollHeight > cr.clientHeight + 1) bad.push('Cricket-Tafel zu hoch: ' + cr.scrollHeight + '/' + cr.clientHeight);
    return bad;
  }), [], n);
  return p;
}
async function players(p, names) { await p.t('Spieler hinzufügen'); for (const n of names) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig'); }

for (const [name, size] of Object.entries(sizes)) test('Ganzes Spiel: ' + name, async () => {
  const p = await open(size, undefined, 'reduce', /ipad|klein/.test(name) ? 'light' : 'dark');
  await players(p, ['Alexandra', 'Maximilian']);
  await p.locator('[data-a=dec][data-v=legs]').click();
  await p.fits('Start'); await p.shot(name + '_start');
  await p.t('Spiel starten');
  await p.t('180'); await p.fits('Summe'); await p.t('100');
  a.deepEqual(await p.locator('.card .left').allTextContents(), ['321', '401']);
  await p.t('180'); await p.t('140');
  await p.shot(name + '_summe'); await p.fits('Summe Finish');
  await p.t('Tasten'); await p.fits('Tasten'); await p.t('Triple'); await p.t('T20'); await p.t('Triple'); await p.t('T19');
  await p.shot(name + '_tasten');
  await p.t('Scheibe'); await p.fits('Scheibe'); await p.shot(name + '_scheibe');
  await p.t('Rückgängig'); a.equal(await p.locator('.card .left').first().textContent(), '81');
  await p.locator('.boardpad [data-v=T19]').dispatchEvent('click');
  await p.locator('.boardpad [data-v=D12]').dispatchEvent('click');
  await p.getByText('Sieg für').waitFor(); await p.shot(name + '_ergebnis'); await p.fits('Ergebnis');
  a.match(await p.locator('.duel').textContent(), /167,00/);
  await p.reload(); await p.getByText('Sieg für').waitFor();
  await p.t('Fertig'); await p.t('Statistik'); await p.fits('Statistik'); await p.shot(name + '_statistik');
  a.match(await p.locator('.rank').textContent(), /167,0/);
  a.deepEqual(p.errs, []);
});

for (const [name, size] of Object.entries(sizes)) test('Cricket und viele Spieler: ' + name, async () => {
  const p = await open(size);
  await players(p, ['Anna', 'Ben']); await p.t('Cricket'); await p.t('Spiel starten');
  for (const d of ['T20', 'T20', 'S19', 'D18', 'S25', 'M', 'T19']) await p.d(d);
  await p.fits('Cricket'); await p.shot(name + '_cricket');
  a.equal(await p.locator('.cricket .left').first().textContent(), '79');
  await p.t('Menü'); await p.t('Zur Startseite');
  await players(p, ['Cem', 'Dora']); await p.t('501'); await p.t('Spiel starten'); await p.t('Verwerfen und neu starten');
  if (size[1] > 500) await p.fits('4 Spieler'); await p.shot(name + '_4');
  await p.t('Menü'); await p.t('Zur Startseite');
  await players(p, ['Emil', 'Fine', 'Gus', 'Hanna']); await p.t('Spiel starten'); await p.t('Verwerfen und neu starten');
  await p.shot(name + '_8'); if (size[0] >= 768 && size[1] > 500) await p.fits('8 Spieler');
  a.deepEqual(p.errs, []);
});

test('Tastatur, Doppelabfrage, Fehler, Namen als Text', async () => {
  const p = await open(sizes.laptop);
  await players(p, ['<img src=x onerror=alert(1)>', 'B']); await p.t('301'); await p.t('Spiel starten');
  await p.keyboard.type('179'); await p.keyboard.press('Enter'); a.match(await p.locator('.msg').textContent(), /179 geht/);
  for (const n of ['180', '60', '81', '60']) { await p.keyboard.type(n); await p.keyboard.press('Enter'); if (n === '81') await p.keyboard.press('0'); }
  a.equal(await p.locator('.card .left').first().textContent(), '40');
  await p.keyboard.type('20'); await p.keyboard.press('Enter'); await p.getByText('Wie viele Pfeile gingen').waitFor();
  await p.shot('dialog'); await p.keyboard.press('2');
  await p.keyboard.type('60'); await p.keyboard.press('Enter');
  if (await p.locator('.sheet').count()) await p.keyboard.press('0');
  await p.t('Rest 20 ausgemacht'); await p.t('2. Pfeil'); await p.locator('.sheet button').first().click();
  a.match(await p.locator('.toast').textContent(), /Finish 20/);
  await p.keyboard.press('Control+z'); a.equal(await p.locator('.card.on .left').textContent(), '20');
  a.equal(await p.locator('img').count(), 0); a.deepEqual(p.errs, []);
});

test('Daten von einem Gerät auf das andere', async () => {
  const p = await open(sizes.laptop), q = await open(sizes.ipad_hoch);
  await players(p, ['Anna']); await p.t('Spiel starten');
  await p.t('Tasten');
  for (let l = 0; l < 2; l++) for (const [m, n] of [...Array(7).fill(['Triple', 'T20']), ['Triple', 'T19'], ['Double', 'D12']]) { await p.t(m); await p.t(n); }
  await p.t('Fertig'); await p.t('Einstellungen'); await p.t('Daten kopieren');
  const txt = await p.inputValue('#data');
  await players(q, ['anna']); await q.t('Einstellungen');
  for (const want of ['1 Spiel übernommen', '0 Spiele übernommen']) { await q.t('Daten einfügen'); await q.fill('#data', txt); await q.t('Übernehmen'); await q.getByText(want).waitFor(); await q.t('OK'); }
  await q.t('Statistik'); a.equal(await q.locator('.rank .cell').count(), 1); await q.t('Einstellungen');
  await q.t('Daten einfügen'); await q.fill('#data', '{kaputt'); await q.t('Übernehmen'); await q.getByText('nicht geklappt').waitFor();
  a.deepEqual([...p.errs, ...q.errs], []);
});

for (const [name, size] of Object.entries({ ...sizes, mini: [320, 568] })) test('Stellweg: ' + name, async () => {
  const p = await open(size, undefined, 'reduce', /ipad|klein/.test(name) ? 'light' : 'dark'), way = () => p.locator('.card.on .way').innerText().then(t => t.replace(/\s+/g, ' ').trim());
  await players(p, ['Alexandra', 'Maximilian']); await p.t('301'); await p.t('Spiel starten');
  await p.t('100'); await p.t('26');
  await p.t('Tasten'); a.match(await way(), /^T20 T20 T19/); await p.fits('Stellweg 3'); await p.shot(name + '_stell3');
  await p.t('20'); await p.t('20'); await p.t('1'); for (let i = 0; i < 3; i++) await p.t('Daneben');
  a.equal(await way(), 'T20 T20 D20'); await p.t('Triple'); await p.t('T20'); a.equal(await way(), 'T20 D20'); await p.t('20');
  a.equal(await way(), 'T20 stellt 20'); await p.fits('Stellweg'); await p.shot(name + '_stell1');
  await p.t('20'); await p.t('Summe'); await p.t('26'); a.equal(await p.locator('.card.on .left').textContent(), '60');
  await p.t('5'); a.equal(await way(), '3. Dart 15 stellt 40'); await p.fits('Stellweg Summe'); await p.shot(name + '_stellsumme');
  a.deepEqual(p.errs, []);
});

test('Web-Fassung läuft ohne Netz weiter', async () => {
  const types = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
  const srv = http.createServer((q, r) => { const f = path.join(dist, '../docs', q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[f.split('.').pop()] }); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, r)); const url = 'http://localhost:' + srv.address().port + '/';
  const p = await open(sizes.ipad_quer, url);
  await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready));
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  srv.closeAllConnections(); await new Promise(r => srv.close(r));
  await p.reload(); await p.getByText('Willkommen beim Dartabend').waitFor(); a.deepEqual(p.errs, []);
});

test('Mit Animationen: Rest zählt herunter, Treffer erscheinen, 180 und Sieg', async () => {
  const p = await open(sizes.laptop, undefined, 'no-preference');
  await players(p, ['Anna', 'Ben']); await p.locator('[data-a=dec][data-v=legs]').click(); await p.t('301'); await p.t('Spiel starten');
  await p.t('180'); await p.waitForTimeout(500); await p.shot('laptop_180');
  await p.waitForFunction(() => document.querySelector('.card .left').textContent === '121');
  await p.t('60'); await p.t('Scheibe');
  const box = await p.locator('.boardpad svg').boundingBox(), at = (x, y) => p.mouse.click(box.x + box.width / 2 + x * Math.min(box.width, box.height) / 440, box.y + box.height / 2 + y * Math.min(box.width, box.height) / 440);
  await at(0, -100); await at(0, -130); a.equal(await p.locator('.b-hit').count(), 2); await p.shot('laptop_treffer');
  await p.waitForFunction(() => document.querySelector('.card.on .left').textContent === '41');
  await p.t('Rückgängig'); a.equal(await p.locator('.b-hit').count(), 1);
  await p.t('Rückgängig'); await p.t('Summe'); await p.t('Rest 121 ausgemacht');
  if (await p.locator('.sheet').count()) await p.locator('.sheet button').first().click();
  await p.getByText('Sieg für').waitFor(); await p.waitForTimeout(900); await p.shot('laptop_sieg');
  a.deepEqual(p.errs, []);
});

test('Eingeschleustes Skript läuft nicht, Daten gehen nicht an fremde Server', async () => {
  const p = await open(sizes.laptop);
  const r = await p.evaluate(async () => {
    const d = document.createElement('div'); d.innerHTML = '<img src=x onerror="window.boese=1">'; document.body.append(d);
    const blocked = new Promise(ok => document.addEventListener('securitypolicyviolation', e => e.effectiveDirective === 'connect-src' && ok(true)));
    fetch('http://127.0.0.1:9/').catch(() => {});
    return { blocked: await Promise.race([blocked, new Promise(ok => setTimeout(ok, 1500, false))]), boese: !!window.boese };
  });
  a.deepEqual(r, { blocked: true, boese: false });
});

test('Einfache Fassung für ältere iPads, Einstellungen, Spielerseite', async () => {
  const p = await open(sizes.ipad_quer, undefined, 'reduce', 'light');
  await p.evaluate(() => document.documentElement.classList.add('lite'));
  await players(p, ['Anna', 'Ben']); await p.shot('lite_start'); await p.locator('[data-a=dec][data-v=legs]').click(); await p.t('301'); await p.t('Spiel starten');
  for (const n of ['180', '60']) await p.t(n);
  await p.fits('lite'); await p.shot('lite_spiel'); await p.t('Menü'); await p.shot('lite_menue'); await p.t('Weiterspielen');
  await p.t('Rest 121 ausgemacht'); if (await p.locator('.sheet').count()) await p.locator('.sheet button').first().click();
  await p.t('Fertig'); await p.t('Einstellungen'); await p.t('Dunkel'); await p.getByRole('switch', { name: 'Punkte ansagen' }).click();
  a.equal(await p.getByRole('switch', { name: 'Punkte ansagen' }).getAttribute('aria-checked'), 'true');
  a.equal(await p.evaluate(() => getComputedStyle(document.body).color), 'rgb(255, 255, 255)'); await p.shot('lite_einstellungen');
  await p.t('Statistik'); await p.locator('.rank .cell').first().click(); await p.fits('Spieler'); await p.shot('lite_spieler');
  await p.fill('#rename', 'Anni'); await p.t('Umbenennen'); await p.t('Zurück'); a.match(await p.locator('.rank').textContent(), /Anni/);
  a.deepEqual(p.errs, []);
});

test('Doppelte Spieler: nachfragen, zusammenführen, trennen', async () => {
  const p = await open(sizes.iphone);
  await players(p, ['Florian', 'Ben']); await p.t('Spieler hinzufügen'); await p.fill('#newname', 'Flo'); await p.t('Hinzufügen');
  await p.getByText('Flo klingt wie Florian').waitFor(); await p.shot('doppelt_frage'); await p.t('Ja, dieselbe Person');
  await p.fill('#newname', 'flo'); await p.t('Hinzufügen'); await p.getByText('Florian ist dabei.').waitFor();
  await p.fill('#newname', 'Flori'); await p.t('Hinzufügen'); await p.t('Nein, jemand anderes'); await p.t('Fertig');
  a.equal(await p.locator('.person').count(), 4, 'Florian, Ben, Flori, Neu');
  await p.locator('.person', { hasText: 'Flori' }).first().click(); await p.t('Spiel starten'); await p.t('Tasten');
  a.equal(await p.locator('.card').count(), 2);
  for (let l = 0; l < 2; l++) { for (let i = 0; i < 99 && !(await p.getByText('Sieg für').count()); i++) { const on = await p.locator('.card.on h2').textContent(); if (on === 'Ben') { for (let k = 0; k < 3; k++) await p.t('Daneben'); } else { const left = +(await p.locator('.card.on .left').textContent()); if (left === 501 || left === 321) for (let k = 0; k < 3; k++) { await p.t('Triple'); await p.t('T20'); } else { for (const [m, n] of [['Triple', 'T20'], ['Triple', 'T19'], ['Double', 'D12']]) { await p.t(m); await p.t(n); } break; } } } }
  await p.getByText('Sieg für').waitFor(); const won = await p.locator('.winner h1').textContent(); await p.t('Fertig');
  await p.t('Statistik'); a.equal(await p.locator('.rank .cell').count(), 3);
  await p.locator('.rank .cell', { hasText: won }).first().click(); await p.t('Ist dieselbe Person wie …');
  a.equal(await p.locator('.pick button').count(), 1, 'Ben hat gegen ihn gespielt'); await p.shot('doppelt_wahl');
  await p.locator('.pick button').click(); a.match(await p.locator('.profile').textContent(), /1 von 1 Spiel/); await p.shot('doppelt_profil'); await p.fits('Profil');
  await p.t('Zurück'); a.equal(await p.locator('.rank .cell').count(), 2);
  await p.reload(); await p.t('Statistik'); await p.locator('.rank .cell', { hasText: '1 von 1' }).first().click();
  await p.getByRole('button', { name: won + ' trennen' }).click(); await p.t('Zurück'); a.equal(await p.locator('.rank .cell').count(), 3);
  a.deepEqual(p.errs, []);
});
