// Nastavení kytarového racku (pedály, zesilovač, reprobox) uložené v prohlížeči
import { RACK_LIMITS, RACK_PRESETS } from '../config.js';
import { readStored, writeStored } from '../utils/storage.js';

const KEY = 'riff.rack';
const DEFAULT_PRESET = 'Rock';

function clean(name, value) {
  const max = RACK_LIMITS[name];
  if (typeof value !== 'number' || !Number.isFinite(value)) return RACK_PRESETS[DEFAULT_PRESET][name];
  const rounded = max === 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return Math.min(max, Math.max(0, rounded));
}

export const rack = {};
// preset: název nezměněné předvolby, null = hráč si zvuk upravil
export const rackInfo = { preset: DEFAULT_PRESET };

const stored = readStored(KEY, {});
for (const name of Object.keys(RACK_LIMITS)) rack[name] = clean(name, stored[name]);
if (Object.keys(stored).length) {
  rackInfo.preset = Object.keys(RACK_PRESETS)
    .find(p => Object.keys(RACK_LIMITS).every(name => RACK_PRESETS[p][name] === rack[name])) ?? null;
}

export function setRack(name, value) {
  rack[name] = clean(name, value);
  rackInfo.preset = null;
  writeStored(KEY, rack);
  return rack[name];
}

export function loadPreset(name) {
  Object.assign(rack, RACK_PRESETS[name]);
  rackInfo.preset = name;
  writeStored(KEY, rack);
}
