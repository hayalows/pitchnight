from playwright.sync_api import sync_playwright, expect
import os, json, pathlib
BASE=os.environ.get("OFFSCRIPT_TEST_URL","http://127.0.0.1:8787")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROME",r"C:\Program Files\Google\Chrome\Application\chrome.exe"),headless=True)
    for width in [320,390,1280]:
        page=browser.new_page(viewport={"width":width,"height":850},accept_downloads=True)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(BASE+"/connection/")
        expect(page.get_by_role("heading",name="Make room for connection.")).to_be_visible()
        page.get_by_role("button",name="Generate schedule").click()
        expect(page.locator("#unique")).to_have_text("360",timeout=15000)
        expect(page.locator("#repeat")).to_have_text("0")
        expect(page.locator("#group-list > article")).to_have_count(8)
        page.get_by_role("button",name="Next round").click()
        expect(page.locator("#round-title")).to_have_text("Round 2 of 3")
        page.get_by_role("button",name="Start timer").click()
        expect(page.get_by_role("button",name="Pause timer")).to_be_visible()
        page.get_by_role("button",name="Pause timer").click()
        with page.expect_download() as dl: page.get_by_role("button",name="Export schedule CSV").click()
        assert dl.value.suggested_filename=="offscript-schedule.csv"
        page.get_by_role("button",name="Connection demo").click()
        expect(page.locator("#mutual-result")).to_have_text("No mutual connection yet.")
        page.locator("#signal-a").check()
        expect(page.locator("#mutual-result")).to_have_text("No mutual connection yet.")
        page.locator("#signal-b").check()
        expect(page.locator("#mutual-result")).to_have_text("Both guests opted in. An introduction can be offered.")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),"horizontal overflow"
        assert not errors,errors
        page.screenshot(path=f"connection-ui-{width}.png",full_page=True)
        print("PASS",width,"schedule, round timer, CSV export, reciprocal demonstration, viewport")
        page.close()
    browser.close()
