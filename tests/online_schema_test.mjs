import assert from 'node:assert/strict';
import { normalizeTrack } from '../js/songs/onlineSchema.js';

const base = {
  provider: 'jamendo',
  externalId: '12345',
  title: 'Test song',
  artist: 'Test artist',
  audioUrl: 'https://storage.jamendo.com/test.mp3',
  sourceUrl: 'https://www.jamendo.com/track/12345',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  durationSec: 180,
  bpm: 120
};

const cases = [
  ['Valid track', {}, true],
  ['Missing title', { title: '' }, false],
  ['Missing ID', { externalId: '' }, false],
  ['Missing provider', { provider: '' }, false],
  ['Invalid provider', { provider: '../test' }, false],
  ['HTTP audio', { audioUrl: 'http://example.com/a.mp3' }, false],
  ['JavaScript URL', { audioUrl: 'javascript:alert(1)' }, false],
  ['URL credentials', { audioUrl: 'https://user:pass@example.com/a.mp3' }, false],
  ['Missing source', { sourceUrl: null }, false],
  ['Unknown license', { licenseUrl: null }, false],
  ['Blocked license', {
    licenseUrl: 'https://creativecommons.org/licenses/by-nd/4.0/'
  }, false],
  ['Review license', {
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
  }, true]
];

for (const [name, patch, expected] of cases) {
  assert.equal(Boolean(normalizeTrack({
    ...base, ...patch
  })), expected, name);

  console.log('PASS:', name);
}

assert.equal(normalizeTrack(base).id, 'jamendo:12345');
console.log('PASS: Canonical ID');

assert.equal(normalizeTrack({
  ...base, bpm: 999
}).bpm, null);
console.log('PASS: Invalid BPM');

assert.equal(normalizeTrack({
  ...base, durationSec: -10
}).durationSec, null);
console.log('PASS: Invalid duration');

console.log('15/15 PASS');
