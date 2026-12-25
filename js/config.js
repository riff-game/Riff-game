// Herní konfigurace a konstanty. Bez logiky a bez přístupu k DOM.

export const KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'];
export const LANE_COUNT = 5;
export const LANE_LABELS = 'ASDFG';
// Druhý hráč u téže klávesnice
export const RIVAL_KEYS = ['KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];
export const RIVAL_LABELS = 'HJKL;';
export const LANE_COLORS = ['#5fe0d0', '#f0a12b', '#ff5d47', '#ffe9bf', '#b98cff'];

// Úrovně: [název, tempo]
export const LEVELS = [['Very easy', 75], ['Easy', 90], ['Medium', 108], ['Hard', 128], ['Extreme', 150]];
export const LEVEL_GAPS = [.8, .55, .4, .28, .18];
export const LEVEL_HITS = ["Let It Be – The Beatles|Imagine – John Lennon|Someone Like You – Adele|Perfect – Ed Sheeran|All of Me – John Legend|Stay with Me – Sam Smith|Let Her Go – Passenger|Yellow – Coldplay|Knockin' on Heaven's Door – Bob Dylan|Wonderwall – Oasis", "We Will Rock You – Queen|Counting Stars – OneRepublic|Shape of You – Ed Sheeran|Riptide – Vance Joy|Believer – Imagine Dragons|Nothing Else Matters – Metallica|Boulevard of Broken Dreams – Green Day|Radioactive – Imagine Dragons|Viva la Vida – Coldplay|Dance Monkey – Tones and I", "Billie Jean – Michael Jackson|Seven Nation Army – The White Stripes|Smells Like Teen Spirit – Nirvana|Back in Black – AC/DC|Blinding Lights – The Weeknd|Zombie – The Cranberries|Numb – Linkin Park|Uptown Funk – Mark Ronson|Sweet Child o' Mine – Guns N' Roses|Levitating – Dua Lipa", "Enter Sandman – Metallica|Thunderstruck – AC/DC|Paranoid – Black Sabbath|Mr. Brightside – The Killers|Toxicity – System of a Down|In the End – Linkin Park|Kryptonite – 3 Doors Down|Livin' on a Prayer – Bon Jovi|Eye of the Tiger – Survivor|Crazy Train – Ozzy Osbourne", "Master of Puppets – Metallica|Painkiller – Judas Priest|Through the Fire and Flames – DragonForce|Raining Blood – Slayer|Chop Suey! – System of a Down|Duality – Slipknot|The Trooper – Iron Maiden|Holy Wars – Megadeth|Bat Country – Avenged Sevenfold|One – Metallica"];
export const LEVEL_SONGS = ['Summer Line,Neon Night,Old Garage,First Ride,Morning Coffee,Blue Bicycle,Quiet Engine,City Lights,Long Road,Last Train',
'Sugar Rain,Asphalt,Red Sneakers,Radio Days,Waves,Rust,Greenhouse,Weekend,Compass,Balcony',
'Storm Front,Satellite,Iron Bridge,Wild Ride,Echo,Magnet,Midnight Diner,Ignition,Avalanche,Horizon',
'Steel Wolf,Short Circuit,Ashes,Turbine,Black Ice,Nitro,Hammer,Vertigo,Volcano,Red Alert',
'Crusher,Thunderclap,Hell Express,Titan,Chain Reaction,Meteor,Frenzy,The Forge,Tsunami,Final Boss'];

// Stupnice pro generované skladby: [název, stupnice v MIDI]
export const SONG_STYLES = [['pop', [60, 62, 64, 67, 69, 72, 74]], ['rock', [52, 55, 57, 58, 59, 62, 64]], ['metal', [52, 53, 55, 57, 59, 60, 64]]];

// Tempo a bicí pro vlastní skladby
export const STYLE_PRESETS = {
  Pop: { bpm: 104, kick: [0, 2], snare: [1, 3] },
  Rock: { bpm: 120, kick: [0, 2, 2.5], snare: [1, 3] },
  Blues: { bpm: 84, kick: [0, 2], snare: [1, 3], swing: true },
  Metal: { bpm: 150, kick: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], snare: [1, 3] },
  Clean: { bpm: 90, kick: [], snare: [] },
};

export const DEFAULT_SONG_SETTINGS = { style: 'Rock' };

// Kytarový rack: nejvyšší hodnota ovladače (10 = knoflík, 1 = vypínač, 2 = výběr ze tří reproboxů)
export const RACK_LIMITS = {
  driveOn: 1, drive: 10, driveTone: 10, driveLevel: 10,
  gain: 10, bass: 10, mid: 10, treble: 10, presence: 10, master: 10, cab: 2,
  chorusOn: 1, chorusRate: 10, chorusDepth: 10,
  delayOn: 1, delayTime: 10, delayRepeats: 10, delayMix: 10,
  reverbOn: 1, reverbSize: 10, reverbMix: 10,
};
const RACK_BASE = {
  driveOn: 0, drive: 4, driveTone: 5, driveLevel: 6,
  gain: 5, bass: 5, mid: 5, treble: 5, presence: 5, master: 5, cab: 1,
  chorusOn: 0, chorusRate: 3, chorusDepth: 5,
  delayOn: 0, delayTime: 4, delayRepeats: 3, delayMix: 3,
  reverbOn: 0, reverbSize: 4, reverbMix: 3,
};
// Jména se shodují se styly ve STYLE_PRESETS
export const RACK_PRESETS = {
  Pop: { ...RACK_BASE, gain: 3, treble: 6, chorusOn: 1, reverbOn: 1 },
  Rock: { ...RACK_BASE, gain: 6, mid: 6, cab: 2, delayOn: 1, delayTime: 1.2, delayMix: 2 },
  Blues: { ...RACK_BASE, driveOn: 1, drive: 3, gain: 3.5, bass: 6, mid: 7, treble: 4, cab: 0, reverbOn: 1 },
  Metal: { ...RACK_BASE, driveOn: 1, drive: 3, driveTone: 7, gain: 9, bass: 7, mid: 3, treble: 6.5, presence: 7, cab: 2 },
  Clean: { ...RACK_BASE, gain: 1, treble: 6, chorusOn: 1, chorusDepth: 3, delayOn: 1, delayTime: 6, reverbOn: 1, reverbSize: 6 },
};

// Prázdné struny pro nahrávání: MIDI (kytarový zápis, zní o oktávu níž) a názvy
export const RECORD_MIDI = [64, 67, 69, 71, 74];
export const STRING_NOTES = ['E', 'G', 'A', 'B', 'D'];
export const GUITAR_OCTAVE = 12;

export const NOTE_SPEED = 300;      // px za sekundu
export const HIT_WINDOW = .16;      // s, tolerance zásahu
export const PERFECT_WINDOW = .06;  // s, tolerance "Perfect"
export const START_DELAY = 2.5;     // s, odpočet před startem skladby
