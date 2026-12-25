// Hudba do menu: předem vykreslená smyčka (skladba je v tools/lobby-music.js)
import { state } from '../core/state.js';
import { settings } from '../core/settings.js';
import { setupContext } from './engine.js';
import { listenTo } from './beat.js';

export const LOBBY_BPM = 92, LOBBY_BARS = 16;
export const LOBBY_MARGIN = .5;  // s, přesah smyčky na obou koncích souboru
const LENGTH = LOBBY_BARS * 4 * 60 / LOBBY_BPM;
const FADE_IN = .5, FADE_OUT = .18;
const LEVEL = .75;

let loop = null, loading = null, source = null, gain = null, startedAt = 0, position = 0, resuming = null;

// Hra otevřená ve více oknech: hudbu má jen to, které hráč používá
const windows = 'BroadcastChannel' in globalThis ? new BroadcastChannel('riff-music') : null;
let elsewhere = false;
if (windows) windows.onmessage = () => { elsewhere = true };

export function claimMusic() {
  if (document.hidden) return;
  elsewhere = false;
  windows?.postMessage('mine');
}

async function load() {
  const response = await fetch(new URL('assets/music/lobby.mp3', document.baseURI));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  loop = await state.ac.decodeAudioData(await response.arrayBuffer());
}

const level = () => settings.volume / 100 * settings.music / 100 * LEVEL;

// Volá se hned po načtení a pak při každém klepnutí a stisku klávesy: bez povoleného automatického
// přehrávání pustí prohlížeč zvuk až po nich, hudba už je ale připravená
export function unlockMusic() {
  if (!state.ac) setupContext();
  if (state.ac.state === 'suspended' && !state.playing) state.ac.resume();
  if (settings.music > 0) loading ??= load().catch(e => console.info('Menu music is unavailable:', e.message));
}

export function applyMusicVolume() {
  if (source) gain.gain.setTargetAtTime(level(), state.ac.currentTime, .05);
}

// Volá smyčka hry každý snímek; hudba se plynule zapne nebo ztiší
export function lobbyMusic(wanted) {
  wanted &&= !elsewhere;
  // Po ukončení skladby z pauzy zůstal zvuk uspaný
  if (wanted && loop && state.ac.state === 'suspended' && !resuming) resuming = state.ac.resume().finally(() => { resuming = null });
  if (wanted && !source && loop && settings.music > 0 && state.ac.state === 'running') {
    const now = state.ac.currentTime;
    gain = state.ac.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(level(), now, FADE_IN);
    source = state.ac.createBufferSource();
    source.buffer = loop; source.loop = true;
    source.loopStart = LOBBY_MARGIN; source.loopEnd = LOBBY_MARGIN + LENGTH;
    source.connect(gain).connect(state.ac.destination); listenTo(gain);
    source.start(now, LOBBY_MARGIN + position);
    startedAt = now - position;
  } else if (source && (!wanted || settings.music === 0)) {
    const now = state.ac.currentTime;
    position = (now - startedAt) % LENGTH;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, FADE_OUT);
    source.stop(now + FADE_OUT * 6);
    source = null;
  }
}

// Prohlížeč zvuk zatím nepustil, čeká na klepnutí
export const musicBlocked = () => settings.music > 0 && !elsewhere && state.ac?.state === 'suspended';

// Čas smyčky pro světla, null = nehraje
export const lobbyTime = () => source ? state.ac.currentTime - startedAt : null;
