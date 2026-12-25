// Vstupní bod: registrace obrazovek, propojení ovládání (klávesnice, dotyk, Pause, Stop) a herní smyčka
import { $ } from './utils/dom.js';
import { state } from './core/state.js';
import { findKey } from './core/keys.js';
import { go } from './ui/navigation.js';
import './ui/screens/routes.js'; // registruje všechny obrazovky (musí být před go)
import { press } from './game/input.js';
import { stopRec } from './ui/screens/ownSong.js';
import { finish } from './ui/screens/results.js';
import { continueSong } from './ui/screens/pause.js';
import { claimMusic, unlockMusic, lobbyMusic } from './audio/lobby.js';
import { setupUiSounds } from './audio/uiSounds.js';
import { owner } from './songs/sharedLibrary.js';
import { CODE_PATTERN } from './game/protocol.js';
import { setupMusicPanel } from './ui/musicPanel.js';
import { readKeyLabels } from './ui/keyLabels.js';
import { refreshKeys } from './ui/keyStrip.js';
import { startView, touch } from './ui/render.js';
import { releasePad, strikePad } from './ui/pads.js';
import { setupStageTouch } from './ui/stageTouch.js';

$('stop').onclick = () => {
  if (state.rec) stopRec();
  else if (state.playing) finish();
};

// Běžící hra -> pauza; pauza (menu nebo odpočet) -> pokračování, resp. zpět do pauzy
function togglePause() {
  if (state.duel?.online && !$('menu').hidden) { $('menu').hidden = true; return }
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
  const key = findKey(e.code);
  if (!key) return;
  // Lomítko a apostrof by ve Firefoxu otevřely hledání
  if ((state.playing || state.rec || state.jam) && !e.target.closest?.('input, select')) e.preventDefault();
  if (e.repeat) return;
  if (!key.player && !e.target.closest?.('input, select') && strikePad(key.lane)) return;
  if (!key.player) press(key.lane);
  else if (state.playing && state.duel && !state.duel.online) press(key.lane, state.duel.rival);
});

addEventListener('keyup', e => { const key = findKey(e.code); if (key && !key.player) releasePad(key.lane) });

// Při nahrávání a brnkání drží ↑ křížek a ↓ béčko
const ACCIDENTAL_KEYS = { ArrowUp: 1, ArrowDown: -1 };
addEventListener('keydown', e => {
  const acc = ACCIDENTAL_KEYS[e.code];
  if (!acc || !(state.rec || state.jam) || e.target.closest?.('input, select')) return;
  e.preventDefault();
  state.accidental = acc;
});
addEventListener('keyup', e => {
  if (ACCIDENTAL_KEYS[e.code] === state.accidental) state.accidental = 0;
});
addEventListener('blur', () => { state.accidental = 0 });

// Dotykem: podržení platí, dokud prst drží; krátké klepnutí posuvku zapne natrvalo a další ji vypne
const TAP_MS = 250;
for (const button of document.querySelectorAll('[data-acc]')) {
  const acc = Number(button.dataset.acc);
  let since = 0, wasOn = false;
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    since = performance.now(); wasOn = state.accidental === acc;
    state.accidental = acc;
  });
  const release = () => {
    if (state.accidental === acc && (wasOn || performance.now() - since > TAP_MS)) state.accidental = 0;
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('click', e => { if (!e.detail) state.accidental = state.accidental === acc ? 0 : acc }); // klávesnice
}

for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { claimMusic(); unlockMusic() }, { capture: true });
addEventListener('load', () => { claimMusic(); unlockMusic() });
addEventListener('focus', claimMusic);

// Skrytá záložka nekreslí noty, ale zvuk by běžel dál
document.addEventListener('visibilitychange', () => {
  if (document.hidden) lobbyMusic(false);
  if (document.hidden && state.playing && !state.duel?.online && (!state.paused || state.resumeAt)) go('pause');
});

$('c').addEventListener('pointerdown', e => press(...touch(e.clientX)));

readKeyLabels().then(refreshKeys);
setupMusicPanel();
setupUiSounds();
setupStageTouch();
const address = new URLSearchParams(location.search), invite = address.get('room')?.toUpperCase();
owner.mode = address.has('upload'); // /upload: správa skladeb pro všechny
if (CODE_PATTERN.test(invite)) go('room', invite);
else if (owner.mode) go('upload', { back: () => go('home') });
else go('home');
startView();
