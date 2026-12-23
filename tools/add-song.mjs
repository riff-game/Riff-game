#!/usr/bin/env node
// Přidání skladby do katalogu songs/ jedním příkazem (Windows i Linux).
//
//   node tools/add-song.mjs <audio> [volby]
//
// Vytvoří songs/library/<id>/ s audio.mp3, notes.json a song.json a doplní songs/index.json.
// Chybějící údaje se doptá. Neznámé titul, autor nebo BPM se uloží jako null (nevymýšlí se).
// Vyžaduje ffmpeg v PATH. Je to vývojový nástroj, hra na něm nezávisí.
//
// Volby:
//   --title "..."        titul (jinak se zeptá; Enter = neznámý)
//   --artist "..."       autor (jinak se zeptá; Enter = neznámý)
//   --level 0..4         úroveň (povinné)
//   --rights own|licensed|public-domain   (povinné)
//   --id slug            id a název složky (jinak z titulu nebo názvu souboru)
//   --bpm N              ruční BPM (jinak odhad s potvrzením)
//   --bpm-unknown        BPM neznámé (bez odhadu)
//   --gap S              minimální odstup not v sekundách (jinak podle úrovně)
//   --offset S           offsetSec: posun not vůči audiu, -5..5 (výchozí 0)
//   --songs-dir DIR      cílový katalog (výchozí songs/)
//   --yes                nepoptávat se; chybí-li povinné údaje, skončí chybou
//   --help

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import readline from 'readline/promises';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { analyseSamples } from '../js/audio/analysis.js';
import { LEVEL_GAPS, LEVELS } from '../js/config.js';
import {
  SCHEMA_VERSION, RIGHTS, LEVEL_COUNT, MAX_RECOMMENDED_BYTES, OFFSET_LIMIT_SEC,
  isValidId, validateMeta, validateNotesDoc, validateIndex,
} from '../js/songs/schema.js';
import { estimateBpm } from './lib/bpm.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DECODE_RATE = 44100;
const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.m4a', '.flac'];
// Odhad BPM používá stejný algoritmus s malým odstupem, aby byly vidět všechny nástupy doby
const BPM_ONSET_GAP = 0.1;
const BOOLEAN_OPTIONS = ['yes', 'bpm-unknown', 'help'];

class ToolError extends Error {}
const fail = msg => { throw new ToolError(msg) };
const round = (x, d = 6) => Math.round(x * 10 ** d) / 10 ** d;

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue }
    const key = a.slice(2);
    if (BOOLEAN_OPTIONS.includes(key)) { out[key] = true; continue }
    const v = argv[++i];
    if (v === undefined || v.startsWith('--')) fail(`chybí hodnota pro --${key}`);
    out[key] = v;
  }
  return out;
}

// Spustí ffmpeg bez shellu (funguje na Windows i Linuxu) a vrátí stdout
function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [], err = [];
    p.stdout.on('data', c => out.push(c));
    p.stderr.on('data', c => err.push(c));
    p.stdin.on('error', () => {});
    p.on('error', e => reject(new ToolError(e.code === 'ENOENT' ? 'ffmpeg nebyl nalezen v PATH (nainstalujte ffmpeg)' : e.message)));
    p.on('close', code => code === 0
      ? resolve(Buffer.concat(out))
      : reject(new ToolError(`ffmpeg selhal: ${Buffer.concat(err).toString().trim() || 'kód ' + code}`)));
    p.stdin.end(input ?? undefined);
  });
}

// Výsledný MP3 (zdroj pro hru). MP3 vstup se zkopíruje beze ztráty.
async function toMp3(inputPath) {
  if (path.extname(inputPath).toLowerCase() === '.mp3') return fs.readFileSync(inputPath);
  return ffmpeg(['-i', inputPath, '-vn', '-codec:a', 'libmp3lame', '-b:a', '128k', '-f', 'mp3', 'pipe:1']);
}

// Dekódování stejného MP3 na mono vzorky (levý kanál, jako runtime analýza) při DECODE_RATE
async function decodeLeftChannel(mp3) {
  const raw = await ffmpeg(['-i', 'pipe:0', '-vn', '-f', 'f32le', '-acodec', 'pcm_f32le', '-ac', '2', '-ar', String(DECODE_RATE), 'pipe:1'], mp3);
  const frames = Math.floor(raw.length / 8);
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = raw.readFloatLE(i * 8);
  return left;
}

