import assert from 'node:assert/strict';
import {
  matchesApprovedTrack,
  isApprovedTrack
} from '../js/songs/approvedTracks.js';

const entry = {
  id: 'archive:TestAlbum/song.mp3',
  externalId: 'TestAlbum/song.mp3',
  provider: 'archive',
  sourceUrl: 'https://archive.org/details/TestAlbum',
  licenseUrl: 'https://creativecommons.org/licenses/by/3.0/'
};

const track = {
  ...entry,
  licenseStatus: 'candidate',
  license: { url: entry.licenseUrl },
  audioUrl: 'https://dn801708.us.archive.org/0/items/TestAlbum/song.mp3'
};

const cases = [
  ['Approved track', track, true],
  ['Different distribution server', {
    ...track,
    audioUrl: track.audioUrl.replace(
      'dn801708.us', 'dn710703.ca'
    )
  }, true],
  ['Different file', {
    ...track,
    audioUrl: track.audioUrl.replace('song.mp3', 'other.mp3')
  }, false],
  ['Different album', {
    ...track,
    audioUrl: track.audioUrl.replace('TestAlbum', 'OtherAlbum')
  }, false],
  ['Different identity', {
    ...track, id: 'archive:other'
  }, false],
  ['Different source', {
    ...track, sourceUrl: 'https://example.com'
  }, false],
  ['Different license', {
    ...track,
    license: {
      url: 'https://creativecommons.org/licenses/by/4.0/'
    }
  }, false],
  ['Review required', {
    ...track, licenseStatus: 'review'
  }, false],
  ['Untrusted server', {
    ...track,
    audioUrl: 'https://evil.example/0/items/TestAlbum/song.mp3'
  }, false]
];

for (const [name, candidate, expected] of cases) {
  assert.equal(
    matchesApprovedTrack(candidate, [entry]),
    expected
  );
  console.log('PASS:', name);
}

assert.equal(isApprovedTrack(track), false);
console.log('PASS: Production registry remains empty');

console.log('10/10 PASS');
