// ぴたっの連続（コンボ）で上る音階。周波数だけを決める純粋な関数（音を鳴らす側は ui/sfx.ts）。
//
// ペンタトニック（ドレミソラ）を 2 オクターブ上る。上まで来たら、まん中のオクターブまで戻って
// もう一度上る（折り返し）。高い音に張りつかず、耳に痛い 2〜4kHz へ行かない。
// 基準 294Hz（D4）→ 最高 1175Hz（D6）。倍音（2 倍）は 900Hz 未満の音にだけ足す。

export const BASE_HZ = 293.66;
/** 半音の数。D のペンタトニックを 2 オクターブ（11 音）。 */
export const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
/** 折り返し先（まん中のオクターブの最初）。 */
const LOOP_FROM = 5;

/** combo（1 から）番目の音の、SCALE の添字。 */
export function noteIndex(combo: number): number {
  const k = Math.max(0, combo - 1);
  if (k < SCALE.length) return k;
  return LOOP_FROM + ((k - SCALE.length) % (SCALE.length - LOOP_FROM));
}

export const noteHz = (combo: number): number => BASE_HZ * Math.pow(2, SCALE[noteIndex(combo)]! / 12);

/** 倍音を足してよい高さ。 */
export const HARMONIC_MAX_HZ = 900;
