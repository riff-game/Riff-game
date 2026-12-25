// Údaje o nahrané skladbě. Stejně je kontroluje hra i server.
import { LEVELS } from '../config.js';
import { cleanText } from '../utils/text.js';

export const TEXT_LENGTH = 60;
export const MAX_SHARED_BYTES = 20 * 1024 * 1024; // skladba pro všechny; MP3 má kolem 5 až 10 MB
const MAX_SECONDS = 20 * 60;

// Vrátí jen známá pole, nebo null
export function cleanSong(raw) {
  const title = cleanText(raw?.title, TEXT_LENGTH), { level, durationSec } = raw ?? {};
  if (!title || !Number.isInteger(level) || !LEVELS[level]) return null;
  if (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > MAX_SECONDS) return null;
  return { title, artist: cleanText(raw.artist, TEXT_LENGTH), level, durationSec };
}

// „Kapela - Název.mp3“ -> { artist, title }
export function guessSong(fileName) {
  const parts = fileName.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').split(/\s+[-–]\s+/);
  const title = cleanText(parts.length > 1 ? parts.slice(1).join(' - ') : parts[0], TEXT_LENGTH);
  return { title, artist: parts.length > 1 ? cleanText(parts[0], TEXT_LENGTH) : '' };
}
