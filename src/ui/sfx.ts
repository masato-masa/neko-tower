// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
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

/** 最初のタップで AudioContext を起こす（iOS は操作の中でないと鳴らない）。 */
export const unlock = (): void => void audio();

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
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

/** ごく短いノイズ（切り落としの「ぱきっ」）。 */
function noise(dur: number, vol: number, hp: number): void {
  const c = audio();
  if (!c || !master) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(master);
  s.start();
}

const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

// ぴたっの連続で音階を上る（ドレミソラ…を 2 オクターブ）。
const STEP = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const noteHz = (k: number): number => 392 * Math.pow(2, STEP[Math.min(k, STEP.length - 1)]! / 12);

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
    tone(noteHz(combo - 1), 0.34, 'triangle', 0.13, 0.01, 0, 3600);
    tone(noteHz(combo - 1) * 2, 0.22, 'sine', 0.04, 0.012);
    buzz(combo > 2 ? [10, 30, 14] : 12);
  },
  /** はずれて終わり。 */
  over(): void {
    [0, -3, -7, -12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.3, 'triangle', 0.09, i * 0.11, 0, 2400));
    buzz([30, 40, 60]);
  },
  tap(): void {
    tone(520, 0.06, 'sine', 0.05, 0, 760, 2600);
  },
};
