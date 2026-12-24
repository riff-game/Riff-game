import assert from 'node:assert/strict';
import {
  isArchiveAudioUrl,
  buildArchiveAudioUrl
} from '../js/songs/archiveUrls.js';

const base = 'https://dn801708.us.archive.org';
const path = '/0/items/TestAlbum/song.mp3';

const cases = [
  [base + path, true],
  ['https://dn710703.ca.archive.org' + path, true],
  ['http://dn801708.us.archive.org' + path, false],
  ['https://evil.example' + path, false],
  [base + '.evil.example' + path, false],
  ['https://archive.org' + path, false],
  [base + ':8443' + path, false],
  ['https://user:pass@dn801708.us.archive.org' + path, false],
  [base + path + '?redirect=evil', false],
  [base + path + '#fragment', false],
  [base + '/other/song.mp3', false],
  [base + '/0/items/TestAlbum/song.exe', false],
  [base + '/0/items/TestAlbum/sub/song.mp3', false],
  [base + '/0/items/TestAlbum/sub%2Fsong.mp3', false],
  [base + '/0/items/TestAlbum/sub%5Csong.mp3', false]
];

let passed = 0;

for (const [url, expected] of cases) {
  assert.equal(isArchiveAudioUrl(url), expected, url);
  console.log('PASS:', url);
  passed++;
}

const metadata = {
  d1: 'dn801708.us.archive.org',
  dir: '/0/items/TestAlbum'
};

const buildCases = [
  [metadata, 'TestAlbum', 'My song.mp3',
    base + '/0/items/TestAlbum/My%20song.mp3'],

  [{ ...metadata, d1: 'evil.example' },
    'TestAlbum', 'song.mp3', null],

  [metadata, 'OtherAlbum', 'song.mp3', null],

  [metadata, '..', 'song.mp3', null],

  [metadata, 'TestAlbum', '../song.mp3', null],

  [metadata, 'TestAlbum', 'song.exe', null],

  [{ ...metadata, d1: null,
    workable_servers: ['dn801708.us.archive.org'] },
    'TestAlbum', 'song.mp3', base + path]
];

for (const [data, id, filename, expected] of buildCases) {
  assert.equal(
    buildArchiveAudioUrl(data, id, filename),
    expected
  );
  console.log('PASS: URL builder', id, filename);
  passed++;
}

console.log(`${passed}/22 PASS`);
