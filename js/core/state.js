// Sdílený stav aplikace. Moduly ho čtou a mění přes objekt `state`,
// protože ES moduly nedovolují přiřazovat do importovaných proměnných.
import { DEFAULT_FX, DEFAULT_SONG_SETTINGS } from '../config.js';

export const state = {
  // Audio
  ac: null,          // AudioContext
  out: null,         // hlavní výstup
  amp: null,         // vstup řetězce kytarového zesilovače
  src: null,         // zdroj přehrávané skladby
  full: null,        // gain plné směsi (s vokály)
  bg: null,          // gain směsi bez kytary
  fx: DEFAULT_FX,    // aktuální nastavení zvuku

  // Hra
  notes: [],
  playing: false,
  t0: 0,             // čas začátku skladby (AudioContext)
  end: 0,            // čas konce skladby
  score: 0,
  combo: 0,
  best: 0,
  hits: 0,
  flash: [0, 0, 0, 0, 0], // čas posledního stisku každé struny
  text: '',          // krátká zpětná vazba ("Perfect!")
  textT: 0,
  credits: null,
  last: null,        // [list, back, mode] pro "Play again"

  // Nahrávání vlastní skladby
  rec: null,
  recT: 0,
  clips: [],
  my: { ...DEFAULT_SONG_SETTINGS },
};
