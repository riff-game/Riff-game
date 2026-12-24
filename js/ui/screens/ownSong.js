// Vlastní skladba: nahrávání kytary po částech, úprava, poslech a hra
import { state } from '../../core/state.js';
import { $ } from '../../utils/dom.js';
import { STYLE_PRESETS } from '../../config.js';
import { go } from '../navigation.js';
import { ready, halt, play } from '../../game/session.js';
import { joinClips } from '../../game/notes.js';
import { riff } from '../../audio/strings.js';
import { drums } from '../../audio/drums.js';
import { show } from '../menu.js';

export function ownScreen() {
  show('Create your own', [['Record one or more parts, then press Finish to join them.'],
    ['Record', async () => { await ready(true); state.rec = []; $('menu').hidden = true; $('stop').textContent = 'Stop recording'; $('stop').disabled = false }],
    [`Parts recorded: ${state.clips.length}`],
    ...(state.clips.length ? [['Finish', () => editorScreen()], ['Delete all', () => { state.clips = []; ownScreen() }]] : [])],
    () => go('modes'), { screen: 'studio' });
}

// Ukončení nahrávání (tlačítko Stop během nahrávání)
export function stopRec() {
  if (state.rec.length) state.clips.push(state.rec);
  state.rec = null;
  halt();
  ownScreen();
}

export function editorScreen() {
  halt();
  const toggle = k => [`${k}: ${state.my[k] ? 'on' : 'off'}`, () => { state.my[k] = !state.my[k]; editorScreen() }];
  show('Your song', [['Parts (tap one to move, copy or delete it)'],
    ...state.clips.map((c, i) => [`Part ${i + 1} (${c.length} notes)`, () => part(i)]),
    ['Pedals'], ...['Delay', 'Reverb', 'Chorus', 'Distortion'].map(toggle),
    ['Style'], ...Object.keys(STYLE_PRESETS).map(k => [(state.my.style === k ? '✓ ' : '') + k, () => { state.my.style = k; editorScreen() }]),
    ['Ready'], ['Listen', listen], ['Play as a game', () => play(joinClips(state.clips), null, 'mine')]],
    () => ownScreen(), { screen: 'editor' });
}

function part(i) {
  const move = d => { const j = i + d; if (state.clips[j]) [state.clips[i], state.clips[j]] = [state.clips[j], state.clips[i]]; editorScreen() };
  show(`Part ${i + 1}`, [['Move earlier', () => move(-1)], ['Move later', () => move(1)],
    ['Copy', () => { state.clips.splice(i + 1, 0, state.clips[i]); editorScreen() }],
    ['Delete', () => { state.clips.splice(i, 1); state.clips.length ? editorScreen() : ownScreen() }]],
    () => editorScreen(), { screen: 'editor' });
}

async function listen() {
  await ready(true);
  const list = joinClips(state.clips), from = state.ac.currentTime + .2, len = list[list.length - 1].at + 1;
  drums(from, len);
  list.forEach(n => riff(n.midi, n.len, from + n.at));
  show('Playing…', [['Stop', () => editorScreen()]]);
}
