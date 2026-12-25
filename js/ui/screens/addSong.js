// Přidání skladby ze souboru do Library a její odebrání.
// Hráč si ji uloží do svého prohlížeče, správce (/upload) ji může dát všem.
import { plainLetters } from '../../utils/dom.js';
import { state } from '../../core/state.js';
import { last } from '../../core/last.js';
import { LEVELS, LEVEL_GAPS } from '../../config.js';
import { analyse } from '../../audio/analysis.js';
import { ready } from '../../game/session.js';
import { cleanSong, guessSong, MAX_SHARED_BYTES, TEXT_LENGTH } from '../../songs/songInfo.js';
import { addMine, removeMine } from '../../songs/myLibrary.js';
import { owner, removeShared, share } from '../../songs/sharedLibrary.js';
import { go, navigationRevision } from '../navigation.js';
import { show } from '../menu.js';
import { stems } from './customSong.js';

const content = () => document.querySelector('#menu .screen-content');

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function field(label, input) {
  return element('label', 'form-field', element('span', '', label), input);
}

function textInput(value, options = {}) {
  const input = element('input', 'form-input');
  Object.assign(input, { type: 'text', value, maxLength: TEXT_LENGTH, autocomplete: 'off', spellcheck: false, ...options });
  input.oninput = () => plainLetters(input, input.value);
  input.oninput();
  return input;
}

const passwordInput = () => textInput(owner.password, { type: 'password', maxLength: 200, autocomplete: 'current-password', required: true });

// Jedna volba z několika; onPick dostane pořadí
function choice(label, names, picked, className, onPick) {
  const group = element('div', className);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const mark = i => [...group.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  names.forEach((name, i) => {
    const b = element('button', className === 'form-picks' ? 'difficulty-tab' : 'form-choice', name);
    b.type = 'button'; b.dataset.level = i;
    b.onclick = () => { mark(i); onPick(i) };
    group.append(b);
  });
  mark(picked);
  return group;
}

export function uploadScreen({ level = last.level, back = () => go('modes') } = {}) {
  const again = () => uploadScreen({ level, back });
  show('Your own song', [
    [owner.mode ? 'Choose an audio file (MP3, WAV…). You can keep it for yourself or share it with every player.'
      : 'Choose an audio file (MP3, WAV…). It stays on your device and the game remembers it.'],
    ['Choose file', () => {
      const f = document.createElement('input'); f.type = 'file'; f.accept = 'audio/*';
      f.onchange = () => open(f.files[0], level, again);
      f.click();
    }],
    ['Separate guitar track', stems, { description: 'Play from two files' }],
  ], back, { screen: 'upload' });
}

async function open(file, level, back) {
  const revision = navigationRevision();
  show('Listening…', [], back);
  let buf;
  try {
    await ready();
    buf = await state.ac.decodeAudioData(await file.arrayBuffer());
  } catch {
    if (revision === navigationRevision() && isWaiting()) show('Something went wrong', [['This file can’t be read. Try another MP3 or WAV.'], ['Try again', back]], back);
    return;
  }
  if (revision === navigationRevision() && isWaiting()) form(file, buf, level, back);
}

// Hráč mezitím nestiskl Back
const isWaiting = () => document.querySelector('#menu h1')?.textContent === 'Listening…';

function form(file, buf, level, back) {
  show('Add to Library', [], back, { screen: 'add-song' });
  const guess = guessSong(file.name);
  let everyone = owner.mode;

  const title = textInput(guess.title, { required: true }), artist = textInput(guess.artist, { placeholder: 'Optional' });
  const picks = choice('Difficulty', LEVELS.map(([name]) => name), level, 'form-picks', i => { level = i });
  const error = element('p', 'form-error');
  error.setAttribute('role', 'alert');
  const save = element('button', 'song-play', 'Save');
  save.type = 'submit';

  const sheet = element('form', 'song-form',
    field('Title', title), field('Artist', artist),
    element('div', 'form-field', element('span', '', 'Difficulty'), picks));

  const password = passwordInput(), rights = element('input');
  rights.type = 'checkbox'; rights.required = true;
  if (owner.mode) {
    const secret = element('div', 'form-owner', field('Password', password),
      element('label', 'form-check', rights, 'I made this song or I am allowed to share it.'));
    const update = i => {
      everyone = i === 0;
      secret.hidden = !everyone;
      password.disabled = rights.disabled = !everyone; // skrytá pole nesmí blokovat odeslání
    };
    sheet.append(element('div', 'form-field', element('span', '', 'Who can play it'),
      choice('Who can play it', ['Everyone', 'Only me'], 0, 'form-choices', update)), secret);
  }
  sheet.append(error, save);

  sheet.onsubmit = async e => {
    e.preventDefault();
    const info = cleanSong({ title: title.value, artist: artist.value, level, durationSec: buf.duration });
    error.textContent = '';
    if (!info) { error.textContent = title.value.trim() ? 'The song is too long. The limit is 20 minutes.' : 'Write the song title.'; return }
    if (everyone && file.size > MAX_SHARED_BYTES) {
      error.textContent = `The file is too big to share. Save it as an MP3 under ${MAX_SHARED_BYTES / 1024 / 1024} MB.`;
      return;
    }
    save.disabled = true; save.textContent = 'Saving…';
    await new Promise(done => setTimeout(done, 30)); // hledání not na chvíli zastaví kreslení
    try {
      if (!analyse(buf, LEVEL_GAPS[level]).length) throw new Error('The game did not find any rhythm in this file. Try another one.');
      const id = everyone ? await share(info, file, password.value) : await addMine(info, file).catch(e => {
        throw new Error(e?.name === 'QuotaExceededError' ? 'There is not enough space on this device.' : 'This browser does not allow the game to save songs.');
      });
      if (sheet.isConnected) go('songs', level, 'library', `${everyone ? 'shared' : 'mine'}-${id}`);
    } catch (e) {
      error.textContent = e.message;
      save.disabled = false; save.textContent = 'Save';
    }
  };
  content().append(sheet);
}

// song: { id, title, level, shared }
export function removeSongScreen(song) {
  const back = () => go('songs', song.level, 'library');
  show('Remove song', [], back, { screen: 'add-song' });
  const password = passwordInput(), error = element('p', 'form-error'), remove = element('button', 'song-play', 'Remove');
  error.setAttribute('role', 'alert');
  remove.type = 'submit';
  const sheet = element('form', 'song-form', element('p', '', song.shared
    ? `“${song.title}” will be removed for every player.`
    : `“${song.title}” will be deleted from this device. Your original file stays where it is.`));
  if (song.shared) sheet.append(field('Password', password));
  sheet.append(error, remove);
  sheet.onsubmit = async e => {
    e.preventDefault();
    remove.disabled = true;
    try {
      await (song.shared ? removeShared(song.id, password.value) : removeMine(song.id));
      if (sheet.isConnected) back();
    } catch (e) {
      error.textContent = e?.message || 'The song could not be removed.';
      remove.disabled = false;
    }
  };
  content().append(sheet);
}
