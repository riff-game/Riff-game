import { resolveAudio, matchLicensedAudio } from '../../songs/audioResolver.js';
import { loadCoverCatalog, getGenreCover } from '../../songs/genreCovers.js';
import { getApprovedCover } from '../../songs/approvedCovers.js';
import { icon } from '../icons.js';
import { poster } from '../posters.js';
import { isApprovedTrack, onlineAvailable } from '../../songs/approvedTracks.js';
import { searchOnline } from '../../songs/search.js';

// Obrazovky bundlovaných skladeb: seznam úrovně a výběr jedné skladby
import { show } from '../menu.js';
import { go, navigationRevision } from '../navigation.js';
import { LEVELS, LEVEL_HITS } from '../../config.js';
import { gameSong, songTitles } from '../../game/gameSongs.js';
import { playSong } from '../../game/session.js';
import { chartKey, getBest } from '../../game/scores.js';
import { listSongs, loadSong } from '../../songs/catalog.js';
import { playOptions } from '../playOptions.js';
import { plainLetters } from '../../utils/dom.js';
import { last, remember } from '../../core/last.js';
import { listMine } from '../../songs/myLibrary.js';
import { listShared, owner } from '../../songs/sharedLibrary.js';

export function songLabel(m) {
  const artist = m.artist ?? 'Unknown artist';
  const title = m.title ?? 'Unknown title';
  const bpm = m.bpm === null ? '' : ` (${m.bpm} BPM${m.bpmSource === 'estimated' ? ', estimated' : ''})`;
  return `${artist} – ${title}${bpm}`;
}

// Zdroje skladeb: [id, název]. Online se nabízí, jen když je co přehrát.
const SOURCES = [
  ['game', 'Game songs'],
  ['popular', 'Popular'],
  ['library', 'Library'],
  ...(onlineAvailable() ? [['online', 'Online']] : [])
];

const clock = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

let activeSource = SOURCES.some(([id]) => id === last.source) ? last.source : 'game';
let activeLevel = last.level;
const selectionMemory = new Map();

export function resumeSongs() {
  return go('songs', activeLevel, activeSource);
}

