import { go } from '../navigation.js';
import { show } from '../menu.js';
import { LANE_COLORS, LANE_LABELS } from '../../config.js';

export function homeScreen() {
  show('Riff Game', [
    ['Play with the A S D F G keys or tap a string.'],
    ['Play', () => go('modes'), { icon: 'play' }],
    ['Settings', () => go('settings'), { icon: 'settings' }]
  ], null, { screen: 'home' });

  // Ukázka ovládání: pět strun s padajícími notami
  const strip = document.createElement('div');
  strip.className = 'key-strip';
  strip.setAttribute('aria-hidden', 'true');

  LANE_COLORS.forEach((color, i) => {
    const key = document.createElement('span');
    key.style.setProperty('--lane', color);
    key.style.setProperty('--delay', `${[0, 1.2, .5, 1.7, .9][i]}s`);
    key.textContent = LANE_LABELS[i];
    strip.append(key);
  });

  document.querySelector('#menu .screen-content').prepend(strip);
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