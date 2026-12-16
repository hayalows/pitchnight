"""Guest code correction: Python Playwright against the local disposable Pass Worker only."""
import os
import socket
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[2]
sim_dir = repo / "pass" / "tests" / "night-sim"
sys.dont_write_bytecode = True
sys.path.insert(0, str(sim_dir))
from harness import Sim, Ev

def exercise(browser, sim, w, h):
    sim.clock("2027-01-15T17:55:00Z")
    event = Ev(sim, f"guest-entry-{w}")
    assert event.create(title="Entry rehearsal", edition="QA", venue="Fixture only",
                        eventDate="2027-01-15", opensAt="2027-01-15T18:00",
                        endsAt="2027-01-15T23:00").get("event")
    guest = event.issue("Fictional Guest", "+12025550100", 0, ref=f"QA-{w}")[0]
    ctx = browser.new_context(viewport={"width":w, "height":h},
                              is_mobile=w < 500, has_touch=w < 500, reduced_motion="reduce")
    def assets(route):
        path = urlparse(route.request.url).path
        if not route.request.url.startswith(sim.O + "/"):
            return route.abort()
        if path in ("/assets/fonts/anton-props.woff2", "/assets/fonts/space-grotesk-props.woff2") and (repo / path.lstrip("/")).is_file():
            return route.fulfill(body=(repo / path.lstrip("/")).read_bytes(), content_type="font/woff2")
        route.continue_()

    ctx.route("**/*", assets)
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda err: errors.append(str(err)))
    pg.goto(sim.O + "/pass/")
    pg.evaluate("()=>document.fonts.ready")
    field = pg.locator("#private-code")
    button = pg.locator("#key-form button[type=submit]")
    note = pg.locator("#guest-status")
    original = field.get_attribute("aria-describedby")
    field.fill("0000-0000-0000-0000")
    for _ in range(2):
        with pg.expect_response(lambda r:r.url.endswith("/access/open") and r.status == 401):
            button.click()
        expect(note).to_contain_text("invalid")
        expect(field).to_be_focused()
        expect(field).to_have_attribute("aria-invalid", "true")
        assert field.get_attribute("aria-describedby").split().count(note.get_attribute("id")) == 1
        expect(button).to_be_enabled()
        box = button.bounding_box()
        assert note.bounding_box()["y"] >= box["y"] + box["height"] - 1
        expect(field).to_be_in_viewport(ratio=0.95)
        expect(note).to_be_in_viewport(ratio=0.9)

    field.fill("WWWW-WWWW-WWWW-WWWW")
    expect(note).to_be_hidden()
    assert not field.get_attribute("aria-invalid")
    assert field.get_attribute("aria-describedby") == original
    endpoint = "**/api/pass/access/open"
    pg.route(endpoint, lambda route: route.abort("failed"), times=1)
    button.click()
    expect(note).to_contain_text("Connection interrupted")
    expect(field).to_be_focused()
    assert not field.get_attribute("aria-invalid")
    field.fill("0000-0000-0000-0000")
    expect(note).to_be_hidden()

    # Reproduce an old response arriving after the guest corrected their code.
    def delayed(route):
        field.fill(guest["key"])
        route.fulfill(status=401, json={"error":"Rejected old code"})
    pg.route(endpoint, delayed, times=1)
    with pg.expect_response(lambda r:r.url.endswith("/access/open") and r.status == 401):
        button.click()
    expect(button).to_be_enabled()
    expect(note).to_be_hidden()
    assert not field.get_attribute("aria-invalid")
    assert field.get_attribute("aria-describedby") == original
    field.press("Enter")
    expect(pg.locator("#ticket-person")).to_contain_text(guest["name"])
    expect(note).to_contain_text("Pass opened")
    expect(note).to_be_visible()
    pg.locator("#refresh-event").click()
    expect(note).to_contain_text("Event refreshed")
    expect(note).to_be_visible()
    # Text scaling, not pinch zoom: keep all four tabs visible and operable.
    pg.add_style_tag(content="html{font-size:200%!important}")
    for pane in ("live", "connect", "history", "ticket"):
        tab = pg.locator(f'[data-guest-pane="{pane}"]')
        tab.click(timeout=3500)
        expect(tab).to_have_attribute("aria-pressed", "true")
        expect(pg.locator(f'[data-guest-view="{pane}"]:visible')).to_be_visible()
        assert pg.evaluate("""() => {
          const root = document.documentElement;
          const nav = document.querySelector('.px-tabs');
          const buttons = [...nav.querySelectorAll('[data-guest-pane]')];
          return root.scrollWidth <= root.clientWidth + 1 &&
            nav.scrollWidth <= nav.clientWidth + 1 && buttons.length === 4 &&
            buttons.every(button => {
              const rect = button.getBoundingClientRect();
              return rect.left >= -1 && rect.right <= root.clientWidth + 1 &&
                rect.width >= 44 && rect.height >= 44 &&
                button.scrollWidth <= button.clientWidth + 1;
            });
        }"""), (w, h, pane, "200% text")
    assert not errors, errors
    ctx.close()
    print(f"PASS {w}x{h}: inline correction, offline, late rejection, retry, dashboard status and all tabs at 200% text", flush=True)

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
server = subprocess.Popen(["node", str(sim_dir / "sim-preview.mjs")],
                          env={**os.environ, "PORT": str(port)}, stdout=subprocess.PIPE, text=True)
try:
    assert server.stdout.readline().startswith("sim on")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("OFFSCRIPT_CHROME"))
        for width, height in [(320,568), (390,844), (414,896), (768,1024), (1366,768), (1440,900)]:
            exercise(browser, Sim(port), width, height)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)

