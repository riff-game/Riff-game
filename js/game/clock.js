// Herní čas z pohledu hráče: čas AudioContextu posunutý o nastavenou latenci
import { state } from '../core/state.js';
import { settings } from '../core/settings.js';

export function songNow() {
  return state.ac ? state.ac.currentTime - settings.offsetMs / 1000 : 0;
}
