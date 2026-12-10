from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(channel="msedge",headless=True)
    for width in [320,390,768,1440]:
        ctx=browser.new_context(viewport={"width":width,"height":900})
        page=ctx.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        response=page.goto("https://offscriptgh.com/pass/",wait_until="domcontentloaded",timeout=20000)
        assert response.status==200
        page.locator("#passkey-open").wait_for(state="visible",timeout=10000)
        assert page.locator("#private-code").is_visible()
        assert page.locator("#passkey-open").is_enabled()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("window.isSecureContext && typeof PublicKeyCredential==='function'")
        assert not errors,errors
        print(f"PASS {width}px: passkey, fallback field, secure context, no horizontal overflow, no JS errors")
        ctx.close()
    browser.close()
