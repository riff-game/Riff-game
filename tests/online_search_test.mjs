import assert from 'node:assert/strict';
import { providers } from '../js/songs/providers/registry.js';
import { searchOnline } from '../js/songs/search.js';

const original = providers.map(p => p.search);

const track = (provider, externalId, audioUrl, extra = {}) => ({
  provider,
  externalId,
  id: `${provider}:${externalId}`,
  title: 'Test song',
  durationSec: 180,
  audioUrl,
  ...extra
});

const audio = 'https://example.com/song.mp3';

try {
  providers.find(p => p.id === 'jamendo').search = async () => [
    track('jamendo', '1', audio),
    track('jamendo', '1', audio),
    track('jamendo', 'short', audio + '?short', {
      durationSec: 10
    }),
    track('jamendo', 'long', audio + '?long', {
      durationSec: 1800
    })
  ];

  providers.find(p => p.id === 'archive').search = async () => [
    track('archive', 'album/song.mp3',
      'https://archive.org/song.mp3'),
    track('archive', 'album/song_64kb.mp3',
      'https://archive.org/song_64kb.mp3')
  ];

  providers.find(p => p.id === 'openverse').search = async () => [
    track('openverse', 'duplicate', audio),
    track('openverse', 'unique', audio + '?unique')
  ];

  // Bez atrapy by test volal skutečnou službu
  providers.find(p => p.id === 'hinamizawa').search = async () => [];

  const options = { jamendoClientId: 'test-only' };
  const result = await searchOnline(options);

  assert.equal(result.tracks.length, 3);
  console.log('PASS: Combined search');

  assert.equal(result.errors.length, 0);
  console.log('PASS: All providers available');

  assert.equal(result.tracks.filter(
    t => t.provider === 'jamendo'
  ).length, 1);
  console.log('PASS: Duplicate IDs');

  assert.equal(result.tracks.filter(
    t => t.audioUrl === audio
  ).length, 1);
  console.log('PASS: Duplicate audio URLs');

  assert.equal(result.tracks.filter(
    t => t.provider === 'archive'
  ).length, 1);
  console.log('PASS: Archive derivative duplicates');

  assert.ok(result.tracks.every(
    t => t.durationSec >= 45 && t.durationSec <= 900
  ));
  console.log('PASS: Duration limits');

  providers.find(p => p.id === 'archive').search =
    async () => { throw new Error('Simulated outage'); };

  const partial = await searchOnline(options);

  assert.equal(partial.errors.length, 1);
  assert.equal(partial.errors[0].provider, 'archive');
  console.log('PASS: Provider failure isolation');

  assert.equal(partial.tracks.length, 2);
  console.log('PASS: Remaining providers work');

  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    searchOnline({
      ...options,
      signal: controller.signal
    }),
    { name: 'AbortError' }
  );
  console.log('PASS: Search cancellation');

  console.log('9/9 PASS');
} finally {
  providers.forEach((p, i) => {
    p.search = original[i];
  });
}
