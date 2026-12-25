// Skóre, combo a poslední hodnocení zásahu (vykreslí ho overlay.js)
import { state } from '../core/state.js';
import { $ } from '../utils/dom.js';

export function hud() {
  $('score').textContent = state.score;
  $('combo').textContent = state.combo;
}

export function say(s, player = state) {
  player.text = s;
  player.textT = performance.now();
}
