// Jediné místo, které zná všechny obrazovky: registruje je pod jmény pro go().
// Vstupní bod (main.js) ho importuje před prvním go().
import { route } from '../navigation.js';
import { onlinePlaybackScreen } from './onlinePlayback.js';
import { homeScreen, modesScreen, levelsScreen, levelScreen } from './mainMenu.js';
import { ownScreen, editorScreen, partScreen } from './ownSong.js';
import { hitScreen, librarySongScreen } from './customSong.js';
import { uploadScreen, removeSongScreen } from './addSong.js';
import { duelScreen, localDuelScreen, roomScreen } from './duel.js';
import { rackScreen } from './rack.js';
import { pauseScreen } from './pause.js';
import { settingsScreen } from './settings.js';
import { songsScreen, bundledScreen, resumeSongs } from './songs.js';

route('home', homeScreen);
route('modes', modesScreen);
route('levels', levelsScreen);
route('level', levelScreen);
route('own', ownScreen);
route('editor', editorScreen);
route('upload', uploadScreen);
route('removeSong', removeSongScreen);
route('librarySong', librarySongScreen);
route('hit', hitScreen);
route('songs', songsScreen);
route('bundled', bundledScreen);

route('duel', duelScreen);
route('localDuel', localDuelScreen);
route('room', roomScreen);
route('rack', rackScreen);
route('part', partScreen);
route('pause', pauseScreen);
route('settings', settingsScreen);
route('resumeSongs', resumeSongs);
route('onlinePlayback', onlinePlaybackScreen);
