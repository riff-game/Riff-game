import { appendMusicCredits } from './musicCredits.js';
// Společné volby přehrávání po načtení skladby (vlastní soubor i bundlovaná skladba)
import { state } from '../core/state.js';
import { show } from './menu.js';
import { play } from '../game/session.js';
import { analyse } from '../audio/analysis.js';
import { applyOffset } from '../songs/schema.js';
import { splitCenterSide } from '../audio/processing.js';

// extra: dodatečné volby připojené za standardní (např. ruční stemy, nový soubor)
export function playOptions({ title, buf, list, back, extra = [], offsetSec = 0, credits = null, scoreKey = null }) {
  const meta = { title, key: scoreKey };
  show(title, [
    ['With vocals', () => play(list, buf, undefined, credits, meta), { icon: 'play', description: 'Full mix' }],
    ['Instrumental only', () => play(list, buf, 'inst', credits, meta), { icon: 'music', description: 'Vocals turned down' }],
    ['Guitar only', () => play(list, buf, 'guitar', credits, meta), { icon: 'guitar', description: 'No backing track' }],
    ...(buf.numberOfChannels > 1 ? [['Separate guitar (auto)', () => splitGuitar(buf, list, offsetSec, credits, meta), { icon: 'audio-waveform' }]] : []),
    ...extra,
  ], back, { screen: 'play-options' });
  appendMusicCredits(
    document.querySelector('#menu .screen-content'),
    credits
  );
}

// Automatické rozdělení stereo nahrávky na střed a kytaru.
// Kytarový kanál se vždy analyzuje s odstupem 0.3 s (stejně jako původní kód).
const SPLIT_GAP = .3;
export function splitGuitar(buf, list, offsetSec = 0, credits = null, meta = null) {
  const { base, gtr } = splitCenterSide(buf);
  const found = analyse(gtr, SPLIT_GAP);
  const shifted = applyOffset(found, offsetSec);
  const valid = shifted.length > 0 && shifted.every(
    n => n.at >= 0 && n.at + n.len <= buf.duration + 2
  );
  // Jiné noty než v plné směsi, proto vlastní rekord
  play(valid ? shifted : list, base, gtr, credits,
    meta && { ...meta, key: meta.key && `${meta.key}:split` });
}
