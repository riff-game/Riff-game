// Syntetizovaná struna (Karplus-Strong) a přehrání jednoho tónu
import { state } from '../core/state.js';
import { GUITAR_OCTAVE } from '../config.js';

const cache = {};

function stringBuffer(ac, f) {
  const key = `${ac.sampleRate}:${f}`;
  if (cache[key]) return cache[key];
  const sr = ac.sampleRate, buf = ac.createBuffer(1, sr * 2, sr), d = buf.getChannelData(0), n = Math.round(sr / f + .5);
  let p = 0;
  for (let i = 0; i < d.length; i++) {
    if (i < n) { p += .55 * (Math.random() * 2 - 1 - p); d[i] = p }
    else d[i] = (d[i - n] + d[i - n + 1]) * .4993;
  }
  return cache[key] = buf;
}

// to: kam hrát, {ac, amp}
export function riff(midi, len, when, to = state) {
  const ac = to.ac;
  const s = ac.createBufferSource(), v = ac.createGain(), t = when || ac.currentTime, end = t + Math.max(.25, len);
  s.buffer = stringBuffer(ac, 440 * Math.pow(2, (midi - GUITAR_OCTAVE - 69) / 12));
  const vib = ac.createOscillator(), depth = ac.createGain();
  vib.frequency.value = 5.5; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(12, t + .6);
  vib.connect(depth).connect(s.detune);
  v.gain.setValueAtTime(1, t); v.gain.setValueAtTime(1, end); v.gain.exponentialRampToValueAtTime(.001, end + .12);
  s.connect(v).connect(to.amp); s.start(t); s.stop(end + .15); vib.start(t); vib.stop(end + .15);
}
