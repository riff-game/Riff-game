// Sdílený stav aplikace. Moduly ho čtou a mění přes objekt `state`,
// protože ES moduly nedovolují přiřazovat do importovaných proměnných.
import { DEFAULT_SONG_SETTINGS } from '../config.js';

export const state = {
  // Audio
  ac: null,          // AudioContext
  out: null,         // výstup skladby a doprovodu, podle jeho basů se hýbe pódium
  guitar: null,      // výstup kytary hráče
  amp: null,         // vstup řetězce kytarového zesilovače
  src: null,         // zdroj přehrávané skladby
  base: null,        // zdroj doprovodu při oddělené kytaře
  full: null,        // gain plné směsi (s vokály)
  bg: null,          // gain směsi bez kytary

  // Hra
  notes: [],
  playing: false,
  paused: false,
  resumeAt: 0,       // konec odpočtu po pauze (performance.now), 0 = neběží
  t0: 0,             // čas začátku skladby (AudioContext)
  end: 0,            // čas konce skladby
  score: 0,
  combo: 0,
  best: 0,
  hits: 0,
  perfects: 0,
  misses: 0,         // propásnuté noty i stisky mimo notu
  flash: [0, 0, 0, 0, 0], // čas posledního stisku každé struny
  text: '',          // krátká zpětná vazba ("Perfect!")
  textT: 0,
  effects: [],       // vizuální efekty zásahů: {kind, lane, t}
  credits: null,
  meta: null,        // údaje o skladbě: {title, key, bpm, style, duel, startsIn}
  duel: null,        // {online, rival}: soupeř je druhý hráč u klávesnice, nebo obraz hráče ze sítě
  last: null,        // argumenty play() pro "Play again"

  // Nahrávání vlastní skladby
  rec: null,
  recT: 0,
  clips: [],
  jam: false,        // brnkání naprázdno (rack)
  accidental: 0,     // zapnutý posun o půltón: 1 = ♯, -1 = ♭
  my: { ...DEFAULT_SONG_SETTINGS },
};
