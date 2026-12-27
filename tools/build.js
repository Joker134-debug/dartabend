/* Baut aus src/ zwei Fassungen:
   dist/Dartabend.html  eine einzelne Datei zum Doppelklicken
   docs/                installierbare Web-App mit Offline-Betrieb, gehört auf einen HTTPS-Webspace */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), out = process.env.DART_OUT || root, read = f => fs.readFileSync(path.join(root, f), 'utf8');
const font = (fam, file, w) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'src/fonts', file)).toString('base64')}) format("woff2")}`;
const css = [font('Inter', 'inter.woff2', '100 900'), read('src/style.css')].join('\n');
/* Content-Security-Policy: Nur die eigenen Skripte laufen (per Prüfsumme), Daten gehen nur an erlaubte Adressen.
   SERVER ist der Vermittler für das Online-Spiel (Vorgabe von PeerJS), siehe src/net.js. */
const SERVER = ['https://0.peerjs.com', 'wss://0.peerjs.com'];
/* Adresse des Servers der Runde (server/README.md). Leer heißt: App ohne Login. DART_API überschreibt sie für Tests. */
const API = process.env.DART_API === undefined ? 'https://runde.dartabend-runde.workers.dev' : process.env.DART_API;
if (API) SERVER.push(new URL(API).origin);
/* Ansagen: im Web eine eigene Datei, in der Einzeldatei als Text eingebettet */
const voice = fs.readFileSync(path.join(root, 'src/stimme/stimme.bin')), voiceFile = `ansage-${crypto.createHash('sha1').update(voice).digest('hex').slice(0, 10)}.bin`;
const pack = web => `<script>
self.VOICE_PACK={index:${read('src/stimme/index.json')},load:function(done){${web
  ? `fetch(${JSON.stringify(voiceFile)}).then(function(r){return r.ok?r.arrayBuffer():null;}).then(done,function(){done(null);});`
  : `var t=atob(document.getElementById('ansagen').textContent),b=new Uint8Array(t.length);for(var i=0;i<t.length;i++)b[i]=t.charCodeAt(i);done(b.buffer);`}}};
</script>\n`;
const csp = web => {
  const hashes = [...(pack(web) + body).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  const rules = ["default-src 'none'", `script-src ${hashes.join(' ')}`, "style-src 'unsafe-inline'", "img-src 'self' data:", 'font-src data:',
    `connect-src ${[...(web ? ["'self'"] : []), ...SERVER].join(' ') || "'none'"}`, ...(web ? ["manifest-src 'self'", "worker-src 'self'"] : []), "base-uri 'none'", "form-action 'none'"];
  return `<meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}"><meta name="referrer" content="no-referrer">\n`;
};
const body = ['vendor/peerjs.min', 'engine', 'bot', 'practice', 'voice', 'store', 'net', 'board', 'qr', 'account', 'round', 'evening', 'app'].map(f => `<script>\n${f === 'account' ? `self.DART_API=${JSON.stringify(API)};\n` : ''}${read(`src/${f}.js`)}</script>`).join('\n');
const page = (head, web) => read('src/index.html').replace('<!--HEAD-->', () => csp(web) + head + `<style>\n${css}</style>`).replace('<!--SCRIPTS-->', () => (web ? '' : `<script type="text/plain" id="ansagen">${voice.toString('base64')}</script>\n`) + pack(web) + body);
fs.mkdirSync(out, { recursive: true });
fs.rmSync(path.join(out, 'dist'), { recursive: true, force: true });
fs.rmSync(path.join(out, 'docs'), { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'dist')); fs.mkdirSync(path.join(out, 'docs'));
fs.writeFileSync(path.join(out, 'docs/.nojekyll'), '');
fs.writeFileSync(path.join(out, 'dist/Dartabend.html'), page(`<link rel="icon" href="data:image/png;base64,${fs.readFileSync(path.join(root, 'src/icons/icon-192.png')).toString('base64')}">\n`));
const web = page(`<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Dartabend"><meta name="theme-color" media="(prefers-color-scheme: light)" content="#eef0f6"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0b10"><meta name="apple-mobile-web-app-status-bar-style" content="default">
`, true);
fs.writeFileSync(path.join(out, 'docs/index.html'), web);
fs.writeFileSync(path.join(out, 'docs/manifest.webmanifest'), JSON.stringify({ name: 'Dartabend', short_name: 'Dartabend', lang: 'de', start_url: './', scope: './', display: 'standalone',
  background_color: '#0b0b10', theme_color: '#0b0b10', icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })).concat({ src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }) }, null, 1));
fs.writeFileSync(path.join(out, 'docs/sw.js'), read('src/sw.js').replace('__VERSION__', crypto.createHash('sha1').update(web).digest('hex').slice(0, 10)).replace('__VOICE__', voiceFile));
fs.writeFileSync(path.join(out, 'docs', voiceFile), voice);
for (const s of [180, 192, 512, 'maskable']) fs.copyFileSync(path.join(root, `src/icons/icon-${s}.png`), path.join(out, `docs/icon-${s}.png`));
