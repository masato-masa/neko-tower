// 画面端の余白の計測（Playwright / Edge）。自動プレイ中の毎フレーム、動く台とねこが画面の端からどれだけ内側にあるかを測る。
//   node scripts/edge.mjs [--w 320 --h 568] [--runs 6] [--sec 10] [--base http://localhost:5380/neko-tower/]
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/将斗/AppData/Roaming/npm/node_modules/@playwright/cli/x.js');
const { chromium } = require('playwright-core');
const a = process.argv.slice(2);
const opt = (k, d) => (a.includes(`--${k}`) ? a[a.indexOf(`--${k}`) + 1] : d);
const W = Number(opt('w', 320)), H = Number(opt('h', 568)), runs = Number(opt('runs', 6)), sec = Number(opt('sec', 10));
const base = opt('base', 'http://localhost:5380/neko-tower/');
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true });
const page = await ctx.newPage();
const worst = { platL: 1e9, platR: 1e9, catL: 1e9, catR: 1e9 };
let minW = 1e9;
for (let i = 0; i < runs; i++) {
  const sig = [0, 30, 45, 60, 25, 0][i % 6];
  await page.goto(`${base}?mute&debug&auto=${sig}#/play/e${i}`);
  await page.evaluate(() => {
    window.__edge = { platL: 1e9, platR: 1e9, catL: 1e9, catR: 1e9, minW: 1e9 };
    const f = () => {
      const nt = window.__nt;
      if (nt && nt.state === 'play' && !nt.game.over) {
        const g = nt.game, r = nt.renderer;
        const x = nt.clock.xSmooth(), w = g.curW;
        const size = Math.min(78, Math.max(40, w * 1.05));
        const k = r.screenX(1) - r.screenX(0);
        const e = window.__edge;
        e.platL = Math.min(e.platL, r.screenX(x - w / 2));
        e.platR = Math.min(e.platR, r.viewWidth - r.screenX(x + w / 2));
        e.catL = Math.min(e.catL, r.screenX(x) - 0.62 * size * k);
        e.catR = Math.min(e.catR, r.viewWidth - (r.screenX(x) + 0.62 * size * k));
        e.minW = Math.min(e.minW, w);
      }
      requestAnimationFrame(f);
    };
    f();
  });
  await page.waitForTimeout(sec * 1000);
  const e = await page.evaluate(() => window.__edge);
  for (const k of Object.keys(worst)) worst[k] = Math.min(worst[k], e[k]);
  minW = Math.min(minW, e.minW);
}
const f = (v) => v.toFixed(1);
console.log(`${W}x${H}  最小の余白(px): 台の左 ${f(worst.platL)} / 台の右 ${f(worst.platR)} / ねこ(しっぽ込み)の左 ${f(worst.catL)} / 右 ${f(worst.catR)}  最小の台幅 ${f(minW)}`);
await b.close();
