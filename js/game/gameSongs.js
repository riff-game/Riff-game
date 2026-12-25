// Skladby hry: noty i údaje určuje jen (úroveň, pořadí), takže je v online duelu mají oba hráči stejné
import { LEVELS, LEVEL_SONGS, SONG_STYLES } from '../config.js';
import { compose } from './compose.js';

const titles = LEVEL_SONGS.map(list => list.split(','));
const capital = word => word[0].toUpperCase() + word.slice(1);

export const songTitles = level => titles[level];
export const songStyle = index => capital(SONG_STYLES[index % SONG_STYLES.length][0]);

export function gameSong(level, index) {
  const bpm = LEVELS[level][1];
  return {
    notes: compose(level, index), bpm,
    meta: { title: titles[level][index], key: `game:${level}:${index}`, bpm, style: songStyle(index) },
  };
}
