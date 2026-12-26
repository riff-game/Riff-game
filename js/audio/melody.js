// Melodie: jaký tón v daném místě nově zazněl a na kterou strunu patří
import { createFft, hann } from './spectrum.js';

const SIZE = 4096, LOWEST = 45, HIGHEST = 86, HARMONICS = 6, CHOICES = 5;
const LANES = 5;

export function createListener(d, sr) {
  const fft = createFft(SIZE), re = new Float32Array(SIZE), im = new Float32Array(SIZE), windows = new Map();
  const bin = midi => 440 * 2 ** ((midi - 69) / 12) * SIZE / sr;

  // Spektrum úseku začínajícího v čase t; krátký úsek se doplní tichem
  function spectrum(t, seconds) {
    const n = Math.min(SIZE, Math.round(seconds * sr)), start = Math.round(t * sr);
    if (!windows.has(n)) windows.set(n, hann(n));
    const w = windows.get(n);
    re.fill(0); im.fill(0);
    for (let i = 0; i < n; i++) re[i] = (d[start + i] || 0) * w[i];
    fft(re, im);
    return Float32Array.from({ length: SIZE / 2 }, (_, k) => Math.sqrt(Math.hypot(re[k], im[k]) * 2 / n));
  }

  // Tóny jako vrcholy nad okolím; rovný šum bicích se tím odečte
  function peaks(mag) {
    const out = new Float32Array(mag.length), reach = 12;
    let sum = 0;
    for (let k = 0; k < mag.length; k++) {
      sum += (mag[k + reach] || 0) - (mag[k - reach - 1] || 0);
      const level = sum / (2 * reach + 1);
      if (k > 1 && mag[k] >= mag[k - 1] && mag[k] >= mag[k + 1]) out[k] = Math.max(0, mag[k] - 1.3 * level);
    }
    return out;
  }
  const near = (x, k) => { const r = Math.max(1, Math.round(k * .018)), c = Math.round(k); let m = 0; for (let i = c - r; i <= c + r; i++) m = Math.max(m, x[i] || 0); return m };

  return {
    // Nejpravděpodobnější tóny: [{ midi, weight 0–1 }]
    pitches(t, length) {
      const after = spectrum(t + .02, length), before = spectrum(t - .01 - length, length);
      const fresh = peaks(after.map((v, k) => Math.max(0, v - .5 * before[k])));
      const all = [];
      for (let midi = LOWEST; midi <= HIGHEST; midi++) {
        const f = bin(midi), own = near(fresh, f);
        let sum = 0;
        for (let h = 1; h <= HARMONICS; h++) sum += .88 ** (h - 1) * near(fresh, h * f);
        const half = near(fresh, 1.5 * f) + near(fresh, 2.5 * f); // tón o oktávu níž by měl i tyhle složky
        all.push({ midi, weight: (sum - .4 * half) * (own > 0 ? 1 : .35) });
      }
      const best = all.filter((p, i) => p.weight > 0 && p.weight >= (all[i - 1]?.weight ?? 0) && p.weight >= (all[i + 1]?.weight ?? 0))
        .sort((a, b) => b.weight - a.weight).slice(0, CHOICES);
      const level = after.reduce((s, v) => s + v, 0) / after.length;
      const trust = best.length ? Math.min(1, best[0].weight / (level * 22 + 1e-6)) : 0;
      return best.map(p => ({ midi: p.midi, weight: p.weight / best[0].weight, trust }));
    },
    // Podíl dvanácti tónů v úseku, pro porovnání taktů
    chroma(t, length) {
      const x = peaks(spectrum(t, length)), out = new Float32Array(12);
      for (let k = Math.ceil(bin(40)); k < bin(90); k++) if (x[k]) out[(Math.round(69 + 12 * Math.log2(k * sr / SIZE / 440)) + 120) % 12] += x[k];
      return out;
    },
  };
}

// Obecný Viterbi: options[i] = možnosti, cost(i, možnost), step(i, předchozí, možnost). Vrací vybrané možnosti.
function cheapest(options, cost, step) {
  const back = [];
  let sums = [];
  options.forEach((now, i) => {
    back[i] = [];
    sums = now.map((o, k) => {
      let best = Infinity;
      if (!i) best = 0; else options[i - 1].forEach((p, j) => { const v = sums[j] + step(i, p, o); if (v < best) { best = v; back[i][k] = j } });
      return best + cost(i, o);
    });
  });
  const picked = [];
  for (let i = options.length - 1, k = sums.indexOf(Math.min(...sums)); i >= 0; k = back[i][k], i--) picked[i] = options[i][k];
  return picked;
}

// Z možností u každé noty vybere plynulou melodii: skoky o oktávu a víc bývají omyl
export function followMelody(candidates) {
  const options = candidates.map(c => c.length ? c : [{ midi: 0, weight: 1, trust: 0 }]);
  return cheapest(options, (i, o) => 3 * (1 - o.weight),
    (i, p, o) => p.midi && o.midi ? Math.min(1.2, Math.max(0, Math.abs(p.midi - o.midi) - 4) * .09) : 0);
}

// Struny podle melodie: výš = víc vpravo, stejný tón = stejná struna. hints[i] = struna z dřívějšího stejného taktu.
export function assignLanes(notes, hints) {
  const lanes = [0, 1, 2, 3, 4];
  const targets = notes.map((n, i) => {
    // Poloha tónu mezi tóny v okolí, aby se využilo všech pět strun
    const around = [];
    for (let j = Math.max(0, i - 24); j < Math.min(notes.length, i + 25); j++) if (notes[j].trust > .15) around.push(notes[j].midi);
    const unique = [...new Set(around)].sort((a, b) => a - b), last = unique.length - 1;
    if (last < 1 || !unique.includes(n.midi)) return 2;
    const rank = midi => around.filter(m => m < midi).length + around.filter(m => m === midi).length / 2;
    const place = (rank(n.midi) - rank(unique[0])) / (rank(unique[last]) - rank(unique[0]));
    return 2 + (place - .5) * Math.min(LANES - 1, last + .5); // málo různých tónů = jen prostřední struny
  });
  return cheapest(notes.map(() => lanes), (i, lane) => {
    const n = notes[i], hint = hints[i];
    return hint !== undefined ? 6 * Math.abs(lane - hint) : (.25 + n.trust) * .5 * (lane - targets[i]) ** 2;
  }, (i, p, lane) => {
    const a = notes[i - 1], b = notes[i], move = lane - p;
    if (Math.min(a.trust, b.trust) < .15) return move ? .1 * Math.abs(move) : .5; // samé bicí: jemně střídat
    const dir = Math.sign(b.midi - a.midi);
    if (!dir) return move ? 2.2 : 0;
    const want = Math.min(LANES - 1, Math.abs(b.midi - a.midi) > 7 ? 2 : 1);
    return Math.sign(move) === dir ? .12 * Math.abs(Math.abs(move) - want) : move ? 2.6 : 1.4;
  });
}
