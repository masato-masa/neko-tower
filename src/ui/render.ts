// Canvas 2D の描画。絵はすべてコード製（画像ファイルなし）。
// 世界座標は「台の幅 300・厚み 40」の単位。y は下向き、n 段目の台の中心は y = -n * H。
import { P } from '../core/stack.ts';
import type { Top } from '../core/stack.ts';

export const VIEW_W = 880; // 画面に入る世界の幅。動く台の端（中心から 250+150=400）の外に 40 の余白を持たせる

// ---------------------------------------------------------------- ねこ
interface CatLook {
  body: string;
  shade: string;
  patch?: string;
  patch2?: string;
  stripe?: boolean;
}
const CATS: CatLook[] = [
  { body: '#fffaf2', shade: '#eadfd2' }, // しろ
  { body: '#f4a95c', shade: '#dc8c3e', stripe: true }, // みかん
  { body: '#aab3c0', shade: '#8d97a5' }, // はいいろ
  { body: '#4b4452', shade: '#383240' }, // くろ
  { body: '#fffaf2', shade: '#eadfd2', patch: '#f0a45a', patch2: '#4b4452' }, // みけ
  { body: '#d9b48a', shade: '#bf9a70', stripe: true }, // ちゃとら
];
export const catCount = CATS.length;
export type Mood = 'normal' | 'happy' | 'worry';

/** (x, y) は足もと中央。size = ねこの高さ。 */
export function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, variant: number, mood: Mood, blink: boolean, flip = false): void {
  const L = CATS[((variant % CATS.length) + CATS.length) % CATS.length]!;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -size : size, size);
  const ell = (cx: number, cy: number, rx: number, ry: number, fill: string): void => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // しっぽ
  ctx.beginPath();
  ctx.moveTo(0.3, -0.12);
  ctx.bezierCurveTo(0.62, -0.1, 0.62, -0.5, 0.46, -0.52);
  ctx.lineWidth = 0.14;
  ctx.lineCap = 'round';
  ctx.strokeStyle = L.shade;
  ctx.stroke();
  // からだ
  ell(0, -0.27, 0.36, 0.27, L.body);
  ell(0, -0.12, 0.36, 0.12, L.shade);
  ell(0, -0.3, 0.33, 0.25, L.body);
  // 前あし
  ell(-0.13, -0.07, 0.085, 0.07, L.body);
  ell(0.13, -0.07, 0.085, 0.07, L.body);
  // 耳
  const ear = (sx: number): void => {
    ctx.beginPath();
    ctx.moveTo(sx * 0.33, -0.66);
    ctx.lineTo(sx * 0.3, -1.0);
    ctx.lineTo(sx * 0.07, -0.88);
    ctx.closePath();
    ctx.fillStyle = L.shade;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx * 0.27, -0.7);
    ctx.lineTo(sx * 0.26, -0.9);
    ctx.lineTo(sx * 0.13, -0.84);
    ctx.closePath();
    ctx.fillStyle = '#f6b9c0';
    ctx.fill();
  };
  ear(-1);
  ear(1);
  // あたま
  ell(0, -0.62, 0.37, 0.3, L.body);
  if (L.patch) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -0.62, 0.37, 0.3, 0, 0, Math.PI * 2);
    ctx.clip();
    ell(-0.26, -0.78, 0.2, 0.16, L.patch);
    ell(0.27, -0.7, 0.16, 0.14, L.patch2!);
    ctx.restore();
    ell(0.18, -0.3, 0.12, 0.09, L.patch);
  }
  if (L.stripe) {
    ctx.strokeStyle = L.shade;
    ctx.lineWidth = 0.035;
    for (const dx of [-0.08, 0, 0.08]) {
      ctx.beginPath();
      ctx.moveTo(dx, -0.9);
      ctx.lineTo(dx * 0.7, -0.8);
      ctx.stroke();
    }
  }
  // 顔
  const dark = L.body === '#4b4452' ? '#fff8f0' : '#3b2f33';
  ctx.strokeStyle = dark;
  ctx.fillStyle = dark;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.04;
  for (const sx of [-1, 1]) {
    const ex = sx * 0.16;
    if (mood === 'happy' || blink) {
      ctx.beginPath();
      if (mood === 'happy') ctx.arc(ex, -0.6, 0.06, Math.PI * 1.1, Math.PI * 1.9);
      else {
        ctx.moveTo(ex - 0.055, -0.62);
        ctx.lineTo(ex + 0.055, -0.62);
      }
      ctx.stroke();
    } else if (mood === 'worry') {
      ell(ex, -0.62, 0.065, 0.085, '#fff');
      ell(ex, -0.61, 0.035, 0.05, dark);
    } else ell(ex, -0.62, 0.045, 0.06, dark);
  }
  // はな・くち
  ctx.beginPath();
  ctx.moveTo(-0.03, -0.55);
  ctx.lineTo(0.03, -0.55);
  ctx.lineTo(0, -0.51);
  ctx.closePath();
  ctx.fillStyle = '#e88b9a';
  ctx.fill();
  ctx.beginPath();
  if (mood === 'worry') {
    ctx.moveTo(-0.05, -0.43);
    ctx.quadraticCurveTo(0, -0.47, 0.05, -0.43);
  } else {
    ctx.moveTo(-0.07, -0.47);
    ctx.quadraticCurveTo(-0.035, -0.42, 0, -0.5);
    ctx.quadraticCurveTo(0.035, -0.42, 0.07, -0.47);
  }
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.025;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- 台
const hue = (n: number): number => (n * 29 + 12) % 360;
export const blockColor = (n: number, l = 76): string => `hsl(${hue(n)} 62% ${l}%)`;

