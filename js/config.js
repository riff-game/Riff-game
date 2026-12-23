// Herní konfigurace a konstanty. Bez logiky a bez přístupu k DOM.

export const KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'];
export const LANE_COUNT = 5;
export const LANE_LABELS = 'ASDFG';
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

// Předvolby zvuku a bicích pro vlastní skladby
export const STYLE_PRESETS = {
  Pop: { drive: 2, cut: 5200, bpm: 104, kick: [0, 2], snare: [1, 3] },
  Rock: { drive: 5, cut: 4200, bpm: 120, kick: [0, 2, 2.5], snare: [1, 3] },
  Blues: { drive: 2.5, cut: 3200, bpm: 84, kick: [0, 2], snare: [1, 3], swing: true },
  Metal: { drive: 14, cut: 4800, bpm: 150, kick: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], snare: [1, 3] },
  Clean: { drive: 1, cut: 6000, bpm: 90, kick: [], snare: [] },
};

export const DEFAULT_FX = { drive: 5, cut: 4200, Delay: true };
export const DEFAULT_SONG_SETTINGS = { style: 'Rock', Delay: false, Reverb: false, Chorus: false, Distortion: false };

// MIDI tóny pro nahrávání pěti strun
export const RECORD_MIDI = [64, 67, 69, 71, 74];

export const NOTE_SPEED = 300;      // px za sekundu
export const HIT_WINDOW = .16;      // s, tolerance zásahu
export const PERFECT_WINDOW = .06;  // s, tolerance "Perfect"
export const START_DELAY = 2.5;     // s, odpočet před startem skladby
export const VISIBLE_AHEAD = 2.5;   // s, jak daleko dopředu se noty kreslí
