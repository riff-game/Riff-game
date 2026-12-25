// Jednoduché syntetizované bicí
import { state } from '../core/state.js';
import { STYLE_PRESETS } from '../config.js';

// to: kam hrát, {ac, out}
export function tone(t, f1, f2, len, vol, type, to = state) {
  if (t < to.ac.currentTime) return; // opožděný start online duelu: co už mělo zaznít, se přeskočí
  const o = to.ac.createOscillator(), v = to.ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + len);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(v).connect(to.out); o.start(t); o.stop(t + len);
}

export function drums(from, len, st = STYLE_PRESETS[state.my.style]) {
  const beat = 60 / st.bpm;
  for (let b = 0; b * beat < len; b++) {
    const t = from + b * beat, p = b % 4;
    for (const k of st.kick) if (Math.floor(k) === p) tone(t + (k % 1) * beat, 140, 45, .14, .4, 'sine');
    if (st.snare.includes(p)) tone(t, 230, 110, .12, .2, 'triangle');
    if (st.kick.length) { tone(t, 7000, 6000, .03, .02, 'square'); tone(t + beat * (st.swing ? .66 : .5), 7000, 6000, .03, .02, 'square') }
  }
}
