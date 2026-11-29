// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { HARMONIC_MAX_HZ, noteHz } from '../core/scale.ts';
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** 最初のタップで AudioContext を起こす（iOS は操作の中でないと鳴らない）。ノイズ素材もここで用意しておく。 */
export const unlock = (): void => {
  try {
    const c = audio();
    if (c) noiseBuf(c);
  } catch {
    /* 無視 */
  }
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  try {
    toneRaw(freq, dur, type, vol, at, slideTo, lp);
  } catch {
    /* 音が失敗してもゲームは止めない */
  }
}
function toneRaw(freq: number, dur: number, type: OscillatorType, vol: number, at: number, slideTo: number | undefined, lp: number): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

// 切り落としの「ぱきっ」の素材。毎回作らず 1 つを使い回す（0.1 秒・だんだん小さくなる）。
let noiseBuffer: AudioBuffer | null = null;
function noiseBuf(c: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(c.sampleRate * 0.1);
  noiseBuffer = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuffer.getChannelData(0);
  let a = 12345; // 音の素材なので決定的な乱数でよい
  for (let i = 0; i < len; i++) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    d[i] = ((a / 2147483648) - 1) * (1 - i / len);
  }
  return noiseBuffer;
}

/** ごく短いノイズ（切り落としの「ぱきっ」）。 */
function noise(dur: number, vol: number, hp: number): void {
  try {
    noiseRaw(dur, vol, hp);
  } catch {
    /* 音が失敗してもゲームは止めない */
  }
}
function noiseRaw(dur: number, vol: number, hp: number): void {
  const c = audio();
  if (!c || !master) return;
  const s = c.createBufferSource();
  s.buffer = noiseBuf(c);
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  s.connect(f).connect(g).connect(master);
  s.start(0);
  s.stop(c.currentTime + dur);
}

const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

export const sfx = {
  /** 落とした（ずれあり）。 */
  drop(): void {
    tone(150, 0.1, 'sine', 0.16, 0, 70, 600);
    buzz(8);
  },
  /** 切り落とし。cut = 切れた幅の割合 0..1 */
  cut(cut: number): void {
    noise(0.07, 0.05 + 0.1 * cut, 1800);
  },
  /** ぴたっ。combo = 連続回数（1 から）。 */
  perfect(combo: number): void {
    tone(150, 0.1, 'sine', 0.13, 0, 80, 600);
    const f = noteHz(combo);
    tone(f, 0.34, 'triangle', 0.13, 0.01, 0, 3600);
    if (f < HARMONIC_MAX_HZ) tone(f * 2, 0.22, 'sine', 0.04, 0.012);
    buzz(combo > 2 ? [10, 30, 14] : 12);
  },
  /** はずれて終わり。 */
  over(): void {
    // 短く下る 3 音（全体で 0.4 秒ほど）。すぐ次へ行けるように余韻は引かない
    [0, -4, -9].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.2, 'triangle', 0.09, i * 0.08, 0, 2400));
    buzz([30, 40, 60]);
  },
  tap(): void {
    tone(520, 0.06, 'sine', 0.05, 0, 760, 2600);
  },
};
