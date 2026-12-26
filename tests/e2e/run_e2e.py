#!/usr/bin/env python3
"""End-to-end regresní testy v headless Chromiu (desktop + mobil).

Spuštění z kořene repozitáře:
    python3 tests/e2e/run_e2e.py
    python3 tests/e2e/run_e2e.py --viewport mobile --scenario pauza   (jen část, lze pouštět souběžně)

Závislosti (jen pro testy, ne pro aplikaci):
    pip install playwright
    python3 -m playwright install chromium

Skript spustí statický HTTP server na volném portu nad kořenem repozitáře a ukončí ho.
Požadavky na /songs/ se mapují na tests/fixtures/songs/, takže testy neovlivní skutečný katalog
songs/ a nepoužívají žádné dočasné soubory. Požadavky mimo lokální server se neposílají ven:
vyhledávání dostane prázdnou odpověď a obaly zástupný obrázek. Testovací WAV se generuje v paměti.
Návratový kód: 0 = vše prošlo, 1 = selhání, 2 = chybí prohlížeč nebo Playwright.
"""
import argparse
import functools
import json
import pathlib
import subprocess
import sys
import threading
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parents[2]
FIXTURE_SONGS = ROOT / "tests" / "fixtures" / "songs"


def make_click_track_wav():
    """Syntetické testovací WAV z tests/lib/synthetic.mjs (přes Node, bez dočasných souborů)."""
    out = subprocess.run(["node", str(ROOT / "tests" / "lib" / "synthetic.mjs")],
                         capture_output=True, check=True, cwd=str(ROOT))
    return out.stdout

VIEWPORTS = {
    "desktop": {"viewport": {"width": 1200, "height": 800}},
    "mobile": {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True},
}
SYNTH_LABEL = "Unknown artist – Synthetic Click 120 (120 BPM, estimated)"
BROKEN_LABEL = "Unknown artist – Missing audio test"


# Hostname, pod kterým se aplikace chová jako v produkci (bez výjimky pro localhost)
PROD_HOST = "riff.test"
PIXEL = b'<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#446"/></svg>'

