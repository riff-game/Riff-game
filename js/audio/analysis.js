// Odhad not z nahrané skladby (detekce nástupů a výška tónu)
import { laneOf } from '../game/notes.js';

// Jediný algoritmus analýzy: používá ho běžná hra (runtime) i nástroj tools/add-song.mjs (offline).
// d: mono vzorky (Float32Array), sr: vzorkovací frekvence. Vrací noty {at, len, midi, lane} v sekundách.
export function analyseSamples(d, sr, gap) {
  const hop = 1024, e = [], list = [];
  for (let i = 0; i + hop < d.length; i += hop) { let s = 0; for (let j = i; j < i + hop; j++) s += d[j] * d[j]; e.push(Math.sqrt(s / hop)) }
  const flux = e.map((v, i) => Math.max(0, v - (e[i - 1] || 0)));
  let prev = -1;
  for (let i = 2; i < flux.length - 2; i++) {
    const near = flux.slice(Math.max(0, i - 20), i + 20), mean = near.reduce((a, b) => a + b, 0) / near.length, at = i * hop / sr;
    if (flux[i] > mean * 1.8 && flux[i] > .008 && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && at - prev > gap) {
      list.push({ at, len: .3, midi: pitch(d, i * hop + hop, sr) }); prev = at;
    }
  }
  laneOf(list); return list;
}

// Runtime varianta pro AudioBuffer (první kanál)
export function analyse(buf, gap) {
  return analyseSamples(buf.getChannelData(0), buf.sampleRate, gap);
}

function pitch(d, start, sr) {
  const k = 4, r = sr / k, x = [];
  for (let i = 0; i < 1024; i++) x.push(d[start + i * k] || 0);
  let best = 0, lag = 0;
  for (let l = Math.floor(r / 700); l < r / 80; l++) {
    let c = 0, a = 0, b = 0;
    for (let i = 0; i < 600; i++) { c += x[i] * x[i + l]; a += x[i] * x[i]; b += x[i + l] * x[i + l] }
    const v = c / Math.sqrt(a * b + 1e-9);
    if (v > best + .02) { best = v; lag = l }
  }
  return lag ? Math.round(69 + 12 * Math.log2(r / lag / 440)) + 12 : 64;
}
