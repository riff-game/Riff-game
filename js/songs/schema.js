// Pravidla pro katalog skladeb (songs/). Čisté funkce bez DOM a bez Web Audio:
// stejný kód používá běžná hra (načítání) i nástroj tools/add-song.mjs (zápis).

export const SCHEMA_VERSION = 1;
export const RIGHTS = ['own', 'licensed', 'public-domain'];
export const LEVEL_COUNT = 5;
export const MAX_RECOMMENDED_BYTES = 8 * 1024 * 1024; // jen varování, ne pevný limit
export const OFFSET_LIMIT_SEC = 5;     // |offsetSec| nesmí přesáhnout tuto hodnotu
export const START_TOLERANCE_SEC = 0.5; // noty mohou začínat nejvýš tolik za koncem audia
export const END_TOLERANCE_SEC = 2;     // délka noty může přesáhnout konec audia tolik
export const MAX_NOTE_LEN_SEC = 10;

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const SHA_RE = /^[a-f0-9]{64}$/;

export function isValidId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

// Jen jednoduchý název souboru bez cest; přípona musí odpovídat očekávanému typu
export function isSafeFileName(name, ext) {
  return typeof name === 'string' && FILE_RE.test(name) && !name.includes('..') && name.toLowerCase().endsWith(ext);
}

const isNum = x => typeof x === 'number' && Number.isFinite(x);

// Vrátí pole chyb (prázdné = platné) pro song.json
export function validateMeta(meta, expectedId) {
  const e = [];
  if (!meta || typeof meta !== 'object') return ['metadata nejsou objekt'];
  if (meta.schema !== SCHEMA_VERSION) e.push(`schema musí být ${SCHEMA_VERSION}`);
  if (!isValidId(meta.id)) e.push('id je neplatné (malá písmena, číslice, pomlčky)');
  if (expectedId !== undefined && meta.id !== expectedId) e.push(`id "${meta.id}" neodpovídá názvu složky "${expectedId}"`);
  for (const k of ['title', 'artist']) {
    const v = meta[k];
    if (!(v === null || (typeof v === 'string' && v.trim() && v.length <= 200))) e.push(`${k} musí být text, nebo null (neznámé)`);
  }
  if (!Number.isInteger(meta.level) || meta.level < 0 || meta.level >= LEVEL_COUNT) e.push(`level musí být 0–${LEVEL_COUNT - 1}`);
  if (meta.bpm !== null && !(isNum(meta.bpm) && meta.bpm >= 30 && meta.bpm <= 300)) e.push('bpm musí být číslo 30–300, nebo null');
  const src = meta.bpmSource;
  if (meta.bpm === null ? src !== 'unknown' : !['manual', 'estimated'].includes(src)) e.push('bpmSource nesouhlasí s hodnotou bpm');
  if (!(isNum(meta.gap) && meta.gap > 0 && meta.gap <= 2)) e.push('gap musí být číslo v rozsahu (0, 2]');
  if (!isSafeFileName(meta.audio, '.mp3')) e.push('audio musí být bezpečný název souboru .mp3');
  if (!isSafeFileName(meta.notes, '.json')) e.push('notes musí být bezpečný název souboru .json');
  if (!(isNum(meta.offsetSec) && Math.abs(meta.offsetSec) <= OFFSET_LIMIT_SEC)) e.push(`offsetSec musí být číslo v rozsahu ±${OFFSET_LIMIT_SEC}`);
  if (!(isNum(meta.durationSec) && meta.durationSec > 0)) e.push('durationSec musí být kladné číslo');
  if (!(Number.isInteger(meta.bytes) && meta.bytes >= 0)) e.push('bytes musí být celé číslo ≥ 0');
  if (typeof meta.sha256 !== 'string' || !SHA_RE.test(meta.sha256)) e.push('sha256 musí být hex řetězec délky 64');
  if (!RIGHTS.includes(meta.rights)) e.push(`rights musí být jedno z: ${RIGHTS.join(', ')}`);
  return e;
}

// Ověří noty (notes.json) vůči délce audia a offsetu.
// Význam časování: skutečný čas noty = at + offsetSec (sekundy od začátku audia).
// Kladný offset posouvá noty později, záporný dříve. Audio vždy začíná v t0.
export function validateNotesDoc(doc, { durationSec, offsetSec = 0 }) {
  const e = [];
  if (!doc || doc.schema !== SCHEMA_VERSION || !Array.isArray(doc.notes)) return ['notes.json: chybí schema nebo pole notes'];
  if (doc.notes.length === 0) return ['notes.json: žádná nota'];
  let prev = -Infinity;
  doc.notes.forEach((n, i) => {
    const where = `nota ${i}`;
    if (!n || !isNum(n.at) || !isNum(n.len) || !Number.isInteger(n.midi)) return e.push(`${where}: chybné hodnoty`);
    if (n.lane !== undefined && ![0, 1, 2, 3, 4].includes(n.lane)) e.push(`${where}: struna mimo rozsah 0–4`);
    if (n.at < prev) e.push(`${where}: noty nejsou seřazené podle času`);
    prev = n.at;
    if (n.len <= 0 || n.len > MAX_NOTE_LEN_SEC) e.push(`${where}: délka mimo rozsah (0, ${MAX_NOTE_LEN_SEC}]`);
    if (n.midi < 0 || n.midi > 127) e.push(`${where}: MIDI výška mimo rozsah 0–127`);
    const start = n.at + offsetSec;
    if (start < 0) e.push(`${where}: začíná před začátkem audia (${start.toFixed(3)} s)`);
    if (start > durationSec + START_TOLERANCE_SEC) e.push(`${where}: začíná po konci audia (${start.toFixed(3)} s)`);
    if (start + n.len > durationSec + END_TOLERANCE_SEC) e.push(`${where}: končí příliš daleko za koncem audia`);
  });
  return e;
}

// Vrátí noty posunuté o offset (nový seznam, vstup se nemění)
export function applyOffset(notes, offsetSec = 0) {
  return notes.map(n => ({ ...n, at: n.at + offsetSec }));
}

// Kontrola index.json: schema, platná a unikátní id
export function validateIndex(index) {
  const e = [];
  if (!index || index.schema !== SCHEMA_VERSION || !Array.isArray(index.songs)) return ['index.json: chybí schema nebo pole songs'];
  const seen = new Set();
  for (const id of index.songs) {
    if (!isValidId(id)) e.push(`index.json: neplatné id "${id}"`);
    else if (seen.has(id)) e.push(`index.json: duplicitní id "${id}"`);
    seen.add(id);
  }
  return e;
}
