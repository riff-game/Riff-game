// Stisk struny (klávesnice i dotyk): nahrávání nebo vyhodnocení zásahu
import { state } from '../core/state.js';
import { HIT_WINDOW, PERFECT_WINDOW } from '../config.js';
import { riff } from '../audio/strings.js';
import { guitar, miss } from './session.js';
import { stringMidi } from './notes.js';
import { songNow } from './clock.js';
import { multiplier } from './scores.js';
import { hud, say } from '../ui/hud.js';

export function press(lane) {
  if (state.paused) return;
  state.flash[lane] = performance.now();
  if (state.rec || state.jam) {
    const t = state.ac.currentTime, acc = state.accidental, midi = stringMidi(lane, acc);
    if (state.rec) {
      if (!state.rec.length) state.recT = t;
      state.rec.push({ lane, acc, midi, at: t - state.recT, len: .35 });
    }
    state.effects.push({ kind: 'good', lane, t: performance.now() });
    riff(midi, .35);
    return;
  }
  if (!state.playing) return;
  const now = songNow();
  const n = state.notes.find(n => !n.done && n.lane === lane && Math.abs(n.t - now) < HIT_WINDOW);
  if (!n) {
    if (now >= state.t0 - HIT_WINDOW) { state.effects.push({ kind: 'miss', lane }); miss() } // během odpočtu se jen rozehrává
    return;
  }
  n.done = true; state.hits++; state.combo++; state.best = Math.max(state.best, state.combo);
  const perfect = Math.abs(n.t - now) < PERFECT_WINDOW;
  if (perfect) state.perfects++;
  state.score += (perfect ? 100 : 50) * multiplier(state.combo);
  state.effects.push({ kind: perfect ? 'perfect' : 'good', lane, t: performance.now() });
  say(perfect ? 'Perfect!' : 'Good');
  if (state.src) guitar(true, n.len); else riff(n.midi, n.len);
  hud();
}
