import './styles/base.css';
import './styles/game.css';
import './styles/menu.css';
import { Router } from './ui/router.ts';
import { Progress } from './ui/storage.ts';
import { renderGame } from './ui/screens/game.ts';
import { renderHome } from './ui/screens/home.ts';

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
