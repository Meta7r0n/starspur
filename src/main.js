import { Game } from './core/Game.js';

window.addEventListener('error', (e) => {
  console.error('[STARSPUR] Uncaught error:', e.error || e.message);
});

window.__STARSPUR__ = new Game();
