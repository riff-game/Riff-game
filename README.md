# Riff Game

Rytmická hra s elektrickou kytarou. Noty padají po pěti strunách, hraje se klávesami **A S D F G** (jdou změnit v nastavení i v multiplayeru) nebo dotykem na strunu.
Obsahuje pět úrovní, 50 herních skladeb s doprovodem, vlastní audio soubory (analýza not) a režim nahrávání vlastní skladby s křížky a béčky. Zvuk kytary se ladí v racku (zesilovač, reprobox, pedály). Hrát se dá i ve dvou: online přes odkaz, nebo na jednom zařízení. Hra si v prohlížeči pamatuje rekordy a nastavení (hlasitost, rychlost not, posun časování).

Projekt je statická webová aplikace bez buildu. Používá nativní ES moduly. Jediná knihovna je Three.js, přibalená ve `vendor/`.

## Dokumentace

- [Changelog](docs/changelog.md) - přehled změn projektu.

## Spuštění lokálně

ES moduly se nenačtou přes `file://`, aplikace musí běžet přes HTTP(S).

```bash
cd Riff-game
python3 -m http.server 8000
# otevřít http://localhost:8000
```

S online místnostmi (vyžaduje Node.js):

```bash
npx wrangler dev
# otevřít http://localhost:8787
```

Nasazení: Cloudflare Workers podle `wrangler.jsonc`, automaticky po každém commitu do `main`. Co se na web nenahrává, určuje `.assetsignore`. Hra bez online místností funguje na jakémkoli statickém hostingu (např. GitHub Pages). Žádný build krok není potřeba.

## Ovládání

| Klávesa | Akce |
|---|---|
| `A` `S` `D` `F` `G` / dotyk | zahrát strunu |
| `H` `J` `K` `L` `;` | struny druhého hráče v duelu na jednom zařízení (na české klávesnici je místo `;` klávesa `ů`) |
| držet `↑` / `↓` | při nahrávání a v racku křížek ♯ / béčko ♭ |
| `Esc` | ve hře pauza a pokračování, v menu zpět |
| `↑` `↓` `Enter` | procházení a spuštění skladby v seznamu |

Hra se sama pozastaví, když se skryje záložka prohlížeče. Online duel pozastavit nejde, soupeři skladba běží dál.

## Struktura projektu

