// 3D pohled: kamera, světla, postprocessing a přizpůsobení kvality výkonu zařízení
import * as T from '../../../vendor/three/three.min.js';
import { settings } from '../../core/settings.js';
import { createNeck, laneX, LENGTH } from './neck.js';
import { createVenue } from './venue.js';
import { createSparks } from './sparks.js';
import { LANE_COUNT } from '../../config.js';

const UNITS_PER_SECOND = 13;
const HALF_NECK = 3.1;
// Kvalita: [největší hustota pixelů, záře]. Automatika při pomalém kreslení ubírá odzadu.
const QUALITY = [[.8, false], [1, true], [1.75, true]];
const SLOW_FRAME = .026, SAMPLE_FRAMES = 45;

const VIEWS = {
  menu: { position: [-5.5, 1.5, 5], target: [1.5, 6.3, -30], fov: 48 },
  play: { position: [0, 4.5, 4.9], target: [0, -.1, -5.4], fov: 52 },
};

const SOFTWARE = /^$|swiftshader|llvmpipe|softpipe|software|basic render/i;

// Zkouší se na jiném plátně: to herní by po WebGL už nešlo použít pro plochý pohled
function rendererName() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return '';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}

// Vyhodí chybu, když prohlížeč nemá WebGL nebo by ho kreslil procesor; volající pak použije plochý pohled.
// Grafika High pomalé kreslení povolí.
export function createStage(canvas) {
  if (settings.graphics !== 2 && SOFTWARE.test(rendererName())) throw new Error('no hardware WebGL 2');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!context) throw new Error('no WebGL 2');
  const renderer = new T.WebGLRenderer({ canvas, context });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new T.Scene();
  scene.background = new T.Color('#0a0605');
  scene.fog = new T.Fog('#170b07', 30, 105);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .3;
  pmrem.dispose();

  const loader = new T.TextureLoader();
  const texture = file => {
    const t = loader.load(new URL(`assets/textures/${file}`, document.baseURI).href);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };

  const neck = createNeck(texture), venue = createVenue(texture), sparks = createSparks();
  const play = new T.Group();
  play.add(neck.group, sparks.group);
  // Světlo nad linií zásahu, aby tlačítka a blízké noty nezapadly
  const near = new T.PointLight('#ffe2b8', 9, 18, 1.4); near.position.set(0, 4.6, -1); play.add(near);
  scene.add(venue.group, play);

  const camera = new T.PerspectiveCamera(50, 1, .1, 140);
  const eye = new T.Vector3(...VIEWS.menu.position), target = new T.Vector3(...VIEWS.menu.target);
  const wantEye = new T.Vector3(), wantTarget = new T.Vector3(), probe = new T.Vector3();
  camera.fov = VIEWS.menu.fov;

  let composer, bloom, level = 2, width = 0, height = 0, applied = '';
  let slow = 0, frames = -40, shake = 0;

  function wantedLevel() { return settings.graphics === 1 ? level : settings.graphics === 0 ? 0 : 2 }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight, q = wantedLevel();
    const key = `${w}x${h}@${devicePixelRatio}:${q}`;
    if (key === applied || !w || !h) return;
    applied = key; width = w; height = h;
    const ratio = Math.min(devicePixelRatio || 1, QUALITY[q][0]);
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer?.dispose(); bloom?.dispose(); composer = null;
    if (!QUALITY[q][1]) return;
    composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(w * ratio, h * ratio, { type: T.HalfFloatType, samples: q === 2 ? 4 : 2 }));
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    bloom = new T.UnrealBloomPass(new T.Vector2(w, h), .34, .5, .95);
    composer.addPass(new T.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new T.OutputPass());
  }

  // V úzkém okně kamera couvne tak, aby se vešel celý hmatník
  function aim(view, dt) {
    const v = VIEWS[view];
    wantEye.set(...v.position); wantTarget.set(...v.target);
    if (view === 'play') {
      const reach = Math.tan(v.fov * Math.PI / 360) * (width / height) * wantEye.length();
      if (reach < HALF_NECK) wantEye.multiplyScalar(HALF_NECK / reach);
    }
    const k = 1 - Math.exp(-dt * 3.4);
    eye.lerp(wantEye, k); target.lerp(wantTarget, k);
    camera.fov += (v.fov - camera.fov) * k;
    camera.aspect = width / height;
  }

  return {
    hit(lane, perfect, still) { sparks.hit(lane, perfect, still) },
    miss() { shake = 1 },
    ignite() { venue.ignite() },

    laneAt(clientX) {
      const r = canvas.getBoundingClientRect();
      const screenX = lane => (probe.set(laneX(lane), .2, 0).project(camera).x + 1) / 2 * r.width + r.left;
      const first = screenX(0), step = (screenX(LANE_COUNT - 1) - first) / (LANE_COUNT - 1);
      return Math.max(0, Math.min(LANE_COUNT - 1, Math.round((clientX - first) / step)));
    },

    render(f) {
      resize();
      if (!width) return;
      const live = f.mode !== 'menu', speed = UNITS_PER_SECOND * settings.speed / 100;
      aim(live ? 'play' : 'menu', f.dt);

      const seconds = f.now / 1000, sway = f.still ? 0 : 1;
      shake = Math.max(0, shake - f.dt * 5);
      camera.position.copy(eye);
      camera.position.x += live ? Math.sin(f.now * .09) * shake * .05 * sway : Math.sin(seconds * .14) * 2.2 * sway;
      camera.position.y += live ? 0 : Math.sin(seconds * .19) * .35 * sway;
      camera.lookAt(target);
      camera.updateProjectionMatrix();

      play.visible = live;
      if (live) {
        // Při nahrávání noty odjíždějí od hráče, ve hře přijíždějí
        const direction = f.mode === 'record' ? -1 : 1;
        neck.scroll(direction * f.time * speed, f.beat * speed);
        neck.beginGems();
        for (const n of f.notes) {
          const z = direction * (f.time - n.at) * speed;
          if (direction > 0 ? z < -LENGTH : z > 0) break;
          if ((n.done && !n.missed) || z > 3.4 || z < -LENGTH) continue;
          neck.gem(n.lane, z, n.missed, n.acc);
        }
        neck.endGems();
        neck.animate(f.now, f.press, sparks.ring());
      }
      sparks.update(f.dt);
      venue.update(seconds, f.dt, f.energy, f.pulse, f.still, !live);

      if (composer) composer.render(f.dt); else renderer.render(scene, camera);

      // Automatická kvalita: měří se jen plynulé úseky, ne návrat ze skryté záložky
      if (settings.graphics === 1 && level > 0 && f.dt < .25 && ++frames > 0) {
        slow += f.dt;
        if (frames >= SAMPLE_FRAMES) {
          if (slow / frames > SLOW_FRAME) { level--; frames = -20 } else frames = 0;
          slow = 0;
        }
      }
    },
  };
}
