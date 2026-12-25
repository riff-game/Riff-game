// Klub kolem hmatníku: pódium, aparáty, bicí, plachta, rampa se světly, publikum
import * as T from '../../../vendor/three/three.min.js';
import { LANE_COLORS } from '../../config.js';
import { LENGTH } from './neck.js';
import { createParticles } from './sparks.js';
import { cabTexture, headTexture, bannerTexture, crowdTexture, PEOPLE, CHEERING, glowTexture, flameTexture, canvasTexture, boltPath } from './textures.js';

const FLOOR = -1.6, BANNER_Y = 15;
const WARM = ['#ffb347', '#ff6a2b', '#ffd9a0', '#ff3b1c'];

const LAMP_Y = 17.8, LAMP_Z = -27.6, LAMPS = 24, LAMP_STEP = 5.2;
const TRUSS = 170; // přesahuje i širokoúhlé okno

// Membrána reproduktoru: [poloměr, výška, barva] od středu k okraji
const CONE = [[0, .1, '#6b6157'], [.13, .085, '#5d534a'], [.21, .03, '#3a322c'], [.24, .015, '#120e0c'], [.58, .15, '#4a3a2c'], [.6, .15, '#0c0a09'], [.66, .2, '#2b2623'], [.72, .16, '#0c0a09'], [.75, .1, '#0c0a09']];
function coneGeometry() {
  const geometry = new T.LatheGeometry(CONE.map(([r, y]) => new T.Vector2(r, y)), 28);
  const count = geometry.attributes.position.count, colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) new T.Color(CONE[i % CONE.length][2]).toArray(colors, i * 3);
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

