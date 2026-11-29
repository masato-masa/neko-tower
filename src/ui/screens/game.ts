import { Clock, DT, Game, idealTick, type DropInfo } from '../../core/stack.ts';
import { hashSeed } from '../../core/rng.ts';
import { iconBack, iconGear, iconHelp } from '../icons.ts';
import { Renderer, catCount, releaseStage, takeStage } from '../render.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx, unlock } from '../sfx.ts';
import { randomSeed, today } from '../router.ts';
import type { Deps } from '../types.ts';

type State = 'ready' | 'play' | 'paused' | 'over';

/** 「もういちど」から入ったときは、タップを待たずに少し間をおいて始める（すぐ再開できるように）。 */
let quickStart = false;
/** 最初の「ぴたっ!」の文字は、そのセッションで 1 回だけ（あとは波紋と音で分かる）。 */
let seenPerfect = false;

export function renderGame(root: HTMLElement, mode: { daily: true } | { daily: false; seed: string }, deps: Deps): () => void {
  const date = today();
  const daily = mode.daily;
  const seedStr = mode.daily ? `D-${date}` : mode.seed;
  const game = new Game(seedStr);
  const clock = new Clock(game);
  const catSeed = hashSeed(seedStr) % catCount;

  root.innerHTML = `
    <div class="app app-game game-screen">
            <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">${daily ? 'きょうのタワー' : 'ねこタワー'}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"></div>
      </header>
      <div class="score" aria-live="polite">0</div>
      <p class="hint">タップで スタート</p>
      <div class="pause" hidden><p>いちじ ていし</p><p class="pause-sub">タップで つづける</p></div>
      <div class="overlay result" hidden>
        <div class="sheet message-card">
          <p class="result-num"><span class="result-n">0</span><span class="result-unit">だん</span></p>
          <p class="result-best"></p>
          <div class="message-buttons">
            <button class="sheet-btn again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet home-btn2" type="button">ホームへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const screen = root.querySelector<HTMLElement>('.game-screen')!;
  const q = <T extends HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  const canvas = takeStage();
  screen.prepend(canvas);
  const scoreEl = q('.score');
  const hintEl = q('.hint');
  const pauseEl = q('.pause');
  const resultEl = q('.result');
  const renderer = new Renderer(canvas);

  let state: State = 'ready';
  let raf = 0;
  let disposed = false;
  let lastFrame = 0;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const setScore = (n: number): void => {
    scoreEl.textContent = String(n);
    scoreEl.classList.remove('pop');
    void scoreEl.offsetWidth; // アニメーションを再始動
    scoreEl.classList.add('pop');
    screen.classList.toggle('dark', n >= 36);
  };

  // ---- デバッグ用（?debug）: フレーム時間の記録と自動プレイ
  const params = new URLSearchParams(location.search);
  const debug = params.has('debug');
  const autoSigma = params.has('auto') ? Number(params.get('auto')) : -1;
  const frames: number[] = [];
  const log: [number, string][] = [];
  let autoPress = -1;
  const planAuto = (): void => {
    const k = idealTick(game.v, game.side);
    const jitter = autoSigma > 0 ? Math.round(((Math.random() + Math.random() + Math.random() - 1.5) * 2 * autoSigma * 120) / 1000) : 0;
    autoPress = Math.max(0, k + jitter);
  };
  if (debug) {
    (window as unknown as Record<string, unknown>).__nt = { game, clock, frames, log, renderer, get state() { return state; } };
  }

  // ---- 落とした
  const onDrop = (info: DropInfo): void => {
    const j = info.j;
    if (debug) log.push([performance.now(), `${j.kind}#${game.n}`]);
    if (j.kind === 'perfect') {
      renderer.onPerfect(game.top.c, game.top.w, game.n, info.combo, !seenPerfect);
      seenPerfect = true;
      sfx.perfect(info.combo);
    } else if (j.kind === 'cut') {
      renderer.onCut(info.topBefore.c, info.topBefore.w, info.w, info.x, j.cutL, j.cutR, game.n);
      sfx.drop();
      sfx.cut((j.cutL + j.cutR) / info.w);
    } else {
      renderer.onMiss(info.x, info.w, game.n, j.d, catSeed + game.n + 1);
      sfx.over();
      finish();
      return;
    }
    setScore(game.n);
    if (debug && autoSigma >= 0) planAuto();
  };

  const finish = (): void => {
    state = 'over';
    const n = game.n;
    const isNew = deps.store.record(n, daily ? date : null);
    const best = daily ? deps.store.today(date) : deps.store.best;
    q('.result-n').textContent = String(n);
    // 新記録なら「しんきろく!」だけ、そうでなければベストだけ（同じ数字を二重に見せない）
    const bestEl = q('.result-best');
    bestEl.textContent = isNew ? 'しんきろく!' : `${daily ? 'きょうの' : ''}ベスト ${best} だん`;
    bestEl.classList.toggle('new', isNew);
    screen.classList.add('is-over'); // 背面の大きな数字は消す（カードに同じ数字が出るため）
    later(() => {
      resultEl.hidden = false;
    }, 500);
  };

  // ---- 入力
  const evTime = (ev: PointerEvent | KeyboardEvent): number => {
    const now = performance.now();
    const t = ev.timeStamp;
    return Math.abs(t - now) < 500 ? Math.min(t, now) : now;
  };
  const pause = (): void => {
    if (state !== 'play') return;
    state = 'paused';
    pauseEl.hidden = false;
  };
  const press = (t: number): void => {
    if (state === 'ready') {
      unlock();
      sfx.tap();
      state = 'play';
      if (debug) log.push([performance.now(), 'start']);
      hintEl.hidden = true;
      clock.start(t);
      if (debug && autoSigma >= 0) planAuto();
    } else if (state === 'paused') {
      state = 'play';
      pauseEl.hidden = true;
      clock.resume(performance.now());
    } else if (state === 'play') {
      const info = clock.tap(t);
      if (info) onDrop(info);
    }
  };
  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    press(evTime(ev));
  });
  pauseEl.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    press(performance.now());
  });
  const onKey = (ev: KeyboardEvent): void => {
    if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat && !document.querySelector('.overlay:not([hidden])')) {
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement) return;
      ev.preventDefault();
      press(evTime(ev));
    }
  };
  document.addEventListener('keydown', onKey);
  const onVis = (): void => {
    if (document.hidden) pause();
  };
  document.addEventListener('visibilitychange', onVis);
  const onResize = (): void => renderer.resize();
  window.addEventListener('resize', onResize);

  // ---- ヘッダー・結果
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'home' });
    else if (t.closest('.help-btn')) {
      pause();
      openHelpSheet();
    } else if (t.closest('.settings-btn')) {
      pause();
      openSettingsSheet();
    } else if (t.closest('.again-btn')) {
      quickStart = true;
      deps.go(daily ? { screen: 'daily' } : { screen: 'play', seed: randomSeed() });
    } else if (t.closest('.home-btn2')) deps.go({ screen: 'home' });
  };
  root.addEventListener('click', onClick);

  // ---- 描画ループ
  const loop = (now: number): void => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    if (debug) {
      if (lastFrame) frames.push(now - lastFrame);
      if (frames.length > 3000) frames.shift();
    }
    lastFrame = now;
    if (debug) {
      const w = window as unknown as { __ft?: [number, number][] };
      (w.__ft ??= []).push([now, frames.length ? frames[frames.length - 1]! : 0]);
    }
    if (state === 'play') {
      if (debug && autoSigma >= 0 && autoPress >= 0) {
        // 狙いのティックの時刻ちょうどに押す（フレームの粗さで外れないように）
        const at = clock.msAt(game.spawn + autoPress);
        if (at <= now) {
          autoPress = -1;
          press(at);
        }
      }
      clock.advance(now);
    } else if (debug && autoSigma >= 0 && state === 'ready') press(now);
    const sc = {
      tower: game.tower,
      n: game.n,
      moving: game.over ? null : { x: state === 'play' ? clock.xSmooth() : game.x(), w: game.curW },
      over: game.over,
      catSeed,
    };
    renderer.draw(sc, now);
  };
  raf = requestAnimationFrame(loop);
  if (quickStart) {
    quickStart = false;
    hintEl.hidden = true;
    later(() => press(performance.now()), 450);
  }

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    for (const id of timers) clearTimeout(id);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('resize', onResize);
    releaseStage(canvas);
    void DT;
  };
}
