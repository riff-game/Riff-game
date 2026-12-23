// Ukládání nahraných souborů do IndexedDB (databáze "riff")
export function songStore(mode, fn) {
  return new Promise((ok, no) => {
    const o = indexedDB.open('riff', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('songs');
    o.onerror = () => no(o.error);
    o.onsuccess = () => {
      const q = fn(o.result.transaction('songs', mode).objectStore('songs'));
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    };
  });
}