// Odeznívající zákmit po kliknutí: age = s od kliknutí
const wobble = (age, speed, fade) => age < 0 || age > 3 ? 0 : Math.cos(age * speed) * Math.exp(-age * fade);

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
  const cabs3d = [], stacks = [];
  for (const [x, z, turn, cabs] of [[7.6, -21, -.2, 2], [12.2, -20, -.32, 2], [16.8, -18.4, -.46, 3], [21.4, -16, -.6, 2]]) for (const side of [-1, 1]) {
    const stack = new T.Group();
    stack.position.set(side * x, FLOOR, z); stack.rotation.y = side * turn;
    for (let i = 0; i < cabs; i++) {
      add(cabGeo, tolex, 0, 2 + i * 4.05, 0, stack);
      add(cabFace, cabFront, 0, 2 + i * 4.05, 1.01, stack);
      cabs3d.push({ stack, y: 2 + i * 4.05, hit: -9, part: cabs3d.length % 3 });
    }
    add(headGeo, tolex, 0, cabs * 4.05 + .74, 0, stack);
    add(headFace, headFront, 0, cabs * 4.05 + .74, .86, stack);
    stacks.push({ stack, x, side, turn: side * turn, cabs, hit: -9 }); group.add(stack);
  }
  // Membrány všech reprobedýnek najednou, každá čtveřice se hýbe zvlášť
  const HOLES = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => [x * .22 * 3.9, y * .22 * 3.9]);
  const cones = new T.InstancedMesh(coneGeometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: T.DoubleSide }), cabs3d.length * 4);
  cones.frustumCulled = false; group.add(cones);
  const probe = new T.Object3D(), shade = new T.Color();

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
    return { d, r, depth, y, hit: -9 };
  };
  const bassDrum = drum(1.55, 1.7, 0, 3.25, 1.1, Math.PI / 2, .13);
  const toms = [drum(.75, .8, -1, 5.1, .5, .35), drum(.75, .8, 1, 5.1, .5, .35), drum(1, 1.3, 3, 3.3, .6, .1), drum(.8, .5, -2.8, 3.8, .8, .15)];
  const logo = canvasTexture(256, 256, (g, w) => { g.fillStyle = '#17100c'; boltPath(g, w / 2, w / 2, 210); g.fill() });
  const badge = add(new T.PlaneGeometry(2.5, 2.5), new T.MeshBasicMaterial({ map: logo, transparent: true, color: '#777' }), 0, 3.25, 1.99, kit);
  const cymbals = [[-3.6, 6.4, .3, 1.3], [3.5, 6.7, .2, 1.4], [-4.3, 4.6, 1, .8], [1.9, 7.1, -.6, 1.1]].map(([x, y, z, r]) => {
    add(new T.CylinderGeometry(.045, .045, y - 1.6, 6), steel, x, (y + 1.6) / 2, z, kit);
    const c = add(new T.CylinderGeometry(.12, r, .16, 40, 1, true), brass, x, y, z, kit);
    c.rotation.x = .25;
    return { c, r, hit: -9 };
  });

  // Plachta s logem
  const banner = add(new T.PlaneGeometry(46, 23), new T.MeshStandardMaterial({ map: bannerTexture(), roughness: .95 }), 0, BANNER_Y, -60);
  add(new T.PlaneGeometry(170, 64), new T.MeshStandardMaterial({ color: '#120c0a', roughness: 1 }), 0, 18, -62);

  // Rampa a reflektory
  const bar = new T.CylinderGeometry(.1, .1, TRUSS, 6); bar.rotateZ(Math.PI / 2);
  const rung = new T.CylinderGeometry(.05, .05, 1.7, 5);
  for (const [y, z] of [[18.4, -27.4], [18.4, -28.6], [19.6, -28]]) add(bar, steel, 0, y, z);
  const RUNGS = Math.floor(TRUSS / 1.22), rungs = new T.InstancedMesh(rung, steel, RUNGS);
  rungs.frustumCulled = false; group.add(rungs);
  for (let i = 0; i < RUNGS; i++) {
    probe.position.set((i - (RUNGS - 1) / 2) * 1.22, 19, -27.7); probe.rotation.set(0, 0, i % 2 ? .75 : -.75); probe.updateMatrix();
    rungs.setMatrixAt(i, probe.matrix);
  }
  probe.rotation.set(0, 0, 0);

  const can = new T.CylinderGeometry(.42, .55, 1.3, 16, 1, true), bulb = new T.CircleGeometry(.46, 20);
  const cone = new T.CylinderGeometry(.45, 2.2, 23, 40, 1, true); cone.translate(0, -11.5, 0);
  const glow = glowTexture(), puddle = new T.PlaneGeometry(1, 1); puddle.rotateX(-Math.PI / 2);
  const light = (color, opacity) => ({ map: glow, color, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending });
  bulb.rotateX(Math.PI / 2);
  const beams = Array.from({ length: LAMPS }, (_, i) => {
    const x = (i - (LAMPS - 1) / 2) * LAMP_STEP, color = WARM[(i + 1) % 4];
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
    return { head, beam, lamp, halo, pool, color: new T.Color(color), base: new T.Color(color), tint: null, hit: -9, phase: i * 1.7, x };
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

  // Publikum pod pódiem: každý člověk se hýbe sám. Uprostřed (|x| < GAP) stojí jen v menu, ve hře tudy vede hmatník.
  const GAP = 3.5, HALF = 27, TALL = 5.5, WIDE = TALL / 2;
  const looks = crowdTexture(), planes = Array.from({ length: PEOPLE }, (_, i) => {
    const p = new T.PlaneGeometry(WIDE, TALL), uv = p.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / PEOPLE);
    return p;
  });
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const rows = [[-9.6, 1.05, '#4a2a1d'], [-7.2, .55, '#2b1710'], [-4.6, 0, '#150b08']].map(([z, y, color], n) => {
    const people = [];
    for (let x = -HALF + n * .4; x < HALF; x += 1.15 + random() * .5) people.push({
      x, y: y - 1.4 + random() * .5, z, size: .92 + random() * .16, flip: random() < .5 ? -1 : 1,
      look: Math.floor(random() * (PEOPLE - CHEERING)), party: random(), phase: random() * 6, hit: -9, high: 1, until: -9,
    });
    const material = new T.MeshBasicMaterial({ map: looks, transparent: true, depthWrite: false, color, side: T.DoubleSide });
    const meshes = planes.map(plane => {
      const m = new T.InstancedMesh(plane, material, people.length);
      m.frustumCulled = false; m.renderOrder = n; group.add(m); return m;
    });
    return { people, meshes };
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

  // Jiskry po kliknutí
  const sparks = createParticles(.42, () => FLOOR + .05); group.add(sparks.points);
  const laneColors = LANE_COLORS.map(c => new T.Color(c)), amber = new T.Color('#ffb347');

  // Na co jde v menu kliknout: kvádr v souřadnicích objektu space
  const boxes = () => [
    ...cabs3d.map(cab => ({ kind: 'cab', item: cab, space: cab.stack, min: [-2, cab.y - 2, -1], max: [2, cab.y + 2, 1.2] })),
    ...stacks.map(s => ({ kind: 'head', item: s, space: s.stack, min: [-2, s.cabs * 4.05, -.9], max: [2, s.cabs * 4.05 + 1.5, .9] })),
    ...[bassDrum, ...toms].map(d => ({ kind: d === bassDrum ? 'kick' : 'tom', item: d, space: d.d, min: [-d.r, -d.depth / 2 - .1, -d.r], max: [d.r, d.depth / 2 + .1, d.r] })),
    ...cymbals.map(c => ({ kind: 'cymbal', item: c, space: c.c, min: [-c.r, -.25, -c.r], max: [c.r, .25, c.r] })),
    ...beams.map(b => ({ kind: 'lamp', item: b, space: group, min: [b.x - .9, LAMP_Y - 1, LAMP_Z - .9], max: [b.x + .9, LAMP_Y + 1, LAMP_Z + .9] })),
    { kind: 'banner', item: null, space: banner, min: [-23, -11.5, -.1], max: [23, 11.5, .1] },
    { kind: 'floor', item: null, space: group, min: [-45, FLOOR - .2, -61], max: [45, FLOOR, -12] },
    { kind: 'floor', item: null, space: group, min: [-85, -14, -62.2], max: [85, 50, -62] },
    ...rows.flatMap(row => row.people.map(p => ({ kind: 'person', item: p, space: group, min: [p.x - .5, p.y - 3, p.z - .02], max: [p.x + .5, p.y - .05, p.z + .02] }))),
  ];
  const near = new T.Vector3(), far = new T.Vector3();
  function pick(from, to) {
    group.updateMatrixWorld();
    let best = null, at = 1;
    for (const box of boxes()) {
      box.space.worldToLocal(near.copy(from)); box.space.worldToLocal(far.copy(to));
      let enter = 0, leave = 1;
      ['x', 'y', 'z'].forEach((axis, i) => {
        const d = far[axis] - near[axis] || 1e-9, a = (box.min[i] - near[axis]) / d, b = (box.max[i] - near[axis]) / d;
        enter = Math.max(enter, Math.min(a, b)); leave = Math.min(leave, Math.max(a, b));
      });
      if (enter < leave && enter < at) { at = enter; best = box }
    }
    return best && { ...best, point: from.clone().lerp(to, at) };
  }

  let fire = 0, clock = 0, party = 0, gloom = 0;
  const jump = (p, delay, high, stay) => { p.hit = clock + delay; p.high = high; p.until = clock + delay + stay };
  const everyone = action => rows.forEach(row => row.people.forEach(action));
  const REACTIONS = {
    cab: (cab, { x, y, z }) => { cab.hit = clock; stacks.find(s => s.stack === cab.stack).hit = clock; sparks.burst(x, y, z + .4, amber, 22, 1.5); return ['kick', 'string-' + (cab.part + 1)] },
    head: (s, { x, y, z }) => { s.hit = clock; cabs3d.forEach(c => { if (c.stack === s.stack) c.hit = clock }); sparks.burst(x, y, z + .4, amber, 34, 1.9); return ['kick', 'string-1', 'string-4'] },
    kick: d => { d.hit = clock; return ['kick'] },
    tom: d => { d.hit = clock; return [d === toms[3] ? 'snare' : d === toms[2] ? 'tom-low' : 'tom-high'] },
    cymbal: (c, { x, y, z }) => { c.hit = clock; sparks.burst(x, y, z, amber, 14, 1.2); return ['crash'] },
    lamp: b => { b.hit = clock; b.tint = laneColors[(laneColors.indexOf(b.tint) + 1) % laneColors.length]; return ['button-toggle'] },
    // Kliknutý vyskočí a strhne sousedy
    person: p => {
      everyone(o => { const d = Math.hypot(o.x - p.x, (o.z - p.z) * .6); if (d < 3.6) jump(o, d * .09, o === p ? 1 : .55 - d * .1, 1.6 - d * .2) });
      return ['cheer-3'];
    },
    banner: () => { fire = 1; beams.forEach((b, i) => { b.hit = clock + i * .03 }); toms.forEach((d, i) => { d.hit = clock + i * .05 }); everyone(o => jump(o, random() * .4, .6 + random() * .4, 2)); return ['kick', 'crash', 'cheer-2'] },
    floor: (_, { x, y, z }) => { sparks.burst(x, y + .1, Math.max(z, -40), amber, 18, 1.6); return ['tom-low'] },
  };

  return {
    group,
    // Kliknutí do scény (úsečka od kamery): vrací zvuky, které k tomu patří
    poke(from, to) {
      const found = pick(from, to);
      return found ? REACTIONS[found.kind](found.item, found.point) : null;
    },
    kindAt: (from, to) => pick(from, to)?.kind ?? null,
    // Struna v menu rozsvítí dva reflektory svou barvou
    strum(lane) {
      const first = LAMPS / 2 - 4 + lane * 2;
      for (const b of [beams[first], beams[first + 1]]) { b.hit = clock; b.flash = laneColors[lane] }
      cabs3d.forEach(c => { if (c.part === lane % 3) c.hit = clock });
    },
    // Reakce publika ve hře: jásot síly 0–1, nebo zklamání
    cheer(power) { party = Math.max(party, power); gloom = 0; everyone(o => { if (random() < .35 + power * .65) jump(o, random() * .5, .35 + random() * power * .8, 1 + power * 2) }) },
    boo() { gloom = 1; party = 0; everyone(o => { o.until = -9 }) },
    // Plameny při dosažení nejvyššího násobiče
    ignite() { fire = 1 },
    // wholeCrowd: publikum i uprostřed, kde ve hře vede hmatník
    // aside: o kolik ustoupí do stran aparáty, publikum a plameny, aby se vešly dva hmatníky
    // energy 0–1 podle násobiče, kick a bass 0–1 z hudby, still: omezený pohyb
    update(seconds, dt, energy, kick, bass, still, wholeCrowd, aside = 0) {
      const t = still ? 0 : seconds, motion = still ? 0 : 1;
      clock += dt; kick *= motion; bass *= motion;
      const age = o => clock - o.hit;
      for (const b of beams) {
        const spread = .5 + energy * .35, flare = Math.exp(-Math.max(0, age(b)) * 2.4) * (age(b) >= 0 ? 1 : 0);
        b.head.rotation.z = Math.sin(t * (.35 + energy * .5) + b.phase) * .28 * spread - b.x * .012 + wobble(age(b), 9, 2.2) * .22 * motion;
        b.head.rotation.x = -.06 + Math.sin(t * .5 + b.phase * 2.1) * .1;
        const power = .3 + energy * .3 + kick * (.14 + energy * .25) + flare * .7;
        if (flare < .04) b.flash = null;
        b.color.copy(b.tint ?? b.base); if (b.flash) b.color.lerp(b.flash, Math.min(1, flare * 2));
        b.beam.material.uniforms.color.value.copy(b.color); b.halo.material.color.copy(b.color); b.pool.material.color.copy(b.color);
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
      kitLight.intensity = 60 + kick * 60;
      front.intensity = 34 + energy * 10;

      // Aparáty: membrány jdou s basy, celá věž nadskočí s kopákem
      for (const s of stacks) {
        const hop = wobble(age(s), 16, 5) * motion;
        s.stack.position.set(s.side * (s.x + aside), FLOOR + kick * .07 + Math.abs(hop) * .3, s.stack.position.z);
        s.stack.rotation.set(0, s.turn, hop * .045); s.stack.updateMatrix();
      }
      cabs3d.forEach((cab, c) => {
        const push = Math.max(-.6, bass * .75 + kick * .35 + wobble(age(cab), 34, 5) * 1.3 * motion), lit = Math.max(bass * .5, Math.exp(-Math.max(0, age(cab)) * 4));
        HOLES.forEach(([x, y], k) => {
          probe.position.set(x, cab.y + y, 1.03 + push * .2).applyMatrix4(cab.stack.matrix);
          probe.quaternion.copy(cab.stack.quaternion); probe.scale.set(1 + push * .05, 1 + push * .05, 1 + push * .5); probe.updateMatrix();
          cones.setMatrixAt(c * 4 + k, probe.matrix); cones.setColorAt(c * 4 + k, shade.setScalar(1.15 + lit * 1.6));
        });
      });
      probe.quaternion.identity(); cones.instanceMatrix.needsUpdate = cones.instanceColor.needsUpdate = true;

      // Bicí: kopák se nafoukne a poskočí s každým úderem
      const thump = Math.max(kick, wobble(age(bassDrum), 26, 6) * 1.6 * motion);
      bassDrum.d.scale.set(1 + thump * .05, 1 + thump * .12, 1 + thump * .05);
      badge.position.z = 1.99 + thump * .2; badge.scale.setScalar(1 + thump * .13); badge.material.color.setScalar(.47 + Math.max(0, thump) * .7);
      kit.position.y = FLOOR + Math.max(0, thump) * .05;
      toms.forEach((d, i) => { const w = wobble(age(d), 30, 6) * motion; d.d.scale.y = 1 + w * .22; d.d.position.y = d.y + kick * .05 * (i % 2 ? 1 : .6) + w * .12 });
      cymbals.forEach(({ c, ...o }, i) => { const w = wobble(age(o), 11, 1.6) * motion; c.rotation.z = Math.sin(t * 9 + i) * .07 * kick + w * .5; c.rotation.x = .25 + w * .3 });
      banner.position.y = BANNER_Y + Math.sin(t * .6) * .08;
      smoke.forEach((s, i) => { s.position.x = ((i * 7 + t * (.5 + i % 3 * .25) + 31) % 62) - 31 });

      // Publikum: do rytmu pohupuje, při jásotu skáče s rukama nahoře, při zklamání se skrčí
      party = Math.max(0, party - dt / 3.5); gloom = Math.max(0, gloom - dt / 5);
      const eager = .08 + energy * .3 + party * .5 - gloom, bounce = (.1 + energy * .3) * (1 - gloom * .8);
      rows.forEach(({ people, meshes }, n) => {
        const used = meshes.map(() => 0);
        for (const p of people) {
          if (!wholeCrowd && Math.abs(p.x) < GAP) continue;
          const since = age(p), leap = since > 0 && since < .7 ? Math.sin(since / .7 * Math.PI) * p.high : 0;
          const look = clock < p.until && since > 0 || p.party < eager ? PEOPLE - 1 - Math.floor(p.phase * 7) % CHEERING : gloom > .2 ? p.look & ~1 : p.look;
          probe.position.set(p.x + (wholeCrowd ? 0 : Math.sign(p.x) * aside), p.y + kick * bounce * (.5 + p.party) + Math.sin(t * 1.4 + p.phase) * .05 + leap * 1.1 * motion - gloom * .3, p.z);
          probe.rotation.set(0, 0, Math.sin(t * 1.1 + p.phase * 2) * .025); probe.scale.set(p.size * p.flip, p.size, 1); probe.updateMatrix();
          meshes[look].setMatrixAt(used[look]++, probe.matrix);
        }
        meshes.forEach((m, i) => { m.count = used[i]; m.instanceMatrix.needsUpdate = true });
      });
      probe.rotation.set(0, 0, 0); probe.scale.set(1, 1, 1);
      sparks.update(dt);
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
