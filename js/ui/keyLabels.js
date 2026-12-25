// Popisky kláves podle skutečné klávesnice: rozložení prozradí Chrome, jinde platí znak napsaný při volbě klávesy
import { playerKeys, typed } from '../core/keys.js';

const SIGNS = {
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', Slash: '/', Backquote: '`', IntlBackslash: '\\', ArrowLeft: '←', ArrowRight: '→',
  NumpadAdd: 'N+', NumpadSubtract: 'N-', NumpadMultiply: 'N*', NumpadDivide: 'N/', NumpadDecimal: 'N.'
};
let layout = null;

export function keyLabel(code) {
  if (code.startsWith('Numpad')) return SIGNS[code] ?? `N${code.slice(6)}`;
  return layout?.get(code)?.toUpperCase() ?? typed[code] ?? SIGNS[code] ?? code.replace(/^(Key|Digit)/, '');
}

export const keyLabels = player => playerKeys(player).map(keyLabel);

export async function readKeyLabels() {
  try { layout = await navigator.keyboard.getLayoutMap() } catch { /* jiný prohlížeč rozložení nezná */ }
}
