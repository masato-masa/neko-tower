// 常設の監査。`npm test`。調整値（src/core/stack.ts の P）を変えたら毎回走らせる。
//   1. 決定性: 同じ seed・同じ入力列 → 同じ結果。台の動きは入力に依らない。
//   2. フレーム落ち耐性: 描画の間隔がばらばら（30fps・ガタつき・200ms の固まり）でも結果が変わらない。
//   3. ぴたっ判定の境界値。
//   4. 幅の保存則（切り落とし）。
//   5. 難度曲線のシミュレーション（理想・人間風 ±30ms / ±60ms）。
import { Clock, DT, Game, P, TICK_HZ, judge, motion, replay } from '../src/core/stack.ts';
import { hashSeed, mulberry32 } from '../src/core/rng.ts';
import { play, quantile } from './players.ts';

let fails = 0;
const ok = (cond: boolean, msg: string, detail = ''): void => {
  if (!cond) {
    fails++;
    console.log(`  × ${msg} ${detail}`);
  }
};
const head = (s: string): void => console.log(`\n■ ${s}`);

// ---------------------------------------------------------------- 1. 決定性
head('1. 決定性');
{
  let same = 0;
  const N = 200;
  for (let i = 0; i < N; i++) {
    const seed = `det${i}`;
    const p = play(seed, 40, `n${i}`, 300);
    const a = replay(seed, p.taps);
    const b = replay(seed, p.taps);
    if (a.n === p.n && a.n === b.n && a.tick === b.tick && a.perfects === p.perfects && a.top.w === b.top.w && a.top.c === b.top.c) same++;
  }
  console.log(`  同じ seed・同じ入力列の再現: ${same}/${N} 一致`);
  ok(same === N, '再現が一致しない');

  // 台の動きは seed と段の番号だけで決まる（何度呼んでも同じ・順序に依らない）
  let motionOk = true;
  const seen = new Set<string>();
  for (let n = 0; n < 200; n++) {
    const a = motion(hashSeed('m'), n);
    const b = motion(hashSeed('m'), n);
    if (a.v !== b.v || a.side !== b.side) motionOk = false;
    seen.add(String(a.side));
  }
  ok(motionOk, 'motion が不安定');
  ok(seen.size === 2, '台の向きが偏っている');
  const diff = [0, 1, 2, 3].filter((n) => motion(hashSeed('m'), n).v !== motion(hashSeed('z'), n).v).length;
  ok(diff >= 3, '別の seed で動きが変わらない');
  // 日替わり: 同じ日付 → 同じ seed → 同じ動き。別の日 → 違う動き。
  const dA = motion(hashSeed('D-2026-11-29'), 5).v;
  ok(dA === motion(hashSeed('D-2026-11-29'), 5).v && dA !== motion(hashSeed('D-2026-11-30'), 5).v, '日替わりの seed が日付で決まらない');
  console.log(`  motion 安定: ${motionOk ? 'OK' : 'NG'} ／ 向きの偏り: ${[...seen].join(',')} ／ seed ちがいで動きが変わる: ${diff}/4`);
}

// ---------------------------------------------------------------- 2. フレーム落ち
head('2. フレーム落ち耐性（Clock を実時間で駆動）');
{
  const cadences: [string, (r: () => number) => number][] = [
    ['60fps', () => 1000 / 60],
    ['30fps', () => 1000 / 30],
    ['ガタつき 4〜60ms', (r) => 4 + 56 * r()],
    ['ときどき 200ms の固まり', (r) => (r() < 0.04 ? 200 : 12 + 8 * r())],
  ];
  const trials = 40;
  const tot: Record<string, number> = {};
  for (const [name] of cadences) tot[name] = 0;
  for (let i = 0; i < trials; i++) {
    const seed = `fd${i}`;
    const p = play(seed, 35, `f${i}`, 60);
    const ref = replay(seed, p.taps);
    for (const [name, step] of cadences) {
      const r = mulberry32(i * 7919 + 13);
      const g = new Game(seed);
      const clock = new Clock(g);
      const T0 = 5000; // 開始時刻（任意）
      clock.start(T0);
      // 押した時刻 = そのティックの 1ms 後
      const tapTimes = p.taps.map((t) => T0 + (t * 1000) / TICK_HZ + 1);
      let now = T0;
      let ti = 0;
      const end = T0 + (p.taps[p.taps.length - 1]! * 1000) / TICK_HZ + 50;
      while (now < end && !g.over) {
        const nextFrame = now + step(r);
        while (ti < tapTimes.length && tapTimes[ti]! <= nextFrame) {
          clock.tap(tapTimes[ti]!);
          ti++;
          if (g.over) break;
        }
        now = nextFrame;
        clock.advance(now);
      }
      if (g.n === ref.n && g.tick >= 0 && g.over === ref.over && g.top.w === ref.top.w && g.top.c === ref.top.c && clock.taps.join() === p.taps.slice(0, clock.taps.length).join()) tot[name]!++;
    }
  }
  for (const [name] of cadences) {
    console.log(`  ${name.padEnd(22)} 結果一致 ${tot[name]}/${trials}`);
    ok(tot[name] === trials, `${name} で結果が変わった`);
  }
}