# Dohraje běžící skladbu: v čase každé noty stiskne její klávesu
AUTOPLAY = """async count => {
    const { state } = await import('/js/core/state.js');
    const keys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'];
    return new Promise(done => {
        const id = setInterval(() => {
            const n = state.notes.find(n => !n.done && n.t <= state.ac.currentTime + .01);
            if (n) dispatchEvent(new KeyboardEvent('keydown', { code: keys[n.lane] }));
            if (state.hits >= count) { clearInterval(id); done({ hits: state.hits, score: state.score, misses: state.misses }) }
        }, 5);
    });
}"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path != "/api/songs":
            return super().do_GET()
        self.send_response(200)  # server společných skladeb, zatím bez skladeb
        self.end_headers()
        self.wfile.write(b'{"songs":[]}')

    def translate_path(self, path):
        clean = path.split("?", 1)[0]
        if clean.startswith("/songs/"):
            return str(FIXTURE_SONGS / clean[len("/songs/"):])
        return super().translate_path(path)


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # prohlížeč žádá o desítky modulů naráz, výchozích 5 míst nestačí


class Checks:
    def __init__(self):
        self.failures = []
        self.count = 0

    def eq(self, name, actual, expected):
        self.count += 1
        if actual != expected:
            self.failures.append(f"{name}: očekáváno {expected!r}, je {actual!r}")
            print(f"  FAIL {name}: očekáváno {expected!r}, je {actual!r}")
        else:
            print(f"  ok   {name}")

    def true(self, name, cond):
        self.eq(name, bool(cond), True)


class Page:
    """Stránka se sběrem požadavků a chyb konzole. Očekávaná hlášení z poškozených fixture se počítají zvlášť."""

    def __init__(self, browser, vp_name):
        self.ctx = browser.new_context(**VIEWPORTS[vp_name])
        self.ctx.route(lambda url: "//127.0.0.1:" not in url and f"//{PROD_HOST}:" not in url, self._external)
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(8000)
        self.errors = []
        self.expected = []
        self.requests = []
        self.page.on("request", lambda r: self.requests.append(r.url))
        self.page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        self.page.on("console", self._console)

    def _external(self, route):
        cors = {"Access-Control-Allow-Origin": "*"}
        if route.request.resource_type == "image":
            route.fulfill(body=PIXEL, content_type="image/svg+xml", headers=cors)
        else:
            route.fulfill(json={"headers": {"status": "success"}, "results": [], "response": {"docs": []}}, headers=cors)

    def _console(self, m):
        if m.type == "warning" and m.text.startswith("[songs]"):
            self.expected.append(m.text)  # záměrná hlášení o přeskočených položkách katalogu
        elif m.type == "error" and "Failed to load resource" in m.text and "/audio.mp3" in m.location.get("url", ""):
            self.expected.append(m.text)  # záměrné 404 pro skladbu s chybějícím audiem
        elif m.type == "error" and "401" in m.text and "/api/songs" in m.location.get("url", ""):
            self.expected.append(m.text)  # záměrně špatné heslo
        elif "GPU stall due to ReadPixels" in m.text:
            pass  # hlášení softwarového kreslení v headless Chromiu
        elif m.type in ("error", "warning"):
            self.errors.append(f"console.{m.type}: {m.text}")

    def mp3_requests(self):
        return [u for u in self.requests if u.endswith(".mp3") and "/songs/" in u]

    def close(self):
        self.ctx.close()


def menu_title(page):
    return page.inner_text("#menu h1")


def menu_hidden(page):
    return page.evaluate("document.getElementById('menu').hidden")


def stop_enabled(page):
    return page.evaluate("!document.getElementById('stop').disabled")


def scenario_navigation_and_game(pg, c, vp):
    page = pg.page
    page.goto(BASE)
    page.wait_for_timeout(500)
    c.eq(f"[{vp}] domovská obrazovka", menu_title(page), "Riff Game")
    c.true(f"[{vp}] plátno má šířku", page.evaluate("document.getElementById('c').clientWidth") > 0)
    page.get_by_role("button", name="Play", exact=True).click()
    c.eq(f"[{vp}] způsob hry", menu_title(page), "How to play")
    page.get_by_role("button", name="Song Select", exact=True).click()
    c.eq(f"[{vp}] úrovně", menu_title(page), "Song Select")
    c.eq(f"[{vp}] výchozí zdroj jsou herní skladby",
         page.locator('.source-tab[aria-pressed="true"]').inner_text(), "Game songs")
    page.get_by_role("button", name="Very easy", exact=True).click()
    c.eq(f"[{vp}] úroveň Very easy", menu_title(page), "Song Select")
    c.eq(f"[{vp}] počet herních skladeb", page.locator(".song-entry").count(), 10)
    page.get_by_role("button", name="Game songs", exact=True).click()
    c.eq(f"[{vp}] herní skladby", menu_title(page), "Song Select")
    c.true(f"[{vp}] bez horizontalniho preteceni",
           page.evaluate("""() =>
               document.documentElement.scrollWidth <= window.innerWidth + 1
           """))

    if vp == "desktop":
        c.true(f"[{vp}] bez vertikalniho preteceni stranky",
               page.evaluate("""() =>
                   document.documentElement.scrollHeight <= window.innerHeight + 1
               """))

    c.true(f"[{vp}] tlacitko Play dostupne",
           page.locator(".song-play").is_visible())

    selected = page.locator(".song-entry").first.inner_text()
    page.locator(".song-entry").first.click()
    page.locator(".song-play").click()
    page.wait_for_timeout(1200)
    c.true(f"[{vp}] skladba běží (menu skryté)", menu_hidden(page))
    c.true(f"[{vp}] tlačítko Stop aktivní", stop_enabled(page))
    for k in ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG"]:
        page.keyboard.press(k)
        page.wait_for_timeout(120)
    box = page.locator("#c").bounding_box()
    page.mouse.click(box["x"] + box["width"] * 0.1, box["y"] + box["height"] - 80)
    page.wait_for_timeout(200)
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek po Stop", menu_title(page), "Score 0")

    page.get_by_role("button", name="Back", exact=True).click()
    page.locator(".song-entry").first.wait_for()

    c.eq(f"[{vp}] návrat do katalogu",
         menu_title(page), "Song Select")

    c.eq(f"[{vp}] zachovaný výběr",
         page.locator('.song-entry[aria-pressed="true"]').inner_text(),
         selected)

    search = page.locator(".song-search")
    search.fill("nonexistent-test-song")
    c.eq(f"[{vp}] filtrování skladeb",
         page.locator(".song-entry").count(), 0)

    search.fill("")
    c.eq(f"[{vp}] obnovení seznamu",
         page.locator(".song-entry").count(), 10)


def scenario_own_song(pg, c, vp):
    page = pg.page
    page.goto(BASE)
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Create your own", exact=True).click()
    c.eq(f"[{vp}] Create your own", menu_title(page), "Create your own")
    page.get_by_role("button", name="Record", exact=True).click()
    page.wait_for_timeout(300)
    c.eq(f"[{vp}] Stop během nahrávání", page.inner_text("#stop"), "Stop recording")
    for k in ["KeyA", "KeyS", "KeyF", "KeyG"]:
        page.keyboard.press(k)
        page.wait_for_timeout(200)
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] návrat po nahrání", menu_title(page), "Create your own")
    c.eq(f"[{vp}] počet částí", page.inner_text("#menu p:has-text('Parts recorded')"), "Parts recorded: 1")
    page.get_by_role("button", name="Finish", exact=True).click()
    page.wait_for_timeout(150)
    c.eq(f"[{vp}] editor", menu_title(page), "Your song")
    page.get_by_role("button", name="Metal", exact=True).click()
    c.eq(f"[{vp}] styl přepne zvuk racku", page.evaluate(
        "import('/js/core/rack.js').then(m => m.rackInfo.preset)"), "Metal")
    page.get_by_role("button", name="Listen", exact=True).click()
    page.wait_for_timeout(400)
    c.eq(f"[{vp}] poslech", menu_title(page), "Playing…")
    page.get_by_role("button", name="Stop", exact=True).click()
    page.wait_for_timeout(150)
    c.eq(f"[{vp}] zpět do editoru", menu_title(page), "Your song")
    page.reload()
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('own'))")
    c.eq(f"[{vp}] nahrané části přežijí obnovení", page.inner_text("#menu p:has-text('Parts recorded')"), "Parts recorded: 1")
    page.get_by_role("button", name="Finish", exact=True).click()
    c.true(f"[{vp}] i zvolený styl", page.get_by_role("button", name="✓ Metal").is_visible())
    page.get_by_role("button", name="Play as a game", exact=True).click()
    page.wait_for_timeout(800)
    c.true(f"[{vp}] hra běží jako vlastní skladba", stop_enabled(page) and menu_hidden(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek vlastní skladby", menu_title(page), "Score 0")


def scenario_upload(pg, c, vp):
    page = pg.page
    workers = []
    page.on("worker", lambda w: workers.append(w.url))
    page.goto(BASE)
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Your own song", exact=True).click()
    with page.expect_file_chooser() as fc:
        page.get_by_role("button", name="Choose file", exact=True).click()
    fc.value.set_files(files=[{"name": "Kuba - My_beat.wav", "mimeType": "audio/wav", "buffer": WAV}])
    page.locator(".song-form").wait_for()
    c.eq(f"[{vp}] název podle souboru", [page.get_by_label("Title").input_value(), page.get_by_label("Artist").input_value()], ["My beat", "Kuba"])
    c.eq(f"[{vp}] hráč sdílení nevidí", page.get_by_label("Password").count(), 0)
    page.get_by_label("Title").fill("  ")
    page.get_by_label("Artist").fill("Kuba <b>")
    page.get_by_role("button", name="Hard", exact=True).click()
    page.get_by_role("button", name="Save", exact=True).click()
    c.eq(f"[{vp}] bez názvu neuloží", page.locator(".form-error").inner_text(), "Write the song title.")
    page.get_by_label("Title").fill("My beat 2")
    page.get_by_role("button", name="Save", exact=True).click()
    entry = page.locator(".song-entry.selected")
    entry.wait_for()
    where = lambda: [page.locator(f".{x}[aria-pressed='true']").inner_text() for x in ("difficulty-tab", "source-tab")] + [entry.locator("strong").inner_text()]
    c.eq(f"[{vp}] skladba je v Library pod Hard", where(), ["Hard", "Library", "My beat 2"])
    page.reload()
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Song Select", exact=True).click()
    entry.wait_for()
    c.eq(f"[{vp}] po obnovení je tam pořád a hra si pamatuje místo", where(), ["Hard", "Library", "My beat 2"])
    page.locator(".song-play").click()
    page.get_by_role("button", name="With vocals", exact=True).wait_for()
    c.eq(f"[{vp}] uložená skladba se načte", menu_title(page), "Kuba <b> – My beat 2")
    c.true(f"[{vp}] rozbor běží ve vlastním vlákně a uklidí po sobě", len(workers) == 2 and all("chartWorker" in w for w in workers) and not page.workers)
    page.get_by_role("button", name="With vocals", exact=True).click()
    page.wait_for_timeout(800)
    c.true(f"[{vp}] přehrávání nahrávky", menu_hidden(page) and stop_enabled(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek nahrávky", menu_title(page), "Score 0")
    page.get_by_role("button", name="Back", exact=True).click()
    page.locator(".song-remove").click()
    page.get_by_role("button", name="Remove", exact=True).click()
    page.locator(".song-carousel").wait_for()
    page.wait_for_function("document.querySelector('.song-count').textContent === '0 / 0 tracks'")
    c.eq(f"[{vp}] odebraná skladba zmizí", page.evaluate("import('/js/songs/myLibrary.js').then(m => m.listMine()).then(s => s.length)"), 0)


def scenario_shared_songs(pg, c, vp):
    """Správa skladeb pro všechny (/upload) s napodobeným serverem."""
    page, songs, seen = pg.page, [], []

    def api(route):
        r, path = route.request, route.request.url.split("/api/songs")[1]
        if r.method == "GET":
            return route.fulfill(json={"songs": songs}) if not path else route.fulfill(body=WAV)
        seen.append((r.method, path))
        if r.headers.get("authorization") != "Bearer spr%C3%A1vn%C3%A9-heslo":
            return route.fulfill(status=401, json={"error": "Wrong password."})
        if r.method == "DELETE":
            songs.clear()
        elif not path:
            songs.append({**json.loads(urllib.parse.unquote(r.headers["x-song"])), "id": "abc-1"})
            return route.fulfill(status=201, json={"id": "abc-1"})
        route.fulfill(status=204)

    page.route("**/api/songs**", api)
    page.goto(f"{BASE}?upload")
    with page.expect_file_chooser() as fc:
        page.get_by_role("button", name="Choose file", exact=True).click()
    fc.value.set_files(files=[{"name": "Anthem.wav", "mimeType": "audio/wav", "buffer": WAV}])
    page.get_by_role("button", name="Extreme", exact=True).click()
    page.get_by_label("Password").fill("spatne")
    save = page.get_by_role("button", name="Save", exact=True)
    save.click()
    c.eq(f"[{vp}] bez potvrzení práv se nic nepošle", seen, [])
    page.get_by_role("checkbox").check()
    save.click()
    page.locator(".form-error", has_text="Wrong password.").wait_for()
    c.eq(f"[{vp}] se špatným heslem se soubor neposílá", seen, [("POST", "/login")])
    page.get_by_label("Password").fill("správné-heslo")
    save.click()
    page.locator(".song-entry.selected", has_text="Anthem").wait_for()
    c.eq(f"[{vp}] skladba pro všechny je v seznamu", [songs[0]["title"], songs[0]["level"], seen[-1]], ["Anthem", 4, ("POST", "")])
    page.goto(BASE)
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('songs', 4, 'library'))")
    page.locator(".song-entry", has_text="Anthem").wait_for()
    c.eq(f"[{vp}] hráč ji odebrat nemůže", page.locator(".song-remove").count(), 0)
    page.locator(".song-play").click()
    page.get_by_role("button", name="With vocals", exact=True).wait_for()
    c.eq(f"[{vp}] a může ji hrát", menu_title(page), "Anthem")
    page.goto(f"{BASE}?upload")
    page.locator(".riff-action").first.wait_for()
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('songs', 4, 'library'))")
    page.locator(".song-remove").click()
    page.get_by_label("Password").fill("správné-heslo")
    page.get_by_role("button", name="Remove", exact=True).click()
    page.wait_for_function("document.querySelector('.song-count')?.textContent === '0 / 0 tracks'")
    c.eq(f"[{vp}] správce ji smaže", (songs, seen[-1]), ([], ("DELETE", "/abc-1")))


def start_first_song(page, base=None):
    page.goto(base or BASE)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Song Select", exact=True).click()
    page.locator(".song-play").click()
    page.wait_for_function("document.getElementById('menu').hidden")


def audio_time(page):
    return page.evaluate("import('/js/core/state.js').then(m => m.state.ac.currentTime)")


def scenario_pause(pg, c, vp):
    page = pg.page
    start_first_song(page)
    page.get_by_role("button", name="Pause", exact=True).click()
    c.eq(f"[{vp}] pauza", menu_title(page), "Paused")
    page.wait_for_timeout(200)
    before = audio_time(page)
    page.wait_for_timeout(400)
    c.eq(f"[{vp}] čas skladby v pauze stojí", audio_time(page), before)
    page.get_by_role("button", name="Settings", exact=True).click()
    c.eq(f"[{vp}] nastavení z pauzy", menu_title(page), "Settings")
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] Escape z nastavení vrací do pauzy", menu_title(page), "Paused")
    page.keyboard.press("Escape")
    c.true(f"[{vp}] Escape pokračuje ve hře", menu_hidden(page))
    c.eq(f"[{vp}] odpočet ještě neběží zvuk", audio_time(page), before)
    page.wait_for_timeout(2100)
    c.true(f"[{vp}] po odpočtu čas běží", audio_time(page) > before)
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] Escape pauzuje", menu_title(page), "Paused")
    page.get_by_role("button", name="Restart", exact=True).click()
    page.wait_for_function("document.getElementById('menu').hidden")
    c.true(f"[{vp}] restart běží", stop_enabled(page))
    page.keyboard.press("Escape")
    page.get_by_role("button", name="End song", exact=True).click()
    c.eq(f"[{vp}] konec z pauzy", menu_title(page), "Score 0")
    page.get_by_role("button", name="Play again", exact=True).click()
    page.wait_for_function("document.getElementById('menu').hidden")
    page.wait_for_timeout(300)
    c.true(f"[{vp}] po konci z pauzy jde hrát znovu", stop_enabled(page) and audio_time(page) > before)


def scenario_scoring(pg, c, vp):
    page = pg.page
    start_first_song(page)
    page.keyboard.press("KeyA")
    result = page.evaluate(AUTOPLAY, 4)
    c.eq(f"[{vp}] zásahy bez chyb (stisk v odpočtu se nepočítá)", (result["hits"], result["misses"]), (4, 0))
    c.eq(f"[{vp}] skóre čtyř Perfect", result["score"], 400)
    page.click("#stop")
    c.eq(f"[{vp}] výsledek", menu_title(page), "Score 400")
    c.true(f"[{vp}] nový rekord", page.get_by_text("New best score").is_visible())
    page.reload()
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Song Select", exact=True).click()
    c.true(f"[{vp}] rekord přežije obnovení", "400 (D)" in page.inner_text(".song-stats"))
    c.eq(f"[{vp}] známka v seznamu", page.locator(".song-grade").all_inner_texts(), ["D"])


def scenario_settings(pg, c, vp):
    page = pg.page
    page.goto(BASE)
    page.get_by_role("button", name="Settings", exact=True).click()
    size = page.viewport_size
    for width, height in [(1878, 920), (1366, 620), (1024, 768), (768, 954), (390, 664), (360, 640), (844, 340), (667, 331)]:
        page.set_viewport_size({"width": width, "height": height})
        c.eq(f"[{vp}] nastavení {width}×{height} bez posouvání", page.evaluate(
            "(m => [m.scrollHeight - m.clientHeight, m.scrollWidth - m.clientWidth].map(v => Math.max(0, v)))(document.querySelector('#menu'))"), [0, 0])
        c.eq(f"[{vp}] nastavení {width}×{height}: nic nepřečnívá", page.evaluate("""() => {
            const edge = document.querySelector('.setting-keys').getBoundingClientRect().right + 1;
            return [...document.querySelectorAll('.setting-keys *')].filter(n => n.getBoundingClientRect().right > edge).length;
        }"""), 0)
    page.set_viewport_size(size)
    page.get_by_role("slider", name="Timing offset").fill("50")
    page.get_by_role("slider", name="Note speed").fill("150")
    page.reload()
    page.get_by_role("button", name="Settings", exact=True).click()
    c.eq(f"[{vp}] nastavení přežije obnovení", page.locator(".setting output").all_inner_texts(),
         ["80 %", "50 %", "1.5×", "Auto", "+50 ms"])
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] Escape vrací domů", menu_title(page), "Riff Game")
    start_first_song(page)
    page.evaluate("""async () => {
        const { state } = await import('/js/core/state.js');
        const n = state.notes[0];
        await new Promise(done => { const id = setInterval(() => {
            if (state.ac.currentTime >= n.t + .05) { clearInterval(id); done() } }, 4) });
        dispatchEvent(new KeyboardEvent('keydown', { code: ['KeyA','KeyS','KeyD','KeyF','KeyG'][n.lane] }));
    }""")
    c.eq(f"[{vp}] posun časování: stisk o 50 ms později je Perfect", page.evaluate(
        "import('/js/core/state.js').then(m => m.state.perfects)"), 1)


def scenario_production(pg, c, vp):
    """Na produkční doméně nejsou schválené online skladby, výběr přesto musí být hratelný."""
    page = pg.page
    start_first_song(page, BASE.replace("127.0.0.1", PROD_HOST))
    c.true(f"[{vp}] produkce: skladba běží", stop_enabled(page))
    page.click("#stop")
    page.get_by_role("button", name="Back", exact=True).click()
    c.eq(f"[{vp}] produkce: nabízené zdroje", page.locator(".source-tab").all_inner_texts(),
         ["Game songs", "Popular", "Library"])
    c.eq(f"[{vp}] produkce: počet skladeb", page.locator(".song-entry").count(), 10)
    page.get_by_role("button", name="Popular", exact=True).click()
    c.eq(f"[{vp}] produkce: známé skladby", page.locator(".song-entry").count(), 10)
    page.locator(".song-play").click()
    choose = page.get_by_role("button", name="Choose file", exact=True)
    choose.wait_for()  # nejdřív se hledá uložený soubor v IndexedDB
    c.true(f"[{vp}] známá skladba nabídne výběr souboru", choose.is_visible())


def open_songs_list(page):
    page.goto(BASE)
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Song Select", exact=True).click()
    page.get_by_role("button", name="Easy", exact=True).click()
    page.get_by_role("button", name="Library", exact=True).click()
    page.wait_for_timeout(700)


def scenario_bundled_songs(pg, c, vp):
    page = pg.page
    c.eq(f"[{vp}] při startu se nenačetl žádný mp3", pg.mp3_requests(), [])
    open_songs_list(page)
    c.eq(f"[{vp}] nadpis seznamu úrovně", menu_title(page), "Song Select")
    c.eq(f"[{vp}] počet platných položek", page.locator(".song-entry").count(), 2)
    c.true(f"[{vp}] upozornění na přeskočenou položku", "1 song(s) skipped" in page.inner_text("#menu"))
    c.eq(f"[{vp}] v seznamu se ještě nenačetlo žádné audio", pg.mp3_requests(), [])
    page.locator(".song-entry").filter(has_text="Synthetic Click 120").click()
    page.locator(".song-play").click()
    page.wait_for_timeout(1500)
    c.eq(f"[{vp}] volby skladby", menu_title(page), SYNTH_LABEL)
    c.eq(f"[{vp}] načten jen vybraný mp3", len(pg.mp3_requests()), 1)
    page.get_by_role("button", name="With vocals", exact=True).click()
    page.wait_for_timeout(800)
    c.true(f"[{vp}] bundlovaná skladba běží", menu_hidden(page) and stop_enabled(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek bundlované skladby", menu_title(page), "Score 0")


def scenario_bundled_broken(pg, c, vp):
    page = pg.page
    open_songs_list(page)
    page.locator(".song-entry").filter(has_text="Missing audio test").click()
    page.locator(".song-play").click()
    page.wait_for_timeout(1200)
    c.eq(f"[{vp}] chybějící audio: chybová obrazovka", menu_title(page), "Something went wrong")
    c.true(f"[{vp}] chybová zpráva uvádí chybějící soubor", "audio file is missing" in page.inner_text("#menu"))
    c.eq(f"[{vp}] nabídka Try again a Back", page.locator("#menu button").all_inner_texts(), ["Try again", "Back"])
    c.true(f"[{vp}] chybějící audio se načetlo jen jednou", len(pg.mp3_requests()) == 1)


def scenario_songs_navigation_race(pg, c, vp):
    page = pg.page
    pending = []

    page.route("**/songs/index.json", lambda route: pending.append(route))
    page.goto(BASE)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Song Select", exact=True).click()
    page.get_by_role("button", name="Easy", exact=True).click()

    previous_title = "How to play"

    with page.expect_request("**/songs/index.json"):
        page.get_by_role("button", name="Library", exact=True).click()

    page.wait_for_timeout(200)
    assert len(pending) == 1, "Catalog request was not intercepted"

    c.true(f"[{vp}] catalog is loading",
           "Loading" in page.inner_text("#menu"))

    page.get_by_role("button", name="Back", exact=True).click()
    c.eq(f"[{vp}] Back during loading",
         menu_title(page), previous_title)

    with page.expect_response("**/songs/index.json"):
        pending[0].continue_()

    page.wait_for_timeout(1500)

    c.eq(f"[{vp}] stale catalog response ignored",
         menu_title(page), previous_title)


def check_taps(page, c, vp, view):
    """Klepnutí na každou strunu při nahrávání musí zapsat právě tu strunu."""
    page.goto(BASE)
    for name in ("Play", "Create your own", "Record"):
        page.get_by_role("button", name=name, exact=True).click()
    # Kamera dojede k hmatníku a pruhy se ustálí
    before = None
    for _ in range(30):
        lanes = page.evaluate("""async () => {
            const { laneAt } = await import('/js/ui/render.js');
            return Array.from({ length: innerWidth }, (_, x) => laneAt(x)).join('');
        }""")
        if lanes == before and "1" in lanes:
            break
        before = lanes
        page.wait_for_timeout(1000)
    points = page.evaluate("""async () => {
        const { laneAt } = await import('/js/ui/render.js');
        const lanes = Array.from({ length: innerWidth }, (_, x) => laneAt(x));
        return [0, 1, 2, 3, 4].map(l => (lanes.indexOf(l) + lanes.lastIndexOf(l)) / 2);
    }""")
    for x in points:
        page.mouse.click(x, page.viewport_size["height"] * .7)
    c.eq(f"[{vp}] {view}: klepnutí na struny", page.evaluate(
        "import('/js/core/state.js').then(m => m.state.rec.map(n => n.lane))"), [0, 1, 2, 3, 4])
    c.eq(f"[{vp}] {view}: počet not na pásku", page.inner_text("#rec-hint"), "5 notes on tape")


def scenario_stage(pg, c, vp):
    # Bez grafické karty 3D pohled vynutí jen kvalita High; malé okno drží softwarové kreslení použitelné
    pg.ctx.add_init_script("localStorage['riff.settings'] = '{\"graphics\":2}'")
    pg.page.set_viewport_size({"width": 480, "height": 320} if vp == "desktop" else {"width": 300, "height": 520})
    check_taps(pg.page, c, vp, "3D pódium")
    c.true(f"[{vp}] 3D pódium kreslí přes WebGL",
           pg.page.evaluate("!!document.getElementById('c').getContext('webgl2')"))


def scenario_flat(pg, c, vp):
    pg.ctx.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
            return type.startsWith('webgl') ? null : get.call(this, type, ...rest);
        };""")
    check_taps(pg.page, c, vp, "plochý pohled")


