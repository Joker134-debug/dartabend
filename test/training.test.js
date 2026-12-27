/* Practice-Bereich in Chromium: Around the Clock, Hit the Target, Bestwerte. Dartbots stehen in extras.test.js */
const test = require('node:test'), a = require('node:assert/strict'), path = require('path'), { chromium } = require('playwright-core');
const shots = process.env.SHOTS, sizes = { laptop: [1366, 768], ipad: [768, 1024], ipad_quer: [1024, 768], iphone: [390, 844], iphone_klein: [375, 667], mini: [320, 568], quer: [844, 390] };
let b;
test.before(async () => { b = await chromium.launch({ executablePath: process.env.CHROME }); });
test.after(() => b.close());
async function open(size, names, scheme = 'dark') {
  const c = await b.newContext({ viewport: { width: size[0], height: size[1] }, colorScheme: scheme, reducedMotion: 'reduce' }), p = await c.newPage();
  p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '../dist/Dartabend.html'));
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  p.goal = i => p.locator('.card .left').nth(i || 0).textContent();
  p.hits = async n => { for (let i = 0; i < n; i++) await p.t('Getroffen'); };
  p.fits = async n => a.deepEqual(await p.evaluate(() => {
    const bad = [], W = innerWidth, H = innerHeight;
    if (document.documentElement.scrollWidth > W) bad.push('Seite zu breit');
    document.querySelectorAll('.tabs button').forEach(e => { if (e.scrollWidth > e.clientWidth || e.getBoundingClientRect().right > W || e.getBoundingClientRect().left < 0) bad.push('Reiter ' + e.textContent); });
    document.querySelectorAll('.modes button').forEach(e => { if (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight) bad.push('Kachel ' + e.textContent); });
    document.querySelectorAll('.pad button').forEach(e => { const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1) bad.push(e.textContent + ' ragt raus ' + r.bottom); });
    document.querySelectorAll('.pad,.card').forEach(e => { if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) bad.push(e.className + ' läuft über ' + e.scrollHeight + '/' + e.clientHeight); });
    const s = document.querySelector('.pad .dartboard'); if (s && Math.min(s.clientWidth || s.getBoundingClientRect().width, s.getBoundingClientRect().height) < 120) bad.push('Scheibe zu klein');
    return bad;
  }), [], n);
  await p.t('Spieler hinzufügen'); for (const n of names) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig'); await p.t('Practice');
  return p;
}

for (const [n, size] of Object.entries(sizes)) test('Passt: ' + n, async () => {
  const p = await open(size, ['Alexandra'], /ipad|klein/.test(n) ? 'light' : 'dark');
  await p.fits('Dartbots'); await p.shot('pr_' + n + '_bots');
  await p.t('Around the Clock'); await p.fits('Clock'); await p.shot('pr_' + n + '_clock'); await p.t('Training starten'); await p.hits(9); await p.t('Daneben'); await p.fits('Clock läuft'); await p.shot('pr_' + n + '_clock2');
  await p.t('Menü'); await p.t('Zurück zu Practice'); await p.t('Hit the Target'); await p.t('Mittel'); await p.fits('Target'); await p.shot('pr_' + n + '_target');
  await p.t('Spieler hinzufügen'); await p.fill('#newname', 'Ben'); await p.t('Hinzufügen'); await p.t('Fertig');
  await p.t('Training starten'); await p.t('Verwerfen und neu starten'); await p.t('Daneben'); await p.t('Getroffen'); await p.fits('Target läuft'); await p.shot('pr_' + n + '_target2');
  a.deepEqual(p.errs, []);
});

test('Around the Clock allein: Bestwert, Rückgängig, Neustart mittendrin, keine Spuren in der Statistik', async () => {
  const p = await open(sizes.iphone, ['Anna']); await p.t('Around the Clock'); await p.t('Training starten');
  a.equal(await p.goal(), '1'); await p.t('Daneben'); await p.hits(3); a.equal(await p.goal(), '4');
  await p.t('Rückgängig'); a.equal(await p.goal(), '3'); await p.hits(1);
  await p.reload(); a.equal(await p.goal(), '4');
  /* Scheibe: Treffer nur im gesuchten Feld, dort zählt jeder Teil */
  await p.locator('.boardpad [data-v=S9]').first().dispatchEvent('click'); a.equal(await p.goal(), '4');
  await p.locator('.boardpad [data-v=T4]').dispatchEvent('click'); a.equal(await p.goal(), '5'); a.equal(await p.locator('.b-goal').count(), 4);
  await p.hits(17); await p.getByText('Geschafft').waitFor(); a.match(await p.locator('.winner').textContent(), /23 Pfeile/); a.equal(await p.locator('.bests').count(), 0); await p.shot('pr_fertig');
  await p.t('Letzte Eingabe zurücknehmen'); await p.hits(1);
  await p.t('Nochmal'); await p.hits(21); await p.getByText('Neuer Bestwert').waitFor(); a.match(await p.locator('.bests').textContent(), /21 Pfeile, bisher 23/); await p.shot('pr_bestwert');
  await p.t('Fertig'); a.match(await p.getByText('2 Trainings').locator('..').locator('..').textContent(), /21 Pfeile/); await p.shot('pr_liste');
  await p.t('Statistik'); a.match(await p.locator('.rank').textContent(), /0 von 0 gewonnen/); a.deepEqual(p.errs, []);
});

test('Hit the Target zu zweit: gleiche Ziele, Punkte, Sieger, neue Ziele beim nächsten Mal', async () => {
  const p = await open(sizes.laptop, ['Anna', 'Ben']); await p.t('Hit the Target'); await p.t('Schwer'); await p.t('Training starten');
  const seen = [];
  for (let i = 0; i < 10; i++) { seen.push(await p.goal()); a.equal(await p.goal(1), seen[i]); await p.t('Getroffen'); if (!i) a.match(await p.locator('.toast').textContent(), /\+3 Punkte für Anna/); await p.t('Daneben'); await p.t('Getroffen'); }
  a.equal(new Set(seen).size, 10); a.match(await p.locator('.winner').textContent(), /Sieg fürAnna30 Punkte/); await p.shot('pr_sieg');
  await p.t('Nochmal'); a.match(await p.locator('.card.on').textContent(), /Ben/); a.deepEqual(p.errs, []);
});

test('Laufendes Spiel und Training stören sich nicht, Abbrechen löscht nur das Training', async () => {
  const p = await open(sizes.iphone, ['Anna', 'Ben']); await p.t('Hit the Target'); await p.t('Training starten'); await p.t('Daneben'); await p.t('Menü'); await p.t('Zurück zu Practice');
  await p.t('Spielen'); await p.t('Spiel starten'); await p.t('60'); await p.reload(); a.equal(await p.locator('.card .left').first().textContent(), '441');
  await p.t('Menü'); await p.t('Zur Startseite'); await p.t('Practice'); await p.getByText('Weitertrainieren').click(); a.equal(await p.locator('.miss').count(), 1);
  await p.t('Menü'); await p.t('Training abbrechen'); a.equal(await p.getByText('Weitertrainieren').count(), 0);
  await p.t('Spielen'); await p.getByText('Weiterspielen').waitFor(); a.deepEqual(p.errs, []);
});