```
index.html              markup, odkazy na CSS a vstupní bod js/main.js
manifest.webmanifest    název a ikonky pro instalaci hry jako aplikace (assets/icons/app-*.png podle favicon.svg)
css/
  main.css              písma, proměnné barev, reset, základ těla stránky
  components.css        menu nad pódiem: pásky, setlist, plakáty, nastavení, výsledky
  game.css              plátno a herní panely (#hud)
js/
  main.js               vstupní bod: klávesnice, dotyk, tlačítko Stop, spuštění
  config.js             konstanty: klávesy, úrovně, texty, stupnice, předvolby zvuku, časování
  core/state.js         sdílený stav aplikace (objekt `state`)
  core/settings.js      nastavení hráče uložené v prohlížeči
  core/keys.js          klávesy obou hráčů uložené v prohlížeči
  core/names.js         jména hráčů
  core/last.js          naposledy zvolená obtížnost, záložka a skladby
  core/rack.js          nastavení kytarového racku uložené v prohlížeči
  utils/dom.js          zkratka $(id)
  utils/text.js         úprava jména hráče (společná se serverem)
  utils/storage.js      bezpečné čtení a zápis localStorage
  utils/db.js           IndexedDB pro uložené nahrávky (songStore)
  utils/midi.js         zápis MIDI souboru
  audio/engine.js       AudioContext a hlavní výstup
  audio/amp.js          kytarový řetězec: overdrive, zesilovač, reprobox, chorus, delay, reverb
  audio/strings.js      syntéza struny a přehrání jednoho tónu (riff)
  audio/drums.js        bicí
  audio/backing.js      doprovod herních skladeb (odpočet, bicí, basa)
  audio/lobby.js        hudba do menu (hotová smyčka assets/music/lobby.mp3)
  audio/samples.js      přehrávání krátkých nahrávek (assets/sounds)
  audio/uiSounds.js     zvuky tlačítek
  audio/beat.js         poslech basů a kopáku, podle nich se hýbe pódium
  audio/processing.js   potlačení vokálů, rozdělení stereo kanálů
  audio/analysis.js     rozbor nahrávky na noty ve vlastním vlákně (chartWorker.js)
  audio/chart.js        sestavení not: výběr úderů podle obtížnosti, opakované takty, struny
  audio/rhythm.js       nástupy tónů a úderů, tempo a doby
  audio/melody.js       výška tónů a struny podle melodie
  audio/spectrum.js     FFT a příprava zvuku pro rozbor
  game/compose.js       generování herních skladeb (deterministické podle úrovně)
  game/notes.js         přiřazení strun (laneOf), spojení nahraných částí (joinClips)
  game/gameSongs.js     noty a údaje herní skladby podle úrovně a pořadí
  game/player.js        stav jednoho hráče ve skladbě
  game/protocol.js      zprávy online duelu a jejich kontrola (společné se serverem)
  game/online.js        spojení s místností, společný čas, odesílání skóre
  game/crowd.js         nálada publika podle zásahů a výsledku
  game/session.js       příprava zvuku, start (play), pauza, stop (halt), miss, guitar
  game/clock.js         herní čas včetně nastaveného posunu (songNow)
  game/scores.js        známky, násobič a osobní rekordy
  game/input.js         stisk struny: nahrávání nebo vyhodnocení zásahu
  ui/hud.js             skóre, combo, krátká zpětná vazba
  ui/overlay.js         násobič, průběh, hodnocení zásahu, odpočet, panel nahrávání
  ui/menu.js            vykreslení překryvného menu (show)
  ui/musicPanel.js      vypínač a hlasitost hudby vpravo nahoře v menu
  ui/songPicker.js      výběr skladby pro duel
  ui/keyLabels.js       popisky kláves podle rozložení klávesnice
  ui/keyStrip.js        proužek kláves hráče a jejich změna
  ui/posters.js         plakáty skladeb (SVG, vzhled určuje název)
  ui/render.js          herní smyčka: propásnuté noty, konec skladby, volba pohledu
  ui/stage/stage.js     3D pohled: kamera, světla, záře, přizpůsobení kvality
  ui/stage/neck.js      hmatník, struny, tlačítka, noty
  ui/stage/venue.js     pódium, aparáty, bicí, světla, publikum
  ui/stage/sparks.js    jiskry a plameny při zásahu
  ui/stage/textures.js  textury kreslené za běhu
  ui/flat.js            náhradní plochý pohled bez hardwarového WebGL 2
  ui/navigation.js      centrální navigace: route(name, fn) a go(name, ...args)
  ui/screens/routes.js  registrace všech obrazovek pod jmény (jediné místo)
  ui/screens/mainMenu.js     domů, způsob hry, úrovně, herní skladby
  ui/screens/ownSong.js      vlastní skladba: nahrávání, editor, poslech
  ui/screens/addSong.js      přidání skladby do Library a její odebrání, správa na /upload
  ui/screens/customSong.js   nahrávka ke známé skladbě, skladba z Library, ruční stemy
  ui/screens/results.js      výsledková obrazovka (finish)
  ui/screens/songs.js        výběr skladby: herní, známé, knihovna, online
  ui/screens/duel.js         multiplayer: rozcestník, jedno zařízení, online místnost
  ui/screens/duelResults.js  výsledek duelu
  ui/screens/rack.js         kytarový rack s knoflíky
  ui/screens/pause.js        pauza a pokračování s odpočtem
  ui/screens/settings.js     nastavení
  ui/playOptions.js          společné volby přehrávání (vlastní soubor i bundlovaná skladba)
  songs/schema.js            pravidla katalogu: metadata, noty, offset, index (čisté funkce)
  songs/catalog.js           načítání katalogu v prohlížeči (metadata při výpisu, audio při výběru)
  songs/myLibrary.js         skladby uložené v prohlížeči hráče
  songs/sharedLibrary.js     skladby pro všechny (volání serveru)
  songs/songInfo.js          kontrola údajů o skladbě (společná se serverem)
worker/index.js              server online místností (Cloudflare Durable Object)
worker/library.js            server skladeb pro všechny
vendor/three/                Three.js (MIT), viz sekce Grafika
assets/                      písma (OFL, Apache 2.0), textury (CC0), nahrávky zvuků (CC0) a ikony, licence jsou u souborů
songs/                       katalog skladeb (index.json, library/<id>/) – viz songs/README.md
tools/
  add-song.mjs               přidání skladby z audio souboru (metadata, noty, manifest)
  lobby-music.js, .html      složení hudby do menu a její vykreslení do WAV
tests/                       viz sekce Testy
```

