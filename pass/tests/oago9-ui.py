import os, subprocess, time, urllib.request, json, hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
PORT=18794
ORIGIN=f'http://localhost:{PORT}'
server=subprocess.Popen(['node',str(ROOT/'tests/oago9-preview.mjs')],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
def api(action,body=None,key='fictional-admin'):
    h={'Content-Type':'application/json','Origin':ORIGIN,'Authorization':'Bearer '+key}
    req=urllib.request.Request(ORIGIN+'/api/pass/oago-ui/'+action,data=None if body is None else json.dumps(body).encode(),headers=h,method='GET' if body is None else 'POST')
    with urllib.request.urlopen(req,timeout=10) as r:return json.loads(r.read())
try:
    for _ in range(60):
        try:urllib.request.urlopen(ORIGIN+'/pass/',timeout=1).close();break
        except Exception:time.sleep(.2)
    else:raise RuntimeError('Preview unavailable')
    api('create',{'title':'Fictional OAGO UI','edition':'QA'})
    issue=api('issue',{'reference':'QA-ONLY','amount':0,'verified':True,'guests':[{'name':'Fictional Guest','phone':'+233200000001'}]})
    t=issue['passes'][0]
    with sync_playwright() as pw:
      browser=pw.chromium.launch(channel='msedge',headless=True)
      ctx=browser.new_context(viewport={'width':390,'height':844})
      page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
      page.goto(ORIGIN+'/pass/?event=oago-ui',wait_until='domcontentloaded')
      # Establish the guest session using the actual disposable claim endpoint.
      claim=ctx.request.post(ORIGIN+'/api/pass/oago-ui/claim',headers={'Origin':ORIGIN},data={'code':t['code'],'token':t['claim']})
      assert claim.status==200,claim.text()
      page.reload(wait_until='domcontentloaded')
      page.locator('#guest-dashboard').wait_for(state='visible',timeout=10000)
      page.locator('[data-guest-pane="connect"]').first.click()
      page.locator('#profile-form').wait_for(state='visible')
      assert page.locator('#help-need').is_disabled()
      page.locator('#consent').check()
      page.locator('#help-consent').check()
      page.locator('#help-need').select_option('graphic design')
      page.locator('#help-offer').select_option('accounting')
      with page.expect_response(lambda r:r.url.endswith('/profile')) as res:
          page.locator('#profile-save').click()
      assert res.value.status==200,res.value.text()
      assert res.value.json()['profile']['helpNeed']=='graphic design'
      page.locator('#edit-profile').click()
      assert page.locator('#help-need').input_value()=='graphic design'
      for width in [320,390,768,1440]:
          page.set_viewport_size({'width':width,'height':900})
          assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
          assert page.locator('#help-need').is_visible()
          assert page.locator('#help-offer').is_visible()
      page.locator('#help-consent').uncheck()
      assert page.locator('#help-need').is_disabled()
      with page.expect_response(lambda r:r.url.endswith('/profile')) as res:
          page.locator('#profile-save').click()
      assert res.value.status==200
      assert res.value.json()['profile']['helpNeed']==''
      assert not errors,errors
      print('PASS guest: real form, optional help, save/reload, withdraw, 320/390/768/1440 px, no JS errors')
      ctx.close();browser.close()
finally:
    server.terminate();server.wait(timeout=10)
