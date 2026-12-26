// Rychlá Fourierova transformace a příprava zvuku pro rozbor skladby. Čisté funkce bez Web Audio.

// Komplexní FFT na místě, n = mocnina dvou
export function createFft(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), order = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n) }
  for (let i = 1; i < n; i++) order[i] = order[i >> 1] >> 1 | (i & 1 ? n / 2 : 0);
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = order[i];
      if (j > i) { const a = re[i], b = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = a; im[j] = b }
    }
    for (let half = 1; half < n; half *= 2) {
      const step = n / 2 / half;
      for (let from = 0; from < n; from += 2 * half) for (let k = 0; k < half; k++) {
        const a = from + k, b = a + half, c = cos[k * step], s = sin[k * step];
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  };
}

export const hann = n => Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n));

// Spektra po sobě jdoucích oken se středem v i * hop. Jedna FFT zvládne dvě okna naráz.
export function eachSpectrum(d, size, hop, onFrame) {
  const fft = createFft(size), window = hann(size), re = new Float32Array(size), im = new Float32Array(size);
  const first = new Float32Array(size / 2), second = new Float32Array(size / 2), frames = Math.floor(d.length / hop);
  for (let i = 0; i < frames; i += 2) {
    const a = i * hop - size / 2, b = a + hop;
    for (let j = 0; j < size; j++) { re[j] = (d[a + j] || 0) * window[j]; im[j] = (d[b + j] || 0) * window[j] }
    fft(re, im);
    first[0] = second[0] = 0;
    for (let k = 1; k < size / 2; k++) {
      const m = size - k;
      first[k] = Math.hypot(re[k] + re[m], im[k] - im[m]) / 2;
      second[k] = Math.hypot(im[k] + im[m], re[m] - re[k]) / 2;
    }
    onFrame(i, first);
    if (i + 1 < frames) onFrame(i + 1, second);
  }
  return frames;
}

const isSilent = x => { for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 1e-4) return false; return true };

// Mono kolem 22 kHz se srovnanou hlasitostí
export function prepare(channels, sr) {
  const step = Math.max(1, Math.round(sr / 22050)), taps = step === 1 ? 1 : 12 * step + 1, mid = taps >> 1;
  const low = Float32Array.from({ length: taps }, (_, i) => {
    const x = i - mid, cut = .9 / step;
    return step === 1 ? 1 : (x ? Math.sin(Math.PI * cut * x) / (Math.PI * x) : cut) * (.54 + .46 * Math.cos(Math.PI * x / mid));
  });
  let source = channels[0];
  if (channels.length > 1) {
    const [left, right] = channels;
    source = new Float32Array(left.length);
    for (let i = 0; i < left.length; i++) source[i] = (left[i] + right[i]) / 2;
  }
  if (isSilent(source)) source = channels[0]; // kanály v protifázi se v součtu vyruší
  const d = new Float32Array(Math.floor(source.length / step));
  let power = 0;
  for (let i = 0; i < d.length; i++) {
    const at = i * step - mid, from = Math.max(0, -at), to = Math.min(taps, source.length - at);
    let sum = 0;
    for (let j = from; j < to; j++) sum += low[j] * source[at + j];
    d[i] = sum; power += sum * sum;
  }
  const gain = .1 / (Math.sqrt(power / d.length) || 1);
  for (let i = 0; i < d.length; i++) d[i] *= gain;
  return { d, sr: sr / step, silent: !(power > 1e-9 * d.length) };
}
