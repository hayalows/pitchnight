"""Real Chromium geometry checks with a fictional Row 5 long-name fixture."""
import json, os, subprocess, tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
repo=Path(__file__).resolve().parents[2]
long_name='Nana Adwoa Serwaa Mensah-Agyeman'
unbroken='FictionalLongUnbrokenFamilyNameForRowFive'
with tempfile.TemporaryDirectory(prefix='offscript-grid-') as d:
 dst=Path(d)/'assets.json'
 source=Path(os.environ.get('OFFSCRIPT_TEST_SOURCE',repo))
 subprocess.run(['node',str(Path(__file__).with_name('v260-assets.mjs')),str(source),str(dst)],check=True)
 assets=json.loads(dst.read_text())
 def route(req,per):
  path=urlparse(req.request.url).path
  if path in assets:
   b,c,*_=assets[path];return req.fulfill(body=b,content_type=c)
  if not path.startswith('/api/pass/'):return req.fulfill(status=404)
  slug,action=path.split('/')[-2:]
  guests=[{'id':'short','name':'Ama','code':'SHORT','checkedIn':True},{'id':'long','name':long_name,'code':'LONG','checkedIn':True},{'id':'unbroken','name':unbroken,'code':'UNBROKEN','checkedIn':False}]
  slots=[None]*(per*5)
  slots[0]='short';slots[4*per]='long';slots[4*per+1]='unbroken'
  if action=='status': data={'account':{'owner':True,'name':'Fictional host'}}
  elif action=='workspace': data={'event':{'title':'Fictional Demo','edition':'QA','phase':'open','features':{'seating':True}},'permissions':['admin','host'],'director':{'facts':{'checked':2,'total':3,'waiting':1,'seatPending':0,'seatingStatus':'published'},'action':{}}}
  elif action=='seating': data={'guests':guests,'seating':{'rows':5,'perRow':per,'slots':slots,'published':True,'waiting':0},'availability':{'remaining':len(slots)-3,'capacity':len(slots)}}
  elif action=='seat-options':data={'options':[]}
  elif action=='host':data={'guests':[]}
  else:data={'tickets':[]}
  req.fulfill(json=data)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox'])
  for cols in [6,12]:
   for width in [320,390,1024,1440]:
    c=b.new_context(viewport={'width':width,'height':850},is_mobile=width<901,has_touch=width<901,reduced_motion='reduce')
    c.route('**/*',lambda req:route(req,cols))
    page=c.new_page();page.goto('https://qa.offscript.test/pass/team/?event=fixture&view=seats')
    expect(page.locator('.nx-srow')).to_have_count(5)
    data=page.evaluate("""() => [...document.querySelectorAll('.nx-srow')].map(r=>[...r.querySelectorAll('.nx-seat')].map(n=>{const b=n.getBoundingClientRect();return [b.x,b.width,b.height]}))""")
    assert all(abs(a[k]-b[k])<.5 for row in data for a,b in zip(row,data[0]) for k in range(3)), (cols,width,data)
    assert all(x[2]>=64 for x in data[0])
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    expect(page.get_by_role('button',name=f'Seat R5-01, {long_name}, checked in')).to_have_count(1)
    page.get_by_role('button',name=f'Seat R5-02, {unbroken}, reserved').click()
    expect(page.get_by_role('heading',name=unbroken)).to_be_visible()
    expect(page.locator('.nx-over [data-close]').first).to_be_focused()
    page.get_by_role('button',name='Suggest a seat').press('Enter')
    expect(page.locator('#seat-moving-name')).to_be_focused()
    page.get_by_role('button',name='Cancel').click()
    expect(page.get_by_role('button',name=f'Seat R5-02, {unbroken}, reserved')).to_be_focused()

    print(f'PASS aligned rectangles and full-name selection: {cols} columns at {width}px',flush=True)
    c.close()
  b.close()
