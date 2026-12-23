// Generování herních skladeb (deterministicky podle úrovně a čísla skladby)
import { SONG_STYLES } from '../config.js';

export function compose(level, k) {
  let seed = level * 97 + k * 31 + 7;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  const [, scale] = SONG_STYLES[k % 3];
  const lens = [[4, 4, 2], [4, 2, 2], [2, 2, 2, 1, 1], [2, 1, 1, 1, 1], [1, 1, 1, 1, 2, .5, .5]][level];
  let p = rnd(4);
  const bar = () => {
    const out = []; let left = 8;
    while (left > 0) {
      const l = Math.min(left, lens[rnd(lens.length)]);
      p = Math.max(0, Math.min(6, p + rnd(5) - 2));
      out.push({ midi: scale[p], len: l }); left -= l;
    }
    return out;
  };
  const A = bar(), B = bar(), C = bar(), D = bar(), end = [{ midi: scale[0], len: 8 }];
  return [A, B, A, C, A, B, A, end, D, C, D, B, A, B, A, end].flat();
}
