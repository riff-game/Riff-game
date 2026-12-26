// Jak dobře noty sedí na skladbu, u které známe pravdu. Vše v procentech.
const nearest = (list, t) => { let best = Infinity; for (const x of list) best = Math.min(best, Math.abs(x - t)); return best };
const share = (list, test) => list.length ? Math.round(100 * list.filter(test).length / list.length) : 0;

export function scoreChart(notes, truth) {
  const melody = truth.melody, usable = melody.length && notes.map(n => { const m = melody.find(m => Math.abs(m.t - n.at) < .05); return m && { lane: n.lane, midi: m.midi, found: n.midi } });
  const pairs = [];
  if (usable) for (let i = 1; i < usable.length; i++) if (usable[i] && usable[i - 1]) pairs.push([usable[i - 1], usable[i]]);
  // Riff se vrací po čtyřech taktech: kolik not má stejné místo i strunu jako minule
  const place = n => { let i = 0; while (i < truth.beats.length - 2 && truth.beats[i + 1] <= n.at + .06) i++; return Math.round((i + (n.at - truth.beats[i]) / (truth.beats[i + 1] - truth.beats[i])) * 12) };
  const places = notes.map(n => [place(n), n.lane]), set = new Set(places.map(String)), later = places.filter(([p]) => p >= 16 * 12);
  return {
    count: notes.length,
    sounding: share(notes, n => nearest(truth.hits, n.at) < .04),      // nota zazní s hudbou
    accent: share(notes, n => nearest(truth.accents, n.at) < .045),     // na úderu, který je slyšet: melodie, kopák, virbl
    repeat: share(later, ([p, lane]) => [-1, 0, 1].some(d => set.has(`${p - 192 + d},${lane}`))),
    onBeat: share(notes, n => nearest(truth.beats, n.at) < .045),       // nota leží na době
    contour: share(pairs, ([a, b]) => Math.sign(b.lane - a.lane) === Math.sign(b.midi - a.midi)), // struny jdou s melodií
    pitch: share((usable || []).filter(Boolean), n => (n.found - n.midi) % 12 === 0),
    lanes: new Set(notes.map(n => n.lane)).size,
  };
}
