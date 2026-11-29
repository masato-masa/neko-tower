import { iconGear } from '../icons.ts';
import { drawHero } from '../render.ts';
import { randomSeed, today } from '../router.ts';
import { openDevSheet, openSettingsSheet } from '../sheets.ts';
import type { Deps } from '../types.ts';

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const date = today();
  let raf = 0;
  let hero: HTMLCanvasElement | null = null;
  let disposed = false;
  const draw = (): void => {
    const todayBest = store.today(date);
    const rec = [store.best > 0 ? `ベスト ${store.best} だん` : '', store.maxFloor > 0 ? `さいこう ${store.maxFloor} だん` : ''].filter(Boolean);
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <canvas class="home-hero" aria-hidden="true"></canvas>
          <h1 class="home-title">ねこタワー</h1>
          <p class="home-sub">タップで おとして、つみあげよう</p>
          <div class="home-buttons">
            <button class="home-btn primary play-btn" type="button">あそぶ</button>
            <button class="home-btn daily-btn" type="button">きょうのタワー${todayBest > 0 ? `<span class="home-btn-sub">きょうのベスト ${todayBest} だん</span>` : ''}</button>
          </div>
          <p class="home-progress">${rec.length ? rec.join('　') : '&nbsp;'}</p>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
    hero = root.querySelector<HTMLCanvasElement>('.home-hero');
  };
  draw();
  const loop = (now: number): void => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    if (hero) drawHero(hero, now / 1000);
  };
  raf = requestAnimationFrame(loop);
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.play-btn')) deps.go({ screen: 'play', seed: randomSeed() });
    else if (t.closest('.daily-btn')) deps.go({ screen: 'daily' });
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.dev-pill')) openDevSheet(store, draw, (seed) => deps.go({ screen: 'play', seed }));
  };
  root.addEventListener('click', onClick);
  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    root.removeEventListener('click', onClick);
  };
}
