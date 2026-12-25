// Panely nad plátnem: násobič, řada diod, průběh skladby, hodnocení zásahu, odpočet a nahrávání
import { state } from '../core/state.js';
import { $ } from '../utils/dom.js';
import { multiplier } from '../game/scores.js';

const JUDGE_MS = 520;
const shown = {};

// Do DOM se zapisuje jen při změně, smyčka běží 60× za sekundu
function set(key, value, apply) {
  if (shown[key] === value) return;
  shown[key] = value;
  apply(value);
}

export function updateOverlay(now, mode, time) {
  set('mode', mode, v => { $('hud').dataset.mode = v });

  const m = multiplier(state.combo);
  set('multiplier', m, v => {
    $('multiplier').textContent = `×${v}`;
    $('hud').dataset.multiplier = v;
  });
  set('leds', m === 4 ? 10 : state.combo % 10, v => {
    [...$('leds').children].forEach((led, i) => led.classList.toggle('on', i < v));
  });

  const length = state.end - state.t0 - 1;
  const progress = mode === 'play' && length > 0 ? Math.max(0, Math.min(1, time / length)) : 0;
  set('progress', Math.round(progress * 400), v => { $('progress').style.transform = `scaleX(${v / 400})` });

  const age = now - state.textT;
  const text = state.text && age < JUDGE_MS && mode === 'play' ? state.text : '';
  set('judge', text && `${text}${state.textT}`, () => {
    const el = $('judge');
    el.textContent = text;
    el.dataset.kind = text;
    if (text) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '' }
  });

  // Odpočet na začátku a po pauze
  const wait = mode !== 'play' ? 0
    : state.resumeAt ? (state.resumeAt - now) / 500
    : state.paused ? 0 : -time;
  set('count', wait > 0 ? Math.ceil(wait) : 0, v => { $('count').textContent = v || '' });
  set('title', wait > 0 && !state.resumeAt ? state.meta?.title ?? '' : '', v => { $('song-title').textContent = v });

  set('accidental', state.accidental, v => {
    for (const b of document.querySelectorAll('[data-acc]')) b.setAttribute('aria-pressed', String(Number(b.dataset.acc) === v));
  });

  const notes = state.rec?.length ?? 0;
  set('rec', mode === 'record' ? `${notes}|${Math.floor(time)}` : '', () => {
    $('rec-time').textContent = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
    $('rec-hint').textContent = notes
      ? `${notes} ${notes === 1 ? 'note' : 'notes'} on tape`
      : 'Hit any string. Recording starts with your first note.';
  });
}
