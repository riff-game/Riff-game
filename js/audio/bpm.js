export function estimateBpm(buf) {
  const data = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const hop = Math.max(1, Math.round(sr / 100));
  const frames = Math.min(
    Math.floor(data.length / hop),
    9000
  );

  if (frames < 800) return null;

  const flux = new Float32Array(frames);
  let previous = 0;

  for (let i = 0; i < frames; i++) {
    let energy = 0;

    for (let j = 0; j < hop; j++) {
      const sample = data[i * hop + j];
      energy += sample * sample;
    }

    energy = Math.sqrt(energy / hop);
    flux[i] = Math.max(0, energy - previous);
    previous = energy;
  }

  const mean = flux.reduce((a, b) => a + b, 0)
    / flux.length;

  for (let i = 0; i < flux.length; i++) {
    flux[i] = Math.max(0, flux[i] - mean);
  }

  const rate = sr / hop;
  const minLag = Math.floor(rate * 60 / 200);
  const maxLag = Math.ceil(rate * 60 / 60);

  const scores = new Float64Array(maxLag + 1);
  let bestLag = 0;
  let bestScore = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let xy = 0;
    let xx = 0;
    let yy = 0;

    for (let i = lag; i < frames; i++) {
      const x = flux[i];
      const y = flux[i - lag];

      xy += x * y;
      xx += x * x;
      yy += y * y;
    }

    const score = xy / Math.sqrt(xx * yy + 1e-12);

    scores[lag] = score;

    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  if (!bestLag || bestScore < .2) return null;

  for (let factor = 3; factor >= 2; factor--) {
    const target = bestLag / factor;

    if (target < minLag) continue;

    const start = Math.max(minLag, Math.floor(target) - 2);
    const end = Math.min(maxLag, Math.ceil(target) + 2);

    let peak = 0;
    let peakLag = 0;

    for (let lag = start; lag <= end; lag++) {
      if (scores[lag] > peak) {
        peak = scores[lag];
        peakLag = lag;
      }
    }

    const combined = peakLag
      ? peak + Math.max(
          scores[peakLag - 1] || 0,
          scores[peakLag + 1] || 0
        )
      : 0;

    if (peakLag && combined >= bestScore * .85) {
      return Math.round(60 * rate / peakLag);
    }
  }

  return Math.round(60 * rate / bestLag);
}
