import { isArchiveAudioUrl } from './archiveUrls.js';
import { evaluateLicense } from './licenses.js';

const approvedTracks = Object.freeze([]);

function matchesAudio(entry, track) {
  if (entry.provider !== 'archive') {
    return entry.audioUrl === track.audioUrl;
  }

  if (!isArchiveAudioUrl(track.audioUrl)) {
    return false;
  }

  const path = decodeURIComponent(
    new URL(track.audioUrl).pathname
  );

  const match = /^\/\d+\/items\/(.+)$/.exec(path);

  return Boolean(
    match &&
    match[1] === entry.externalId &&
    match[1] === track.externalId
  );
}

export function matchesApprovedTrack(track, entries) {
  if (!track || track.licenseStatus !== 'candidate') {
    return false;
  }

  return entries.some(entry =>
    entry.id === track.id &&
    entry.provider === track.provider &&
    matchesAudio(entry, track) &&
    entry.sourceUrl === track.sourceUrl &&
    entry.licenseUrl === track.license?.url &&
    evaluateLicense(entry.licenseUrl).status === 'candidate'
  );
}

export function isApprovedTrack(track) {
  return matchesApprovedTrack(track, approvedTracks);
}

export function listApprovedTracks() {
  return approvedTracks.map(track => ({ ...track }));
}
