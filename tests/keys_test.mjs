// Volba kláves: prohození obsazené, nepovolené klávesy, uložení a výchozí stav
// Spuštění: node tests/keys_test.mjs
import assert from 'node:assert/strict';

const store = new Map([['riff.keys', JSON.stringify({ bindings: [['KeyA', 'KeyA', 'KeyD', 'KeyF', 'KeyG'], ['KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Escape']], typed: { KeyA: 5 } })]]);
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const { bindKey, findKey, playerKeys, resetKeys, typed } = await import('../js/core/keys.js');
const { KEYS, RIVAL_KEYS } = await import('../js/config.js');
const { keyLabel } = await import('../js/ui/keyLabels.js');

let count = 0;
const test = (name, fn) => { fn(); count++; console.log('ok', name) };
const all = () => [...playerKeys(0), ...playerKeys(1)];

test('poškozené uložené klávesy nahradí výchozí', () => { assert.deepEqual(all(), [...KEYS, ...RIVAL_KEYS]); assert.deepEqual(typed, {}) });
test('nová klávesa se zapíše a uloží', () => {
  assert.deepEqual(bindKey(0, 0, 'KeyQ', 'q'), { swapped: null });
  assert.deepEqual(findKey('KeyQ'), { player: 0, lane: 0 });
  assert.equal(findKey('KeyA'), null);
  assert.equal(JSON.parse(store.get('riff.keys')).bindings[0][0], 'KeyQ');
});
test('obsazená klávesa se prohodí i mezi hráči', () => {
  assert.deepEqual(bindKey(0, 1, 'KeyH', 'h').swapped, { player: 1, lane: 0 });
  assert.equal(playerKeys(1)[0], 'KeyS');
  assert.equal(new Set(all()).size, 10);
});
test('stejná klávesa nic nemění', () => { const before = all(); assert.equal(bindKey(0, 1, 'KeyH', 'h').swapped, null); assert.deepEqual(all(), before) });
test('ovládací klávesy hrát nejdou', () => {
  for (const code of ['Escape', 'Enter', 'Space', 'Tab', 'F5', 'ArrowUp', 'ShiftLeft', '']) assert.equal(bindKey(0, 2, code, 'x'), false, code);
  assert.equal(playerKeys(0)[2], 'KeyD');
});
test('popisky', () => {
  bindKey(1, 4, 'Semicolon', 'ů');
  assert.deepEqual(['KeyG', 'Digit4', 'Numpad4', 'NumpadAdd', 'ArrowLeft', 'Slash', 'Semicolon'].map(keyLabel), ['G', '4', 'N4', 'N+', '←', '/', 'Ů']);
});
test('výchozí stav', () => { resetKeys(); assert.deepEqual(all(), [...KEYS, ...RIVAL_KEYS]) });
console.log(`${count} testů v pořádku`);
