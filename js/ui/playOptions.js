// Společné volby přehrávání po načtení skladby (vlastní soubor i bundlovaná skladba)
import { state } from '../core/state.js';
import { show } from './menu.js';
import { play } from '../game/session.js';
import { analyse } from '../audio/analysis.js';
import { splitCenterSide } from '../audio/processing.js';

// extra: dodatečné volby připojené za standardní (např. ruční stemy, nový soubor)
export function playOptions({ title, buf, list, back, extra = [] }) {
  show(title, [
    ['With vocals', () => play(list, buf)],
    ['Instrumental only', () => play(list, buf, 'inst')],
    ['Guitar only', () => play(list, buf, 'guitar')],
    ...(buf.numberOfChannels > 1 ? [['Separate guitar (auto)', () => splitGuitar(buf, list)]] : []),
    ...extra,
  ], back);
}

// Automatické rozdělení stereo nahrávky na střed a kytaru.
// Kytarový kanál se vždy analyzuje s odstupem 0.3 s (stejně jako původní kód).
const SPLIT_GAP = .3;
export function splitGuitar(buf, list) {
  const { base, gtr } = splitCenterSide(buf);
  const found = analyse(gtr, SPLIT_GAP);
  play(found.length ? found : list, base, gtr);
}
