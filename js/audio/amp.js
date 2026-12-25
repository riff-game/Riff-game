// Kytarový řetězec: overdrive → zesilovač → reprobox → chorus → delay → reverb.
// Uzly existují pořád, vypnutý pedál má nulový podíl, takže se zvuk ladí za chodu bez praskání.
import { state } from '../core/state.js';
import { rack } from '../core/rack.js';

const SMOOTH = .02;
const OUTPUT = .3;
// Reproboxy 1×12, 2×12, 4×12: [dolní mez, rezonance (Hz, dB), výřez středů (dB), prezence (Hz, dB), horní mez]
const CABS = [[110, 160, 2, -1, 2400, 4, 4600], [90, 130, 3, -3, 2800, 4, 5000], [75, 105, 5, -4, 3200, 5, 4700]];

let live = null; // řetězec běžící hry

export const filter = biquad;

function biquad(type, f, q, gain, ac = state.ac) {
  const b = ac.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain || 0;
  return b;
}

function shaperOf(ac, drive, bias) {
  const s = ac.createWaveShaper(), curve = new Float32Array(2048);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(drive * (i / 1023.5 - 1) + bias) - Math.tanh(bias);
  s.curve = curve; s.oversample = '4x';
  return s;
}

const gainOf = (ac, value) => { const g = ac.createGain(); g.gain.value = value; return g };
const chain = (...list) => { list.reduce((a, b) => { a.connect(b); return b }); return list.at(-1) };

export function buildAmp() {
  live?.stop();
  live = createAmp(state.ac, state.guitar, rack);
  state.amp = live.input;
}

// Přenese hodnoty racku do běžícího řetězce
export function updateAmp() { live?.update() }