// ---------------------------------------------------------------- 3. ぴたっ判定の境界
head('3. ぴたっ判定の境界値（TOL = ' + P.TOL + '）');
{
  const top = { c: 0, w: 200 };
  const rows: [string, number, string][] = [
    ['ずれ 0', 0, 'perfect'],
    ['ずれ +TOL（ちょうど）', P.TOL, 'perfect'],
    ['ずれ -TOL（ちょうど）', -P.TOL, 'perfect'],
    ['ずれ +TOL+0.001', P.TOL + 0.001, 'cut'],
    ['ずれ -TOL-0.001', -P.TOL - 0.001, 'cut'],
    ['ずれ 幅-0.5（ほぼ全部はみ出し）', 199.5, 'miss'],
    ['ずれ ちょうど幅（重なり 0）', 200, 'miss'],
    ['ずれ 幅-1（重なり 1 = MIN_W）', 199, 'cut'],
    ['ずれ 幅+50（かすりもしない）', 250, 'miss'],
  ];
  for (const [label, x, want] of rows) {
    const j = judge(top, x, 200, 3);
    console.log(`  ${label.padEnd(30)} → ${j.kind}`);
    ok(j.kind === want, `${label}: 期待 ${want} 実際 ${j.kind}`);
  }
  // 台の中心 c が 0 でなくても同じ（相対）
  const j2 = judge({ c: 123.5, w: 80 }, 123.5 + P.TOL, 80, 3);
  ok(j2.kind === 'perfect' && j2.c === 123.5, '中心が 0 以外で判定が崩れた');
  // ぴたっで戻る幅は W0 で頭打ち
  const jc = judge({ c: 0, w: P.W0 - 1 }, 0, P.W0 - 1, 8);
  ok(jc.kind === 'perfect' && jc.w === P.W0, '幅が W0 を超えた');
  const jc2 = judge({ c: 0, w: 100 }, 2, 100, 5);
  ok(jc2.kind === 'perfect' && jc2.w === 105 && jc2.c === 0, 'ぴたっで幅が戻らない／中心が合わない');
  // 理想プレイヤーの量子化誤差が TOL より十分小さい（ティックの粗さで理想が外れない）
  const half = (P.V_MAX * (1 + P.MUL) * DT) / 2;
  console.log(`  量子化の誤差（最高速・半ティック）= ${half.toFixed(2)} < TOL ${P.TOL}`);
  ok(half < P.TOL, '最高速で 1 ティックの粗さが TOL を超える');
}

// ---------------------------------------------------------------- 4. 幅の保存則
head('4. 幅の保存則（切り落とし）');
{
  const r = mulberry32(42);
  let bad = 0;
  let cuts = 0;
  const N = 200000;
  for (let i = 0; i < N; i++) {
    const top = { c: (r() - 0.5) * 300, w: 5 + r() * 300 };
    const w = 5 + r() * 300;
    const x = top.c + (r() - 0.5) * 600;
    const j = judge(top, x, w, 4);
    if (j.kind === 'cut') {
      cuts++;
      if (Math.abs(j.w + j.cutL + j.cutR - w) > 1e-9) bad++;
      // 残った台は下の段の内側に収まる
      if (j.c - j.w / 2 < top.c - top.w / 2 - 1e-9 || j.c + j.w / 2 > top.c + top.w / 2 + 1e-9) bad++;
      if (j.cutL > 0 && j.cutR > 0 && Math.abs(j.w - top.w) > 1e-9) bad++; // 両側が切れるのは下の段より大きいとき
    }
  }
  console.log(`  ランダム ${N} 回（切り落とし ${cuts} 回）: 保存則の破れ ${bad} 件`);
  ok(bad === 0, '切り落としの計算が保存則を破る');

  // 1 ゲーム全体: 非ぴたっなら 幅 = 下の幅 - 切れた分、ぴたっなら min(W0, 幅+grow)
  let bad2 = 0;
  for (let i = 0; i < 100; i++) {
    const g = new Game(`cv${i}`);
    const rr = mulberry32(i + 1);
    let prevW = P.W0;
    while (!g.over && g.n < 200) {
      const k = Math.floor(rr() * 400);
      while (g.tick - g.spawn < k) g.step();
      const before = g.top;
      const d = g.drop()!;
      if (d.j.kind === 'cut') {
        if (Math.abs(g.top.w + d.j.cutL + d.j.cutR - prevW) > 1e-9) bad2++;
      } else if (d.j.kind === 'perfect') {
        if (g.top.w < prevW - 1e-9 || g.top.w > P.W0 + 1e-9 || g.top.c !== before.c) bad2++;
      }
      if (!g.over) prevW = g.top.w;
    }
  }
  console.log(`  ゲーム全体（ランダム入力 100 局）の幅の食い違い ${bad2} 件`);
  ok(bad2 === 0, 'ゲーム全体で幅が合わない');
}

