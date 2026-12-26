"""End-to-end rendering, state, sharing and offline smoke tests.
Optional dev dependencies: pip install playwright && playwright install chromium
Usage: python tests/browser_test.py [--channel msedge] [--bundle path.html]
"""

import argparse
import json
import subprocess
import sys
from base64 import b64encode
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def serve():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT))) as http:
        t = Thread(target=http.serve_forever, daemon=True)
        t.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            t.join()


def run_suite(browser, url, tmp, web=False):
    context = browser.new_context(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
    p = context.new_page()
    p.set_default_timeout(7000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("requestfailed", lambda req: errors.append(str(req.failure) + " " + req.url[:128]))
    p.on("response", lambda r: errors.append(f"{r.status} {r.url[:100]}") if r.status >= 400 else None)
    p.goto(url)
    v = p.evaluate
    click = p.click
    key = p.keyboard.press

    def tab(name):
        click(f'.tabs [data-page="{name}"]')
        assert v("Flip.page") == name

    def board():
        return v("Flip.play.state().game.board.join('')")

    assert board() == "000000000"
    if web:
        p.wait_for_function("navigator.serviceWorker.controller !== null", timeout=20000)
        context.set_offline(True)
        p.reload(wait_until="load")
        assert board() == "000000000"
    # Explicit opt-in and master mute, including offline playback.
    p.evaluate("""() => {
      const create=window.Audio;
      window.Audio=function(src){ return window.testTrack=new create(src); }
    }""")
    click("#scene")
    assert v("!window.testTrack")
    click("#music")
    p.wait_for_function("window.testTrack && testTrack.currentTime > .05")
    assert v("testTrack.loop && testTrack.duration > 47")
    click("#close")
    click("#audio")
    assert v("testTrack.paused")
    click("#audio")
    p.wait_for_function("!testTrack.paused")
    click("#scene")
    click("#music")
    assert v("testTrack.paused")
    click("#close")
    click("#audio")
    for k, result in [("1", "110100000"), ("2", "111010000"), ("5", "010111010")]:
        key(k)
        assert board() == result, board()
        key("z")
        assert board() == "000000000"
    key("y")
    p.reload()
    assert board() == "010111010"
    click("#reset")
    for k in "13579":
        key(k)
    assert board() == "111111111"
    assert p.get_by_role("img", name="5 步", exact=True).is_visible()
    assert "成功" in p.inner_text("#goalName")
    click("#extra button")
    assert "每一步都在最短路上" in p.inner_text("#atlas h2")
    assert v("Flip.page==='atlas'")
    click("#traceBack")
    click("#reset")
    for k in "1252379":
        key(k)
    click("#extra button")
    click("#detour")
    assert p.input_value("#scrub") == "2"
    assert "4 → 5" in p.inner_text("#traceTip")
    click("#traceNext")
    with p.expect_download() as dl:
        click("#saveOrbit")
    orbit = tmp / "orbit.png"
    dl.value.save_as(orbit)
    assert v(
        """async b64=>{
      const g=Flip.cards.readPng(Uint8Array.from(atob(b64),s=>s.charCodeAt(0)));
      return g.start.join('')==='000000000' && g.target.join('')==='111111111' && !g.moves;
    }""",
        b64encode(orbit.read_bytes()).decode(),
    )
    click("#traceBack")
    for k in "zz":
        key(k)
    assert v("Flip.play.state().game.moves.length") == 5
    click("#reset")
    for k in "13579":
        key(k)
    click("#hint")
    assert v("Flip.play.state().mode") == "pattern"
    for i in range(9):
        if i:
            click("#hint")
        for _ in range(i + 1):
            click("#hint")
            click("#board .hinted")
        assert "成功" in p.inner_text("#goalName")
    click("#hint")
    assert p.locator(".passed").count() == 9
    click("#close")
    click("[data-mode=random]")
    random = board()
    click("#solve")
    click("#auto")
    p.wait_for_timeout(800)
    click("#hint")
    assert board() == random
    click("[data-mode=free]")
    click("#config")
    click('[data-side="5"]')
    click("#range [data-v=torus]")
    click('#field [data-v="3"]')
    click("#labels")
    click("#applyConfig")
    p.locator(".tile").first.click()
    assert board() == "1100110000000000000010000", board()
    p.locator(".tile").first.click()
    assert board().count("2") == 5
    key("z")
    key("z")
    assert board() == "0" * 25
    click("#config")
    click('[data-side="12"]')
    click("#applyConfig")
    assert p.locator(".tile").count() == 144
    click("#scene")
    click("[data-theme-pick=neon]")
    assert v("document.documentElement.dataset.theme") == "neon"
    click("#scene")
    click("[data-theme-pick=cube]")
    assert v("document.documentElement.dataset.theme") == "cube"
    tab("cube")
    assert p.locator("#net button").count() == 54
    click('[data-facecell="2"]')
    assert v("Array.from(document.querySelectorAll('#net [aria-pressed=true]')).length") == 15
    click("#cubeUndo")
    click("#cubeCanvas")
    assert p.locator('#net [data-v="1"]').count() != 20
    click("#cubeAgain")
    for _ in range(4):
        click("#cubeHelp")
        click("#net .sel")
    assert p.locator('#net [data-v="1"]').count() == 0
    for side in (2, 4):
        click(f'#cubeScale [data-v="{side}"]')
        assert p.locator("#net button").count() == 6 * side**2
        click("#cubeDemo")
        click("#cubeHelp")
    tab("make")
    click("#wipe")
    p.locator("#surface button").first.click()
    assert "可达" in p.inner_text("#quality")
    click("#undoPaint")
    click("#redoPaint")
    click("[data-stamp=glyph]")
    p.fill("#letter", "A")
    click("#stampChar")
    assert p.locator("#surface button").count() == 144
    click("#kind [data-v=graph]")
    click("#graphMode [data-v=add]")
    p.locator("#surface").click(position={"x": 70, "y": 45})
    assert p.locator("#surface button").count() == 8
    click("#graphMode [data-v=direct]")
    p.locator("#surface button").first.click()
    p.locator("#surface button").last.click()
    assert p.locator("#surface polygon").count() == 1
    click("#undoPaint")
    assert p.locator("#surface polygon").count() == 0
    click("[data-graph=arrow]")
    click("#tryPuzzle")
    original = v("GridSolver.pack(Flip.play.original())")
    click("#share")
    click("#qrToggle")
    assert p.locator("#postcard canvas.zoomQR").count() == 1
    click("#qrToggle")
    assert p.locator("#postcard canvas.share-card").count() == 1
    with p.expect_download() as dl:
        click("#saveCard")
    card = tmp / "card.png"
    dl.value.save_as(card)
    click("#fromCard")
    p.set_input_files("#importCard", card)
    p.wait_for_function("!document.getElementById('modal').open")
    assert v("GridSolver.pack(Flip.play.original())") == original
    click("#solve")
    click("#openLab")
    assert v("Flip.page") == "lab"
    click("#example")
    assert "无法抵达" in p.inner_text("#verdict")
    assert p.locator(".observer").count() == 8
    click('#proofLive [data-j="5"]')
    assert p.locator(".observer.highlight").count() == 2
    click("#seeMatrix")
    click("#nullDemo")
    assert p.locator('#choices [data-v="1"]').count() > 0
    click("#backProof")
    click("#fixGoal")
    assert "可以抵达" in p.inner_text("#verdict")
    assert p.is_enabled("#toHand")
    tab("atlas")
    click('#mapSize [data-v="4"]')
    click('[data-cell="0"]')
    assert "跨星域" in p.inner_text("#trip")
    click("#jump")
    click("#toGame")
    assert len(board()) == 16
    tab("lab")
    click("#benchTabs [data-v=sizes]")
    assert p.locator("#scaleGrid button").count() == 100
    assert p.locator("#scaleGrid [data-any=true]").count() == 57
    click("#sizeYear")
    assert "100%" in p.inner_text("#sizeFacts")
    p.fill("#rows", "2")
    p.fill("#cols", "3")
    click("#sizeQuery")
    assert "1 / 4" in p.inner_text("#sizeFacts")
    click('[data-length="5"]')
    click("#toExample")
    assert p.locator("#proofLive button").count() == 25
    click("#benchTabs [data-v=learn]")
    click("#trainGo")
    p.wait_for_function("document.getElementById('epoch').textContent.includes('200')", timeout=15000)
    assert "0 / 81" in p.inner_text("#accuracy")
    click("#sampleTrial")
    assert "错判" in p.inner_text("#sheet")
    click("#raceAgent")
    assert v("Flip.play.state().game.orig.ok && Flip.play.state().game.n===9")
    tab("lab")
    click("#compareAll")
    with p.expect_download() as dl:
        click("#exportRuns")
    report = tmp / "trials.json"
    dl.value.save_as(report)
    assert len(json.loads(report.read_text(encoding="utf8"))) == 4
    subprocess.run([sys.executable, str(ROOT / "research/verify.py"), str(report)], check=True)
    click('[data-test="3"]')
    assert "81 / 81" in p.inner_text("#accuracy")
    click("#sampleTrial")
    assert "所有格子都符合目标" in p.inner_text("#sheet")
    click("#close")
    click("#daily")
    click("#startDay")
    assert v("Flip.page==='play' && Flip.play.state().mode==='daily'")
    # Both desktop and narrow phone viewports, all main pages.
    for w, h in [(320, 568), (360, 640), (390, 844), (768, 1024), (1280, 720), (1920, 1080)]:
        p.set_viewport_size({"width": w, "height": h})
        for name in ["cube", "make", "atlas", "lab", "play"]:
            tab(name)
            assert v("document.documentElement.scrollWidth<=innerWidth"), (name, w)
            if name == "play" and w >= 360:
                assert v("document.documentElement.scrollHeight<=innerHeight+1"), (name, w, h)
                if w <= 720:
                    assert v(
                        "document.getElementById('under').getBoundingClientRect().bottom<=document.querySelector('.tabs').getBoundingClientRect().top"
                    ), (name, w, h)
    # Verify old preferences, all nine tiles and a nearly-complete campaign.
    p.evaluate("""() => {
       localStorage.clear();
       localStorage.setItem('flip-lab-v1',JSON.stringify({
         sound:false,theme:'neon',showLabels:true,passed:['3:cross:2:0','3:cross:2:1']
       }));
    }""")
    p.reload()
    assert v("!Flip.prefs.sound && Flip.prefs.labels && Flip.prefs.theme==='neon'")
    click("[data-mode=pattern]")
    assert "第 3 关" in p.inner_text("#goalName")
    click("#goal")
    assert p.locator(".passed").count() == 2
    click("#close")
    legacy = b64encode(json.dumps({"s": 4, "k": 2, "r": "cross", "b": "1" * 16}).encode()).decode()
    p.goto(url + "#state=" + legacy)
    p.wait_for_function("Flip.play.state().mode==='free' && Flip.play.state().game.n===4")
    assert board() == "1" * 16
    p.locator(".tile").first.click()
    assert board().count("0") == 3
    p.reload()
    assert board().count("0") == 3
    for route, selector in [
        ("learn", "#trainGo"),
        ("matrix", "#nullDemo"),
        ("proof", "#proofLive"),
        ("cube", "#net"),
        ("atlas-4", "#region"),
        ("make", "#surface"),
        ("play", "#device"),
    ]:
        p.goto(url + "#" + route)
        p.wait_for_selector(selector)
    assert board().count("0") == 3
    assert not errors, errors
    context.close()
    print("PASS", url[:90], flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--channel", default=None)
    ap.add_argument("--executable", default=None)
    ap.add_argument("--bundle", type=Path)
    ap.add_argument("--web", action="store_true")
    args = ap.parse_args()
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel=args.channel, executable_path=args.executable, headless=True
        )
        tmp = Path(temp)
        try:
            if args.web:
                with serve() as address:
                    run_suite(browser, address, tmp, True)
            else:
                run_suite(browser, (args.bundle or ROOT / "index.html").resolve().as_uri(), tmp)
        finally:
            browser.close()
