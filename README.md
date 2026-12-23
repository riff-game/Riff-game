# Riff Game

Rytmická hra s elektrickou kytarou. Noty padají po pěti strunách, hraje se klávesami **A S D F G** nebo dotykem na strunu.
Obsahuje pět úrovní, herní skladby, vlastní audio soubory (analýza not) a režim nahrávání vlastní skladby.

Projekt je statická webová aplikace bez buildu a bez závislostí. Používá nativní ES moduly.

## Spuštění lokálně

ES moduly se nenačtou přes `file://`, aplikace musí běžet přes HTTP(S).

```bash
cd Riff-game
python3 -m http.server 8000
# otevřít http://localhost:8000
```

Nasazení: jakýkoli statický hosting (např. GitHub Pages) ze kořene repozitáře. Žádný build krok není potřeba.

## Struktura projektu

```
index.html              markup, odkazy na CSS a vstupní bod js/main.js
css/
  main.css              proměnné barev, reset, základ těla stránky
  components.css        nadpis, tlačítka, překryvné menu (#menu)
  game.css              horní HUD, stage, plátno
js/
  main.js               vstupní bod: klávesnice, dotyk, tlačítko Stop, spuštění
  config.js             konstanty: klávesy, úrovně, texty, stupnice, předvolby zvuku, časování
  core/state.js         sdílený stav aplikace (objekt `state`)
  utils/dom.js          zkratka $(id)
  utils/db.js           IndexedDB pro uložené nahrávky (songStore)
  audio/engine.js       AudioContext a hlavní výstup
  audio/amp.js          zesilovač a efekty (drive, EQ, delay, reverb, chorus)
  audio/strings.js      syntéza struny a přehrání jednoho tónu (riff)
  audio/drums.js        bicí pro vlastní skladby
  audio/processing.js   potlačení vokálů, rozdělení stereo kanálů
  audio/analysis.js     odhad not z nahrávky (detekce nástupů a výšky)
  game/compose.js       generování herních skladeb (deterministické podle úrovně)
  game/notes.js         přiřazení strun (laneOf), spojení nahraných částí (joinClips)
  game/session.js       příprava zvuku, start (play), stop (halt), miss, guitar
  game/input.js         stisk struny: nahrávání nebo vyhodnocení zásahu
  ui/hud.js             skóre, combo, krátká zpětná vazba
  ui/menu.js            vykreslení překryvného menu (show)
  ui/render.js          herní smyčka a kreslení plátna
  ui/navigation.js      centrální navigace: route(name, fn) a go(name, ...args)
  ui/screens/routes.js  registrace všech obrazovek pod jmény (jediné místo)
  ui/screens/mainMenu.js     domů, způsob hry, úrovně, herní skladby
  ui/screens/ownSong.js      vlastní skladba: nahrávání, editor, poslech
  ui/screens/customSong.js   vlastní soubor, ruční stemy, automatické rozdělení
  ui/screens/results.js      výsledková obrazovka (finish)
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
| `own`, `editor` | vlastní skladba (`ownSong.js`) |
| `upload`, `hit` | nahrání souboru a uložené nahrávky (`customSong.js`) |

Moduly obrazovek importují jen `navigation.js`, nikoli jedna druhou. Díky tomu v grafu importů nejsou cykly.

### Tok zvuku a hry
- Stisk struny (`main.js` → `game/input.js` → `press`) buď nahrává (`state.rec`), nebo vyhodnotí zásah proti `state.notes`.
- Skladba: `play()` v `game/session.js` nastaví `state.t0 = ac.currentTime + START_DELAY` a každé notě `t = t0 + at`. Zdroje se plánují na stejné časové ose AudioContextu.
- Smyčka `ui/render.js` každý snímek kreslí noty podle `n.t - ac.currentTime` a volá `finish()` po `state.end`.

## Konvence pro další úpravy

- Nové konstanty patří do `config.js`, nové sdílené hodnoty do `state.js`.
- Nová obrazovka: funkce v `ui/screens/`, registrace v `routes.js`, volání přes `go()`. Neimportovat obrazovku z jiné obrazovky.
- Nezavádět cyklické importy. Kontrola: procházet graf importů (regulární výrazy na `from '…'`) a hledat cykly.
- Nepřidávat build krok ani externí závislosti bez schválení.
- Správa a přidávání skladeb je samostatný úkol (zatím se nemění `LEVEL_SONGS` ani `compose`).

## Testy

Testy jsou v `tests/` a nepotřebují žádné dočasné soubory ani běžící server mimo projekt. Spouštějí se z kořene repozitáře.

| Soubor | Co ověřuje | Spuštění |
|---|---|---|
| `tests/check_imports.mjs` | existence importovaných souborů a exportů, cykly v grafu importů | `node tests/check_imports.mjs` |
| `tests/sync_test.mjs` | synchronizaci not a plánování zvuku (tempo, `t0`, tolerance Perfect/Good/Miss, bicí na mřížce, nahrávání) s atrapou Web Audio | `node tests/sync_test.mjs` |
| `tests/legacy_equivalence.mjs` | shodu konstant, `compose`, `laneOf` a `joinClips` s původním monolitem `tests/fixtures/legacy-index.html` | `node tests/legacy_equivalence.mjs` |
| `tests/e2e/run_e2e.py` | E2E v headless Chromiu na desktopu a mobilu: navigace, hra, vlastní skladba, nahraný soubor, chyby v konzoli | `python3 tests/e2e/run_e2e.py` |

Požadavky: Node.js 18 nebo novější pro testy v Node. Pro E2E Python 3 a Playwright:

```bash
pip install playwright
python3 -m playwright install chromium
```

Node testy nemají žádné závislosti. Všechny skripty končí kódem 0 při úspěchu a 1 při selhání, takže se dají zapojit do CI.

Testy zadávají očekávané hodnoty z návrhu natvrdo (např. tolerance 0.16 s a 0.06 s), ne z konfigurace. Změna herní hodnoty tedy nikdy nepřejde potichu a musí se upravit i test.

Doporučený postup při každé změně: spustit všechny čtyři soubory. Node testy rychle odhalí chyby v importech, zvuku a herních pravidlech, E2E odhalí rozbité obrazovky.
