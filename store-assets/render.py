"""Run with Python Playwright, Chromium and Pillow. CHROME optionally selects the browser."""
import json
import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlencode

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
FILES = ["Atlas.pdf", "River.jpg", "Coast.jpg", "Map.zip", "Field-notes.pdf", "Lake.jpg"]
URLS = ["https://files.example.org/" + name for name in FILES]


def batch(statuses, paused=False):
    items = {url: dict(status=s, reason="SERVER_FORBIDDEN" if s == "fail" else "")
             for url, s in zip(URLS, statuses, strict=True)}
    failures = [dict(url=url, label=name, reason="SERVER_FORBIDDEN")
                for url, name in zip(URLS, FILES) if items[url]["status"] == "fail"]
    return dict(running="active" in statuses, paused=paused, folder="Trips/Alps",
                stats=dict(total=len(FILES), ok=statuses.count("ok"), fail=len(failures)),
                entries=items, failedItems=failures, failed=len(failures), pendingResume=0)


def capture(browser, lang="en"):
    page = browser.new_page(viewport=dict(width=420, height=650), device_scale_factor=2,
                            reduced_motion="reduce")
    messages = json.loads((ROOT / "_locales" / lang / "messages.json").read_text(encoding="utf8"))
    strings = {k: v["message"] for k, v in messages.items()}

    def shot(name, theme, state=None, dash=False, settings=False):
        src = ROOT / "scripts" / ("dev-harness-dash.html" if dash else "dev-harness.html")
        source = src.read_text(encoding="utf8").replace(
            "window.chrome = {", f"Object.assign(MSGS, {json.dumps(strings)}); window.chrome = {{")
        page.route("**/dev-harness*.html*", lambda r: r.fulfill(
            content_type="text/html; charset=utf-8", body=source), times=1)
        page.set_viewport_size(dict(width=930 if dash else 420, height=740))
        page.emulate_media(color_scheme=theme)
        args = {"lang": lang}
        if state:
            args["full" if dash else "state"] = json.dumps(state)
        page.goto(src.as_uri() + "?" + urlencode(args))
        if not state:
            page.fill("#urls", "\n".join(URLS))
            if settings:
                page.click("#settingsToggle")
                page.click("#advancedLabel")
                page.fill("#folderName", "Trips/Alps")
                page.locator("#folderName").blur()
        elif dash:
            page.wait_for_selector(".row")
        else:
            page.wait_for_selector("#dashBtn")
        page.mouse.move(0, 0)
        element = page.locator(".dash-shell" if dash else "body")
        element.screenshot(path=HERE / (name + ".png"), animations="disabled")

    progress = ["ok"] * 3 + ["active"] * 2 + ["wait"]
    shot("popup-idle", "light")
    shot("popup-idle-settings", "dark", settings=True)
    shot("dashboard-running", "light", batch(progress), dash=True)
    shot("dashboard-failures", "dark", batch(["ok", "fail", "ok", "ok", "fail", "ok"]), dash=True)
    shot("popup-running", "dark", batch(progress))
    shot("popup-done", "light", batch(["ok"] * 6))
    page.close()


def export(browser):
    page = browser.new_page(viewport=dict(width=1400, height=800), device_scale_factor=2)
    targets = {
        "frames": [(f".frame:nth-of-type({i})", f"screenshot-{i}-1280x800") for i in range(1, 6)],
        "tiles": [(".marquee", "promo-marquee-1400x560"), (".small", "promo-small-440x280"),
                  ("#logo", "logo-300x300"), ("#store-icon", "store-icon-128x128")],
    }
    for source, items in targets.items():
        page.goto((HERE / (source + ".html")).as_uri())
        assert page.evaluate("Array.from(document.images).every(i => i.naturalWidth > 0)")
        for selector, name in items:
            page.locator(selector).screenshot(path=HERE / (name + ".png"), scale="css",
                                              omit_background=True)
    page.set_viewport_size(dict(width=1200, height=900))
    page.goto((HERE / "overview.html").as_uri())
    page.screenshot(path=HERE / "overview.png", full_page=True, scale="css")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as w:
        browser = w.chromium.launch(executable_path=os.getenv("CHROME"))
        if "--art-only" not in sys.argv:
            capture(browser)
        export(browser)
        browser.close()
    for options in [[], ["--check"]]:
        subprocess.run([sys.executable, str(HERE / "flatten.py"), *options], check=True)
