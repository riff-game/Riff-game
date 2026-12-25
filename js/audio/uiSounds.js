// Zvuky tlačítek: každý druh má svou nahrávku
import { SAMPLES, CROWD, loadSamples, playSample, wakeSamples } from './samples.js';

// Tlačítka, která hrají sama, a Ready, které jen přepíná
const SILENT = '.try-string, .acc-button, .pad';
const KINDS = [['toggle', '.footswitch, .cab, .ready-button, #music-toggle'], ['start', '.song-play.playable, .duel-side .song-play'], ['back', '.riff-back, #stop, #pause']];

export function setupUiSounds() {
  loadSamples(Object.keys(SAMPLES).filter(name => !CROWD.includes(name)));
  addEventListener('pointerdown', wakeSamples, { capture: true });
  addEventListener('click', e => {
    const button = e.target.closest?.('button');
    if (!button || button.disabled || button.matches(SILENT)) return;
    const kind = KINDS.find(([, selector]) => button.matches(selector))?.[0] ?? 'click';
    playSample(`button-${kind}`, { rate: kind === 'start' ? 1 : .97 + Math.random() * .06 }); // ať opakované klikání nezní strojově
  }, { capture: true });
}
