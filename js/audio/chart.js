// Rozbor nahrané skladby na noty: údery podle rytmu, výběr podle obtížnosti, struny podle melodie.
// Čistá funkce, stejná pro hru (chartWorker.js) i nástroj tools/add-song.mjs.
import { LEVEL_GAPS } from '../config.js';
import { prepare } from './spectrum.js';
import { findBeats, onsetNear, onsets } from './rhythm.js';
import { assignLanes, createListener, followMelody } from './melody.js';

// Váha místa v taktu pro každou obtížnost: [první doba, doba, polovina doby, čtvrtina doby]
const PLACES = [[1.35, 1.1, .45, .05], [1.25, 1.1, .7, .15], [1.15, 1.05, .9, .4], [1.05, 1, .95, .75], [1, 1, 1, .95]];
const THRESHOLDS = [.42, .38, .33, .28, .22];  // jak slabý úder ještě stojí za notu
const AUDIBLE = .16;                            // pod tím nota nemá v hudbě oporu
const BEATS_IN_BAR = 4, SAME_BAR = .93;

const percentile = (list, p) => list.length ? [...list].sort((a, b) => a - b)[Math.floor(p * (list.length - 1))] : 0;

function similarity(a, b) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i] }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

// Dělí se doba na čtvrtiny, nebo na třetiny (blues, shuffle)?
function parts(sound, beats) {
  const mean = f => {
    let sum = 0;
    for (let i = 1; i < beats.length; i++) sum += onsetNear(sound.all, sound.rate, beats[i - 1] + (beats[i] - beats[i - 1]) * f, .025).strength;
    return sum / beats.length;
  };
  const thirds = mean(2 / 3) + .5 * mean(1 / 3), quarters = Math.max(mean(.5), mean(.75)) + .5 * mean(.25);
  return thirds > 1.15 * quarters ? 3 : 4;
}

// Která ze čtyř dob je první: bývá na ní kopák s basou a mění se akord
function firstBeat(sound, beats, chords) {
  const sums = new Float32Array(BEATS_IN_BAR);
  for (let i = 1; i < beats.length; i++) {
    const low = onsetNear(sound.low, sound.rate, beats[i], .04).strength;
    sums[i % BEATS_IN_BAR] += low + 1.5 * (chords[i] && chords[i - 1] ? 1 - similarity(chords[i], chords[i - 1]) : 0);
  }
  return sums.indexOf(Math.max(...sums));
}

// Nejlepší sestava not s předepsaným odstupem: součet přínosů je co největší
function choose(slots, gap) {
  const best = new Float64Array(slots.length + 1), take = [];
  let before = 0; // kolik míst končí dost daleko před tímto
  slots.forEach((s, i) => {
    while (slots[before].time <= s.time - gap) before++;
    const gain = s.gain > 0 ? best[before] + s.gain : -1;
    take[i] = gain > best[i] ? before : -1;
    best[i + 1] = Math.max(best[i], gain);
  });
  const picked = [];
  for (let i = slots.length - 1; i >= 0;) if (take[i] < 0) i--; else { picked.unshift(slots[i]); i = take[i] - 1 }
  return picked;
}

// channels: jedno nebo dvě pole vzorků. Vrací { notes: [{ at, len, midi, lane }], bpm }
export const chartSong = (channels, sampleRate, level, gap) => chart(prepare(channels, sampleRate), level, gap);

