from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json, urllib.request, urllib.parse, os
import os
base="http://127.0.0.1:"+os.environ.get("PASS_TEST_PORT","8794")
slug="fictional-v12-entry"
def api(action,data):
    req=urllib.request.Request(base+"/api/pass/"+slug+"/"+action,data=json.dumps(data).encode(),headers={"Authorization":"Bearer fictional-admin","Content-Type":"application/json","Origin":base})
    with urllib.request.urlopen(req) as r:return json.load(r)
api("create",{"title":"Fictional January rehearsal","edition":"TEST","eventDate":"2027-01-03","opensAt":"2027-01-03T17:00","endsAt":"2027-01-03T21:00"})
tickets=api("issue",{"reference":"FICT-V12-ENTRY","amount":0,"verified":True,"guests":[{"name":"Fictional Direct","phone":"+12025550101"},{"name":"Fictional Paste","phone":"+12025550102"},{"name":"Fictional Retry","phone":"+12025550103"},{"name":"Fictional Resume","phone":"+12025550104"},{"name":"Fictional Key Only","phone":"+12025550105"}]})["passes"]
def link(t):return base+"/pass/?event="+slug+"#"+urllib.parse.urlencode({"code":t["code"],"claim":t["claim"]})
def verify_geometry(p):
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
def shot(p,name):p.screenshot(path=name,full_page=True)
def test(browser,engine):
    context=browser.new_context(viewport={"width":414,"height":896},is_mobile=True,has_touch=True)
    p=context.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)));p.goto(base+"/pass/")
    for width in [320,360,390,414,768,1280]:
        p.set_viewport_size({"width":width,"height":896});verify_geometry(p)
        lines=p.locator(".ps-hero-line");assert lines.count()==2
        assert lines.nth(0).bounding_box()["y"]<lines.nth(1).bounding_box()["y"]
    p.set_viewport_size({"width":414,"height":896});shot(p,"v12-entry-"+engine+".png")
    p.get_by_text("I have my link",exact=True).click();expect(p.locator("#claim-form")).to_be_visible()
    assert p.locator("#claim-form input").count()==1
    p.locator("#claim-link").fill("https://elsewhere.example/pass/?event="+slug+"#code=X&claim=Y")
    p.locator("#claim-form button").click();expect(p.locator("#guest-status")).to_contain_text("this OffScript website")
    p.locator("#claim-link").fill(link(tickets[1]));p.locator("#claim-form button").click()
    expect(p.locator("#guest-dashboard")).to_be_visible();expect(p.locator("#guest-name-display")).to_contain_text("Fictional Paste")
    assert "#" not in p.url
    assert p.evaluate("Object.values(localStorage).every(x=>!x.includes('claim=')&&!x.includes('#code='))")
    expect(p.locator("#guest-next-title")).to_contain_text("Help us plan your seat")
    p.locator("#guest-next-go").click();expect(p.locator("#profile-form")).to_be_visible();expect(p.locator("#guest-social")).to_be_hidden()
    p.locator("#profile-private").click();expect(p.locator("#profile-saved-title")).to_contain_text("private")
    p.goto(base+"/pass/");expect(p.locator("#guest-name-display")).to_contain_text("Fictional Paste")
    p.locator("[data-guest-pane=ticket]").click();shot(p,"v12-claimed-"+engine+".png")
    p.locator("#logout").click();expect(p.locator("#claim-panel")).to_be_visible();expect(p.locator("#saved-pass")).to_be_hidden()
    assert not errors,errors
    context.close()
    # A genuine deep link, including failed transport, stays recoverable within the current page.
    c=browser.new_context(viewport={"width":414,"height":896},is_mobile=True,has_touch=True);q=c.new_page();q.on("pageerror",lambda e:errors.append(str(e)))
    q.route("**/api/pass/*/claim",lambda route:route.abort())
    q.goto(link(tickets[2]));expect(q.locator("#guest-status")).to_be_visible()
    expect(q.locator("#claim-link")).to_have_value(link(tickets[2]))
    q.unroute("**/api/pass/*/claim");q.locator("#claim-form button").click()
    expect(q.locator("#guest-dashboard")).to_be_visible();expect(q.locator("#guest-name-display")).to_contain_text("Fictional Retry")
    q.reload();expect(q.locator("#guest-dashboard")).to_be_visible();c.close()
    # Claim succeeds but initial dashboard transport fails: recover using the session.
    cr=browser.new_context(viewport={"width":390,"height":844});r=cr.new_page()
    r.route("**/api/pass/*/dashboard",lambda route:route.abort())
    r.goto(link(tickets[3]));expect(r.locator("#guest-status")).to_contain_text("Your pass was claimed")
    expect(r.locator("#claim-link")).to_have_value("")
    expect(r.locator("#saved-pass")).to_be_visible()
    r.unroute("**/api/pass/*/dashboard");r.locator("#resume-pass").click()
    expect(r.locator("#guest-name-display")).to_contain_text("Fictional Resume")
    cr.close()
    # New browser with already consumed token cannot view another guest.
    c2=browser.new_context();r=c2.new_page();r.goto(link(tickets[2]));expect(r.locator("#claim-panel")).to_be_visible();expect(r.locator("#guest-status")).to_contain_text("Invalid or expired");expect(r.locator("#guest-dashboard")).to_be_hidden();c2.close()
    c3=browser.new_context(viewport={"width":1280,"height":900});r=c3.new_page();r.goto(link(tickets[0]));expect(r.locator("#guest-dashboard")).to_be_visible();verify_geometry(r);shot(r,"v12-desktop-"+engine+".png");r.locator("#guest-next-go").click();expect(r.locator("#profile-form")).to_be_visible();r.locator("#consent").check();r.get_by_label("music",exact=True).check();r.locator("#profile-save").click();expect(r.locator("#profile-saved-title")).to_contain_text("Preferences saved");c3.close()
    # Fifth fictional ticket: no email, no event selection, real local API.
    ck=browser.new_context(viewport={"width":390,"height":844})
    k=ck.new_page()
    k.on("pageerror",lambda e:errors.append(str(e)))
    k.goto(base+"/pass/")
    k.locator("#private-code").fill(tickets[4]["key"])
    k.locator("#key-form button").click()
    expect(k.locator("#guest-dashboard")).to_be_visible()
    expect(k.locator("#guest-name-display")).to_contain_text("Fictional Key Only")
    expect(k.locator("#private-code")).to_have_value("")
    k.reload()
    expect(k.locator("#guest-name-display")).to_contain_text("Fictional Key Only")
    k.locator("#key-settings summary").click()
    expect(k.locator("#key-settings-intro")).to_contain_text("active")
    ck.close()
    print("PASS real local browser private-code opening and saved return without email",flush=True)
    assert not errors,errors
    print("PASS",engine,"direct link, paste, foreign URL denial, no raw token in storage, 320/360/390/414/768/1280, privacy choice, saved return, network retry, replay rejection, desktop",flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",headless=True);test(b,"chromium");b.close()