## Architektura

Vrstvy jsou řazené zdola nahoru. Vyšší vrstva smí importovat nižší, nikdy naopak:

1. **config, core/state, utils** – data a sdílený stav bez závislostí.
2. **audio** – Web Audio API: syntéza, efekty, plánování tónů. Nezná hru ani UI.
3. **game** – pravidla a stav hry: noty, skladby, start/stop, vyhodnocení zásahu.
4. **ui** – DOM a plátno: menu, HUD, smyčka kreslení, obrazovky.
5. **main.js** – propojení vstupů a spuštění.

### Stav
Veškerý sdílený stav je v `core/state.js` jako objekt `state`. Moduly ho čtou a mění přímo (`state.playing = true`). Přiřazovat do importovaných proměnných nelze, proto se nepoužívají samostatné exportované `let`.

### Navigace mezi obrazovkami
Obrazovky se nevolají přímo. Každá se registruje v `ui/screens/routes.js` pod jménem a volá se přes `go(jméno, ...argumenty)`:

| jméno | obrazovka |
|---|---|
| `home`, `modes`, `levels`, `level` | úvodní menu a úrovně (`mainMenu.js`) |
| `songs`, `resumeSongs`, `bundled` | výběr skladby a její načtení (`songs.js`) |
| `onlinePlayback` | stažení online skladby (`onlinePlayback.js`) |
| `pause`, `settings` | pauza (`pause.js`) a nastavení (`settings.js`) |
| `own`, `editor`, `part` | vlastní skladba (`ownSong.js`) |
| `rack` | kytarový rack (`rack.js`) |
| `duel`, `localDuel`, `room` | multiplayer (`duel.js`) |
| `upload`, `removeSong` | přidání skladby do Library a její odebrání (`addSong.js`) |
| `hit`, `librarySong` | nahrávka ke známé skladbě a skladba z Library (`customSong.js`) |

Moduly obrazovek importují jen `navigation.js`, nikoli jedna druhou. Díky tomu v grafu importů nejsou cykly.

### Tok zvuku a hry
- Stisk struny (`main.js` → `game/input.js` → `press`) buď nahrává (`state.rec`), nebo vyhodnotí zásah proti `state.notes`.
- Skladba: `play()` v `game/session.js` nastaví `state.t0 = ac.currentTime + START_DELAY` a každé notě `t = t0 + at`. Zdroje se plánují na stejné časové ose AudioContextu.
- Smyčka `ui/render.js` každý snímek předá pohledu noty a herní čas `songNow()` a volá `finish()` po `state.end`. `songNow()` je čas AudioContextu posunutý o nastavenou latenci; stejný čas používá i vyhodnocení zásahu.
- Pauza uspí AudioContext. Tím se zastaví zvuk i noty najednou a po pokračování zůstanou synchronní.

