// Pauza během hry: pokračování s odpočtem, restart, nastavení, konec
import { state } from '../../core/state.js';
import { $ } from '../../utils/dom.js';
import { go } from '../navigation.js';
import { pause, play } from '../../game/session.js';
import { finish } from './results.js';
import { show } from '../menu.js';

const RESUME_MS = 1500;

export function pauseScreen() {
  if (!pause()) return;
  show('Paused', [
    ['Continue', continueSong, { icon: 'play' }],
    ['Restart', () => play(...state.last), { icon: 'flame' }],
    ['Settings', () => go('settings', () => go('pause')), { icon: 'settings' }],
    ['End song', finish, { icon: 'chart-no-axes-column' }]
  ], null, { screen: 'pause' });
  document.querySelector('#menu .riff-action').focus();
}

// Po pauze dá hráči chvíli na přípravu; zvuk spustí smyčka v render.js
export function continueSong() {
  $('menu').hidden = true;
  state.resumeAt = performance.now() + RESUME_MS;
}
