const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path');
const root = {}; new Function('self', fs.readFileSync(path.join(__dirname, '../src/board.js'), 'utf8'))(root);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage();
  for (const name of [180, 192, 512, 'maskable']) {
    /* maskable: Android schneidet das Symbol rund zu, die Scheibe muss in den inneren 80 % liegen */
    const s = name === 'maskable' ? 512 : name, w = name === 'maskable' ? 72 : 84;
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<style>body{margin:0;background:linear-gradient(145deg,#2f8bff,#6a3df0 55%,#ff375f)}svg{width:${w}vw;height:${w}vw;margin:${(100 - w) / 2}vw;display:block}.b-edge{fill:#111218}.b-black{fill:#24262f}.b-sisal{fill:#f4f5f9}.b-red{fill:#ff375f}.b-green{fill:#22b862}text{display:none}.dartboard>path{stroke:#111218;stroke-width:3}</style>` + root.Board.svg(true));
    await p.screenshot({ path: path.join(__dirname, `../src/icons/icon-${name}.png`) });
  }
  await b.close();
})();