### Duel
- Hráčem 1 je vždy `state`. Soupeř je v `state.duel.rival` a má stejná pole (`resetPlayer`). `press(lane, player)` a `miss(player)` berou hráče jako druhý argument.
- Hrají se jen herní skladby. `gameSong(level, index)` dá oběma stejné noty, po síti se proto posílají jen dvě čísla.
- Online: každá místnost je jeden Durable Object. Drží vybranou skladbu, připravenost a přeposílá skóre. Prázdná se po 15 minutách smaže.
- Společný začátek určí server. Klient si z několika zpráv `ping` spočítá posun svých hodin a podle něj nastaví `t0`.
- Skóre počítá prohlížeč hráče a server mu věří. Pro hru s kamarádem to stačí, veřejný žebříček by na tom stát nemohl.

### Nahrané skladby
- **Your own song** nebo **Add song** v Library uloží soubor do prohlížeče hráče (`songs/myLibrary.js`, IndexedDB `riff-library`). Nikam se neposílá.
- Na adrese `/upload` jde skladbu dát i všem hráčům. Ukládá ji `worker/library.js` do Durable Objectu `Library` (nejvýš 20 MB na skladbu a 300 skladeb), jen se správným heslem.
- Heslo je tajná proměnná `UPLOAD_PASSWORD` (aspoň 8 znaků). Nastaví se v Cloudflare: **Workers & Pages → riff-game → Settings → Variables and Secrets → Add**, typ **Secret**. Bez ní je sdílení vypnuté. Do repozitáře heslo nepatří.
- Po deseti špatných heslech z jedné adresy se zkoušení na 15 minut zablokuje.
- Pro všechny nahrávej jen hudbu, kterou smíš zveřejnit. Noty se odhadují až v prohlížeči hráče, na server jde jen zvuk a údaje.

| požadavek | co dělá |
|---|---|
| `GET /api/songs`, `GET /api/songs/ID` | seznam a zvuk, bez hesla |
| `POST /api/songs/login`, `POST /api/songs`, `DELETE /api/songs/ID` | ověření hesla, přidání a smazání, hlavička `Authorization: Bearer heslo` |

### Hudba do menu
Skladba je zapsaná v `tools/lobby-music.js`. Po změně otevřete `tools/lobby-music.html` přes lokální server, uložte WAV a převeďte ho:

```bash
ffmpeg -i lobby.wav -codec:a libmp3lame -b:a 112k -map_metadata -1 assets/music/lobby.mp3
```

### Kytarový rack a VST
- Rack je jeden pro všechny syntetizované kytary ve hře. Rozsahy a předvolby jsou v `config.js` (`RACK_LIMITS`, `RACK_PRESETS`), převod na uzly Web Audio v `audio/amp.js`.
- Styl vlastní skladby přepne i zvuk, ale jen dokud si hráč rack sám neupravil.
- Prohlížeč neumí spustit VST pluginy. Vlastní skladbu lze proto exportovat do MIDI a přehrát přes ně v DAW.

### Grafika
- Pohledy `stage/stage.js` a `flat.js` mají stejné rozhraní: `render(snímek)`, `hit`, `miss`, `ignite`, `laneAt(x)`, `centerOf(hráč)`. V duelu kreslí dva hmatníky a `laneAt` vrací 0–9. Herní logika je jen v `render.js`.
- Plochý pohled se použije, když prohlížeč nemá WebGL 2 nebo ho kreslí procesor. Kvalita **High** v nastavení 3D vynutí.
- Kvalita **Auto** při pomalém kreslení postupně sníží rozlišení a vypne záři.
- `vendor/three/three.min.js` obsahuje jen použité části Three.js, jejich seznam je ve `vendor/three/entry.js`. Po změně seznamu se soubor vytvoří znovu (jen při údržbě, aplikace build nepotřebuje), první řádek s verzí a licencí je potřeba zachovat:

