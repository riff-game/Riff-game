// Životní cyklus AudioContextu a hlavního výstupu
import { state } from '../core/state.js';
import { settings } from '../core/settings.js';
import { listenTo } from './beat.js';

export function setupContext() {
  state.ac = new (window.AudioContext || window.webkitAudioContext)();
}

export function createOutput() {
  state.out = state.ac.createGain();
  state.guitar = state.ac.createGain();
  applyVolume();
  state.out.connect(state.ac.destination); state.guitar.connect(state.ac.destination);
  listenTo(state.out);
}

export function applyVolume() {
  if (state.out) state.out.gain.value = state.guitar.gain.value = settings.volume / 100;
}

export function disconnectOutput() {
  if (state.out) {
    state.out.disconnect(); state.guitar.disconnect();
    state.amp && state.amp.disconnect();
  }
}
