// Skladby pro všechny hráče, uložené na serveru (worker/library.js). Přidává a maže je jen správce s heslem.
import { cleanSong } from './songInfo.js';
import { isValidId } from './schema.js';

const LIST_TIMEOUT_MS = 6000;
const api = (path = '') => new URL(`api/songs${path}`, document.baseURI);

// mode: hra otevřená přes /upload; heslo se drží jen do zavření stránky
export const owner = { mode: false, password: '' };

// Statický hosting server nemá (404), pak prostě nejsou žádné společné skladby
export async function listShared() {
  try {
    const r = await fetch(api(), { signal: AbortSignal.timeout(LIST_TIMEOUT_MS) });
    if (r.status === 404) return { songs: [], failed: false };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const songs = (await r.json()).songs.map(s => {
      const info = cleanSong(s);
      return info && isValidId(s.id) ? { ...info, id: s.id } : null;
    });
    return { songs: songs.filter(Boolean), failed: false };
  } catch (e) {
    console.warn('[songs]', 'společné skladby:', e.message);
    return { songs: [], failed: true };
  }
}

export async function loadShared(id) {
  const r = await fetch(api(`/${id}`));
  if (!r.ok) throw new Error('This song is no longer available.');
  return r.blob();
}

async function send(method, path, password, options = {}) {
  let r;
  try {
    r = await fetch(api(path), { ...options, method, headers: { ...options.headers, Authorization: `Bearer ${encodeURIComponent(password)}` } });
  } catch { throw new Error('The server cannot be reached. Check your internet connection and try again.') }
  if (r.ok) { owner.password = password; return r.status === 204 ? null : r.json() }
  const message = await r.json().then(m => m.error, () => null);
  throw new Error(message || 'Songs for everyone are not available on this website.');
}

// Heslo se ověří dřív, než se začne posílat celý soubor
export async function share(info, file, password) {
  await send('POST', '/login', password);
  const { id } = await send('POST', '', password, { body: file, headers: { 'X-Song': encodeURIComponent(JSON.stringify(info)) } });
  return id;
}

export const removeShared = (id, password) => send('DELETE', `/${id}`, password);