```bash
npm install --no-save three@0.188.0
npx esbuild@0.25 vendor/three/entry.js --bundle --minify --format=esm --legal-comments=none --outfile=vendor/three/three.min.js "--banner:js=/* Three.js 0.188.0, MIT License, https://threejs.org - see LICENSE */"
```

### Online skladby
Záložka **Online** se zobrazí, jen když je co přehrát: v `songs/approvedTracks.js` jsou schválené skladby, nebo aplikace běží na localhostu. Seznam schválených skladeb je zatím prázdný, takže v produkci záložka chybí. Skladba se přidává až po ověření licence.

## Katalog skladeb

Skladby se přidávají do `songs/` bez úprav herního enginu. Hra čte `songs/index.json` (seznam id) a metadata `song.json` až při otevření úrovně. Audio a noty se načtou až po výběru konkrétní skladby. Postup a význam polí je v `songs/README.md`.

Přidání skladby z audio souboru jedním příkazem (vyžaduje `ffmpeg` v PATH):

```bash
node tools/add-song.mjs cesta/k/nahravce.wav --title "Název" --artist "Autor" --level 2 --rights own
```

Nástroj zapíše `songs/library/<id>/` (audio.mp3, notes.json, song.json) a doplní `index.json`. Před zápisem ověří všechna pravidla. Při chybě nezapíše nic. Volby: `node tools/add-song.mjs --help`.

Offline noty i hra používají stejný rozbor (`js/audio/chart.js`).

### Rozbor nahrávky
Noty vznikají při každém spuštění skladby, uložená je jen nahrávka:

1. `rhythm.js` najde nástupy zvlášť pro basy a kopák, střed a činely a podle nich tempo a doby. Tempo se může během skladby měnit.
2. `chart.js` vybere údery podle obtížnosti. Lehčí úrovně mají hlavně doby, těžší i místa mezi nimi. Stejné takty dostanou stejné noty.
3. `melody.js` určí tón, který v daném místě nově zazněl, a rozloží noty na struny: vyšší tón je víc vpravo, stejný tón zůstává na stejné struně.

Po změně rozboru, která mění noty, zvyšte `CHART_VERSION` v `game/scores.js`, protože staré rekordy s novými notami srovnat nejdou.

## Konvence pro další úpravy

- Nové konstanty patří do `config.js`, nové sdílené hodnoty do `state.js`.
- Nová obrazovka: funkce v `ui/screens/`, registrace v `routes.js`, volání přes `go()`. Neimportovat obrazovku z jiné obrazovky.
- Nezavádět cyklické importy. Kontrola: procházet graf importů (regulární výrazy na `from '…'`) a hledat cykly.
- Nepřidávat build krok ani externí závislosti bez schválení.
- Správa a přidávání skladeb je samostatný úkol (zatím se nemění `LEVEL_SONGS` ani `compose`).

## Testy

Testy jsou v `tests/`. Nezávisí na souborech mimo projekt. Test nástroje si vytváří vlastní dočasnou složku a po skončení ji smaže; E2E spouští vlastní server. Testovací audio je syntetické (`tests/lib/synthetic.mjs`, 120 BPM klikovací stopa) a fixture katalogu je v `tests/fixtures/songs/`. Spouštějí se z kořene repozitáře.

