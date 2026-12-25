// Ovládání hudby vpravo nahoře v menu: vypínač s ukazatelem úrovně a posuvník hlasitosti
import { $ } from '../utils/dom.js';
import { settings, setSetting, SETTING_LIMITS } from '../core/settings.js';
import { applyMusicVolume, lobbyTime, musicBlocked, unlockMusic } from '../audio/lobby.js';

let before = settings.music || SETTING_LIMITS.music.value; // hlasitost, na kterou se vrátí vypnutá hudba
let shown = '', silent = false, blockedSince = 0;
const BLOCKED_MS = 800; // povolený zvuk se rozbíhá také chvíli
const CLICK = matchMedia('(pointer: coarse)').matches ? 'Tap to play' : 'Click to play';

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

// Volá smyčka hry; do stránky zapisuje jen při změně. visible: obrazovka, na které hudba hraje
export function updateMusicPanel(now, visible) {
  if (!musicBlocked()) blockedSince = 0; else blockedSince ||= now;
  const blocked = blockedSince > 0 && now - blockedSince > BLOCKED_MS;
  const playing = lobbyTime() !== null, state = `${settings.music}|${playing}|${blocked}|${visible}`;
  if (state === shown) return;
  shown = state;
  $('music-panel').hidden = !visible;
  $('music-panel').classList.toggle('playing', playing);
  $('music-panel').classList.toggle('blocked', blocked);
  document.querySelector('.music-label').textContent = blocked ? CLICK : 'Music';
  $('music-toggle').setAttribute('aria-label', blocked ? `Music: ${CLICK}` : 'Music');
  $('music-toggle').setAttribute('aria-pressed', String(settings.music > 0));
  $('music-volume').value = settings.music;
  // Posuvník v nastavení ukazuje totéž
  const slider = document.querySelector('#menu input[data-setting="music"]');
  if (slider && Number(slider.value) !== settings.music) { slider.value = settings.music; slider.dispatchEvent(new Event('input')) }
}
