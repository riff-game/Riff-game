// Vstupní bod: registrace obrazovek, propojení ovládání (klávesnice, dotyk, Pause, Stop) a herní smyčka
import { $ } from './utils/dom.js';
import { state } from './core/state.js';
import { KEYS, LANE_COUNT } from './config.js';
import { go } from './ui/navigation.js';
import './ui/screens/routes.js'; // registruje všechny obrazovky (musí být před go)
import { press } from './game/input.js';
import { stopRec } from './ui/screens/ownSong.js';
import { finish } from './ui/screens/results.js';
import { continueSong } from './ui/screens/pause.js';
import { draw } from './ui/render.js';

$('stop').onclick = () => {
  if (state.rec) stopRec();
  else if (state.playing) finish();
};

// Běžící hra -> pauza; pauza (menu nebo odpočet) -> pokračování, resp. zpět do pauzy
function togglePause() {
  if (state.paused && !state.resumeAt) continueSong();
  else go('pause');
}
$('pause').onclick = togglePause;

function escape(e) {
  if (state.rec) $('stop').click();
  else if (state.playing) {
    // Podobrazovka pauzy (nastavení) má vlastní Back
    const back = document.querySelector('#menu:not([hidden]) .riff-back');
    back ? back.click() : togglePause();
  } else if (!e.target.closest?.('input, select')) {
    document.querySelector('#menu .riff-back')?.click();
  }
}

addEventListener('keydown', e => {
  if (e.code === 'Escape' && !e.repeat) { escape(e); return }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const i = KEYS.indexOf(e.code);
  if (i >= 0 && !e.repeat) press(i);
});

// Skrytá záložka nekreslí noty, ale zvuk by běžel dál
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && (!state.paused || state.resumeAt)) go('pause');
});

const cv = $('c');
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect();
  press(Math.min(LANE_COUNT - 1, Math.floor((e.clientX - r.left) / r.width * LANE_COUNT)));
});

go('home');
draw();
