"""Local browser regression for the exact issues reported."""
import json,os,random,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
from harness import Sim,Ev
from PIL import Image
PORT=int(os.environ.get('PORT','18804'));O=f'http://localhost:{PORT}'
OUT=Path(os.environ['V251_OUT']);OUT.mkdir(exist_ok=True)
sim=Sim(PORT);sim.clock('2027-01-10T12:00:00Z')
random.seed(252);slug='demo-v251-ui';ev=Ev(sim,slug)
ev.create(title='Demo Pitch Night',edition='001',venue='Kumasi Creative Hub',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T22:00',lineup=[{'at':'18:00','title':'Doors open','kind':'doors'},{'at':'19:00','title':'Pitches','kind':'pitch'}])
for i in range(6):
 g=ev.issue('Nana Adwoa Serwaa Longname Mensah '+str(i),'+23324455'+str(i).zfill(4),7000,ref='TEST-'+str(i))[0]
 ev.claim(g);ev.profile(g,consent=True,interests=['design','business'])
# Disposable test-only staff account
pw='night-test-password-1'
req=urllib.request.Request(O+'/api/pass/staff-auth/bootstrap',data=json.dumps({'key':'fictional-admin','username':'iconka','password':pw,'name':'Pilot owner','email':'iconka@example.com'}).encode(),headers={'Content-Type':'application/json','Origin':O},method='POST')
urllib.request.urlopen(req).read()
def session(ctx,g):
 jar=next(h.cookiejar for h in g['opener'].handlers if hasattr(h,'cookiejar'));ctx.add_cookies([{'name':ck.name,'value':ck.value,'domain':'localhost','path':ck.path or '/'} for ck in jar])
def waithead(pg):pg.locator('.nx-pagehead').wait_for(timeout=15000)
def view(pg,v):
 pg.goto(f'{O}/pass/team/?event={slug}&view={v}');waithead(pg);pg.wait_for_timeout(250)
def stepup(pg):
 if pg.locator('#su-pw').count():
  pg.fill('#su-pw',pw);pg.locator('#su button.btn').click()
def geometry(pg,selectors):
 return pg.evaluate("""sels=>{const out=[];for(const q of sels)for(const e of document.querySelectorAll(q)){const r=e.getBoundingClientRect();if(r.width&&r.height&&(r.left<-1||r.right>innerWidth+1))out.push({q,left:r.left,right:r.right,w:innerWidth})}return out}""",selectors)
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 c=b.new_context(viewport={'width':390,'height':844},accept_downloads=True,has_touch=True,is_mobile=True,device_scale_factor=1,reduced_motion='reduce');pg=c.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
 pg.goto(f'{O}/pass/team/?event={slug}&view=event');pg.fill('#lu','iconka');pg.fill('#lp',pw);pg.locator('#login button.btn').click();waithead(pg)
 pg.locator('#ev-pilot').click();pg.wait_for_timeout(500);stepup(pg);pg.locator('.nx-pilot-note').wait_for(timeout=10000)
 assert ev.call('workspace')['event']['pilot']
 print('PASS UI pilot enable',flush=True)
 pg.fill('#ef-date','2027-01-11');pg.fill('#ef-open','17:30');pg.fill('#ef-end','21:15');pg.fill('#ef-venue','Pilot test venue')
 pg.click('#lu-add');pg.locator('[data-lu=title]').last.fill('Test discussion');pg.locator('[data-lu=at]').last.fill('20:00')
 pg.locator('[data-lu-del]').first.click();assert pg.locator('[data-lu=title]').count()==2
 assert pg.input_value('#ef-date')=='2027-01-11' and pg.input_value('#ef-open')=='17:30' and pg.input_value('#ef-venue')=='Pilot test venue'
 assert pg.locator('[data-lu=title]').last.input_value()=='Test discussion'
 assert not geometry(pg,['#ef-date','#ef-open','#ef-end','[data-lu]','[data-lu-del]']),geometry(pg,['#ef-date','#ef-open','#ef-end','[data-lu]','[data-lu-del]'])
 pg.screenshot(path=str(OUT/'event-390.png'),full_page=True)
 pg.locator('#evf button.btn:not([type=button])').click();pg.wait_for_timeout(350);stepup(pg);pg.get_by_text('Saved. Guests see').wait_for(timeout=10000)
 assert ev.call('workspace')['event']['eventDate']=='2027-01-11'
 print('PASS mobile event form add/remove/save',flush=True)
 view(pg,'door');pg.fill('#code',ev.guests[0]['code']);pg.press('#code','Enter');pg.locator('.nx-confirm').wait_for(timeout=10000);pg.click('#admit');pg.get_by_text('Welcome in').wait_for(timeout=8000)
 for g in ev.guests[1:]:assert ev.admit(g).get('ticket')
 view(pg,'bookings');pg.locator('[data-guest] [name=n]').first.fill('First fictional guest');pg.locator('[data-guest] [name=p]').first.fill('0244000001')
 pg.click('#addg');pg.click('#addg');pg.click('#addg');assert pg.locator('[data-guest]').count()==4
 pg.locator('[data-guest] [name=n]').nth(1).fill('Second fictional guest')
 pg.fill('#bq','Nana');assert pg.locator('[data-guest]').count()==4;assert pg.locator('[data-guest] [name=n]').nth(1).input_value()=='Second fictional guest'
 pg.locator('[data-remove-guest]').last.click();assert pg.locator('[data-guest]').count()==3
 pg.wait_for_timeout(7500);assert pg.locator('[data-guest]').count()==3
 print('PASS early manual admission and multi-guest draft',flush=True)
 ss=ev.call('seat-plan',{'rows':3,'perRow':4});assert 'seating' in ss,ss
 view(pg,'seats');pg.locator('[data-seat-guest]').first.click();pg.locator('.nx-seat-detail').wait_for();assert pg.locator('.nx-seat-detail h2').inner_text().strip(),pg.locator('.nx-seat-detail').inner_text();pg.screenshot(path=str(OUT/'seat-popup-390.png'))
 pg.click('#seat-pick');pg.locator('[data-seat-empty]').first.click();pg.get_by_text('Moved.').wait_for(timeout=8000)
 pg.click('#s-csv');pg.locator('#s-png').wait_for()
 with pg.expect_download() as dl:pg.click('#s-png')
 path=OUT/'seating.png';dl.value.save_as(str(path));im=Image.open(path);assert im.format=='PNG' and im.width>700 and im.height>300
 pg.keyboard.press('Escape')
 print('PASS seating popup, move, PNG',im.size,flush=True)
 view(pg,'groups');pg.click('#g-plan');pg.locator('.nx-round').first.wait_for(timeout=10000)
 pg.locator('[data-step=rounds][data-d="1"]').click();pg.locator('[data-step=rounds][data-d="1"]').click()
 pg.click('#g-apply');pg.wait_for_function("document.querySelectorAll('.nx-round').length===5")
 assert 'undefined' not in pg.locator('.nx-why-plan').inner_text()
 pg.screenshot(path=str(OUT/'groups-390.png'),full_page=True)
 pg.locator('[data-engine=legacy]').click();pg.click('#g-apply');pg.locator('#g-apply').wait_for(state='detached',timeout=10000);assert 'undefined' not in pg.locator('.nx-why-plan').inner_text()
 pg.locator('[data-engine=oago9]').click();pg.click('#g-apply');pg.locator('#g-apply').wait_for(state='detached',timeout=10000)
 pg.click('#g-publish');pg.locator('.nx-round.live').wait_for(timeout=10000);assert ev.call('workspace')['round']==1
 print('PASS round count applied, both planners and publish',flush=True)
 assert ev.call('finance-entry',{'kind':'expense','reference':'LONG-PRINT-REFERENCE-TEST-10001','note':'A very long movement description for a printed seating arrangement','amount':1234567,'verified':True}).get('finance')
 view(pg,'money');pg.locator('[data-mk=reverse]').click();assert pg.locator('#mx .nx-single').count()==1;assert not geometry(pg,['.nx-ledger .nx-num','#mx-ref'])
 pg.screenshot(path=str(OUT/'money-390.png'),full_page=True)
 for w,h in [(320,568),(390,844),(414,736),(768,1024),(1280,600),(1366,768),(1920,1080)]:
  pg.set_viewport_size({'width':w,'height':h});view(pg,'event')
  bad=geometry(pg,['#ef-date','#ef-open','#ef-end','[data-lu]','[data-lu-del]'])
  assert not bad,(w,h,bad)
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  if w==1280:pg.screenshot(path=str(OUT/'event-1280.png'),full_page=True)
  view(pg,'money');assert not geometry(pg,['.nx-ledger .nx-num','#mx-ref'])
  print('PASS form and ledger geometry',w,h,flush=True)
 for w,h in [(320,568),(390,844),(1280,600),(1920,1080)]:
  gc=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce');session(gc,ev.guests[0]);gp=gc.new_page();gp.on('pageerror',lambda e:errors.append(str(e)))
  gp.goto(f'{O}/pass/?event={slug}&tab=passport');gp.locator('.pp-cover').first.wait_for(timeout=10000)
  gp.locator('[data-leaf="0"] .pp-front').click();assert gp.locator('.pp.is-open').count()
  gp.locator('[data-pp-next]').click();assert 'stamps' in gp.locator('[data-pp-where]').inner_text().lower(),gp.locator('[data-pp-where]').inner_text()
  assert '/classic/' not in gp.url and gp.locator('#pp-save').is_hidden()
  assert gp.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  gp.screenshot(path=str(OUT/f'passport-{w}.png'),full_page=True)
  gp.locator('[data-tab=tonight]').click();gp.locator('.nx-hello').wait_for();assert gp.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  if w>=1280:assert gp.locator('#app').bounding_box()['width']>700;gp.screenshot(path=str(OUT/f'guest-{w}.png'),full_page=True)
  gc.close();print('PASS native Passport and guest layout',w,h,flush=True)
 assert not errors,errors
 b.close()
 print('ALL V251 UI CHECKS PASSED',flush=True)
