"""Simulate delayed scenes, a failed music download, retry and offline play.

Run with python tests/offline_test.py [--channel msedge].
Only a project-local HTTP server and a fresh temporary browser profile are used.
"""
import argparse
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Lock, Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def run(browser):
    release = Event()
    unavailable = {"/art/sky.webp", "/art/orbit.mp3"}
    requests = Counter()
    lock = Lock()

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            path = self.path.split("?")[0]
            if path.endswith((".webp", ".mp3")):
                with lock:
                    requests[path] += 1
                if not release.wait(25) or path in unavailable:
                    self.send_error(503, "Simulated media outage")
                    return
            super().do_GET()

    context = browser.new_context(reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{server.server_port}/"
            page.goto(url, wait_until="domcontentloaded")
            page.wait_for_function("!!navigator.serviceWorker.controller && Flip.offline.state==='core'")
            assert requests and not release.is_set()
            for key in "13579":
                page.keyboard.press(key)
            assert "成功" in page.inner_text("#goalName")
            release.set()
            page.wait_for_function("Flip.offline.state==='partial'")
            page.click("#help")
            assert "部分场景" in page.inner_text("#cacheStatus")
            assert page.is_visible("#cacheRetry")
            page.click("#close")
            # The two failed downloads cannot prevent this reload.
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            assert "成功" in page.inner_text("#goalName")
            page.click("#reset")
            page.keyboard.press("5")
            assert page.evaluate("Flip.play.state().game.board.join('')") == "010111010"
            context.set_offline(False)
            page.wait_for_function("Flip.offline.state==='partial'")
            page.click("#help")
            before = requests.copy()
            unavailable.clear()
            page.click("#cacheRetry")
            page.wait_for_function("Flip.offline.state==='complete'")
            assert requests - before == Counter({"/art/sky.webp": 1, "/art/orbit.mp3": 1})
            assert not page.is_visible("#cacheRetry")
            assert "离线就绪" in page.inner_text("#cacheStatus")
            context.set_offline(True)
            page.goto(url + "index.html?test=1#cube")
            assert page.locator("#net button").count() == 54
            assert page.evaluate("""async () => {
                const res = await fetch("art/orbit.mp3", {headers:{Range:"bytes=80-99"}});
                return res.status===206 && (await res.arrayBuffer()).byteLength===20;
            }""")
            assert not errors, errors
            print("PASS delayed scenes, partial-cache play, selective retry, offline cube and audio")
        finally:
            release.set()
            context.close()
            server.shutdown()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--channel", default=None)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.parse_args().channel, headless=True)
        try:
            run(browser)
        finally:
            browser.close()
