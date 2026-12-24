import { providers } from './providers/registry.js';

function archiveFileKey(track) {
  if (track.provider !== 'archive') return null;

  return track.externalId
    .toLowerCase()
    .replace(/\.mp3$/, '')
    .replace(/[-_ ]\d{2,3}(?:kbps|kb|k)$/, '');
}

function deduplicate(tracks) {
  const seen = new Set();

  return tracks.filter(track => {
    const keys = [`id:${track.id}`];

    if (track.audioUrl) {
      keys.push(`audio:${track.audioUrl}`);
    }

    if (track.originProvider && track.originId) {
      keys.push(`id:${track.originProvider}:${track.originId}`);
    }

    const archiveKey = archiveFileKey(track);

    if (archiveKey) {
      keys.push(`archive-file:${archiveKey}`);
    }

    if (keys.some(key => seen.has(key))) return false;

    keys.forEach(key => seen.add(key));
    return true;
  });
}

async function runProvider(provider, options) {
  const controller = new AbortController();
  const abort = () => controller.abort();

  options.signal?.addEventListener('abort', abort, { once: true });

  if (options.signal?.aborted) controller.abort();

  const timer = setTimeout(abort, 15000);

  try {
    const tracks = await provider.search({
      query: options.query,
      limit: options.limit,
      signal: controller.signal
    });

    return {
      provider: provider.id,
      tracks,
      error: null
    };
  } catch (error) {
    return {
      provider: provider.id,
      tracks: [],
      error: controller.signal.aborted
        ? 'Request cancelled or timed out.'
        : String(error.message || error)
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

export async function searchOnline({
  query = '',
  limit = 30,
  sources = ['jamendo', 'archive', 'openverse', 'hinamizawa'],
  signal
} = {}) {
  const selected = providers.filter(provider =>
    sources.includes(provider.id)
  );

  const results = await Promise.all(selected.map(provider =>
    runProvider(provider, {
      query,
      limit,
      signal
    })
  ));

  if (signal?.aborted) {
    throw new DOMException('Search cancelled', 'AbortError');
  }

  return {
    tracks: deduplicate(results.flatMap(result => result.tracks)).filter(track => Number.isFinite(track.durationSec) && track.durationSec >= 45 && track.durationSec <= 900),
    errors: results
      .filter(result => result.error)
      .map(({ provider, error }) => ({ provider, error })),
    sources: results.map(result => ({
      provider: result.provider,
      count: result.tracks.length,
      ok: !result.error
    }))
  };
}
