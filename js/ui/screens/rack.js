// Kytarový rack: zesilovač, reprobox a pedály s otočnými knoflíky. Na struny jde při ladění brnkat.
import { keyLabels } from '../keyLabels.js';
import { RACK_LIMITS, RACK_PRESETS, LANE_COLORS } from '../../config.js';
import { state } from '../../core/state.js';
import { rack, rackInfo, setRack, loadPreset } from '../../core/rack.js';
import { updateAmp, delayMs } from '../../audio/amp.js';
import { ready, halt } from '../../game/session.js';
import { press } from '../../game/input.js';
import { noteName } from '../../game/notes.js';
import { go } from '../navigation.js';
import { show } from '../menu.js';

const AMP_KNOBS = [['gain', 'Gain'], ['bass', 'Bass'], ['mid', 'Middle'], ['treble', 'Treble'], ['presence', 'Presence'], ['master', 'Master']];
const CABS = ['1×12', '2×12', '4×12'];
const PEDALS = [
  ['drive', 'Overdrive', 'driveOn', [['drive', 'Drive'], ['driveTone', 'Tone'], ['driveLevel', 'Level']]],
  ['chorus', 'Chorus', 'chorusOn', [['chorusRate', 'Rate'], ['chorusDepth', 'Depth']]],
  ['delay', 'Delay', 'delayOn', [['delayTime', 'Time'], ['delayRepeats', 'Repeats'], ['delayMix', 'Mix']]],
  ['reverb', 'Reverb', 'reverbOn', [['reverbSize', 'Size'], ['reverbMix', 'Mix']]],
];
const DRAG_RANGE = 160;   // px tažení přes celý rozsah knoflíku
const START_ANGLE = -140, SWEEP = 280;

function element(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

const format = (name, v) => name === 'delayTime' ? `${delayMs(v)} ms` : v.toFixed(1);

// Knoflík: tažení nahoru nebo doprava přidává, dvojklik vrací střed. Klávesnici obslouží skrytý posuvník.
function knob(name, title, unit, onChange) {
  const box = element('label', 'rack-knob');
  const dial = element('span', 'dial');
  const input = element('input');
  Object.assign(input, { type: 'range', min: 0, max: RACK_LIMITS[name], step: .1 });
  input.setAttribute('aria-label', `${unit} ${title}`);
  const value = element('output');

  const draw = () => {
    input.value = rack[name];
    input.setAttribute('aria-valuetext', format(name, rack[name]));
    dial.style.setProperty('--turn', `${START_ANGLE + rack[name] / RACK_LIMITS[name] * SWEEP}deg`);
    value.textContent = format(name, rack[name]);
  };
  const change = v => { setRack(name, v); draw(); onChange() };
  input.addEventListener('input', () => change(Number(input.value)));

  let from = null;
  dial.addEventListener('pointerdown', e => {
    e.preventDefault();
    dial.setPointerCapture(e.pointerId);
    from = { x: e.clientX, y: e.clientY, v: rack[name] };
    input.focus({ preventScroll: true });
  });
  dial.addEventListener('pointermove', e => {
    if (from) change(from.v + (e.clientX - from.x + from.y - e.clientY) / DRAG_RANGE * RACK_LIMITS[name]);
  });
  const stop = () => { from = null };
  dial.addEventListener('pointerup', stop);
  dial.addEventListener('pointercancel', stop);
  dial.addEventListener('dblclick', () => change(RACK_LIMITS[name] / 2));

  box.append(dial, input, element('small', '', title), value);
  return { box, draw };
}

export async function rackScreen(back = 'modes') {
  await ready();
  state.jam = true;
  show('Guitar rack', [], () => { halt(); go(back) }, { screen: 'rack' });
  const content = document.querySelector('#menu .screen-content');
  const redraws = [];

  const redraw = () => redraws.forEach(f => f());
  const markPreset = () => presetButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === rackInfo.preset)));
  const changed = () => { updateAmp(); markPreset() };
  const addKnob = (parent, ...args) => { const k = knob(...args, changed); redraws.push(k.draw); parent.append(k.box) };

  // Předvolby
  const presets = element('div', 'rack-presets');
  presets.setAttribute('role', 'group');
  presets.setAttribute('aria-label', 'Tone presets');
  const presetButtons = Object.keys(RACK_PRESETS).map(name => {
    const b = element('button', 'rack-preset', name);
    b.type = 'button'; b.dataset.preset = name;
    b.onclick = () => { loadPreset(name); redraw(); changed() };
    return b;
  });
  presets.append(...presetButtons);

  // Zesilovač a výběr reproboxu
  const amp = element('section', 'rack-amp');
  amp.setAttribute('aria-label', 'Amplifier');
  const panel = element('div', 'amp-panel');
  for (const [name, title] of AMP_KNOBS) addKnob(panel, name, title, 'Amp');
  const cabs = element('div', 'amp-cabs');
  cabs.setAttribute('role', 'group');
  cabs.setAttribute('aria-label', 'Speaker cabinet');
  const cabButtons = CABS.map((title, i) => {
    const b = element('button', 'cab', title);
    b.type = 'button';
    b.onclick = () => { setRack('cab', i); redraw(); changed() };
    return b;
  });
  redraws.push(() => cabButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(rack.cab === i))));
  cabs.append(...cabButtons);
  amp.append(element('span', 'amp-logo', 'RIFF'), cabs, panel);

  // Pedály
  const board = element('div', 'pedalboard');
  for (const [kind, title, power, knobs] of PEDALS) {
    const pedal = element('section', 'pedal');
    pedal.dataset.pedal = kind;
    pedal.setAttribute('aria-label', title);
    const dials = element('div', 'pedal-knobs');
    for (const [name, label] of knobs) addKnob(dials, name, label, title);
    const foot = element('button', 'footswitch');
    foot.type = 'button';
    foot.setAttribute('aria-label', `${title} on`);
    foot.onclick = () => { setRack(power, rack[power] ? 0 : 1); redraw(); changed() };
    redraws.push(() => { foot.setAttribute('aria-pressed', String(!!rack[power])); pedal.classList.toggle('on', !!rack[power]) });
    pedal.append(dials, element('strong', '', title), foot);
    board.append(pedal);
  }

  // Struny na vyzkoušení
  const strings = element('div', 'rack-strings'), labels = keyLabels(0);
  strings.append(element('span', '', 'Try it'), ...LANE_COLORS.map((color, i) => {
    const b = element('button', 'try-string', labels[i]);
    b.type = 'button';
    b.style.setProperty('--lane', color);
    b.setAttribute('aria-label', `Play string ${labels[i]}, note ${noteName(i, 0)}`);
    b.addEventListener('pointerdown', e => { e.preventDefault(); press(i) });
    b.addEventListener('click', e => { if (!e.detail) press(i) }); // klávesnice
    return b;
  }));

  content.append(presets, amp, board, strings);
  redraw(); markPreset();
}
