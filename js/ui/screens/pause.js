// Pauza během hry: pokračování s odpočtem, restart, nastavení, konec
import { state } from '../../core/state.js';
import { $ } from '../../utils/dom.js';
import { go } from '../navigation.js';
import { pause, play } from '../../game/session.js';
import { finish } from './results.js';
import { show } from '../menu.js';

const RESUME_MS = 1500;

export function pauseScreen() {
  if (state.playing && state.duel?.online) {
    show('Online duel', [
      ['Keep playing', () => { $('menu').hidden = true }],
      ['Give up', finish],
      ['The song does not stop while this menu is open.']
    ], null, { screen: 'pause' });
    return;
  }
  if (!pause()) return;
  show('Paused', [
    ['Continue', continueSong],
    ['Restart', () => play(...state.last)],
    ['Settings', () => go('settings', () => go('pause'))],
    ['End song', finish]
  ], null, { screen: 'pause' });
  document.querySelector('#menu .riff-action').focus();
}

// Po pauze dá hráči chvíli na přípravu; zvuk spustí smyčka v render.js
export function continueSong() {
  $('menu').hidden = true;
  state.resumeAt = performance.now() + RESUME_MS;
}
