// Zápis standardního MIDI souboru (formát 0, jedna stopa)
const TICKS = 480;         // na čtvrťovou notu
const VELOCITY = 100;
const GUITAR = 29;         // General MIDI: Overdriven Guitar

function varLength(value) {
  const bytes = [value & 127];
  while ((value >>= 7) > 0) bytes.unshift(value & 127 | 128);
  return bytes;
}

const text = s => [...s].map(c => c.charCodeAt(0));
const int = (value, size) => Array.from({ length: size }, (_, i) => value >>> 8 * (size - 1 - i) & 255);

// notes: [{midi, at, len}] v sekundách
export function midiFile(notes, bpm) {
  const tick = seconds => Math.round(seconds * bpm / 60 * TICKS);
  const events = notes.flatMap(n => [
    { t: tick(n.at), order: 1, bytes: [0x90, n.midi, VELOCITY] },
    { t: Math.max(tick(n.at) + 1, tick(n.at + n.len)), order: 0, bytes: [0x80, n.midi, 0] },
  ]).sort((a, b) => a.t - b.t || a.order - b.order); // konec tónu před začátkem dalšího

  const track = [0, 0xff, 0x51, 3, ...int(Math.round(6e7 / bpm), 3), 0, 0xc0, GUITAR];
  let last = 0;
  for (const e of events) { track.push(...varLength(e.t - last), ...e.bytes); last = e.t }
  track.push(0, 0xff, 0x2f, 0);

  return new Uint8Array([
    ...text('MThd'), ...int(6, 4), ...int(0, 2), ...int(1, 2), ...int(TICKS, 2),
    ...text('MTrk'), ...int(track.length, 4), ...track,
  ]);
}
