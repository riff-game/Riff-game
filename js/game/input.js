// Stisk struny (klávesnice i dotyk): nahrávání nebo vyhodnocení zásahu
import { state } from '../core/state.js';
import { RECORD_MIDI, HIT_WINDOW, PERFECT_WINDOW } from '../config.js';
import { riff } from '../audio/strings.js';
import { guitar, miss } from './session.js';
import { hud, say } from '../ui/hud.js';

export function press(lane) {
  state.flash[lane] = performance.now();
  if (state.rec) {
    const t = state.ac.currentTime, midi = RECORD_MIDI[lane];
    if (!state.rec.length) state.recT = t;
    state.rec.push({ lane, midi, at: t - state.recT, len: .35 });
    riff(midi, .35);
    return;
  }
  if (!state.playing) return;
  const now = state.ac.currentTime;
  const n = state.notes.find(n => !n.done && n.lane === lane && Math.abs(n.t - now) < HIT_WINDOW);
  if (!n) { miss(); return }
  n.done = true; state.hits++; state.combo++; state.best = Math.max(state.best, state.combo);
  const perfect = Math.abs(n.t - now) < PERFECT_WINDOW;
  state.score += (perfect ? 100 : 50) * Math.min(4, 1 + Math.floor(state.combo / 10));
  say(perfect ? 'Perfect!' : 'Good');
  if (state.src) guitar(true, n.len); else riff(n.midi, n.len);
  hud();
}
