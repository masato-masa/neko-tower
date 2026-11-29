// ねこタワーの規則（純粋なシミュレーション）。画面・時計・音を知らない。
//
// 時間は固定刻み（TICK_HZ）。入力は「何ティック目に押したか」だけ。
// 同じ seed・同じ入力列なら、描画のフレーム落ちがあっても結果は変わらない（リプレイ可能）。
// 台の動きは「段の番号 n」と seed だけで決まる（入力に依らない）。
import { hashSeed, mulberry32 } from './rng.ts';

export const TICK_HZ = 120;
export const DT = 1 / TICK_HZ;

/** 調整値。audit（scripts/audit.ts）で測って決めた。単位はゲーム内の長さ（台の初期幅 = 300）。 */
export const P = {
  W0: 300, // 最初の台の幅（これ以上には戻らない）
  H: 40, // 台の厚み（見た目のみ）
  A: 250, // 台が往復する半幅（下の段の中心から ±A）
  TOL: 6, // ぴたっ判定: |ずれ| <= TOL（RAMP_N 段以降の値）
  TOL0: 12, // 1 段目のぴたっ判定の幅（序盤だけ広め。段数でなめらかに TOL へ）
  TOL_N: 10, // TOL0 → TOL に落ち着く段数
  V_MIN: 340, // 1 段目の速さ（長さ/秒）
  V_MAX: 900, // 頭打ちの速さ
  RAMP_N: 50, // この段数でなめらかに頭打ち
  MUL: 0.07, // 段ごとの速さのばらつき（±）
  GROW: 3, // ぴたっで戻る幅（1 回目）
  GROW_STEP: 1, // 連続するたびに増える幅
  GROW_MAX: 8,
  MIN_W: 1, // これ未満の幅になったら終わり
};

export interface Top {
  c: number; // 中心
  w: number; // 幅
}

export type Judge =
  | { kind: 'perfect'; c: number; w: number; d: number }
  | { kind: 'cut'; c: number; w: number; d: number; cutL: number; cutR: number }
  | { kind: 'miss'; d: number };

/**
 * 落とした台（中心 x・幅 w）を下の段 top に重ねたときの結果。純粋関数。
 * ぴたっ: |x - top.c| <= TOL。中心を下の段に合わせ、幅が grow だけ戻る（W0 まで）。
 * それ以外: 重なった部分だけ残る。切り落とし幅の合計 = w - 残った幅（保存則）。
 */
export function judge(top: Top, x: number, w: number, grow: number, tol = P.TOL): Judge {
  const d = x - top.c;
  if (Math.abs(d) <= tol) return { kind: 'perfect', c: top.c, w: Math.min(P.W0, w + grow), d };
  const lo = Math.max(x - w / 2, top.c - top.w / 2);
  const hi = Math.min(x + w / 2, top.c + top.w / 2);
  const ow = hi - lo;
  if (ow < P.MIN_W) return { kind: 'miss', d };
  const cutL = Math.max(0, lo - (x - w / 2)); // 左に出た分
  const cutR = Math.max(0, x + w / 2 - hi); // 右に出た分
  return { kind: 'cut', c: (lo + hi) / 2, w: ow, d, cutL, cutR };
}

export const growFor = (combo: number): number => Math.min(P.GROW_MAX, P.GROW + P.GROW_STEP * (combo - 1));

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** n 段目（0 起点）を落とすときのぴたっ判定の幅。序盤は広く、TOL_N 段でなめらかに TOL へ。 */
export const tolFor = (n: number): number => P.TOL + (P.TOL0 - P.TOL) * (1 - smooth(Math.min(1, n / P.TOL_N)));

