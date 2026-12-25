// Jména hráčů uložená v prohlížeči. Hráč 1 je i ten, kdo hraje online.
import { readStored, writeStored } from '../utils/storage.js';
import { cleanName } from '../utils/playerName.js';

const KEY = 'riff.names';
const stored = readStored(KEY, {});
const names = [0, 1].map(i => cleanName(stored.names?.[i]));

export const typedName = player => names[player];                              // '' = nepojmenovaný
export const playerName = player => names[player] || `Player ${player + 1}`;

export function setName(player, value) {
  names[player] = cleanName(value);
  writeStored(KEY, { names });
  return names[player];
}
