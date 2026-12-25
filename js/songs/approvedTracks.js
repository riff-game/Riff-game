import { isArchiveAudioUrl } from './archiveUrls.js';
import { evaluateLicense } from './licenses.js';

const localTest = typeof location !== 'undefined' &&
  ['localhost', '127.0.0.1'].includes(location.hostname);

const approvedTracks = Object.freeze(
  localTest ? ['1204669', '1161940', '1129271'].map(id => ({
    id: `jamendo:${id}`,
    externalId: id,
    provider: 'jamendo',
    sourceUrl: `https://www.jamendo.com/track/${id}`,
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/'
  })) : []
);

function matchesAudio(entry, track) {
  if (entry.provider === 'jamendo') {
    try {
      const url = new URL(track.audioUrl);

      return url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        !url.port &&
        ['storage.jamendo.com',
         'prod-1.storage.jamendo.com'].includes(url.hostname) &&
        url.pathname === '/' &&
        /^\d+$/.test(entry.externalId) &&
        url.searchParams.getAll('trackid').length === 1 &&
        url.searchParams.get('trackid') === entry.externalId &&
        track.externalId === entry.externalId &&
        track.downloadable === true;
    } catch {
      return false;
    }
  }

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
  if (localTest && track?.provider === 'jamendo') {
    const id = track.externalId;

    if (!/^\d+$/.test(id)) return false;

    return matchesApprovedTrack(track, [{
      id: `jamendo:${id}`,
      externalId: id,
      provider: 'jamendo',
      sourceUrl: `https://www.jamendo.com/track/${id}`,
      licenseUrl: track.license?.url
    }]);
  }

  return matchesApprovedTrack(track, approvedTracks);
}

// Bez schválených skladeb nemá online zdroj v UI co nabídnout
export function onlineAvailable() {
  return localTest || approvedTracks.length > 0;
}

export function listApprovedTracks() {
  return approvedTracks.map(track => ({ ...track }));
}
