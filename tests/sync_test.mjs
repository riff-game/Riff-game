import { pathToFileURL } from 'node:url';
// Test synchronizace herních not a plánování zvuku.
// Běží v Node bez prohlížeče: AudioContext je nahrazen záznamovou atrapou, která si pamatuje časy start().
// Spuštění z kořene repozitáře: node tests/sync_test.mjs
import assert from 'assert';
import { fileURLToPath } from 'url';
import path from 'path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = p => import(pathToFileURL(path.join(root, 'js', p)).href);

// --- atrapa Web Audio API ---
const scheduled = []; // {kind: 'osc'|'src', t, buffer}
class Param { constructor(v = 0) { this.value = v } setValueAtTime() { return this } linearRampToValueAtTime() { return this } exponentialRampToValueAtTime() { return this } setTargetAtTime() { return this } cancelScheduledValues() { return this } }
const node = (extra = {}) => ({ connect(x) { return x }, disconnect() {}, gain: new Param(1), frequency: new Param(0), detune: new Param(0), delayTime: new Param(0), Q: new Param(1), ...extra });
class FakeAudioContext {
  constructor() { this.currentTime = 0; this.sampleRate = 22050; this.destination = {} }
  resume() { return Promise.resolve() }
  createGain() { return node({ context: this }) }
  createAnalyser() { return node() }
  createBiquadFilter() { return node() }
  createWaveShaper() { return node() }
  createDelay() { return node() }
  createConvolver() { return node() }
  createOscillator() { const n = node(); n.start = t => scheduled.push({ kind: 'osc', t }); n.stop = () => {}; return n }
  createBufferSource() { const n = node(); n.start = t => scheduled.push({ kind: 'src', t, buffer: n.buffer }); n.stop = () => {}; return n }
  createBuffer(ch, len, sr) {
    const channels = Array.from({ length: ch }, () => new Float32Array(len));
    return {
      duration: len / sr, length: len,
      numberOfChannels: ch, sampleRate: sr,
      getChannelData: i => channels[i]
    };
  }
}
globalThis.window = globalThis;
globalThis.AudioContext = FakeAudioContext;
const els = {};
globalThis.document = { getElementById: id => els[id] ||= { hidden: false, disabled: false, textContent: '', innerHTML: '', firstChild: { textContent: '' }, append() {} } };

const { state } = await mod('core/state.js');
const { playSong, play } = await mod('game/session.js');
const { press } = await mod('game/input.js');
const { compose } = await mod('game/compose.js');
const { START_DELAY, LEVELS, PERFECT_WINDOW, HIT_WINDOW } = await mod('config.js');
// Očekávané tolerance z herního návrhu. Test je zadává natvrdo (ne z konfigurace),
// aby změna tolerance v config.js selhala a musela být udělána vědomě.
const SPEC_HIT_WINDOW = 0.16, SPEC_PERFECT_WINDOW = 0.06;

const tick = () => new Promise(r => setTimeout(r, 0));
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('ok -', name) };

// Inicializace kontextu
await play([{ at: 0, len: 1, midi: 60, lane: 0 }], null, undefined);

// 1) Plán skladby podle tempa
const bpm = LEVELS[0][1];
const expectedLen = compose(0, 0).reduce((s, n) => s + n.len, 0) * 30 / bpm;
state.ac.currentTime = 10;
playSong(compose(0, 0), bpm); await tick();
ok('tolerance v config.js odpovídají specifikaci', () => {
  assert.strictEqual(HIT_WINDOW, SPEC_HIT_WINDOW);
  assert.strictEqual(PERFECT_WINDOW, SPEC_PERFECT_WINDOW);
});
ok('t0 = currentTime + START_DELAY', () => assert.strictEqual(state.t0, 10 + START_DELAY));
ok('délka skladby odpovídá součtu délek × 30/bpm', () => {
  const last = state.notes[state.notes.length - 1];
  assert.ok(Math.abs(last.at + last.len - expectedLen) < 1e-9);
});
ok('každá nota má t = t0 + at', () => state.notes.forEach(n => assert.strictEqual(n.t, state.t0 + n.at)));

// 2) Zásah přesně v čase noty
const first = state.notes[0];
scheduled.length = 0;
state.ac.currentTime = first.t;
press(first.lane);
ok('zásah přesně v čase noty = Perfect', () => assert.strictEqual(state.text, 'Perfect!'));
ok('tón se naplánuje přesně na čas noty', () => {
  const s = scheduled.find(e => e.kind === 'src');
  assert.ok(s, 'žádný zdroj tónu'); assert.strictEqual(s.t, first.t);
});
ok('combo 1 a kladné skóre po prvním zásahu', () => { assert.strictEqual(state.combo, 1); assert.ok(state.score > 0) });

// 3) Hranice tolerance
const n2 = state.notes[1];
state.ac.currentTime = n2.t + SPEC_PERFECT_WINDOW + .01;
press(n2.lane);
ok('mimo Perfect okno, uvnitř HIT_WINDOW = Good', () => assert.strictEqual(state.text, 'Good'));
const n3 = state.notes[2];
state.ac.currentTime = n3.t + SPEC_HIT_WINDOW + .01;
press(n3.lane);
ok('mimo HIT_WINDOW = Miss (combo se resetuje)', () => { assert.strictEqual(state.text, 'Miss'); assert.strictEqual(state.combo, 0) });
const n4 = state.notes[3];
state.ac.currentTime = n4.t - SPEC_HIT_WINDOW + .01;
press(n4.lane);
ok('těsně uvnitř okna před notou = zásah', () => assert.ok(n4.done));