| Soubor | Co ověřuje | Spuštění |
|---|---|---|
| `tests/check_imports.mjs` | existence importovaných souborů a exportů, cykly v grafu importů | `node tests/check_imports.mjs` |
| `tests/sync_test.mjs` | synchronizaci not a plánování zvuku (tempo, `t0`, tolerance Perfect/Good/Miss, bicí na mřížce, nahrávání) s atrapou Web Audio | `node tests/sync_test.mjs` |
| `tests/accidentals_test.mjs` | křížky a béčka, předvolby racku, zápis MIDI | `node tests/accidentals_test.mjs` |
| `tests/keys_test.mjs` | volbu kláves: prohození obsazené, nepovolené klávesy, výchozí stav | `node tests/keys_test.mjs` |
| `tests/stage_sounds_test.mjs` | nahrávky a jejich licence, rozpoznání kopáku, nálada publika | `node tests/stage_sounds_test.mjs` |
| `tests/duel_test.mjs` | zprávy online duelu, kódy místností, stejné skladby na obou stranách | `node tests/duel_test.mjs` |
| `tests/library_test.mjs` | kontrola údajů o skladbě a odhad názvu ze souboru | `node tests/library_test.mjs` |
| `tests/e2e/song_server.mjs` | server společných skladeb: heslo, přidání, stažení, smazání, limity | `npx wrangler dev --var UPLOAD_PASSWORD:zkusebni-heslo`, ve druhém okně `node tests/e2e/song_server.mjs` |
| `tests/e2e/room_server.mjs` | server místností přes skutečná spojení: vstup, plná místnost, start, skóre, návrat po výpadku, neveřejné soubory | `npx wrangler dev`, ve druhém okně `node tests/e2e/room_server.mjs` |
| `tests/legacy_equivalence.mjs` | shodu konstant, `compose`, `laneOf` a `joinClips` s původním monolitem `tests/fixtures/legacy-index.html` | `node tests/legacy_equivalence.mjs` |
| `tests/e2e/run_e2e.py` | E2E v headless Chromiu na desktopu a mobilu: navigace, hra, vlastní skladba, nahraný soubor, bundlované skladby (včetně poškozených položek), pauza, skóre a rekordy, nastavení, klepání na struny ve 3D i plochém pohledu, chování na produkční doméně, chyby v konzoli. Volby `--viewport` a `--scenario` spustí jen část | `python3 tests/e2e/run_e2e.py` |
| `tests/songs_schema.mjs` | pravidla katalogu: id, cesty, metadata, rozsahy not, duplicity, `offsetSec` v obou směrech (21 testů) | `node tests/songs_schema.mjs` |
| `tests/songs_concurrency.mjs` | souběžné spuštění `add-song` nad jedním katalogem (vyžaduje ffmpeg, jinak se přeskočí) | `node tests/songs_concurrency.mjs` |
| `tests/chart_test.mjs` | rozbor nahrávek na syntetické kapele se známými notami (`tests/lib/band.mjs`): rytmus, výška, struny, opakované takty, obtížnosti, ticho, šum, stereo | `node tests/chart_test.mjs` |
| `tests/bpm_test.mjs` | odhad tempa | `node tests/bpm_test.mjs` |
| `tests/online_*.mjs`, `tests/licenses_test.mjs`, `tests/archive_urls_test.mjs`, `tests/approved_tracks_test.mjs` | online vyhledávání, licence, povolené adresy a schválené skladby (bez sítě) | `node tests/<soubor>` |
| `tests/songs_tool.mjs` | nástroj `add-song`: přidání, duplicity (id i audio), neznámé údaje, BPM, offset ±, neplatný vstup (20 testů, vyžaduje ffmpeg, jinak se přeskočí) | `node tests/songs_tool.mjs` |

Požadavky: Node.js 18 nebo novější pro testy v Node. Pro E2E Python 3 a Playwright:

```bash
pip install playwright
python3 -m playwright install chromium
```

Node testy nemají žádné závislosti kromě ffmpeg pro `songs_tool.mjs`. Všechny skripty končí kódem 0 při úspěchu a 1 při selhání, takže se dají zapojit do CI.

Testy zadávají očekávané hodnoty z návrhu natvrdo (např. tolerance 0.16 s a 0.06 s), ne z konfigurace. Změna herní hodnoty tedy nikdy nepřejde potichu a musí se upravit i test.

Doporučený postup při každé změně: spustit všechny testy. Node testy rychle odhalí chyby v importech, zvuku a herních pravidlech, E2E odhalí rozbité obrazovky.
