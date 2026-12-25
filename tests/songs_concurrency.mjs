import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { makeClickTrackWav } from './lib/synthetic.mjs';

if (spawnSync('ffmpeg', ['-version']).error) {
  console.log('SKIP: ffmpeg není v PATH, test souběhu se přeskočil.');
  process.exit(0);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'riff-race-'));

try {
  const wav = path.join(work, 'click.wav');
  const index = path.join(work, 'index.json');

  fs.writeFileSync(wav, makeClickTrackWav());
  fs.writeFileSync(index, JSON.stringify({
    schema: 1,
    songs: []
  }));

  function run(id) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [
        'tools/add-song.mjs', wav,
        '--id', id,
        '--level', '1',
        '--rights', 'own',
        '--songs-dir', work,
        '--yes'
      ], { stdio: 'ignore' });

      child.on('error', reject);
      child.on('close', resolve);
    });
  }

  const results = await Promise.all([
    run('race-a'),
    run('race-b')
  ]);

  const songs = JSON.parse(fs.readFileSync(index, 'utf8')).songs;
  const folders = fs.readdirSync(path.join(work, 'library'));

  console.log({ results, songs, folders });

  assert.equal(results.filter(code => code === 0).length, 1);
  assert.equal(songs.length, 1);
  assert.deepEqual(folders.sort(), [...songs].sort());

  console.log('PASS: concurrent duplicate protection');
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
