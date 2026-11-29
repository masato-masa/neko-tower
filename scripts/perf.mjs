// 性能の計測（Playwright / Edge）。自動プレイ（?debug&auto=σms）の間のフレーム間隔を測る。
//   node scripts/perf.mjs <URL> [--throttle 4] [--sec 20] [--trace out.json] [--w 375 --h 812]
// 音は鳴らさない（AudioContext をスタブにして、生成・オシレータ作成の回数だけ数える）。
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/将斗/AppData/Roaming/npm/node_modules/@playwright/cli/x.js');
const { chromium } = require('playwright-core');
const a = process.argv.slice(2);
const url = a.find((x) => x.startsWith('http')) ?? 'http://localhost:5380/neko-tower/?mute&debug&auto=0#/play/perf1';
const opt = (k, d) => (a.includes(`--${k}`) ? a[a.indexOf(`--${k}`) + 1] : d);
const throttle = Number(opt('throttle', 4));
const sec = Number(opt('sec', 20));
const trace = opt('trace', '');
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: Number(opt('w', 375)), height: Number(opt('h', 812)) }, deviceScaleFactor: 2, hasTouch: true });
await ctx.addInitScript(() => {
  window.__ev = [];
  const stub = class {
    constructor() { window.__ev.push(['AudioContext', performance.now()]); this.destination = {}; this.currentTime = 0; this.state = 'running'; this.sampleRate = 44100; }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(x) { return x; } }; }
    createOscillator() { window.__ev.push(['osc', performance.now()]); return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(x) { return x; }, start() {}, stop() {} }; }
    createBiquadFilter() { return { frequency: {}, connect(x) { return x; } }; }
    createDynamicsCompressor() { return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect(x) { return x; } }; }
    createBuffer(c, l) { window.__ev.push(['buffer', performance.now()]); return { getChannelData() { return new Float32Array(l); } }; }
    createBufferSource() { return { connect(x) { return x; }, start() {}, stop() {} }; }
    resume() { return Promise.resolve(); }
  };
  window.AudioContext = stub; window.webkitAudioContext = stub;
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([e.entryType, Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch {}
});
const css = opt('css', '');
if (css) await ctx.addInitScript((c) => { addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = c; document.head.appendChild(st); }); }, css);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await page.goto(url.replace(/#.*/, '') + '#/');
await page.waitForTimeout(800);
if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
if (trace) await b.startTracing(page, { path: trace, categories: ['devtools.timeline', 'v8', 'disabled-by-default-devtools.timeline', 'blink.user_timing'] });
await page.evaluate((u) => { location.href = u; }, url);
await page.waitForTimeout(sec * 1000);
if (trace) await b.stopTracing();
const r = await page.evaluate(() => ({ f: window.__nt?.frames ?? [], ev: window.__ev, long: window.__long, n: window.__nt?.game.n, log: window.__nt?.log ?? [], ft: window.__ft ?? [], tick: window.__nt?.game.tick }));
const f = r.f.slice(5);
const s = [...f].sort((x, y) => x - y);
const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
const worst = f.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, 5).map(([v, i]) => `${v.toFixed(0)}ms@${i}`);
console.log(`throttle ${throttle}x  frames ${f.length}  n=${r.n}  p50 ${q(0.5).toFixed(1)}  p95 ${q(0.95).toFixed(1)}  p99 ${q(0.99).toFixed(1)}  max ${s[s.length - 1].toFixed(0)}  worst: ${worst.join(' ')}`);
const big = r.ft.filter(([, d]) => d > 60);
for (const [t, d] of big) {
  const near = r.log.filter(([lt]) => lt <= t + 50 && lt > t - d - 700).map(([lt, k]) => `${k}@-${(t - lt).toFixed(0)}`);
  console.log(`  外れ値 ${d.toFixed(0)}ms (t=${t.toFixed(0)}) 直前のできごと: ${near.join(' ') || '（なし）'}`);
}
console.log('longtasks:', JSON.stringify(r.long.slice(0, 12)));
console.log('audio events:', r.ev.length, JSON.stringify(r.ev.slice(0, 3).map(([n, t]) => [n, Math.round(t)])));
await b.close();