def scenario_accidentals(pg, c, vp):
    page = pg.page
    page.goto(BASE)
    for name in ("Play", "Create your own", "Record"):
        page.get_by_role("button", name=name, exact=True).click()
    page.wait_for_timeout(300)
    for hold, key in (("ArrowUp", "KeyA"), (None, "KeyS"), ("ArrowDown", "KeyD")):
        if hold:
            page.keyboard.down(hold)
        page.keyboard.press(key)
        if hold:
            page.keyboard.up(hold)
        page.wait_for_timeout(60)
    # Krátké klepnutí na posuvku ji nechá zapnutou, druhé ji vypne
    sharp = page.get_by_role("button", name="Sharp", exact=True)
    sharp.click()
    page.keyboard.press("KeyF")
    page.wait_for_timeout(60)
    c.eq(f"[{vp}] posuvka svítí", sharp.get_attribute("aria-pressed"), "true")
    sharp.click()
    page.keyboard.press("KeyG")
    c.eq(f"[{vp}] nahrané půltóny", page.evaluate(
        "import('/js/core/state.js').then(m => m.state.rec.map(n => n.midi))"), [65, 67, 68, 72, 74])
    page.click("#stop")
    page.get_by_role("button", name="Finish", exact=True).click()
    page.get_by_role("button", name="Part 1").click()
    chips = page.locator(".note-chip")
    c.eq(f"[{vp}] názvy tónů", chips.all_inner_texts(), ["E♯", "G", "A♭", "B♯", "D"])
    page.get_by_role("button", name="Copy", exact=True).click()
    page.get_by_role("button", name="Part 2").click()
    chips.nth(1).click()
    c.eq(f"[{vp}] úprava tónu", chips.nth(1).inner_text(), "G♯")
    page.get_by_role("button", name="Back", exact=True).click()
    c.eq(f"[{vp}] kopie nemění původní část", page.evaluate(
        "import('/js/core/state.js').then(m => m.state.clips.map(c => c[1].midi))"), [67, 68])
    with page.expect_download() as download:
        page.get_by_role("button", name="Export MIDI", exact=True).click()
    c.eq(f"[{vp}] název MIDI souboru", download.value.suggested_filename, "riff.mid")
    c.eq(f"[{vp}] hlavička MIDI", pathlib.Path(download.value.path()).read_bytes()[:4], b"MThd")


