// Ovládání hudby vpravo nahoře v menu: vypínač s ukazatelem úrovně a posuvník hlasitosti
import { $ } from '../utils/dom.js';
import { settings, setSetting, SETTING_LIMITS } from '../core/settings.js';
import { applyMusicVolume, lobbyTime, unlockMusic } from '../audio/lobby.js';

let before = settings.music || SETTING_LIMITS.music.value; // hlasitost, na kterou se vrátí vypnutá hudba
let shown = '', silent = false;

function change(value) {
  setSetting('music', value);
  if (settings.music) before = settings.music;
  unlockMusic();
  applyMusicVolume();
}

export function setupMusicPanel() {
  const toggle = $('music-toggle'), volume = $('music-volume');
  const { min, max, step } = SETTING_LIMITS.music;
  Object.assign(volume, { min, max, step });
  volume.oninput = () => change(Number(volume.value));

  // První klepnutí na stránce hudbu teprve spouští, nesmí ji hned zase vypnout
  const press = () => { silent = lobbyTime() === null };
  toggle.addEventListener('pointerdown', press);
  toggle.addEventListener('keydown', press);
  toggle.onclick = () => {
    if (!(silent && settings.music)) change(settings.music ? 0 : before);
    silent = false;
  };
}

// Volá smyčka hry; do stránky zapisuje jen při změně
export function updateMusicPanel() {
  const playing = lobbyTime() !== null, state = `${settings.music}|${playing}`;
  if (state === shown) return;
  shown = state;
  $('music-panel').classList.toggle('playing', playing);
  $('music-toggle').setAttribute('aria-pressed', String(settings.music > 0));
  $('music-volume').value = settings.music;
}
