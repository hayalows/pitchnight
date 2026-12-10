"""Disposable browser/API rehearsal. No production data or credentials."""
import json, os, subprocess, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
PORT=8797
ORIGIN=f"http://localhost:{PORT}"
ENV={**os.environ,"PASS_TEST_PORT":str(PORT),"PASS_BUNDLE_PREVIEW":"1","PASS_TEST_HOST":"localhost"}
server=subprocess.Popen(["node","pass/local-preview.mjs"],cwd=ROOT,env=ENV,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
def call(path,body,headers=None,expected=200):
    h={"Content-Type":"application/json","Origin":ORIGIN,**(headers or {})}
    req=urllib.request.Request(ORIGIN+"/api/pass/"+path,data=None if body is None else json.dumps(body).encode(),headers=h,method="GET" if body is None else "POST")
    try: r=urllib.request.urlopen(req,timeout=10)
    except urllib.error.HTTPError as e:r=e
    with r:
        value=json.loads(r.read())
        assert r.status==expected,(path,r.status,value)
        return value,r.headers.get("Set-Cookie")
def ready():
    for _ in range(60):
        try:
            urllib.request.urlopen(ORIGIN+"/pass/",timeout=1).close()
            return
        except Exception:time.sleep(.2)
    raise RuntimeError("Local preview did not start")
def browser_api(page,path,body):
    return page.evaluate("""async ([path,b])=>{const r=await fetch('/api/pass/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),credentials:'same-origin'});return {status:r.status,data:await r.json()}}""",[path,body])
try:
    ready()
    auth={"Authorization":"Bearer fictional-admin"}
    call("test24/create",{"title":"Fictional Passkey rehearsal","edition":"TEST","venue":"Disposable"},auth,201)
    issued=call("test24/issue",{"reference":"FICT24","verified":True,"amount":0,"guests":[{"name":"Fictional Guest","phone":"0205550101","email":""}]},auth,201)[0]["passes"][0]
    key=issued["key"]
    call("test24/passkey-register-options",{"key":key},expected=401)
    call("access/passkey-options",{},{"Origin":"https://wrong.example"},403)
    call("access/passkey-verify",{"response":{}},expected=401)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="msedge",headless=True)
        context=browser.new_context(viewport={"width":390,"height":844})
        page=context.new_page(); cdp=context.new_cdp_session(page)
        cdp.send("WebAuthn.enable")
        authenticator=cdp.send("WebAuthn.addVirtualAuthenticator",{"options":{"protocol":"ctap2","transport":"internal","hasResidentKey":True,"hasUserVerification":True,"isUserVerified":True,"automaticPresenceSimulation":True}})["authenticatorId"]
        page.goto(ORIGIN+"/pass/")
        page.locator("#private-code").fill(key)
        page.locator("#key-form button[type=submit]").click()
        page.locator("#guest-dashboard").wait_for(state="visible",timeout=12000)
        bad=browser_api(page,"test24/passkey-register-options",{"key":"0000-0000-0000-0000"})
        assert bad["status"]==401,bad
        page.locator("#passkey-settings summary").click()
        page.locator("#passkey-confirm-key").fill(key)
        with page.expect_response(lambda r:"passkey-register-verify" in r.url,timeout=15000) as rr:
            page.locator("#passkey-add").click()
        assert rr.value.status==200,rr.value.text()
        page.locator("#passkey-list").get_by_text("Passkey 1",exact=False).wait_for(timeout=12000)
        print("PASS: private key + native discoverable credential registration")
        page.locator("#logout").click()
        page.locator("#claim-panel").wait_for(state="visible")
        payload=[]
        page.on("request",lambda r: payload.append(r.post_data_json) if r.url.endswith("/access/passkey-verify") else None)
        with page.expect_response(lambda r:r.url.endswith("/access/passkey-verify"),timeout=15000) as rr:
            page.locator("#passkey-open").click()
        assert rr.value.status==200,rr.value.text()
        page.locator("#guest-dashboard").wait_for(state="visible",timeout=12000)
        replay=browser_api(page,"access/passkey-verify",payload[-1])
        assert replay["status"]==401,replay
        print("PASS: passkey-only sign-in and replay rejected")
        page.locator("#passkey-settings summary").click() if not page.locator("#passkey-settings").evaluate("(e)=>e.open") else None
        page.locator("#passkey-confirm-key").fill(key)
        page.once("dialog",lambda d:d.accept())
        with page.expect_response(lambda r:r.url.endswith("/passkey-remove"),timeout=12000) as rr:
            page.locator("#passkey-list button").first.click()
        assert rr.value.status==200,rr.value.text()
        page.locator("#passkey-list button").wait_for(state="detached")
        page.locator("#logout").click()
        page.locator("#claim-panel").wait_for(state="visible")
        with page.expect_response(lambda r:r.url.endswith("/access/passkey-verify"),timeout=15000) as rr:
            page.locator("#passkey-open").click()
        assert rr.value.status==401,rr.value.text()
        page.locator("#private-code").fill(key)
        page.locator("#key-form button[type=submit]").click()
        page.locator("#guest-dashboard").wait_for(state="visible",timeout=12000)
        print("PASS: revoked passkey denied; original private key remains usable")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        browser.close()
        print("PASS: local 390px viewport; no horizontal overflow")
finally:
    server.terminate()
    try: server.wait(timeout=4)
    except subprocess.TimeoutExpired:server.kill()
    if server.stdout:print(server.stdout.read().decode(errors="replace")[-1800:])
