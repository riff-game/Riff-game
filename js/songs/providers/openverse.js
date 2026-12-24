import { normalizeTrack } from '../onlineSchema.js';

const ENDPOINT = 'https://api.openverse.org/v1/audio/';

export async function searchOpenverse({
  query = '',
  limit = 30,
  signal
} = {}) {
  const url = new URL(ENDPOINT);

  url.searchParams.set('q', query.trim() || 'music');
  url.searchParams.set('category', 'music');
  url.searchParams.set('license', 'cc0,by,by-sa,by-nc,by-nc-sa');
  url.searchParams.set('page_size',
    String(Math.min(20, Math.max(1, limit)))
  );

  const response = await fetch(url, {
    signal,
    credentials: 'omit'
  });

  if (!response.ok) {
    throw new Error(`Openverse HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.results)) {
    throw new Error('Invalid Openverse response.');
  }

  return data.results.map(track => {
    const normalized = normalizeTrack({
      provider: 'openverse',
      externalId: String(track.id ?? ''),
      title: track.title,
      artist: track.creator,
      album: null,
      durationSec: Number.isFinite(track.duration)
        ? track.duration / 1000
        : null,
      bpm: null,
      artworkUrl: null,
      audioUrl: track.url,
      sourceUrl: track.foreign_landing_url,
      licenseUrl: track.license_url,
      genres: [],
      downloadable: false
    });

    if (!normalized) return null;

    return {
      ...normalized,
      originProvider: track.provider ?? null,
      originSource: track.source ?? null,
      originId: track.foreign_identifier ?? null
    };
  }).filter(Boolean);
}
