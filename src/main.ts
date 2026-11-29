import './styles/base.css';
import './styles/game.css';
import './styles/menu.css';
import { Router } from './ui/router.ts';
import { Progress } from './ui/storage.ts';
import { renderGame } from './ui/screens/game.ts';
import { renderHome } from './ui/screens/home.ts';
import { warmUp } from './ui/render.ts';
import { unlock } from './ui/sfx.ts';

const app = document.querySelector<HTMLElement>('#app')!;
const store = new Progress();
const router = new Router();
let cleanup: (() => void) | null = null;
const go = (r: Parameters<Router['go']>[0]): void => router.go(r);

router.onChange((route) => {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const deps = { store, go };
  if (route.screen === 'home') cleanup = renderHome(app, deps);
  else if (route.screen === 'daily') cleanup = renderGame(app, { daily: true }, deps);
  else cleanup = renderGame(app, { daily: false, seed: route.seed }, deps);
});
router.start();

// 初回だけ重い処理（描画の準備・AudioContext の生成）は、最初の操作より前／操作の瞬間に済ませる
window.setTimeout(warmUp, 120);
addEventListener('pointerdown', unlock, { once: true, capture: true });
