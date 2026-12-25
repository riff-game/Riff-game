// Efekty zásahu: jiskry, plamen a záře nad tlačítkem
import * as T from '../../../vendor/three/three.min.js';
import { LANE_COLORS } from '../../config.js';
import { glowTexture, flameTexture } from './textures.js';
import { laneX } from './neck.js';

const MAX = 420, GRAVITY = 13;

export function createSparks() {
  const group = new T.Group();
  const colors = LANE_COLORS.map(c => new T.Color(c));
  const white = new T.Color('#fff2cf');
  const glow = glowTexture(), flame = flameTexture();

  const position = new Float32Array(MAX * 3).fill(-99), color = new Float32Array(MAX * 3);
  const parts = Array.from({ length: MAX }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, c: white }));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.BufferAttribute(color, 3));
  const points = new T.Points(geometry, new T.PointsMaterial({ size: .16, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  points.frustumCulled = false; group.add(points);
  let next = 0;

  const sprite = (map, tint, cy) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map, color: tint, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    s.center.set(.5, cy); group.add(s); return s;
  };
  const lanes = colors.map((c, i) => {
    const l = { life: 0, power: 1, flame: sprite(flame, c, .04), core: sprite(flame, '#fff0c8', .04), glow: sprite(glow, c, .5) };
    for (const s of [l.flame, l.core, l.glow]) s.position.set(laneX(i), .2, .05);
    return l;
  });

  return {
    group,
    hit(lane, perfect, still) {
      lanes[lane].life = 1; lanes[lane].power = perfect ? 1 : .6;
      if (still) return;
      for (let n = perfect ? 26 : 10; n--;) {
        const p = parts[next], i = next * 3, angle = Math.random() * Math.PI * 2, out = .6 + Math.random() * 2.4;
        next = (next + 1) % MAX;
        p.life = p.max = .35 + Math.random() * .5;
        p.vx = Math.cos(angle) * out; p.vz = Math.sin(angle) * out; p.vy = 3 + Math.random() * 5;
        p.c = Math.random() < .45 ? white : colors[lane];
        position[i] = laneX(lane) + Math.cos(angle) * .25; position[i + 1] = .25; position[i + 2] = Math.sin(angle) * .25;
      }
    },
    update(dt) {
      for (let k = 0; k < MAX; k++) {
        const p = parts[k], i = k * 3;
        if (p.life <= 0) continue;
        p.life -= dt; p.vy -= GRAVITY * dt;
        position[i] += p.vx * dt; position[i + 1] += p.vy * dt; position[i + 2] += p.vz * dt;
        if (position[i + 1] < .06 && Math.abs(position[i]) < 2.8) { position[i + 1] = .06; p.vy *= -.4 }
        const a = Math.max(0, p.life / p.max) * 2.4;
        color[i] = p.c.r * a; color[i + 1] = p.c.g * a; color[i + 2] = p.c.b * a;
        if (p.life <= 0) position[i + 1] = -99;
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
      for (const l of lanes) {
        l.life = Math.max(0, l.life - dt / .32);
        const f = l.life, grow = 1 - f;
        l.flame.material.opacity = f * .85 * l.power; l.flame.scale.set(1 + grow * .3, (1.1 + grow * 1.2) * l.power, 1);
        l.core.material.opacity = f * f * l.power; l.core.scale.set(.55, (.7 + grow * .7) * l.power, 1);
        l.glow.material.opacity = f * .8 * l.power; l.glow.scale.setScalar(1.6 + grow * 1.6);
      }
    },
    ring: () => lanes.map(l => l.life),
  };
}
