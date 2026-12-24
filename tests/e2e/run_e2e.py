#!/usr/bin/env python3
"""End-to-end regresní testy v headless Chromiu (desktop + mobil).

Spuštění z kořene repozitáře:
    python3 tests/e2e/run_e2e.py

Závislosti (jen pro testy, ne pro aplikaci):
    pip install playwright
    python3 -m playwright install chromium

Skript spustí statický HTTP server na volném portu nad kořenem repozitáře a ukončí ho.
Požadavky na /songs/ se mapují na tests/fixtures/songs/, takže testy neovlivní skutečný katalog
songs/ a nepoužívají žádné dočasné soubory. Testovací WAV se generuje v paměti.
Návratový kód: 0 = vše prošlo, 1 = selhání, 2 = chybí prohlížeč nebo Playwright.
"""
import functools
import pathlib
import subprocess
import sys
import threading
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


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        clean = path.split("?", 1)[0]
        if clean.startswith("/songs/"):
            return str(FIXTURE_SONGS / clean[len("/songs/"):])
        return super().translate_path(path)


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
        self.page = self.ctx.new_page()
        self.errors = []
        self.expected = []
        self.requests = []
        self.page.on("request", lambda r: self.requests.append(r.url))
        self.page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        self.page.on("console", self._console)

    def _console(self, m):
        if m.type == "warning" and m.text.startswith("[songs]"):
            self.expected.append(m.text)  # záměrná hlášení o přeskočených položkách katalogu
        elif m.type == "error" and "Failed to load resource" in m.text and "/audio.mp3" in m.location.get("url", ""):
            self.expected.append(m.text)  # záměrné 404 pro skladbu s chybějícím audiem
        elif m.type in ("error", "warning"):
            self.errors.append(f"console.{m.type}: {m.text}")

    def mp3_requests(self):
        return [u for u in self.requests if u.endswith(".mp3")]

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
    page.get_by_role("button", name="Delay: off", exact=True).click()
    page.wait_for_timeout(100)
    c.eq(f"[{vp}] přepnutí pedálu", page.locator("#menu button:has-text('Delay')").first.inner_text(), "Delay: on")
    page.get_by_role("button", name="Listen", exact=True).click()
    page.wait_for_timeout(400)
    c.eq(f"[{vp}] poslech", menu_title(page), "Playing…")
    page.get_by_role("button", name="Stop", exact=True).click()
    page.wait_for_timeout(150)
    c.eq(f"[{vp}] zpět do editoru", menu_title(page), "Your song")
    page.get_by_role("button", name="Play as a game", exact=True).click()
    page.wait_for_timeout(800)
    c.true(f"[{vp}] hra běží jako vlastní skladba", stop_enabled(page) and menu_hidden(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek vlastní skladby", menu_title(page), "Score 0")


def scenario_upload(pg, c, vp):
    page = pg.page
    page.goto(BASE)
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("button", name="Your own song", exact=True).click()
    with page.expect_file_chooser() as fc:
        page.get_by_role("button", name="Choose file", exact=True).click()
    fc.value.set_files(files=[{"name": "beat.wav", "mimeType": "audio/wav", "buffer": WAV}])
    page.wait_for_timeout(2500)
    c.eq(f"[{vp}] načtení souboru", menu_title(page), "Your own song")
    c.eq(f"[{vp}] volby po načtení", page.locator("#menu button").all_inner_texts(),
         ["With vocals", "Instrumental only", "Guitar only", "Separate guitar track", "Choose another file", "Back"])
    page.get_by_role("button", name="With vocals", exact=True).click()
    page.wait_for_timeout(800)
    c.true(f"[{vp}] přehrávání nahrávky", menu_hidden(page) and stop_enabled(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek nahrávky", menu_title(page), "Score 0")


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


def main():
    global BASE, WAV
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Chybí playwright. Nainstalujte: pip install playwright && python3 -m playwright install chromium")
        return 2

    WAV = make_click_track_wav()
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{server.server_address[1]}/index.html"

    checks = Checks()
    all_errors = []
    expected_seen = 0
    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
            except Exception as e:
                print(f"Chromium není nainstalován ({e}). Spusťte: python3 -m playwright install chromium")
                return 2
            for vp in VIEWPORTS:
                for name, scenario in [("navigace a hra", scenario_navigation_and_game),
                                       ("vlastní skladba", scenario_own_song),
                                       ("vlastní soubor", scenario_upload),
                                       ("bundlované skladby", scenario_bundled_songs),
                                       ("poškozená skladba", scenario_bundled_broken),
                                       ("navigation race", scenario_songs_navigation_race)]:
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
