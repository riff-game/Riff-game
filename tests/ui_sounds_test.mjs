// Zvuky tlačítek: délka, hlasitost, čistý konec
// Spuštění: node tests/ui_sounds_test.mjs
import assert from 'node:assert/strict';
import { SOUNDS, renderSound } from '../js/audio/uiSounds.js';

for (const rate of [44100, 48000]) {
  for (const [name, [length, level]] of Object.entries(SOUNDS)) {
    const s = renderSound(name, rate), peak = Math.max(...s.map(Math.abs));
    assert.equal(s.length, Math.round(length * rate));
    assert(s.every(Number.isFinite), `${name}: neplatný vzorek`);
    assert(Math.abs(peak - level) < 1e-3, `${name}: špička ${peak}`);
    assert(Math.abs(s.at(-1)) < 1e-4, `${name}: konec by lupnul`);
    const first = s.findIndex(v => Math.abs(v) > level * .2) / rate;
    assert(first < .012, `${name}: zpoždění ${first} s`);
    const mean = s.reduce((a, v) => a + v, 0) / s.length;
    assert(Math.abs(mean) < .02, `${name}: stejnosměrná složka ${mean}`);
    console.log('ok', rate, name);
  }
}

// Back zní hlouběji než ostatní tlačítka: méně průchodů nulou za sekundu
const crossings = name => { const s = renderSound(name, 48000).slice(0, 4800); return s.reduce((n, v, i) => n + (i && v * s[i - 1] < 0 ? 1 : 0), 0) };
assert(crossings('back') < crossings('click'), 'Back není hlubší');
console.log('ok Back je hlubší');
