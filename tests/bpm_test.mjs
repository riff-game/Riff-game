import assert from 'node:assert/strict';
import { estimateBpm } from '../js/audio/bpm.js';

const sr = 22050;

function makeBeat(bpm) {
  const data = new Float32Array(sr * 20);
  const interval = sr * 60 / bpm;

  for (let beat = 0; beat * interval < data.length; beat++) {
    const start = Math.round(beat * interval);

    for (let j = 0; j < sr * .04; j++) {
      if (start + j >= data.length) break;

      data[start + j] =
        Math.sin(2 * Math.PI * 120 * j / sr) *
        Math.exp(-j / (sr * .01));
    }
  }

  return {
    sampleRate: sr,
    getChannelData: () => data
  };
}

let passed = 0;
let failed = 0;

for (const bpm of [65, 75, 90, 100, 120, 128, 150, 175, 190]) {
  const result = estimateBpm(makeBeat(bpm));

  try {
    assert.ok(
      result !== null && Math.abs(result - bpm) <= 3
    );

    console.log(`PASS: ${bpm} BPM -> ${result}`);
    passed++;
  } catch {
    console.error(`FAIL: ${bpm} BPM -> ${result}`);
    failed++;
  }
}

const silence = {
  sampleRate: sr,
  getChannelData: () => new Float32Array(sr * 20)
};

try {
  assert.equal(estimateBpm(silence), null);
  console.log('PASS: Silence');
  passed++;
} catch {
  console.error('FAIL: Silence');
  failed++;
}

console.log(`Passed: ${passed}, Failed: ${failed}`);

if (failed) process.exitCode = 1;
