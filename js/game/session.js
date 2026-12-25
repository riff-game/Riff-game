// Životní cyklus přehrávání: příprava zvuku, start, zastavení, zásah mimo notu
import { state } from '../core/state.js';
import { $ } from '../utils/dom.js';
import { START_DELAY } from '../config.js';
import { setupContext, createOutput, disconnectOutput } from '../audio/engine.js';
import { buildAmp, filter } from '../audio/amp.js';
import { drums } from '../audio/drums.js';
import { backing } from '../audio/backing.js';
import { noVocals } from '../audio/processing.js';
import { resetPlayer } from './player.js';
import { laneOf } from './notes.js';
import { hud, say } from '../ui/hud.js';

// Připraví zvuk před přehráváním
export async function ready() {
  if (!state.ac) setupContext();
  await state.ac.resume();
  halt();
  createOutput();
  buildAmp();
}

export function halt() {
  state.playing = false;
  state.paused = false;
  state.jam = false;
  state.accidental = 0;
  state.resumeAt = 0;
  disconnectOutput();
  if (state.src) { state.src.stop(); state.src = null }
  if (state.base) { state.base.stop(); state.base = null }
  $('stop').disabled = true;
  $('pause').disabled = true;
  $('stop').textContent = 'Stop';
}

// mode: 'mine' | 'inst' | 'guitar' | AudioBuffer (oddělená kytara)
// meta: {title, key, bpm, style}; key určuje rekord, bpm a style zapnou doprovod.
// Duel navíc: duel 'local' | 'online' a startsIn() = kolik sekund zbývá do společného začátku
export async function play(list, back, mode, credits = null, meta = null) {
  await ready();
  state.last = [list, back, mode, credits, meta];
  state.credits = credits;
  state.meta = meta;
  state.t0 = state.ac.currentTime + (meta?.startsIn?.() ?? START_DELAY);
  const online = meta?.duel === 'online', notes = () => list.map(n => ({ ...n, t: state.t0 + n.at, done: false }));
  resetPlayer(state, notes());
  state.duel = meta?.duel ? { online, rival: resetPlayer({ finished: false }, online ? [] : notes()) } : null;
  if (mode && mode.duration) {
    state.base = state.ac.createBufferSource(); state.base.buffer = back; state.base.connect(state.out); state.base.start(state.t0);
    state.src = state.ac.createBufferSource(); state.src.buffer = mode;
    state.full = state.ac.createGain(); state.bg = state.ac.createGain(); state.full.gain.value = 0;
    state.src.connect(state.full).connect(state.out); state.src.start(state.t0);
  } else if (back && mode !== 'guitar') {
    state.src = state.ac.createBufferSource(); state.src.buffer = mode === 'inst' ? noVocals(back) : back;
    state.full = state.ac.createGain(); state.bg = state.ac.createGain(); state.full.gain.value = 0;
    state.src.connect(state.full).connect(state.out);
    state.src.connect(filter('peaking', 700, .5, -22)).connect(state.bg).connect(state.out);
    state.src.start(state.t0);
  }
  state.end = state.t0 + (back ? back.duration : Math.max(...list.map(n => n.at + n.len))) + 1;
  const length = state.end - state.t0 - 1;
  if (mode === 'mine') drums(state.t0, length);
  else if (!back && meta?.bpm) backing(list, meta, state.t0, length);
  state.playing = true; hud();
  $('menu').hidden = true; $('stop').disabled = false; $('pause').disabled = online; // soupeři po síti skladba běží dál
}

// Pauza zmrazí čas AudioContextu, takže se zastaví zvuk i noty zároveň
export function pause() {
  if (!state.playing) return false;
  state.resumeAt = 0;
  if (!state.paused) { state.paused = true; state.ac.suspend() }
  return true;
}

export function resume() {
  if (!state.paused) return;
  state.paused = false; state.resumeAt = 0;
  state.ac.resume();
}

// Skladba vygenerovaná z not (tempo v bpm)
export function playSong(one, bpm, meta = null) {
  const u = 30 / bpm; laneOf(one); let at = 0;
  return play(one.map(n => { const o = { ...n, at, len: n.len * u }; at += o.len; return o }), undefined, undefined, null, meta);
}

// Přepíná mezi plnou směsí a směsí bez kytary
export function guitar(on, len) {
  const t = state.ac.currentTime;
  for (const [g, now, later] of [[state.full, on ? 1 : 0, 0], [state.bg, on ? 0 : 1, 1]]) {
    g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(now, t, .02);
    if (on) g.gain.setTargetAtTime(later, t + Math.max(.45, len), .05);
  }
}

export function miss(player = state) {
  player.combo = 0; player.misses++; say('Miss', player);
  if (state.src) guitar(false);
  hud();
}
