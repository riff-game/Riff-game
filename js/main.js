// VstupnĂ­ bod: registrace obrazovek, propojenĂ­ ovlĂˇdĂˇnĂ­ (klĂˇvesnice, dotyk, Stop) a hernĂ­ smyÄŤka
import { $ } from './utils/dom.js';
import { state } from './core/state.js';
import { KEYS, LANE_COUNT } from './config.js';
import { go } from './ui/navigation.js';
import './ui/screens/routes.js'; // registruje vĹˇechny obrazovky (musĂ­ bĂ˝t pĹ™ed go)
import { press } from './game/input.js';
import { stopRec } from './ui/screens/ownSong.js';
import { finish } from './ui/screens/results.js';
import { draw } from './ui/render.js';

$('stop').onclick = () => {
  if (state.rec) stopRec();
  else if (state.playing) finish();
};

addEventListener('keydown', e => {
  if (e.code === 'Escape') $('stop').click();
  const i = KEYS.indexOf(e.code);
  if (i >= 0 && !e.repeat) press(i);
});

const cv = $('c');
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect();
  press(Math.min(LANE_COUNT - 1, Math.floor((e.clientX - r.left) / r.width * LANE_COUNT)));
});

go('home');
draw();
