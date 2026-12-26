// Test rozboru nahrávek: noty musí sedět na rytmus a struny jít za melodií.
// Zkouší se na syntetické kapele se známými notami (tests/lib/band.mjs). Spuštění: node tests/chart_test.mjs
import assert from 'assert';
import { chartSong } from '../js/audio/chart.js';
import { LANE_COUNT, LEVEL_GAPS } from '../js/config.js';
import { playBand, SONGS } from './lib/band.mjs';
import { scoreChart } from './lib/chart_score.mjs';

let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('ok -', name) };
const LEVELS = [0, 2, 4]; // krajní obtížnosti a prostřední
const chartOf = (song, level) => chartSong([song.samples], song.rate, level);
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

function checkNotes(notes, duration, level) {
  notes.forEach((n, i) => {
    assert.ok(n.at >= 0 && n.len > 0 && n.at + n.len <= duration + 1, `čas noty ${i}`);
    assert.ok(Number.isInteger(n.midi) && n.midi >= 0 && n.midi <= 127, `výška noty ${i}`);
    assert.ok(Number.isInteger(n.lane) && n.lane >= 0 && n.lane < LANE_COUNT, `struna noty ${i}`);
    if (i) assert.ok(n.at - notes[i - 1].at > LEVEL_GAPS[level] * .9, `odstup noty ${i}`);
  });
}

// 1) Kapela se známými notami
const songs = Object.entries(SONGS).map(([name, options]) => [name, playBand(options)]);
const scores = songs.map(([name, song]) => LEVELS.map(level => {
  const { notes } = chartOf(song, level);
  checkNotes(notes, song.samples.length / song.rate, level);
  return { name, level, melody: song.melody.length > 0 && SONGS[name].melodyVolume !== 0, ...scoreChart(notes, song) };
})).flat();

ok('každá nota zazní s hudbou', () => scores.forEach(s => assert.ok(s.sounding >= 97, `${s.name} ${s.level}: ${s.sounding} %`)));
ok('na Very easy leží noty na dobách', () => scores.filter(s => s.level === 0).forEach(s => assert.ok(s.onBeat >= 90, `${s.name}: ${s.onBeat} %`)));
ok('výška not odpovídá melodii', () => assert.ok(mean(scores.filter(s => s.melody).map(s => s.pitch)) >= 90));
ok('struny jdou za melodií', () => assert.ok(mean(scores.filter(s => s.melody).map(s => s.contour)) >= 82));
ok('stejný riff má stejné noty', () => assert.ok(mean(scores.filter(s => SONGS[s.name].repeat !== false).map(s => s.repeat)) >= 85));
ok('těžší obtížnost má víc not', () => songs.forEach(([name]) => {
  const counts = scores.filter(s => s.name === name).map(s => s.count);
  assert.ok(counts.at(-1) > counts[0] * 1.5, `${name}: ${counts}`);
}));
ok('tempo skladby', () => {
  for (const [name, bpm] of [['rock 128', 128], ['pop 92', 92], ['pozdní začátek 140', 140]]) assert.ok(Math.abs(chartOf(playBand(SONGS[name]), 0).bpm - bpm) <= 1, name);
});

// 2) Okrajové vstupy
const RATE = 44100, silence = new Float32Array(RATE * 5), tone = Float32Array.from({ length: RATE * 8 }, (_, i) => .3 * Math.sin(2 * Math.PI * 220 * i / RATE));
ok('ticho a příliš krátká nahrávka nemají noty', () => {
  assert.deepStrictEqual(chartSong([silence], RATE, 2).notes, []);
  assert.deepStrictEqual(chartSong([silence, silence], RATE, 2).notes, []);
  assert.deepStrictEqual(chartSong([tone.slice(0, RATE / 2)], RATE, 2).notes, []);
  assert.deepStrictEqual(chartSong([new Float32Array(0)], RATE, 2).notes, []);
});
ok('šum a rovný tón nespadnou', () => LEVELS.forEach(level => {
  let seed = 1;
  const noise = Float32Array.from({ length: RATE * 8 }, () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5);
  for (const sound of [noise, tone]) checkNotes(chartSong([sound], RATE, level).notes, 8, level);
}));
ok('stereo, protifáze a jiné vzorkovací frekvence dají stejné noty', () => {
  const { samples, rate } = playBand({ bpm: 120, bars: 8, seed: 3 }), wanted = chartSong([samples], rate, 2).notes;
  const stretch = (x, by) => Float32Array.from({ length: Math.floor((x.length - 1) * by) }, (_, i) => { const p = i / by, k = Math.floor(p); return x[k] + (x[k + 1] - x[k]) * (p - k) });
  const close = (notes, name) => {
    const same = notes.filter(n => wanted.some(w => Math.abs(w.at - n.at) < .02)).length;
    assert.ok(same >= .9 * Math.max(wanted.length, notes.length), `${name}: ${same} z ${wanted.length}`);
  };
  close(chartSong([samples, samples], rate, 2).notes, 'stereo');
  close(chartSong([samples, samples.map(x => -x)], rate, 2).notes, 'protifáze');
  close(chartSong([stretch(samples, 2)], rate * 2, 2).notes, '44,1 kHz');
  close(chartSong([stretch(samples, 48000 / rate)], 48000, 2).notes, '48 kHz');
});

console.log(`\n${pass} testů rozboru prošlo`);
