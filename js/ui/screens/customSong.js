// Vlastní hudba z nahraného souboru: analýza, rozdělení stop a uložení do IndexedDB
import { state } from '../../core/state.js';
import { songStore } from '../../utils/db.js';
import { go } from '../navigation.js';
import { analyse } from '../../audio/analysis.js';
import { splitCenterSide } from '../../audio/processing.js';
import { ready, play } from '../../game/session.js';
import { show } from '../menu.js';

export function uploadScreen(gap = .3, title = 'Your own song', back = () => go('modes')) {
  show(title, [['Choose an audio file (MP3, WAV…). It stays on your device. Rhythm and notes are only estimated.'], ['Choose file', () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'audio/*';
    f.onchange = () => load(f.files[0], gap, title, back);
    f.click();
  }]], back);
}

async function load(file, gap, title, back) {
  try {
    show('Listening…', []);
    await ready();
    const buf = await state.ac.decodeAudioData(await file.arrayBuffer());
    const list = analyse(buf, gap);
    if (!list.length) throw 0;
    if (title !== 'Your own song') try { await songStore('readwrite', t => t.put(file, title)) } catch (e) {}
    show(title, [['With vocals', () => play(list, buf)], ['Instrumental only', () => play(list, buf, 'inst')], ['Guitar only', () => play(list, buf, 'guitar')],
      ...(buf.numberOfChannels > 1 ? [['Separate guitar (auto)', () => split(buf, list)]] : []),
      ['Separate guitar track', stems], ['Choose another file', () => uploadScreen(gap, title, back)]], back);
  } catch (e) {
    show('Something went wrong', [['This file can’t be read. Try another MP3 or WAV.'], ['Try again', () => uploadScreen(gap, title, back)]], back);
  }
}

// Skladba z levelu: nejdřív zkusí uloženou nahrávku z IndexedDB
export async function hitScreen(gap, title, back) {
  let file;
  try { file = await songStore('readonly', t => t.get(title)) } catch (e) {}
  file ? load(file, gap, title, back) : uploadScreen(gap, title, back);
}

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
      const list = analyse(gtr, .3);
      if (!list.length) throw 0;
      show('Ready', [['Play', () => play(list, base, gtr)]], () => go('modes'));
    } catch (e) {
      show('Something went wrong', [['These files can’t be read. Try other ones.']], stems);
    }
  };
  const menu = () => show('Separate tracks', [['You need the same song split into two files, for example by a stem separation app.'],
    [files[0] ? files[0].name : '1. Song without guitar', pick(0)], [files[1] ? files[1].name : '2. Guitar only', pick(1)], ['Continue', submit]],
    () => go('modes'));
  menu();
}

// Automatické rozdělení stereo nahrávky na střed a kytaru
function split(buf, list) {
  const { base, gtr } = splitCenterSide(buf);
  const found = analyse(gtr, .3);
  play(found.length ? found : list, base, gtr);
}