// Totéž z připraveného zvuku (prepare). gap: nejmenší odstup not v sekundách
export function chart({ d, sr, silent }, level, gap = LEVEL_GAPS[level]) {
  const duration = d.length / sr;
  if (silent || duration < 1) return { notes: [], bpm: null };
  const sound = onsets(d, sr), { beats, length } = findBeats(sound, duration), listen = createListener(d, sr);
  const chords = beats.map((t, i) => listen.chroma(t, Math.min(.18, (beats[i + 1] ?? t + length) - t)));
  const division = parts(sound, beats), first = firstBeat(sound, beats, chords);

  // Místa, kde může být nota
  const slots = [];
  for (let i = 0; i < beats.length - 1; i++) for (let k = 0; k < division; k++) {
    const step = (beats[i + 1] - beats[i]) / division, t = beats[i] + step * k, tolerance = Math.min(.045, step * .45);
    if (t < .05 || t > duration - .1) continue;
    const { time, strength } = onsetNear(sound.all, sound.rate, t, tolerance);
    const beat = i - first + BEATS_IN_BAR, place = k ? (division === 3 || k === 2 ? 2 : 3) : beat % BEATS_IN_BAR ? 1 : 0;
    slots.push({ time: Math.max(0, time), strength, place, bar: Math.floor(beat / BEATS_IN_BAR), step: beat % BEATS_IN_BAR * division + k,
      low: onsetNear(sound.low, sound.rate, t, tolerance).strength, mid: onsetNear(sound.mid, sound.rate, t, tolerance).strength });
  }

  // Síla vůči okolí: tichá sloka má mít noty stejně jako hlasitý refrén
  const loud = percentile(slots.map(s => s.strength), .9) || 1;
  let a = 0, b = 0;
  for (const s of slots) {
    while (slots[a].time < s.time - 5) a++;
    while (b < slots.length && slots[b].time < s.time + 5) b++;
    s.local = Math.max(.3 * loud, percentile(slots.slice(a, b).map(x => x.strength), .88));
  }
  for (const s of slots) s.power = Math.min(1.3, s.strength / s.local);

  // Stejné takty (opakovaný riff) mají dostat stejné noty
  const bars = [];
  for (const s of slots) (bars[s.bar] ??= { slots: [], shape: new Float32Array(BEATS_IN_BAR * (2 * division + 12)) }).slots.push(s);
  const bases = bars.map((bar, i) => {
    if (!bar) return i;
    for (const s of bar.slots) { bar.shape[2 * s.step] = Math.min(1.3, s.mid / s.local); bar.shape[2 * s.step + 1] = Math.min(1.3, s.low / s.local) }
    for (let q = 0; q < BEATS_IN_BAR; q++) {
      const chord = chords[(i - 1) * BEATS_IN_BAR + first + q], size = chord && Math.hypot(...chord);
      if (size) chord.forEach((v, n) => { bar.shape[BEATS_IN_BAR * 2 * division + 12 * q + n] = 1.1 * v / size });
    }
    let same = i, best = SAME_BAR;
    for (let j = 0; j < i; j++) if (bars[j] && bars[j].base === j) {
      const v = similarity(bar.shape, bars[j].shape);
      if (v > best) { best = v; same = j }
    }
    return bar.base = same;
  });
  const shared = new Map();
  for (const s of slots) { const key = bases[s.bar] * 100 + s.step, x = shared.get(key) ?? { sum: 0, n: 0 }; x.sum += s.power; x.n++; shared.set(key, x) }
  for (const s of slots) {
    const { sum, n } = shared.get(bases[s.bar] * 100 + s.step), power = .35 * s.power + .65 * sum / n;
    s.gain = s.power < AUDIBLE ? 0 : power * PLACES[level][s.place] - THRESHOLDS[level];
  }

  const picked = choose(slots, gap * .93);
  const tones = followMelody(picked.map((s, i) => listen.pitches(s.time, Math.max(.07, Math.min(.18, (picked[i + 1]?.time ?? Infinity) - s.time)))));
  const notes = picked.map((s, i) => ({ at: s.time, len: Math.max(.15, Math.min(.9, (picked[i + 1]?.time ?? duration) - s.time)), midi: tones[i].midi || 64, trust: tones[i].trust }));

  // Struny se určují dvakrát: napoprvé samostatně, napodruhé opakované takty převezmou struny prvního
  const free = assignLanes(notes, []), known = new Map();
  picked.forEach((s, i) => { const key = bases[s.bar] * 100 + s.step; if (!known.has(key)) known.set(key, free[i]) });
  const lanes = assignLanes(notes, picked.map((s, i) => s.bar === bases[s.bar] ? free[i] : known.get(bases[s.bar] * 100 + s.step)));
  return { notes: notes.map(({ at, len, midi }, i) => ({ at, len, midi, lane: lanes[i] })), bpm: Math.round(60 / length) };
}
