// Práce s notami: přiřazení strun a spojení nahraných částí
import { LANE_COUNT, RECORD_MIDI, STRING_NOTES } from '../config.js';

// Tón struny s posuvkou: acc 1 = křížek, -1 = béčko, 0 = beze změny
export const stringMidi = (lane, acc = 0) => RECORD_MIDI[lane] + acc;
export const accidentalSign = acc => acc > 0 ? '♯' : acc < 0 ? '♭' : '';
export const noteName = (lane, acc) => STRING_NOTES[lane] + accidentalSign(acc);

// Podle výšky tónu přiřadí každé notě strunu (lane) 0 až 4
export function laneOf(list) {
  const p = [...new Set(list.map(n => n.midi))].sort((a, b) => a - b);
  list.forEach(n => n.lane = Math.floor(p.indexOf(n.midi) * LANE_COUNT / p.length));
}

// Spojí nahrané části za sebou do jednoho seznamu not
export function joinClips(clips) {
  const list = []; let off = 0;
  for (const c of clips) { for (const n of c) list.push({ ...n, at: n.at + off }); off += c[c.length - 1].at + .75 }
  return list;
}
