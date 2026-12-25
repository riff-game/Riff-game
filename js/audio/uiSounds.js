// Zvuky tlačítek: krátké kytarové tóny a cvaknutí nožního spínače, spočítané ve hře.
// Mají vlastní AudioContext, protože pauza ten herní uspí.
import { settings } from '../core/settings.js';

const E3 = 164.81, B3 = 246.94, E4 = 329.63; // základ a kvinta hudby v menu (e moll)

// Tlumená struna (Karplus-Strong); damp: 1 = zní dlouho, menší = dlaň na strunách; bright: ostrost trsátka 0–1
function pluck(out, rate, from, freq, damp, bright, gain, random) {
  const n = Math.round(rate / freq), line = new Float32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) { p += bright * (random() * 2 - 1 - p); line[i] = p }
  const mean = line.reduce((a, v) => a + v, 0) / n;
  for (let i = 0; i < n; i++) line[i] -= mean;
  for (let i = from, k = 0; i < out.length; i++, k = (k + 1) % n) {
    out[i] += line[k] * gain;
    line[k] = (line[k] + line[(k + 1) % n]) * .5 * damp;
  }
}

// Krátké cvaknutí: tlumené kmity s trochou šumu
function knock(out, rate, at, freq, decay, gain, random) {
  for (let i = Math.round(at * rate), t = 0; i < out.length; i++, t += 1 / rate) {
    out[i] += (Math.sin(2 * Math.PI * freq * t) * .7 + (random() * 2 - 1) * .5) * Math.exp(-t / decay) * gain;
  }
}

// [délka v s, hlasitost špičky, zkreslení, výroba]
export const SOUNDS = {
  click: [.16, .3, 2.2, (out, rate, random) => { knock(out, rate, 0, 1500, .003, .16, random); pluck(out, rate, 0, B3, .95, .16, 2.4, random) }],
  back: [.2, .32, 2.2, (out, rate, random) => { knock(out, rate, 0, 800, .004, .12, random); pluck(out, rate, 0, E3, .94, .07, 4, random) }],
  toggle: [.09, .26, 1.2, (out, rate, random) => { knock(out, rate, 0, 1700, .004, 1, random); knock(out, rate, .034, 950, .006, .8, random) }],
  start: [.75, .36, 5, (out, rate, random) => {
    [E3, B3, E4].forEach((freq, i) => pluck(out, rate, Math.round(i * .012 * rate), freq, .996, .25, 1.1, random));
  }],
};

// Náhoda se semínkem: zvuk je po každém načtení stejný
function seeded(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function renderSound(name, rate, random = seeded(7)) {
  const [length, level, drive, make] = SOUNDS[name], out = new Float32Array(Math.round(length * rate));
  make(out, rate, random);
  const fade = .4 * out.length;
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.tanh(out[i] * drive) * Math.min(1, (out.length - 1 - i) / fade) ** 2;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  return out.map(v => v / peak * level);
}

let ac = null;
const buffers = {};

function setup() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    for (const name of Object.keys(SOUNDS)) {
      const samples = renderSound(name, ac.sampleRate);
      buffers[name] = ac.createBuffer(1, samples.length, ac.sampleRate);
      buffers[name].getChannelData(0).set(samples);
    }
  }
  if (ac.state === 'suspended') ac.resume();
}

function play(name) {
  setup();
  if (!settings.volume) return;
  const source = ac.createBufferSource(), gain = ac.createGain();
  source.buffer = buffers[name];
  if (name !== 'start') source.playbackRate.value = .97 + Math.random() * .06; // ať opakované klikání nezní strojově
  gain.gain.value = settings.volume / 100;
  source.connect(gain).connect(ac.destination);
  source.start();
}

// Struny a křížky hrají samy, Ready jen přepíná
const SILENT = '.try-string, .acc-button';
const KINDS = [['toggle', '.footswitch, .cab, .ready-button, #music-toggle'], ['start', '.song-play.playable, .duel-side .song-play'], ['back', '.riff-back, #stop, #pause']];

export function setupUiSounds() {
  // Zvuk se připraví už při stisku, klepnutí pak zazní bez prodlevy
  addEventListener('pointerdown', e => { if (e.target.closest?.('button')) setup() }, { capture: true });
  addEventListener('click', e => {
    const button = e.target.closest?.('button');
    if (!button || button.disabled || button.matches(SILENT)) return;
    play(KINDS.find(([, selector]) => button.matches(selector))?.[0] ?? 'click');
  }, { capture: true });
}
