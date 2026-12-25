// Stav jednoho hráče ve skladbě. Hráčem 1 je přímo `state`, soupeř má vlastní objekt v state.duel.rival.
export const resetPlayer = (player, notes = []) => Object.assign(player, {
  notes, score: 0, combo: 0, best: 0, hits: 0, perfects: 0, misses: 0,
  effects: [], text: '', textT: 0, flash: [0, 0, 0, 0, 0],
});
