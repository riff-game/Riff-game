import { isApprovedTrack } from './approvedTracks.js';
import { isArchiveAudioUrl } from './archiveUrls.js';
import { estimateBpm } from '../audio/bpm.js';
import { state } from '../core/state.js';
import { setupContext } from '../audio/engine.js';
import { analyse } from '../audio/analysis.js';
import { LEVEL_GAPS } from '../config.js';

const MAX_BYTES = 30 * 1024 * 1024;
const MAX_DURATION = 900;
const MIN_DURATION = 45;

export async function loadOnlineAudio(
  track,
  level,
  { signal } = {}
) {
  if (!isApprovedTrack(track)) {
    throw new Error('Online playback is not approved.');
  }

  if (!Number.isInteger(level) || !LEVEL_GAPS[level]) {
    throw new Error('Invalid difficulty.');
  }

  const url = new URL(track.audioUrl);

  const allowedHosts = {
    jamendo: ['storage.jamendo.com', 'prod-1.storage.jamendo.com'],
    archive: [],
    openverse: []
  };

  if (
    !(track.provider === 'archive'
      ? isArchiveAudioUrl(url.href)
      : allowedHosts[track.provider]?.includes(url.hostname)) ||
    url.port
  ) {
    throw new Error('Audio host is not approved.');
  }

  const timeout = AbortSignal.timeout(60000);

  signal = signal
    ? AbortSignal.any([signal, timeout])
    : timeout;

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password
  ) {
    throw new Error('Invalid audio URL.');
  }

  signal?.throwIfAborted();

  const response = await fetch(url.href, {
    signal,
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store'
  });

  if (!response.ok) {
    throw new Error(`Audio unavailable (HTTP ${response.status}).`);
  }

  const declared = Number(
    response.headers.get('content-length')
  );

  if (declared > MAX_BYTES) {
    throw new Error('Audio file is too large.');
  }

  if (!response.body) {
    throw new Error('Audio stream unavailable.');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      signal?.throwIfAborted();

      const { done, value } = await reader.read();

      if (done) break;

      total += value.byteLength;

      if (total > MAX_BYTES) {
        throw new Error('Audio file is too large.');
      }

      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  signal?.throwIfAborted();

  if (!state.ac) setupContext();

  let buf;

  try {
    buf = await state.ac.decodeAudioData(bytes.buffer);
  } catch {
    throw new Error('Audio cannot be decoded.');
  }

  signal?.throwIfAborted();

  if (
    !Number.isFinite(buf.duration) ||
    buf.duration < MIN_DURATION ||
    buf.duration > MAX_DURATION
  ) {
    throw new Error('Unsupported audio duration.');
  }

  const list = await analyse(buf, level);

  signal?.throwIfAborted();

  if (!list.length) {
    throw new Error('No playable notes detected.');
  }

  if (!list.every(n =>
    Number.isFinite(n.at) &&
    Number.isFinite(n.len) &&
    n.at >= 0 &&
    n.len > 0 &&
    n.at + n.len <= buf.duration + 2
  )) {
    throw new Error('Invalid generated notes.');
  }

  signal?.throwIfAborted();

  const bpm = estimateBpm(buf);

  signal?.throwIfAborted();

  return {
    buf,
    list,
    bytes: total,
    bpm,
    bpmSource: bpm === null ? 'unknown' : 'estimated'
  };
}
