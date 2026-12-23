// Kytarový zesilovač a efekty (drive, EQ, delay, reverb, chorus)
import { state } from '../core/state.js';
import { STYLE_PRESETS } from '../config.js';

export function filter(type, f, q, gain) {
  const b = state.ac.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain || 0;
  return b;
}

export function buildAmp() {
  const ac = state.ac, out = state.out, fx = state.fx;
  state.amp = ac.createGain();
  state.amp.gain.value = .7;
  const amp = state.amp;
  const drive = ac.createWaveShaper(), curve = new Float32Array(2048), level = ac.createGain();
  for (let i = 0; i < 2048; i++) { const x = i / 1024 - 1; curve[i] = Math.tanh(fx.drive * x + .8) - Math.tanh(.8) }
  drive.curve = curve; drive.oversample = '4x'; level.gain.value = .22;
  const cab = filter('lowpass', fx.cut, .7);
  amp.connect(filter('highpass', 120, .7)).connect(drive).connect(filter('highpass', 80, .7)).connect(filter('peaking', 750, 1, 4)).connect(filter('peaking', 2500, 1.2, 3)).connect(cab).connect(filter('lowpass', 5000, .5)).connect(level).connect(out);
  const echo = ac.createDelay(), fb = ac.createGain(), wet = ac.createGain();
  echo.delayTime.value = .13; fb.gain.value = .3; wet.gain.value = fx.Delay ? .3 : 0;
  if (fx.Reverb) {
    const c = ac.createConvolver(), ir = ac.createBuffer(2, ac.sampleRate * 1.8, ac.sampleRate), w = ac.createGain();
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3) }
    c.buffer = ir; w.gain.value = .5; level.connect(c).connect(w).connect(out);
  }
  if (fx.Chorus) {
    const d = ac.createDelay(), lfo = ac.createOscillator(), depth = ac.createGain();
    d.delayTime.value = .022; lfo.frequency.value = 1.4; depth.gain.value = .004;
    lfo.connect(depth).connect(d.delayTime); lfo.start(); level.connect(d).connect(out);
  }
  level.connect(echo).connect(fb).connect(echo); echo.connect(wet).connect(out);
}

// Nastavení zvuku pro vlastní skladbu (styl + pedály)
export function ownSettingsFx() {
  const st = STYLE_PRESETS[state.my.style];
  return { ...state.my, drive: st.drive + (state.my.Distortion ? 10 : 0), cut: st.cut };
}