/** n 段目（0 起点: 1 枚目に載せる台が 0）の動き。seed と n だけで決まる。 */
export function motion(seed: number, n: number): { v: number; side: 1 | -1 } {
  const r = mulberry32((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
  const a = r();
  const b = r();
  const base = P.V_MIN + (P.V_MAX - P.V_MIN) * smooth(Math.min(1, n / P.RAMP_N));
  return { v: base * (1 + P.MUL * (2 * a - 1)), side: b < 0.5 ? -1 : 1 };
}

/** 三角波。distance = 進んだ道のり。-A から始まり +A まで往復（周期 4A）。 */
export function tri(distance: number): number {
  const p = distance % (4 * P.A);
  return p < 2 * P.A ? p - P.A : 3 * P.A - p;
}

/** 下の段の中心から見た、動く台の位置（k = 出てからのティック数）。 */
export const offsetAt = (v: number, side: 1 | -1, k: number): number => side * tri(v * k * DT);

export interface DropInfo {
  n: number; // 落とした後の段数
  j: Judge;
  x: number; // 落とした位置
  w: number; // 落とした台の幅
  combo: number; // この時点の連続ぴたっ（0 = 途切れた）
  topBefore: Top;
  tick: number;
}

export class Game {
  readonly seed: number;
  tick = 0; // 経過ティック
  n = 0; // 積んだ段数 = スコア
  top: Top = { c: 0, w: P.W0 };
  curW = P.W0; // 動く台の幅
  spawn = 0; // 動く台が出たティック
  v: number;
  side: 1 | -1;
  combo = 0;
  maxCombo = 0;
  perfects = 0;
  over = false;
  /** 積んだ台（描画用）。n 段目の中心・幅。[0] は土台。 */
  tower: Top[] = [{ c: 0, w: P.W0 }];

  constructor(seed: string | number) {
    this.seed = typeof seed === 'string' ? hashSeed(seed) : seed >>> 0;
    const m = motion(this.seed, 0);
    this.v = m.v;
    this.side = m.side;
  }

  /** 動く台の中心（絶対位置）。 */
  x(): number {
    return this.top.c + offsetAt(this.v, this.side, this.tick - this.spawn);
  }

  step(): void {
    if (!this.over) this.tick++;
  }

  /** 落とす。tick は変えない（呼ぶ前に step で時刻を進めておく）。 */
  drop(): DropInfo | null {
    if (this.over) return null;
    const x = this.x();
    const w = this.curW;
    const topBefore = this.top;
    const j = judge(topBefore, x, w, growFor(this.combo + 1), tolFor(this.n));
    if (j.kind === 'miss') {
      this.over = true;
      this.combo = 0;
      return { n: this.n, j, x, w, combo: 0, topBefore, tick: this.tick };
    }
    if (j.kind === 'perfect') {
      this.combo++;
      this.perfects++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    } else this.combo = 0;
    this.n++;
    this.top = { c: j.c, w: j.w };
    this.tower.push(this.top);
    this.curW = j.w;
    const m = motion(this.seed, this.n);
    this.v = m.v;
    this.side = m.side;
    this.spawn = this.tick;
    return { n: this.n, j, x, w, combo: this.combo, topBefore, tick: this.tick };
  }
}

/** 動く台が下の段の真上に最も近づく、出てからのティック（最初の通過）。理想プレイヤーと自動プレイが使う。 */
export function idealTick(v: number, side: 1 | -1): number {
  let prev = offsetAt(v, side, 0);
  for (let k = 1; k < 20000; k++) {
    const cur = offsetAt(v, side, k);
    if (prev === 0) return k - 1;
    if (Math.sign(prev) !== Math.sign(cur)) return Math.abs(prev) <= Math.abs(cur) ? k - 1 : k;
    prev = cur;
  }
  return 0;
}

/** 入力列（drop を押したティック）からの再現。結果の要約を返す。 */
export function replay(seed: string | number, taps: readonly number[], maxTicks = 1e7): { n: number; over: boolean; tick: number; perfects: number; maxCombo: number; top: Top } {
  const g = new Game(seed);
  let i = 0;
  while (!g.over && g.tick < maxTicks && i < taps.length) {
    while (g.tick < taps[i]!) g.step();
    g.drop();
    i++;
  }
  return { n: g.n, over: g.over, tick: g.tick, perfects: g.perfects, maxCombo: g.maxCombo, top: g.top };
}

/** 時計: 実時間（ms）を固定刻みに変えて Game を進める。タップ時にも先に追いつかせるので、遅延が入らない。 */
export class Clock {
  readonly g: Game;
  private acc = 0;
  private last = 0;
  running = false;
  taps: number[] = [];
  /** 1 回の追いつきで進める上限（バックグラウンド復帰などで止まらないように）。 */
  static readonly MAX_CATCHUP = 0.25;

  constructor(g: Game) {
    this.g = g;
  }

  /** 直前に追いついた時刻から、次のティック境界までの残り ms と、そこから数えて tick 番目までの ms（自動プレイ・デバッグ用）。 */
  msAt(tick: number): number {
    return this.last + ((tick - this.g.tick) * DT - this.acc) * 1000;
  }

  start(nowMs: number): void {
    this.running = true;
    this.last = nowMs;
    this.acc = 0;
  }
  /** 止めていた間の時間は進めない。 */
  resume(nowMs: number): void {
    this.last = nowMs;
  }

  advance(nowMs: number): void {
    if (!this.running || nowMs <= this.last) return; // 入力のイベント時刻が少し過去でも時計は戻さない
    const dt = Math.min(Clock.MAX_CATCHUP, (nowMs - this.last) / 1000);
    this.last = nowMs;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.g.step();
    }
  }

  /** nowMs に追いついてから落とす。 */
  tap(nowMs: number): DropInfo | null {
    this.advance(nowMs);
    // 次のティックのほうが近ければ、そちらで判定する（床でなく四捨五入。誤差は最大でも半ティック）
    if (this.running && !this.g.over && this.acc >= DT / 2) {
      this.g.step();
      this.acc -= DT;
    }
    const t = this.g.tick;
    const r = this.g.drop();
    if (r) this.taps.push(t);
    return r;
  }

  /** 動く台の表示用の補間位置（刻みの間を滑らかに）。 */
  xSmooth(): number {
    const k = this.g.tick - this.g.spawn + this.acc / DT;
    return this.g.top.c + offsetAt(this.g.v, this.g.side, k);
  }
}
