# Katalog skladeb

Skladby pro herní položku **Songs** v každé úrovni. Hra nenačítá audio při spuštění: metadata
se čtou při otevření úrovně, audio a noty až po výběru konkrétní skladby.

## Přidání skladby (doporučený postup)

```bash
node tools/add-song.mjs cesta/k/nahravce.wav --title "Název" --artist "Autor" --level 2 --rights own
```

Nástroj:
- převede nahrávku do `audio.mp3` (MP3 vstupy se kopírují beze ztráty),
- spočítá délku, offline noty (stejný algoritmus jako hra) a odhad BPM,
- vytvoří `songs/library/<id>/` se souborem `song.json`, `notes.json` a `audio.mp3`,
- doplní `songs/index.json`,
- před zápisem ověří všechna pravidla. Při chybě nezapíše nic.

Chybějící údaje se doptá. Volby jsou v hlavičce `tools/add-song.mjs` (`--bpm`, `--bpm-unknown`, `--offset`, `--gap`, `--id`, `--yes`).
Neznámý titul, autor nebo BPM se uloží jako `null`, nevymýšlí se.

Doporučená velikost skladby je do 8 MB (nástroj při překročení varuje, nic neblokuje).

Vyžaduje `ffmpeg` v PATH. Ostatní hra na něm nezávisí.

## Struktura

```
songs/
  index.json                 seznam id skladeb ({"schema": 1, "songs": ["id", ...]})
  library/<id>/
    song.json                metadata (pravidla v js/songs/schema.js)
    audio.mp3                zdrojové audio hry
    notes.json               předpočítané noty v čase audia (bez offsetu)
```

## Význam polí

- `offsetSec`: skutečný čas noty ve hře = `at + offsetSec`. Audio vždy začíná v čase t0.
  Kladná hodnota posune noty později, záporná dříve. Noty musí zůstat v rozsahu audia.
- `bpmSource`: `estimated` (odhad), `manual` (zadáno), `unknown` (neznámé, BPM je `null`).
- `rights`: `own`, `licensed` nebo `public-domain`. Do katalogu patří jen nahrávky, na které máš práva.
