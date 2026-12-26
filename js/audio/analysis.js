// Rozbor nahrávky na noty ve vlastním vlákně, aby se hra při poslechu nezasekla
import { prepare } from './spectrum.js';
import { chart } from './chart.js';

function inWorker(sound, level) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./chartWorker.js', import.meta.url), { type: 'module' });
    const finish = done => value => { worker.terminate(); done(value) };
    worker.onmessage = e => finish(resolve)(e.data);
    worker.onerror = worker.onmessageerror = finish(reject);
    worker.postMessage([sound, level], [sound.d.buffer]);
  });
}

// buf: AudioBuffer, level: obtížnost 0–4. Vrací noty { at, len, midi, lane } v sekundách.
export async function analyse(buf, level) {
  const listen = () => prepare(Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i)), buf.sampleRate);
  try {
    return (await inWorker(listen(), level)).notes;
  } catch (e) {
    return chart(listen(), level).notes; // prohlížeč vlákna s moduly neumí
  }
}
