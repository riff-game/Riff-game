// Uživatelské nastavení uložené v prohlížeči
import { readStored, writeStored } from '../utils/storage.js';

const KEY = 'riff.settings';

// offsetMs: o kolik ms později hráč slyší zvuk (např. Bluetooth sluchátka).
// Kladná hodnota posune noty i vyhodnocení později.
export const SETTING_LIMITS = {
  volume: { min: 0, max: 100, step: 5, value: 80 },
  music: { min: 0, max: 100, step: 5, value: 50 },
  speed: { min: 60, max: 200, step: 10, value: 100 },
  graphics: { min: 0, max: 2, step: 1, value: 1 }, // 0 nízká, 1 automaticky, 2 vysoká
  offsetMs: { min: -200, max: 200, step: 5, value: 0 },
};

function clean(name, value) {
  const { min, max, value: fallback } = SETTING_LIMITS[name];
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

const stored = readStored(KEY, {});
export const settings = {};
for (const name of Object.keys(SETTING_LIMITS)) settings[name] = clean(name, stored[name]);

export function setSetting(name, value) {
  settings[name] = clean(name, value);
  writeStored(KEY, settings);
  return settings[name];
}
