export function parseLicense(value) {
  if (typeof value !== 'string') return null;

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(url.protocol)) return null;

  if (url.hostname !== 'creativecommons.org') return null;

  const path = url.pathname.toLowerCase();

  const cc0 = path.match(/^\/publicdomain\/zero\/(1\.0)\/?$/);

  if (cc0) {
    return {
      type: 'CC0',
      version: cc0[1],
      url: 'https://creativecommons.org/publicdomain/zero/1.0/'
    };
  }

  const match = path.match(
    /^\/licenses\/(by|by-sa|by-nc|by-nc-sa|by-nd|by-nc-nd)\/(1\.0|2\.0|2\.5|3\.0|4\.0)\/?$/
  );

  if (!match) return null;

  return {
    type: `CC-${match[1].toUpperCase()}`,
    version: match[2],
    url: `https://creativecommons.org/licenses/${match[1]}/${match[2]}/`
  };
}

export function evaluateLicense(value) {
  const license = parseLicense(value);

  if (!license) {
    return { status: 'blocked', license: null };
  }

  switch (license.type) {
    case 'CC0':
    case 'CC-BY':
      return { status: 'candidate', license };

    case 'CC-BY-SA':
    case 'CC-BY-NC':
    case 'CC-BY-NC-SA':
      return { status: 'review', license };

    default:
      return { status: 'blocked', license };
  }
}
