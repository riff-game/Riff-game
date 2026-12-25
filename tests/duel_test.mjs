// Pravidla duelu: zprávy mezi hrou a serverem, stejné skladby na obou stranách
// Spuštění: node tests/duel_test.mjs
import assert from 'node:assert/strict';
import { CODE_LETTERS, CODE_PATTERN, PLAYER_PATTERN, parseMessage } from '../js/game/protocol.js';
import { cleanName } from '../js/utils/playerName.js';
import { gameSong, songTitles } from '../js/game/gameSongs.js';
import { resetPlayer } from '../js/game/player.js';

let count = 0;
const test = (name, fn) => { fn(); count++; console.log('ok', name) };
const parse = m => parseMessage(JSON.stringify(m));
const score = { score: 1200, combo: 7, best: 9, hits: 11, perfects: 4 };

test('platné zprávy projdou', () => {
  assert.deepEqual(parse({ type: 'ping', sent: 1.5 }), { type: 'ping', sent: 1.5 });
  assert.deepEqual(parse({ type: 'ready', value: true }), { type: 'ready', value: true });
  assert.deepEqual(parse({ type: 'song', level: 4, index: 9 }), { type: 'song', level: 4, index: 9 });
  assert.deepEqual(parse({ type: 'finish', ...score }), { type: 'finish', ...score });
});
test('pole navíc se nepřeposílají', () => {
  assert.deepEqual(parse({ type: 'score', ...score, html: '<b>', at: 1 }), { type: 'score', ...score });
});
test('neplatné zprávy se zahodí', () => {
  for (const m of [null, 5, [], {}, { type: 'start', at: 1 }, { type: 'room' }, { type: 'ready', value: 1 }, { type: 'song', level: 5, index: 0 },
    { type: 'song', level: 0, index: 10 }, { type: 'song', level: '0', index: 0 }, { type: 'score', ...score, score: -1 },
    { type: 'score', ...score, combo: 1.5 }, { type: 'score', score: 1 }]) assert.equal(parse(m), null, JSON.stringify(m));
  for (const raw of ['', '{', 'x'.repeat(301), new ArrayBuffer(8), undefined]) assert.equal(parseMessage(raw), null);
});
test('jména hráčů', () => {
  assert.deepEqual(parse({ type: 'name', value: '  Žluťoučký   kůň ', evil: 1 }), { type: 'name', value: 'Žluťoučký ků' });
  assert.equal(parse({ type: 'name', value: 5 }), null);
  assert.equal(parse({ type: 'name', value: '' }).value, '');
  for (const [raw, clean] of [['Kuba', 'Kuba'], ['a\u202Eb\u200B\u0000c', 'abc'], ['a\nb', 'a b'], ['x' + '\u0336'.repeat(50), 'x\u0336\u0336'], ['🎸'.repeat(20), '🎸'.repeat(12)],
    ['\u200B \u200B', ''], [undefined, ''], [{}, ''], ['<b>hi</b>', '<b>hi</b>']]) assert.equal(cleanName(raw), clean);
  assert.equal(cleanName(cleanName('abcdefghijk lm')), cleanName('abcdefghijk lm'));
});
test('kód místnosti: pět znaků bez zaměnitelných', () => {
  assert.equal(CODE_LETTERS.length, 32); // bajt % 32 je rovnoměrný
  assert.ok(CODE_PATTERN.test('AB2Z9'));
  for (const bad of ['ABCD', 'ABCDEF', 'ab2z9', 'AB0Z9', 'ABIZ9', 'AB OZ', null, undefined]) assert.ok(!CODE_PATTERN.test(bad), String(bad));
  assert.ok(PLAYER_PATTERN.test('0123456789abcdef') && !PLAYER_PATTERN.test('a b') && !PLAYER_PATTERN.test(''));
});
test('skladba je na obou stranách stejná', () => {
  for (let level = 0; level < 5; level++) for (let index = 0; index < songTitles(level).length; index++) {
    assert.deepEqual(gameSong(level, index), gameSong(level, index));
  }
  const { meta, bpm } = gameSong(3, 0);
  assert.deepEqual([meta, bpm], [{ title: 'Steel Wolf', key: 'game:3:0', bpm: 128, style: 'Pop' }, 128]);
});
test('hráči nesdílejí stav', () => {
  const a = resetPlayer({}, []), b = resetPlayer({}, []);
  a.flash[0] = 1; a.effects.push(1); a.score = 5;
  assert.deepEqual([b.flash[0], b.effects.length, b.score], [0, 0, 0]);
});
console.log(`\n${count} testů duelu prošlo`);
