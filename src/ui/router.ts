// 画面遷移は location.hash。#/ ホーム、#/daily 日替わり、#/play/<seed> シード指定のプレイ。
export type Route = { screen: 'home' } | { screen: 'daily' } | { screen: 'play'; seed: string };

export const routeToHash = (r: Route): string => (r.screen === 'home' ? '#/' : r.screen === 'daily' ? '#/daily' : `#/play/${r.seed}`);

export function hashToRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h === '/daily') return { screen: 'daily' };
  const m = /^\/play\/([\w-]{1,24})$/.exec(h);
  if (m) return { screen: 'play', seed: m[1]! };
  return { screen: 'home' };
}

/** 保存や共有に使える短い乱数の種（Math.random は画面の外側だけで使う。ゲームの中では使わない）。 */
export const randomSeed = (): string => Math.floor(Math.random() * 36 ** 5).toString(36).padStart(5, '0');

/** 端末の日付（YYYY-MM-DD）。日替わりの seed に使う。 */
export function today(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export class Router {
  private handler = (): void => this.emit();
  private listeners: ((r: Route) => void)[] = [];
  get current(): Route {
    return hashToRoute(window.location.hash);
  }
  onChange(cb: (r: Route) => void): void {
    this.listeners.push(cb);
  }
  private emit(): void {
    const r = this.current;
    for (const cb of this.listeners) cb(r);
  }
  start(): void {
    window.addEventListener('hashchange', this.handler);
    this.emit();
  }
  go(r: Route): void {
    const next = routeToHash(r);
    if (window.location.hash === next) this.emit();
    else window.location.hash = next;
  }
}
