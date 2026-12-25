// Životní cyklus AudioContextu a hlavního výstupu
import { state } from '../core/state.js';
import { settings } from '../core/settings.js';

export function setupContext() {
  state.ac = new (window.AudioContext || window.webkitAudioContext)();
}

export function createOutput() {
  state.out = state.ac.createGain();
  applyVolume();
  state.out.connect(state.ac.destination);
}

export function applyVolume() {
  if (state.out) state.out.gain.value = settings.volume / 100;
}

export function disconnectOutput() {
  if (state.out) {
    state.out.disconnect();
    state.amp && state.amp.disconnect();
  }
}