// Postaví řetězec v kontextu ac podle hodnot r (tvar jako RACK_PRESETS)
export function createAmp(ac, out, r) {
  const gain = (value = 1) => gainOf(ac, value), shaper = (...a) => shaperOf(ac, ...a), filter = (type, f, q, g) => biquad(type, f, q, g, ac);
  const n = {}, input = gain(.7);
  let reverbSize = -1, lfoRunning = false;

  // Overdrive: ořízne basy, zkreslí středy; čistá cesta vede kolem
  n.dry = gain(); n.push = gain(); n.tone = filter('lowpass', 3000, .6); n.level = gain();
  const guitarIn = filter('highpass', 90, .7), ampIn = gain();
  input.connect(guitarIn);
  chain(guitarIn, n.dry, ampIn);
  chain(guitarIn, filter('highpass', 420, .6), n.push, shaper(1, .25), n.tone, n.level, ampIn);

  // Zesilovač: předzesilovač, korekce, koncový stupeň
  n.gain = gain(); n.bass = filter('lowshelf', 160, .7); n.mid = filter('peaking', 650, .8);
  n.treble = filter('highshelf', 2200, .7); n.power = gain(); n.presence = filter('peaking', 3600, 1);
  const pre = chain(ampIn, n.gain, shaper(1, .5), filter('highpass', 60, .7), n.bass, n.mid, n.treble, n.power, shaper(1, .1), n.presence);

  // Reprobox
  n.cabLow = filter('highpass', 90, .7); n.cabBody = filter('peaking', 130, 1.4); n.cabScoop = filter('peaking', 420, 1);
  n.cabEdge = filter('peaking', 2800, 1.3); n.cabTop = filter('lowpass', 5000, .8); n.cabTop2 = filter('lowpass', 5000, .6);
  n.master = gain();
  const dry = chain(pre, n.cabLow, n.cabBody, n.cabScoop, n.cabEdge, n.cabTop, n.cabTop2, n.master);

  // Efekty: každý přidá svůj podíl k signálu, který dostal
  const withChorus = gain(), withDelay = gain();
  const chorus = ac.createDelay(), echo = ac.createDelay();
  chorus.delayTime.value = .018;
  n.lfo = ac.createOscillator(); n.depth = gain(); n.chorusMix = gain();
  n.lfo.connect(n.depth).connect(chorus.delayTime);
  dry.connect(withChorus); chain(dry, chorus, n.chorusMix, withChorus);

  n.echo = echo; n.repeats = gain(); n.delayMix = gain();
  withChorus.connect(withDelay); chain(withChorus, echo, n.delayMix, withDelay);
  chain(echo, filter('lowpass', 3200, .5), n.repeats, echo);

  n.room = ac.createConvolver(); n.reverbMix = gain();
  const limit = ac.createWaveShaper();
  limit.curve = Float32Array.from({ length: 2048 }, (_, i) => softLimit(i / 1023.5 - 1));
  withDelay.connect(limit); chain(withDelay, n.room, n.reverbMix, limit, out);

  function update(immediate = false) {
    const now = ac.currentTime;
    const set = (param, value) => { immediate ? param.value = value : param.setTargetAtTime(value, now, SMOOTH) };
    const db = (knob, range) => (knob - 5) / 5 * range;

    set(n.dry.gain, r.driveOn ? .25 : 1);
    set(n.push.gain, 1.5 * 1.42 ** r.drive);
    set(n.tone.frequency, 900 * 1.24 ** r.driveTone);
    set(n.level.gain, r.driveOn ? r.driveLevel / 10 : 0);

    set(n.gain.gain, .6 * 1.48 ** r.gain);
    set(n.power.gain, 1.6);
    set(n.bass.gain, db(r.bass, 9)); set(n.mid.gain, db(r.mid, 9)); set(n.treble.gain, db(r.treble, 10));
    set(n.presence.gain, db(r.presence, 7));
    set(n.master.gain, OUTPUT * (r.master / 5) ** 1.5 * makeup(r));

    const [low, bodyHz, body, scoop, edgeHz, edge, top] = CABS[r.cab];
    set(n.cabLow.frequency, low); set(n.cabBody.frequency, bodyHz); set(n.cabBody.gain, body); set(n.cabScoop.gain, scoop);
    set(n.cabEdge.frequency, edgeHz); set(n.cabEdge.gain, edge); set(n.cabTop.frequency, top); set(n.cabTop2.frequency, top);

    if (r.chorusOn && !lfoRunning) { n.lfo.start(); lfoRunning = true }
    set(n.lfo.frequency, .2 + r.chorusRate * .5);
    set(n.depth.gain, r.chorusDepth * .0006); set(n.chorusMix.gain, r.chorusOn ? .8 : 0);

    set(n.echo.delayTime, delayMs(r.delayTime) / 1000);
    set(n.repeats.gain, r.delayRepeats * .085); set(n.delayMix.gain, r.delayOn ? r.delayMix / 10 : 0);

    if (r.reverbOn && r.reverbSize !== reverbSize) { n.room.buffer = roomImpulse(ac, r.reverbSize); reverbSize = r.reverbSize }
    set(n.reverbMix.gain, r.reverbOn ? r.reverbMix / 10 : 0);
  }

  update(true);
  return { input, update, stop() { if (lfoRunning) n.lfo.stop() } };
}

// Do 0,6 nechá signál být, výš ho plynule zastaví pod 0,95, ať je rack jakkoli vytočený
function softLimit(x) {
  const over = Math.abs(x) - .6;
  return over <= 0 ? x : Math.sign(x) * (.6 + .35 * Math.tanh(over / .35));
}

// Dozvuk: šum s exponenciálním dozníváním, size 0–10 = 0,4–4 s
function roomImpulse(ac, size) {
  const seconds = .4 + size * .36, length = Math.round(ac.sampleRate * seconds);
  const ir = ac.createBuffer(2, length, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      low += (Math.random() * 2 - 1 - low) * (.7 - .5 * t); // výšky doznívají dřív
      d[i] = low * Math.exp(-6 * t);
    }
  }
  return ir;
}

// Vyrovnání hlasitosti: při malém zkreslení je zvuk tišší (křivky odpovídají měření úrovně v dB)
function makeup({ gain, driveOn }) {
  const quiet = 1 - gain / 10, loss = driveOn ? 9.8 * quiet ** 4 : 17.5 * quiet ** 2.1;
  return 10 ** ((loss * .8 - 5.5) / 20);
}

export const delayMs = knob => Math.round(60 + knob * 60);
