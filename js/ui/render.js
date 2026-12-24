import { $ } from '../utils/dom.js';
import { state } from '../core/state.js';
import { LANE_COUNT, LANE_LABELS, LANE_COLORS, NOTE_SPEED, HIT_WINDOW, VISIBLE_AHEAD } from '../config.js';
import { miss } from '../game/session.js';
import { finish } from './screens/results.js';

const cv = $('c'), g = cv.getContext('2d');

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
  const t = state.ac ? state.ac.currentTime : 0;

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
      const glow = g.createLinearGradient(0, y - 180, 0, y + 40);
      glow.addColorStop(0, color + '00');
      glow.addColorStop(1, color + '65');

      g.save();
      g.globalAlpha = a;
      g.fillStyle = glow;
      g.fillRect(x, Math.max(0, y - 180), lw, 220);
      g.restore();
    }

    g.fillStyle = '#ffffff10';
    g.fillRect(x, 0, 1, H);

    g.fillStyle = color + '28';
    g.fillRect(x + lw / 2 - 1, 0, 2, y);
  }

  // Moving beat markers.
  if (state.playing) {
    g.fillStyle = '#ffffff0d';

    for (let i = 0; i < 20; i++) {
      const fy = y - ((i * 120 -
        (t - state.t0) * NOTE_SPEED) % 2400 + 2400) % 2400 + 120;

      g.fillRect(0, fy, W, 1);
    }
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

      if (d > VISIBLE_AHEAD) break;

      const x = lw * (n.lane + .5);
      const ny = y - d * NOTE_SPEED;
      const color = LANE_COLORS[n.lane];
      const width = Math.min(lw * .72, 58);

      rect(x - width / 2 - 3, ny - 11,
        width + 6, 22, 7, color + '24');

      rect(x - width / 2, ny - 8,
        width, 16, 5, color);

      rect(x - width / 2 + 5, ny - 6,
        width - 10, 3, 1.5, '#ffffff65');
    }

    // Countdown.
    if (t < state.t0) {
      const size = Math.min(W * .2, 88);
      text(Math.ceil(state.t0 - t),
        W / 2, H / 2, size, '#ffffff', 850);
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

    if (t > state.end) finish();
  }

  // Animated judgement feedback.
  const age = now - state.textT;

  if (age < 450 && state.text) {
    const opacity = Math.max(0, 1 - age / 450);
    const color = state.text === 'Perfect!' ? '#ffe4a0'
      : state.text === 'Good' ? '#88da80'
      : '#f5edf7';

    g.save();
    g.globalAlpha = Math.min(1, opacity * 2);
    text(state.text, W / 2, y - 64 - age * .035,
      Math.min(32, W * .08), color, 850);
    g.restore();
  }

  requestAnimationFrame(draw);
}