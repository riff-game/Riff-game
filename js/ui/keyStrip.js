// Proužek pěti kláves hráče; s volbou edit jde každou klávesu kliknutím změnit
import { LANE_COLORS } from '../config.js';
import { bindKey, playerKeys } from '../core/keys.js';
import { keyLabel } from './keyLabels.js';

const HINT = 'Select a key to change it.';
let waiting = null; // { player, lane } klávesy, na jejíž náhradu se čeká
let message = HINT;

export function keyStrip(player, edit = false) {
  const strip = document.createElement('div');
  strip.className = 'key-strip';
  strip.dataset.player = player;
  if (!edit) strip.setAttribute('aria-hidden', 'true');
  LANE_COLORS.forEach((color, lane) => {
    const key = document.createElement(edit ? 'button' : 'span');
    key.style.setProperty('--lane', color);
    if (edit) {
      key.type = 'button';
      key.dataset.lane = lane;
      key.onclick = () => { waiting = { player, lane }; message = `Press a new key for string ${lane + 1}. Esc cancels.`; refreshKeys() };
    }
    strip.append(key);
  });
  fill(strip);
  return strip;
}

export function keyHint() {
  const hint = document.createElement('p');
  hint.className = 'key-hint';
  hint.setAttribute('role', 'status');
  if (!waiting) message = HINT;
  hint.textContent = message;
  return hint;
}

function fill(strip) {
  const player = Number(strip.dataset.player);
  [...strip.children].forEach((key, lane) => {
    const label = keyLabel(playerKeys(player)[lane]);
    const active = waiting?.player === player && waiting.lane === lane && key.tagName === 'BUTTON';
    key.textContent = active ? '?' : label;
    key.classList.toggle('long', !active && label.length > 1);
    if (key.tagName !== 'BUTTON') return;
    key.classList.toggle('waiting', active);
    key.setAttribute('aria-label', `Player ${player + 1}, string ${lane + 1}, key ${label}`);
  });
}

// Přepíše všechny proužky na obrazovce
export function refreshKeys() {
  document.querySelectorAll('.key-strip').forEach(fill);
  const hint = document.querySelector('.key-hint');
  if (hint) hint.textContent = message;
}

function stop(text = HINT) { waiting = null; message = text; refreshKeys() }

// Obrazovku s čekající klávesou mohl hráč mezitím opustit
const listening = () => waiting && document.querySelector('#menu:not([hidden]) .key-strip .waiting');

addEventListener('keydown', e => {
  if (!listening()) { waiting = null; return }
  if (e.code === 'Tab') { stop(); return }
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.repeat || ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock'].includes(e.key)) return;
  if (e.code === 'Escape') { stop(); return }
  const { player, lane } = waiting, plain = !(e.shiftKey || e.ctrlKey || e.altKey || e.metaKey);
  const done = bindKey(player, lane, e.code, plain ? e.key : '');
  if (!done) { message = 'That key cannot be used. Try a letter or a number.'; refreshKeys() }
  else if (done.swapped) stop(`${keyLabel(e.code)} was already in use, so the two keys swapped.`);
  else stop();
}, { capture: true });

addEventListener('pointerdown', e => { if (waiting && !e.target.closest?.('.key-strip button')) stop() }, { capture: true });
