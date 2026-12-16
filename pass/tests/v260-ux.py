import json, os, subprocess, tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[2]
base=Path(os.environ.get('OFFSCRIPT_QA_ARTIFACTS') or tempfile.mkdtemp(prefix='offscript-ux-'))
base.mkdir(parents=True,exist_ok=True)
artifact=base/'ux-assets.json'
subprocess.run(['node',str(Path(__file__).with_name('v260-assets.mjs')),str(repo),str(artifact)],check=True)
assets=json.loads(artifact.read_text())
chrome=os.environ.get('OFFSCRIPT_CHROME')
def staff(slug):
 return {'event':{'title':'Synthetic '+slug,'edition':'QA','eventDate':'2027-01-19','venue':'Fixture venue', 'phase':'open','features':{'seating':slug!='beta','groups':True}},'permissions':['admin','issuer','host','scanner'],'director':{'facts':{'checked':0,'total':0,'waiting':0,'preferencesSaved':0,'seatPending':0,'seatingStatus':'unset','openPolls':0},'action':{'code':'test','title':'Fixture','body':'No real guests'}},'seatAvailability':{'remaining':7}}
def route(r):
 u=urlparse(r.request.url)
 if u.path in assets:
  b,ctype,*_=assets[u.path];r.fulfill(body=b,content_type=ctype);return
 if not u.path.startswith('/api/pass/'):
  r.fulfill(status=404);return
 slug,act=u.path.split('/')[-2:]
 if slug=='staff-auth' and act=='status': d={'account':{'id':'fixture','owner':True,'name':'QA User'}}
 elif slug=='staff-auth' and act=='events': d={'events':[{**staff(k)['event'],'slug':k} for k in ('alpha','beta')]}
 elif act=='workspace': d=staff(slug)
 elif act=='host': d={'round':0,'guests':[]}
 elif act in ('records','door-roster','seating'): d={'tickets':[],'guests':[]}
 elif act=='scan-preview': d={'ticket':{'id':'fixture','code':'BCDF-GHJK','name':'Fictional Person','type':'paid'},'seat':None}
 elif act=='scan': r.fulfill(status=503,json={'error':'Synthetic connection uncertainty'});return
 else: d={}
 r.fulfill(json=d)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=chrome,args=['--no-sandbox'])
 for name,w,h in [('mobile-small',320,740),('mobile',390,844),('desktop',1200,680),('desktop-wide',1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},has_touch=name.startswith('mobile'),is_mobile=name.startswith('mobile'),timezone_id='America/New_York')
  ctx.route('**/*',route); pg=ctx.new_page();err=[];pg.on('pageerror',lambda e:err.append(str(e)))
  pg.goto('https://qa.offscript.test/pass/team/?event=alpha&view=event')
  expect(pg.locator('#ef-title')).to_have_value('Synthetic alpha')
  pg.locator('#ef-title').fill('Unsaved name');pg.locator('#ef-date').fill('');pg.locator('#ef-open').fill('18:00');pg.locator('#ef-end').fill('23:45')
  pg.locator('#lu-add').click()
  expect(pg.locator('#ef-open')).to_have_value('18:00');expect(pg.locator('#ef-end')).to_have_value('23:45')
  pg.once('dialog',lambda d:d.dismiss());pg.locator('#switch').click()
  expect(pg.locator('#ef-title')).to_have_value('Unsaved name')
  assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
  btn=pg.locator('#ev-rehearse');box=btn.bounding_box();assert box['x']>=0 and box['x']+box['width']<=w+1,box
  pg.screenshot(path=str(base/f'{name}-settings.png'),full_page=True)
  pg.once('dialog',lambda d:d.accept());pg.locator('#switch').click()
  expect(pg.get_by_role('heading',name='Pick the night.')).to_be_visible()
  pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))");pg.keyboard.press('2')
  expect(pg.get_by_role('heading',name='Pick the night.')).to_be_visible()
  pg.locator('[data-ev=beta]').click();expect(pg.locator('#switch')).to_contain_text('Synthetic beta');assert 'event=beta' in pg.url,pg.url
  if name.startswith('mobile'): pg.locator('#tabs [data-view=door]').click()
  else: pg.locator('.nx-rail [data-view=door]').click()
  pg.locator('#code').fill('BCDF-GHJK');pg.locator('#code-form button').click();expect(pg.get_by_role('region',name='Confirm guest')).to_be_visible()
  pg.locator('#code').fill('XXXX-YYYY');pg.locator('#code-form').evaluate('(f)=>f.requestSubmit()');expect(pg.get_by_role('region',name='Confirm guest')).to_be_visible()
  pg.locator('#admit').click();expect(pg.get_by_text('Check admission in the roster before trying again')).to_be_visible()
  assert not err,err
  if name.startswith('mobile'):
   pg.locator('#tabs [data-view=more]').click()
   expect(pg.get_by_role('heading',name='More tools.')).to_be_visible()
   expect(pg.locator('#main [data-view=money]')).to_be_visible()
   assert pg.locator('#main [data-view=door]').count()==0
  else:
   pg.get_by_role('link',name='Staff account').click()
   expect(pg.get_by_role('heading',name='Staff account.')).to_be_visible()
   expect(pg.locator('.nx-rail [data-view=money]')).to_be_visible()
   expect(pg.locator('#main [data-view=money]')).to_be_hidden()
  pg.goto('https://qa.offscript.test/pass/')
  entry=pg.locator('#private-code')
  entry.fill('http://');pg.locator('#key-form button').click()
  expect(entry).to_have_value('http://');expect(pg.locator('#private-code-help')).to_contain_text('complete private link')
  entry.fill('BCDF-GHJK');pg.locator('#key-form button').click()
  expect(pg.locator('#recovery-email')).to_be_focused();expect(pg.locator('#recovery-code')).to_have_value('BCDF-GHJK')
  assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
  pg.screenshot(path=str(base/f'{name}-recovery.png'),full_page=True)
  assert not err,err
  print(name,'PASS draft preservation, layout, event switch, check-in, guest entry and recovery',flush=True)
  ctx.close()
 b.close()
