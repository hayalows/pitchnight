"""Compare real browser flows using synthetic event data, never production."""
import os,json,random,urllib.request,urllib.error,time
from pathlib import Path
from playwright.sync_api import sync_playwright
from harness import Sim,Ev
from PIL import Image
import cv2
PORT=int(os.environ.get('PORT','18831'));O=f'http://localhost:{PORT}';OUT=Path(os.environ['V253_OUT']);OUT.mkdir(exist_ok=True,parents=True)
CAND=os.environ.get('V253_CAND','1')=='1'
sim=Sim(PORT);sim.clock('2027-01-10T12:00:00Z');random.seed(253)
slug='demo-v253-lab';e=Ev(sim,slug)
e.create(title='Offscript Pitch Night',edition='003',venue='Kumasi Cultural Centre, Ghana',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T22:00',features={'seating':True,'groups':True,'questions':True,'phones':True,'bonus':True,'label':'Round','prompts':['What are you working on this month?']},lineup=[{'at':'18:00','title':'Doors open','kind':'doors'},{'at':'19:00','title':'Pitch presentations','kind':'pitch'},{'at':'20:15','title':'Group conversations','kind':'talk'}])
for i in range(12):
 g=e.issue(['Akua Serwaa Mensah','Kwame Owusu','Ama Boateng','Kofi Tetteh','Adwoa Asante','Nana Osei','Yaa Darko','Yaw Appiah','Abena Quaye','Kwesi Antwi','Efua Sarpong','Kojo Agbeko'][i],'+23324466'+str(i).zfill(4),7000,ref='LAB-'+str(i))[0]
 e.claim(g);e.profile(g,consent=True,nickname=g['name'].split()[0],interests=['finance','design','business'],goal='meet',participation='conversation',helpConsent=True,helpNeed='public speaking',helpOffer='graphic design',playConsent=True,followUpConsent=True)
pw='Synthetic Lab Password 2027';owner='labowner'
def auth(a,body=None,cookie=None,expected=200):
 req=urllib.request.Request(O+'/api/pass/staff-auth/'+a,data=None if body is None else json.dumps(body).encode(),headers={'Origin':O,'Content-Type':'application/json',**({'Cookie':cookie} if cookie else {})},method='GET' if body is None else 'POST')
 try:r=urllib.request.urlopen(req);status=r.status;d=json.loads(r.read());ck=r.headers.get('Set-Cookie','').split(';')[0]
 except urllib.error.HTTPError as err:status=err.code;d=json.loads(err.read());ck=''
 assert status==expected,(a,status,d)
 return d,ck
auth('bootstrap',{'key':'fictional-admin','username':owner,'password':pw,'name':'Synthetic Lab Owner','email':'owner@example.invalid'})
def session(ctx,g):
 jar=next(h.cookiejar for h in g['opener'].handlers if hasattr(h,'cookiejar'));ctx.add_cookies([{'name':ck.name,'value':ck.value,'domain':'localhost','path':ck.path or '/'} for ck in jar])
def wait_guest(pg):pg.locator('#guest-dashboard').wait_for(state='visible',timeout=15000)
def wait_staff(pg):pg.locator('.nx-pagehead').wait_for(state='visible',timeout=15000)
def check(pg):
 assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),pg.evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})')
def shot(pg,name,full=False):
 pg.evaluate('window.scrollTo(0,0)');pg.wait_for_timeout(180);pg.screenshot(path=str(OUT/(name+'.png')),full_page=full)
def view(pg,v):
 pg.goto(f'{O}/pass/team/?event={slug}&view={v}');wait_staff(pg)
