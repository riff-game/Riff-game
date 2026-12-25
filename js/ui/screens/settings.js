// Nastavení: hlasitost, rychlost not, grafika, posun časování a klávesy
import { settings, setSetting, SETTING_LIMITS } from '../../core/settings.js';
import { applyVolume } from '../../audio/engine.js';
import { applyMusicVolume, unlockMusic } from '../../audio/lobby.js';
import { resetKeys } from '../../core/keys.js';
import { keyHint, keyStrip, refreshKeys } from '../keyStrip.js';
import { go } from '../navigation.js';
import { show } from '../menu.js';

const FIELDS = [
  ['volume', 'Volume', v => `${v} %`, 'Applies to every sound in the game.'],
  ['music', 'Menu music', v => `${v} %`, 'Plays in the menus only.'],
  ['speed', 'Note speed', v => `${(v / 100).toFixed(1)}×`, 'Faster notes are further apart and easier to read.'],
  ['graphics', 'Graphics', v => ['Low', 'Auto', 'High'][v], 'Auto lowers the detail when the game does not run smoothly.'],
  ['offsetMs', 'Timing offset', v => `${v > 0 ? '+' : ''}${v} ms`, 'Raise it if you hear the music late, for example with Bluetooth headphones.']
];

export function settingsScreen(back = () => go('home')) {
  show('Settings', [], back, { screen: 'settings' });
  const content = document.querySelector('#menu .screen-content');

  for (const [name, title, format, hint] of FIELDS) {
    const { min, max, step } = SETTING_LIMITS[name];
    const row = document.createElement('label');
    row.className = 'setting';

    const head = document.createElement('span');
    head.className = 'setting-head';
    const label = document.createElement('strong');
    label.textContent = title;
    const value = document.createElement('output');
    value.textContent = format(settings[name]);
    head.append(label, value);

    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step, value: settings[name] });
    input.setAttribute('aria-label', title);
    input.dataset.setting = name;
    input.addEventListener('input', () => {
      value.textContent = format(setSetting(name, Number(input.value)));
      if (name === 'volume') applyVolume();
      if (name === 'volume' || name === 'music') { unlockMusic(); applyMusicVolume() }
    });

    const note = document.createElement('small');
    note.textContent = hint;
    row.append(head, input, note);
    content.append(row);
  }

  const keys = document.createElement('div');
  keys.className = 'setting setting-keys';
  for (const [player, name] of ['Keys', 'Player 2 keys'].entries()) {
    const title = document.createElement('strong');
    title.className = 'key-owner';
    title.textContent = name;
    keys.append(title, keyStrip(player, true));
  }
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'key-reset';
  reset.textContent = 'Reset keys';
  reset.onclick = () => { resetKeys(); refreshKeys() };
  keys.append(keyHint(), reset);
  content.append(keys);
}
