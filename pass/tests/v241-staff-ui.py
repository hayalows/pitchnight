"""Disposable Chromium staff rehearsal. No production data or credentials."""
import os, subprocess, time, urllib.request, urllib.error, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[2]
PORT=8798
ORIGIN=f"http://localhost:{PORT}"
ENV={**os.environ,"PASS_TEST_PORT":str(PORT),"PASS_BUNDLE_PREVIEW":"1","PASS_TEST_HOST":"localhost"}
server=subprocess.Popen(["node","pass/local-preview.mjs"],cwd=ROOT,env=ENV,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
password="Fictional owner passphrase 2026"
def api(action,body=None,cookie=None):
    h={"Content-Type":"application/json","Origin":ORIGIN}
    if cookie:h["Cookie"]=cookie
    req=urllib.request.Request(ORIGIN+"/api/pass/staff-auth/"+action,data=None if body is None else json.dumps(body).encode(),headers=h,method="GET" if body is None else "POST")
    try:r=urllib.request.urlopen(req,timeout=15)
    except urllib.error.HTTPError as e:r=e
    with r:return r.status,json.loads(r.read()),r.headers.get("Set-Cookie")
try:
    for _ in range(80):
        try:
            urllib.request.urlopen(ORIGIN+"/pass/team/",timeout=1).close()
            break
        except Exception:time.sleep(.25)
    else:raise RuntimeError("Preview unavailable")
    boot=api("bootstrap",{"username":"owner-test","password":password,"name":"Fictional Owner","email":"owner@example.invalid","key":"fictional-admin"})
    assert boot[0]==200,boot
    with sync_playwright() as pw:
        args={"headless":True}
        if os.name=="nt":args["channel"]="msedge"
        browser=pw.chromium.launch(**args)
        ctx=browser.new_context(viewport={"width":390,"height":844})
        page=ctx.new_page();errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        cdp=ctx.new_cdp_session(page);cdp.send("WebAuthn.enable")
        cdp.send("WebAuthn.addVirtualAuthenticator",{"options":{"protocol":"ctap2","transport":"internal","hasResidentKey":True,"hasUserVerification":True,"isUserVerified":True,"automaticPresenceSimulation":True}})
        page.goto(ORIGIN+"/pass/team/?auth=1")
        page.locator("#auth-user").fill("owner-test")
        page.locator("#auth-password").fill(password)
        page.locator("#auth-submit").click()
        page.locator("#staff-account-bar").wait_for(state="visible")
        page.locator("#staff-security").click()
        page.locator("#staff-security-dialog").wait_for(state="visible")
        page.locator("#staff-security-password").fill(password)
        with page.expect_response(lambda r:r.url.endswith("/staff-passkey-register-verify"),timeout=15000) as res:
            page.locator("#staff-passkey-add").click()
        assert res.value.status==200,res.value.text()
        page.locator("#staff-passkey-list").get_by_text("Passkey 1",exact=True).wait_for()
        page.locator("#staff-security-close").click()
        page.locator("#staff-lock").click()
        page.wait_for_url("**/pass/team/**")
        # Local preview needs auth=1 after a lock, because it otherwise enters legacy test mode.
        page.goto(ORIGIN+"/pass/team/?auth=1")
        page.locator("#staff-passkey-open").wait_for(state="visible")
        with page.expect_response(lambda r:r.url.endswith("/staff-passkey-verify"),timeout=15000) as res:
            page.locator("#staff-passkey-open").click()
        assert res.value.status==200,res.value.text()
        page.locator("#staff-account-bar").wait_for(state="visible")
        print("PASS native staff enrollment, quick lock, discoverable sign-in")
        page.locator("#team-access").click()
        page.locator("#invite-email").fill("scanner@example.invalid")
        page.locator("#invite-role").select_option("scanner")
        page.locator("#invite-form button[type=submit]").click()
        page.locator("#staff-confirm-dialog").wait_for(state="visible")
        page.locator("#staff-confirm-password").fill(password)
        with page.expect_response(lambda r:r.url.endswith("/staff-auth/invite") and r.status==201,timeout=15000) as invited:
            with page.expect_response(lambda r:r.url.endswith("/staff-stepup")) as res:
                page.locator("#staff-confirm-form button[type=submit]").click()
        assert res.value.status==200,res.value.text()
        assert invited.value.json()["email"]=="scanner@example.invalid",invited.value.text()
        page.locator("#invite-result").wait_for(state="visible")
        expect(page.locator("#invite-recipient")).to_have_text("scanner@example.invalid")
        page.locator("#team-close").click()
        print("PASS fresh confirmation in team-management modal")
        other=api("login",{"username":"owner-test","password":password})
        assert other[0]==200,other
        page.locator("#staff-security").click()
        page.locator("#staff-revoke-sessions").wait_for(state="visible")
        page.locator("#staff-security-password").fill(password)
        page.once("dialog",lambda d:d.accept())
        with page.expect_response(lambda r:r.url.endswith("/staff-revoke-sessions")) as res:
            page.locator("#staff-revoke-sessions").click()
        assert res.value.status==200,res.value.text()
        assert api("status",cookie=other[2].split(";")[0])[1]["account"] is None
        page.locator("#staff-security-password").fill(password)
        page.once("dialog",lambda d:d.accept())
        with page.expect_response(lambda r:r.url.endswith("/staff-passkey-remove")) as res:
            page.locator("#staff-passkey-list button").click()
        assert res.value.status==200,res.value.text()
        page.locator("#staff-passkey-list").get_by_text("No passkeys yet.").wait_for()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print("PASS other-session revocation, removal, 390px layout, no JavaScript errors")
        browser.close()
finally:
    server.terminate()
    try:server.wait(timeout=5)
    except subprocess.TimeoutExpired:server.kill()
    if server.stdout:print(server.stdout.read().decode(errors="replace")[-1600:])
