// Vlastní skladba: nahrávání kytary po částech, úprava, poslech a hra
import { state } from '../../core/state.js';
import { $ } from '../../utils/dom.js';
import { STYLE_PRESETS, LANE_COLORS, GUITAR_OCTAVE } from '../../config.js';
import { rackInfo, loadPreset } from '../../core/rack.js';
import { midiFile } from '../../utils/midi.js';
import { go } from '../navigation.js';
import { ready, halt, play } from '../../game/session.js';
import { joinClips, stringMidi, noteName } from '../../game/notes.js';
import { riff } from '../../audio/strings.js';
import { drums } from '../../audio/drums.js';
import { show } from '../menu.js';
import { readStored, writeStored } from '../../utils/storage.js';

// Nahrané části a styl přežijí zavření hry
const KEY = 'riff.own';
const stored = readStored(KEY, {});
const isNote = n => n && [n.lane, n.midi, n.at, n.len].every(Number.isFinite) && LANE_COLORS[n.lane];
if (Array.isArray(stored.clips)) state.clips = stored.clips.filter(c => Array.isArray(c) && c.length && c.every(isNote));
if (Object.hasOwn(STYLE_PRESETS, stored.style)) state.my.style = stored.style;
const save = () => writeStored(KEY, { clips: state.clips, style: state.my.style });

export function ownScreen() {
  save();
  show('Create your own', [['Record one or more parts, then press Finish to join them.'],
    ['Record', record],
    [`Parts recorded: ${state.clips.length}`],
    ...(state.clips.length ? [['Finish', () => editorScreen()], ['Delete all', () => { state.clips = []; ownScreen() }]] : [])],
    () => go('modes'), { screen: 'studio' });
}

async function record() {
  await ready();
  state.rec = [];
  $('menu').hidden = true;
  $('stop').textContent = 'Stop recording';
  $('stop').disabled = false;
}

// Ukončení nahrávání (tlačítko Stop během nahrávání)
export function stopRec() {
  if (state.rec.length) state.clips.push(state.rec);
  state.rec = null;
  halt();
  ownScreen();
}

// Styl určuje tempo a bicí. Zvuk přepne jen tehdy, když si ho hráč v racku sám neupravil.
function pickStyle(name) {
  state.my.style = name;
  if (rackInfo.preset) loadPreset(name);
  editorScreen();
}

export function editorScreen() {
  halt();
  save();
  show('Your song', [['Parts (tap one to edit its notes, move, copy or delete it)'],
    ...state.clips.map((c, i) => [`Part ${i + 1} (${c.length} notes)`, () => go('part', i)]),
    ['Style'], ...Object.keys(STYLE_PRESETS).map(k => [(state.my.style === k ? '✓ ' : '') + k, () => pickStyle(k)]),
    ['Sound'], ['Guitar rack', () => go('rack', 'editor')],
    ['Ready'], ['Listen', listen], ['Play as a game', () => play(joinClips(state.clips), null, 'mine')], ['Export MIDI', exportMidi]],
    () => ownScreen(), { screen: 'editor' });
}

export function partScreen(i) {
  const clips = state.clips;
  const move = d => { const j = i + d; if (clips[j]) [clips[i], clips[j]] = [clips[j], clips[i]]; editorScreen() };
  show(`Part ${i + 1}`, [['Tap a note to make it sharp ♯, flat ♭ or natural again.'],
    ['Move earlier', () => move(-1)], ['Move later', () => move(1)],
    ['Copy', () => { clips.splice(i + 1, 0, clips[i].map(n => ({ ...n }))); editorScreen() }],
    ['Delete', () => { clips.splice(i, 1); clips.length ? editorScreen() : ownScreen() }]],
    () => editorScreen(), { screen: 'editor' });

  const notes = document.createElement('div');
  notes.className = 'note-strip';
  notes.append(...clips[i].map(noteButton));
  document.querySelector('#menu .screen-content p').after(notes);
}

// Klepnutí střídá: beze změny → křížek → béčko
function noteButton(note) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'note-chip';
  b.style.setProperty('--lane', LANE_COLORS[note.lane]);
  const draw = () => { b.textContent = noteName(note.lane, note.acc) };
  b.onclick = async () => {
    note.acc = note.acc === 1 ? -1 : note.acc === -1 ? 0 : 1;
    note.midi = stringMidi(note.lane, note.acc);
    draw();
    save();
    await ready();
    riff(note.midi, note.len);
  };
  draw();
  return b;
}

// MIDI se dá otevřít v DAW a přehrát přes vlastní VST pluginy
function exportMidi() {
  const notes = joinClips(state.clips).map(n => ({ ...n, midi: n.midi - GUITAR_OCTAVE }));
  const url = URL.createObjectURL(new Blob([midiFile(notes, STYLE_PRESETS[state.my.style].bpm)], { type: 'audio/midi' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'riff.mid';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function listen() {
  await ready();
  const list = joinClips(state.clips), from = state.ac.currentTime + .2, len = list[list.length - 1].at + 1;
  drums(from, len);
  list.forEach(n => riff(n.midi, n.len, from + n.at));
  show('Playing…', [['Stop', () => editorScreen()]], null, { screen: 'editor' });
}
