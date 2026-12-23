// Životní cyklus AudioContextu a hlavního výstupu
import { state } from '../core/state.js';

export function setupContext() {
  state.ac = new (window.AudioContext || window.webkitAudioContext)();
}

export function createOutput() {
  state.out = state.ac.createGain();
  state.out.gain.value = .8;
  state.out.connect(state.ac.destination);
}

export function disconnectOutput() {
  if (state.out) {
    state.out.disconnect();
    state.amp && state.amp.disconnect();
  }
}
