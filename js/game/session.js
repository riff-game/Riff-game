// Životní cyklus přehrávání: příprava zvuku, start, zastavení, zásah mimo notu
import { state } from '../core/state.js';
import { $ } from '../utils/dom.js';
import { DEFAULT_FX, START_DELAY } from '../config.js';
import { setupContext, createOutput, disconnectOutput } from '../audio/engine.js';
import { buildAmp, filter, ownSettingsFx } from '../audio/amp.js';
import { drums } from '../audio/drums.js';
import { noVocals } from '../audio/processing.js';
import { laneOf } from './notes.js';
import { hud, say } from '../ui/hud.js';

// Připraví zvuk (volitelně s vlastním nastavením) před přehráváním
export async function ready(custom) {
  state.fx = custom ? ownSettingsFx() : DEFAULT_FX;
  if (!state.ac) setupContext();
  await state.ac.resume();
  halt();
  createOutput();
  buildAmp();
}

export function halt() {
  state.playing = false;
  disconnectOutput();
  if (state.src) { state.src.stop(); state.src = null }
  $('stop').disabled = true;
  $('stop').textContent = 'Stop';
}

// mode: 'mine' | 'inst' | 'guitar' | AudioBuffer (oddělená kytara)
export async function play(list, back, mode, credits = null) {
  await ready(mode === 'mine');
  state.last = [list, back, mode, credits];
  state.credits = credits;
  state.t0 = state.ac.currentTime + START_DELAY;
  state.notes = list.map(n => ({ ...n, t: state.t0 + n.at, done: false }));
  if (mode && mode.duration) {
    const base = state.ac.createBufferSource(); base.buffer = back; base.connect(state.out); base.start(state.t0);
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
  if (mode === 'mine') drums(state.t0, state.end - state.t0 - 1);
  state.score = state.combo = state.best = state.hits = 0;
  state.playing = true; hud();
  $('menu').hidden = true; $('stop').disabled = false;
}

// Skladba vygenerovaná z not (tempo v bpm)
export function playSong(one, bpm) {
  const u = 30 / bpm; laneOf(one); let at = 0;
  play(one.map(n => { const o = { ...n, at, len: n.len * u }; at += o.len; return o }));
}

// Přepíná mezi plnou směsí a směsí bez kytary
export function guitar(on, len) {
  const t = state.ac.currentTime;
  for (const [g, now, later] of [[state.full, on ? 1 : 0, 0], [state.bg, on ? 0 : 1, 1]]) {
    g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(now, t, .02);
    if (on) g.gain.setTargetAtTime(later, t + Math.max(.45, len), .05);
  }
}

export function miss() {
  state.combo = 0; say('Miss');
  if (state.src) guitar(false);
  hud();
}
