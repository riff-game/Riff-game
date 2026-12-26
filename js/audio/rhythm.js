// Rytmus skladby: kde zní údery, jaké má tempo a kde leží doby
import { eachSpectrum } from './spectrum.js';

const SIZE = 1024, HOP = 220;       // při 22 kHz okno 46 ms, krok 10 ms
const BANDS = 44, LOW_HZ = 40, HIGH_HZ = 9500;
const LAG = 2;                      // s kolika snímky zpět se hlasitost pásma porovnává
const LATE = .003;                  // s, o kolik vrchol předbíhá skutečný začátek tónu
const TEMPO_CENTER = .5, TEMPO_SPREAD = .85; // nejběžnější délka doby (s) a tolerance v oktávách
const TIGHT = 260;                  // jak pevně doby drží tempo

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function smoothMean(x, radius) {
  const out = new Float32Array(x.length);
  let sum = 0;
  for (let i = -radius; i < x.length; i++) {
    sum += (x[i + radius] || 0) - (x[i - radius - 1] || 0);
    if (i >= 0) out[i] = sum / (Math.min(x.length - 1, i + radius) - Math.max(0, i - radius) + 1);
  }
  return out;
}

// Síla nástupů v čase (100× za sekundu): zvlášť hluboké bicí a basa, střed s kytarou a zpěvem, činely
export function onsets(d, sr) {
  const edges = Array.from({ length: BANDS + 1 }, (_, b) => LOW_HZ * (HIGH_HZ / LOW_HZ) ** (b / BANDS) * SIZE / sr);
  const from = [], to = [];
  for (let b = 0; b < BANDS; b++) { from[b] = Math.max(1, Math.round(edges[b]), b && from[b - 1]); to[b] = Math.max(from[b] + 1, Math.round(edges[b + 1])) }
  const hz = b => LOW_HZ * (HIGH_HZ / LOW_HZ) ** ((b + .5) / BANDS);
  const kind = Array.from({ length: BANDS }, (_, b) => hz(b) < 160 ? 0 : hz(b) < 3200 ? 1 : 2);
  const count = [0, 1, 2].map(k => kind.filter(x => x === k).length);

  const history = Array.from({ length: LAG + 1 }, () => new Float32Array(BANDS));
  const total = Math.floor(d.length / HOP), bands = [0, 1, 2].map(() => new Float32Array(total));
  eachSpectrum(d, SIZE, HOP, (i, mag) => {
    const now = history[i % (LAG + 1)], before = history[(i + 1) % (LAG + 1)];
    const old = before.slice();
    for (let b = 0; b < BANDS; b++) {
      let sum = 0;
      for (let k = from[b]; k < to[b]; k++) sum += mag[k];
      now[b] = Math.log1p(12 * sum / (to[b] - from[b]));
      if (i < LAG) continue;
      // Sousední pásma se berou v úvahu, aby vibrato nevypadalo jako nové tóny
      const rise = now[b] - Math.max(old[b], old[b - 1] ?? 0, old[b + 1] ?? 0);
      if (rise > 0) bands[kind[b]][i] += rise / count[kind[b]];
    }
  });
  const rate = sr / HOP, clean = x => {
    const mean = smoothMean(x, Math.round(.35 * rate));
    return x.map((v, i) => Math.max(0, v - mean[i]));
  };
  const [low, mid, high] = bands.map(clean);
  return { rate, low, mid, high, all: mid.map((v, i) => v + .7 * low[i] + .45 * high[i]) };
}

