// Publikum: zvuk a pohyb patří k sobě
import { playSample, loadSamples, CROWD } from '../audio/samples.js';
import { createCrowd, verdict } from '../game/crowd.js';

const MOODS = { 'cheer-3': .3, 'cheer-2': .6, 'cheer-1': 1, applause: .7, ovation: 1.4, aww: 0, boo: -1 };
let players = [], pending = null;

export function readyCrowd(count) {
  loadSamples(CROWD);
  players = Array.from({ length: count }, createCrowd);
}

export function crowdReacts(name) {
  if (!name) return;
  playSample(name, { gain: .6, late: 1 });
  pending = MOODS[name];
}

// Zásah nebo chyba hráče. Dva hráče u jedné klávesnice publikum jen povzbuzuje.
export function crowdWatches(player, hit, now) {
  const reaction = players[player]?.judge(hit, now);
  if (reaction && (players.length === 1 || MOODS[reaction] > 0)) crowdReacts(reaction);
}

export function crowdJudges(rate, judged) { crowdReacts(verdict(rate, judged)) }

// Nálada od posledního snímku: síla jásotu, záporná = zklamání, null = beze změny
export function takeMood() { const mood = pending; pending = null; return mood }
