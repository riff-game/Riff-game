// Setlist pro duel: obtížnost a deset skladeb hry na papíře
import { LEVELS } from '../config.js';
import { songStyle, songTitles } from '../game/gameSongs.js';

// onPick(level, index) dostane volbu; locked = vybírá soupeř
export function songPicker({ level, index }, onPick, locked = false) {
  const root = document.createElement('section');
  root.className = 'duel-setlist';
  root.setAttribute('aria-label', 'Song');

  const picks = document.createElement('div');
  picks.className = 'duel-picks';
  LEVELS.forEach(([name], l) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'difficulty-tab'; b.textContent = name;
    b.dataset.level = l; b.disabled = locked;
    b.setAttribute('aria-pressed', String(l === level));
    b.onclick = () => onPick(l, index);
    picks.append(b);
  });

  const list = document.createElement('div');
  list.className = 'duel-songs';
  songTitles(level).forEach((title, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `song-entry${i === index ? ' selected' : ''}`; b.disabled = locked;
    b.setAttribute('aria-pressed', String(i === index));
    const text = document.createElement('span'), name = document.createElement('strong'), style = document.createElement('small');
    text.className = 'song-entry-text'; name.textContent = title; style.textContent = songStyle(i);
    text.append(name, style); b.append(text);
    b.onclick = () => onPick(level, i);
    list.append(b);
  });
  root.append(picks, list);
  return root;
}