def scenario_rack(pg, c, vp):
    page = pg.page
    page.goto(BASE)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Guitar rack", exact=True).click()
    preset = lambda name: page.get_by_role("button", name=name, exact=True).get_attribute("aria-pressed")
    c.eq(f"[{vp}] výchozí předvolba", preset("Rock"), "true")
    page.get_by_role("button", name="Clean", exact=True).click()
    gain = page.get_by_role("slider", name="Amp Gain")
    c.eq(f"[{vp}] předvolba nastaví knoflík", gain.input_value(), "1")
    dial = page.locator(".rack-knob:has([aria-label='Amp Gain']) .dial").bounding_box()
    x, y = dial["x"] + dial["width"] / 2, dial["y"] + dial["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y - 80, steps=4)
    page.mouse.up()
    c.eq(f"[{vp}] tažení otočí knoflíkem o polovinu", gain.input_value(), "6")
    page.keyboard.press("ArrowRight")
    c.eq(f"[{vp}] knoflík z klávesnice", gain.input_value(), "6.1")
    c.eq(f"[{vp}] po úpravě nesvítí předvolba", preset("Clean"), "false")
    page.get_by_role("button", name="Overdrive on", exact=True).click()
    page.keyboard.press("KeyA")
    page.get_by_role("button", name="Play string S, note G", exact=True).click()
    c.eq(f"[{vp}] na rack jde brnkat klávesou i klepnutím", page.evaluate(
        "import('/js/core/state.js').then(m => m.state.flash.map(t => t > 0))"), [True, True, False, False, False])
    page.reload()
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Guitar rack", exact=True).click()
    c.eq(f"[{vp}] rack přežije obnovení", [gain.input_value(), page.get_by_role(
        "button", name="Overdrive on", exact=True).get_attribute("aria-pressed")], ["6.1", "true"])
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] Escape z racku", menu_title(page), "How to play")


