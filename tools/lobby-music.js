// Skladba do menu a její vykreslení do souboru. Spouští se ze stránky tools/lobby-music.html,
// hra samotná používá jen hotový assets/music/lobby.mp3.
import { RACK_PRESETS } from '../js/config.js';
import { createAmp } from '../js/audio/amp.js';
import { riff } from '../js/audio/strings.js';
import { tone } from '../js/audio/drums.js';
import { LOBBY_BPM, LOBBY_BARS, LOBBY_MARGIN } from '../js/audio/lobby.js';

const RATE = 48000, PEAK = .8;
const BEAT = 60 / LOBBY_BPM, BARS = LOBBY_BARS, LENGTH = BARS * 4 * BEAT;
const TAIL = 3;                 // s, dozvuk se přimíchá zpátky na začátek smyčky

// Em C G D | Em C Am H: [základní tón basy, tóny rozkladu]
const CHORDS = {
  Em: [28, [52, 59, 64, 67, 71]], C: [36, [55, 60, 64, 67, 72]], G: [31, [55, 59, 62, 67, 71]],
  D: [38, [57, 62, 66, 69, 74]], Am: [33, [57, 60, 64, 69, 72]], B: [35, [54, 59, 63, 66, 71]],
};
const PROGRESSION = ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'B'];
const PICKING = [0, 2, 3, 4, 3, 2, 3, 1]; // osminy rozkladu
// Sólo v druhé polovině: [doba od začátku poloviny, MIDI, délka v dobách]
const LEAD = [
  [0, 76, 1.5], [1.5, 79, .5], [2, 78, 1], [3, 76, 1], [4, 72, 2.5], [6.5, 74, .5], [7, 76, 1],
  [8, 74, 1.5], [9.5, 71, .5], [10, 74, 2], [12, 69, 1.5], [13.5, 71, .5], [14, 74, 1], [15, 78, 1],
  [16, 79, 1.5], [17.5, 78, .5], [18, 76, 1], [19, 74, 1], [20, 76, 2.5], [22.5, 74, .5], [23, 72, 1],
  [24, 72, 1], [25, 76, 1], [26, 81, 2], [28, 78, 2], [30, 75, 1], [31, 71, 1],
];

function noise(to, t, len, vol, cut) {
  const { ac } = to, size = Math.ceil(ac.sampleRate * len);
  const buffer = ac.createBuffer(1, size, ac.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
  s.buffer = buffer; f.type = 'highpass'; f.frequency.value = cut; v.gain.value = vol;
  s.connect(f).connect(v).connect(to.out); s.start(t);
}

function arrange(ac) {
  const mix = value => { const g = ac.createGain(); g.gain.value = value; g.connect(ac.destination); return g };
  const kit = { ac, out: mix(.9) }, bass = { ac, out: mix(.8) };
  const clean = { ac, amp: createAmp(ac, mix(.55), RACK_PRESETS.Clean).input };
  const lead = { ac, amp: createAmp(ac, mix(.42), { ...RACK_PRESETS.Rock, delayTime: 4.5, delayMix: 3, reverbOn: 1 }).input };

  for (let bar = 0; bar < BARS; bar++) {
    const start = bar * 4 * BEAT, [root, notes] = CHORDS[PROGRESSION[bar % 8]];
    const at = beats => start + beats * BEAT;
    PICKING.forEach((note, i) => riff(notes[note] + 12, BEAT * .9, at(i / 2), clean));

    // Basa a bicí nastupují postupně, ať má smyčka vývoj
    if (bar >= 2) {
      const f = 440 * 2 ** ((root - 69) / 12);
      for (const [b, len, octave] of [[0, 1.4, 1], [1.5, .4, 1], [2, .9, 1], [3, .4, 1], [3.5, .4, 2]]) {
        tone(at(b), f * octave, f * octave * .998, len * BEAT, .55, 'triangle', bass);
        tone(at(b), f * octave * 2, f * octave * 2, len * BEAT * .6, .12, 'sawtooth', bass);
      }
    }
    if (bar >= 4) {
      for (const b of bar % 2 ? [0, 1.5, 2.5] : [0, 2.5]) tone(at(b), 150, 42, .2, .6, 'sine', kit);
      for (const b of [1, 3]) { tone(at(b), 210, 130, .13, .35, 'triangle', kit); noise(kit, at(b), .2, .4, 1400) }
      if (bar % 8 === 7) for (const b of [3.25, 3.5, 3.75]) noise(kit, at(b), .12, .3, 1000);
    }
    if (bar >= 1) for (let i = 0; i < 8; i++) noise(kit, at(i / 2), i % 4 === 3 ? .12 : .045, i % 2 ? .07 : .12, 7500);
  }
  for (const [b, midi, len] of LEAD) riff(midi, len * BEAT, (BARS / 2 * 4 + b) * BEAT, lead);
}

// Smyčka s okrajem na obou stranách. Okraj opakuje sousední konec, takže smyčka navazuje
// i po kompresi, která na začátek souboru přidá pár milisekund ticha.
export async function renderLobby() {
  const size = Math.round(LENGTH * RATE), margin = Math.round(LOBBY_MARGIN * RATE);
  const ac = new OfflineAudioContext(2, size + TAIL * RATE, RATE);
  arrange(ac);
  const full = await ac.startRendering();
  const channels = [0, 1].map(ch => {
    const d = full.getChannelData(ch), loop = d.slice(0, size);
    for (let i = size; i < d.length; i++) loop[i - size] += d[i];
    return loop;
  });
  let peak = 0;
  for (const d of channels) for (const x of d) peak = Math.max(peak, Math.abs(x));
  return { rate: RATE, channels: channels.map(d => Float32Array.from({ length: size + 2 * margin }, (_, i) => d[(i - margin + size) % size] / peak * PEAK)) };
}

export function wavFile({ rate, channels }) {
  const frames = channels[0].length, bytes = frames * channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + bytes, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, bytes, true);
  for (let i = 0; i < frames; i++) channels.forEach((d, ch) => view.setInt16(44 + (i * channels.length + ch) * 2, d[i] * 32767, true));
  return new Blob([view], { type: 'audio/wav' });
}
