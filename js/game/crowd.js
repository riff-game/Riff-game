// Nálada publika podle toho, jak hráč hraje
import { multiplier } from './scores.js';

const PAUSE = 3500, BOO_PAUSE = 12000; // ms mezi reakcemi
const LOST_COMBO = 15;                 // delší přerušená série publikum zamrzí
const MEMORY = 12, BAD = 8;            // bučí se, když z posledních 12 not nevyšlo aspoň 8
const CHEERS = { 2: 'cheer-3', 3: 'cheer-2', 4: 'cheer-1' }; // jásot sílí s násobičem

export function createCrowd() {
  let recent = [], combo = 0, next = 0, nextBoo = 0;
  return {
    // Vrací název reakce, nebo null
    judge(hit, now) {
      recent.push(hit); if (recent.length > MEMORY) recent.shift();
      const before = combo;
      combo = hit ? combo + 1 : 0;
      let reaction = null;
      if (hit) {
        if (multiplier(combo) > multiplier(before)) reaction = CHEERS[multiplier(combo)];
        else if (combo % 50 === 0) reaction = combo % 100 ? 'cheer-2' : 'cheer-1';
      } else if (before >= LOST_COMBO) reaction = 'aww';
      else if (now >= nextBoo && recent.length === MEMORY && recent.filter(h => !h).length >= BAD) reaction = 'boo';
      if (!reaction || now < next) return null;
      next = now + PAUSE;
      if (reaction === 'boo') { nextBoo = now + BOO_PAUSE; recent = [] }
      return reaction;
    },
  };
}

// Reakce po skladbě podle úspěšnosti (%); předčasně ukončenou skladbu publikum nehodnotí
export function verdict(rate, judged) {
  if (judged < 10) return null;
  return rate >= 90 ? 'ovation' : rate >= 65 ? 'applause' : 'boo';
}
