// Nahrávky (existence, licence), poslech basů a nálada publika
// Spuštění: node tests/stage_sounds_test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SAMPLES, CROWD } from '../js/audio/samples.js';
import { createBeat } from '../js/audio/beat.js';
import { createCrowd, verdict } from '../js/game/crowd.js';

const dir = new URL('../assets/sounds/', import.meta.url);
const onDisk = fs.readdirSync(dir).filter(f => f !== 'LICENSE.md').sort();
assert.deepEqual(onDisk, Object.values(SAMPLES).sort());
assert(CROWD.every(name => SAMPLES[name]));
const license = fs.readFileSync(new URL('LICENSE.md', dir), 'utf8');
for (const f of onDisk) assert(license.includes(f) || license.includes(f.replace(/-[^.]+/, '-*')), `licence: ${f}`);
console.log('ok', onDisk.length, 'nahrávek má soubor i licenci');

// Kopák na každou dobu, pod ním tichá basa; hlasitost ani snímková frekvence nesmí hrát roli
for (const fps of [30, 60, 144]) for (const volume of [.02, 1]) {
  const beat = createBeat(), at = [];
  let peak = 0;
  for (let t = 0, hits = 0; t < 10; t += 1 / fps) {
    const since = t % .5, { kick } = beat.feed(volume * (.12 + .5 * Math.exp(-since / .06)), 1 / fps);
    if (beat.hits > hits) { hits = beat.hits; at.push(since) }
    if (t > 2 && since < .05) peak = Math.max(peak, kick);
  }
  assert(Math.abs(at.length - 20) <= 1, `${fps} fps: ${at.length} úderů`);
  assert(at.every(s => s < .05), 'úder mimo dobu');
  assert(peak > .5);
}
const silent = createBeat();
for (let i = 0; i < 300; i++) silent.feed(.3, 1 / 60);
assert(silent.feed(.3, 1 / 60).kick < .05, 'držený tón není kopák');
assert(silent.feed(.3, 1 / 60).bass > .9);
for (let i = 0; i < 200; i++) silent.feed(0, 1 / 60);
assert.equal(silent.feed(0, 1 / 60), null);
console.log('ok kopák a basy');

const play = hits => { const c = createCrowd(), out = []; hits.forEach((h, i) => { const r = c.judge(h, i * 500); if (r) out.push([i, r]) }); return out };
const row = (n, hit = true) => Array(n).fill(hit);
assert.deepEqual(play(row(50)), [[9, 'cheer-3'], [19, 'cheer-2'], [29, 'cheer-1'], [49, 'cheer-2']]);
assert.deepEqual(play([...row(5), false, ...row(5), false]), []);
assert.equal(play([...row(17), false]).at(-1)[1], 'aww');
assert.deepEqual(play(row(20, false)).map(r => r[1]), ['boo']);
assert.deepEqual([[95, 40], [70, 40], [20, 40], [0, 3]].map(a => verdict(...a)), ['ovation', 'applause', 'boo', null]);
console.log('ok nálada publika');
