/* Ansagen und Doppel-Sprüche in der gebauten App. Aufruf: CHROME=/pfad/zu/chrome node --test test/ansage.test.js */
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const root = path.join(__dirname, '..');
let b, srv, base;
test.before(async () => {
  b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=user-gesture-required'] });
  srv = http.createServer((q, r) => { const f = path.join(root, 'docs', q.url === '/' ? 'index.html' : path.basename(q.url)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0);
  base = 'http://localhost:' + srv.address().port + '/';
});
test.after(async () => { await b.close(); srv.close(); });
async function open(url, voice = true) {
  const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } }), p = await c.newPage();
  p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
  await p.goto(url);
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.sum = async n => { for (const c of String(n)) await p.locator(`.pad [data-a="digit"][data-v="${c}"]`).click(); await p.locator('.pad [data-a="ok"][data-v=""]').click();
    /* Frage nach den Doppelpfeilen: keiner */
    if (await p.locator('.veil').count()) await p.locator('.veil button').first().click(); };
  p.shot = n => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, n + '.png') });
  p.last = () => p.evaluate(() => Voice.last);
  await p.t('Spieler hinzufügen'); for (const n of ['Florian', 'Xaver']) { await p.fill('#newname', n); await p.t('Hinzufügen'); } await p.t('Fertig');
  if (voice) { await p.t('Einstellungen'); await p.getByRole('switch', { name: 'Punkte ansagen' }).click(); a.deepEqual(await p.last(), ['hello.0']); await p.t('Spielen'); }
  await p.evaluate(() => { Math.random = () => 0; });
  await p.t('301'); await p.t('Spiel starten');
  return p;
}
for (const [name, url] of [['Einzeldatei', () => 'file://' + path.join(root, 'dist/Dartabend.html')], ['Web', () => base]]) test('Ansage und Spruch: ' + name, async () => {
  const p = await open(url());
  a.match((await p.last()).join(), /^start\.\d$/);
  await p.sum(180); a.deepEqual(await p.last(), ['p180', 'c180.0']); await p.getByText('Alter Schwede').waitFor();
  await p.sum(60); a.deepEqual(await p.last(), ['p60', 'n60.0', '@florian', 'n121']);
  await p.sum(101); a.deepEqual(await p.last(), ['p101', 'ton.0']);
  await p.sum(41); a.deepEqual(await p.last(), ['p41', '@florian', 'q10.0']);
  await p.getByText('Mach mir den Littler!').waitFor(); await p.shot('littler');
  /* Die Aufnahmen laufen wirklich: Dekodieren klappt für alle */
  a.equal(await p.evaluate(async () => {
    const buf = await new Promise(f => VOICE_PACK.load(f)), c = new AudioContext(); let bad = 0;
    for (const k of Object.keys(VOICE_PACK.index)) { const [f, l] = VOICE_PACK.index[k]; const d = await c.decodeAudioData(buf.slice(f, f + l)).catch(() => null); if (!d || d.duration < .3 || d.duration > 7) bad++; }
    return bad;
  }), 0);
  a.deepEqual(p.errs, []);
});
test('Ohne Ansage kommt der Spruch nur als Text, abgeschaltet gar nicht', async () => {
  const p = await open(base, false);
  await p.sum(180); await p.sum(60); await p.sum(101); await p.sum(41);
  await p.getByText('Mach mir den Littler!').waitFor(); a.equal(await p.last(), null);
  const q = await open(base, false);
  await q.t('Menü'); await q.t('Zur Startseite'); await q.t('Einstellungen'); await q.getByRole('switch', { name: 'Sprüche' }).click();
  await q.t('Spielen'); await q.locator(".resume").click();
  await q.sum(180); await q.sum(60); await q.sum(101); await q.sum(41);
  a.equal(await q.getByText('Littler').count(), 0); a.equal(await q.locator('.toast').count(), 0);
  await q.t('Rückgängig'); a.equal(await q.locator('.toast').count(), 0);
});
test('Lange Pause: zweimal nachfragen, dann Ruhe', async () => {
  const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } }), p = await c.newPage(); p.setDefaultTimeout(5000);
  await p.clock.install(); await p.goto(base); p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  await p.t('Spieler hinzufügen'); await p.fill('#newname', 'Ben'); await p.t('Hinzufügen'); await p.t('Fertig'); await p.t('Spiel starten');
  await p.clock.runFor(6000); a.equal(await p.locator('.toast').count(), 0);
  await p.clock.runFor(85000); a.equal(await p.locator('.toast').count(), 1);
  await p.clock.runFor(10000); a.equal(await p.locator('.toast').count(), 0);
  await p.clock.runFor(171000); a.equal(await p.locator('.toast').count(), 1);
  await p.clock.runFor(10000); await p.clock.runFor(900000); a.equal(await p.locator('.toast').count(), 0);
});
test('Aufnahmen bleiben offline nutzbar', async () => {
  const p = await open(base);
  await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller);
  const size = () => p.evaluate(() => new Promise(f => VOICE_PACK.load(b => f(b ? b.byteLength : 0))));
  const n = await size(); a.ok(n > 1e6);
  await p.context().setOffline(true);
  a.equal(await size(), n);
});
