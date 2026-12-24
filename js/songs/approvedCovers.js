const approvedCovers = Object.freeze([]);

export function getApprovedCover(track) {
  if (!track?.artworkUrl) return null;

  try {
    const url = new URL(track.artworkUrl);

    if (url.protocol !== 'https:' ||
        url.username || url.password || url.port) {
      return null;
    }

    const entry = approvedCovers.find(item =>
      item.id === track.id &&
      item.provider === track.provider &&
      item.artworkUrl === url.href
    );

    return entry?.artworkUrl ?? null;
  } catch {
    return null;
  }
}
