import { pathToFileURL } from 'node:url';
// Testy pravidel katalogu skladeb (čisté funkce, bez ffmpeg a bez prohlížeče).
// Spuštění z kořene repozitáře: node tests/songs_schema.mjs
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = await import(pathToFileURL(path.join(root, 'js/songs/schema.js')).href);

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok -', name) };
const validMeta = (over = {}) => ({
  schema: 1, id: 'test-song', title: 'Test', artist: null, level: 2, bpm: 120, bpmSource: 'estimated',
  gap: 0.4, audio: 'audio.mp3', notes: 'notes.json', offsetSec: 0, durationSec: 10, bytes: 1000,
  sha256: 'a'.repeat(64), rights: 'own', ...over,
});
const notesOf = (ats, len = 0.3) => ({ schema: 1, sampleRate: 44100, notes: ats.map(at => ({ at, len, midi: 60 })) });

// Identifikátory a názvy souborů
t('platné a neplatné id', () => {
  for (const id of ['a', 'let-it-be', 'song-2']) assert.ok(S.isValidId(id), id);
  for (const id of ['', 'Upper', '-x', 'a b', '../x', 'a/b', 'x'.repeat(65)]) assert.ok(!S.isValidId(id), id);
});
t('bezpečné názvy souborů: jen jednoduchý název s příponou', () => {
  assert.ok(S.isSafeFileName('audio.mp3', '.mp3'));
  assert.ok(S.isSafeFileName('My_song-1.MP3', '.mp3'));
  for (const bad of ['../audio.mp3', 'sub/audio.mp3', '/abs/audio.mp3', 'audio.wav', 'a..b.mp3', '', 'mp3']) {
    assert.ok(!S.isSafeFileName(bad, '.mp3'), bad);
  }
});

// Metadata
t('platná metadata nemají chyby', () => assert.deepStrictEqual(S.validateMeta(validMeta(), 'test-song'), []));
t('id musí odpovídat názvu složky', () => assert.ok(S.validateMeta(validMeta({ id: 'other' }), 'test-song').length > 0));
t('neznámý titul a autor jsou null, prázdný řetězec není povolen', () => {
  assert.deepStrictEqual(S.validateMeta(validMeta({ title: null, artist: null }), 'test-song'), []);
  assert.ok(S.validateMeta(validMeta({ title: '   ' }), 'test-song').length > 0);
});
t('úroveň 0–4', () => {
  for (const level of [0, 4]) assert.deepStrictEqual(S.validateMeta(validMeta({ level }), 'test-song'), []);
  for (const level of [-1, 5, 1.5, '2']) assert.ok(S.validateMeta(validMeta({ level }), 'test-song').length > 0, String(level));
});
t('BPM: rozsah 30–300 nebo null; zdroj musí odpovídat', () => {
  assert.deepStrictEqual(S.validateMeta(validMeta({ bpm: null, bpmSource: 'unknown' }), 'test-song'), []);
  assert.ok(S.validateMeta(validMeta({ bpm: 500 }), 'test-song').length > 0);
  assert.ok(S.validateMeta(validMeta({ bpm: null, bpmSource: 'estimated' }), 'test-song').length > 0);
  assert.ok(S.validateMeta(validMeta({ bpm: 120, bpmSource: 'unknown' }), 'test-song').length > 0);
});
t('práva jen z povoleného seznamu', () => {
  assert.ok(S.validateMeta(validMeta({ rights: 'pirated' }), 'test-song').length > 0);
});
t('velikost a sha256 jsou kontrolovány', () => {
  assert.ok(S.validateMeta(validMeta({ sha256: 'XYZ' }), 'test-song').length > 0);
  assert.ok(S.validateMeta(validMeta({ bytes: -1 }), 'test-song').length > 0);
});
t('velikost nad 8 MB není chyba (jen doporučení v nástroji)', () => {
  assert.deepStrictEqual(S.validateMeta(validMeta({ bytes: 20 * 1024 * 1024 }), 'test-song'), []);
});

