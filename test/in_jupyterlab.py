"""The real JupyterLab in a real browser: press the button, run a long cell, listen to what the page plays."""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).parent
work = pathlib.Path(tempfile.mkdtemp())
cells = [("markdown", "# Tea notes\n\nYour *coffee* is ready. The cup is **hot**.\n\n- first point\n- second point"),
         ("code", "import time\ntime.sleep(3)\nprint('cups: 3')"), ("code", "time.sleep(3)\ncups + 1"), ("code", "7 * 6")]
nb = {"nbformat": 4, "nbformat_minor": 5, "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3"}}, "cells": [
    {"id": f"c{i}", "cell_type": t, "metadata": {}, "source": s, **({"outputs": [], "execution_count": None} if t == "code" else {})} for i, (t, s) in enumerate(cells)]}
(work / "tea.ipynb").write_text(json.dumps(nb))
settings = work / "settings" / "kanti-tts-jupyterlab"
settings.mkdir(parents=True)
(settings / "plugin.jupyterlab-settings").write_text('{"seconds": 2}')
server = subprocess.Popen([sys.executable, "-m", "jupyterlab", "--no-browser", "--port=8899", "--ServerApp.token=", "--allow-root"], cwd=work,
                          env={**os.environ, "JUPYTERLAB_SETTINGS_DIR": str(work / "settings")}, stdout=open("lab.log", "w"), stderr=subprocess.STDOUT)
try:
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:8899/api")
            break
        except OSError:
            time.sleep(1)
    with sync_playwright() as p:
        browser = getattr(p, sys.argv[1] if len(sys.argv) > 1 else "chromium").launch()
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        page.on("console", lambda m: errors.append(m.text) if "anti" in m.text and m.type == "error" else None)
        page.add_init_script("""window.heard = []; const old = AudioBufferSourceNode.prototype.start
          AudioBufferSourceNode.prototype.start = function (...a) { heard.push(this.buffer.duration); return old.apply(this, a) }""")
        page.goto("http://127.0.0.1:8899/lab/tree/tea.ipynb?reset")
        page.wait_for_selector(".jp-Notebook .jp-RenderedMarkdown h1", timeout=60000)
        page.wait_for_function("window.kantiVoice")
        want = (here / "expected.txt").read_text().split("\n")
        got = page.evaluate("""async (lines) => { const out = []; for (const [i, l] of lines.entries()) { const b = new Uint8Array((await kantiVoice.say(l)).buffer)
          let h = 0x811c9dc5; for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0; out.push(`${i + 1} ${b.length / 2} ${h}`) } return out }""", (here / "sentences.txt").read_text().splitlines())
        assert got == want[: len(got)] and len(got) == 50
        print("50 of 50 sentences match, sample for sample")
        heard = lambda: page.evaluate("heard.length")
        button = page.locator('.jp-NotebookPanel-toolbar [title^="Read this cell aloud"]').first
        page.locator(".jp-RenderedMarkdown p").first.click()
        try:
            button.click(timeout=9000)
        except Exception:
            page.screenshot(path="lab.png")
            print(page.locator(".jp-NotebookPanel-toolbar").first.inner_html()[-3000:])
            raise
        page.wait_for_function("heard.length >= 4", timeout=15000)
        page.screenshot(path="lab.png")
        print("the button read a text cell:", page.evaluate("heard"))
        button.click()
        page.wait_for_function("!kantiVoice.busy()", timeout=2000)
        print("a second press stops it")
        n = heard()
        page.locator(".jp-CodeCell .cm-content").nth(0).click()
        page.keyboard.press("Shift+Enter")
        page.wait_for_function(f"heard.length > {n}", timeout=30000)
        print("a long cell: one sentence of", page.evaluate("heard.at(-1)"), "seconds")
        page.wait_for_function("!kantiVoice.busy()", timeout=15000)
        n = heard()
        page.keyboard.press("Shift+Enter")
        page.wait_for_function(f"heard.length > {n + 1}", timeout=30000)
        print("a long cell that failed: two sentences")
        page.screenshot(path="lab-error.png")
        page.wait_for_function("!kantiVoice.busy()", timeout=15000)
        n = heard()
        page.locator(".jp-CodeCell .cm-content").nth(2).click()
        page.keyboard.press("Control+Enter")
        page.wait_for_selector(".jp-OutputArea-output >> text=42")
        time.sleep(1)
        assert heard() == n, "a short cell must stay silent"
        page.keyboard.press("Escape")
        page.keyboard.press("Alt+k")
        page.wait_for_function(f"heard.length > {n}", timeout=9000)
        print("a short cell is silent, Alt K reads its result")
        assert not errors, errors
        browser.close()
    print("JupyterLab: PASS")
finally:
    server.terminate()
