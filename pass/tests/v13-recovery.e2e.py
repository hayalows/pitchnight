from playwright.sync_api import sync_playwright, expect
import json, os
import os
base="http://127.0.0.1:"+os.environ.get("PASS_TEST_PORT","8794")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROME",r"C:\Program Files\Google\Chrome\Application\chrome.exe"),headless=True)
    ctx=browser.new_context(viewport={"width":320,"height":800})
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    requests=[]
    def fake_request(route):
        requests.append(route.request.post_data_json)
        route.fulfill(status=202,content_type="application/json",body=json.dumps({"message":"If your access code and booking email match, a verification code will arrive shortly."}))
    def fake_verify(route):
        requests.append(route.request.post_data_json)
        route.fulfill(status=401,content_type="application/json",body=json.dumps({"error":"Invalid or expired verification code. Try again or contact the OffScript team."}))
    page.route("**/api/pass/recovery/request",fake_request)
    page.route("**/api/pass/recovery/verify",fake_verify)
    page.goto(base+"/pass/")
    page.get_by_text("I only have my access code",exact=True).click()
    for width in [320,360,390,414,768,1280]:
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),width
    page.set_viewport_size({"width":390,"height":844})
    page.screenshot(path="v13-recovery-entry.png",full_page=True)
    page.locator("#recovery-code").fill("AABB-CCDD")
    page.locator("#recovery-email").fill("fictional@example.invalid")
    page.locator("#recovery-request button").click()
    expect(page.locator("#recovery-verify")).to_be_visible()
    expect(page.locator("#recovery-request")).to_be_hidden()
    expect(page.locator("#recovery-message")).to_contain_text("If your access code and booking email match")
    page.screenshot(path="v13-recovery-verify.png",full_page=True)
    page.locator("#recovery-otp").fill("000000")
    page.locator("#recovery-verify button[type=submit]").click()
    expect(page.locator("#guest-status")).to_contain_text("Invalid or expired")
    expect(page.locator("#recovery-panel")).to_have_attribute("open","")
    assert not page.locator("#claim-manual").get_attribute("open")
    page.locator("#recovery-restart").click()
    expect(page.locator("#recovery-request")).to_be_visible()
    expect(page.locator("#recovery-verify")).to_be_hidden()
    assert page.locator("#recovery-otp").input_value()==""
    assert requests[0]=={"code":"AABB-CCDD","email":"fictional@example.invalid"}
    assert requests[1]["otp"]=="000000"
    assert not errors,errors
    ctx.close()
    browser.close()
    print("PASS recovery UI: responsive 320-1280, request, verification error, retry, no event code, correct payload. Mock transport; backend tested separately.",flush=True)
