/* Madhouse, Computergegner, Turnier und Bestwerte in Chromium */
const test = require('node:test'), a = require('node:assert/strict'), path = require('path'), { chromium } = require('playwright-core');
const shots = process.env.SHOTS;
let b;
test.before(async () => { b = await chromium.launch({ executablePath: process.env.CHROME }); });
test.after(() => b.close());
async function open(w, h, names, scheme = 'dark') {
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme }), p = await c.newPage();
  p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '../dist/Dartabend.html'));
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.shot = async n => shots && await p.waitForTimeout(350) === undefined && p.screenshot({ path: path.join(shots, n + '.png') });
  p.one = () => p.locator('[data-a=dec][data-v=legs]').click();
  p.sum = async n => { await p.keyboard.type(String(n)); await p.keyboard.press('Enter'); if (await p.locator('.sheet').count()) await p.locator('.sheet button').first().click(); };
  p.foe = async (...names) => { await p.t('Practice'); await p.t('Dartbots auswählen'); for (const n of names) await p.locator('.foe', { hasText: n }).click(); await p.t('Fertig'); };
  p.wide = async () => a.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Seite zu breit');
  await p.t('Spieler hinzufügen'); for (const n of names) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig');
  return p;
}
const rest = (p, i) => p.locator('.card .left').nth(i).textContent();

for (const [n, w, h] of [['laptop', 1366, 768], ['iphone', 390, 844], ['quer', 844, 390]]) test('Madhouse: ' + n, async () => {
  const p = await open(w, h, ['Anna', 'Ben']); await p.one(); await p.t('301'); await p.t('Spiel starten');
  await p.sum(180); await p.sum(60); await p.sum(100); a.equal(await p.locator('.welcome').count(), 0);
  await p.sum(60);
  await p.keyboard.type('19'); a.match(await p.locator('.soon').textContent(), /Dann Rest 2/); await p.keyboard.press('Enter'); await p.locator('.sheet button').first().click();
  await p.locator('.welcome').waitFor(); a.equal(await p.locator('.welcome span').allTextContents().then(x => x.join(' ')), 'WELCOME WELCOME MEINE FREUNDE');
  await p.waitForTimeout(1100); await p.shot('mad_' + n);
  a.ok(await p.evaluate(() => [...document.querySelectorAll('.welcome span')].every(e => { const r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight; })), 'Text passt nicht');
  await p.sum(41); a.equal(await p.locator('.welcome').count(), 0, 'nur einmal');
  a.equal(await p.locator('.mad').count(), 1); await p.shot('mad2_' + n);
  await p.t('Rückgängig'); await p.t('Rückgängig'); a.equal(await p.locator('.mad').count(), 0);
  a.deepEqual(p.errs, []);
});

test('Madhouse mit einzelnem Pfeil, aber nicht bei Single Out', async () => {
  for (const out of ['Double', 'Single']) {
    const p = await open(1366, 768, ['Anna']); await p.one(); await p.t('301'); await p.locator('[data-a=rules]').click(); await p.locator(`[data-a=out][data-v=${out.toLowerCase()}]`).click(); await p.t('Spiel starten');
    await p.sum(180); await p.sum(100); await p.t('Tasten'); await p.t('19');
    a.equal(await p.locator('.welcome').count(), out === 'Double' ? 1 : 0, out); a.deepEqual(p.errs, []);
  }
});

test('Computer wirft selbst, Eingabe ist gesperrt, Rückgängig überspringt ihn', async () => {
  const p = await open(1024, 768, ['Anna'], 'light'); await p.foe('Robo-Rudi'); await p.shot('bot_start'); await p.t('301'); await p.t('Spiel starten');
  await p.t('60'); a.equal(await p.locator('.keys').count(), 0); await p.keyboard.type('60'); await p.locator('.b-hit').first().waitFor(); await p.shot('bot_wirft');
  await p.locator('.keys').waitFor(); a.equal(await rest(p, 0), '241'); a.match(await p.locator('.toast').textContent(), /Robo-Rudi/);
  await p.t('Rückgängig'); a.equal(await rest(p, 0), '301'); a.equal(await rest(p, 1), '301'); a.equal(await p.locator('.keys').count(), 1);
  await p.t('60'); await p.t('Menü'); await p.waitForTimeout(1500); a.equal(await p.locator('.b-hit').count(), 0, 'Pause im Menü'); await p.t('Weiterspielen');
  await p.locator('.b-hit').first().waitFor(); await p.reload(); await p.locator('.keys').waitFor(); a.deepEqual(p.errs, []);
});