// 4) Skladba s nahrávkou
const back = { duration: 10, numberOfChannels: 1, getChannelData: () => new Float32Array(100) };
state.ac.currentTime = 20; scheduled.length = 0;
await play([{ at: 0, len: 1, midi: 60, lane: 0 }, { at: 2, len: 1, midi: 62, lane: 1 }], back, 'inst');
ok('zdroj nahrávky začíná přesně v t0', () => {
  const srcs = scheduled.filter(e => e.kind === 'src');
  assert.ok(srcs.length >= 1);
  srcs.forEach(s => assert.strictEqual(s.t, state.t0));
});
ok('konec skladby = t0 + délka nahrávky + 1 s', () => assert.strictEqual(state.end, state.t0 + 10 + 1));

// 5) Vlastní skladba: bicí na mřížce tempa (Rock 120 bpm: úder 0.5 s, mřížka 0.25 s)
scheduled.length = 0; state.ac.currentTime = 0; state.my.style = 'Rock';
await play([{ at: 0, len: 1, midi: 60, lane: 0 }, { at: 8, len: 1, midi: 62, lane: 1 }], null, 'mine');
ok('bicí (osc) jsou na mřížce 0.25 s od t0', () => {
  const oscs = scheduled.filter(e => e.kind === 'osc');
  assert.ok(oscs.length > 0);
  oscs.forEach(o => { const q = (o.t - state.t0) / .25; assert.ok(Math.abs(q - Math.round(q)) < 1e-9, `mimo mřížku: ${q}`) });
});

// 6) Nahrávání: časy relativně k prvnímu stisku
state.rec = []; state.ac.currentTime = 100;
press(0); state.ac.currentTime = 101.5; press(1); state.ac.currentTime = 102.25; press(4);
ok('nahrané noty jsou relativní k prvnímu stisku (0, 1.5, 2.25)', () => {
  assert.deepStrictEqual(state.rec.map(n => n.at), [0, 1.5, 2.25]);
  assert.deepStrictEqual(state.rec.map(n => n.lane), [0, 1, 4]);
});

// 7) Bundlovaná skladba: offsetSec posouvá noty (ne audio), kladně i záporně
const { applyOffset } = await mod('songs/schema.js');
const base = [{ at: 1, len: 0.3, midi: 60 }, { at: 2, len: 0.3, midi: 62 }];
for (const off of [0.25, -0.25]) {
  state.ac.currentTime = 50; scheduled.length = 0;
  await play(applyOffset(base, off), back, 'inst');
  ok(`offset ${off}: noty na t0 + at + offset, audio na t0`, () => {
    state.notes.forEach((n, i) => assert.strictEqual(n.t, state.t0 + base[i].at + off));
    scheduled.filter(e => e.kind === 'src').forEach(s => assert.strictEqual(s.t, state.t0));
  });
}
ok('offset se nepropisuje do původního seznamu not', () => assert.strictEqual(base[0].at, 1));

// 8) Automatic guitar separation preserves catalog offset.
const { splitGuitar } = await mod('ui/playOptions.js');
const { analyse } = await mod('audio/analysis.js');
const { splitCenterSide } = await mod('audio/processing.js');
const { makeClickTrackSamples, CLICK_TRACK } = await import('./lib/synthetic.mjs');

const samples = makeClickTrackSamples();
const stereo = state.ac.createBuffer(2, samples.length, CLICK_TRACK.rate);
stereo.getChannelData(0).set(samples);
stereo.getChannelData(1).set(samples.map(x => -x));

const LEVEL = 3, detected = await analyse(splitCenterSide(stereo).gtr, LEVEL);
assert.ok(detected.length > 0, 'No guitar notes detected');

for (const off of [0.25, -0.25, 0]) {
  state.ac.currentTime = 50;
  scheduled.length = 0;
  await splitGuitar(stereo, applyOffset(detected, off), LEVEL, off);
  await tick();

  ok(`automatic guitar offset ${off}`, () => {
    assert.equal(state.notes.length, detected.length);
    state.notes.forEach((n, i) => {
      assert.ok(Math.abs(n.at - detected[i].at - off) < 1e-9);
      assert.ok(Math.abs(n.t - state.t0 - n.at) < 1e-9);
    });
    const sources = scheduled.filter(e => e.kind === 'src');
    assert.equal(sources.length, 2);
    sources.forEach(e => assert.equal(e.t, state.t0));
  });
}

const silentStereo = state.ac.createBuffer(
  2, samples.length, CLICK_TRACK.rate
);

for (const off of [0.25, -0.25]) {
  const fallback = applyOffset(detected, off);
  await splitGuitar(silentStereo, fallback, LEVEL, off);
  await tick();

  ok(`silent guitar fallback ${off}`, () => {
    assert.deepStrictEqual(
      state.notes.map(n => n.at),
      fallback.map(n => n.at)
    );
  });
}

const invalidOffset = -0.6;
const validFallback = [{ at: 1, len: 0.3, midi: 60, lane: 0 }];

await splitGuitar(stereo, validFallback, LEVEL, invalidOffset);
await tick();

ok('invalid shifted guitar notes use fallback', () => {
  assert.deepStrictEqual(
    state.notes.map(n => n.at),
    validFallback.map(n => n.at)
  );
});

console.log(`\n${pass} synchronizačních testů prošlo`);