RIVAL_KEYS = ["KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"]
VERSUS = "['score-1', 'score-2'].map(id => Number(document.getElementById(id).textContent))"


MUSIC_PLAYS = "import('/js/audio/lobby.js').then(m => m.lobbyTime() !== null)"


def wait_music(page, wanted):
    """wait_for_function na slib nečeká (bere ho jako splněný), proto vlastní smyčka."""
    for _ in range(80):
        if page.evaluate(MUSIC_PLAYS) == wanted:
            return
        page.wait_for_timeout(100)
    raise AssertionError(f"hudba: čekalo se na {wanted}")


def scenario_music(pg, c, vp):
    """Hudba v menu: začne sama nebo po prvním klepnutí, mlčí ve hře a v racku, jde vypnout i ztlumit panelem."""
    page = pg.page
    held = []
    page.route("**/lobby.mp3", lambda route: held.append(route))  # hudba ještě nehraje
    page.goto(BASE)
    toggle, volume = page.locator("#music-toggle"), page.locator("#music-volume")
    level = "import('/js/core/settings.js').then(m => m.settings.music)"
    toggle.click()
    held[0].continue_()
    page.unroute("**/lobby.mp3")
    wait_music(page, True)
    c.eq(f"[{vp}] první klepnutí na panel hudbu pustí, ne vypne", toggle.get_attribute("aria-pressed"), "true")
    volume.fill("80")
    c.eq(f"[{vp}] posuvník mění hlasitost", page.evaluate(level), 80)
    toggle.click()
    wait_music(page, False)
    c.eq(f"[{vp}] tlačítko hudbu vypne", [page.evaluate(level), volume.input_value()], [0, "0"])
    page.reload()
    c.eq(f"[{vp}] vypnutí si hra pamatuje", page.evaluate(level), 0)
    toggle.click()
    wait_music(page, True)
    c.eq(f"[{vp}] tlačítko hudbu zase zapne", page.evaluate(level) > 0, True)
    page.reload()
    wait_music(page, True)
    c.eq(f"[{vp}] povolená hudba začne sama", True, True)
    page.get_by_role("button", name="Play").click()
    wait_music(page, True)
    c.eq(f"[{vp}] hudba v menu hraje", True, True)
    page.get_by_role("button", name="Guitar rack").click()
    wait_music(page, False)
    c.eq(f"[{vp}] v racku mlčí", True, True)
    page.get_by_role("button", name="Back").click()
    wait_music(page, True)
    start_first_song(page)
    wait_music(page, False)
    c.eq(f"[{vp}] ve hře mlčí", True, True)
    c.eq(f"[{vp}] ve hře panel není", page.locator("#music-panel").is_visible(), False)
    page.locator("#stop").click()
    wait_music(page, True)
    c.eq(f"[{vp}] po skladbě pokračuje", True, True)
    page.evaluate("import('/js/core/settings.js').then(m => m.setSetting('music', 0))")
    wait_music(page, False)
    c.eq(f"[{vp}] hlasitost 0 ji vypne", True, True)


