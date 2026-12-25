// Klub kolem hmatníku: pódium, aparáty, bicí, plachta, rampa se světly, publikum
import * as T from '../../../vendor/three/three.min.js';
import { LENGTH } from './neck.js';
import { cabTexture, headTexture, bannerTexture, crowdTexture, glowTexture, flameTexture, canvasTexture, boltPath } from './textures.js';

const FLOOR = -1.6, BANNER_Y = 15;
const WARM = ['#ffb347', '#ff6a2b', '#ffd9a0', '#ff3b1c'];

const LAMP_Y = 17.8, LAMP_Z = -27.6;

// Kužel světla: u lampy nejjasnější, těsně nad podlahou se rozplyne do kaluže
const beamMaterial = color => new T.ShaderMaterial({
  uniforms: { color: { value: new T.Color(color) }, power: { value: .3 } },
  transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; varying float vY; void main() { vUv = uv; vY = (modelMatrix * vec4(position, 1.)).y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 color; uniform float power; varying vec2 vUv; varying vec3 vN, vV; varying float vY; void main() { float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float fall = (.3 + .7 * pow(vUv.y, 3.)) * smoothstep(${FLOOR.toFixed(2)}, ${(FLOOR + 6).toFixed(2)}, vY); gl_FragColor = vec4(color * edge * fall * power, 1.); }`,
});

export function createVenue(texture) {
  const group = new T.Group();
  const add = (geometry, material, x, y, z, parent = group) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const tolex = new T.MeshStandardMaterial({ color: '#15110f', roughness: .85 });
  const steel = new T.MeshStandardMaterial({ color: '#8a857c', roughness: .4, metalness: 1 });
  const brass = new T.MeshStandardMaterial({ color: '#d9a441', roughness: .28, metalness: 1, side: T.DoubleSide });

  // Podlaha a hrana pódia
  const planks = texture('planks.webp');
  planks.wrapS = planks.wrapT = T.RepeatWrapping; planks.repeat.set(9, 7);
  const floor = add(new T.PlaneGeometry(90, 60), new T.MeshStandardMaterial({ map: planks, roughness: .55, color: '#c9b59b' }), 0, FLOOR, -42);
  floor.rotation.x = -Math.PI / 2;
  add(new T.BoxGeometry(90, 3, .4), tolex, 0, FLOOR - 1.5, -12);

  // Aparáty
  const cabFront = new T.MeshStandardMaterial({ map: cabTexture(), roughness: .9 });
  const headFront = new T.MeshStandardMaterial({ map: headTexture(), roughness: .6, emissive: '#ffffff', emissiveMap: headTexture(), emissiveIntensity: .12 });
  const cabGeo = new T.BoxGeometry(4, 4, 2), cabFace = new T.PlaneGeometry(3.9, 3.9);
  const headGeo = new T.BoxGeometry(4, 1.45, 1.7), headFace = new T.PlaneGeometry(3.9, 1.37);
  const cones = [], stacks = [];
  for (const [x, z, turn, cabs] of [[7.6, -21, -.2, 2], [12.2, -20, -.32, 2], [16.8, -18.4, -.46, 3], [21.4, -16, -.6, 2]]) for (const side of [-1, 1]) {
    const stack = new T.Group();
    stack.position.set(side * x, FLOOR, z); stack.rotation.y = side * turn;
    for (let i = 0; i < cabs; i++) {
      add(cabGeo, tolex, 0, 2 + i * 4.05, 0, stack);
      cones.push(add(cabFace, cabFront, 0, 2 + i * 4.05, 1.01, stack));
    }
    add(headGeo, tolex, 0, cabs * 4.05 + .74, 0, stack);
    add(headFace, headFront, 0, cabs * 4.05 + .74, .86, stack);
    stacks.push({ stack, x, side }); group.add(stack);
  }

  // Bicí na stupínku. Celé stojí za koncem hmatníku, jinak by kopák zakryl přijíždějící noty.
  const kit = new T.Group();
  kit.position.set(0, FLOOR, -LENGTH - 8); kit.scale.setScalar(1.45); group.add(kit);
  add(new T.BoxGeometry(12, 1.6, 7), tolex, 0, .8, 0, kit);
  const shell = new T.MeshStandardMaterial({ color: '#a3200f', roughness: .3, metalness: .25 });
  const skin = new T.MeshStandardMaterial({ color: '#b3a586', roughness: .8 });
  const drum = (r, depth, x, y, z, tilt, rim = .06) => {
    const d = new T.Group(); d.position.set(x, y, z); d.rotation.x = tilt;
    add(new T.CylinderGeometry(r, r, depth, 36), shell, 0, 0, 0, d);
    add(new T.CylinderGeometry(r * .97, r * .97, depth + .04, 36), skin, 0, 0, 0, d);
    for (const e of [-1, 1]) { const hoop = add(new T.TorusGeometry(r, rim, 10, 40), steel, 0, e * depth / 2, 0, d); hoop.rotation.x = Math.PI / 2 }
    kit.add(d);
  };
  drum(1.55, 1.7, 0, 3.25, 1.1, Math.PI / 2, .13);
  drum(.75, .8, -1, 5.1, .5, .35); drum(.75, .8, 1, 5.1, .5, .35);
  drum(1, 1.3, 3, 3.3, .6, .1); drum(.8, .5, -2.8, 3.8, .8, .15);
  const logo = canvasTexture(256, 256, (g, w) => { g.fillStyle = '#17100c'; boltPath(g, w / 2, w / 2, 210); g.fill() });
  add(new T.PlaneGeometry(2.5, 2.5), new T.MeshBasicMaterial({ map: logo, transparent: true, color: '#777' }), 0, 3.25, 1.99, kit);
  const cymbals = [[-3.6, 6.4, .3, 1.3], [3.5, 6.7, .2, 1.4], [-4.3, 4.6, 1, .8], [1.9, 7.1, -.6, 1.1]].map(([x, y, z, r]) => {
    add(new T.CylinderGeometry(.045, .045, y - 1.6, 6), steel, x, (y + 1.6) / 2, z, kit);
    const c = add(new T.CylinderGeometry(.12, r, .16, 40, 1, true), brass, x, y, z, kit);
    c.rotation.x = .25;
    return c;
  });

  // Plachta s logem
  const banner = add(new T.PlaneGeometry(46, 23), new T.MeshStandardMaterial({ map: bannerTexture(), roughness: .95 }), 0, BANNER_Y, -60);
  add(new T.PlaneGeometry(170, 64), new T.MeshStandardMaterial({ color: '#120c0a', roughness: 1 }), 0, 18, -62);

  // Rampa a reflektory
  const bar = new T.CylinderGeometry(.1, .1, 56, 6); bar.rotateZ(Math.PI / 2);
  const rung = new T.CylinderGeometry(.05, .05, 1.7, 5);
  for (const [y, z] of [[18.4, -27.4], [18.4, -28.6], [19.6, -28]]) add(bar, steel, 0, y, z);
  for (let i = 0; i < 46; i++) { const r = add(rung, steel, -27.6 + i * 1.22, 19, -27.7); r.rotation.z = i % 2 ? .75 : -.75 }

  const can = new T.CylinderGeometry(.42, .55, 1.3, 16, 1, true), bulb = new T.CircleGeometry(.46, 20);
  const cone = new T.CylinderGeometry(.45, 2.2, 23, 40, 1, true); cone.translate(0, -11.5, 0);
  const glow = glowTexture(), puddle = new T.PlaneGeometry(1, 1); puddle.rotateX(-Math.PI / 2);
  const light = (color, opacity) => ({ map: glow, color, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending });
  bulb.rotateX(Math.PI / 2);
  const beams = Array.from({ length: 10 }, (_, i) => {
    const x = (i - 4.5) * 5.2, color = WARM[i % 4];
    const head = new T.Group(); head.position.set(x, LAMP_Y, LAMP_Z);
    add(can, tolex, 0, .2, 0, head);
    const lamp = add(bulb, new T.MeshBasicMaterial({ color, side: T.DoubleSide }), 0, -.35, 0, head);
    const beam = add(cone, beamMaterial(color), 0, -.3, 0, head);
    // Před publikem: jeho průhledné obrázky by jinak kužel uřízly
    beam.renderOrder = -1;
    const halo = new T.Sprite(new T.SpriteMaterial(light(color, .5)));
    halo.position.y = -.5; halo.renderOrder = -1; head.add(halo);
    const pool = add(puddle, new T.MeshBasicMaterial(light(color, .5)), x, FLOOR + .03, LAMP_Z);
    pool.renderOrder = -1;
    group.add(head);
    return { head, beam, lamp, halo, pool, color: new T.Color(color), phase: i * 1.7, x };
  });

  // Kouř
  const smokeMap = glow;
  const smoke = Array.from({ length: 9 }, (_, i) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: smokeMap, color: i % 3 ? '#7a3a1c' : '#54402f', transparent: true, opacity: .16, depthWrite: false, blending: T.AdditiveBlending }));
    s.scale.set(26, 11, 1); s.position.set((i - 4) * 7, FLOOR + 1 + i % 3, -15 - (i * 5) % 17);
    group.add(s); return s;
  });

  // Pyrotechnika po stranách
  const fireMap = flameTexture();
  const PYRO_X = [-6, 6, -15, 15];
  const pyro = PYRO_X.map(x => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: fireMap, color: '#ff8a2e', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    s.center.set(.5, 0); s.position.set(x, FLOOR, -14); group.add(s); return s;
  });

  // Publikum pod pódiem
  // Prostřední díl řady je vidět jen v menu, ve hře tudy vede hmatník
  const ROW = 48, GAP = 3.5, TILE = 22;
  const crowd = [[-9.6, 1.05, 1], [-7.2, .55, 2], [-4.6, 0, 3]].map(([z, y, seed]) => {
    const row = new T.Group();
    row.position.set(0, y - 1.4, z); row.userData.y = y - 1.4; group.add(row);
    const material = map => new T.MeshBasicMaterial({ map, transparent: true, color: ['#2a1710', '#180d09', '#0b0605'][seed - 1] });
    const image = crowdTexture(seed);
    const pieces = [[-ROW / 2, -GAP], [-GAP, GAP], [GAP, ROW / 2]].map(([from, to]) => {
      const map = image.clone();
      map.wrapS = T.RepeatWrapping; map.repeat.x = (to - from) / TILE; map.offset.x = (from + seed * 5) / TILE;
      return add(new T.PlaneGeometry(to - from, 5.4), material(map), (from + to) / 2, 0, 0, row);
    });
    row.userData.pieces = pieces;
    return row;
  });
  const pit = add(new T.PlaneGeometry(90, 30), new T.MeshBasicMaterial({ color: '#070403', fog: false }), 0, -4, 3);
  pit.rotation.x = -Math.PI / 2;

  // Světla scény
  group.add(new T.HemisphereLight('#ffcf9a', '#1a0f0a', .35));
  const spot = (color, power, x, y, z, tx, ty, tz, angle) => {
    const l = new T.SpotLight(color, power, 0, angle, .7, 1.1);
    l.position.set(x, y, z); l.target.position.set(tx, ty, tz); group.add(l, l.target); return l;
  };
  const front = spot('#ffd9a8', 60, 0, 15, 14, 0, 0, -14, .6);
  const washes = [spot('#ff7a2e', 520, -18, 15, -6, -11, 2, -23, .75), spot('#ff7a2e', 520, 18, 15, -6, 11, 2, -23, .75)];
  const back = spot('#ffb562', 160, 0, 24, -44, 0, 12, -60, 1.1);

  const kitLight = spot('#ffdcae', 90, 0, 16, -30, 0, 3, -LENGTH - 7, .5);

  let fire = 0;
  return {
    group,
    // Plameny při dosažení nejvyššího násobiče
    ignite() { fire = 1 },
    // wholeCrowd: publikum i uprostřed, kde ve hře vede hmatník
    // aside: o kolik ustoupí do stran aparáty, publikum a plameny, aby se vešly dva hmatníky
    // energy 0–1 podle násobiče, pulse 0–1 na dobu, still: omezený pohyb
    update(seconds, dt, energy, pulse, still, wholeCrowd, aside = 0) {
      const t = still ? 0 : seconds;
      const kick = still ? 0 : pulse;
      for (const b of beams) {
        const spread = .5 + energy * .35;
        b.head.rotation.z = Math.sin(t * (.35 + energy * .5) + b.phase) * .28 * spread - b.x * .012;
        b.head.rotation.x = -.06 + Math.sin(t * .5 + b.phase * 2.1) * .1;
        const power = .3 + energy * .3 + kick * (.1 + energy * .25);
        b.beam.material.uniforms.power.value = power;
        b.lamp.material.color.copy(b.color).multiplyScalar(1 + power * 5);
        b.halo.material.opacity = Math.min(1, power * 1.3); b.halo.scale.setScalar(3 + power * 2.5);
        // Kaluž leží tam, kam lampa míří
        const { x: rx, z: rz } = b.head.rotation, reach = (LAMP_Y - FLOOR) / (Math.cos(rx) * Math.cos(rz));
        b.pool.position.x = b.x + reach * Math.sin(rz); b.pool.position.z = LAMP_Z - reach * Math.cos(rz) * Math.sin(rx);
        b.pool.scale.set(9, 1, 11); b.pool.material.opacity = Math.min(1, power * 1.6);
      }
      washes.forEach((l, i) => { l.intensity = 80 + energy * 90 + kick * 55 * (i ? 1 : .8) });
      back.intensity = 70 + energy * 70 + kick * 40;
      kitLight.intensity = 60 + kick * 40;
      front.intensity = 34 + energy * 10;
      cones.forEach(c => { c.position.z = 1.01 + kick * .05 });
      cymbals.forEach((c, i) => { c.rotation.z = Math.sin(t * 9 + i) * .05 * kick });
      banner.position.y = BANNER_Y + Math.sin(t * .6) * .08;
      smoke.forEach((s, i) => { s.position.x = ((i * 7 + t * (.5 + i % 3 * .25) + 31) % 62) - 31 });
      for (const { stack, x, side } of stacks) stack.position.x = side * (x + aside);
      crowd.forEach((m, i) => {
        const [left, middle, right] = m.userData.pieces, x = (GAP + ROW / 2) / 2 + aside;
        middle.visible = wholeCrowd;
        left.position.x = -x; right.position.x = x;
        m.position.y = m.userData.y + kick * (.1 + energy * .28) * (i % 2 ? 1 : .7) + Math.sin(t * 1.4 + i * 2) * .05;
      });
      fire = Math.max(0, fire - dt / 1.6);
      pyro.forEach((s, i) => {
        s.position.x = PYRO_X[i] + Math.sign(PYRO_X[i]) * aside;
        const f = still ? 0 : fire;
        s.material.opacity = Math.min(1, f * 1.8);
        s.scale.set(3.2 + Math.sin(t * 31 + i) * .5, 11 * Math.sqrt(f) + Math.sin(t * 24 + i * 2) * .8 * f, 1);
      });
    },
  };
}