const at = (x, i) => { const k = Math.floor(i), f = i - k; return (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f };

// Délka doby ve snímcích: jak dobře se nástupy opakují po jedné, dvou a čtyřech dobách
function beatLength(x, rate) {
  const longest = Math.min(x.length - 1, Math.ceil(5 * rate)), auto = new Float32Array(longest + 2);
  for (let lag = 1; lag <= longest; lag++) {
    let sum = 0;
    for (let i = lag; i < x.length; i++) sum += x[i] * x[i - lag];
    auto[lag] = sum / (x.length - lag);
  }
  const peak = i => Math.max(at(auto, i - .6), at(auto, i), at(auto, i + .6));
  let best = 0, period = TEMPO_CENTER * rate;
  for (let p = .29 * rate; p <= 1.2 * rate; p *= 1.004) {
    const prior = Math.exp(-.5 * (Math.log2(p / rate / TEMPO_CENTER) / TEMPO_SPREAD) ** 2);
    const score = prior * (peak(p) + .8 * peak(2 * p) + .7 * peak(4 * p) + .3 * peak(3 * p) + .35 * peak(p / 2));
    if (score > best) { best = score; period = p }
  }
  // Zpřesnění podle osmi dob
  let fine = 0, exact = period;
  for (let p = period * .985; p <= period * 1.015; p *= 1.0005) {
    if (8 * p > longest) break;
    const score = at(auto, 8 * p) + at(auto, 4 * p);
    if (score > fine) { fine = score; exact = p }
  }
  return exact;
}

// Doby v sekundách. Drží se tempa, ale přizpůsobí se hráčům, kteří zrychlují nebo zpomalují.
export function findBeats({ all, low, rate }, duration) {
  const x = smoothMean(all.map((v, i) => v + .8 * low[i]), 1);
  const spread = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) || 1;
  const period = beatLength(x, rate), score = new Float32Array(x.length), from = new Int32Array(x.length).fill(-1);
  const near = Math.round(period * .6), far = Math.round(period * 1.7);
  for (let i = 0; i < x.length; i++) {
    let best = 0;
    for (let lag = near; lag <= far && lag <= i; lag++) {
      const v = score[i - lag] - TIGHT / 100 * 10 * Math.log(lag / period) ** 2;
      if (v > best) { best = v; from[i] = i - lag }
    }
    score[i] = best + Math.min(4, x[i] / spread);
  }
  let end = x.length - 1;
  for (let i = Math.max(0, x.length - Math.round(period)); i < x.length; i++) if (score[i] > score[end]) end = i;
  const found = [];
  for (let i = end; i >= 0; i = from[i]) found.unshift(i / rate + LATE);

  // Vyhlazení: každá doba leží na přímce proložené sousedy
  const beats = found.map((_, i) => {
    const a = Math.max(0, i - 4), b = Math.min(found.length - 1, i + 4), n = b - a + 1;
    let mx = 0, my = 0, xy = 0, xx = 0;
    for (let j = a; j <= b; j++) { mx += j / n; my += found[j] / n }
    for (let j = a; j <= b; j++) { xy += (j - mx) * (found[j] - my); xx += (j - mx) ** 2 }
    return n > 2 ? my + xy / xx * (i - mx) : found[i];
  });
  const length = period / rate;
  if (!beats.length) beats.push(0);
  while (beats[0] > length * .5) beats.unshift(beats[0] - (beats[1] - beats[0] || length));
  while (beats.at(-1) < duration) beats.push(beats.at(-1) + (beats.at(-1) - beats.at(-2) || length));
  return { beats, length };
}

// Nejsilnější nástup kolem času t: { time, strength }
export function onsetNear(x, rate, t, tolerance) {
  const from = Math.max(1, Math.round((t - LATE - tolerance) * rate)), to = Math.min(x.length - 2, Math.round((t - LATE + tolerance) * rate));
  let i = -1;
  for (let k = from; k <= to; k++) if (i < 0 || x[k] > x[i]) i = k;
  if (i < 0) return { time: t, strength: 0 };
  const bend = x[i - 1] - 2 * x[i] + x[i + 1], shift = bend < 0 ? clamp((x[i - 1] - x[i + 1]) / 2 / bend, -.5, .5) : 0;
  return { time: (i + shift) / rate + LATE, strength: x[i] };
}
