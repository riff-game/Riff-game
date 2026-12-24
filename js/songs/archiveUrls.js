export function isArchiveAudioUrl(value) {
  try {
    const url = new URL(value);

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash
    ) return false;

    const host = /^dn\d+\.(?:us|ca)\.archive\.org$/i;

    if (!host.test(url.hostname)) return false;

    const path = decodeURIComponent(url.pathname);

    return /^\/\d+\/items\/[a-zA-Z0-9._-]+\/[^/\\]+\.mp3$/i.test(path);
  } catch {
    return false;
  }
}

export function buildArchiveAudioUrl(data, identifier, filename) {
  if (
    typeof identifier !== 'string' ||
    !/^[a-zA-Z0-9._-]+$/.test(identifier) ||
    identifier === '.' ||
    identifier === '..' ||
    typeof filename !== 'string' ||
    !/^[^/\\]+\.mp3$/i.test(filename)
  ) return null;

  if (
    typeof data.dir !== 'string' ||
    !/^\/\d+\/items\//.test(data.dir) ||
    data.dir.split('/').pop() !== identifier
  ) return null;

  const servers = [
    data.d1,
    data.d2,
    ...(Array.isArray(data.workable_servers)
      ? data.workable_servers : [])
  ];

  for (const server of servers) {
    if (
      typeof server !== 'string' ||
      !/^dn\d+\.(?:us|ca)\.archive\.org$/i.test(server)
    ) continue;

    const url = `https://${server}${data.dir}/${encodeURIComponent(filename)}`;

    if (isArchiveAudioUrl(url)) return url;
  }

  return null;
}