const slugify = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);

function readJsonIfExists(p, fallback) {
  if (!fs.existsSync(p)) return fallback;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args._[0]) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 28).join('\n'));
    return args.help ? 0 : 1;
  }
  const input = path.resolve(args._[0]);
  if (!fs.existsSync(input)) fail(`soubor neexistuje: ${input}`);
  if (!AUDIO_EXT.includes(path.extname(input).toLowerCase())) fail(`nepodporovaný formát (${AUDIO_EXT.join(', ')})`);

  const interactive = !args.yes && process.stdin.isTTY;
  const rl = interactive ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
  const warnings = [];
  let lockPath = null;
  let lockFd = null;
  try {
    // Údaje o skladbě: argumenty, jinak dotaz, jinak neznámé nebo chyba
    let title = args.title ?? (rl ? emptyToNull(await rl.question('Titul (Enter = neznámý): ')) : null);
    let artist = args.artist ?? (rl ? emptyToNull(await rl.question('Autor (Enter = neznámý): ')) : null);
    title = title === null ? null : title.trim();
    artist = artist === null ? null : artist.trim();

    let level = args.level !== undefined ? Number(args.level) : null;
    while (rl && level === null) {
      const a = (await rl.question(`Úroveň 0–${LEVEL_COUNT - 1} (${LEVELS.map((l, i) => `${i}=${l[0]}`).join(', ')}): `)).trim();
      if (/^\d$/.test(a) && Number(a) < LEVEL_COUNT) level = Number(a);
    }
    if (!Number.isInteger(level) || level < 0 || level >= LEVEL_COUNT) fail(`úroveň je povinná: --level 0..${LEVEL_COUNT - 1}`);

    let rights = args.rights ?? null;
    while (rl && rights === null) {
      const a = (await rl.question(`Práva k nahrávce (${RIGHTS.join(' / ')}): `)).trim();
      if (RIGHTS.includes(a)) rights = a;
    }
    if (!RIGHTS.includes(rights)) fail(`práva jsou povinná: --rights ${RIGHTS.join('|')}`);

    const gap = args.gap !== undefined ? Number(args.gap) : LEVEL_GAPS[level];
    if (!(gap > 0 && gap <= 2)) fail('--gap musí být číslo v rozsahu (0, 2]');
    const offset = args.offset !== undefined ? Number(args.offset) : 0;
    if (!(Math.abs(offset) <= OFFSET_LIMIT_SEC)) fail(`--offset musí být v rozsahu ±${OFFSET_LIMIT_SEC} s`);

    const id = args.id ?? slugify(title ?? path.basename(input, path.extname(input)));
    if (!isValidId(id)) fail(`neplatné id "${id}" (malá písmena, číslice, pomlčky; zadejte --id)`);

    // Katalog a duplicity
    const songsDir = path.resolve(args['songs-dir'] ?? path.join(ROOT, 'songs'));
    fs.mkdirSync(songsDir, { recursive: true });
    lockPath = path.join(songsDir, '.catalog.lock');
    try {
      lockFd = fs.openSync(lockPath, 'wx');
    } catch (e) {
      if (e.code === 'EEXIST') {
        fail('Catalog is locked by another add-song process. Retry later.');
      }
      throw e;
    }
    const indexPath = path.join(songsDir, 'index.json');
    const index = readJsonIfExists(indexPath, { schema: SCHEMA_VERSION, songs: [] });
    const indexErrors = validateIndex(index);
    if (indexErrors.length) fail(indexErrors.join('; '));
    if (index.songs.includes(id)) fail(`skladba s id "${id}" už v katalogu existuje`);
    const libDir = path.join(songsDir, 'library', id);
    if (fs.existsSync(libDir)) fail(`složka ${libDir} už existuje`);

    // Audio: transkódování do MP3, hash a délka
    const mp3 = await toMp3(input);
    const sha256 = crypto.createHash('sha256').update(mp3).digest('hex');
    for (const other of index.songs) {
      const m = readJsonIfExists(path.join(songsDir, 'library', other, 'song.json'), null);
      if (m && m.sha256 === sha256) fail(`stejná nahrávka už je v katalogu jako "${other}"`);
    }
    const samples = await decodeLeftChannel(mp3);
    const durationSec = round(samples.length / DECODE_RATE, 3);

    // Noty: stejný algoritmus jako runtime analýza
    const notes = analyseSamples(samples, DECODE_RATE, gap);

    // BPM: ruční hodnota, nebo odhad s potvrzením
    const beatOnsets = analyseSamples(samples, DECODE_RATE, BPM_ONSET_GAP).map(n => n.at);
    const estimate = estimateBpm(beatOnsets);
    let bpm = null, bpmSource = 'unknown';
    if (args.bpm !== undefined) {
      bpm = Number(args.bpm); bpmSource = 'manual';
    } else if (!args['bpm-unknown'] && estimate.bpm !== null) {
      bpm = estimate.bpm; bpmSource = 'estimated';
      if (rl) {
        const a = (await rl.question(`Odhad BPM: ${bpm} (jistota ${estimate.coherence}). Enter = potvrdit, číslo = oprava, - = neznámé: `)).trim();
        if (a === '-') { bpm = null; bpmSource = 'unknown' }
        else if (a !== '') { bpm = Number(a); bpmSource = 'manual' }
      }
    } else if (rl && !args['bpm-unknown']) {
      const a = (await rl.question('BPM se nepodařilo odhadnout. Zadejte BPM, nebo Enter = neznámé: ')).trim();
      if (a !== '') { bpm = Number(a); bpmSource = 'manual' }
    }

    // Metadata a noty, validace před zápisem
    const meta = {
      schema: SCHEMA_VERSION, id, title, artist, level, bpm, bpmSource, gap,
      audio: 'audio.mp3', notes: 'notes.json', offsetSec: offset, durationSec,
      bytes: mp3.length, sha256, rights,
    };
    const notesDoc = {
      schema: SCHEMA_VERSION, sampleRate: DECODE_RATE,
      notes: notes.map(n => ({ at: round(n.at), len: round(n.len), midi: n.midi })),
    };
    const errors = [
      ...validateMeta(meta, id),
      ...(notes.length ? validateNotesDoc(notesDoc, { durationSec, offsetSec: offset }) : ['žádná nota (zkontrolujte nahrávku nebo --gap)']),
    ];
    if (errors.length) fail(`skladbu nelze přidat:\n  - ${errors.join('\n  - ')}`);
    if (mp3.length > MAX_RECOMMENDED_BYTES) {
      warnings.push(`soubor má ${(mp3.length / 1048576).toFixed(1)} MB, doporučeno je nejvýše 8 MB (zvažte kratší nebo menší bitrate)`);
    }

    // Zápis; při chybě se neúplná složka odstraní
    try {
      fs.mkdirSync(libDir, { recursive: true });
      fs.writeFileSync(path.join(libDir, meta.audio), mp3);
      fs.writeFileSync(path.join(libDir, meta.notes), JSON.stringify(notesDoc, null, 2) + '\n');
      fs.writeFileSync(path.join(libDir, 'song.json'), JSON.stringify(meta, null, 2) + '\n');
      index.songs.push(id);
      fs.mkdirSync(songsDir, { recursive: true });
      const tmpIndex = `${indexPath}.${crypto.randomUUID()}.tmp`;
      try {
        fs.writeFileSync(tmpIndex, JSON.stringify(index, null, 2) + '\n', { flag: 'wx' });
        fs.renameSync(tmpIndex, indexPath);
      } finally {
        fs.rmSync(tmpIndex, { force: true });
      }
    } catch (e) {
      fs.rmSync(libDir, { recursive: true, force: true });
      throw e;
    }

    console.log(`Přidáno: ${id}`);
    console.log(`  složka:   ${path.relative(ROOT, libDir)}`);
    console.log(`  délka:    ${durationSec} s, not: ${notes.length}, úroveň: ${level} (${LEVELS[level][0]})`);
    console.log(`  BPM:      ${bpm ?? 'neznámé'} (${bpmSource})`);
    console.log(`  offset:   ${offset} s, gap: ${gap} s, práva: ${rights}`);
    warnings.forEach(w => console.log(`  VAROVÁNÍ: ${w}`));
    return 0;
  } finally {
    try {
      if (lockFd !== null) {
        fs.closeSync(lockFd);
        fs.unlinkSync(lockPath);
      }
    } finally {
      rl?.close();
    }
  }
}

function emptyToNull(s) {
  const t = s.trim();
  return t === '' ? null : t;
}

main()
  .then(code => { process.exitCode = code })
  .catch(e => {
    console.error(e instanceof ToolError ? `Chyba: ${e.message}` : e);
    process.exitCode = 1;
  });