/** 台。(cx, cy) は中心、w 幅、h 厚み。 */
export function drawBlock(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, n: number, flash = 0, scaleY = 1): void {
  if (w <= 0) return;
  const hh = h * scaleY;
  const x = cx - w / 2;
  const y = cy + h / 2 - hh; // 底は動かさず、上が縮む／伸びる
  const r = Math.min(10, w / 2, hh / 2);
  const g = ctx.createLinearGradient(0, y, 0, y + hh);
  g.addColorStop(0, `hsl(${hue(n)} 70% ${Math.min(94, 84 + flash * 10)}%)`);
  g.addColorStop(0.18, blockColor(n, 78 + flash * 12));
  g.addColorStop(1, blockColor(n, 62));
  ctx.beginPath();
  ctx.roundRect(x, y, w, hh, r);
  ctx.fillStyle = g;
  ctx.fill();
  // 下の影の帯
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgb(80 40 60 / 0.10)';
  ctx.fillRect(x, y + hh * 0.78, w, hh * 0.22);
  ctx.restore();
  if (flash > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, hh, r);
    ctx.fillStyle = `rgb(255 255 255 / ${0.5 * flash})`;
    ctx.fill();
  }
}

// ---------------------------------------------------------------- 背景（空 → 宇宙）
const KEYS: { t: number; top: [number, number, number]; bot: [number, number, number] }[] = [
  { t: 0, top: [207, 232, 247], bot: [253, 243, 231] },
  { t: 0.3, top: [166, 190, 238], bot: [246, 214, 232] },
  { t: 0.62, top: [58, 63, 143], bot: [142, 111, 196] },
  { t: 1, top: [11, 16, 48], bot: [43, 39, 102] },
];
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
function sky(t: number): { top: string; bot: string } {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1]!.t) i++;
  const a = KEYS[i]!;
  const b = KEYS[i + 1]!;
  const k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  const c = (p: [number, number, number], q: [number, number, number]): string => `rgb(${Math.round(mix(p[0], q[0], k))} ${Math.round(mix(p[1], q[1], k))} ${Math.round(mix(p[2], q[2], k))})`;
  return { top: c(a.top, b.top), bot: c(a.bot, b.bot) };
}

const STARS = Array.from({ length: 70 }, (_, i) => {
  // 見た目だけの固定配置（ゲームの結果には関与しない）
  const h = Math.imul(i + 1, 0x9e3779b1) >>> 0;
  return { x: (h & 1023) / 1023, y: ((h >>> 10) & 1023) / 1023, r: 0.6 + (((h >>> 20) & 7) / 7) * 1.4, p: ((h >>> 23) & 255) / 255 };
});
const CLOUDS = [
  { x: 0.15, y: 0.18, s: 1.0 },
  { x: 0.78, y: 0.3, s: 0.8 },
  { x: 0.45, y: 0.55, s: 1.2 },
  { x: 0.9, y: 0.75, s: 0.9 },
];