def log(msg):print(msg,flush=True)
metrics={'candidate':CAND,'devices':[],'checks':[],'failures':[]}
sp=e.call('seat-plan',{'rows':3,'perRow':4})['seating'];assert e.dash(e.guests[0])['seat'] is None
assert e.call('seat-publish',{'expectedRevision':sp['revision']}).get('seating')
assert e.dash(e.guests[0])['seat']
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 errors=[]
 def watch(pg):pg.on('pageerror',lambda er:errors.append(str(er)));pg.on('dialog',lambda d:d.accept())
 devices=[('small-android',320,568),('iphone-xr',414,896),('iphone',390,844),('galaxy',360,800),('ipad',768,1024),('short-laptop',1280,600),('laptop',1366,768),('monitor',1920,1080)]
 for name,w,h in devices:
  c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<900,is_mobile=w<900,reduced_motion='reduce',accept_downloads=True)
  pg=c.new_page();watch(pg);pg.goto(f'{O}/pass/');pg.locator('#private-code').wait_for();pg.wait_for_timeout(250)
  r=pg.locator('#key-form button[type=submit]').bounding_box();fold=round(r['y']+r['height'])
  check(pg)
  if name in ['short-laptop','iphone']:shot(pg,'gate-'+name)
  if CAND and w>=1280:assert fold<=h,(name,fold,h)
  session(c,e.guests[0]);pg.goto(f'{O}/pass/?event={slug}');wait_guest(pg);check(pg)
  assert 'row ' in pg.locator('#guest-seat-location').inner_text().lower()
  if name in ['iphone','short-laptop']:shot(pg,'ticket-'+name,True)
  if CAND:
   pg.locator('#guest-door-quick').click();pg.keyboard.press('Escape');pg.locator('#guest-pref-edit').click()
  else:pg.locator('[data-guest-pane=connect]').click()
  pg.locator('#profile-summary').wait_for();pg.wait_for_timeout(300);box=pg.locator('#profile-summary').bounding_box();check(pg)
  if name in ['short-laptop','iphone']:shot(pg,'prefs-'+name,True)
  if CAND:
   assert pg.locator('.px-saved-art,[data-ask-me]').count()==0
   assert not pg.locator('#profile-values').is_visible();pg.locator('#profile-more summary').click();assert 'public speaking' in pg.locator('#profile-values').inner_text().lower();pg.locator('#profile-more summary').click()
   assert pg.locator('#edit-profile').is_visible()
  pg.locator('#edit-profile').click()
  pg.locator('#nickname').fill('Temporary change');check(pg)
  if CAND:
   pg.locator('#profile-cancel').click();pg.locator('#profile-summary').wait_for()
   assert 'Temporary change' not in pg.locator('#profile-values').text_content()
   pg.locator('#edit-profile').click();assert pg.input_value('#nickname')=='Akua'
  pg.locator('[data-guest-pane=history]').click();pg.locator('.pp-cover').first.wait_for();pg.locator('[data-leaf="0"] .pp-front').click();check(pg)
  if name in ['iphone','short-laptop']:shot(pg,'passport-'+name,True)
  metrics['devices'].append({'name':name,'width':w,'height':h,'gateButtonBottom':fold,'prefsCardHeight':round(box['height']),'overflow':False})
  log(f'PASS {name}: gate button bottom {fold}px, saved card {round(box["height"])}px, no overflow');c.close()
 # Guest admission image, independent decoding and actual staff validation.
 if CAND:
  c=b.new_context(viewport={'width':390,'height':844},accept_downloads=True);session(c,e.guests[0]);pg=c.new_page();watch(pg)
  pg.goto(f'{O}/pass/?event={slug}');wait_guest(pg)
  pg.locator('[data-style-toggle]').click();pg.locator('[data-swatches] [data-tone=blue]').click()
  with pg.expect_download(timeout=12000) as dl:pg.locator('#guest-download').click()
  f=OUT/'ticket-download.png';dl.value.save_as(str(f));im=Image.open(f);assert im.size==(900,1100)
  qr=cv2.QRCodeDetector().detectAndDecode(cv2.imread(str(f)))[0]
  assert qr==e.dash(e.guests[0])['admission'],('QR mismatch',len(qr))
  assert e.call('scan-preview',{'admission':qr},key='fictional-scanner').get('_status')==409
  metrics['checks'].append('PNG QR decoded and matches signed admission token; early entry rejected')
  c.close()
 # Staff owner and quick roster path, then a real invited scanner accepts from browser.
 c=b.new_context(viewport={'width':390,'height':844});pg=c.new_page();watch(pg)
 pg.goto(f'{O}/pass/team/?event={slug}');pg.fill('#lu',owner);pg.fill('#lp',pw);pg.locator('#login button.btn').click();wait_staff(pg)
 shot(pg,'team-run-mobile',True)
 if CAND:
  assert pg.locator('.nx-roster').is_visible()
  assert pg.locator('[data-roster=all].nx-roster-tile').inner_text().startswith('Registered')
  assert '12' in pg.locator('[data-roster=all].nx-roster-tile').inner_text()
  pg.locator('[data-roster=all].nx-roster-tile').click();pg.locator('#bq').wait_for();assert pg.locator('#blist li').count()==12;assert pg.locator('#bq').bounding_box()['y']<pg.locator('#issue').bounding_box()['y']
  metrics['checks'].append('One click from Run to full 12-person list')
  shot(pg,'team-list-mobile',True)
  view(pg,'seats');assert 'published: guests can see' in pg.locator('body').inner_text().lower()
 view(pg,'team');pg.locator('#inv-email').fill('scanner@example.invalid');pg.locator('[name=inv-role][value=scanner]').check();pg.get_by_role('button',name='Create invite link',exact=True).click();pg.locator('#inv-copy').wait_for(timeout=10000)
 inv=pg.locator('#inv-out p').nth(1).inner_text().strip()
 assert '/pass/team/#invite=' in inv,inv
 sc=b.new_context(viewport={'width':390,'height':844});sg=sc.new_page();watch(sg)
 sg.goto(inv);sg.fill('#ac-name','Fictional Door Staff');sg.fill('#ac-user','labscanner');sg.fill('#ac-pw','Synthetic Scanner Password 2027');sg.locator('#acc button.btn').click();sg.locator('[data-ev]').first.wait_for(timeout=12000);sg.locator(f'[data-ev="{slug}"]').click();wait_staff(sg)
 assert sg.locator('[data-view=bookings]').count()==0
 if CAND:
  sg.goto(f'{O}/pass/team/?event={slug}&view=door');sg.locator('#door-q').wait_for(timeout=10000);sg.fill('#door-q','Akua');sg.locator('[data-find]').wait_for()
  assert 'Akua' in sg.locator('#door-list').inner_text();assert '+233' not in sg.locator('#door-list').inner_text()
  check(sg);shot(sg,'scanner-search',True)
 metrics['checks'].append('Owner invite and scanner onboarding; bookings permission excluded')
 sim.clock('2027-01-15T18:05:00Z')
 if CAND:
  sg.reload();sg.locator('#door-q').wait_for();sg.fill('#door-q','Akua');sg.locator('[data-find]').click();sg.locator('#admit').wait_for();sg.click('#admit');sg.get_by_text('Welcome in').wait_for(timeout=10000)
  assert e.dash(e.guests[0])['ticket']['checkedIn']
  for g in e.guests[1:10]:assert e.admit(g).get('ticket')
 else:
  for g in e.guests[:10]:assert e.admit(g).get('ticket')
 sc.close()
 view(pg,'run')
 if CAND:
  assert '10' in pg.locator('[data-roster=in].nx-roster-tile').inner_text()
  pg.locator('[data-roster=in].nx-roster-tile').click();pg.locator('#bq').wait_for();assert pg.locator('#blist li').count()==10
  view(pg,'run');pg.locator('[data-roster=wait].nx-roster-tile').click();pg.locator('#bq').wait_for();assert pg.locator('#blist li').count()==2
  metrics['checks'].append('10 arrived / 2 waiting direct filtered lists')
 pg.set_viewport_size({'width':1366,'height':768});view(pg,'run');shot(pg,'team-run-laptop')
 # Actual group and poll UI.
 plan=e.call('plan',{'mode':'checked-in','size':4,'rounds':3,'engine':'oago9'})['plan'];e.call('publish',{'round':1,'expectedRevision':plan['revision'],'minutes':8})
 e.call('now',{'index':2});e.call('announce',{'text':'Round one is ready. Find your table.'})
 poll=e.call('poll-add',{'question':'Which topic next?','options':['Design','Business'],'duration':300})['poll']
 gc=b.new_context(viewport={'width':390,'height':844});session(gc,e.guests[0]);gp=gc.new_page();watch(gp)
 gp.goto(f'{O}/pass/?event={slug}&tab=room');wait_guest(gp);gp.locator('#guest-group-card').wait_for();assert 'find table' in gp.locator('#my-group').inner_text().lower()
 if CAND:assert 'what are you working on' in gp.locator('#my-group').inner_text().lower()
 gp.locator('#my-poll [data-vote]').first.click();gp.locator('#my-poll [data-vote][aria-pressed=true]').wait_for();assert not 'votes' in gp.locator('#my-poll').inner_text().lower()
 shot(gp,'live-mobile',True)
 gp.locator('[data-guest-pane=connect]').click();gp.locator('#guest-social').wait_for();recs=e.dash(e.guests[0])['recommendations'];assert recs
 gp.locator('#recommendations').get_by_role('button',name='Say hi').first.click();gp.locator('#recommendations').get_by_role('button',name='Withdraw interest').first.wait_for()
 assert not e.dash(e.guests[0])['matches']
 target=next(g for g in e.guests if g['id']==recs[0]['id']);e.call('interest',{'target':e.guests[0]['id'],'on':True},key=None,opener=target['opener'])
 gp.click('#refresh-event');gp.locator('#mutual').get_by_text('You both chose to meet.',exact=False).wait_for()
 shot(gp,'connection-mobile',True)
 metrics['checks'].append('Published round, live prompt, blind vote, one-way and reciprocal introduction')
 gc.close();c.close()
 assert not errors,errors
 metrics['checks'].append('No uncaught browser errors')
 b.close()
 (OUT/'metrics.json').write_text(json.dumps(metrics,indent=2),encoding='utf8')
 log('ALL BROWSER CHECKS PASSED '+str(len(metrics['devices']))+' device layouts')
