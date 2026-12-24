const BASE = 'https://mirror.hinamizawa.ai/v3/osu/music';

export async function searchHinamizawa({
  query = '',
  limit = 30,
  signal
} = {}) {
  const url = new URL(`${BASE}/search`);

  url.searchParams.set('q', query.trim());
  url.searchParams.set('limit', String(Math.min(50, Math.max(1, limit))));
  url.searchParams.set('duration_min', '45');
  url.searchParams.set('duration_max', '900');

  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer'
  });

  if (!response.ok) {
    throw new Error(`Hinamizawa HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.results)) {
    throw new Error('Invalid Hinamizawa response');
  }

  return data.results
    .filter(song =>
      Number.isSafeInteger(song.beatmapset_id) &&
      song.beatmapset_id > 0 &&
      typeof song.title === 'string'
    )
    .map(song => ({
      id: `hinamizawa:${song.beatmapset_id}`,
      provider: 'hinamizawa',
      externalId: String(song.beatmapset_id),
      title: song.title,
      artist: song.artist || 'Unknown artist',
      album: null,
      durationSec: song.duration_sec,
      bpm: song.bpm,
      bpmSource: song.bpm ? 'provider' : 'unknown',
      artworkUrl: null,
      audioUrl: null,
      sourceUrl: `https://osu.ppy.sh/beatmapsets/${song.beatmapset_id}`,
      license: null,
      licenseStatus: 'blocked',
      genres: song.genre ? [song.genre] : [],
      downloadable: false
    }));
}
