import { go } from '../navigation.js';
import { show } from '../menu.js';
import { LANE_COLORS, LANE_LABELS } from '../../config.js';

export function homeScreen() {
  show('Riff Game', [
    ['Play', () => go('modes')],
    ['Settings', () => go('settings')],
    ['Play with the A S D F G keys or tap a string.']
  ], null, { screen: 'home' });

  const logo = document.createElement('div');
  logo.className = 'riff-logo';
  logo.setAttribute('aria-hidden', 'true');
  logo.innerHTML = `RI<svg viewBox="14 0 72 100"><path d="M48 5H70L55 39H78L35 95L45 54H22Z"/></svg>FF`;
  document.getElementById('menu').prepend(logo);

  // Ovládání: tlačítka strun v barvách ze hry
  const strip = document.createElement('div');
  strip.className = 'key-strip';
  strip.setAttribute('aria-hidden', 'true');

  LANE_COLORS.forEach((color, i) => {
    const key = document.createElement('span');
    key.style.setProperty('--lane', color);
    key.textContent = LANE_LABELS[i];
    strip.append(key);
  });

  document.querySelector('#menu .screen-content').append(strip);
}

export function modesScreen() {
  show('How to play', [
    ['Song Select', () => go('resumeSongs'), {
      description: 'Browse and play songs'
    }],
    ['Multiplayer', () => go('duel'), {
      description: 'Duel a friend online or side by side'
    }],
    ['Create your own', () => go('own'), {
      description: 'Record your riffs'
    }],
    ['Your own song', () => go('upload'), {
      description: 'Import audio'
    }],
    ['Guitar rack', () => go('rack'), {
      description: 'Amp, cabinet and pedals'
    }]
  ], () => go('home'), { screen: 'modes' });
}

export function levelsScreen() {
  return go('songs', 0);
}

export function levelScreen(l) {
  return go('songs', l);
}