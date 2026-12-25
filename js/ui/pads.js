// Tlačítka strun na úvodní obrazovce: kliknutím i klávesou se promáčknou a zahrají tón
import { LANE_COLORS } from '../config.js';
import { playerKeys } from '../core/keys.js';
import { playSample } from '../audio/samples.js';
import { keyLabel } from './keyLabels.js';
import { strum } from './render.js';

const HOLD = 130; // ms, ať je i krátké klepnutí vidět
const padAt = lane => document.querySelectorAll('#menu:not([hidden]) .pad')[lane];

export function pads() {
  const strip = document.createElement('div');
  strip.className = 'key-strip pads';
  strip.dataset.player = 0;
  LANE_COLORS.forEach((color, lane) => {
    const pad = document.createElement('button'), label = keyLabel(playerKeys(0)[lane]);
    pad.type = 'button'; pad.className = 'pad';
    pad.style.setProperty('--lane', color);
    pad.textContent = label; pad.setAttribute('aria-label', `String ${lane + 1}, key ${label}`);
    pad.addEventListener('pointerdown', e => { if (!e.button) strikePad(lane) });
    pad.addEventListener('click', e => { if (!e.detail) { strikePad(lane); releasePad(lane) } }); // Enter a mezerník
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) pad.addEventListener(type, () => releasePad(lane));
    strip.append(pad);
  });
  return strip;
}

// Vrací false, když tlačítka nejsou na obrazovce
export function strikePad(lane) {
  const pad = padAt(lane);
  if (!pad) return false;
  pad.since = performance.now();
  pad.classList.remove('down'); void pad.offsetWidth; // vlna se rozběhne znovu i při rychlém klikání
  pad.classList.add('down');
  playSample(`string-${lane + 1}`, { gain: .8, pan: (lane - 2) * .12 });
  strum(lane);
  return true;
}

export function releasePad(lane) {
  const pad = padAt(lane), since = pad?.since;
  if (since) setTimeout(() => { if (pad.since === since) pad.classList.remove('down') }, Math.max(0, HOLD - performance.now() + since));
}
