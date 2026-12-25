// Doprovod generovaných skladeb: odpočet, bicí a basová linka
import { state } from '../core/state.js';
import { STYLE_PRESETS } from '../config.js';
import { drums, tone } from './drums.js';

const BAR_BEATS = 4;

// list: noty s časem `at` od začátku skladby; bpm a style patří skladbě
export function backing(list, { bpm, style }, from, len) {
  const beat = 60 / bpm;

  // Odpočet v tempu skladby (jen doby, které se vejdou před začátek)
  const clicks = Math.min(BAR_BEATS, Math.floor((from - state.ac.currentTime - .1) / beat));
  for (let i = 1; i <= clicks; i++) tone(from - i * beat, 1800, 1500, .04, .12, 'square');

  drums(from, len, { ...STYLE_PRESETS[style], bpm });

  // Basa drží na každý takt výšku jeho první noty, o oktávu níž než kytara
  let next = 0;
  for (let bar = 0; bar * BAR_BEATS * beat < len; bar++) {
    const start = bar * BAR_BEATS * beat;
    while (next < list.length - 1 && list[next].at < start - .001) next++;
    const f = 440 * Math.pow(2, (list[next].midi - 24 - 69) / 12);
    for (let b = 0; b < BAR_BEATS && start + b * beat < len; b++) {
      tone(from + start + b * beat, f, f * .995, beat * .8, .28, 'triangle');
    }
  }
}
