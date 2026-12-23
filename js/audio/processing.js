// Zpracování nahraných nahrávek: potlačení vokálů a rozdělení stereo kanálů
import { state } from '../core/state.js';

// Přibližné odstranění vokálů z plné směsi (vysoké frekvence z rozdílu kanálů, basy ze středu)
export function noVocals(b) {
  const ac = state.ac;
  const l = b.getChannelData(0), stereo = b.numberOfChannels > 1, r = b.getChannelData(stereo ? 1 : 0);
  const o = ac.createBuffer(1, b.length, b.sampleRate), d = o.getChannelData(0), k = 2 * Math.PI * 150 / b.sampleRate;
  let low = 0;
  for (let i = 0; i < d.length; i++) { low += k * ((l[i] + r[i]) / 2 - low); d[i] = stereo ? (l[i] - r[i]) * .7 + low : l[i] }
  return o;
}

// Střed (base) a rozdíl kanálů (gtr) jako dva mono buffery
export function splitCenterSide(buf) {
  const ac = state.ac;
  const l = buf.getChannelData(0), r = buf.getChannelData(1);
  const base = ac.createBuffer(1, buf.length, buf.sampleRate), gtr = ac.createBuffer(1, buf.length, buf.sampleRate);
  const b = base.getChannelData(0), g = gtr.getChannelData(0);
  for (let i = 0; i < b.length; i++) { b[i] = (l[i] + r[i]) / 2; g[i] = (l[i] - r[i]) / 2 }
  return { base, gtr };
}
