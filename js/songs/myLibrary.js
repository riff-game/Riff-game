// Skladby, které si hráč přidal do Library. Zůstávají v jeho prohlížeči (IndexedDB "riff-library").
let opened;

function open() {
  return opened ??= new Promise((ok, no) => {
    const o = indexedDB.open('riff-library', 1);
    o.onupgradeneeded = () => {
      o.result.createObjectStore('songs', { keyPath: 'id' }); // údaje zvlášť, výpis nečte zvuk
      o.result.createObjectStore('audio');
    };
    o.onsuccess = () => ok(o.result);
    o.onerror = () => no(o.error);
  }).catch(e => { opened = undefined; throw e });
}

// Hotovo je až po zapsání celé transakce
async function run(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(['songs', 'audio'], mode);
    const q = fn(t.objectStore('songs'), t.objectStore('audio'));
    t.oncomplete = () => ok(q.result);
    t.onabort = t.onerror = () => no(t.error);
  });
}

export const listMine = () => run('readonly', songs => songs.getAll());
export const loadMine = id => run('readonly', (songs, audio) => audio.get(id));
export const removeMine = id => run('readwrite', (songs, audio) => { audio.delete(id); return songs.delete(id) });

export async function addMine(info, file) {
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  await run('readwrite', (songs, audio) => { audio.put(file, id); return songs.put({ ...info, id, added: Date.now() }) });
  // Bez svolení smí prohlížeč při nedostatku místa data smazat
  try { navigator.storage?.persist?.().catch(() => {}) } catch { /* starší prohlížeč */ }
  return id;
}
