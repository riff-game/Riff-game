import assert from 'node:assert/strict';
import { loadOnlineAudio } from '../js/songs/onlineAudio.js';

const originalFetch = globalThis.fetch;
let requests = 0;

globalThis.fetch = async () => {
  requests++;
  throw new Error('Unexpected network request');
};

const track = {
  id: 'archive:TestAlbum/song.mp3',
  externalId: 'TestAlbum/song.mp3',
  provider: 'archive',
  audioUrl: 'https://dn801708.us.archive.org/0/items/TestAlbum/song.mp3',
  sourceUrl: 'https://archive.org/details/TestAlbum',
  licenseStatus: 'candidate',
  license: {
    type: 'CC BY',
    url: 'https://creativecommons.org/licenses/by/3.0/'
  }
};

try {
  const cases = [
    ['Unapproved candidate', track, {}],
    ['Legacy approval bypass', track, { approved: true }],
    ['Review license', { ...track, licenseStatus: 'review' }, {}],
    ['Unknown license', { ...track, licenseStatus: 'blocked' }, {}],
    ['Missing track', null, {}]
  ];

  for (const [name, candidate, options] of cases) {
    await assert.rejects(
      loadOnlineAudio(candidate, 2, options),
      { message: 'Online playback is not approved.' }
    );

    console.log('PASS:', name);
  }

  assert.equal(requests, 0);
  console.log('PASS: Zero network requests');
  console.log('6/6 PASS');
} finally {
  globalThis.fetch = originalFetch;
}
