// Výsledková obrazovka po dohrání skladby
import { state } from '../../core/state.js';
import { go } from '../navigation.js';
import { halt, play } from '../../game/session.js';
import { show } from '../menu.js';

export function finish() {
  halt();
  show('Score ' + state.score, [[`Hit ${state.hits} of ${state.notes.length}, best combo ${state.best}.`], ['Play again', () => play(...state.last)]], () => go('modes'));
}
