from playwright.sync_api import sync_playwright, expect
import uuid
base="http://127.0.0.1:8794"
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__("os").environ.get("CHROME",r"C:\Program Files\Google\Chrome\Application\chrome.exe"),headless=True)
 owner=b.new_context(viewport={"width":390,"height":844});page=owner.new_page();errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
 page.goto(base+"/pass/team/?auth=1")
 expect(page.locator("#auth-heading")).to_have_text("Create owner account.")
 for k,v in {"auth-key":"fictional-admin","auth-name":"Fictional owner","auth-email":"owner@example.invalid","auth-user":"owner-test","auth-password":"Fictional owner password 2026"}.items():page.locator("#"+k).fill(v)
 page.locator("#auth-submit").click();expect(page.locator("#staff-account-name")).to_contain_text("Owner")
 page.get_by_role("button",name="Manage team").click();page.locator("#invite-email").fill("scanner@example.invalid");page.locator("#invite-role").select_option("custom");page.locator("#invite-role-name").fill("Door operations");page.locator("#invite-custom input[value=scanner]").check();page.locator("#invite-custom input[value=issuer]").check();page.get_by_role("button",name="Create invitation").click();expect(page.locator("#invite-result")).to_be_visible();expect(page.locator("#invite-recipient")).to_have_text("scanner@example.invalid");expect(page.locator("#invite-access")).to_contain_text("Door operations")
 from urllib.parse import unquote
 link=unquote(page.locator("#email-invite").get_attribute("href").split("body=")[1]).split("within 48 hours: ")[1]
 staff=b.new_context(viewport={"width":360,"height":844});sp=staff.new_page();sp.on("pageerror",lambda e:errors.append(str(e)));sp.goto(link);expect(sp.locator("#auth-heading")).to_have_text("Accept your invitation.")
 for k,v in {"auth-name":"Fictional scanner","auth-user":"scanner-test","auth-password":"Fictional scanner password 2026"}.items():sp.locator("#"+k).fill(v)
 sp.locator("#auth-submit").click();expect(sp.locator("#staff-account-name")).to_contain_text("Door operations")
 expect(sp.locator("#team-access")).to_be_hidden();expect(sp.locator("#show-create")).to_be_hidden()
 page.locator("#team-close").click();page.locator("#staff-event").fill("auth-browser");page.get_by_role("button",name="Create a test event").click();page.locator("#event-title").fill("Fictional event");page.locator("#event-edition").fill("001");page.get_by_role("button",name="Create event",exact=True).click();expect(page.locator("#workspace")).to_be_visible()
 sp.goto(base+"/pass/team/?event=auth-browser");expect(sp.locator("#workspace")).to_be_visible();expect(sp.get_by_role("button",name="New pass",exact=True)).to_be_visible();expect(sp.get_by_role("button",name="Check-in",exact=True)).to_be_visible();expect(sp.get_by_role("button",name="Live room",exact=True)).to_be_hidden();page.reload();expect(page.locator("#workspace")).to_be_visible();expect(page.locator("#staff-auth-panel")).to_be_hidden()
 expect(page.locator("#interest-insights")).not_to_have_attribute("open","")
 page.locator("#overview-issue").click();page.locator("#guest-name").fill("Fictional guest");page.locator("#guest-phone").fill("0240000001");page.get_by_role("button",name="Continue to payment").click();page.locator("#payment-reference").fill("FICT-001");page.locator("#payment-amount").fill("70");page.locator("#verified").check();page.get_by_role("button",name="Issue pass",exact=True).click();expect(page.locator("#issue-done")).to_be_visible()
 guestlink=page.locator("#issued [data-claim]").get_attribute("data-claim-url")
 for width in [360,390,768,1280]:
  page.set_viewport_size({"width":width,"height":844});assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
 # Claim once and exercise responsive guest tabs in a separate guest context.
 gc=b.new_context(viewport={"width":390,"height":844});g=gc.new_page();g.on("pageerror",lambda e:errors.append(str(e)));g.goto(guestlink);expect(g.locator("#guest-dashboard")).to_be_visible();expect(g.locator("#profile-form")).not_to_be_visible()
 g.get_by_role("button",name="Connect",exact=True).click();expect(g.locator("#profile-form")).to_be_visible();g.locator("#consent").check();g.get_by_label("music",exact=True).check();g.get_by_role("button",name="Save preferences").click();expect(g.locator("#profile-summary")).to_be_visible()
 g.get_by_role("button",name="History",exact=True).click();expect(g.locator("#passport-stamp")).to_be_hidden()
 for width in [360,390,768,1280]:
  g.set_viewport_size({"width":width,"height":844});assert g.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  g.get_by_role("button",name="Pass",exact=True).click();expect(g.locator("#ticket-code")).to_be_visible();g.evaluate("window.scrollTo(0,0)");gap=g.evaluate("document.querySelector(\'.ps-guest-nav\').getBoundingClientRect().top-document.querySelector(\'body>header\').getBoundingClientRect().bottom");print("Header-to-tabs gap",width,gap,flush=True);assert gap<=48,(width,gap);g.get_by_role("button",name="Live",exact=True).click();expect(g.locator("#my-poll")).to_be_visible()
  print("PASS responsive guest tabs",width,flush=True)
 page.get_by_role("button",name="Live room",exact=True).click();page.locator("#tool-seats > summary").click();page.locator("#seat-rows").fill("2");page.locator("#seat-per-row").fill("4");page.get_by_role("button",name="Generate seating").click();expect(page.locator("#seat-status")).to_contain_text("Draft");page.on("dialog",lambda d:d.accept());page.locator("#seat-publish").click();expect(page.locator("#seat-status")).to_contain_text("Published");g.get_by_role("button",name="Pass",exact=True).click();g.locator("#refresh-event").click();expect(g.locator("#guest-seat-label")).to_have_text(__import__("re").compile(r"R[0-9]+-[0-9]+"));print("PASS published seat in private guest pass",flush=True)
 page.get_by_role("button",name="Overview",exact=True).click();expect(page.locator("#director-context")).to_contain_text("0 of 1");page.locator("#signal-summary > summary").click();page.locator("#finance-detail > summary").click();page.locator("#finance-reference").fill("EXP-DEMO");page.locator("#finance-amount").fill("15.00");page.locator("#finance-note").fill("Fictional venue expense");page.locator("#finance-confirm").check();page.get_by_role("button",name="Record movement").click();expect(page.locator("#finance-history")).to_contain_text("EXP-DEMO");expect(page.locator("#signal-list")).to_contain_text("GH₵ 55.00");print("PASS mobile ledger and Director",flush=True)
 page.get_by_role("button",name="Live room",exact=True).click();page.locator("#tool-questions > summary").click();page.locator("#poll-duration").select_option("custom");expect(page.locator("#custom-duration")).to_be_visible()
 page.get_by_role("button",name="Overview",exact=True).click();page.get_by_role("button",name="Edit event",exact=True).click();page.locator("#complete-event").click();expect(page.locator("#event-phase")).to_contain_text("Rehearsal");page.get_by_role("button",name="Edit event",exact=True).click();page.locator("#complete-event").click();expect(page.locator("#event-phase")).not_to_contain_text("Rehearsal");assert not errors,errors
 print("PASS owner onboarding, staff invitation, login persistence, event setup and guest flow",flush=True)
 b.close()
