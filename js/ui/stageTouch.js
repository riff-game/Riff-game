// Klikání do pódia za menu: reproduktory, bicí, světla, publikum
import { $ } from '../utils/dom.js';
import { loadSamples, playSample } from '../audio/samples.js';
import { pokeStage, stageKindAt } from './render.js';

const menu = $('menu');

// Kliklo se na místo, kde je skrz menu vidět pódium?
function seesStage(target) {
  for (let n = target; n && n !== menu; n = n.parentElement) {
    if (n.matches('button, a, input, select, textarea, label')) return false;
    const { backgroundImage, backgroundColor } = getComputedStyle(n);
    if (backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor)) return false;
  }
  return true;
}

export function setupStageTouch() {
  loadSamples(['cheer-2', 'cheer-3']);
  menu.addEventListener('click', e => {
    if (!seesStage(e.target)) return;
    const pan = (e.clientX / innerWidth - .5) * 1.2;
    for (const sound of pokeStage(e.clientX, e.clientY) ?? []) playSample(sound, { gain: sound.startsWith('cheer') ? .45 : .7, pan });
  });
  // Ukazatel prozradí, že věci na pódiu reagují
  let frame = 0;
  menu.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const kind = seesStage(e.target) && stageKindAt(e.clientX, e.clientY);
      menu.style.cursor = kind && kind !== 'floor' ? 'pointer' : '';
    });
  });
}
