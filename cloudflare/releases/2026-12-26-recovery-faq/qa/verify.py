from pathlib import Path
import subprocess,json,os
from playwright.sync_api import sync_playwright,expect
D=Path(__file__).resolve().parent; reports=[]
servers=[subprocess.Popen(['node',str(D/'recover-serve.mjs'),variant],stdout=subprocess.PIPE,text=True) for variant in ['base','candidate']]
origins=['http://127.0.0.1:'+srv.stdout.readline().strip() for srv in servers]
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
  for k,origin in enumerate(origins):
   variant=['before','after'][k]
   for w,h in [(320,568),(375,667),(390,844),(430,932),(390,520),(844,390),(1366,768)]:
    ctx=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce',has_touch=w<900)
    pg=ctx.new_page();pg.set_default_timeout(6000);ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
    for key,path in [('finder','/find-my-pass/'),('form','/pass/e/demo-001/recover/')]+([('empty','/empty/'),('unavailable','/unavailable/'),('multi','/multi/')] if k and w==320 else []):
     r=pg.goto(origin+path,wait_until='domcontentloaded');assert r.status==200
     pg.evaluate('document.fonts.ready')
     if key in ['form','finder'] and (w,h) in [(390,844),(1366,768),(320,568)]:pg.screenshot(path=str(D/f'{variant}-{key}-{w}.png'),full_page=w<900)
     if not k:continue
     assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(w,h,key)
     assert pg.locator('h1').count()==1 and pg.locator('.site-header .brand').count()==1 and pg.locator('footer.osf').count()==1
     assert pg.locator('h1').is_visible()
     details=pg.locator('.pf-help details');assert details.count()==3 and pg.locator('.pf-help details[open]').count()==0
     for i in range(3):
      su=details.nth(i).locator('summary');assert su.is_visible() and su.evaluate('e=>e.getBoundingClientRect().height>=44')
     details.nth(0).locator('summary').focus();pg.keyboard.press('Enter')
     expect(details.nth(0)).to_have_attribute('open','')
     details.nth(1).locator('summary').focus();pg.keyboard.press('Space')
     expect(details.nth(1)).to_have_attribute('open','');assert pg.locator('.pf-help details[open]').count()==1
     details.nth(1).locator('summary').click();assert pg.locator('.pf-help details[open]').count()==0
     assert pg.locator('.pf-card').is_visible() and pg.locator('.pf-support').is_visible()
     pg.evaluate('window.scrollTo(0,0)')

     if key=='finder':
      link=pg.locator('.pf-list a').first; assert link.is_visible(); assert link.evaluate('''e=>{let b=e.getBoundingClientRect();return b.height>=44&&b.y+b.height<=innerHeight+2||innerHeight<=520}'''),(w,h,key)
      assert link.get_attribute('href')=='/pass/e/demo-001/recover/'
      if w<900:
       pg.locator('.menu-btn').tap();pg.locator('#site-menu .menu-links').wait_for(state='visible'); assert pg.locator('#site-menu .menu-links a').all_text_contents()==['Home','About','Events','Memories','Join us'];pg.keyboard.press('Escape')
      link.click(); assert pg.url.endswith('/pass/e/demo-001/recover/');assert pg.locator('[data-return-form]').is_visible()
     if key=='form':
      look=pg.locator('input#test-return-code');btn=pg.locator('[data-return-form] button');status=pg.locator('[role=status]');assert look.is_visible() and btn.is_visible()
      assert look.get_attribute('type')=='password' and look.get_attribute('maxlength')=='24'
      assert btn.evaluate('e=>e.getBoundingClientRect().height>=44')
      if w==390 and h==844:
       calls=[]; slug='pilot-'+'d'*24
       controls={'status':500,'opened':False,'event':slug}
       def respond(r):
        calls.append(r.request.post_data)
        r.fulfill(status=controls['status'],content_type='application/json',body=json.dumps({'opened':controls['opened'],'event':controls['event']}))
       pg.route('**/recover-private-code',respond);look.fill('123456');btn.click();assert '16-character' in status.inner_text();assert len(calls)==0
       look.fill('ABCDEFGHJKMNPQRS');btn.click();expect(status).to_contain_text('Could not reach');assert len(calls)==1 and look.input_value()=='ABCDEFGHJKMNPQRS'
       controls['status']=429;btn.click();expect(status).to_contain_text('Too many attempts');assert len(calls)==2
       controls['status']=200;controls['event']='pilot-'+'a'*24;controls['opened']=True;btn.click();expect(status).to_contain_text('That code could not');assert len(calls)==3 and look.input_value()==''
       controls['event']=slug;look.fill('ABCDEFGHJKMNPQRS');btn.click();pg.wait_for_url(origin+'/pass/e/demo-001/');assert len(calls)==4
     reports.append({'viewport':[w,h],'route':key})
    ctx.close()
  b.close()
 print(json.dumps({'passed':len(reports),'cases':reports}))
finally:
 for srv in servers:srv.terminate();srv.wait()