// offsetSec: význam at + offset; kladné i záporné hodnoty
t('applyOffset: kladný offset posouvá noty později', () => {
  const out = S.applyOffset([{ at: 1, len: 0.3, midi: 60 }], 0.25);
  assert.strictEqual(out[0].at, 1.25);
});
t('applyOffset: záporný offset posouvá noty dříve', () => {
  const out = S.applyOffset([{ at: 1, len: 0.3, midi: 60 }], -0.25);
  assert.strictEqual(out[0].at, 0.75);
});
t('applyOffset nemění vstup', () => {
  const src = [{ at: 1, len: 0.3, midi: 60 }];
  S.applyOffset(src, 2);
  assert.strictEqual(src[0].at, 1);
});
t('offset: záporný offset, který přivede notu před začátek audia, je chyba', () => {
  const doc = notesOf([0.2, 1.0]);
  assert.ok(S.validateNotesDoc(doc, { durationSec: 10, offsetSec: -0.3 }).some(e => e.includes('před začátkem')));
  assert.deepStrictEqual(S.validateNotesDoc(doc, { durationSec: 10, offsetSec: -0.2 }), []);
});
t('offset: kladný offset, který přivede konec noty za audio, je chyba', () => {
  const doc = notesOf([9.0]);
  assert.deepStrictEqual(S.validateNotesDoc(doc, { durationSec: 10, offsetSec: 0.5 }), []);
  assert.ok(S.validateNotesDoc(doc, { durationSec: 10, offsetSec: 2.5 }).some(e => e.includes('po konci')));
  // začátek v audiu, ale konec noty přesahuje o víc než toleranci
  assert.ok(S.validateNotesDoc(notesOf([9.8], 3), { durationSec: 10 }).some(e => e.includes('končí')));
});
t('offset mimo ±5 s je chyba metadat', () => {
  assert.ok(S.validateMeta(validMeta({ offsetSec: 6 }), 'test-song').length > 0);
  assert.deepStrictEqual(S.validateMeta(validMeta({ offsetSec: -5 }), 'test-song'), []);
});

// Noty
t('noty: prázdný seznam, nesetříděné, rozsahy MIDI a délek', () => {
  assert.ok(S.validateNotesDoc(notesOf([]), { durationSec: 10 }).length > 0);
  assert.ok(S.validateNotesDoc(notesOf([2, 1]), { durationSec: 10 }).some(e => e.includes('seřazené')));
  assert.ok(S.validateNotesDoc({ schema: 1, notes: [{ at: 1, len: 0.3, midi: 200 }] }, { durationSec: 10 }).length > 0);
  assert.ok(S.validateNotesDoc({ schema: 1, notes: [{ at: 1, len: 0, midi: 60 }] }, { durationSec: 10 }).length > 0);
  assert.ok(S.validateNotesDoc({ schema: 1, notes: [{ at: 1, len: 0.3, midi: 60.5 }] }, { durationSec: 10 }).length > 0);
});
t('noty: začátek za koncem audia je chyba', () => {
  assert.ok(S.validateNotesDoc(notesOf([12]), { durationSec: 10 }).some(e => e.includes('po konci')));
});
t('index: duplicitní a neplatná id', () => {
  assert.deepStrictEqual(S.validateIndex({ schema: 1, songs: ['a-1', 'b-2'] }), []);
  assert.ok(S.validateIndex({ schema: 1, songs: ['a-1', 'a-1'] }).some(e => e.includes('duplicitní')));
  assert.ok(S.validateIndex({ schema: 1, songs: ['../x'] }).length > 0);
  assert.ok(S.validateIndex({ schema: 2, songs: [] }).length > 0);
});

// Skutečné soubory repozitáře
t('songs/index.json v repozitáři je platný', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(root, 'songs/index.json'), 'utf8'));
  assert.deepStrictEqual(S.validateIndex(idx), []);
});
t('fixture katalogu: platná skladba a záměrně poškozené položky', () => {
  const lib = path.join(root, 'tests/fixtures/songs/library');
  const good = JSON.parse(fs.readFileSync(path.join(lib, 'synthetic-click-120/song.json'), 'utf8'));
  assert.deepStrictEqual(S.validateMeta(good, 'synthetic-click-120'), []);
  const notes = JSON.parse(fs.readFileSync(path.join(lib, 'synthetic-click-120/notes.json'), 'utf8'));
  assert.deepStrictEqual(S.validateNotesDoc(notes, { durationSec: good.durationSec, offsetSec: good.offsetSec }), []);
  assert.throws(() => JSON.parse(fs.readFileSync(path.join(lib, 'broken-json/song.json'), 'utf8')));
});

console.log(`\n${pass} testů schématu prošlo`);
