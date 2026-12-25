// Herní smyčka: propásnuté noty, konec skladby a podklady pro pohled (3D pódium nebo plochý)
import { $ } from '../utils/dom.js';
import { state } from '../core/state.js';
import { HIT_WINDOW, LANE_COUNT, STYLE_PRESETS } from '../config.js';
import { songNow } from '../game/clock.js';
import { multiplier } from '../game/scores.js';
import { miss, resume } from '../game/session.js';
import { reportScore } from '../game/online.js';
import { finish } from './screens/results.js';
import { LOBBY_BPM, lobbyMusic, lobbyTime } from '../audio/lobby.js';
import { hearBeat } from '../audio/beat.js';
import { crowdWatches, readyCrowd, takeMood } from './crowd.js';
import { updateMusicPanel } from './musicPanel.js';
import { updateOverlay } from './overlay.js';
import { createStage } from './stage/stage.js';
import { createFlat } from './flat.js';

const PRESS_MS = 160;
const FREE_BEAT = .5;          // rozestup pražců, když tempo neznáme (s)
const MENU_BEAT = 60 / LOBBY_BPM;
// Obrazovky, kde hráč pracuje s vlastním zvukem: hudba z menu tam mlčí
const QUIET_SCREENS = new Set(['rack', 'editor', 'studio', 'play-options']);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const TOUCH_LANES = LANE_COUNT; // dotyky druhého hráče mají čísla strun 5–9
let view = null, last = 0, lastHit = 0, song = 0;
const lastMultiplier = [1, 1];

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

// Klikání do pódia v menu
export const pokeStage = (x, y) => view?.poke(x, y) ?? null;
export const stageKindAt = (x, y) => view?.kindAt(x, y) ?? null;
export const strum = lane => view?.strum(lane);

export const laneAt = clientX => view ? view.laneAt(clientX) : 0;

function knownBeat() {
  if (state.rec) return null;
  if (state.last?.[2] === 'mine') return 60 / STYLE_PRESETS[state.my.style].bpm;
  return state.meta?.bpm ? 60 / state.meta.bpm : null;
}

// Dotyk na místě clientX: hráč a jeho struna
export function touch(clientX) {
  const lane = laneAt(clientX);
  return lane < TOUCH_LANES ? [lane, state] : [lane - TOUCH_LANES, state.duel.rival];
}

// Zpracuje nové zásahy a chyby z herní logiky
function playEffects(player, index, now, still) {
  for (const e of player.effects.splice(0)) {
    if (state.playing) crowdWatches(index, e.kind !== 'miss', now);
    if (e.kind === 'miss') { view.miss(); continue }
    view.hit(e.lane, e.kind === 'perfect', still, index);
    lastHit = now;
  }
}

function draw(now) {
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)), still = reducedMotion.matches;
  last = now;
  if (state.resumeAt && now >= state.resumeAt) resume();

  const mode = state.playing ? 'play' : state.rec ? 'record' : 'menu';
  const players = mode === 'play' && state.duel && !state.duel.online ? [state, state.duel.rival] : [state];
  let time = 0;
  if (mode === 'play') {
    if (song !== state.t0) { song = state.t0; readyCrowd(players.length) }
    const t = songNow();
    time = t - state.t0;
    for (const player of players) for (const n of player.notes) {
      if (t - n.t <= HIT_WINDOW) break;
      if (n.done) continue;
      n.done = n.missed = true;
      player.effects.push({ kind: 'miss', lane: n.lane });
      miss(player);
    }
    if (state.duel?.online) reportScore(now);
  } else if (mode === 'record' && state.rec.length) {
    time = state.ac.currentTime - state.recT;
  }
  players.forEach((player, i) => playEffects(player, i, now, still));

  const beat = mode === 'menu' ? MENU_BEAT : knownBeat();
  const musical = mode === 'menu' && !QUIET_SCREENS.has($('menu').dataset.screen);
  lobbyMusic(musical);
  updateMusicPanel(now, musical && !$('menu').hidden && $('menu').scrollTop < 8); // posunutý obsah by panel zakryl
  const clock = mode === 'menu' ? lobbyTime() ?? now / 1000 : time;
  const multipliers = players.map(p => mode === 'play' ? multiplier(p.combo) : 1), m = Math.max(...multipliers);
  multipliers.forEach((v, i) => {
    if (v > lastMultiplier[i] && v === 4) view.ignite();
    lastMultiplier[i] = v;
  });

  // Pódium se hýbe podle basů a kopáku, které opravdu hrají. Když nejsou slyšet (ztlumeno, vlastní kytara), podle tempa,
  // a bez známého tempa podle zásahů hráče.
  const heard = mode === 'record' ? null : hearBeat(dt);
  const pulse = heard ? heard.kick * (mode === 'menu' ? .8 : 1) : beat
    ? (1 - (clock / beat - Math.floor(clock / beat))) ** 3 * (mode === 'menu' ? .45 : state.paused ? 0 : 1)
    : Math.max(0, 1 - (now - lastHit) / 350);

  const mood = takeMood();
  if (mood !== null) view.crowd(mood);

  view.render({
    now, dt, mode, time, still, pulse,
    bass: heard ? heard.bass : pulse * .8,
    players: players.map(p => ({
      notes: mode === 'play' ? p.notes : state.rec ?? [],
      press: p.flash.map(t => Math.max(0, 1 - (now - t) / PRESS_MS)),
    })),
    beat: beat ?? FREE_BEAT,
    energy: mode === 'menu' ? .35 : (m - 1) / 3,
  });
  updateOverlay(now, mode, time, view.centerOf);

  if (state.playing && !state.paused && state.ac.currentTime > state.end) finish();
  requestAnimationFrame(draw);
}
