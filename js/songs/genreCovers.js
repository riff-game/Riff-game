let catalog = {};
let pending;

export function loadCoverCatalog() {
  if (!pending) {
    pending = fetch(new URL('assets/cover-catalog.json', document.baseURI))
      .then(response => {
        if (!response.ok) throw new Error('Cover catalog unavailable');
        return response.json();
      })
      .then(data => {
        catalog = data;
      })
      .catch(() => {
        pending = null;
      });
  }

  return pending;
}

function validCover(cover) {
  if (cover?.license !== 'CC0') return false;

  try {
    const url = new URL(cover.image);

    return url.protocol === 'https:' &&
      url.hostname === 'openaccess-cdn.clevelandart.org' &&
      !url.username && !url.password && !url.port;
  } catch {
    return false;
  }
}

export function getGenreCover(track, selectedGenre = '') {
  if (!track?.id) return null;

  const tags = [
    ...(Array.isArray(track.genres) ? track.genres : []),
    selectedGenre
  ].join(' ').toLowerCase();

  let genre = '';

  if (/metal|hardcore/.test(tags)) genre = 'metal';
  else if (/hip.?hop|rap|trap/.test(tags)) genre = 'hip-hop';
  else if (/electronic|techno|house|edm/.test(tags)) genre = 'electronic';
  else if (/rock|punk/.test(tags)) genre = 'rock';
  else if (/jazz|swing/.test(tags)) genre = 'jazz';
  else if (/classical|orchestra/.test(tags)) genre = 'classical';
  else if (/pop/.test(tags)) genre = 'pop';

  const pool = (catalog[genre] ?? []).filter(validCover);

  if (!pool.length) return null;

  let hash = 2166136261;

  for (const char of String(track.id)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  }

  return pool[hash % pool.length];
}
