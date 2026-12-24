import { searchJamendo } from '../songs/providers/jamendo.js';
import { isApprovedTrack } from '../songs/approvedTracks.js';

let playlist = [];

export async function loadLobbyPlaylist() {
  const tracks = await searchJamendo({ limit: 20 });

  playlist = tracks.filter(isApprovedTrack);

  return playlist.length;
}

export function randomLobbyTrack() {
  if (!playlist.length) return null;

  return playlist[
    Math.floor(Math.random() * playlist.length)
  ];
}

let audio = null;
let currentTrack = null;
let enabled = false;

export async function playLobbyMusic() {
  enabled = true;

  if (audio && currentTrack) {
    await audio.play();
    return true;
  }

  return nextLobbyTrack();
}

export async function nextLobbyTrack() {
  if (!enabled) return false;

  if (!playlist.length) {
    await loadLobbyPlaylist();
  }

  if (!enabled || !playlist.length) return false;

  const alternatives = playlist.filter(
    track => track.id !== currentTrack?.id
  );

  const pool = alternatives.length ? alternatives : playlist;
  const track = pool[Math.floor(Math.random() * pool.length)];

  if (!isApprovedTrack(track)) return false;

  if (!audio) {
    audio = new Audio();
    audio.volume = .25;
    audio.preload = 'none';

    audio.addEventListener('ended', () => {
      nextLobbyTrack().catch(console.warn);
    });
  }

  audio.pause();
  currentTrack = track;
  audio.src = track.audioUrl;

  await audio.play();
  return true;
}

export function pauseLobbyMusic() {
  enabled = false;
  audio?.pause();
}

export function setLobbyVolume(value) {
  if (audio && Number.isFinite(value)) {
    audio.volume = Math.max(0, Math.min(1, value));
  }
}

export function getLobbyTrack() {
  return currentTrack;
}
