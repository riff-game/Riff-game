// Syntetická kapela pro zkoušku rozboru skladeb: bicí, basa, akordy a melodie se známými notami.
// Žádné nahrávky třetích stran. Vrací zvuk i pravdu: { samples, rate, beats, melody: [{ t, midi }], hits: [t] }
const RATE = 22050;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const SCALE = [0, 3, 5, 7, 10, 12, 15];

export function playBand({ bpm, bars = 16, seed = 1, start = .4, drift = 0, jitter = 0, drums = true, chords = true, bass = true, swing = false, fast = false, melodyVolume = .3, noise = .004, repeat = true, room = 0, vibrato = 0 }) {
  let s = seed * 7919 % 2147483647;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, pick = list => list[Math.floor(rnd() * list.length)];
  // Doby včetně postupného zrychlení
  const beats = [start];
  for (let i = 1; i <= bars * 4; i++) beats.push(beats.at(-1) + 60 / (bpm * (1 + drift * Math.sin(i / bars / 4 * Math.PI))));
  const at = b => { const i = Math.min(beats.length - 2, Math.floor(b)); return beats[i] + (beats[i + 1] - beats[i]) * (b - i) };
  const human = t => t + (rnd() - .5) * 2 * jitter;
  const samples = new Float32Array(Math.ceil((beats.at(-1) + 1) * RATE)), hits = [], accents = [], melody = [];
  const add = (t, len, fn) => { const from = Math.round(t * RATE), n = Math.min(samples.length - from, Math.round(len * RATE)); for (let i = 0; i < n; i++) samples[from + i] += fn(i / RATE, i) };
  // Tón s harmonickými, rychlým nástupem a dozvukem
  const tone = (t, midi, len, volume, bright) => {
    const f = hz(midi), phase = rnd() * 6;
    add(t, len + .05, x => { let v = 0; const w = f * (x + vibrato * Math.sin(2 * Math.PI * 5.5 * x) / 1000); for (let h = 1; h <= 8 && h * f < RATE / 2; h++) v += Math.sin(2 * Math.PI * h * w + phase * h) * bright ** (h - 1); return volume * v * Math.min(1, x / .006) * Math.exp(-x * 2.2) * (x > len ? Math.max(0, 1 - (x - len) / .05) : 1) });
  };
  const roots = [40, 43, 45, 38].map(r => r + Math.floor(rnd() * 3)), riffs = [];
  for (let bar = 0; bar < bars; bar++) {
    const root = roots[bar % 4], beat = bar * 4;
    if (drums) {
      for (const b of [0, 2, ...(bar % 2 ? [2.5] : [])]) { const t = human(at(beat + b)); hits.push(t); accents.push(t); add(t, .25, x => .75 * Math.sin(2 * Math.PI * (45 * x + 4 * (1 - Math.exp(-x * 30)))) * Math.exp(-x * 14)) }
      for (const b of [1, 3]) { const t = human(at(beat + b)); hits.push(t); accents.push(t); add(t, .2, x => ((rnd() - .5) * .8 + .3 * Math.sin(2 * Math.PI * 190 * x)) * Math.exp(-x * 20)) }
      for (let b = 0; b < 4; b++) for (const f of swing ? [0, 2 / 3] : [0, .5]) { const t = human(at(beat + b + f)); hits.push(t); let old = 0; add(t, .06, x => { const v = rnd() - .5, y = v - old; old = v; return .16 * y * Math.exp(-x * 70) }) }
    }
    if (bass) for (const b of [0, 1.5, 2, 3]) { const f = swing && b === 1.5 ? 1 + 2 / 3 : b, t = human(at(beat + f)); hits.push(t); tone(t, root - 12, .3, .22, .4) }
    if (chords) for (const b of [0, 2]) { const t = human(at(beat + b)); hits.push(t); for (const n of [0, 7, 12]) tone(t, root + n, 1.6 * 60 / bpm, .07, .6) }
    // Melodie: čtyřtaktový riff, který se vrací
    const id = bar % 4;
    if (!repeat || !riffs[id]) {
      const riff = []; let b = 0, k = 2 + Math.floor(rnd() * 3);
      while (b < 4) {
        const len = swing ? pick([1, 1, 2]) : fast ? pick([.25, .25, .5, .5]) : pick([.5, .5, 1, 1, 1.5]);
        riff.push([b, k, Math.min(len, 4 - b)]); b += len; k = Math.max(0, Math.min(6, k + pick([-2, -1, -1, 0, 1, 1, 2])));
      }
      riffs[id] = riff;
    }
    for (const [b, k, len] of riffs[id]) { const t = human(at(beat + b)), midi = roots[0] + 24 + SCALE[k]; hits.push(t); melody.push({ t, midi }); tone(t, midi, len * 60 / bpm * .9, melodyVolume, .55) }
  }
  // Dozvuk místnosti: několik zpožděných ozvěn
  if (room) for (const [ms, g] of [[31, .5], [47, .42], [71, .36], [103, .3], [149, .22]]) { const n = Math.round(ms * RATE / 1000); for (let i = n; i < samples.length; i++) samples[i] += samples[i - n] * g * room }
  for (let i = 0; i < samples.length; i++) samples[i] = Math.tanh(samples[i] + (rnd() - .5) * noise);
  return { samples, rate: RATE, beats, melody, accents: [...accents, ...melody.map(m => m.t)], hits: hits.sort((a, b) => a - b), bpm };
}

export const SONGS = {
  'rock 128': { bpm: 128, seed: 1 }, 'pop 92': { bpm: 92, seed: 2 }, 'metal 170': { bpm: 170, seed: 3, bars: 24 }, 'rychlý riff 110': { bpm: 110, seed: 4, fast: true },
  'balada 70 bez bicích': { bpm: 70, seed: 5, drums: false }, 'blues 84 triolové': { bpm: 84, seed: 6, swing: true },
  'živá kapela 112': { bpm: 112, seed: 7, drift: .05, jitter: .012 }, 'pozdní začátek 140': { bpm: 140, seed: 8, start: 3.37 },
  'šum 100': { bpm: 100, seed: 9, noise: .12 }, 'tichá melodie 120': { bpm: 120, seed: 10, melodyVolume: .13 }, 'bez opakování 104': { bpm: 104, seed: 11, repeat: false }, 'sál se zpěvem 118': { bpm: 118, seed: 13, room: .7, vibrato: 1, jitter: .01, noise: .03 }, 'živý klub 96': { bpm: 96, seed: 14, room: .9, vibrato: .8, drift: .04, jitter: .015, noise: .05, fast: true },
  'jen bicí 125': { bpm: 125, seed: 12, bass: false, chords: false, melodyVolume: 0 },
};
