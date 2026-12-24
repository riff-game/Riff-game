import { normalizeTrack } from '../onlineSchema.js';

const ENDPOINT = 'https://riff-music-api.yekkensima.workers.dev/api/jamendo/search';

export async function searchJamendo({
  query = '',
  limit = 30,
  signal
} = {}) {

  const url = new URL(ENDPOINT);

  url.searchParams.set(
    'limit',
    String(Math.min(20, Math.max(1, limit)))
  );

  if (query.trim()) {
    url.searchParams.set('q', query.trim());
  }

  const response = await fetch(url, {
    signal,
    credentials: 'omit'
  });

  if (!response.ok) {
    throw new Error(`Jamendo HTTP ${response.status}`);
  }

  const data = await response.json();

  if (data.headers?.status !== 'success') {
    throw new Error('Jamendo API request failed.');
  }

  if (!Array.isArray(data.results)) {
    throw new Error('Invalid Jamendo response.');
  }

  return data.results.map(track => normalizeTrack({
    provider: 'jamendo',
    externalId: String(track.id ?? ''),
    title: track.name,
    artist: track.artist_name,
    album: track.album_name,
    durationSec: Number(track.duration),
    bpm: null,
    artworkUrl: track.image || track.album_image,
    audioUrl: track.audio,
    sourceUrl: track.shareurl,
    licenseUrl: track.license_ccurl,
    genres: track.musicinfo?.tags?.genres ?? [],
    downloadable: track.audiodownload_allowed === true
  })).filter(Boolean);
}
