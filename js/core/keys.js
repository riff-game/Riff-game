// Klávesy obou hráčů uložené v prohlížeči. Každá klávesa patří nejvýš jedné struně jednoho hráče.
import { KEYS, RIVAL_KEYS, LANE_COUNT } from '../config.js';
import { readStored, writeStored } from '../utils/storage.js';

const KEY = 'riff.keys';
// Písmena, číslice, znaky, numerická klávesnice a šipky do stran (↑ a ↓ drží křížek a béčko)
const ALLOWED = /^(Key[A-Z]|(Digit|Numpad)\d|Numpad(Add|Subtract|Multiply|Divide|Decimal)|Arrow(Left|Right)|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash|Backquote|IntlBackslash)$/;

export const isPlayable = code => ALLOWED.test(code);

const bindings = [[...KEYS], [...RIVAL_KEYS]];
// Znaky, které klávesy opravdu napsaly; Firefox jinak rozložení klávesnice neprozradí
export const typed = {};

export const playerKeys = player => bindings[player];

// Komu klávesa patří: { player, lane } nebo null
export function findKey(code) {
  for (const [player, codes] of bindings.entries()) {
    const lane = codes.indexOf(code);
    if (lane >= 0) return { player, lane };
  }
  return null;
}

const save = () => writeStored(KEY, { bindings, typed });

// Obsazená klávesa se se starou prohodí. Vrací, s kým se měnilo, false = tuhle klávesu použít nejde.
export function bindKey(player, lane, code, char) {
  if (!isPlayable(code)) return false;
  const owner = findKey(code), old = bindings[player][lane];
  if (owner) bindings[owner.player][owner.lane] = old;
  bindings[player][lane] = code;
  if (char && [...char].length === 1 && char.trim()) typed[code] = char.toUpperCase();
  save();
  return { swapped: owner && code !== old ? owner : null };
}

export function resetKeys() {
  bindings[0].splice(0, LANE_COUNT, ...KEYS);
  bindings[1].splice(0, LANE_COUNT, ...RIVAL_KEYS);
  save();
}

const stored = readStored(KEY, {});
const codes = Array.isArray(stored.bindings) ? stored.bindings.flat() : [];
if (codes.length === 2 * LANE_COUNT && new Set(codes).size === codes.length && codes.every(c => typeof c === 'string' && isPlayable(c))) {
  bindings[0].splice(0, LANE_COUNT, ...codes.slice(0, LANE_COUNT));
  bindings[1].splice(0, LANE_COUNT, ...codes.slice(LANE_COUNT));
}
for (const [code, char] of Object.entries(stored.typed ?? {})) {
  if (isPlayable(code) && typeof char === 'string' && char.length <= 2) typed[code] = char;
}
