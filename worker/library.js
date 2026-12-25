// Skladby pro všechny: seznam a zvuk v jednom Durable Objectu (SQLite). Zapisuje jen správce s heslem UPLOAD_PASSWORD.
import { DurableObject } from 'cloudflare:workers';
import { cleanSong, MAX_SHARED_BYTES } from '../js/songs/songInfo.js';
import { isValidId } from '../js/songs/schema.js';

const CHUNK = 1024 * 1024;
const MAX_SONGS = 300;
const MIN_PASSWORD = 8;
const MAX_ATTEMPTS = 10, ATTEMPTS_MS = 15 * 60 * 1000; // pokusy o heslo z jedné adresy

const fail = (status, error) => Response.json({ error }, { status });

async function samePassword(given, expected) {
  const [a, b] = await Promise.all([given, expected].map(v => crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  return crypto.subtle.timingSafeEqual(a, b);
}

// U IPv6 má jeden uživatel celý rozsah /64
function visitor(request) {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
}

// Vrací odmítnutí, nebo undefined
async function refuse(request, env, library, origin) {
  if (request.headers.get('Origin') !== origin) return fail(403, 'Forbidden');
  if ((env.UPLOAD_PASSWORD ?? '').length < MIN_PASSWORD) return fail(503, `Uploading is not set up yet. Set a password with at least ${MIN_PASSWORD} characters on the server.`);
  const from = visitor(request);
  if (!await library.attempt(from)) return fail(429, 'Too many wrong passwords. Try again in 15 minutes.');
  let given = '';
  try { given = decodeURIComponent(/^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '') } catch { /* neplatný zápis */ }
  if (!await samePassword(given, env.UPLOAD_PASSWORD)) return fail(401, 'Wrong password.');
  await library.forgive(from);
}

export async function songsApi(request, env, url) {
  const id = /^\/api\/songs(?:\/([^/]+))?$/.exec(url.pathname)?.[1], { method } = request;
  const library = env.LIBRARY.getByName('main');

  if (method === 'GET' && !id) return Response.json({ songs: await library.list() }, { headers: { 'Cache-Control': 'no-cache' } });
  if (id && !isValidId(id)) return fail(404, 'Not found');
  if (method === 'GET') {
    const audio = await library.read(id);
    if (!audio) return fail(404, 'Not found');
    return new Response(audio, { headers: {
      'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment',
      'Cache-Control': 'public, max-age=31536000, immutable', // pod jedním id se zvuk nikdy nemění
    } });
  }

  if (!(method === 'POST' && (!id || id === 'login')) && !(method === 'DELETE' && id)) return fail(405, 'Method not allowed');
  const refusal = await refuse(request, env, library, url.origin);
  if (refusal) return refusal;
  if (id === 'login') return new Response(null, { status: 204 });
  if (method === 'DELETE') return await library.remove(id) ? new Response(null, { status: 204 }) : fail(404, 'This song is already gone.');

  let info = null;
  try { info = cleanSong(JSON.parse(decodeURIComponent(request.headers.get('X-Song') ?? ''))) } catch { /* neplatné údaje */ }
  if (!info) return fail(400, 'The song details are not valid.');
  const size = Number(request.headers.get('Content-Length'));
  if (!(size > 0)) return fail(400, 'The file is empty.');
  const tooBig = () => fail(413, `The file is too big. The limit is ${MAX_SHARED_BYTES / 1024 / 1024} MB.`);
  if (size > MAX_SHARED_BYTES) return tooBig();
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_SHARED_BYTES) return tooBig();
  const added = await library.add(info, bytes);
  return added ? Response.json({ id: added }, { status: 201 }) : fail(507, 'The library is full. Remove a song first.');
}

export class Library extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS songs (id TEXT PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL, level INTEGER NOT NULL, duration REAL NOT NULL, added INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chunks (song TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (song, n));
      CREATE TABLE IF NOT EXISTS attempts (visitor TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);`);
  }

  list() {
    return this.sql.exec('SELECT id, title, artist, level, duration AS durationSec FROM songs ORDER BY added').toArray();
  }

  add({ title, artist, level, durationSec }, bytes) {
    if (this.sql.exec('SELECT COUNT(*) AS n FROM songs').one().n >= MAX_SONGS) return null;
    const id = crypto.randomUUID();
    try {
      this.ctx.storage.transactionSync(() => {
        for (let n = 0; n * CHUNK < bytes.byteLength; n++) {
          this.sql.exec('INSERT INTO chunks VALUES (?, ?, ?)', id, n, bytes.slice(n * CHUNK, (n + 1) * CHUNK));
        }
        this.sql.exec('INSERT INTO songs VALUES (?, ?, ?, ?, ?, ?)', id, title, artist, level, durationSec, Date.now());
      });
    } catch (e) {
      if (String(e.message).includes('SQLITE_FULL')) return null;
      throw e;
    }
    return id;
  }

  // Zvuk po částech, aby se do paměti nenačítal celý
  read(id) {
    if (!this.sql.exec('SELECT 1 FROM songs WHERE id = ?', id).toArray().length) return null;
    let n = 0;
    return new ReadableStream({
      type: 'bytes',
      pull: controller => {
        const [row] = this.sql.exec('SELECT data FROM chunks WHERE song = ? AND n = ?', id, n++).toArray();
        if (row) controller.enqueue(new Uint8Array(row.data));
        else controller.close();
      },
    });
  }

  remove(id) {
    return this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM chunks WHERE song = ?', id);
      return this.sql.exec('DELETE FROM songs WHERE id = ? RETURNING id', id).toArray().length > 0;
    });
  }

  // Pokus se počítá předem, souběžné hádání hesla tak limit neobejde
  attempt(visitor) {
    const now = Date.now();
    this.sql.exec('DELETE FROM attempts WHERE until < ?', now);
    const { count } = this.sql.exec(`INSERT INTO attempts VALUES (?, 1, ?)
      ON CONFLICT (visitor) DO UPDATE SET count = count + 1 RETURNING count`, visitor, now + ATTEMPTS_MS).one();
    return count <= MAX_ATTEMPTS;
  }

  forgive(visitor) { this.sql.exec('DELETE FROM attempts WHERE visitor = ?', visitor) }
}
