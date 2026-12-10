from playwright.sync_api import sync_playwright, expect
import json, os
import os
base="http://127.0.0.1:"+os.environ.get("PASS_TEST_PORT","8794")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROME",r"C:\Program Files\Google\Chrome\Application\chrome.exe"),headless=True)
    page=browser.new_page(viewport={"width":320,"height":844})
    errors=[]; requests=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def fixture(route):
        requests.append(route.request.post_data_json)
        route.fulfill(status=401,content_type="application/json",body=json.dumps({"error":"That private code is invalid or expired. Check your booking message or ask the team for help."}))
    page.route("**/api/pass/access/open",fixture)
    page.goto(base+"/pass/")
    expect(page.locator("#key-form")).to_be_visible()
    assert page.locator("#key-form input").count()==1
    for width in [320,360,390,414,768,1280]:
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),width
    page.set_viewport_size({"width":390,"height":844})
    page.screenshot(path="v14-entry-fixture.png",full_page=True)
    page.locator("#private-code").fill("XXXX-XXXX-XXXX-XXXX")
    page.locator("#key-form button").click()
    expect(page.locator("#guest-status")).to_contain_text("invalid or expired")
    assert requests==[{"key":"XXXX-XXXX-XXXX-XXXX","includeDashboard":True}]
    assert not page.locator("#claim-manual").get_attribute("open")
    assert not page.locator("#recovery-panel").get_attribute("open")
    page.get_by_text("I have my link",exact=True).click()
    expect(page.locator("#claim-form")).to_be_visible()
    assert not errors,errors
    browser.close()
    print("PASS V1.4 browser UI: one-field code entry, six viewport widths, error feedback, legacy link retained; simulated invalid-code API response.",flush=True)
