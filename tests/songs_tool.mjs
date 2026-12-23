import { pathToFileURL } from 'node:url';
// Testy nástroje tools/add-song.mjs. Vyžadují ffmpeg v PATH (jinak se přeskočí s upozorněním).
// Vše běží v dočasné složce, která se na konci smaže. Repozitář ani songs/ se nemění.
// Spuštění z kořene repozitáře: node tests/songs_tool.mjs
import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tool = path.join(root, 'tools/add-song.mjs');
const { makeClickTrackWav } = await import(pathToFileURL(path.join(root, 'tests/lib/synthetic.mjs')).href);
const S = await import(pathToFileURL(path.join(root, 'js/songs/schema.js')).href);

const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
if (probe.error) {
  console.log('SKIP: ffmpeg není v PATH, testy nástroje se přeskočily.');
  process.exit(0);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'riff-songs-'));
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('ok -', name) };
const wav = path.join(work, 'click.wav');
fs.writeFileSync(wav, makeClickTrackWav());

function freshCatalog(name) {
  const dir = path.join(work, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ schema: 1, songs: [] }));
  return dir;
}
const run = (args) => spawnSync(process.execPath, [tool, ...args], { cwd: root, encoding: 'utf8' });
const readMeta = (dir, id) => JSON.parse(fs.readFileSync(path.join(dir, 'library', id, 'song.json'), 'utf8'));
const readNotes = (dir, id) => JSON.parse(fs.readFileSync(path.join(dir, 'library', id, 'notes.json'), 'utf8'));
const readIndex = dir => JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
const base = dir => ['--songs-dir', dir, '--level', '1', '--rights', 'own', '--yes'];

