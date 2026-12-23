// Obrazovky bundlovaných skladeb: seznam úrovně a výběr jedné skladby
import { show } from '../menu.js';
import { go, navigationRevision } from '../navigation.js';
import { LEVELS } from '../../config.js';
import { listSongs, loadSong } from '../../songs/catalog.js';
import { playOptions } from '../playOptions.js';

export function songLabel(m) {
  const artist = m.artist ?? 'Unknown artist';
  const title = m.title ?? 'Unknown title';
  const bpm = m.bpm === null ? '' : ` (${m.bpm} BPM${m.bpmSource === 'estimated' ? ', estimated' : ''})`;
  return `${artist} – ${title}${bpm}`;
}

export async function songsScreen(l) {
  const revision = navigationRevision();
  const title = `Songs – ${LEVELS[l][0]}`, back = () => go('level', l);
  show(title, [['Loading…']], back);
  let res;
  try { res = await listSongs(l); } catch (e) { res = { songs: [], skipped: 0 }; }
  if (revision !== navigationRevision()) return;
  const info = [];
  if (!res.songs.length) info.push(['No songs for this level yet.']);
  if (res.skipped) info.push([`${res.skipped} song(s) skipped because of invalid data (see console).`]);
  show(title, [...info, ...res.songs.map(m => [songLabel(m), () => go('bundled', m.id, l)])], back);
}

export async function bundledScreen(id, l) {
  const revision = navigationRevision();
  const back = () => go('songs', l);
  show('Listening…', []);
  try {
    const { meta, buf, list } = await loadSong(id);
    if (revision !== navigationRevision()) return;
    playOptions({ title: songLabel(meta), buf, list, back, offsetSec: meta.offsetSec });
  } catch (e) {
    if (revision !== navigationRevision()) return;
    console.warn('[songs]', id, e.message);
    show('Something went wrong', [[e.message], ['Try again', () => go('bundled', id, l)]], back);
  }
}
