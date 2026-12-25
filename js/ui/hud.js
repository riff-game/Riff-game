// Horní panel (skóre, combo) a krátké zpětné vazby nad plátnem
import { state } from '../core/state.js';
import { $ } from '../utils/dom.js';
import { multiplier } from '../game/scores.js';

export function hud() {
  $('score').textContent = 'Score ' + state.score;
  const m = multiplier(state.combo);
  $('combo').textContent = 'Combo ' + state.combo + (m > 1 ? ` ×${m}` : '');
}

export function say(s) {
  state.text = s;
  state.textT = performance.now();
}
