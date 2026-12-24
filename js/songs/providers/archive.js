import { buildArchiveAudioUrl } from '../archiveUrls.js';
import { normalizeTrack } from '../onlineSchema.js';
import { evaluateLicense } from '../licenses.js';

const BASE = 'https://archive.org';

async function getJson(url, signal) {
  const response = await fetch(url, {
    signal,
    credentials: 'omit'
  });

  if (!response.ok) {
    throw new Error(`Internet Archive HTTP ${response.status}`);
  }

  return response.json();
}

function duration(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }

  const parts = String(value).split(':').map(Number);

  if (parts.some(n => !Number.isFinite(n) || n < 0)) {
    return null;
  }

  return parts.reduce((total, n) => total * 60 + n, 0);
}

export async function searchArchive({
  query = '',
  limit = 30,
  signal
} = {}) {
  const term = query.trim().slice(0, 150)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ');

  const url = new URL(`${BASE}/advancedsearch.php`);

  url.searchParams.set('q',
    `mediatype:audio AND licenseurl:* AND (${term ? `"${term}"` : 'subject:music'})`
  );

  url.searchParams.set('output', 'json');
  url.searchParams.set('rows', '100');

  for (const field of ['identifier', 'licenseurl', 'title']) {
    url.searchParams.append('fl[]', field);
  }

  const data = await getJson(url, signal);

  if (!Array.isArray(data.response?.docs)) {
    throw new Error('Invalid Internet Archive response.');
  }

  const items = data.response.docs.filter(item =>
    typeof item.identifier === 'string' &&
    /^[a-zA-Z0-9._-]+$/.test(item.identifier) &&
    item.identifier !== '.' &&
    item.identifier !== '..' &&
    evaluateLicense(item.licenseurl).status === 'candidate'
  ).slice(0, 5);

  const tracks = [];
  const maxTracks = Math.min(50, Math.max(1, limit));

  for (const item of items) {
    if (signal?.aborted) throw signal.reason;

    const id = encodeURIComponent(item.identifier);

    const data = await getJson(
      `${BASE}/metadata/${id}`, signal
    );

    const meta = data.metadata ?? {};

    if (!Array.isArray(data.files)) continue;

    const files = data.files.filter(file =>
      typeof file.name === 'string' &&
      file.name.toLowerCase().endsWith('.mp3') &&
      !file.name.includes('/') &&
      !file.name.includes('\\')
    );

    for (const file of files) {
      const audioUrl = buildArchiveAudioUrl(
        data, item.identifier, file.name
      );

      if (!audioUrl) continue;

      const track = normalizeTrack({
        provider: 'archive',
        externalId: `${item.identifier}/${file.name}`,
        title: file.title || file.name.replace(/\.mp3$/i, ''),
        artist: file.artist || meta.creator,
        album: file.album || meta.title,
        durationSec: duration(file.length),
        bpm: null,
        artworkUrl: null,
        audioUrl,
        sourceUrl: `${BASE}/details/${id}`,
        licenseUrl: file.licenseurl || meta.licenseurl,
        genres: [],
        downloadable: false
      });

      if (track?.licenseStatus === 'candidate' && track.durationSec >= 45 && track.durationSec <= 900) tracks.push(track);

      if (tracks.length >= maxTracks) return tracks;
    }
  }

  return tracks;
}