def scenario_duel(pg, c, vp):
    """Dva hráči na jednom zařízení: oddělené skóre, klávesy i dotyk, výsledek."""
    page = pg.page
    page.goto(BASE)
    page.get_by_role("button", name="Play").click()
    page.get_by_role("button", name="Multiplayer").click()
    page.get_by_role("button", name="Same device").click()
    page.get_by_role("button", name="Medium", exact=True).click()
    page.locator(".duel-songs .song-entry").nth(1).click()
    c.eq(f"[{vp}] vybraná skladba", page.locator(".duel-songs .selected strong").inner_text(), "Satellite")
    page.locator(".song-play").click()
    page.wait_for_function("document.querySelector('#menu').hidden")
    lanes = page.evaluate("""async () => {
        const { laneAt } = await import('/js/ui/render.js');
        await new Promise(done => setTimeout(done, 1200));
        return [...new Set(Array.from({ length: innerWidth }, (_, x) => laneAt(x)))].join('');
    }""")
    c.eq(f"[{vp}] dotyk rozliší deset strun zleva doprava", lanes, "0123456789")
    result = page.evaluate("""async keys => {
        const { state } = await import('/js/core/state.js');
        const rival = state.duel.rival;
        return new Promise(done => {
            const id = setInterval(() => {
                const n = rival.notes.find(n => !n.done && n.t <= state.ac.currentTime + .01);
                if (n) dispatchEvent(new KeyboardEvent('keydown', { code: keys[n.lane] }));
                if (rival.hits >= 4) { clearInterval(id); done([state.hits, rival.hits, state.score, rival.score > 0, state.misses > 0, rival.misses]) }
            }, 5);
        });
    }""", RIVAL_KEYS)
    c.eq(f"[{vp}] hráč 2 boduje sám za sebe", result, [0, 4, 0, True, True, 0])
    page.wait_for_function(f"({VERSUS})[1] > 0")
    c.eq(f"[{vp}] tabule ukazuje skóre obou", page.evaluate(f"({VERSUS}).map(v => v > 0)"), [False, True])
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] pauza funguje i v duelu", menu_title(page), "Paused")
    page.get_by_role("button", name="End song").click()
    c.eq(f"[{vp}] vítěz", menu_title(page), "Player 2 wins!")
    c.eq(f"[{vp}] sloupce výsledku", page.locator(".duel-result").count(), 2)
    page.get_by_role("button", name="Play again").click()
    page.wait_for_function("document.querySelector('#menu').hidden")
    page.wait_for_function(f"({VERSUS}).every(v => v === 0)")
    c.eq(f"[{vp}] odveta začíná od nuly", page.evaluate("import('/js/core/state.js').then(({ state: s }) => [s.score, s.duel.rival.score, s.duel.rival.misses])"), [0, 0, 0])
    page.locator("#stop").click()
    c.eq(f"[{vp}] remíza bez bodů", menu_title(page), "It is a draw!")
    page.get_by_role("button", name="Back").click()
    c.eq(f"[{vp}] zpět na výběr", menu_title(page), "Same device")
    name = lambda n: page.get_by_label(f"Player {n} name")
    name(1).fill("  Kuba ")
    name(1).press("Enter")
    name(2).fill("asdfghjklqwertz")
    c.eq(f"[{vp}] jméno se ořízne", [name(1).input_value(), name(2).input_value()], ["Kuba", "asdfghjklqwe"])
    page.reload()
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('localDuel'))")
    c.eq(f"[{vp}] jména přežijí obnovení", [name(1).input_value(), name(2).input_value()], ["Kuba", "asdfghjklqwe"])
    page.locator(".song-play").click()
    page.wait_for_function("document.querySelector('#name-1').textContent === 'Kuba'")
    c.eq(f"[{vp}] jméno na tabuli", page.locator("#name-2").inner_text(), "asdfghjklqwe")
    page.evaluate("import('/js/core/state.js').then(m => { m.state.score = 10 })")
    page.locator("#stop").click()
    c.eq(f"[{vp}] jméno ve výsledku", [menu_title(page), page.locator(".duel-result h2").all_inner_texts()], ["Kuba wins!", ["Kuba", "asdfghjklqwe"]])
    page.get_by_role("button", name="Back").click()
    page.get_by_role("button", name="Back").click()
    page.get_by_role("button", name="Back").click()
    start_first_song(page)
    page.keyboard.press("KeyH")
    c.eq(f"[{vp}] mimo duel tabule zmizí", page.locator("#versus").is_hidden(), True)


PLAYED = """window.played = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { played.push(this.buffer); return start.apply(this, a) };"""
# Názvy nahrávek, které od minule zazněly
HEARD = """async () => {
    await new Promise(done => setTimeout(done, 120));
    const { buffers } = await import('/js/audio/samples.js');
    return played.splice(0).map(b => Object.keys(buffers).find(n => buffers[n] === b)).filter(Boolean);
}"""


def scenario_button_sounds(pg, c, vp):
    """Zvuky tlačítek: každý druh tlačítka má svůj, struny v racku a ztlumená hra žádný."""
    page = pg.page
    page.add_init_script(PLAYED)
    page.goto(BASE, wait_until="networkidle")
    heard = lambda: page.evaluate(HEARD)
    page.get_by_role("button", name="Play").click()
    c.eq(f"[{vp}] tlačítko cvakne", heard(), ["button-click"])
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] návrat klávesou Escape", heard(), ["button-back"])
    page.locator("#music-toggle").click()
    c.eq(f"[{vp}] vypínač cvakne", heard(), ["button-toggle"])
    pad = page.locator(".pad").nth(2)
    page.keyboard.down("d")
    c.eq(f"[{vp}] klávesa promáčkne tlačítko struny", (pad.get_attribute("class"), heard()), ("pad down", ["string-3"]))
    page.keyboard.up("d")
    page.wait_for_function("!document.querySelector('.pad.down')")
    page.locator(".pad").nth(4).click()
    c.eq(f"[{vp}] kliknutí zahraje strunu", heard(), ["string-5"])
    page.get_by_role("button", name="Play").click()
    page.get_by_role("button", name="Guitar rack").click()
    heard()
    page.locator(".try-string").first.click()
    c.eq(f"[{vp}] struna v racku hraje sama", heard(), [])
    page.get_by_role("button", name="Back").click()
    page.get_by_role("button", name="Multiplayer").click()
    page.get_by_role("button", name="Same device").click()
    heard()
    page.locator(".song-play").click()
    c.eq(f"[{vp}] skladba má svůj začátek", heard(), ["button-start"])
    page.wait_for_function("document.querySelector('#menu').hidden")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Settings").click()
    c.eq(f"[{vp}] tlačítka zní i v pauze", heard(), ["button-click"])
    page.locator("#menu input").first.evaluate("n => { n.value = 0; n.dispatchEvent(new Event('input')) }")
    page.get_by_role("button", name="Back").click()
    c.eq(f"[{vp}] ztlumená hra mlčí", heard(), [])


def scenario_crowd(pg, c, vp):
    """Publikum reaguje na hru a výsledek, pódium na basy a na kliknutí."""
    page = pg.page
    pg.ctx.add_init_script("localStorage['riff.settings'] = '{\"graphics\":2}'")
    page.set_viewport_size({"width": 640, "height": 420} if vp == "desktop" else {"width": 300, "height": 520})
    page.add_init_script(PLAYED)
    page.goto(BASE, wait_until="networkidle")
    heard = lambda: page.evaluate(HEARD)
    page.wait_for_function("import('/js/ui/render.js').then(m => m.stageKindAt(innerWidth - 20, innerHeight - 60)).then(k => { window.kind = k }), window.kind")
    spots = page.evaluate("""async () => {
        const { stageKindAt } = await import('/js/ui/render.js'), out = {};
        for (let y = 60; y < innerHeight; y += 12) for (let x = innerWidth - 6; x > 0; x -= 14) {
            const el = document.elementFromPoint(x, y);
            if (el.id === 'menu') { const kind = stageKindAt(x, y); (out[kind] ??= []).push([x, y]) }
        }
        // Kamera se pohupuje: místo, které má kolem sebe stejný druh věci
        for (const [kind, list] of Object.entries(out)) out[kind] = list.find(([x, y]) => [[28, 0], [-28, 0], [0, 24], [0, -24]].every(([a, b]) => list.some(p => p[0] === x + a && p[1] === y + b))) ?? list[0];
        return out;
    }""")
    c.eq(f"[{vp}] v menu jde kliknout na reproduktor i člověka", ("cab" in spots, "person" in spots), (True, True))
    page.mouse.click(*spots["cab"])
    c.eq(f"[{vp}] reproduktor duní", heard()[:1], ["kick"])
    page.mouse.click(*spots["person"])
    c.eq(f"[{vp}] člověk v publiku zajásá", heard(), ["cheer-3"])
    # Publiku se podstrčí série zásahů a chyb; samotné počítání not hlídají jiné scénáře
    page.evaluate("""async () => {
        const { readyCrowd, crowdWatches } = await import('/js/ui/crowd.js');
        window.judge = (hit, n, at) => { for (let i = 0; i < n; i++) crowdWatches(0, hit, at) };
        readyCrowd(1); played.length = 0; judge(true, 10, 1000);
    }""")
    page.wait_for_function("played.length")
    c.eq(f"[{vp}] násobič rozjásá dav", "cheer-3" in heard(), True)
    page.evaluate("judge(true, 7, 20000); played.length = 0; judge(false, 1, 40000)")
    page.wait_for_function("played.length")
    c.eq(f"[{vp}] ztracené combo ho zklame", "aww" in heard(), True)
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('localDuel'))")
    page.locator(".song-play").click()
    page.wait_for_function("document.querySelector('#menu').hidden")
    kicks = page.evaluate("""async () => {
        const { heardKicks } = await import('/js/audio/beat.js'), before = heardKicks();
        await new Promise(done => setTimeout(done, 5000));
        return heardKicks() - before;
    }""")
    c.eq(f"[{vp}] pódium slyší kopák", 2 <= kicks <= 25, True)
    page.evaluate("""async () => {
        const { state } = await import('/js/core/state.js'), { finish } = await import('/js/ui/screens/results.js');
        state.duel = null; state.hits = state.notes.length; state.notes.forEach(n => { n.done = true });
        played.length = 0; finish();
    }""")
    page.wait_for_function("played.length")
    c.eq(f"[{vp}] výborný výsledek sklidí ovace", "ovation" in heard(), True)


