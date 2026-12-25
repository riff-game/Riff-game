// Krátké nahrávky (tlačítka, struny, bicí, publikum) z assets/sounds.
// Mají vlastní AudioContext, protože pauza ten herní uspí.
import { settings } from '../core/settings.js';

const file = (name, type = 'wav') => [name, `${name}.${type}`];
export const SAMPLES = Object.fromEntries([
  file('button-click'), file('button-back'), file('button-toggle'), file('button-start'),
  file('string-1'), file('string-2'), file('string-3'), file('string-4'), file('string-5'),
  file('kick'), file('snare'), file('tom-high'), file('tom-low'), file('crash', 'mp3'),
  file('cheer-1', 'mp3'), file('cheer-2', 'mp3'), file('cheer-3', 'mp3'),
  file('aww', 'mp3'), file('boo', 'mp3'), file('applause', 'mp3'), file('ovation', 'mp3'),
]);
export const CROWD = ['cheer-1', 'cheer-2', 'cheer-3', 'aww', 'boo', 'applause', 'ovation'];
const LATE = .25; // s, déle nenačtený zvuk už by k akci nepatřil

let ac = null;
const files = {};
export const buffers = {};

function load(name) {
  return files[name] ??= fetch(new URL(`assets/sounds/${SAMPLES[name]}`, document.baseURI))
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer() });
}

const context = () => ac ??= new (window.AudioContext || window.webkitAudioContext)();

// Stáhne a dekóduje předem, první zvuk pak zazní hned
export function loadSamples(names) {
  context();
  for (const name of names) buffer(name).catch(e => { delete files[name]; console.info(`Sound ${name} is unavailable:`, e.message) });
}

export function wakeSamples() {
  if (context().state === 'suspended') ac.resume();
}

async function buffer(name) {
  // decodeAudioData si data vezme, proto dostane kopii
  return buffers[name] ??= await ac.decodeAudioData((await load(name)).slice(0));
}

export async function playSample(name, { gain = 1, rate = 1, pan = 0, late = LATE } = {}) {
  if (!settings.volume) return;
  wakeSamples();
  const asked = performance.now();
  let data;
  try { data = buffers[name] ?? await buffer(name) } catch { delete files[name]; return }
  if (performance.now() - asked > late * 1000) return;
  const source = ac.createBufferSource(), level = ac.createGain(), side = ac.createStereoPanner();
  source.buffer = data; source.playbackRate.value = rate;
  level.gain.value = gain * settings.volume / 100; side.pan.value = pan;
  source.connect(level).connect(side).connect(ac.destination);
  source.start();
}
