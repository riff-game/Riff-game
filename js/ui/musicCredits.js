export function appendMusicCredits(container, credits) {
  if (!container || !credits) return;

  const panel = document.createElement('section');
  panel.className = 'music-credits';

  function text(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  }

  function link(label, value) {
    const node = text('a', label);

    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' ||
          url.username || url.password) return null;

      node.href = url.href;
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
      return node;
    } catch {
      return null;
    }
  }

  panel.append(
    text('small', 'MUSIC CREDITS'),
    text('strong', credits.title),
    text('span', [credits.artist, credits.album]
      .filter(Boolean).join(' / '))
  );

  const links = document.createElement('div');
  links.className = 'music-credit-links';

  const license = link(
    `${credits.license.type} ${credits.license.version}`,
    credits.license.url
  );

  const source = link('Original source', credits.sourceUrl);

  if (license) links.append(license);
  if (source) links.append(source);

  panel.append(
    links,
    text('small',
      'Automatically generated notes. Audio processing depends on playback mode.')
  );

  container.append(panel);
}
