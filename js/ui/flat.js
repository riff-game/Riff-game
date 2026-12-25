// Náhradní plochý pohled pro prohlížeče bez WebGL
import { LANE_COUNT, LANE_COLORS, NOTE_SPEED } from '../config.js';
import { settings } from '../core/settings.js';
import { keyLabels } from './keyLabels.js';
import { accidentalSign } from '../game/notes.js';

const MAX_WIDTH = 560, GAP = 16;

export function createFlat(canvas) {
  const g = canvas.getContext('2d');
  const hits = [0, 1].map(() => LANE_COLORS.map(() => 0));
  let count = 1; // počet hmatníků
  const column = () => Math.min(canvas.clientWidth / count - (count - 1) * GAP, MAX_WIDTH);
  const left = i => canvas.clientWidth / 2 - (count * column() + (count - 1) * GAP) / 2 + i * (column() + GAP);

  return {
    hit(lane, perfect, still, player = 0) { hits[player][lane] = 1 },
    miss() {},
    ignite() {},
    poke: () => null,
    kindAt: () => null,
    strum() {},
    crowd() {},

    laneAt(clientX) {
      const r = canvas.getBoundingClientRect(), player = count > 1 && clientX - r.left > r.width / 2 ? 1 : 0;
      const lane = Math.floor((clientX - r.left - left(player)) / column() * LANE_COUNT);
      return player * LANE_COUNT + Math.max(0, Math.min(LANE_COUNT - 1, lane));
    },

    centerOf: player => left(player) + column() / 2,

    render(f) {
      count = f.players.length;
      const W = canvas.clientWidth, H = canvas.clientHeight, ratio = devicePixelRatio || 1;
      if (!W || !H) return;
      if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
        canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
      }
      const w = column(), lane = w / LANE_COUNT, y = H - 110, speed = NOTE_SPEED * settings.speed / 100;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.fillStyle = '#0d0807'; g.fillRect(0, 0, W, H);
      if (f.mode === 'menu') return;
      f.players.forEach(({ notes, press }, player) => {
        g.setTransform(ratio, 0, 0, ratio, left(player) * ratio, 0);
        const labels = keyLabels(player), lit = hits[player];
        g.fillStyle = '#3a1d10'; g.fillRect(0, 0, w, H);

        const direction = f.mode === 'record' ? -1 : 1, spacing = f.beat * speed;
        const travel = direction * f.time * speed;
        for (let i = Math.ceil((travel - 110) / spacing); y + travel - i * spacing > 0; i++) {
          g.fillStyle = i % 4 ? '#c9bfae40' : '#c9bfae90';
          g.fillRect(0, y + travel - i * spacing, w, i % 4 ? 2 : 3);
        }
        LANE_COLORS.forEach((color, i) => {
          const x = lane * (i + .5), glow = Math.max(press[i], lit[i]);
          lit[i] = Math.max(0, lit[i] - f.dt * 3);
          g.fillStyle = '#d9c9a8'; g.fillRect(x - 1, 0, 2, H);
          g.fillStyle = '#0c0a09'; g.beginPath(); g.arc(x, y, lane * .4, 0, 7); g.fill();
          g.strokeStyle = color; g.lineWidth = 4 + glow * 5; g.stroke();
          g.fillStyle = color; g.font = '700 20px "Barlow Condensed", sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(labels[i], x, y);
        });
        for (const n of notes) {
          const ny = y + direction * (f.time - n.at) * speed;
          if (direction > 0 ? ny < -20 : ny > y) break;
          if ((n.done && !n.missed) || ny > H + 20 || ny < -20) continue;
          g.fillStyle = n.missed ? '#5b5048' : LANE_COLORS[n.lane];
          g.beginPath(); g.ellipse(lane * (n.lane + .5), ny, lane * .34, lane * .2, 0, 0, 7); g.fill();
          g.strokeStyle = '#fff3d6'; g.lineWidth = 3; g.stroke();
          if (n.acc) { g.fillStyle = '#17100c'; g.font = '700 24px sans-serif'; g.fillText(accidentalSign(n.acc), lane * (n.lane + .5), ny) }
        }
      });
    },
  };
}
