const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path');
const root = {}; new Function('self', fs.readFileSync(path.join(__dirname, '../src/board.js'), 'utf8'))(root);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage();
  for (const s of [180, 192, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<style>body{margin:0;background:radial-gradient(#1f6b52,#0a2b20)}svg{width:88vw;height:88vw;margin:6vw;display:block}.b-edge{fill:#0b0f0d}.b-black{fill:#17201c}.b-sisal{fill:#ead9b2}.b-red{fill:#d2312a}.b-green{fill:#1f8a56}text{display:none}.dartboard>path{stroke:#cfcabb;stroke-width:1.5}</style>` + root.Board.svg(true));
    await p.screenshot({ path: path.join(__dirname, `../src/icons/icon-${s}.png`) });
  }
  await b.close();
})();