def scenario_music_panel(pg, c, vp):
    """Panel hudby je na všech obrazovkách, kde hudba hraje, a nic nezakrývá."""
    page = pg.page
    size = page.viewport_size
    page.goto(BASE)
    sizes = [(1878, 920), (1281, 720), (1100, 700), (800, 900)] if vp == "desktop" else [(390, 700), (360, 640), (844, 340), (667, 331)]
    covered = []
    for name in ("home", "modes", "settings", "resumeSongs", "upload", "addForm", "duel", "localDuel"):
        if name == "addForm":
            with page.expect_file_chooser() as fc:
                page.get_by_role("button", name="Choose file", exact=True).click()
            fc.value.set_files(files=[{"name": "A.wav", "mimeType": "audio/wav", "buffer": WAV}])
            page.locator(".song-form").wait_for()
        else:
            page.evaluate(f"import('/js/ui/navigation.js').then(m => m.go('{name}'))")
        for width, height in sizes:
            page.set_viewport_size({"width": width, "height": height})
            page.wait_for_timeout(60)
            found = page.evaluate("""() => {
                const panel = document.querySelector('#music-panel'), a = panel.getBoundingClientRect();
                if (panel.hidden) return ['panel chybí'];
                if (a.left < 0 || a.right > innerWidth || a.bottom > innerHeight) return ['panel mimo obrazovku'];
                return [...document.querySelectorAll('#menu h1, #menu button:not(.song-entry), #menu input, #menu p, #menu select, #menu .song-carousel, #menu .duel-songs, #menu .setlist-tools, #menu .song-title, #menu .setting')].filter(n => {
                    const b = n.getBoundingClientRect();
                    return getComputedStyle(n).clipPath === 'none' && b.width > 2 && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
                }).map(n => n.className + ' ' + n.textContent.trim().slice(0, 20));
            }""")
            if found:
                covered.append(f"{name} {width}×{height}: {found}")
    c.eq(f"[{vp}] panel je všude a nic nezakrývá", covered, [])
    page.set_viewport_size(size)
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('settings'))")
    page.locator("#music-volume").evaluate("n => { n.value = 25; n.dispatchEvent(new Event('input')) }")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] posuvník v nastavení jde s panelem", page.locator(".setting output").nth(1).inner_text(), "25 %")
    page.evaluate("import('/js/ui/navigation.js').then(m => m.go('rack'))")
    page.wait_for_timeout(100)
    c.eq(f"[{vp}] v racku hudba mlčí, panel není", page.locator("#music-panel").is_visible(), False)


def scenario_two_windows(pg, c, vp):
    """Hra ve dvou oknech: hudba hraje jen v tom, které hráč používá."""
    first = pg.page
    first.goto(BASE)
    wait_music(first, True)
    second = pg.ctx.new_page()
    second.goto(BASE)
    wait_music(second, True)
    wait_music(first, False)
    c.eq(f"[{vp}] nové okno hudbu převezme", [first.evaluate(MUSIC_PLAYS), second.evaluate(MUSIC_PLAYS)], [False, True])
    first.locator("h1").click(force=True)
    wait_music(first, True)
    wait_music(second, False)
    c.eq(f"[{vp}] klepnutí ji vrátí do prvního", [first.evaluate(MUSIC_PLAYS), second.evaluate(MUSIC_PLAYS)], [True, False])
    second.close()


def scenario_keys(pg, c, vp):
    """Změna kláves v nastavení i v duelu; nová klávesa hraje, stará ne."""
    page = pg.page
    page.goto(BASE)
    caps = lambda player: page.locator(f"#menu .key-strip[data-player='{player}'] > *")
    page.get_by_role("button", name="Settings", exact=True).click()
    caps(0).nth(0).click()
    c.eq(f"[{vp}] čeká na klávesu", caps(0).nth(0).inner_text(), "?")
    page.keyboard.press("Enter")
    c.eq(f"[{vp}] Enter použít nejde", "cannot be used" in page.locator(".key-hint").inner_text(), True)
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] Escape jen zruší volbu", [menu_title(page), caps(0).nth(0).inner_text()], ["Settings", "A"])
    caps(0).nth(0).click()
    page.keyboard.press("q")
    c.eq(f"[{vp}] nová klávesa hráče 1", caps(0).all_inner_texts(), list("QSDFG"))
    page.reload()
    c.eq(f"[{vp}] volba přežije obnovení", caps(0).all_inner_texts(), list("QSDFG"))
    page.get_by_role("button", name="Play").click()
    page.get_by_role("button", name="Multiplayer").click()
    page.get_by_role("button", name="Same device").click()
    caps(1).nth(0).click()
    page.keyboard.press("s")
    c.eq(f"[{vp}] obsazená klávesa se prohodí", [caps(0).nth(1).inner_text(), caps(1).nth(0).inner_text()], ["H", "S"])
    page.locator(".song-play").click()
    page.wait_for_function("document.querySelector('#menu').hidden")
    pressed = page.evaluate("""async () => {
        const { state } = await import('/js/core/state.js');
        const out = [];
        for (const code of ['KeyA', 'KeyQ', 'KeyS', 'KeyH']) {
            const before = [state, state.duel.rival].map(p => [...p.flash]);
            dispatchEvent(new KeyboardEvent('keydown', { code }));
            out.push([state, state.duel.rival].flatMap((p, i) => p.flash.flatMap((v, lane) => v !== before[i][lane] ? [i * 5 + lane] : [])).join());
            await new Promise(done => setTimeout(done, 60));
        }
        return out;
    }""")
    c.eq(f"[{vp}] stará klávesa mlčí, nové hrají správnému hráči", pressed, ["", "0", "5", "1"])
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Settings").click()
    page.get_by_role("button", name="Reset keys").click()
    c.eq(f"[{vp}] výchozí klávesy", caps(0).all_inner_texts() + caps(1).all_inner_texts()[:4], list("ASDFGHJKL"))


