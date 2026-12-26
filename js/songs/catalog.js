// Načítání katalogu skladeb v prohlížeči. Metadata se čtou při výpisu úrovně,
// audio a noty až při výběru konkrétní skladby (nikdy všechny naráz).
import { state } from '../core/state.js';
import { ready } from '../game/session.js';
import { laneOf } from '../game/notes.js';
import { validateMeta, validateNotesDoc, validateIndex, applyOffset, START_TOLERANCE_SEC } from './schema.js';

const songsBase = () => new URL('songs/', document.baseURI);

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// Manifest; chybějící nebo neplatný manifest = žádné bundlované skladby, hra běží dál
export async function loadIndex() {
  let index;
  try { index = await getJson(new URL('index.json', songsBase())); }
  catch (e) { return { ids: [], problems: [`index.json: ${e.message}`] }; }
  const problems = validateIndex(index);
  return problems.length ? { ids: [], problems } : { ids: index.songs, problems: [] };
}

// Pouze song.json (malý soubor); audio se nenačítá
export async function loadMeta(id) {
  const meta = await getJson(new URL(`library/${id}/song.json`, songsBase()));
  const errors = validateMeta(meta, id);
  if (errors.length) throw new Error(errors.join('; '));
  return meta;
}

// Skladby jedné úrovně. Neplatné položky se přeskočí a počítají se.
export async function listSongs(level) {
  const { ids, problems } = await loadIndex();
  const songs = [], skipped = [...problems];
  for (const id of ids) {
    try {
      const meta = await loadMeta(id);
      if (meta.level === level) songs.push(meta);
    } catch (e) {
      skipped.push(`${id}: ${e.message}`);
    }
  }
  skipped.forEach(p => console.warn('[songs]', p));
  return { songs, skipped: skipped.length };
}

// Audio a noty jedné skladby; kontroluje soubory, dekódování, délku a časování
export async function loadSong(id) {
  const meta = await loadMeta(id);
  await ready();
  const audioRes = await fetch(new URL(`library/${id}/${meta.audio}`, songsBase()));
  if (!audioRes.ok) throw new Error(`The audio file is missing (HTTP ${audioRes.status}).`);
  let buf;
  try { buf = await state.ac.decodeAudioData(await audioRes.arrayBuffer()); }
  catch (e) { throw new Error('The audio file cannot be decoded.'); }
  if (Math.abs(buf.duration - meta.durationSec) > START_TOLERANCE_SEC) {
    throw new Error('The audio does not match its metadata (duration).');
  }
  let doc;
  try { doc = await getJson(new URL(`library/${id}/${meta.notes}`, songsBase())); }
  catch (e) { throw new Error('The notes file is missing or invalid.'); }
  const errors = validateNotesDoc(doc, { durationSec: buf.duration, offsetSec: meta.offsetSec });
  if (errors.length) throw new Error(`The notes do not match the audio: ${errors[0]}`);
  const list = applyOffset(doc.notes, meta.offsetSec);
  if (!list.every(n => Number.isInteger(n.lane))) laneOf(list); // starší noty struny nemají
  return { meta, buf, list };
}