// pick: id skladby, která se má vybrat (právě přidaná)
export async function songsScreen(l = 0, source = activeSource, pick = null) {
  const revision = navigationRevision();
  activeSource = source;
  activeLevel = l;
  remember({ level: l, source });

  const key = source;
  const memory = selectionMemory.get(key) ?? {
    query: '',
    scroll: 0,
    sorting: last.sorting[source]
  };
  if (pick) { last.picks[source] = pick; memory.query = '' }

  selectionMemory.set(key, memory);

  const back = () => go('modes');
  const returnToSongs = () => go('songs', l, source);

  show('Song Select', [], back, { screen: 'songs' });

  const content = document.querySelector('#menu .screen-content');

  function element(tag, className, value) {
    const node = document.createElement(tag);
    node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function button(label, className, action) {
    const b = element('button', className, label);
    b.type = 'button';
    b.onclick = action;
    return b;
  }

  const difficulties = element('div', 'difficulty-tabs');
  difficulties.setAttribute('role', 'group');
  difficulties.setAttribute('aria-label', 'Difficulty');

  LEVELS.forEach(([name], index) => {
    const b = button(name, 'difficulty-tab',
      () => go('songs', index, source));

    b.dataset.level = String(index);
    b.setAttribute('aria-pressed', String(index === l));
    difficulties.append(b);
  });

  const tabs = element('div', 'source-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Song source');

  for (const [id, name] of SOURCES) {
    const b = button(name, 'source-tab', () => go('songs', l, id));
    b.setAttribute('aria-pressed', String(id === source));
    tabs.append(b);
  }

  const layout = element('div', 'song-layout');
  const detail = element('section', 'song-detail');
  const library = element('section', 'song-library');

  const sources = element('div', 'music-filters');

  function filterSelect(label, options, value) {
    const field = element('select', 'music-filter');
    field.setAttribute('aria-label', label);

    for (const [id, name] of options) {
      const option = element('option', '', name);
      option.value = id;
      field.append(option);
    }

    field.value = value;
    return field;
  }

  const genre = filterSelect('Genre', [
    ['', 'All genres'],
    ['rock', 'Rock'],
    ['metal', 'Metal'],
    ['hip hop', 'Hip-hop / Rap'],
    ['pop', 'Pop'],
    ['electronic', 'Electronic'],
    ['jazz', 'Jazz'],
    ['classical', 'Classical']
  ], memory.genre ?? '');

  const provider = filterSelect('Music source', [
    ['', 'All sources'],
    ['jamendo', 'Jamendo'],
    ['archive', 'Internet Archive'],
    ['openverse', 'Openverse'],
    ['hinamizawa', 'Hinamizawa']
  ], memory.provider ?? '');

  const sorting = filterSelect('Sort by', [
    ['relevance', 'Relevance'],
    ['title', 'Song title'],
    ['artist', 'Artist'],
    ['shortest', 'Shortest'],
    ['longest', 'Longest']
  ], memory.sorting ?? 'relevance');

  // Žánr a poskytovatel filtrují jen online vyhledávání
  if (source === 'online') sources.append(genre, provider);
  sources.append(sorting);
  if (source === 'library') sources.append(button('Add song', 'song-add', () => go('upload', { level: l, back: returnToSongs })));

  const search = element('input', 'song-search');
  search.type = 'search';
  search.placeholder = 'Search songs...';
  search.setAttribute('aria-label', 'Search songs');

  const count = element('div', 'song-count');
  count.setAttribute('aria-live', 'polite');

  const list = element('div', 'song-carousel');

  const searchField = element('div', 'song-search-field');
  searchField.append(icon('search'), search);

  const tools = element('div', 'setlist-tools');
  tools.append(searchField, sources);
  library.append(tabs, tools, count, list);
  layout.append(detail, library);
  content.append(difficulties, layout);

  let tracks = [];
  let selected = null;

  search.value = memory.query;

  list.addEventListener('scroll', () => {
    memory.scroll = list.scrollTop;
  }, { passive: true });

  async function attachCover(container, track) {
    await loadCoverCatalog();

    if (!container.isConnected) return;

    const original = getApprovedCover(track);
    const art = original ? null : getGenreCover(track, genre.value);
    const coverUrl = original ?? art?.image;

    if (art) {
      container.title = 'Illustrative artwork: ' + art.title +
        ' | Cleveland Museum of Art | CC0';
    }

    if (!coverUrl) return;

    const img = document.createElement('img');
    img.className = 'song-cover-image';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';

    img.addEventListener('load', () => {
      container.classList.add('has-cover');
    }, { once: true });

    img.addEventListener('error', () => {
      img.remove();
    }, { once: true });

    container.append(img);
    img.src = coverUrl;
  }

  function select(track) {
    selected = track;
    if (track) { last.picks[source] = track.id; remember({}) }
    detail.replaceChildren();

    const artwork = poster({
      title: track?.title ?? 'No songs',
      footer: track?.poster ?? track?.artist ?? 'RIFF',
      seed: track?.id && source === 'game' ? `${l}${track.id}` : track?.label,
      motif: track?.motif
    });
    detail.append(artwork);
    if (track && source === 'online') attachCover(artwork, track);

    if (!track) {
      detail.append(
        element('h2', 'song-title', 'Your music starts here'),
        element('p', 'song-artist', 'No track selected.')
      );
      return;
    }

    detail.append(
      element('h2', 'song-title', track.title),
      element('p', 'song-artist', track.artist)
    );

    const best = getBest(track.scoreKey);
    const stats = element('div', 'song-stats');

    for (const [label, value] of [
      ['Tempo', track.bpm],
      ['Duration', track.duration],
      ['Best score', best ? `${best.score} (${best.grade})` : '–']
    ]) {
      const stat = element('div', 'song-stat');
      stat.append(
        element('small', '', label),
        element('strong', '', value)
      );
      stats.append(stat);
    }

    detail.append(
      stats,
      element('p', 'song-estimate', track.description),
      button(track.actionLabel, track.actionLabel === 'Play' ? 'song-play playable' : 'song-play', track.action)
    );

    if (track.remove) detail.querySelector('.song-estimate').append(' ', button('Remove', 'song-remove', track.remove));

    if (track.license && track.provider) {
      const attribution = element('div', 'song-attribution');

      const licenseLink = element(
        'a', 'song-license', track.license.type + ' ' + track.license.version
      );

      licenseLink.href = track.license.url;
      licenseLink.target = '_blank';
      licenseLink.rel = 'noopener noreferrer';

      const status = element(
        'span',
        'song-license-status',
        track.licenseStatus === 'candidate'
          ? 'License candidate'
          : 'License review required'
      );

      status.dataset.status = track.licenseStatus;

      const sourceLink = element(
        'a', 'song-license', 'Original source'
      );

      sourceLink.href = track.sourceUrl;
      sourceLink.target = '_blank';
      sourceLink.rel = 'noopener noreferrer';

      attribution.append(sourceLink);

      attribution.append(
        element('span', '', track.provider.toUpperCase()),
        licenseLink,
        status
      );

      detail.insertBefore(
        attribution,
        detail.querySelector('.song-play')
      );
    }

    for (const b of list.querySelectorAll('button')) {
      const active = b.dataset.id === track.id;
      b.classList.toggle('selected', active);
      b.setAttribute('aria-pressed', String(active));
    }
  }

  function render() {
    const query = search.value.trim().toLowerCase();

    const matches = source === 'online'
      ? [...tracks]
      : tracks.filter(track =>
          track.label.toLowerCase().includes(query)
        );

    function relevance(track) {
      if (!query) return 0;

      const title = track.title.toLowerCase();
      const artist = track.artist.toLowerCase();
      const album = String(track.album ?? '').toLowerCase();

      if (title === query) return 100;
      if (artist === query) return 90;
      if (title.startsWith(query)) return 80;
      if (title.includes(query)) return 60;
      if (artist.includes(query)) return 50;
      if (album.includes(query)) return 30;

      return 0;
    }

    matches.sort((a, b) => {
      switch (sorting.value) {
        case 'title':
          return a.title.localeCompare(b.title);
        case 'artist':
          return a.artist.localeCompare(b.artist);
        case 'shortest':
          return (a.durationSec ?? 0) - (b.durationSec ?? 0);
        case 'longest':
          return (b.durationSec ?? 0) - (a.durationSec ?? 0);
        default:
          return relevance(b) - relevance(a);
      }
    });

    list.removeAttribute('aria-busy');
    list.replaceChildren();
    count.textContent = `${matches.length} / ${tracks.length} tracks`;

    for (const track of matches) {
      const b = button('', 'song-entry', () => select(track));
      b.dataset.id = track.id;
      b.setAttribute('aria-label', track.label);

      const text = element('span', 'song-entry-text');
      text.append(
        plainLetters(element('strong', '', track.title)),
        element('small', '', track.artist)
      );

      b.append(text);

      const best = getBest(track.scoreKey);
      if (best) {
        const badge = element('span', 'song-grade', best.grade);
        badge.dataset.grade = best.grade;
        badge.setAttribute('aria-hidden', 'true');
        b.append(badge);
      }
      list.append(b);
    }

    if (!matches.length) {
      list.append(element('p', 'song-empty',
        query ? 'No matching tracks.'
          : source === 'library' ? 'No songs here yet. Press Add song and choose your own music.'
          : 'No songs available.'
      ));
    }

    select(matches.find(track => track.id === (selected?.id ?? last.picks[source]))
      ?? matches[0] ?? null);
  }

  // Šipky procházejí seznam, Enter spustí vybranou skladbu
  list.addEventListener('keydown', e => {
    const entries = [...list.querySelectorAll('.song-entry:not(.song-ghost)')];
    const at = entries.indexOf(document.activeElement);
    if (at < 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = entries[at + (e.key === 'ArrowDown' ? 1 : -1)];
      if (next) { next.focus(); next.click() }
    } else if (e.key === 'Enter' && entries[at].dataset.id === selected?.id) {
      e.preventDefault();
      selected.action();
    }
  });

  sorting.addEventListener('change', () => {
    memory.sorting = last.sorting[source] = sorting.value;
    remember({});
    render();
  });

  search.addEventListener('input', () => {
    memory.query = search.value;
    memory.scroll = 0;
    render();
  });

  if (source === 'online') {
    search.placeholder = 'Search songs, artists, albums...';

    let controller = null;
    let timer = null;

    async function loadOnline() {
      if (revision !== navigationRevision()) return;

      controller?.abort();

      const request = new AbortController();
      controller = request;

      tracks = [];
      render();
      count.textContent = 'Discovering music...';

      list.setAttribute('aria-busy', 'true');
    list.replaceChildren();

      for (let i = 0; i < 7; i++) {
        const ghost = element('button', 'song-entry song-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.tabIndex = -1;

        ghost.append(element('span', 'song-entry-text ghost-lines'));

        list.append(ghost);
      }

      try {
        const result = await searchOnline({
          query: [search.value.trim(), genre.value].filter(Boolean).join(' '),
          sources: provider.value ? [provider.value] : undefined,
          limit: 20,
          signal: request.signal
        });

        if (
          request.signal.aborted ||
          revision !== navigationRevision()
        ) return;

        const resolvedTracks = result.tracks.map(track =>
          resolveAudio(track) ??
          matchLicensedAudio(track, result.tracks) ??
          track
        ).filter(isApprovedTrack);

        tracks = [...new Map(
          resolvedTracks.map(track => [track.id, track])
        ).values()].map(track => {
          return {
            ...track,
            scoreKey: chartKey(`${track.id}:${l}`),
            label: `${track.artist ?? 'Unknown artist'} - ${track.title}`,
            artist: track.artist ?? 'Unknown artist',
            bpm: track.bpm === null
              ? 'Unknown'
              : `${track.bpm} BPM`,
            duration: clock(track.durationSec),
            description: 'Ready to play. Notes and BPM are generated automatically.',
            actionLabel: 'Play',
            action: () => go('onlinePlayback', track, l, returnToSongs)
          };
        });

        render();

        list.scrollTop = memory.scroll;
        count.textContent = `${tracks.length} playable songs`;

        if (result.errors.length) {
          count.textContent +=
            ` / ${result.errors.length} unavailable source(s)`;
        }
      } catch (error) {
        if (
          request.signal.aborted ||
          revision !== navigationRevision()
        ) return;

        count.textContent = 'Online search failed. Try again.';
      }
    }

    search.addEventListener('input', () => {
      controller?.abort();
      clearTimeout(timer);
      timer = setTimeout(loadOnline, 650);
    });

    function updateFilters() {
      memory.genre = genre.value;
      memory.provider = provider.value;
      memory.scroll = 0;

      clearTimeout(timer);
      loadOnline();
    }

    genre.addEventListener('change', updateFilters);
    provider.addEventListener('change', updateFilters);

    await loadOnline();
    return;

  } else if (source === 'popular') {
    tracks = LEVEL_HITS[l].split('|').map((label, index) => {
      const [title, artist] = label.split(' \u2013 ');

      return {
        id: `popular-${index}`,
        label,
        title,
        artist: artist ?? 'Unknown artist',
        bpm: 'Unknown',
        duration: 'Unknown',
        description: 'Choose your audio once. The game remembers it.',
        actionLabel: 'Open song',
        action: () => go('hit', l, label, returnToSongs)
      };
    });
  } else if (source === 'game') {
    tracks = songTitles(l).map((title, index) => {
      const { notes, bpm: tempo, meta } = gameSong(l, index);
      const durationSec = notes.reduce((sum, n) => sum + n.len, 0) * 30 / tempo;

      return {
        id: `game-${index}`,
        label: `${title} (${meta.style.toLowerCase()})`,
        title,
        artist: meta.style,
        poster: `RIFF ORIGINALS / ${tempo} BPM`,
        motif: index,
        scoreKey: meta.key,
        bpm: `${tempo} BPM`,
        durationSec,
        duration: clock(durationSec),
        description: 'RIFF original with drums and bass. You play the guitar.',
        actionLabel: 'Play',
        action: () => playSong(notes, tempo, meta)
      };
    });
  } else {
    count.textContent = 'Loading library...';

    const [res, mine, shared] = await Promise.all([
      listSongs(l).catch(() => ({ songs: [], skipped: 0 })),
      listMine().catch(() => []), // soukromý režim může úložiště zakázat
      listShared()
    ]);

    if (revision !== navigationRevision()) return;

    if (res.skipped) {
      content.append(element('p', 'song-estimate',
        `${res.skipped} song(s) skipped because of invalid data (see console).`
      ));
    }

    if (shared.failed) {
      content.append(element('p', 'song-estimate', 'Songs shared with everyone could not be loaded.'));
    }

    const added = [...mine, ...shared.songs.map(song => ({ ...song, shared: true }))].filter(song => song.level === l);

    tracks = added.map(song => {
      const kind = song.shared ? 'shared' : 'mine';
      return {
        id: `${kind}-${song.id}`,
        scoreKey: chartKey(`${kind}:${song.id}`),
        durationSec: song.durationSec,
        label: song.artist ? `${song.artist} – ${song.title}` : song.title,
        title: song.title,
        artist: song.artist || (song.shared ? 'Unknown artist' : 'Your song'),
        bpm: '–',
        duration: clock(song.durationSec),
        description: song.shared ? 'Shared with every player.' : 'Saved on this device.',
        actionLabel: 'Play',
        action: () => go('librarySong', song),
        remove: !song.shared || owner.mode ? () => go('removeSong', song) : null
      };
    }).concat(res.songs.map(song => {
      return {
        id: song.id,
        scoreKey: `song:${song.id}`,
        durationSec: song.durationSec,
        label: songLabel(song),
        title: song.title ?? 'Unknown title',
        artist: song.artist ?? 'Unknown artist',
        bpm: song.bpm === null ? 'Unknown' : `${song.bpm} BPM`,
        duration: clock(song.durationSec),
        description: song.bpmSource === 'estimated'
          ? 'Tempo is estimated.'
          : 'Available in your library.',
        actionLabel: 'Play',
        action: () => go('bundled', song.id, l)
      };
    }));
  }

  render();
  list.scrollTop = memory.scroll;
}
export async function bundledScreen(id, l) {
  const revision = navigationRevision();
  const back = () => go('songs', l);
  show('Listening…', []);
  try {
    const { meta, buf, list } = await loadSong(id);
    if (revision !== navigationRevision()) return;
    playOptions({ title: songLabel(meta), buf, list, level: meta.level, back, offsetSec: meta.offsetSec, scoreKey: `song:${id}` });
  } catch (e) {
    if (revision !== navigationRevision()) return;
    console.warn('[songs]', id, e.message);
    show('Something went wrong', [[e.message], ['Try again', () => go('bundled', id, l)]], back);
  }
}
