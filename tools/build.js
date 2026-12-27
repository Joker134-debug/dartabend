/* Baut aus src/ zwei Fassungen:
   dist/Dartabend.html  eine einzelne Datei zum Doppelklicken
   docs/                installierbare Web-App mit Offline-Betrieb, gehört auf einen HTTPS-Webspace */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const font = (fam, file, w) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'src/fonts', file)).toString('base64')}) format("woff2")}`;
const css = [font('Barlow Condensed', 'barlow-condensed-600.woff2', 600), font('Barlow Condensed', 'barlow-condensed-700.woff2', 700),
  font('Barlow', 'barlow-500.woff2', 500), font('Barlow', 'barlow-600.woff2', 600), read('src/style.css')].join('\n');
/* Content-Security-Policy: Nur die eigenen Skripte laufen (per Prüfsumme), Daten gehen nur an erlaubte Adressen.
   Braucht der Online-Modus einen Server, gehört dessen Adresse hier hinein, z. B. 'wss://…'. */
const SERVER = [];
const csp = web => {
  const hashes = [...js.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  const rules = ["default-src 'none'", `script-src ${hashes.join(' ')}`, "style-src 'unsafe-inline'", "img-src 'self' data:", 'font-src data:',
    `connect-src ${[...(web ? ["'self'"] : []), ...SERVER].join(' ') || "'none'"}`, ...(web ? ["manifest-src 'self'", "worker-src 'self'"] : []), "base-uri 'none'", "form-action 'none'"];
  return `<meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}"><meta name="referrer" content="no-referrer">\n`;
};
const js = ['engine', 'store', 'board', 'app'].map(f => `<script>\n${read(`src/${f}.js`)}</script>`).join('\n');
const page = (head, web) => read('src/index.html').replace('<!--HEAD-->', () => csp(web) + head + `<style>\n${css}</style>`).replace('<!--SCRIPTS-->', () => js);
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.rmSync(path.join(root, 'docs'), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'dist')); fs.mkdirSync(path.join(root, 'docs'));
fs.writeFileSync(path.join(root, 'docs/.nojekyll'), '');
fs.writeFileSync(path.join(root, 'dist/Dartabend.html'), page(`<link rel="icon" href="data:image/png;base64,${fs.readFileSync(path.join(root, 'src/icons/icon-192.png')).toString('base64')}">\n`));
const web = page(`<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Dartabend"><meta name="apple-mobile-web-app-status-bar-style" content="black">
`, true);
fs.writeFileSync(path.join(root, 'docs/index.html'), web);
fs.writeFileSync(path.join(root, 'docs/manifest.webmanifest'), JSON.stringify({ name: 'Dartabend', short_name: 'Dartabend', lang: 'de', start_url: './', scope: './', display: 'standalone',
  background_color: '#0e3b2c', theme_color: '#092a1f', icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })) }, null, 1));
fs.writeFileSync(path.join(root, 'docs/sw.js'), read('src/sw.js').replace('__VERSION__', crypto.createHash('sha1').update(web).digest('hex').slice(0, 10)));
for (const s of [180, 192, 512]) fs.copyFileSync(path.join(root, `src/icons/icon-${s}.png`), path.join(root, `docs/icon-${s}.png`));