// ---------------------------------------------------------------- 5. 難度曲線
head('5. 難度曲線のシミュレーション');
{
  console.log('  速さ（段ごとのばらつきなし、長さ/秒）: ');
  const pts = [0, 5, 10, 20, 30, 40, 60, 100, 200];
  const mulOne = (n: number): number => {
    let sum = 0;
    for (let i = 0; i < 200; i++) sum += motion(i, n).v;
    return sum / 200;
  };
  const speeds = pts.map(mulOne);
  console.log('   段 ' + pts.map((p) => String(p).padStart(5)).join(''));
  console.log('   速 ' + speeds.map((v) => String(Math.round(v)).padStart(5)).join(''));
  let mono = true;
  for (let i = 1; i < speeds.length; i++) if (speeds[i]! < speeds[i - 1]! - 15) mono = false; // 平均で見て下がらない（頭打ち後の平均のゆれは許す）
  ok(mono, '速さが段数で下がっている');
  ok(Math.abs(speeds[speeds.length - 1]! - speeds[speeds.length - 2]!) < 25, '頭打ちになっていない');
  ok(Math.max(...speeds) <= P.V_MAX * (1 + P.MUL), '最高速が V_MAX を超えた');

  const profiles: [string, number, number, number][] = [
    ['理想（ぴったり）', 0, 120, 300],
    ['人間風 ±30ms', 30, 800, 400],
    ['人間風 ±60ms', 60, 800, 400],
  ];
  console.log('\n  | プレイヤー | 試行 | 中央値 | 10% | 90% | 最小 | 最大 | ぴたっ率 |');
  console.log('  |---|---|---|---|---|---|---|---|');
  const res: Record<string, number[]> = {};
  for (const [name, sigma, trials, cap] of profiles) {
    const ns: number[] = [];
    let pf = 0;
    for (let i = 0; i < trials; i++) {
      const p = play(`au${i}`, sigma, `an${i}`, cap);
      ns.push(p.n);
      pf += p.perfects / Math.max(1, p.n);
    }
    res[name] = ns;
    const capNote = sigma === 0 ? `（${cap} で打ち切り）` : '';
    console.log(`  | ${name}${capNote} | ${trials} | ${quantile(ns, 0.5)} | ${quantile(ns, 0.1)} | ${quantile(ns, 0.9)} | ${Math.min(...ns)} | ${Math.max(...ns)} | ${((pf / trials) * 100).toFixed(0)}% |`);
  }
  const ideal = res['理想（ぴったり）']!;
  const h30 = res['人間風 ±30ms']!;
  const h60 = res['人間風 ±60ms']!;
  ok(Math.min(...ideal) > 100, '理想プレイヤーが 100 段に届かない');
  ok(quantile(h30, 0.5) >= 15 && quantile(h30, 0.5) <= 25, `人間風 ±30ms の中央値 ${quantile(h30, 0.5)} が 15〜25 の外`);
  ok(quantile(h60, 0.5) < quantile(h30, 0.5), '±60ms が ±30ms より楽');
  ok(quantile(h30, 0.9) > quantile(h30, 0.5) && quantile(h30, 0.1) >= 5, '分布の形がおかしい');
}

console.log(fails === 0 ? '\n✔ audit OK' : `\n✘ audit 失敗 ${fails} 件`);
process.exit(fails === 0 ? 0 : 1);
