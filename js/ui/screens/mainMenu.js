import { go } from '../navigation.js';
import { show } from '../menu.js';

export function homeScreen() {
  show('Riff Game', [
    ['Play with the A S D F G keys or tap a string.'],
    ['Play', () => go('modes'), { icon: 'play' }]
  ], null, { screen: 'home' });
}

export function modesScreen() {
  show('How to play', [
    ['Song Select', () => go('resumeSongs'), {
      icon: 'play',
      description: 'Browse and play songs'
    }],
    ['Create your own', () => go('own'), {
      icon: 'record',
      description: 'Record your riffs'
    }],
    ['Your own song', () => go('upload'), {
      icon: 'import',
      description: 'Import audio'
    }]
  ], () => go('home'), { screen: 'modes' });
}

export function levelsScreen() {
  return go('songs', 0);
}

export function levelScreen(l) {
  return go('songs', l);
}