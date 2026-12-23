// Horní panel (skóre, combo) a krátké zpětné vazby nad plátnem
import { state } from '../core/state.js';
import { $ } from '../utils/dom.js';

export function hud() {
  $('score').textContent = 'Score ' + state.score;
  $('combo').textContent = 'Combo ' + state.combo;
}

export function say(s) {
  state.text = s;
  state.textT = performance.now();
}
