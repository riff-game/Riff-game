// Herní smyčka: propásnuté noty, konec skladby a podklady pro pohled (3D pódium nebo plochý)
import { $ } from '../utils/dom.js';
import { state } from '../core/state.js';
import { HIT_WINDOW, STYLE_PRESETS } from '../config.js';
import { songNow } from '../game/clock.js';
import { multiplier } from '../game/scores.js';
import { miss, resume } from '../game/session.js';
import { finish } from './screens/results.js';
import { updateOverlay } from './overlay.js';
import { createStage } from './stage/stage.js';
import { createFlat } from './flat.js';

const PRESS_MS = 160;
const FREE_BEAT = .5;          // rozestup pražců, když tempo neznáme (s)
const MENU_BEAT = 60 / 92;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let view = null, last = 0, lastHit = 0, lastMultiplier = 1;

export async function startView() {
  // Písma se kreslí i do textur, proto musí být načtená předem
  await Promise.race([
    Promise.allSettled([document.fonts.load('40px "Dela Gothic One"', 'RIFF'), document.fonts.load('700 20px "Barlow Condensed"')]),
    new Promise(done => setTimeout(done, 2500)),
  ]);
  try {
    view = createStage($('c'));
  } catch (e) {
    console.info('Using the flat view:', e.message);
    view = createFlat($('c'));
  }
  draw(performance.now());
}

export const laneAt = clientX => view ? view.laneAt(clientX) : 0;

function knownBeat() {
  if (state.rec) return null;
  if (state.last?.[2] === 'mine') return 60 / STYLE_PRESETS[state.my.style].bpm;
  return state.meta?.bpm ? 60 / state.meta.bpm : null;
}

// Zpracuje nové zásahy a chyby z herní logiky
function playEffects(now, still) {
  for (const e of state.effects.splice(0)) {
    if (e.kind === 'miss') { view.miss(); continue }
    view.hit(e.lane, e.kind === 'perfect', still);
    lastHit = now;
  }
}

function draw(now) {
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)), still = reducedMotion.matches;
  last = now;
  if (state.resumeAt && now >= state.resumeAt) resume();

  const mode = state.playing ? 'play' : state.rec ? 'record' : 'menu';
  let time = 0;
  if (mode === 'play') {
    const t = songNow();
    time = t - state.t0;
    for (const n of state.notes) {
      if (t - n.t <= HIT_WINDOW) break;
      if (n.done) continue;
      n.done = n.missed = true;
      state.effects.push({ kind: 'miss', lane: n.lane });
      miss();
    }
  } else if (mode === 'record' && state.rec.length) {
    time = state.ac.currentTime - state.recT;
  }
  playEffects(now, still);

  const beat = mode === 'menu' ? MENU_BEAT : knownBeat();
  const clock = mode === 'menu' ? now / 1000 : time;
  const m = mode === 'play' ? multiplier(state.combo) : 1;
  if (m > lastMultiplier && m === 4) view.ignite();
  lastMultiplier = m;

  // Bez známého tempa tepou světla podle zásahů hráče
  const pulse = beat
    ? (1 - (clock / beat - Math.floor(clock / beat))) ** 3 * (mode === 'menu' ? .45 : state.paused ? 0 : 1)
    : Math.max(0, 1 - (now - lastHit) / 350);

  view.render({
    now, dt, mode, time, still, pulse,
    notes: mode === 'play' ? state.notes : state.rec ?? [],
    beat: beat ?? FREE_BEAT,
    energy: mode === 'menu' ? .35 : (m - 1) / 3,
    press: state.flash.map(t => Math.max(0, 1 - (now - t) / PRESS_MS)),
  });
  updateOverlay(now, mode, time);

  if (state.playing && !state.paused && state.ac.currentTime > state.end) finish();
  requestAnimationFrame(draw);
}
