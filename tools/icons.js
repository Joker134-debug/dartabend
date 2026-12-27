const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path');
const root = {}; new Function('self', fs.readFileSync(path.join(__dirname, '../src/board.js'), 'utf8'))(root);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage();
  for (const s of [180, 192, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<style>body{margin:0;background:linear-gradient(145deg,#2f8bff,#6a3df0 55%,#ff375f)}svg{width:84vw;height:84vw;margin:8vw;display:block}.b-edge{fill:#111218}.b-black{fill:#24262f}.b-sisal{fill:#f4f5f9}.b-red{fill:#ff375f}.b-green{fill:#22b862}text{display:none}.dartboard>path{stroke:#111218;stroke-width:3}</style>` + root.Board.svg(true));
    await p.screenshot({ path: path.join(__dirname, `../src/icons/icon-${s}.png`) });
  }
  await b.close();
})();
