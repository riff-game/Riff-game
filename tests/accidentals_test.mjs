import { pathToFileURL } from 'node:url';
// Křížky a béčka, předvolby racku a zápis MIDI. Spuštění z kořene repozitáře: node tests/accidentals_test.mjs
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = p => import(pathToFileURL(path.join(root, 'js', p)).href);
const { stringMidi, noteName } = await mod('game/notes.js');
const { midiFile } = await mod('utils/midi.js');
const { RACK_LIMITS, RACK_PRESETS, STYLE_PRESETS } = await mod('config.js');

let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('ok -', name) };

ok('posuvky mění tón o půltón a název', () => {
  assert.deepStrictEqual([0, 1, -1].map(acc => stringMidi(1, acc)), [67, 68, 66]);
  assert.deepStrictEqual([0, 1, -1, undefined].map(acc => noteName(1, acc)), ['G', 'G♯', 'G♭', 'G']);
});

ok('každý styl má úplnou předvolbu racku v mezích', () => {
  assert.deepStrictEqual(Object.keys(RACK_PRESETS), Object.keys(STYLE_PRESETS));
  for (const preset of Object.values(RACK_PRESETS)) {
    assert.deepStrictEqual(Object.keys(preset).sort(), Object.keys(RACK_LIMITS).sort());
    for (const [name, value] of Object.entries(preset)) assert.ok(value >= 0 && value <= RACK_LIMITS[name], name);
  }
});

// Nezávislé čtení souboru: vrátí tempo a události [čas v tikách, stav, tón]
function parse(bytes) {
  const view = new DataView(bytes.buffer), ascii = (a, b) => String.fromCharCode(...bytes.slice(a, b));
  assert.strictEqual(ascii(0, 4), 'MThd');
  assert.strictEqual(ascii(14, 18), 'MTrk');
  assert.strictEqual(view.getUint32(18), bytes.length - 22, 'délka stopy');
  const events = []; let i = 22, t = 0, tempo = 0;
  while (i < bytes.length) {
    let delta = 0, b;
    do { b = bytes[i++]; delta = delta * 128 + (b & 127) } while (b & 128);
    t += delta;
    const status = bytes[i++];
    if (status === 0xff) {
      const type = bytes[i++], length = bytes[i++];
      if (type === 0x51) tempo = bytes[i] << 16 | bytes[i + 1] << 8 | bytes[i + 2];
      i += length;
      if (type === 0x2f) assert.strictEqual(i, bytes.length, 'konec stopy je na konci souboru');
    } else if (status >> 4 === 0xc) i++;
    else { events.push([t, status, bytes[i]]); i += 2 }
  }
  return { division: view.getUint16(12), tempo, events };
}

ok('MIDI: tempo, časy a pořadí událostí', () => {
  // 120 BPM: 1 s = 960 tiků; druhý tón navazuje, třetí začíná až po dlouhé pauze (víc bajtů delty)
  const { division, tempo, events } = parse(midiFile([
    { midi: 52, at: 0, len: .5 }, { midi: 52, at: .5, len: .25 }, { midi: 56, at: 30, len: .5 }], 120));
  assert.strictEqual(division, 480);
  assert.strictEqual(tempo, 500000);
  assert.deepStrictEqual(events, [[0, 0x90, 52], [480, 0x80, 52], [480, 0x90, 52], [720, 0x80, 52], [28800, 0x90, 56], [29280, 0x80, 56]]);
});

console.log(`\n${pass} testů prošlo`);
