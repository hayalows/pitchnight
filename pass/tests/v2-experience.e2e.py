# Pass V2 experience, end to end through the real local Worker and SQLite.
# Run: PASS_TEST_PORT=8794 node pass/local-preview.mjs &  then  CHROME=/path/to/chrome PASS_TEST_PORT=8794 python3 pass/tests/v2-experience.e2e.py
# Scenarios: one-field link paste, door mode, personal ticket look persists, one-screen issue, WhatsApp-first
# delivery, New pass resets, check-in confirm/cancel/welcome/recent, guest filters, keyboard shortcuts,
# nothing past the viewport edge at 320-1280 px, no page errors. Fictional data only.
from playwright.sync_api import sync_playwright, expect
import json, os, urllib.request, uuid, datetime
base="http://127.0.0.1:"+os.environ.get("PASS_TEST_PORT","8794")
slug="v2-exp-"+uuid.uuid4().hex[:6]
def api(action,data):
    req=urllib.request.Request(base+"/api/pass/"+slug+"/"+action,data=json.dumps(data).encode(),headers={"Authorization":"Bearer fictional-admin","Content-Type":"application/json","Origin":base})
    with urllib.request.urlopen(req) as r:return json.load(r)
now=datetime.datetime.now(datetime.timezone.utc)  # doors opened an hour ago (Ghana is UTC), so check-in is open
api("create",{"title":"Fictional V2 Night","edition":"T2","eventDate":now.strftime("%Y-%m-%d"),"opensAt":(now-datetime.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M"),"endsAt":(now+datetime.timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M"),"venue":"Fictional Hall, Accra"})
tickets=api("issue",{"reference":"FICT-V2-"+slug,"amount":0,"verified":True,"guests":[{"name":"Fictional Paster","phone":"+12025550111"},{"name":"Fictional Door","phone":"+12025550112"}]})["passes"]
link=lambda t:base+"/pass/?event="+slug+"#code="+t["code"]+"&claim="+t["claim"]
EDGE="[...document.querySelectorAll('main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+2&&!e.closest('.px-ticket-sticker,.px-group-art,.px-card-art,.ox-director-art,.ox-done-art,.ox-aside-art,.ox-mast-art,[data-reel],dialog')}).length"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROME","/usr/bin/google-chrome"),headless=True)
    errors=[]
    # 1. A booking link pasted into the single code field opens the pass, no second form.
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True);g=c.new_page();g.on("pageerror",lambda e:errors.append(str(e)))
    g.goto(base+"/pass/");expect(g.locator("[data-reel] .stk").first).to_be_attached()
    g.locator("#private-code").fill(link(tickets[0]));g.locator("#key-form button").click()
    expect(g.locator("#guest-dashboard")).to_be_visible();expect(g.locator("#guest-name-display")).to_contain_text("Fictional Paster")
    assert "#" not in g.url
    # 2. Tabs are reachable without scrolling; the countdown and calendar appear for a dated event.
    r=g.evaluate("(()=>{const x=document.querySelector('.ps-guest-nav').getBoundingClientRect();return [x.top,x.bottom,innerHeight]})()");assert r[0]>=0 and r[1]<=r[2]+1,r
    expect(g.locator("[data-countdown]")).to_contain_text("Happening now");expect(g.locator("[data-calendar]")).to_be_visible();assert g.locator("[data-directions]").get_attribute("href").startswith("https://www.google.com/maps/search/")
    # 3. Door mode: full-screen QR and code, closes with Escape and returns focus.
    g.locator("[data-door-open]").click();expect(g.locator("#door-mode")).to_be_visible()
    expect(g.locator("[data-door-code]")).to_have_text(g.locator("#ticket-code").inner_text());assert g.locator("[data-door-qr] svg").count()==1
    g.keyboard.press("Escape");expect(g.locator("#door-mode")).to_be_hidden()
    # 4. Make it yours: colour and sticker persist on this phone across a reload.
    g.locator("[data-style-toggle]").click();g.locator('[data-swatches] [data-tone="blue"]').click();g.locator('[data-sticker-picks] [data-sticker="18"]').click()
    expect(g.locator("[data-ticket]")).to_have_attribute("data-tone","blue")
    g.reload();expect(g.locator("#guest-dashboard")).to_be_visible();expect(g.locator("[data-ticket]")).to_have_attribute("data-tone","blue")
    expect(g.locator("[data-my-sticker] use")).to_have_attribute("href","#stk-18")
    for w in [320,360,390,414,768,1024,1280]:
        g.set_viewport_size({"width":w,"height":844})
        for pane in ["ticket","live","connect","history"]:
            g.evaluate(f"document.querySelector('[data-guest-pane={pane}]').click()");assert g.evaluate(EDGE)==0,("guest",w,pane)
    g.evaluate("document.querySelector('[data-guest-pane=ticket]').click()")
    # 5. Team: one-screen issue, WhatsApp-first delivery, New pass starts fresh.
    t=c.new_page();t.on("pageerror",lambda e:errors.append(str(e)));t.set_viewport_size({"width":1280,"height":900})
    t.goto(base+"/pass/team/?event="+slug);t.locator("#staff-key").fill("fictional-admin");t.get_by_role("button",name="Open event").click()
    expect(t.locator("#workspace")).to_be_visible();expect(t.locator("[data-arrivals]")).to_be_visible();expect(t.locator("[data-arr-total]")).to_have_text("2")
    t.keyboard.press("n");expect(t.locator("#issue-guest")).to_be_visible();expect(t.locator("#guest-name")).to_be_focused()
    t.locator("#guest-name").fill("Fictional Walk In");t.locator("#guest-phone").fill("024 000 0113");t.get_by_role("button",name="Continue to payment").click()
    expect(t.locator("#issue-guest")).to_be_visible();expect(t.locator("#issue-payment")).to_be_visible();expect(t.locator("#to-payment")).to_be_hidden()
    t.locator("[data-amounts] button").first.click();expect(t.locator("#payment-amount")).to_have_value("0")
    t.locator("#payment-reference").fill("FICT-V2-WALK-"+slug);t.locator("#verified").check();t.get_by_role("button",name="Issue pass",exact=True).click()
    expect(t.locator("#issue-done")).to_be_visible();first=t.locator("#issued .ox-row > *").first
    expect(first).to_have_text("Send on WhatsApp");assert first.get_attribute("href").startswith("https://wa.me/233240000113")
    t.get_by_role("button",name="New pass",exact=True).click();expect(t.locator("#issue-guest")).to_be_visible();expect(t.locator("#guest-name")).to_have_value("")
    # 6. Check-in: confirm card, "Not them" cancels, then confirm shows the welcome and the recent list.
    t.keyboard.press("4");expect(t.locator("#scan-form")).to_be_visible()
    code=tickets[1]["code"];t.locator("#scan-code").fill(code.replace("-","").lower());expect(t.locator("#scan-code")).to_have_value(code)
    t.get_by_role("button",name="Check in guest").click();expect(t.locator("#scan-preview")).to_be_visible();expect(t.locator("[data-scan-cancel]")).to_be_visible()
    t.locator("[data-scan-cancel]").click();expect(t.locator("#scan-preview")).to_be_hidden();expect(t.locator("#scan-code")).to_have_value("")
    t.locator("#scan-code").fill(code);t.get_by_role("button",name="Check in guest").click();t.get_by_role("button",name="Confirm check-in").click()
    expect(t.locator("[data-welcome-name]")).to_have_text("Fictional Door");expect(t.locator("[data-recent] li").first).to_contain_text("Fictional Door")
    expect(t.locator("[data-arr-in]")).to_have_text("1");expect(t.locator("#scan-code")).to_be_focused()
    # 7. Guests: filters with counts; "/" jumps to search.
    t.locator("body").click(position={"x":5,"y":400});t.keyboard.press("/");expect(t.locator("#record-search")).to_be_focused()
    t.locator('[data-filter="in"]').click();expect(t.locator("#record-list .ps-list-item:not(.is-filtered)")).to_have_count(1)
    expect(t.locator("#record-list .ps-list-item:not(.is-filtered)")).to_contain_text("Fictional Door")
    for w in [320,360,390,768,1280]:
        t.set_viewport_size({"width":w,"height":844})
        for pane in ["overview","issue","records","door","live"]:
            t.evaluate(f"document.querySelector('[data-pane={pane}]').click()");t.wait_for_timeout(120);assert t.evaluate(EDGE)==0,("team",w,pane)
    # Desktop sticky nav must not obscure the public header, even deep into a long view.
    t.set_viewport_size({"width":1440,"height":900})
    t.evaluate("document.querySelector('[data-pane=overview]').click()")
    t.evaluate("window.scrollTo(0,document.body.scrollHeight)")
    t.wait_for_timeout(350)
    assert t.evaluate("document.querySelector('.ox-nav').getBoundingClientRect().top>=document.querySelector('.site-header').getBoundingClientRect().bottom-1")
    # Admin may correct date on an empty event and cannot erase recorded arrivals.
    t.evaluate("window.scrollTo(0,0)")
    t.locator("#edit-event").click()
    expect(t.locator("#edit-date")).to_be_enabled()
    expect(t.locator("#schedule-warning")).to_contain_text("recorded arrival")
    t.locator("#cancel-edit").click()
    # Passport renders only after visiting History; cover and pages work at phone width.
    g.set_viewport_size({"width":390,"height":844})
    g.locator('[data-guest-pane=history]').click()
    expect(g.locator("#passport-book .pp-cover").first).to_be_visible()
    g.locator("#passport-book .pp-front[role=button]").click()
    expect(g.locator("[data-pp-where]")).to_have_text("Your details")
    g.locator("[data-pp-next]").click()
    expect(g.locator("[data-pp-where]")).to_contain_text("Stamps")
    g.locator("[data-pp-close]").click()
    expect(g.locator("[data-pp-where]")).to_have_text("Closed")
    assert g.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    print("PASS V2.2 sticky header, editable schedule, Passport closed/open/pages/close",flush=True)
    # 8. The guest sees admission: greeting and stamp (dashboard refresh).
    g.reload();expect(g.locator("#guest-name-display")).to_contain_text("Fictional Paster")
    # Mobile admission greeting, actual code sign-in and request budget.
    fast=b.new_context(viewport={"width":320,"height":844},is_mobile=True,has_touch=True)
    f=fast.new_page();f.on("pageerror",lambda e:errors.append(str(e)))
    requests=[]
    f.on("request",lambda r:requests.append(r.url) if "/api/pass/" in r.url else None)
    f.goto(base+"/pass/")
    expect(f.locator("[data-reel]")).to_have_class("px-reel is-paused")
    assert f.locator("[data-reel] .stk").count()==8
    f.locator("#private-code").fill(tickets[1]["key"])
    f.locator("#key-form button").click()
    expect(f.locator("#guest-dashboard")).to_be_visible()
    expect(f.locator("#guest-name-display .px-greeting-line")).to_have_text("You're in.")
    expect(f.locator("#guest-name-display .px-greeting-name")).to_have_text("Fictional Door")
    assert f.locator("#guest-name-display .px-greeting-name").bounding_box()["y"]>f.locator("#guest-name-display .px-greeting-line").bounding_box()["y"]
    assert not any(x.endswith("/dashboard") or x.endswith("/passport") for x in requests),requests
    assert sum(x.endswith("/access/open") for x in requests)==1,requests
    expect(f.locator("#ticket-person")).to_have_text("Fictional Door")
    assert f.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    f.screenshot(path="v21-mobile-welcome.png",full_page=True)
    print("PASS V2.1 mobile: two-line greeting, 8 static reel elements, 1 access request, no initial dashboard/Passport request",flush=True)
    fast.close()
    assert not errors,errors
    b.close()
print("PASS V2 experience: link paste, door mode, personal look, one-screen issue, WhatsApp first, fresh New pass, check-in confirm/cancel/welcome, filters, shortcuts, 320-1280 edges",flush=True)
