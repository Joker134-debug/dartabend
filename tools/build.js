/* Baut aus src/ zwei Fassungen:
   dist/Dartabend.html  eine einzelne Datei zum Doppelklicken
   docs/                installierbare Web-App mit Offline-Betrieb, gehört auf einen HTTPS-Webspace */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const font = (fam, file, w) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'src/fonts', file)).toString('base64')}) format("woff2")}`;
const css = [font('Inter', 'inter.woff2', '100 900'), read('src/style.css')].join('\n');
const js = ['vendor/peerjs.min', 'engine', 'store', 'net', 'board', 'app'].map(f => `<script>\n${read(`src/${f}.js`)}</script>`).join('\n');
const page = head => read('src/index.html').replace('<!--HEAD-->', () => head + `<style>\n${css}</style>`).replace('<!--SCRIPTS-->', () => js);
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.rmSync(path.join(root, 'docs'), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'dist')); fs.mkdirSync(path.join(root, 'docs'));
fs.writeFileSync(path.join(root, 'docs/.nojekyll'), '');
fs.writeFileSync(path.join(root, 'dist/Dartabend.html'), page(`<link rel="icon" href="data:image/png;base64,${fs.readFileSync(path.join(root, 'src/icons/icon-192.png')).toString('base64')}">\n`));
const web = page(`<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Dartabend"><meta name="theme-color" media="(prefers-color-scheme: light)" content="#eef0f6"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0b10"><meta name="apple-mobile-web-app-status-bar-style" content="default">
`);
fs.writeFileSync(path.join(root, 'docs/index.html'), web);
fs.writeFileSync(path.join(root, 'docs/manifest.webmanifest'), JSON.stringify({ name: 'Dartabend', short_name: 'Dartabend', lang: 'de', start_url: './', scope: './', display: 'standalone',
  background_color: '#0b0b10', theme_color: '#0b0b10', icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })) }, null, 1));
fs.writeFileSync(path.join(root, 'docs/sw.js'), read('src/sw.js').replace('__VERSION__', crypto.createHash('sha1').update(web).digest('hex').slice(0, 10)));
for (const s of [180, 192, 512]) fs.copyFileSync(path.join(root, `src/icons/icon-${s}.png`), path.join(root, `docs/icon-${s}.png`));
