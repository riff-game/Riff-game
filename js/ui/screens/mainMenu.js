// Úvodní obrazovky: domů, způsob hry, úrovně a skladby ve hře
import { go } from '../navigation.js';
import { show } from '../menu.js';
import { LEVELS, LEVEL_HITS, LEVEL_GAPS, LEVEL_SONGS, SONG_STYLES } from '../../config.js';
import { compose } from '../../game/compose.js';
import { playSong } from '../../game/session.js';

export function homeScreen() {
  show('Riff Game', [['Play with the A S D F G keys or tap a string.'], ['Play', () => go('modes')]]);
}

export function modesScreen() {
  show('How to play', [['Create your own', () => go('own')], ['Your own song', () => go('upload')], ['Levels', () => go('levels')]], () => go('home'));
}

export function levelsScreen() {
  show('Levels', LEVELS.map(([name], l) => [name, () => go('level', l)]), () => go('modes'));
}

export function levelScreen(l) {
  show(LEVELS[l][0], [['Pick a file for each hit once. The game remembers it.'],
    ...LEVEL_HITS[l].split('|').map(t => [t, () => go('hit', LEVEL_GAPS[l], t, () => go('level', l))]),
    ['Songs', () => go('songs', l)],
    ['Game songs (no file needed)', () => show('Game songs',
      LEVEL_SONGS[l].split(',').map((t, k) => [`${t} (${SONG_STYLES[k % 3][0]})`, () => playSong(compose(l, k), LEVELS[l][1])]),
      () => go('level', l))]], () => go('levels'));
}
