// Hodnocení výkonu a osobní rekordy
import { readStored, writeStored } from '../utils/storage.js';

const KEY = 'riff.scores';

export function gradeOf(rate) {
  return rate >= 95 ? 'S'
    : rate >= 90 ? 'A'
    : rate >= 80 ? 'B'
    : rate >= 65 ? 'C' : 'D';
}

export function multiplier(combo) {
  return Math.min(4, 1 + Math.floor(combo / 10));
}

// Klíč rekordu u not z rozboru nahrávky. Nový rozbor = jiné noty, se starým rekordem se nedají srovnat.
const CHART_VERSION = 2;
export const chartKey = song => `${song}:v${CHART_VERSION}`;

export function getBest(key) {
  const all = readStored(KEY, {});
  const best = key && Object.hasOwn(all, key) ? all[key] : null;
  return best && Number.isFinite(best.score) ? best : null;
}

// Uloží výsledek, pokud překonal rekord. Vrací true při novém rekordu.
export function saveBest(key, { score, grade }) {
  if (!key || !(score > 0)) return false;
  if (score <= (getBest(key)?.score ?? 0)) return false;
  return writeStored(KEY, { ...readStored(KEY, {}), [key]: { score, grade } });
}