/** 世界の高さ 0.. を 0..1 の空の進み具合に。 */
export const skyT = (heightN: number): number => Math.min(1, heightN / 60);

export function drawSky(ctx: CanvasRenderingContext2D, W: number, Hh: number, t: number, scrollPx: number, time: number): void {
  const s = sky(t);
  const g = ctx.createLinearGradient(0, 0, 0, Hh);
  g.addColorStop(0, s.top);
  g.addColorStop(1, s.bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, Hh);
  const starA = Math.min(1, Math.max(0, (t - 0.42) / 0.3));
  if (starA > 0) {
    for (const st of STARS) {
      const y = (((st.y * Hh + scrollPx * 0.06) % Hh) + Hh) % Hh;
      const tw = 0.65 + 0.35 * Math.sin(time * 1.6 + st.p * 20);
      ctx.fillStyle = `rgb(255 250 235 / ${starA * tw})`;
      ctx.beginPath();
      ctx.arc(st.x * W, y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const cloudA = Math.max(0, 1 - t / 0.5);
  if (cloudA > 0) {
    ctx.fillStyle = `rgb(255 255 255 / ${0.7 * cloudA})`;
    for (const c of CLOUDS) {
      const y = (((c.y * Hh + scrollPx * 0.25) % (Hh + 80)) + Hh + 80) % (Hh + 80) - 40;
      const x = ((c.x * W + time * 6 * c.s) % (W + 120)) - 60;
      const r = 16 * c.s * (W / 400);
      ctx.beginPath();
      ctx.moveTo(x + r * 2.2, y);
      ctx.ellipse(x, y, r * 2.2, r, 0, 0, Math.PI * 2);
      ctx.moveTo(x - r * 1.1 + r * 1.3, y + r * 0.2);
      ctx.ellipse(x - r * 1.1, y + r * 0.2, r * 1.3, r * 0.8, 0, 0, Math.PI * 2);
      ctx.moveTo(x + r * 1.2 + r * 1.4, y + r * 0.25);
      ctx.ellipse(x + r * 1.2, y + r * 0.25, r * 1.4, r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------- 効果
interface Debris {
  x: number;
  y: number;
  w: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  age: number;
  n: number;
  cat?: number;
}
interface Ripple {
  x: number;
  y: number;
  w: number;
  age: number;
  strength: number;
}
interface Floater {
  x: number;
  y: number;
  text: string;
  age: number;
  big: boolean;
}

export interface Scene {
  tower: readonly Top[];
  n: number;
  moving: { x: number; w: number } | null; // 動く台（なければ描かない）
  over: boolean;
  catSeed: number; // ねこの種類を決める値（見た目のみ）
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private cw = 0;
  private ch = 0;
  private camY = 0;
  private camV = 0;
  private camX = 0;
  private time = 0;
  private spring = { y: 0, v: 0 };
  private fall = 1; // 落とした台が落ちてくる演出（1 → 0）
  private flash = 0;
  private happyUntil = 0;
  private debris: Debris[] = [];
  private ripples: Ripple[] = [];
  private floaters: Floater[] = [];
  private lastT = 0;
  private lastN = -1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    const w = Math.round(this.cw * this.dpr);
    const h = Math.round(this.ch * this.dpr);
    // 同じ寸法なら触らない（代入するだけで内容が消え、GPU 側の確保もやり直しになる）
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  /** 世界 → 画面の倍率。広い画面では盤が大きくなりすぎないよう幅を頭打ちにする。 */
  private k(): number {
    return Math.min(this.cw, 640) / VIEW_W;
  }
  /** 世界の x → 画面の x（CSS ピクセル）。端の見切れの計測（?debug）で使う。 */
  screenX(x: number): number {
    return this.cw / 2 + (x - this.camX) * this.k();
  }
  get viewWidth(): number {
    return this.cw;
  }
  private anchorY(): number {
    return this.ch * 0.64;
  }

  // ---- 落としたとき（演出のきっかけ）
  onPerfect(x: number, w: number, n: number, combo: number, intro = false): void {
    this.kick(1);
    this.flash = 1;
    this.happyUntil = this.time + 1.4;
    this.ripples.push({ x, y: -n * P.H, w, age: 0, strength: Math.min(1, 0.55 + combo * 0.15) });
    if (combo >= 3) this.ripples.push({ x, y: -n * P.H, w: w * 0.8, age: -0.12, strength: 0.8 });
    // 文字は 2 回続けたときの「×2」から。1 回目は波紋と音で分かる（最初の 1 回だけ「ぴたっ!」で名前を覚えてもらう）
    if (combo >= 2) this.floaters.push({ x, y: -n * P.H - P.H, text: `×${combo}`, age: 0, big: true });
    else if (intro) this.floaters.push({ x, y: -n * P.H - P.H, text: 'ぴたっ!', age: 0, big: false });
  }
  onCut(topC: number, topW: number, w: number, x: number, cutL: number, cutR: number, n: number): void {
    this.kick(0.75);
    const y = -n * P.H;
    const left = x - w / 2;
    const right = x + w / 2;
    if (cutL > 0) this.debris.push({ x: left + cutL / 2, y, w: cutL, vx: -150 - 120 * (cutL / w), vy: -130, rot: 0, vr: -(1.2 + 1.6 * (cutL / w)), age: 0, n });
    if (cutR > 0) this.debris.push({ x: right - cutR / 2, y, w: cutR, vx: 150 + 120 * (cutR / w), vy: -130, rot: 0, vr: 1.2 + 1.6 * (cutR / w), age: 0, n });
    void topC;
    void topW;
  }
  onMiss(x: number, w: number, n: number, d: number, cat: number): void {
    this.debris.push({ x, y: -(n + 1) * P.H, w, vx: Math.sign(d || 1) * 90, vy: -40, rot: 0, vr: Math.sign(d || 1) * 1.8, age: 0, n: n + 1, cat });
  }
  private kick(amp: number): void {
    this.spring.y = amp;
    this.spring.v = 0;
    this.fall = 1;
  }
  reset(): void {
    this.time = 0;
    this.lastT = 0;
    this.debris = [];
    this.ripples = [];
    this.floaters = [];
    this.spring = { y: 0, v: 0 };
    this.fall = 0;
    this.flash = 0;
    this.lastN = -1;
    this.camY = 0;
    this.camV = 0;
    this.camX = 0;
  }

  draw(sc: Scene, nowMs: number): void {
    const dt = Math.min(0.05, this.lastT ? (nowMs - this.lastT) / 1000 : 0.016);
    this.lastT = nowMs;
    this.time += dt;
    const { ctx, cw, ch } = this;
    const k = this.k();
    // ---- 時間のある状態（見た目だけ）
    const sp = this.spring;
    // バネ（過減衰ぎみにならない欠減衰）。y'' = -k y - c y'
    const sub = 2;
    for (let i = 0; i < sub; i++) {
      const a = -520 * sp.y - 17 * sp.v;
      sp.v += (a * dt) / sub;
      sp.y += (sp.v * dt) / sub;
    }
    this.fall = Math.max(0, this.fall - dt / 0.1);
    this.flash = Math.max(0, this.flash - dt * 3.2);
    // カメラ
    const targetY = -sc.n * P.H;
    const top = sc.tower[sc.tower.length - 1]!;
    if (this.lastN < 0) {
      this.camY = targetY;
      this.camX = top.c;
    }
    this.lastN = sc.n;
    // 臨界減衰のバネ: 動き出しがなめらかで、行きすぎない（指数の近づき方は動き出しが急で、積むたびにカクッと見える）
    const W = 11;
    for (let i = 0; i < 2; i++) {
      this.camV += (W * W * (targetY - this.camY) - 2 * W * this.camV) * (dt / 2);
      this.camY += this.camV * (dt / 2);
    }
    this.camX += (top.c - this.camX) * (1 - Math.exp(-dt * 7));

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const t = skyT(-this.camY / P.H);
    drawSky(ctx, cw, ch, t, -this.camY * k, this.time);

    // 世界座標へ
    const ox = cw / 2 - this.camX * k;
    const oy = this.anchorY() - this.camY * k;
    ctx.setTransform(this.dpr * k, 0, 0, this.dpr * k, this.dpr * ox, this.dpr * oy);

    // 地面（最初だけ見える）
    const groundY = P.H / 2;
    if (oy + groundY * k < ch + 400) {
      ctx.fillStyle = '#b9dca0';
      ctx.beginPath();
      ctx.ellipse(0, groundY + 420, 900, 440, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a3cf88';
      ctx.fillRect(this.camX - 600, groundY + 60, 1200, 700);
      ctx.fillStyle = '#b9dca0';
      ctx.fillRect(this.camX - 600, groundY, 1200, 60);
    }

    const topIdx = sc.tower.length - 1;
    // 目印の細い光（下の段の両端から上へ）
    const topY = -topIdx * P.H;
    if (sc.moving && !sc.over) {
      const pulse = 0.75 + 0.25 * Math.sin(this.time * 4);
      for (const ex of [top.c - top.w / 2, top.c + top.w / 2]) {
        const g = ctx.createLinearGradient(0, topY - P.H / 2, 0, topY - P.H / 2 - 420);
        g.addColorStop(0, `rgb(255 255 255 / ${0.9 * pulse})`);
        g.addColorStop(1, 'rgb(255 255 255 / 0)');
        ctx.fillStyle = g;
        ctx.fillRect(ex - 1.6, topY - P.H / 2 - 420, 3.2, 420);
      }
    }

    // 積んだ台
    const from = Math.max(0, topIdx - 14);
    for (let i = from; i <= topIdx; i++) {
      const b = sc.tower[i]!;
      const isTop = i === topIdx && i > 0;
      let dy = 0;
      let sy = 1;
      if (isTop) {
        dy = -this.fall * this.fall * P.H * 1.1;
        sy = 1 - 0.3 * sp.y;
        if (this.fall > 0) sy = 1;
      }
      if (i === 0) {
        // 土台は地面にめりこむ厚みを足す
        drawBlock(ctx, b.c, -i * P.H + P.H * 0.4, b.w, P.H * 1.8, 0);
      } else drawBlock(ctx, b.c, -i * P.H + dy, b.w, P.H, i, isTop ? this.flash : 0, sy);
    }

    // 動く台
    if (sc.moving) {
      const my = -(topIdx + 1) * P.H;
      drawBlock(ctx, sc.moving.x, my, sc.moving.w, P.H, topIdx + 1);
      if (!sc.over) {
        const size = Math.min(78, Math.max(40, sc.moving.w * 1.05));
        const blink = Math.sin(this.time * 1.3) > 0.985 || Math.sin(this.time * 1.3 + 2.1) > 0.992;
        drawCat(ctx, sc.moving.x, my - P.H / 2 + 2, size, sc.catSeed + topIdx + 1, this.time < this.happyUntil ? 'happy' : 'normal', blink, (topIdx + 1) % 2 === 0);
      }
    }

    // 切り落とし
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]!;
      d.age += dt;
      d.vy += 2000 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vr * dt;
      const a = Math.max(0, 1 - Math.max(0, d.age - 0.25) / 0.7);
      if (a <= 0) {
        this.debris.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      drawBlock(ctx, 0, 0, d.w, P.H, d.n);
      if (d.cat !== undefined) drawCat(ctx, 0, -P.H / 2 + 2, 60, d.cat, 'worry', false);
      ctx.restore();
    }

    // 波紋
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]!;
      r.age += dt;
      if (r.age < 0) continue;
      const u = r.age / 0.55;
      if (u >= 1) {
        this.ripples.splice(i, 1);
        continue;
      }
      const e = 1 - (1 - u) * (1 - u);
      ctx.strokeStyle = `rgb(255 244 200 / ${(1 - u) * r.strength})`;
      ctx.lineWidth = 6 * (1 - u) + 1.5;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y - P.H / 2 + 4, r.w / 2 + 14 + 120 * e, 8 + 38 * e, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 文字
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i]!;
      fl.age += dt;
      const u = fl.age / 0.9;
      if (u >= 1) {
        this.floaters.splice(i, 1);
        continue;
      }
      const pop = u < 0.15 ? 0.6 + (u / 0.15) * 0.55 : 1.15 - 0.15 * Math.min(1, (u - 0.15) / 0.15);
      ctx.save();
      ctx.translate(fl.x, fl.y - 50 * u - 60);
      ctx.scale(pop, pop);
      ctx.globalAlpha = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1;
      ctx.font = `800 ${fl.big ? 46 : 38}px system-ui, "Hiragino Sans", "Yu Gothic", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgb(255 255 255 / 0.95)';
      ctx.strokeText(fl.text, 0, 0);
      ctx.fillStyle = fl.big ? '#e0663f' : '#c9893a';
      ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// ---------------------------------------------------------------- ホームの絵（小さな Canvas）
export function drawHero(canvas: HTMLCanvasElement, timeSec: number): void {
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 220;
  const cssH = canvas.clientHeight || 220;
  if (canvas.width !== Math.round(cssW * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = (cssW / 440) * dpr;
  ctx.setTransform(k, 0, 0, k, (cssW / 2) * dpr, cssH * 0.9 * dpr);
  const rows: [number, number][] = [
    [0, 250],
    [-22, 236],
    [14, 216],
    [-8, 190],
  ];
  rows.forEach(([cx, w], i) => {
    const y = -i * P.H * 1.02;
    drawBlock(ctx, cx, y, w, P.H, i + 3);
  });
  // 動いている台（ふわふわ往復）
  const mx = Math.sin(timeSec * 1.7) * 90;
  const my = -4 * P.H * 1.02 - 6 * Math.max(0, Math.sin(timeSec * 3.4)) * 0;
  drawBlock(ctx, mx, my, 170, P.H, 7);
  drawCat(ctx, mx, my - P.H / 2 + 2, 96, 1, Math.sin(timeSec * 1.7) > 0.95 ? 'happy' : 'normal', false);
}

// ---------------------------------------------------------------- ウォームアップ
let warmCanvas: HTMLCanvasElement | null = null;
let warming: { c: HTMLCanvasElement; alive: boolean } | null = null;

/** ゲーム画面の Canvas。ウォームアップ済みのものがあればそれを使う（同じ寸法で作り直すと GPU 側の確保がまた初回になる）。 */
export function takeStage(): HTMLCanvasElement {
  if (warming) {
    // まだ温め中なら中断して新しく作る（温め中のものを画面に出すと途中の絵が見える）
    warming.alive = false;
    warming.c.remove();
    warming = null;
  }
  const c = warmCanvas ?? document.createElement('canvas');
  warmCanvas = null;
  c.className = 'stage';
  c.removeAttribute('style');
  c.setAttribute('aria-label', 'ねこタワー');
  return c;
}

/** ゲーム画面を出るとき、Canvas を次のゲームのために返す。 */
export function releaseStage(c: HTMLCanvasElement): void {
  warmCanvas = c;
}

/**
 * 最初のプレイで出る「初回だけ重い」処理を、ホームにいるうちに済ませる。
 * 実測（Edge・CPU 4 倍遅）で、最初の切り落としの 0.35 秒後に GPU タスク 100ms、ゲーム開始に 172ms の外れ値が出ていた
 * （GPU 側の描画パス・半透明や回転の初回準備）。本番と同じ画面いっぱいの Canvas に、効果が出てから消えるまでを
 * 1 秒ぶん実際に描いておき、ゲーム画面がその Canvas をそのまま使う。
 * 1 回の描画で済ませると、あとの描画が前の描画を塗りつぶして命令ごと捨てられるので、フレームごとに分けて描く。
 */
export function warmUp(): void {
  try {
    const c = document.createElement('canvas');
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.appendChild(c);
    const me = { c, alive: true };
    warming = me;
    const r = new Renderer(c);
    const tower: Top[] = [
      { c: 0, w: P.W0 },
      { c: 10, w: 260 },
    ];
    const sc: Scene = { tower, n: 1, moving: { x: 40, w: 260 }, over: false, catSeed: 0 };
    let i = 0;
    const step = (): void => {
      if (!me.alive) return;
      if (i === 0) {
        r.onPerfect(10, 260, 1, 3);
        r.onCut(0, 300, 260, 40, 20, 0, 1);
        r.onMiss(40, 260, 1, 1, 1);
      }
      r.draw({ ...sc, over: i >= 60 }, i * 16.7);
      if (++i < 66) requestAnimationFrame(step);
      else {
        r.reset();
        c.remove();
        c.style.cssText = '';
        warmCanvas = c;
        warming = null;
      }
    };
    requestAnimationFrame(step);
  } catch {
    /* 見た目だけの最適化なので失敗しても無視 */
  }
}
