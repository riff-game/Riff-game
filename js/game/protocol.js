// Zprávy online duelu. Společné pro hru a server (worker/index.js); server přeposílá jen to, co projde.
import { LEVELS, LEVEL_SONGS } from '../config.js';
import { cleanName } from '../utils/playerName.js';

export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bez snadno zaměnitelných I, O, 0, 1
export const CODE_LENGTH = 5;
export const CODE_PATTERN = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);
export const PLAYER_PATTERN = /^[a-z0-9-]{8,40}$/;
export const CLOSE = { notFound: 4404, full: 4409, replaced: 4410 };
export const HEARTBEAT = 'hb';
export const RESULT_KEYS = ['score', 'combo', 'best', 'hits', 'perfects'];
const MAX_LENGTH = 300, MAX_VALUE = 1e7;

const count = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;

// Vrací ověřenou zprávu hráče, nebo null
export function parseMessage(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_LENGTH) return null;
  let m;
  try { m = JSON.parse(raw) } catch { return null }
  if (!m || typeof m !== 'object') return null;

  switch (m.type) {
    case 'ping':
      return Number.isFinite(m.sent) ? { type: 'ping', sent: m.sent } : null;
    case 'ready':
      return typeof m.value === 'boolean' ? { type: 'ready', value: m.value } : null;
    case 'name':
      return typeof m.value === 'string' ? { type: 'name', value: cleanName(m.value) } : null;
    case 'song':
      return count(m.level, LEVELS.length - 1) && count(m.index, LEVEL_SONGS[m.level].split(',').length - 1)
        ? { type: 'song', level: m.level, index: m.index } : null;
    case 'score':
    case 'finish':
      return RESULT_KEYS.every(k => count(m[k], MAX_VALUE))
        ? { type: m.type, ...Object.fromEntries(RESULT_KEYS.map(k => [k, m[k]])) } : null;
    default:
      return null;
  }
}
