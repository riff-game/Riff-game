// Údaje o nahraných skladbách: kontrola společná pro hru a server, odhad názvu ze jména souboru
// Spuštění: node tests/library_test.mjs
import assert from 'node:assert/strict';
import { cleanSong, guessSong } from '../js/songs/songInfo.js';

const song = { title: 'Riff', artist: 'Kuba', level: 3, durationSec: 180.5 };
assert.deepEqual(cleanSong({ ...song, id: 'x', html: '<b>' }), song);
assert.deepEqual(cleanSong({ ...song, title: '  a\u202Eb  c ', artist: undefined }), { ...song, title: 'ab c', artist: '' });
assert.equal([...cleanSong({ ...song, title: 'x'.repeat(500) }).title].length, 60);
for (const bad of [null, undefined, 5, {}, { ...song, title: ' ' }, { ...song, title: 5 }, { ...song, level: 5 }, { ...song, level: -1 }, { ...song, level: '3' },
  { ...song, durationSec: 0 }, { ...song, durationSec: Infinity }, { ...song, durationSec: 1201 }]) assert.equal(cleanSong(bad), null, JSON.stringify(bad));

assert.deepEqual(guessSong('Kapela - Název skladby.mp3'), { artist: 'Kapela', title: 'Název skladby' });
assert.deepEqual(guessSong('A - B - live.flac'), { artist: 'A', title: 'B - live' });
assert.deepEqual(guessSong('my_song.wav'), { artist: '', title: 'my song' });
assert.deepEqual(guessSong('Hip-hop 2.0'), { artist: '', title: 'Hip-hop 2.0' });
console.log('údaje o skladbách v pořádku');
