// 他のゲームと被らない接頭辞（nekotower:）。
const KEY = 'nekotower:v1';
interface Rec {
  best: number; // 通常プレイのベスト段数
  dailyBest: number; // 日替わりのベスト（これまでの最高）
  daily: Record<string, number>; // 日付 → その日のベスト（直近 14 日だけ残す）
  maxFloor: number; // 最高到達段数（通常・日替わりの全体）
  plays: number;
}
const empty = (): Rec => ({ best: 0, dailyBest: 0, daily: {}, maxFloor: 0, plays: 0 });

/** 保存できない環境（プライベートモードなど）でも落ちないように、メモリへ逃がす。 */
const mem = new Map<string, string>();
const kv = {
  get(k: string): string | null {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return mem.get(k) ?? null;
    }
  },
  set(k: string, v: string): void {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      mem.set(k, v);
    }
  },
  del(k: string): void {
    try {
      window.localStorage.removeItem(k);
    } catch {
      mem.delete(k);
    }
  },
};

const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);

export class Progress {
  private d: Rec = (() => {
    try {
      const raw = kv.get(KEY);
      const p = raw ? (JSON.parse(raw) as Partial<Rec>) : {};
      const daily: Record<string, number> = {};
      if (p.daily && typeof p.daily === 'object') for (const [k, v] of Object.entries(p.daily)) daily[k] = num(v);
      return { best: num(p.best), dailyBest: num(p.dailyBest), daily, maxFloor: num(p.maxFloor), plays: num(p.plays) };
    } catch {
      return empty();
    }
  })();

  private save(): void {
    kv.set(KEY, JSON.stringify(this.d));
  }
  get best(): number {
    return this.d.best;
  }
  get dailyBest(): number {
    return this.d.dailyBest;
  }
  get maxFloor(): number {
    return this.d.maxFloor;
  }
  get plays(): number {
    return this.d.plays;
  }
  today(date: string): number {
    return this.d.daily[date] ?? 0;
  }
  /** 終わったとき。戻り値は新記録かどうか。 */
  record(n: number, daily: string | null): boolean {
    let isNew = false;
    this.d.plays++;
    if (daily) {
      if (n > (this.d.daily[daily] ?? 0)) {
        this.d.daily[daily] = n;
        isNew = true;
      }
      if (n > this.d.dailyBest) this.d.dailyBest = n;
      const keys = Object.keys(this.d.daily).sort();
      while (keys.length > 14) delete this.d.daily[keys.shift()!];
    } else if (n > this.d.best) {
      this.d.best = n;
      isNew = true;
    }
    if (n > this.d.maxFloor) this.d.maxFloor = n;
    this.save();
    return isNew && n > 0;
  }
  clear(): void {
    this.d = empty();
    kv.del(KEY);
  }
}

export const settings = {
  sfx(): boolean {
    return kv.get('nekotower:sfx') !== '0';
  },
  setSfx(v: boolean): void {
    kv.set('nekotower:sfx', v ? '1' : '0');
  },
};
