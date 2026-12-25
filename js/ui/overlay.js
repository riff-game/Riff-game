// Panely nad plátnem: násobič, řada diod, průběh skladby, hodnocení zásahu, odpočet a nahrávání
import { state } from '../core/state.js';
import { $, plainLetters } from '../utils/dom.js';
import { playerName, typedName } from '../core/names.js';
import { room } from '../game/online.js';
import { multiplier } from '../game/scores.js';

const JUDGE_MS = 520;
const FULL_TUG = 1500; // náskok, který na začátku skladby přetáhne pásku až na kraj
const shown = {};

// Do DOM se zapisuje jen při změně, smyčka běží 60× za sekundu
function set(key, value, apply) {
  if (shown[key] === value) return;
  shown[key] = value;
  apply(value);
}

// Nápis Perfect!/Good/Miss jednoho hráče
function judge(id, player, now, mode) {
  const text = player?.text && now - player.textT < JUDGE_MS && mode === 'play' ? player.text : '';
  set(id, text && `${text}${player.textT}`, () => {
    const el = $(id);
    el.textContent = text;
    el.dataset.kind = text;
    if (text) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '' }
  });
}

// Tabule duelu: skóre obou a páska, která se přetahuje k vedoucímu hráči
function versus(duel) {
  set('duel', duel ? (duel.online ? 'online' : 'local') : '', v => {
    $('hud').dataset.duel = v;
    $('versus').hidden = !v;
  });
  if (!duel) return;
  const { rival, online } = duel, away = online && !room.rival;
  set('name-1', online ? typedName(0) || 'You' : playerName(0), v => { $('name-1').textContent = v });
  set('name-2', !online ? playerName(1) : `${room.rivalName || 'Rival'}${away ? ' left' : ''}`, v => { $('name-2').textContent = v });
  [state, rival].forEach((player, i) => {
    set(`score-${i + 1}`, player.score, v => { $(`score-${i + 1}`).textContent = v });
    set(`combo-${i + 1}`, player.combo && `×${multiplier(player.combo)} · ${player.combo}`, v => { $(`combo-${i + 1}`).textContent = v || '\u00a0' });
  });
  const lead = (state.score - rival.score) / Math.max(state.score, rival.score, FULL_TUG);
  set('tug', Math.round(lead * 50), v => { $('tug').style.transform = `translateX(${v}%)` });
}

export function updateOverlay(now, mode, time, centerOf) {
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

  const duel = mode === 'play' ? state.duel : null, local = duel && !duel.online;
  versus(duel);
  judge('judge', state, now, mode);
  judge('judge-2', local && duel.rival, now, mode);
  // U dvou hmatníků patří nápis pod ten svůj
  [['judge', 0], ['judge-2', 1]].forEach(([id, player]) => {
    set(`${id}-x`, local ? Math.round(centerOf(player) - innerWidth / 2) : 0, v => { $(id).style.left = `${2 * v}px` });
  });

  // Odpočet na začátku a po pauze
  const wait = mode !== 'play' ? 0
    : state.resumeAt ? (state.resumeAt - now) / 500
    : state.paused ? 0 : -time;
  set('count', wait > 0 ? Math.ceil(wait) : 0, v => { $('count').textContent = v || '' });
  set('title', wait > 0 && !state.resumeAt ? state.meta?.title ?? '' : '', v => { $('song-title').textContent = v; plainLetters($('song-title')) });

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
