import { show } from '../menu.js';
import { chartKey } from '../../game/scores.js';
import { navigationRevision } from '../navigation.js';
import { loadOnlineAudio } from '../../songs/onlineAudio.js';
import { playOptions } from '../playOptions.js';

export async function onlinePlaybackScreen(
  track,
  level,
  back
) {
  const revision = navigationRevision();
  const controller = new AbortController();

  const cancel = () => {
    controller.abort();
    back();
  };

  show('Preparing song', [
    ['Downloading and analysing audio...'],
    ['Cancel', cancel]
  ], cancel);

  try {
    const result = await loadOnlineAudio(track, level, {
      signal: controller.signal
    });

    if (
      controller.signal.aborted ||
      revision !== navigationRevision()
    ) return;

    const tempo = result.bpm === null
      ? 'Unknown BPM'
      : `${result.bpm} BPM (estimated)`;

    playOptions({
      title: `${track.artist ?? 'Unknown artist'} - ${track.title} / ${tempo}`,
      buf: result.buf,
      list: result.list,
      credits: track,
      level,
      scoreKey: chartKey(`${track.id}:${level}`),
      back
    });
  } catch (error) {
    if (
      controller.signal.aborted ||
      revision !== navigationRevision()
    ) return;

    show('Unable to prepare song', [
      [error.message],
      ['Try again', () => onlinePlaybackScreen(
        track, level, back
      )]
    ], back);
  }
}
