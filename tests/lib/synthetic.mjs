// Syntetické testovací audio. Žádné nahrávky třetích stran.
// Klikovací stopa 120 BPM: 0.5 s ticha na začátku, pak klik každých 0.5 s (první na 0.5 s,
// poslední na 9.5 s), celková délka 10 s. Mono, 16bit, 44 100 Hz.
export const CLICK_TRACK = { bpm: 120, durationSec: 10, firstClickSec: 0.5, rate: 44100 };

export function makeClickTrackSamples() {
  const { durationSec, firstClickSec, rate } = CLICK_TRACK;
  const n = Math.round(durationSec * rate);
  const out = new Float32Array(n);
  const clickLen = Math.round(0.06 * rate);
  for (let t = firstClickSec; t < durationSec - 0.4; t += 0.5) {
    const start = Math.round(t * rate);
    for (let i = 0; i < clickLen && start + i < n; i++) {
      const env = Math.exp(-i / (0.012 * rate));
      out[start + i] += 0.8 * env * Math.sin(2 * Math.PI * 1000 * i / rate);
    }
  }
  return out;
}

export function makeClickTrackWav() {
  const samples = makeClickTrackSamples();
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s * 32767))), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(CLICK_TRACK.rate, 24); header.writeUInt32LE(CLICK_TRACK.rate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// CLI: node tests/lib/synthetic.mjs > click.wav  (WAV na stdout, bez dočasných souborů)
import { fileURLToPath } from 'url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.stdout.write(makeClickTrackWav());
}