def scenario_online_duel(pg, c, vp):
    """Online duel s napodobeným serverem: vstup odkazem, připravenost, společný start, skóre, odchod soupeře."""
    page, sockets, got = pg.page, [], []
    room = {"type": "room", "host": False, "song": {"level": 1, "index": 2}, "ready": False, "rival": {"ready": False}}

    def on_message(ws, raw):
        if raw == "hb":
            return
        m = json.loads(raw)
        got.append(m)
        if m["type"] == "ping":
            ws.send(json.dumps({"type": "pong", "sent": m["sent"], "now": time.time() * 1000}))
        elif m["type"] == "ready":
            ws.send(json.dumps({**room, "ready": m["value"], "rival": {**room["rival"], "ready": True}}))
            if m["value"]:
                ws.send(json.dumps({"type": "start", "at": time.time() * 1000 + 1500, "round": 1, "song": room["song"]}))
                ws.send(json.dumps(room))

    def serve(ws):
        sockets.append(ws)
        ws.on_message(lambda raw: on_message(ws, raw))
        ws.send(json.dumps(room))

    def refuse(ws):
        ws.close(code=4409, reason="refused")

    page.route_web_socket("**/api/room/AB2Z9*", serve)
    page.route_web_socket("**/api/room/FULL2*", refuse)
    page.goto(f"{BASE}?room=FULL2")
    page.get_by_role("heading", name="Room is full").wait_for()
    c.eq(f"[{vp}] plná místnost", menu_title(page), "Room is full")
    page.goto(f"{BASE}?room=ab2z9")
    page.locator(".ready-button").wait_for()
    c.eq(f"[{vp}] vstup odkazem", menu_title(page), "Online duel")
    c.eq(f"[{vp}] skladbu vybírá hostitel", [page.locator(".duel-songs .selected strong").inner_text(), page.locator(".duel-songs .song-entry").first.is_disabled()], ["Red Sneakers", True])
    you = page.get_by_label("Your name")
    you.press_sequentially("Ku")
    room["rival"]["name"] = "Bára\u202e<b>"
    sockets[-1].send(json.dumps(room))
    page.locator(".duel-player strong", has_text="Bára<b>").wait_for()
    you_typed = page.evaluate("[document.activeElement.value, document.activeElement.selectionStart]")
    c.eq(f"[{vp}] zpráva ze serveru nepřeruší psaní jména", you_typed, ["Ku", 2])
    page.keyboard.type("ba")
    page.keyboard.press("Enter")
    page.wait_for_timeout(100)
    c.eq(f"[{vp}] jméno se pošle soupeři", [m for m in got if m["type"] == "name"][-1:], [{"type": "name", "value": "Kuba"}])
    page.locator(".ready-button").click()
    page.wait_for_function("document.querySelector('#menu').hidden")
    left = page.evaluate("import('/js/core/state.js').then(({ state }) => state.t0 - state.ac.currentTime)")
    c.eq(f"[{vp}] začátek podle hodin serveru", 0 < left <= 1.6, True)
    c.eq(f"[{vp}] pauza není k dispozici", page.locator("#pause").is_disabled(), True)
    page.evaluate(AUTOPLAY, 2)
    sockets[-1].send(json.dumps({"type": "score", "score": 900, "combo": 9, "best": 9, "hits": 9, "perfects": 9}))
    page.wait_for_function(f"({VERSUS})[1] === 900")
    c.eq(f"[{vp}] jména na tabuli", [page.locator("#name-1").inner_text(), page.locator("#name-2").inner_text()], ["Kuba", "Bára<b>"])
    c.eq(f"[{vp}] skóre soupeře na tabuli", page.evaluate(VERSUS)[1], 900)
    page.wait_for_timeout(400)
    c.eq(f"[{vp}] vlastní skóre odesláno", any(m["type"] == "score" and m["hits"] >= 2 for m in got), True)
    page.keyboard.press("Escape")
    c.eq(f"[{vp}] Escape skladbu nezastaví", [menu_title(page), page.evaluate("import('/js/core/state.js').then(m => m.state.paused)")], ["Online duel", False])
    page.get_by_role("button", name="Give up").click()
    c.eq(f"[{vp}] čeká na soupeře", menu_title(page), "Bára<b> is still playing")
    page.wait_for_timeout(100)
    c.eq(f"[{vp}] výsledek odeslán", got[-1]["type"], "finish")
    sockets[-1].send(json.dumps({"type": "finish", "score": 9000, "combo": 0, "best": 30, "hits": 40, "perfects": 30}))
    page.get_by_role("heading", name="Bára<b> wins!").wait_for()
    c.eq(f"[{vp}] konečný výsledek", page.locator(".duel-score").all_inner_texts()[1], "9,000")
    page.get_by_role("button", name="Back to the room").click()
    sockets[-1].send(json.dumps({**room, "host": True, "rival": None}))
    page.locator(".invite-code").wait_for()
    c.eq(f"[{vp}] po odchodu soupeře zve dalšího", page.locator(".invite-code").inner_text(), "AB2Z9")
    before = len(sockets)
    sockets[-1].close(code=1011, reason="restart")
    page.get_by_text("Reconnecting").wait_for()
    page.locator(".ready-button").wait_for()  # soupeř je po návratu zpátky v místnosti
    c.eq(f"[{vp}] po výpadku se připojí znovu", len(sockets), before + 1)
    page.get_by_role("button", name="Back").click()
    c.eq(f"[{vp}] odchod uklidí adresu", [menu_title(page), "room" in page.url], ["Multiplayer", False])


SCENARIOS = {
    "hudba": scenario_music,
    "zvuky-tlacitek": scenario_button_sounds,
    "publikum": scenario_crowd,
    "panel-hudby": scenario_music_panel,
    "dve-okna": scenario_two_windows,
    "klavesy": scenario_keys,
    "duel": scenario_duel,
    "online-duel": scenario_online_duel,
    "navigace": scenario_navigation_and_game,
    "vlastni-skladba": scenario_own_song,
    "vlastni-soubor": scenario_upload,
    "spolecne-skladby": scenario_shared_songs,
    "katalog": scenario_bundled_songs,
    "poskozena-skladba": scenario_bundled_broken,
    "navigation-race": scenario_songs_navigation_race,
    "pauza": scenario_pause,
    "skore": scenario_scoring,
    "nastaveni": scenario_settings,
    "produkce": scenario_production,
    "pultony": scenario_accidentals,
    "rack": scenario_rack,
    "podium": scenario_stage,
    "bez-webgl": scenario_flat,
}


def main():
    global BASE, WAV
    parser = argparse.ArgumentParser(description="E2E testy (bez voleb se spustí všechny)")
    parser.add_argument("--viewport", choices=VIEWPORTS, action="append")
    parser.add_argument("--scenario", choices=SCENARIOS, action="append")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # konzole Windows
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Chybí playwright. Nainstalujte: pip install playwright && python3 -m playwright install chromium")
        return 2

    WAV = make_click_track_wav()
    server = Server(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{server.server_address[1]}/index.html"

    checks = Checks()
    all_errors = []
    expected_seen = 0
    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required",
                                                  f"--host-resolver-rules=MAP {PROD_HOST} 127.0.0.1"])
            except Exception as e:
                print(f"Chromium není nainstalován ({e}). Spusťte: python3 -m playwright install chromium")
                return 2
            for vp in args.viewport or VIEWPORTS:
                for name in args.scenario or SCENARIOS:
                    scenario = SCENARIOS[name]
                    print(f"\n[{vp}] {name}")
                    pg = Page(browser, vp)
                    try:
                        scenario(pg, checks, vp)
                    except Exception as e:
                        checks.failures.append(f"[{vp}] {name}: výjimka {e}")
                        print(f"  FAIL výjimka: {e}")
                    all_errors += [f"[{vp}] {name}: {x}" for x in pg.errors]
                    expected_seen += len(pg.expected)
                    pg.close()
            browser.close()
    finally:
        server.shutdown()

    print(f"\nKonzole: očekávaná hlášení z poškozených fixture: {expected_seen}")
    print("Konzole prohlížeče (neočekávané chyby a varování):", "žádné" if not all_errors else "")
    for e in all_errors:
        print("  ", e)
        checks.failures.append(e)
    print(f"\nE2E: {checks.count} kontrol, {len(checks.failures)} selhání")
    return 1 if checks.failures else 0


BASE = ""
WAV = b""

if __name__ == "__main__":
    sys.exit(main())
