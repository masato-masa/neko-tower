// audit と調整で使う「プレイヤーのモデル」。
//   理想: 台が下の段の真上を通るティックに、ぴったり押す。
//   人間風: 理想のタイミングに、正規分布のばらつき（σ ms）を足して押す。
import { DT, Game, TICK_HZ, idealTick, replay } from '../src/core/stack.ts';
import { hashSeed, mulberry32 } from '../src/core/rng.ts';

export const idealK = idealTick;

function gauss(r: () => number): number {
  const u = Math.max(1e-12, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export interface Play {
  n: number;
  perfects: number;
  maxCombo: number;
  taps: number[];
  over: boolean;
}

/** sigmaMs = 0 で理想。cap 段で打ち切る。 */
export function play(seed: string, sigmaMs: number, noiseSeed: string, cap = 300): Play {
  const g = new Game(seed);
  const r = mulberry32(hashSeed(noiseSeed));
  const taps: number[] = [];
  while (!g.over && g.n < cap) {
    const k = idealK(g.v, g.side);
    const jitter = sigmaMs === 0 ? 0 : Math.round((gauss(r) * sigmaMs * TICK_HZ) / 1000);
    const press = Math.max(0, k + jitter);
    while (g.tick - g.spawn < press) g.step();
    g.drop();
    taps.push(g.over ? g.tick : g.tick);
  }
  return { n: g.n, perfects: g.perfects, maxCombo: g.maxCombo, taps, over: g.over };
}

export const quantile = (xs: number[], q: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
};

export { DT, replay };
