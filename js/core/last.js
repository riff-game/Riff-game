// Naposledy zvolená obtížnost, záložka a skladby: hráč po návratu pokračuje tam, kde skončil
import { LEVELS } from '../config.js';
import { readStored, writeStored } from '../utils/storage.js';

const KEY = 'riff.last';
const stored = readStored(KEY, {});
const index = (value, count) => Number.isInteger(value) && value >= 0 && value < count ? value : 0;
const texts = value => Object.fromEntries(Object.entries(value ?? {}).filter(([, v]) => typeof v === 'string'));

export const last = {
  level: index(stored.level, LEVELS.length),
  source: String(stored.source ?? ''),
  picks: texts(stored.picks),       // záložka -> id skladby
  sorting: texts(stored.sorting),   // záložka -> řazení
  duel: { level: index(stored.duel?.level, LEVELS.length), index: index(stored.duel?.index, 10) },
};

export function remember(changes) {
  Object.assign(last, changes);
  writeStored(KEY, last);
}
