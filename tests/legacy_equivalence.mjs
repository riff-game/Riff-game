import { pathToFileURL } from 'node:url';
// Porovnání čistých částí refaktorovaného kódu s původním monolitickým index.html.
// Původní soubor: tests/fixtures/legacy-index.html. Spuštění: node tests/legacy_equivalence.mjs
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = await import(pathToFileURL(path.join(root, 'js/config.js')).href);
const { compose } = await import(pathToFileURL(path.join(root, 'js/game/compose.js')).href);
const { laneOf, joinClips } = await import(pathToFileURL(path.join(root, 'js/game/notes.js')).href);
const { analyseSamples } = await import(pathToFileURL(path.join(root, 'js/audio/analysis.js')).href);

// Vyjmout skript z původního souboru a spustit jeho deklarace (konstanty, compose, laneOf, joined)
const legacy = fs.readFileSync(path.join(root, 'tests/fixtures/legacy-index.html'), 'utf8');
const script = legacy.split('<script>')[1].split('</script>')[0].split('\n');
const start = script.findIndex(l => l.startsWith('const KEYS='));
const end = script.findIndex(l => l.startsWith('function hud('));
const O = new Function(script.slice(start, end).join('\n') + `
  return {KEYS,LEVELS,HITS,GAPS,NAMES,STYLES,STYLE,DEF,COL,compose,laneOf,joined,analyse,setClips:v=>{clips=v}};`)();

let pass = 0;
const eq = (name, a, b) => { assert.deepStrictEqual(a, b, name); pass++; console.log('ok -', name) };

eq('KEYS', O.KEYS, C.KEYS);
eq('LEVELS', O.LEVELS, C.LEVELS);
eq('GAPS', O.GAPS, C.LEVEL_GAPS);
eq('HITS', O.HITS, C.LEVEL_HITS);
eq('NAMES', O.NAMES, C.LEVEL_SONGS);
eq('STYLES', O.STYLES, C.SONG_STYLES);
// Zvuk (drive, cut, pedály) nahradil kytarový rack, tempo a bicí zůstávají stejné
eq('STYLE presety', Object.fromEntries(Object.entries(O.STYLE).map(([k, { drive, cut, ...rhythm }]) => [k, rhythm])), C.STYLE_PRESETS);
eq('COL', O.COL, C.LANE_COLORS);

let cases = 0;
for (let l = 0; l < 5; l++) for (let k = 0; k < 10; k++) { eq(`compose(${l},${k})`, compose(l, k), O.compose(l, k)); cases++ }

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let t = 0; t < 200; t++) {
  const list = Array.from({ length: 1 + Math.floor(rnd() * 60) }, () => ({ midi: 40 + Math.floor(rnd() * 40), len: rnd(), at: rnd() * 30 }));
  const a = structuredClone(list), b = structuredClone(list);
  O.laneOf(a); laneOf(b);
  assert.deepStrictEqual(b, a, 'laneOf'); cases++;
}
const clips = [[{ at: 0, len: 1, midi: 60, lane: 0 }, { at: 1.5, len: .5, midi: 62, lane: 1 }], [{ at: 0.2, len: 1, midi: 64, lane: 2 }]];
O.setClips(clips);
assert.deepStrictEqual(joinClips(clips), O.joined()); cases++;
// Analýza not: sdílený algoritmus analyseSamples musí dávat přesně stejné noty jako původní kód
let analysisCases = 0;
for (let seedA = 1; seedA <= 4; seedA++) {
  const sr = 22050, n = sr * 6;
  const d = new Float32Array(n);
  let sd = seedA * 7919;
  const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let c = 0; c < 30; c++) {
    const start = Math.floor(r() * (n - 2000)), freq = 200 + r() * 800;
    for (let i = 0; i < 1500; i++) d[start + i] += 0.6 * Math.exp(-i / 300) * Math.sin(2 * Math.PI * freq * i / sr);
  }
  for (const gap of [0.18, 0.4, 0.8]) {
    assert.deepStrictEqual(analyseSamples(d, sr, gap), O.analyse({ getChannelData: () => d, sampleRate: sr }, gap), `analýza gap=${gap}`);
    analysisCases++;
  }
}
console.log(`ok - analýza not shodná s původním kódem (${analysisCases} případů)`);
pass += 1;
pass += 2;
console.log(`ok - laneOf (200 náhodných vstupů), joinClips, compose (${cases} případů celkem)`);
console.log(`\n${pass} porovnání shodných s původním kódem`);
