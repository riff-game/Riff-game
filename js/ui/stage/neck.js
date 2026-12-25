// Hmatník: dřevo, pražce, struny, tlačítka strun a noty
import * as T from '../../../vendor/three/three.min.js';
import { LANE_COUNT, LANE_COLORS } from '../../config.js';
import { accidentalSign } from '../../game/notes.js';
import { letterTexture, signTexture } from './textures.js';

export const LANE_WIDTH = 1;
export const LENGTH = 40;        // od linie zásahu po konec hmatníku
const BEHIND = 8;                // kus hmatníku mezi linií zásahu a hráčem
const MAX_GEMS = 128, MAX_FRETS = 72;
const WIDTH = LANE_COUNT * LANE_WIDTH + .5;

export const laneX = lane => (lane - (LANE_COUNT - 1) / 2) * LANE_WIDTH;

const chrome = (color = '#d8d2c8', roughness = .22) =>
  new T.MeshStandardMaterial({ color, metalness: 1, roughness });

export function createNeck(texture) {
  const group = new T.Group();
  const add = (geometry, material, x, y, z) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z); group.add(m); return m;
  };
  const mid = (BEHIND - LENGTH) / 2, total = LENGTH + BEHIND;

  // Dřevo
  const wood = texture('rosewood.webp');
  wood.wrapS = wood.wrapT = T.RepeatWrapping;
  wood.repeat.set(1, total / WIDTH);
  const board = new T.MeshStandardMaterial({ map: wood, color: '#a88a76', roughness: .5, metalness: 0, envMapIntensity: .5 });
  add(new T.BoxGeometry(WIDTH, .4, total), board, 0, -.2, mid);

  // Lem a kovové lišty po stranách
  const cream = new T.MeshStandardMaterial({ color: '#e6d3a5', roughness: .5 });
  for (const side of [-1, 1]) {
    add(new T.BoxGeometry(.09, .42, total), cream, side * (WIDTH / 2 + .045), -.2, mid);
    const rail = add(new T.CylinderGeometry(.09, .09, total, 10), chrome('#b9b2a6', .25), side * (WIDTH / 2 + .17), -.03, mid);
    rail.rotation.x = Math.PI / 2;
  }

  // Struny: basové vlevo jsou silnější
  const strings = LANE_COLORS.map((_, i) => {
    const r = .036 - i * .0045;
    const m = add(new T.CylinderGeometry(r, r, total, 6), chrome(i < 3 ? '#c9a468' : '#e4e2dc', .3), laneX(i), .07, mid);
    m.rotation.x = Math.PI / 2;
    return m;
  });

  // Pražce a perleťové tečky
  const fretGeo = new T.CylinderGeometry(.045, .045, WIDTH, 8);
  fretGeo.rotateZ(Math.PI / 2);
  const frets = new T.InstancedMesh(fretGeo, chrome('#cfc8ba', .3), MAX_FRETS);
  const dotGeo = new T.CircleGeometry(.13, 20);
  dotGeo.rotateX(-Math.PI / 2);
  const dots = new T.InstancedMesh(dotGeo, new T.MeshStandardMaterial({ color: '#f4ead2', roughness: .25, metalness: .1 }), MAX_FRETS);
  frets.frustumCulled = dots.frustumCulled = false;
  group.add(frets, dots);

  // Tlačítka v místě zásahu
  const cup = new T.CylinderGeometry(.47, .5, .14, 36), ring = new T.TorusGeometry(.43, .055, 12, 40), cap = new T.CylinderGeometry(.31, .35, .2, 32);
  ring.rotateX(Math.PI / 2);
  const black = new T.MeshStandardMaterial({ color: '#0c0a09', roughness: .45, metalness: .3 });
  const buttons = LANE_COLORS.map((color, i) => {
    const x = laneX(i);
    add(cup, black, x, .07, 0);
    add(ring, chrome('#efe9dd', .12), x, .15, 0);
    const material = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .12, roughness: .35 });
    const top = add(cap, material, x, .2, 0);
    const label = new T.Mesh(new T.PlaneGeometry(.5, .5), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    label.rotation.x = -Math.PI / 2; label.position.y = .105;
    top.add(label);
    return { top, material, label, letter: null };
  });

  // Noty: černá patka, kovový prstenec, barevná čočka
  const parts = [
    [new T.CylinderGeometry(.4, .43, .1, 28), black, .09],
    [new T.TorusGeometry(.335, .05, 10, 32).rotateX(Math.PI / 2), chrome('#fff8ea', .15), .15],
    [new T.LatheGeometry([[.3, 0], [.29, .07], [.23, .13], [.12, .165], [0, .175]].map(p => new T.Vector2(...p)), 28), gemMaterial(), .13],
  ].map(([geometry, material, y]) => {
    const mesh = new T.InstancedMesh(geometry, material, MAX_GEMS);
    mesh.frustumCulled = false; mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    return { mesh, y };
  });
  const colors = LANE_COLORS.map(c => new T.Color(c));
  const lens = parts[2].mesh;

  // Křížky a béčka stojí na notě mírně nakloněné k hráči
  const signs = new Map([1, -1].map(acc => {
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(.62, .62).rotateX(-.9),
      new T.MeshBasicMaterial({ map: signTexture(accidentalSign(acc)), transparent: true, depthWrite: false }), MAX_GEMS);
    mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    return [acc, mesh];
  }));
  const dummy = new T.Object3D();
  let count = 0;

  return {
    group,

    beginGems() { count = 0; for (const mesh of signs.values()) mesh.count = 0 },
    // missed: nota proletěla, padá z hmatníku a zhasíná
    gem(lane, z, missed = false, acc = 0) {
      if (count >= MAX_GEMS || z < -LENGTH) return;
      const appear = Math.min(1, (z + LENGTH) / 5);
      for (const { mesh, y } of parts) {
        dummy.position.set(laneX(lane), y, z);
        dummy.scale.setScalar(.3 + .7 * appear);
        dummy.updateMatrix();
        mesh.setMatrixAt(count, dummy.matrix);
      }
      const sign = !missed && signs.get(acc);
      if (sign) {
        dummy.position.y = .46; dummy.updateMatrix();
        sign.setMatrixAt(sign.count++, dummy.matrix);
        sign.instanceMatrix.needsUpdate = true;
      }
      lens.setColorAt(count, missed ? new T.Color('#3a332d') : colors[lane]);
      count++;
    },
    endGems() {
      for (const { mesh } of parts) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true }
      if (lens.instanceColor) lens.instanceColor.needsUpdate = true;
    },

    setLetters(letters) {
      buttons.forEach((b, i) => {
        if (b.letter === letters[i]) return;
        b.letter = letters[i];
        b.label.material.map?.dispose();
        b.label.material.map = letterTexture(b.letter);
        b.label.material.needsUpdate = true;
      });
    },

    // travel: ujetá dráha hmatníku, spacing: rozestup pražců, každý čtvrtý (takt) je silnější
    scroll(travel, spacing) {
      wood.offset.y = travel / WIDTH % 1;
      let f = 0, d = 0;
      for (let i = Math.ceil((travel - BEHIND) / spacing); f < MAX_FRETS; i++) {
        const z = travel - i * spacing;
        if (z < -LENGTH) break;
        const bar = ((i % 4) + 4) % 4 === 0;
        dummy.position.set(0, .02, z); dummy.scale.set(1, bar ? 1.7 : 1, bar ? 1.7 : 1); dummy.updateMatrix();
        frets.setMatrixAt(f++, dummy.matrix);
        if (bar) for (const x of [-.5, .5]) {
          dummy.position.set(x, .012, z - spacing / 2); dummy.scale.setScalar(1); dummy.updateMatrix();
          if (d < MAX_FRETS) dots.setMatrixAt(d++, dummy.matrix);
        }
      }
      frets.count = f; dots.count = d;
      frets.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = true;
    },

    // press a ring: 0–1, jak čerstvý je stisk a zásah dané struny
    animate(now, press, ring) {
      buttons.forEach(({ top, material }, i) => {
        top.position.y = .2 - .1 * press[i];
        material.emissiveIntensity = .1 + .7 * press[i] + .8 * ring[i];
        strings[i].position.x = laneX(i) + Math.sin(now * .19) * .05 * ring[i];
      });
    },
  };
}

// Čočka svítí vlastní barvou, aby nota nezanikla v tmavé části pódia
function gemMaterial() {
  const m = new T.MeshStandardMaterial({ roughness: .18, metalness: .05 });
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance += vColor.rgb * .3;\n#elif defined(USE_INSTANCING_COLOR)\n totalEmissiveRadiance += vColor.rgb * .3;\n#endif');
  };
  return m;
}
