import { evaluateLicense } from './licenses.js';

export function resolveAudio(track) {
  if (!track || track.provider !== 'jamendo') {
    return null;
  }

  const rights = evaluateLicense(track.license?.url);

  if (
    rights.status !== 'candidate' ||
    track.licenseStatus !== 'candidate' ||
    track.downloadable !== true
  ) {
    return null;
  }

  const id = track.externalId;

  if (typeof id !== 'string' || !/^\d+$/.test(id)) {
    return null;
  }

  try {
    const url = new URL(track.audioUrl);

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      ![
        'storage.jamendo.com',
        'prod-1.storage.jamendo.com'
      ].includes(url.hostname) ||
      url.pathname !== '/' ||
      url.searchParams.getAll('trackid').length !== 1 ||
      url.searchParams.get('trackid') !== id ||
      track.id !== `jamendo:${id}` ||
      track.sourceUrl !== `https://www.jamendo.com/track/${id}`
    ) {
      return null;
    }

    return {
      ...track,
      audioUrl: url.href,
      license: rights.license,
      licenseStatus: rights.status
    };

  } catch {
    return null;
  }
}

function normalizeMetadata(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function matchLicensedAudio(track, candidates) {
  if (!track?.title || !track?.artist) return null;

  if (!Number.isFinite(track.durationSec) ||
      track.durationSec <= 0) return null;

  const matches = candidates
    .map(resolveAudio)
    .filter(Boolean)
    .filter(candidate =>
      normalizeMetadata(candidate.title) ===
        normalizeMetadata(track.title) &&
      normalizeMetadata(candidate.artist) ===
        normalizeMetadata(track.artist) &&
      Number.isFinite(candidate.durationSec) &&
      Math.abs(candidate.durationSec - track.durationSec) <= 5
    );

  if (matches.length !== 1) return null;

  return matches[0];
}
