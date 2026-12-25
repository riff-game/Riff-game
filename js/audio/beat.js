// Poslech kapely: síla basů a údery kopáku, podle kterých se hýbe pódium
const FLOOR = 2e-4;          // pod tím je ticho
const RISE = .16;            // skok hlasitosti basů, který platí za úder (podíl špičky)
const REST = .13;            // s, nejkratší rozestup úderů
const SILENCE = 2.5;         // s

// Čistý výpočet z hlasitosti basového pásma; špička se přizpůsobuje, takže nezáleží na nastavené hlasitosti
export function createBeat() {
  let top = FLOOR, trail = 0, rest = 0, kick = 0, bass = 0, quiet = SILENCE, hits = 0;
  return {
    get hits() { return hits },
    feed(level, dt) {
      top = Math.max(FLOOR, level, top * Math.exp(-dt / 7));
      quiet = level > FLOOR ? 0 : quiet + dt;
      const v = level > FLOOR ? level / top : 0;
      rest -= dt; kick *= Math.exp(-dt / .11);
      if (v - trail > RISE && rest <= 0) { kick = Math.min(1, .45 + (v - trail)); rest = REST; hits++ }
      trail += (v - trail) * (1 - Math.exp(-dt / (v > trail ? .07 : .035)));
      bass = Math.max(v, bass * Math.exp(-dt / .09));
      return quiet < SILENCE ? { kick, bass } : null;
    },
  };
}

let ear = null;

// Připojí zdroj (doprovod skladby, hudbu v menu); kytaru hráče ne
export function listenTo(node) {
  const ac = node.context;
  if (ear?.ac !== ac) {
    const low = [0, 1].map(() => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 80; f.Q.value = .7; return f });
    const meter = ac.createAnalyser(); meter.fftSize = 1024;
    low[0].connect(low[1]).connect(meter);
    ear = { ac, input: low[0], meter, wave: new Float32Array(meter.fftSize), beat: createBeat() };
  }
  node.connect(ear.input);
}

// Volá se každý snímek: {kick, bass} 0–1, null = nic nehraje
export function hearBeat(dt) {
  if (!ear || ear.ac.state !== 'running') return null;
  ear.meter.getFloatTimeDomainData(ear.wave);
  let sum = 0;
  for (const v of ear.wave) sum += v * v;
  return ear.beat.feed(Math.sqrt(sum / ear.wave.length), dt);
}
export const heardKicks = () => ear?.beat.hits ?? 0;
