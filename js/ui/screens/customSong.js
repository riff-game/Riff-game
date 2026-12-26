// Hudba ze souboru: nahrávka ke známé skladbě (Popular), skladba z Library a ruční rozdělení stop
import { state } from '../../core/state.js';
import { chartKey } from '../../game/scores.js';
import { songStore } from '../../utils/db.js';
import { go, navigationRevision } from '../navigation.js';
import { loadMine } from '../../songs/myLibrary.js';
import { loadShared } from '../../songs/sharedLibrary.js';
import { analyse } from '../../audio/analysis.js';
import { playOptions } from '../playOptions.js';
import { ready, play } from '../../game/session.js';
import { show } from '../menu.js';

function pickScreen(level, title, back) {
  show(title, [['Choose an audio file (MP3, WAV…). It stays on your device. Rhythm and notes are only estimated.'], ['Choose file', () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'audio/*';
    f.onchange = () => load(f.files[0], level, title, back);
    f.click();
  }]], back, { screen: 'upload' });
}

async function load(file, level, title, back) {
  try {
    show('Listening…', []);
    await ready();
    const buf = await state.ac.decodeAudioData(await file.arrayBuffer());
    const list = await analyse(buf, level);
    if (!list.length) throw 0;
    try { await songStore('readwrite', t => t.put(file, title)) } catch (e) {}
    playOptions({ title, buf, list, level, back, extra: [
      ['Separate guitar track', stems], ['Choose another file', () => pickScreen(level, title, back)]] });
  } catch (e) {
    show('Something went wrong', [['This file can’t be read. Try another MP3 or WAV.'], ['Try again', () => pickScreen(level, title, back)]], back);
  }
}

// Skladba z levelu: nejdřív zkusí uloženou nahrávku z IndexedDB
export async function hitScreen(level, title, back) {
  let file;
  try { file = await songStore('readonly', t => t.get(title)) } catch (e) {}
  file ? load(file, level, title, back) : pickScreen(level, title, back);
}

// Skladba z Library: { id, title, artist, level, shared }
export async function librarySongScreen(song) {
  const back = () => go('songs', song.level, 'library'), revision = navigationRevision();
  show('Listening…', [], back);
  try {
    const file = await (song.shared ? loadShared(song.id) : loadMine(song.id));
    if (!file) throw new Error('This song is no longer available.');
    await ready();
    const buf = await state.ac.decodeAudioData(await file.arrayBuffer());
    const list = await analyse(buf, song.level);
    if (revision !== navigationRevision()) return;
    const title = song.artist ? `${song.artist} – ${song.title}` : song.title;
    playOptions({ title, buf, list, level: song.level, back, scoreKey: chartKey(`${song.shared ? 'shared' : 'mine'}:${song.id}`) });
  } catch (e) {
    if (revision !== navigationRevision()) return;
    show('Something went wrong', [[e.message], ['Try again', () => go('librarySong', song)]], back);
  }
}

const STEMS_LEVEL = 3; // obtížnost si tu hráč nevybírá

// Ruční výběr dvou souborů: skladba bez kytary a samotná kytara
export function stems() {
  const files = [];
  const pick = i => () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'audio/*';
    f.onchange = () => { files[i] = f.files[0]; menu() };
    f.click();
  };
  const submit = async () => {
    if (!files[0] || !files[1]) return;
    try {
      show('Listening…', []);
      await ready();
      const [base, gtr] = await Promise.all(files.map(async f => state.ac.decodeAudioData(await f.arrayBuffer())));
      const list = await analyse(gtr, STEMS_LEVEL);
      if (!list.length) throw 0;
      show('Ready', [['Play', () => play(list, base, gtr)]], () => go('modes'), { screen: 'stems' });
    } catch (e) {
      show('Something went wrong', [['These files can’t be read. Try other ones.']], stems);
    }
  };
  const menu = () => show('Separate tracks', [['You need the same song split into two files, for example by a stem separation app.'],
    [files[0] ? files[0].name : '1. Song without guitar', pick(0)], [files[1] ? files[1].name : '2. Guitar only', pick(1)], ['Continue', submit]],
    () => go('modes'), { screen: 'stems' });
  menu();
}
