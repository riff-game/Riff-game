// Herní smyčka a kreslení plátna
import { $ } from '../utils/dom.js';
import { state } from '../core/state.js';
import { LANE_COUNT, LANE_LABELS, LANE_COLORS, NOTE_SPEED, HIT_WINDOW } from '../config.js';
import { settings } from '../core/settings.js';
import { songNow } from '../game/clock.js';
import { multiplier } from '../game/scores.js';
import { miss, resume } from '../game/session.js';
import { finish } from './screens/results.js';

const cv = $('c'), g = cv.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const EFFECT_MS = 520;
const SPARKS = 9;

function rect(x, y, w, h, radius, color) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, radius);
  g.fill();
}

function text(value, x, y, size, color, weight = 700) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(value, x, y);
}

// Prstenec a jiskry v místě zásahu
function drawEffects(now, lw, y) {
  state.effects = state.effects.filter(e => now - e.t < EFFECT_MS);

  for (const e of state.effects) {
    const p = (now - e.t) / EFFECT_MS;
    const ease = 1 - (1 - p) ** 3;
    const x = lw * (e.lane + .5);
    const color = LANE_COLORS[e.lane];
    const perfect = e.kind === 'perfect';

    g.save();
    g.globalAlpha = 1 - p;
    g.strokeStyle = perfect ? '#fff3cf' : color;
    g.lineWidth = 3 * (1 - p) + .5;
    g.beginPath();
    g.ellipse(x, y, 24 + ease * lw * .42, 14 + ease * lw * .26, 0, 0, Math.PI * 2);
    g.stroke();

    if (perfect && !reducedMotion.matches) {
      g.fillStyle = color;
      for (let i = 0; i < SPARKS; i++) {
        // Rozptyl odvozený z času zásahu, aby jiskra mezi snímky neposkakovala
        const seed = Math.sin(e.t + i * 78.233) * 43758.5453;
        const spread = seed - Math.floor(seed);
        const angle = -Math.PI * (.12 + .76 * (i + spread) / SPARKS);
        const dist = ease * (45 + 65 * spread);
        g.beginPath();
        g.arc(x + Math.cos(angle) * dist, y + Math.sin(angle) * dist + p * p * 40,
          3.2 * (1 - p) + .4, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }
}

export function draw() {
  const r = devicePixelRatio || 1;
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  const now = performance.now();

  if (W <= 0 || H <= 0) {
    requestAnimationFrame(draw);
    return;
  }

  if (cv.width !== Math.round(W * r) ||
      cv.height !== Math.round(H * r)) {
    cv.width = Math.round(W * r);
    cv.height = Math.round(H * r);
  }

  g.setTransform(r, 0, 0, r, 0, 0);

  const lw = W / LANE_COUNT;
  const y = H - 80;
  const t = songNow();
  const speed = NOTE_SPEED * settings.speed / 100;

  if (state.resumeAt && now >= state.resumeAt) resume();

  // Layered fretboard background.
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#30283e');
  bg.addColorStop(.65, '#201c2b');
  bg.addColorStop(1, '#121018');

  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Lane surfaces and hit illumination.
  for (let i = 0; i < LANE_COUNT; i++) {
    const x = lw * i;
    const a = Math.max(0, 1 - (now - state.flash[i]) / 300);
    const color = LANE_COLORS[i];

    g.fillStyle = i % 2 ? '#ffffff02' : '#ffffff06';
    g.fillRect(x, 0, lw, H);

    if (a > 0) {
      const glow = g.createLinearGradient(0, y - 180, 0, H);
      glow.addColorStop(0, color + '00');
      glow.addColorStop(180 / (H - y + 180), color + '65');
      glow.addColorStop(1, color + '00');

      g.save();
      g.globalAlpha = a;
      g.fillStyle = glow;
      g.fillRect(x, y - 180, lw, H - y + 180);
      g.restore();
    }

    g.fillStyle = '#ffffff10';
    g.fillRect(x, 0, 1, H);

    g.fillStyle = color + '28';
    g.fillRect(x + lw / 2 - 1, 0, 2, y);
  }

  // Beat lines, only when the tempo is known exactly. Every fourth one is a bar.
  if (state.playing && state.meta?.bpm) {
    const beat = 60 / state.meta.bpm;

    for (let i = Math.max(0, Math.ceil((t - state.t0) / beat)); ; i++) {
      const by = y - (state.t0 + i * beat - t) * speed;
      if (by < 0) break;
      const bar = i % 4 === 0;
      g.fillStyle = bar ? '#ffffff24' : '#ffffff0e';
      g.fillRect(0, by, W, bar ? 2 : 1);
    }
  }

  // Combo behind the notes.
  if (state.playing && state.combo >= 5) {
    const m = multiplier(state.combo);
    const last = state.effects.at(-1);
    const pop = last && !reducedMotion.matches ? Math.max(0, 1 - (now - last.t) / 140) : 0;
    g.save();
    g.globalAlpha = .3 + pop * .2;
    text(state.combo, W / 2, H * .3, Math.min(104, W * .24) * (1 + pop * .07), '#f5edf7', 850);
    g.globalAlpha = .75;
    text(m > 1 ? `COMBO  ×${m}` : 'COMBO', W / 2, H * .3 + Math.min(70, W * .16),
      15, m > 1 ? '#ff91bf' : '#bcb0c7', 800);
    g.restore();
  }

  // Receptor area.
  g.fillStyle = '#0d0b1399';
  g.fillRect(0, y - 30, W, 60);

  g.fillStyle = '#ffffff25';
  g.fillRect(0, y, W, 1);

  for (let i = 0; i < LANE_COUNT; i++) {
    const x = lw * (i + .5);
    const a = Math.max(0, 1 - (now - state.flash[i]) / 300);
    const color = LANE_COLORS[i];
    const width = Math.min(lw * .76, 64);

    g.save();

    if (a > 0) {
      g.shadowColor = color;
      g.shadowBlur = 18 * a;
    }

    rect(x - width / 2, y - 17, width, 34, 8,
      a > .15 ? color : '#17141f');

    g.strokeStyle = color;
    g.lineWidth = 2;
    g.stroke();

    g.restore();

    text(LANE_LABELS[i], x, y, 15,
      a > .15 ? '#17141f' : color, 800);
  }

  // Notes: original timing and miss handling.
  if (state.playing) {
    for (const n of state.notes) {
      if (n.done) continue;

      const d = n.t - t;

      if (d < -HIT_WINDOW) {
        n.done = true;
        miss();
        continue;
      }

      if (d * speed > y + 20) break;

      const x = lw * (n.lane + .5);
      const ny = y - d * speed;
      const color = LANE_COLORS[n.lane];
      const width = Math.min(lw * .72, 58);

      rect(x - width / 2 - 3, ny - 11,
        width + 6, 22, 7, color + '24');

      rect(x - width / 2, ny - 8,
        width, 16, 5, color);

      rect(x - width / 2 + 5, ny - 6,
        width - 10, 3, 1.5, '#ffffff65');
    }

    drawEffects(now, lw, y);

    // Countdown at the start and after a pause.
    const wait = state.resumeAt ? (state.resumeAt - now) / 500
      : state.paused ? 0 : state.t0 - t;

    if (wait > 0) {
      const size = Math.min(W * .2, 88);
      const phase = reducedMotion.matches ? 0 : wait - Math.floor(wait);
      if (!state.resumeAt && state.meta?.title) {
        const title = state.meta.title;
        text(title.length > 34 ? title.slice(0, 33) + '…' : title,
          W / 2, H / 2 - size, Math.min(20, W * .046), '#f5edf7', 750);
      }
      text(Math.ceil(wait), W / 2, H / 2, size * (1 + phase * .25), '#ffffff', 850);
    }

    // Actual session progress.
    const duration = state.end - state.t0;
    const progress = duration > 0
      ? Math.max(0, Math.min(1, (t - state.t0) / duration))
      : 0;

    g.fillStyle = '#ffffff15';
    g.fillRect(0, 0, W, 4);
    g.fillStyle = '#e95291';
    g.fillRect(0, 0, W * progress, 4);

    if (state.ac.currentTime > state.end) finish();
  }

  // Judgement under the receptors, so it never covers incoming notes.
  const age = now - state.textT;

  if (age < 450 && state.text) {
    const opacity = Math.max(0, 1 - age / 450);
    const color = state.text === 'Perfect!' ? '#ffe4a0'
      : state.text === 'Good' ? '#88da80'
      : '#f5edf7';

    g.save();
    g.globalAlpha = Math.min(1, opacity * 2);
    text(state.text, W / 2, y + 52 - age * .012,
      Math.min(28, W * .07), color, 850);
    g.restore();
  }

  requestAnimationFrame(draw);
}