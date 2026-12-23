#!/usr/bin/env python3
"""End-to-end regresní testy v headless Chromiu.

Spuštění z kořene repozitáře:
    python3 tests/e2e/run_e2e.py

Závislosti (jen pro testy, ne pro aplikaci):
    pip install playwright
    python3 -m playwright install chromium

Skript sám spustí statický HTTP server na volném portu nad kořenem repozitáře
a ukončí ho na konci. Nepoužívá žádné dočasné soubory: testovací WAV
se generuje v paměti a předává prohlížeči přímo.
Návratový kód: 0 = vše prošlo, 1 = některý test selhal.
"""
import functools
import io
import math
import pathlib
import struct
import sys
import threading
import wave
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEWPORTS = {
    "desktop": {"viewport": {"width": 1200, "height": 800}},
    "mobile": {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True},
}


def make_wav_bytes(seconds=8, rate=22050):
    """Krátký WAV s rytmem, vytvořený v paměti."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        frames = bytearray()
        for i in range(seconds * rate):
            t = i / rate
            beat = t % 0.5
            v = 0.0
            if beat < 0.3:
                v += math.sin(2 * math.pi * (220 + (int(t * 2) % 4) * 55) * t) * 0.6 * math.exp(-beat * 12)
            if int(t * 2) % 2 == 1 and beat < 0.05:
                v += 0.8 * (2 * ((i * 7919) % 1000) / 1000 - 1)
            frames += struct.pack("<h", int(max(-1, min(1, v)) * 32000))
        w.writeframes(bytes(frames))
    return buf.getvalue()


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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


def new_page(browser, vp_name, checks):
    ctx = browser.new_context(**VIEWPORTS[vp_name])
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    return ctx, page, errors


def menu_title(page):
    return page.inner_text("#menu h1")


def menu_hidden(page):
    return page.evaluate("document.getElementById('menu').hidden")


def stop_enabled(page):
    return page.evaluate("!document.getElementById('stop').disabled")


def scenario_navigation_and_game(page, c, vp):
    page.goto(BASE)
    page.wait_for_timeout(500)
    c.eq(f"[{vp}] domovská obrazovka", menu_title(page), "Riff Game")
    c.true(f"[{vp}] plátno má šířku", page.evaluate("document.getElementById('c').clientWidth") > 0)
    page.click("button:text-is('Play')")
    c.eq(f"[{vp}] způsob hry", menu_title(page), "How to play")
    page.click("button:text-is('Levels')")
    c.eq(f"[{vp}] úrovně", menu_title(page), "Levels")
    page.click("button:text-is('Very easy')")
    c.eq(f"[{vp}] úroveň Very easy", menu_title(page), "Very easy")
    c.eq(f"[{vp}] počet tlačítek v úrovni", page.locator("#menu button").count(), 12)
    page.click("button:text-is('Game songs (no file needed)')")
    c.eq(f"[{vp}] herní skladby", menu_title(page), "Game songs")
    page.locator("#menu button").first.click()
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


def scenario_own_song(page, c, vp):
    page.goto(BASE)
    page.wait_for_timeout(500)
    page.click("button:text-is('Play')")
    page.click("button:text-is('Create your own')")
    c.eq(f"[{vp}] Create your own", menu_title(page), "Create your own")
    page.click("button:text-is('Record')")
    page.wait_for_timeout(300)
    c.eq(f"[{vp}] Stop během nahrávání", page.inner_text("#stop"), "Stop recording")
    for k in ["KeyA", "KeyS", "KeyF", "KeyG"]:
        page.keyboard.press(k)
        page.wait_for_timeout(200)
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] návrat po nahrání", menu_title(page), "Create your own")
    c.eq(f"[{vp}] počet částí", page.inner_text("#menu p:has-text('Parts recorded')"), "Parts recorded: 1")
    page.click("button:text-is('Finish')")
    page.wait_for_timeout(150)
    c.eq(f"[{vp}] editor", menu_title(page), "Your song")
    page.click("button:text-is('Delay: off')")
    page.wait_for_timeout(100)
    c.eq(f"[{vp}] přepnutí pedálu", page.locator("#menu button:has-text('Delay')").first.inner_text(), "Delay: on")
    page.click("button:text-is('Listen')")
    page.wait_for_timeout(400)
    c.eq(f"[{vp}] poslech", menu_title(page), "Playing…")
    page.click("#menu button:text-is('Stop')")
    page.wait_for_timeout(150)
    c.eq(f"[{vp}] zpět do editoru", menu_title(page), "Your song")
    page.click("button:text-is('Play as a game')")
    page.wait_for_timeout(800)
    c.true(f"[{vp}] hra běží jako vlastní skladba", stop_enabled(page) and menu_hidden(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek vlastní skladby", menu_title(page), "Score 0")


def scenario_upload(page, c, vp):
    page.goto(BASE)
    page.wait_for_timeout(500)
    page.click("button:text-is('Play')")
    page.click("button:text-is('Your own song')")
    with page.expect_file_chooser() as fc:
        page.click("button:text-is('Choose file')")
    fc.value.set_files(files=[{"name": "beat.wav", "mimeType": "audio/wav", "buffer": WAV}])
    page.wait_for_timeout(2500)
    c.eq(f"[{vp}] načtení souboru", menu_title(page), "Your own song")
    c.eq(f"[{vp}] volby po načtení", page.locator("#menu button").all_inner_texts(),
         ["With vocals", "Instrumental only", "Guitar only", "Separate guitar track", "Choose another file", "Back"])
    page.click("#menu button:text-is('With vocals')")
    page.wait_for_timeout(800)
    c.true(f"[{vp}] přehrávání nahrávky", menu_hidden(page) and stop_enabled(page))
    page.click("#stop")
    page.wait_for_timeout(200)
    c.eq(f"[{vp}] výsledek nahrávky", menu_title(page), "Score 0")


BASE = ""
WAV = b""


def main():
    global BASE, WAV
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Chybí playwright. Nainstalujte: pip install playwright && python3 -m playwright install chromium")
        return 2

    WAV = make_wav_bytes()
    handler = functools.partial(Quiet, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{server.server_address[1]}/index.html"

    checks = Checks()
    all_errors = []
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
                                       ("vlastní soubor", scenario_upload)]:
                    print(f"\n[{vp}] {name}")
                    ctx, page, errors = new_page(browser, vp, checks)
                    try:
                        scenario(page, checks, vp)
                    except Exception as e:
                        checks.failures.append(f"[{vp}] {name}: výjimka {e}")
                        print(f"  FAIL výjimka: {e}")
                    all_errors += [f"[{vp}] {name}: {x}" for x in errors]
                    ctx.close()
            browser.close()
    finally:
        server.shutdown()

    print("\nKonzole prohlížeče (chyby a varování):", "žádné" if not all_errors else "")
    for e in all_errors:
        print("  ", e)
        checks.failures.append(e)
    print(f"\nE2E: {checks.count} kontrol, {len(checks.failures)} selhání")
    return 1 if checks.failures else 0


if __name__ == "__main__":
    sys.exit(main())
