/* Zwei Geräte spielen über einen örtlichen Vermittler gegeneinander. Aufruf: CHROME=/pfad/zu/chrome node --test test/online.test.js */
const test = require('node:test'), a = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright-core'), { PeerServer } = require('peer');
const shots = process.env.SHOTS, file = 'file://' + path.join(__dirname, '../dist/Dartabend.html');
let b, server, port;
function cert() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-')), k = path.join(d, 'k'), c = path.join(d, 'c');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', k, '-out', c, '-days', '1', '-subj', '/CN=0.peerjs.com'], { stdio: 'ignore' });
  const r = { key: fs.readFileSync(k, 'utf8'), cert: fs.readFileSync(c, 'utf8') };
  fs.rmSync(d, { recursive: true }); return r;
}
test.before(async () => {
  await new Promise(r => { server = PeerServer({ port: 0, host: '127.0.0.1', path: '/', ssl: cert() }, s => { port = s.address().port; r(); }); });
  /* Die App bleibt unverändert, nur die Adresse des Vermittlers zeigt auf diesen Rechner */
  b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--no-proxy-server', '--ignore-certificate-errors', '--host-resolver-rules=MAP 0.peerjs.com:443 127.0.0.1:' + port] });
});
test.after(async () => { await b.close(); process.exit(); });
async function device(name, w, h, hash = '') {
  const c = await b.newContext({ colorScheme: 'dark', reducedMotion: 'reduce', viewport: { width: w, height: h } }), p = await c.newPage();
  p.setDefaultTimeout(15000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(file + hash);
  p.t = t => p.getByRole('button', { name: t, exact: true }).click();
  p.see = t => p.getByText(t).first().waitFor();
  p.left = async want => p.waitForFunction(w => [...document.querySelectorAll('.card .left')].map(e => e.textContent).join() === w, want);
  p.shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  await p.locator('[data-a=add]').click(); await p.fill('#newname', name); await p.t('Hinzufügen'); await p.t('Fertig');
  return p;
}

test('Ganzes Spiel auf zwei Geräten mit Abbruch, Revanche und Statistik', async () => {
  const h = await device('Anna', 1366, 768);
  await h.t('301'); await h.locator('[data-a=dec][data-v=legs]').click();
  await h.t('Online gegen Freunde'); await h.shot('online_start'); await h.t('Raum eröffnen');
  const code = (await h.locator('.code').textContent()).replace(' ', '');
  const g = await device('Ben', 390, 844, '#raum=' + code);
  a.equal(await g.inputValue('.join input'), code); await g.shot('online_beitreten'); await g.t('Beitreten');
  await g.see('Es geht los'); await h.getByRole('button', { name: 'Ben entfernen' }).waitFor(); await h.shot('online_raum'); await g.shot('online_lobby_gast');
  await h.t('Spiel starten'); await g.see('Anna wirft'); await g.shot('online_warten');
  a.equal(await g.locator('.pad button').count(), 0);
  await h.t('100'); await g.left('201,301'); await h.see('Ben wirft'); await h.shot('online_warten_laptop');
  a.equal(await g.getByRole('button', { name: 'Rückgängig' }).isDisabled(), true);
  await g.t('140'); await h.left('201,161');
  await g.t('Rückgängig'); await h.left('201,301'); await g.t('180'); await h.left('201,121');

  await g.reload(); await g.left('201,121'); await h.see('Anna');
  await h.reload(); await h.left('201,121');
  await h.t('100'); await g.left('101,121');
  await g.t('Rest 121 ausgemacht'); while (await g.locator('.sheet').count()) await g.locator('.sheet button').first().click();
  await h.see('Sieg für'); await g.see('Sieg für'); await g.shot('online_ergebnis');
  await h.t('Revanche'); await g.left('301,301'); a.match(await g.locator('.card.on').textContent(), /Ben/);
  await h.t('Menü'); await h.t('Spiel abbrechen'); await h.t('Abbrechen und löschen');
  await g.see('Der Raum wurde geschlossen.'); await g.t('OK');
  for (const p of [h, g]) {
    await p.t('Statistik'); a.equal(await p.locator('.rank .cell').count(), 2);
    a.match(await p.locator('.rank').textContent(), /Ben1 von 1/); a.deepEqual(p.errs, []);
  }
});

test('Falscher Code, Raum verlassen, laufendes Spiel', async () => {
  const p = await device('Cem', 768, 1024);
  await p.t('Online gegen Freunde'); await p.fill('.join input', 'abc'); await p.t('Beitreten'); await p.see('Der Code hat acht Zeichen');
  await p.fill('.join input', 'abcd efgh'); await p.t('Beitreten'); await p.see('gerade kein Raum offen'); await p.t('Raum verlassen');
  await p.t('Raum eröffnen'); await p.locator('.code').waitFor();
  const q = await device('Dora', 390, 844, '#raum=' + (await p.locator('.code').textContent()).replace(' ', ''));
  await q.t('Beitreten'); await p.getByRole('button', { name: 'Dora entfernen' }).click(); await q.see('Du wurdest aus diesem Raum entfernt.');
  a.equal(await p.getByText('Dora').count(), 0); a.deepEqual(q.errs, []);
  await p.t('Raum schließen'); await p.see('Raum beitreten');
  a.deepEqual(p.errs, []);
});
