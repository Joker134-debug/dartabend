/* Startseite, Dartabend, Bild zum Teilen und Leg-Verlauf in Chromium */
const test = require('node:test'), a = require('node:assert/strict'), path = require('path'), { chromium } = require('playwright-core');
let b;
test.before(async () => { b = await chromium.launch({ executablePath: process.env.CHROME }); });
test.after(() => b.close());
async function open(w, h, share) {
  const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage();
  p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
  await p.addInitScript(share => { navigator.canShare = () => share; navigator.share = async d => { window.shared = [d.files[0].type, d.files[0].size]; }; }, !!share);
  await p.goto('file://' + path.join(__dirname, '../dist/Dartabend.html'));
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.sum = async n => { await p.keyboard.type(String(n)); await p.keyboard.press('Enter'); if (await p.locator('.sheet').count()) await p.locator('.sheet button').first().click(); };
  p.wide = async () => a.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Seite zu breit');
  await p.getByText('Willkommen beim Dartabend').waitFor(); await p.wide();
  await p.t('Spieler hinzufügen'); for (const n of ['Anna', 'Ben']) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig');
  return p;
}
async function play(p, events) { for (const n of events) await p.sum(n); }

for (const [w, h] of [[390, 844], [320, 568], [810, 1080], [1366, 768]]) test('Dartabend ' + w + 'x' + h, async () => {
  const p = await open(w, h); await p.t('301');
  a.equal(await p.locator('[data-a=out]').count(), 0); await p.locator('[data-a=rules]').click(); await p.locator('[data-a=out][data-v=master]').click();
  a.match(await p.locator('[data-a=rules]').textContent(), /Master Out/); await p.locator('[data-a=out][data-v=double]').click(); await p.locator('[data-a=rules]').click();
  a.equal(await p.locator('[data-a=out]').count(), 0); await p.wide();
  await p.t('Spiel starten'); await play(p, [180, 60, 121, 60, 180, 60, 121]);
  a.deepEqual(await p.locator('.leg').count(), 2); await p.wide();
  await p.t('Fertig'); a.equal(await p.getByText('Dartabend heute').count(), 0, 'erst ab zwei Spielen');
  await p.t('Spiel starten'); await play(p, [180, 60, 121, 60, 180, 60, 121]); await p.t('Fertig');
  await p.locator('[data-a=tonight]').click(); await p.wide();
  a.equal(await p.locator('.night h1').textContent(), 'Anna'); a.equal(await p.locator('.rank .score').first().textContent(), '2');
  await p.t('Als Bild teilen'); await p.locator('.shot').waitFor();
  await p.waitForTimeout(600); a.ok(await p.evaluate(() => { const i = document.querySelector('.shot'), s = document.querySelector('.sheet').getBoundingClientRect(); return i.naturalWidth === 1080 && s.top >= 0 && s.bottom <= innerHeight; }), 'Bild oder Dialog passt nicht');
  await p.t('Schließen'); await p.t('30 Tage'); a.equal(await p.locator('.rank .cell').count(), 2); await p.t('Gesamt'); a.equal(await p.locator('.rank .cell').count(), 2); await p.wide();
  await p.locator('[data-a=detail]').first().click(); a.equal(await p.locator('.leg').count(), 2); a.deepEqual(p.errs, []);
});
test('Bild geht an das Teilen-Menü', async () => {
  const p = await open(390, 844, true); await p.t('301'); await p.t('Spiel starten'); await play(p, [180, 60, 121, 60, 180, 60, 121]);
  await p.t('Als Bild teilen'); await p.waitForFunction(() => window.shared);
  const s = await p.evaluate(() => window.shared); a.equal(s[0], 'image/png'); a.ok(s[1] > 20000); a.equal(await p.locator('.shot').count(), 0); a.deepEqual(p.errs, []);
});

for (const [w, h] of [[320, 568], [375, 667], [390, 760], [390, 844], [430, 932], [810, 1080], [1080, 810]]) test('Erster Start in der App: Einladung ohne Scrollen erreichbar ' + w + 'x' + h, async () => {
  const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); p.setDefaultTimeout(6000);
  await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await p.goto('file://' + path.join(__dirname, '../dist/Dartabend.html'));
  const row = p.getByRole('button', { name: /In der Runde mitmachen/ }); await row.waitFor(); await p.waitForTimeout(400);
  const r = await row.boundingBox(), t = await p.locator('.tabs').boundingBox();
  a.ok(r.y + r.height <= t.y, 'Zeile endet bei ' + (r.y + r.height) + ', Leiste beginnt bei ' + t.y);
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'first_' + w + '_' + h + '.png') });
});
