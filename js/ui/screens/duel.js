// Multiplayer: rozcestník, duel u jedné klávesnice a online místnost
import { LANE_COLORS, LANE_LABELS } from '../../config.js';
import { gameSong } from '../../game/gameSongs.js';
import { createRoom, inviteLink, joinRoom, leaveRoom, room, roomEvents, setReady, setSong } from '../../game/online.js';
import { CODE_LENGTH, CODE_PATTERN } from '../../game/protocol.js';
import { playSong } from '../../game/session.js';
import { rivalLabels } from '../keyLabels.js';
import { show } from '../menu.js';
import { go } from '../navigation.js';
import { songPicker } from '../songPicker.js';

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

function button(className, label, action) {
  const b = element('button', className, label);
  b.type = 'button'; b.onclick = action;
  return b;
}

const content = () => document.querySelector('#menu .screen-content');

export function duelScreen() {
  show('Multiplayer', [
    ['Same device', () => go('localDuel'), { description: 'Two players, one keyboard or touchscreen' }],
    ['Create online room', () => { createRoom(); go('room') }, { description: 'Send the link to a friend' }],
  ], () => go('modes'), { screen: 'duel' });

  const code = element('input', 'join-code');
  Object.assign(code, { maxLength: CODE_LENGTH, autocomplete: 'off', spellcheck: false, placeholder: 'CODE' });
  code.setAttribute('aria-label', 'Room code');
  const form = element('form', 'join-room', code, element('button', 'join-button', 'Join room'));
  form.onsubmit = e => {
    e.preventDefault();
    const value = code.value.trim().toUpperCase();
    if (CODE_PATTERN.test(value)) go('room', value);
    else { code.setAttribute('aria-invalid', 'true'); code.focus() }
  };
  content().append(form);
}

const keyStrip = labels => {
  const strip = element('div', 'key-strip');
  LANE_COLORS.forEach((color, i) => {
    const key = element('span', '', labels[i]);
    key.style.setProperty('--lane', color);
    strip.append(key);
  });
  return strip;
};

// Lístek hráče; lamp: undefined = bez kontrolky, jinak true/false
function playerCard(name, detail, lamp) {
  const card = element('div', 'duel-player', element('strong', '', name), detail);
  if (lamp !== undefined) card.append(element('i', lamp ? 'ready-lamp on' : 'ready-lamp'));
  return card;
}

const versus = (first, second) => element('div', 'duel-versus', first, element('b', '', 'VS'), second);

let local = { level: 0, index: 0 };

export function localDuelScreen() {
  show('Same device', [], () => go('duel'), { screen: 'duel-setup' });
  const start = button('song-play', 'Play', () => {
    const song = gameSong(local.level, local.index);
    playSong(song.notes, song.bpm, { ...song.meta, key: null, duel: 'local' });
  });
  content().append(
    element('div', 'duel-side',
      versus(playerCard('Player 1', keyStrip(LANE_LABELS)), playerCard('Player 2', keyStrip(rivalLabels()))),
      element('p', '', 'Same song, same notes. Higher score wins.'), start),
    songPicker(local, (level, index) => { local = { level, index }; localDuelScreen(); focusPick() }));
}

// Překreslení nesmí připravit klávesnici o místo, kde byla
function focusPick() { document.querySelector('.duel-songs .selected')?.focus({ preventScroll: true }) }

const PROBLEMS = {
  missing: ['Room not found', 'The link has expired or the code is wrong.'],
  full: ['Room is full', 'Two players are already inside.'],
  replaced: ['Room opened elsewhere', 'You joined this room in another tab.'],
  offline: ['No connection', 'The room server cannot be reached. Check your internet connection and try again.'],
};

function setAddress(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code); else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

function leave() {
  leaveRoom();
  setAddress(null);
  go('duel');
}

// code: vstup do cizí místnosti; bez něj obrazovka místnosti, ve které už hráč je
export function roomScreen(code) {
  if (code) joinRoom(code);
  roomEvents.start = (song, startsIn) => {
    roomEvents.change = () => {}; // zprávy o místnosti už nesmí překreslit menu přes hru
    const { notes, bpm, meta } = gameSong(song.level, song.index);
    playSong(notes, bpm, { ...meta, duel: 'online', startsIn });
  };
  roomEvents.change = drawRoom;
  drawRoom();
}

let copied = false;

async function invite(b) {
  const url = inviteLink();
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Riff duel', url });
    else {
      await navigator.clipboard.writeText(url);
      copied = true; b.textContent = 'Link copied';
      setTimeout(() => { copied = false; b.textContent = 'Copy invite link' }, 2000);
    }
  } catch { getSelection().selectAllChildren(document.querySelector('.invite-link')) } // hráč si odkaz zkopíruje sám
}

function drawRoom() {
  const problem = PROBLEMS[room.status];
  if (problem) {
    show(problem[0], [[problem[1]], ['Create online room', () => { createRoom(); go('room') }]], leave, { screen: 'duel' });
    return;
  }
  setAddress(room.code);
  // Překreslení zachová ovládání z klávesnice
  const focused = document.activeElement?.closest?.('#menu') && document.activeElement.className;
  show('Online duel', [], leave, { screen: 'duel-setup' });

  const { rival } = room, open = room.status === 'open';
  const status = !open ? (room.status === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting…')
    : !rival ? 'Send the link to a friend. The room opens in their browser.'
    : room.ready ? 'Waiting for your rival to get ready…'
    : rival.ready ? 'Your rival is ready!' : 'The song starts when both players are ready.';
  const line = element('p', 'room-status', status);
  line.setAttribute('role', 'status');

  const side = element('div', 'duel-side',
    versus(
      playerCard('You', element('small', '', room.ready ? 'Ready' : room.host ? 'Picks the song' : 'In the room'), room.ready),
      playerCard('Rival', element('small', '', !rival ? 'Not here yet' : rival.ready ? 'Ready' : 'In the room'), Boolean(rival?.ready))),
    line);
  if (open && !rival) {
    side.append(element('div', 'invite',
      element('b', 'invite-code', room.code), element('span', 'invite-link', inviteLink()),
      button('invite-copy', copied ? 'Link copied' : 'Copy invite link', e => invite(e.currentTarget))));
  }
  if (open && rival) {
    const ready = button('song-play ready-button', room.ready ? 'Not ready' : 'Ready', () => setReady(!room.ready));
    side.append(ready);
  }
  const locked = !room.host || !open;
  const picker = songPicker(room.song, (level, index) => setSong(level, index), locked);
  if (open && !room.host) picker.prepend(element('p', 'picker-note', 'Your rival picks the song.'));
  content().append(side, picker);

  if (focused?.includes('ready-button')) document.querySelector('.ready-button')?.focus();
  else if (focused?.includes('song-entry') || focused?.includes('difficulty-tab')) focusPick();
}
