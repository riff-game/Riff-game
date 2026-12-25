// Popisky kláves hráče 2. Pátá klávesa má na každé klávesnici jiný znak (česká ů), Chrome ho umí zjistit.
import { RIVAL_KEYS, RIVAL_LABELS } from '../config.js';

let labels = [...RIVAL_LABELS];
export const rivalLabels = () => labels;

export async function readKeyLabels() {
  try {
    const layout = await navigator.keyboard.getLayoutMap();
    labels = RIVAL_KEYS.map((key, i) => layout.get(key)?.toUpperCase() ?? labels[i]);
  } catch { /* jiný prohlížeč: zůstává americké rozložení */ }
}