try {
  // 1) Šťastná cesta: všechny soubory, platná metadata, správné BPM, index
  const cat = freshCatalog('happy');
  let r = run([wav, '--title', 'Click Track', ...base(cat)]);
  ok('přidání skladby skončí úspěchem', () => assert.strictEqual(r.status, 0, r.stderr || r.stdout));
  ok('id se odvodí z titulu, složka a soubory existují', () => {
    const lib = path.join(cat, 'library', 'click-track');
    for (const f of ['audio.mp3', 'notes.json', 'song.json']) assert.ok(fs.existsSync(path.join(lib, f)), f);
    assert.deepStrictEqual(readIndex(cat).songs, ['click-track']);
  });
  ok('metadata projdou schématem, neznámý autor je null', () => {
    const m = readMeta(cat, 'click-track');
    assert.deepStrictEqual(S.validateMeta(m, 'click-track'), []);
    assert.strictEqual(m.artist, null);
    assert.strictEqual(m.title, 'Click Track');
    assert.strictEqual(m.rights, 'own');
    assert.strictEqual(m.level, 1);
  });
  ok('BPM odhadnuto na 120 (klikovací stopa 120 BPM), zdroj estimated', () => {
    const m = readMeta(cat, 'click-track');
    assert.ok(Math.abs(m.bpm - 120) <= 1, `bpm ${m.bpm}`);
    assert.strictEqual(m.bpmSource, 'estimated');
  });
  ok('noty projdou validací vůči délce audia a offsetu', () => {
    const m = readMeta(cat, 'click-track');
    assert.deepStrictEqual(S.validateNotesDoc(readNotes(cat, 'click-track'), { durationSec: m.durationSec, offsetSec: m.offsetSec }), []);
  });
  ok('sha256 odpovídá souboru audio.mp3', () => {
    const buf = fs.readFileSync(path.join(cat, 'library', 'click-track', 'audio.mp3'));
    assert.strictEqual(crypto.createHash('sha256').update(buf).digest('hex'), readMeta(cat, 'click-track').sha256);
  });

  // 2) Duplicity
  ok('stejné id se odmítne a neprepíše existující skladbu', () => {
    const before = fs.readFileSync(path.join(cat, 'library', 'click-track', 'song.json'), 'utf8');
    const r2 = run([wav, '--title', 'Click Track', '--id', 'click-track', ...base(cat)]);
    assert.notStrictEqual(r2.status, 0);
    assert.strictEqual(fs.readFileSync(path.join(cat, 'library', 'click-track', 'song.json'), 'utf8'), before);
  });
  ok('stejná nahrávka pod jiným id se odmítne (sha256)', () => {
    const copy = path.join(work, 'copy.wav');
    fs.copyFileSync(wav, copy);
    const r3 = run([copy, '--id', 'another', ...base(cat)]);
    assert.notStrictEqual(r3.status, 0);
    assert.match(r3.stderr, /stejná nahrávka/);
    assert.ok(!fs.existsSync(path.join(cat, 'library', 'another')));
  });

  // 3) Povinné údaje a neznámé hodnoty
  ok('bez --level v režimu --yes skončí chybou a nic nezapíše', () => {
    const dir = freshCatalog('nolevel');
    const r4 = run([wav, '--title', 'X', '--rights', 'own', '--songs-dir', dir, '--yes']);
    assert.notStrictEqual(r4.status, 0);
    assert.deepStrictEqual(readIndex(dir).songs, []);
  });
  ok('bez --rights skončí chybou', () => {
    const dir = freshCatalog('norights');
    const r5 = run([wav, '--title', 'X', '--level', '1', '--songs-dir', dir, '--yes']);
    assert.notStrictEqual(r5.status, 0);
    assert.match(r5.stderr, /práva jsou povinná/);
  });
  ok('bez titulu a autora se uloží jako null a id z názvu souboru', () => {
    const dir = freshCatalog('untitled');
    const named = path.join(work, 'my-riff.wav');
    fs.copyFileSync(wav, named);
    const r6 = run([named, ...base(dir)]);
    assert.strictEqual(r6.status, 0, r6.stderr);
    const m = readMeta(dir, 'my-riff');
    assert.strictEqual(m.title, null);
    assert.strictEqual(m.artist, null);
  });

  // 4) BPM: ruční hodnota a neznámé
  ok('--bpm uloží ručně zadané BPM (manual)', () => {
    const dir = freshCatalog('manualbpm');
    const r7 = run([wav, '--title', 'Manual', '--bpm', '100', ...base(dir)]);
    assert.strictEqual(r7.status, 0, r7.stderr);
    assert.strictEqual(readMeta(dir, 'manual').bpm, 100);
    assert.strictEqual(readMeta(dir, 'manual').bpmSource, 'manual');
  });
  ok('--bpm-unknown uloží BPM jako null (unknown)', () => {
    const dir = freshCatalog('unknownbpm');
    const r8 = run([wav, '--title', 'Unknown', '--bpm-unknown', ...base(dir)]);
    assert.strictEqual(r8.status, 0, r8.stderr);
    assert.strictEqual(readMeta(dir, 'unknown').bpm, null);
    assert.strictEqual(readMeta(dir, 'unknown').bpmSource, 'unknown');
  });

  // 5) offsetSec: kladné a záporné hodnoty, přijetí i odmítnutí podle délky audia
  ok('kladný offset +0.5 s je přijat a uložen (noty posunuté později)', () => {
    const dir = freshCatalog('offpos');
    const r9 = run([wav, '--title', 'Off', '--offset', '0.5', ...base(dir)]);
    assert.strictEqual(r9.status, 0, r9.stderr);
    assert.strictEqual(readMeta(dir, 'off').offsetSec, 0.5);
  });
  ok('kladný offset +2.5 s přesáhne konec audia a je odmítnut', () => {
    const dir = freshCatalog('offbigpos');
    const r10 = run([wav, '--title', 'Big', '--offset', '2.5', ...base(dir)]);
    assert.notStrictEqual(r10.status, 0);
    assert.match(r10.stderr, /za koncem|po konci/);
    assert.ok(!fs.existsSync(path.join(dir, 'library', 'big')));
  });
  ok('záporný offset -0.4 s je přijat (první nota ještě po začátku audia)', () => {
    const dir = freshCatalog('offneg');
    const r11 = run([wav, '--title', 'Neg', '--offset', '-0.4', ...base(dir)]);
    assert.strictEqual(r11.status, 0, r11.stderr);
    assert.strictEqual(readMeta(dir, 'neg').offsetSec, -0.4);
  });
  ok('záporný offset -0.6 s předběhne začátek audia a je odmítnut', () => {
    const dir = freshCatalog('offbigneg');
    const r12 = run([wav, '--title', 'Early', '--offset', '-0.6', ...base(dir)]);
    assert.notStrictEqual(r12.status, 0);
    assert.match(r12.stderr, /před začátkem/);
    assert.ok(!fs.existsSync(path.join(dir, 'library', 'early')));
  });
  ok('offset mimo ±5 s je odmítnut už při zadání', () => {
    const dir = freshCatalog('offlimit');
    const r13 = run([wav, '--title', 'L', '--offset', '6', ...base(dir)]);
    assert.notStrictEqual(r13.status, 0);
  });

  // 6) Neplatný vstup
  ok('soubor, který není audio, skončí chybou a nic nezapíše', () => {
    const dir = freshCatalog('garbage');
    const fake = path.join(work, 'fake.mp3');
    fs.writeFileSync(fake, 'tohle neni mp3');
    const r14 = run([fake, '--title', 'Fake', ...base(dir)]);
    assert.notStrictEqual(r14.status, 0);
    assert.deepStrictEqual(readIndex(dir).songs, []);
    assert.ok(!fs.existsSync(path.join(dir, 'library', 'fake')));
  });
  ok('neexistující soubor skončí chybou', () => {
    const r15 = run([path.join(work, 'nope.wav'), ...base(freshCatalog('missingfile'))]);
    assert.notStrictEqual(r15.status, 0);
  });
  ok('failed index write preserves original catalog', () => {
    const dir = freshCatalog('atomic-failure');
    const index = path.join(dir, 'index.json');
    const before = fs.readFileSync(index);
    const hook = path.join(work, 'fail-index.cjs');

    fs.writeFileSync(hook, `
      const fs = require('node:fs');
      const original = fs.writeFileSync;
      fs.writeFileSync = function(file, data, ...args) {
        if (typeof file === 'string' &&
            /index\\.json(?:\\..+\\.tmp)?$/.test(file)) {
          original.call(this, file, 'partial data', ...args);
          throw new Error('SIMULATED_INDEX_WRITE_FAILURE');
        }
        return original.call(this, file, data, ...args);
      };
    `);

    const result = spawnSync(process.execPath,
      ['--require', hook, tool, wav, '--title', 'Atomic', ...base(dir)],
      { cwd: root, encoding: 'utf8' });

    assert.notStrictEqual(result.status, 0);
    assert.match(result.stderr, /SIMULATED_INDEX_WRITE_FAILURE/);
    assert.deepStrictEqual(fs.readFileSync(index), before);
    assert.ok(!fs.existsSync(path.join(dir, 'library', 'atomic')));
    assert.ok(!fs.readdirSync(dir).some(f => f.endsWith('.tmp')));
    assert.ok(!fs.existsSync(path.join(dir, '.catalog.lock')));
  });
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}

console.log(`\n${pass} testů nástroje prošlo`);
