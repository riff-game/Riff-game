// Herní smyčka: kreslení plátna, pohyb not a kontrola konce skladby
import { $ } from '../utils/dom.js';
import { state } from '../core/state.js';
import { LANE_COUNT, LANE_LABELS, LANE_COLORS, NOTE_SPEED, HIT_WINDOW, VISIBLE_AHEAD } from '../config.js';
import { miss } from '../game/session.js';
import { finish } from './screens/results.js';

const cv = $('c'), g = cv.getContext('2d');

export function draw() {
  const r = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight, now = performance.now();
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r) }
  g.setTransform(r, 0, 0, r, 0, 0);
  g.fillStyle = '#4a1c0e'; g.fillRect(0, 0, W, H);
  const lw = W / LANE_COUNT, y = H - 80, t = state.ac ? state.ac.currentTime : 0;
  g.fillStyle = '#c9ced655';
  if (state.playing) for (let i = 0; i < 20; i++) { const fy = y - ((i * 120 - (t - state.t0) * NOTE_SPEED) % 2400 + 2400) % 2400 + 120; g.fillRect(0, fy, W, 3) }
  g.fillStyle = '#160604'; g.fillRect(0, y - 26, W, 52);
  for (let i = 0; i < LANE_COUNT; i++) {
    const x = lw * (i + .5), a = Math.max(0, 1 - (now - state.flash[i]) / 300);
    g.strokeStyle = a ? LANE_COLORS[i] : '#c9ced6'; g.lineWidth = 5 - i * .8; g.beginPath(); g.moveTo(x, 0);
    for (let yy = 0; yy <= H; yy += 8) g.lineTo(x + Math.sin(yy / H * Math.PI) * Math.sin(now / 12) * a * 9, yy);
    g.stroke();
    g.lineWidth = 3; g.strokeStyle = LANE_COLORS[i]; g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke();
    g.fillStyle = LANE_COLORS[i]; g.font = '700 15px system-ui'; g.textAlign = 'center'; g.fillText(LANE_LABELS[i], x, H - 25);
  }
  if (state.playing) {
    for (const n of state.notes) {
      if (n.done) continue;
      const d = n.t - t;
      if (d < -HIT_WINDOW) { n.done = true; miss(); continue }
      if (d > VISIBLE_AHEAD) break;
      g.fillStyle = LANE_COLORS[n.lane]; g.beginPath(); g.arc(lw * (n.lane + .5), y - d * NOTE_SPEED, 19, 0, 7); g.fill();
    }
    if (t < state.t0) { g.fillStyle = '#ffe9bf'; g.font = '900 64px Impact,sans-serif'; g.fillText(Math.ceil(state.t0 - t), W / 2, H / 2) }
    if (t > state.end) finish();
  }
  if (now - state.textT < 450) { g.fillStyle = '#ffe9bf'; g.font = 'italic 900 30px Impact,sans-serif'; g.fillText(state.text, W / 2, y - 60) }
  requestAnimationFrame(draw);
}