for (const [n, w, h, look] of [['iphone', 390, 844, 'light'], ['klein', 320, 568, 'dark'], ['ipad', 768, 1024, 'dark'], ['laptop', 1366, 768, 'light'], ['quer', 844, 390, 'dark']]) test('Auswahl der Computergegner: ' + n, async () => {
  const p = await open(w, h, ['Anna'], look); await p.t('Practice'); await p.t('Dartbots auswählen'); a.equal(await p.locator('.foe').count(), 19); await p.shot('gegner_' + n);
  a.ok(await p.evaluate(() => [...document.querySelectorAll('.foe b')].every(e => e.scrollWidth <= e.clientWidth + 1)), 'Name abgeschnitten');
  await p.locator('.foe', { hasText: 'Hermanski' }).click(); await p.locator('.foe', { hasText: 'Luke Littler' }).click();
  const y = () => p.locator('.sheet').evaluate(e => e.scrollTop); await p.locator('.foe').last().evaluate(e => e.scrollIntoView({ block: 'center' })); const at = await y(); await p.locator('.foe').last().click(); a.equal(await y(), at, 'Liste springt'); await p.locator('.foe').last().click(); a.equal(await p.locator('.foe.chosen').count(), 2); await p.shot('gegner2_' + n);
  await p.t('Fertig'); await p.wide(); a.equal(await p.locator('.person.on').count(), 3); await p.shot('gegner3_' + n);
  await p.t('Hermanski abwählen'); a.equal(await p.locator('.person.on').count(), 2);
  await p.t('Spiel starten'); await p.t('60'); await p.locator('.b-hit').first().waitFor(); await p.shot('gegner4_' + n); await p.locator('.keys').waitFor();
  await p.reload(); await p.locator('.keys').waitFor(); a.match(await p.locator('.card').nth(1).textContent(), /Luke Littler/); a.deepEqual(p.errs, []);
});

test('Nur Computergegner: Spiel läuft von selbst, ohne Rückgängig', async () => {
  const p = await open(390, 844, ['Anna']); await p.locator('.person', { hasText: 'Anna' }).click(); await p.foe('Luke Littler', 'Luke Humphries'); await p.t('Spiel starten');
  await p.locator('.b-hit').nth(1).waitFor(); a.ok(await p.getByRole('button', { name: 'Rückgängig' }).isDisabled()); a.deepEqual(p.errs, []);
});

test('Computer beginnt und spielt Cricket; danach zurück zu Practice', async () => {
  const p = await open(390, 844, ['Anna']); await p.foe('Triple-Toni'); await p.locator('[data-a=first][data-v=bot]').click(); await p.t('Cricket'); await p.shot('bot_iphone'); await p.wide(); await p.t('Spiel starten');
  a.ok(await p.getByRole('button', { name: 'Rückgängig' }).isDisabled()); await p.locator('.b-hit').first().waitFor(); await p.shot('bot_cricket'); await p.locator('.cpad').waitFor(); a.ok(await p.getByRole('button', { name: 'Rückgängig' }).isDisabled());
  a.deepEqual(p.errs, []);
});

test('Turnier zu dritt mit Tabelle, Neustart mittendrin, Bestwerte und Duelle', async () => {
  const p = await open(390, 844, ['Anna', 'Ben']); await p.one(); await p.t('301');
  await p.t('Turnier, jeder gegen jeden'); await p.getByText('mindestens drei').waitFor(); await p.t('OK');
  await p.t('Spieler hinzufügen'); await p.fill('#newname', 'Cem'); await p.t('Hinzufügen'); await p.t('Fertig');
  await p.t('Turnier, jeder gegen jeden'); await p.t('Turnier starten');
  for (let i = 0; i < 3; i++) {
    a.match(await p.locator('.foot').first().textContent(), new RegExp('noch ' + (3 - i)));
    await p.t('Spiel starten'); await p.sum(180);
    if (i === 1) { await p.reload(); await p.t('Menü'); await p.t('Zur Startseite'); await p.t('Turnier fortsetzen'); await p.t('Weiterspielen'); }
    await p.sum(60); await p.sum(i ? 121 : 81);
    if (!i) { await p.sum(60); await p.sum(40); }
    await p.getByText('Sieg für').waitFor(); if (i === 2) { await p.getByText('Neue Bestwerte').waitFor(); await p.shot('bestwerte'); }
    await p.t('Weiter im Turnier'); if (i === 1) await p.shot('turnier');
  }
  await p.getByText('Gleichstand zwischen').waitFor(); await p.shot('turnier_ende'); await p.wide();
  a.equal((await p.locator('.stats td').allTextContents()).filter((_, i) => i % 3 === 1).reduce((x, y) => x + +y, 0), 3);
  await p.t('Turnier beenden'); await p.getByText('Neues Spiel').waitFor(); await p.t('Statistik'); await p.locator('.rank .cell').first().click();
  await p.getByText('Direkte Duelle').waitFor(); a.equal(await p.locator('.score').count(), 2); await p.shot('duelle'); a.deepEqual(p.errs, []);
});

test('Turniersieger steht fest, wenn einer alles gewinnt', async () => {
  const p = await open(1366, 768, ['Anna', 'Ben', 'Cem']); await p.one(); await p.t('301'); await p.t('Turnier, jeder gegen jeden'); await p.t('Turnier starten');
  for (let i = 0; i < 3; i++) {
    const cem = await p.locator('.next .who b').last().textContent() === 'Cem' ? 1 : await p.locator('.next .who b').first().textContent() === 'Cem' ? 0 : 0;
    await p.t('Spiel starten');
    if (cem) await p.sum(60);
    await p.sum(180); await p.sum(60); await p.sum(121);
    await p.t('Weiter im Turnier');
  }
  await p.getByText('Turniersieg für').waitFor(); a.equal(await p.locator('.champ h1').textContent(), 'Cem'); await p.shot('turnier_laptop'); a.deepEqual(p.errs, []);
});
