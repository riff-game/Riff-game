import { evaluateLicense } from './licenses.js';

export function safeHttpsUrl(value) {
  if (typeof value !== 'string') return null;

  try {
    const url = new URL(value);

    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;

    return url.href;
  } catch {
    return null;
  }
}

function cleanText(value, max = 200) {
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, max) || null;
}

export function normalizeTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const provider = cleanText(raw.provider, 32);
  const externalId = cleanText(raw.externalId);
  const title = cleanText(raw.title);
  const artist = cleanText(raw.artist);

  if (!provider || !externalId || !title) return null;
  if (!/^[a-z][a-z0-9-]*$/.test(provider)) return null;

  const audioUrl = safeHttpsUrl(raw.audioUrl);
  const sourceUrl = safeHttpsUrl(raw.sourceUrl);

  if (!audioUrl || !sourceUrl) return null;

  const rights = evaluateLicense(raw.licenseUrl);

  if (rights.status === 'blocked') return null;

  const durationSec =
    Number.isFinite(raw.durationSec) && raw.durationSec > 0
      ? raw.durationSec
      : null;

  const bpm =
    Number.isFinite(raw.bpm) && raw.bpm >= 30 && raw.bpm <= 300
      ? raw.bpm
      : null;

  return {
    id: `${provider}:${externalId}`,
    provider,
    externalId,
    title,
    artist,
    album: cleanText(raw.album),
    durationSec,
    bpm,
    bpmSource: bpm === null ? 'unknown' : 'provider',
    artworkUrl: safeHttpsUrl(raw.artworkUrl),
    audioUrl,
    sourceUrl,
    license: rights.license,
    licenseStatus: rights.status,
    genres: Array.isArray(raw.genres)
      ? [...new Set(raw.genres.map(v => cleanText(v, 50)).filter(Boolean))].slice(0, 20)
      : [],
    downloadable: raw.downloadable === true
  };
}
