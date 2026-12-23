// Odhad tempa z časů nástupů (offline, jen pro nástroj add-song).
// Pro každé tempo v rozsahu spočítá fázovou koherenci nástupů vůči mřížce doby.
// Koherence 1 = všechny nástupy dopadají na stejnou fázi mřížky. Je to odhad, ne jistota.
export function estimateBpm(onsets, { min = 60, max = 200, step = 0.5, minOnsets = 8, minCoherence = 0.2 } = {}) {
  if (onsets.length < minOnsets) return { bpm: null, coherence: 0 };
  let best = { bpm: null, coherence: 0 };
  for (let bpm = min; bpm <= max; bpm += step) {
    const period = 60 / bpm;
    let re = 0, im = 0;
    for (const t of onsets) {
      const a = 2 * Math.PI * t / period;
      re += Math.cos(a); im += Math.sin(a);
    }
    const c = Math.hypot(re, im) / onsets.length;
    if (c > best.coherence) best = { bpm, coherence: c };
  }
  const coherence = Math.round(best.coherence * 1000) / 1000;
  return best.coherence >= minCoherence ? { bpm: best.bpm, coherence } : { bpm: null, coherence };
}
