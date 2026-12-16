"""Browser interleaving check: a slow scan preview must not overlap walk-in."""
import json, os, subprocess,tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix='offscript-door-race-') as d:
 out=Path(d)/'ui.json'
 subprocess.run(['node',str(Path(__file__).with_name('v260-assets.mjs')),str(repo),str(out)],check=True)
 assets=json.loads(out.read_text());waiting=[]
 def route(r):
  path=urlparse(r.request.url).path
  if path in assets:
   body,ctype,*_=assets[path];return r.fulfill(body=body,content_type=ctype)
  if not path.startswith('/api/pass/'):return r.fulfill(status=404)
  action=path.split('/')[-1]
  if action=='scan-preview':
   waiting.append(r);return
  if action=='status':data={'account':{'owner':True,'name':'QA'}}
  elif action=='workspace':data={'event':{'title':'QA','edition':'TEST','phase':'open','features':{'seating':False}},'permissions':['admin'],'director':{'facts':{'checked':0,'total':0,'waiting':0,'preferencesSaved':0,'seatPending':0,'seatingStatus':'unset'},'action':{}},'seatAvailability':{'remaining':None}}
  elif action=='host':data={'round':0,'guests':[]}
  else:data={'tickets':[]}
  r.fulfill(json=data)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox'])
  for width in [390,1366]:
   ctx=b.new_context(viewport={'width':width,'height':850},has_touch=width<900,is_mobile=width<900)
   ctx.route('**/*',route)
   pg=ctx.new_page();pg.goto('https://qa.offscript.test/pass/team/?event=qa&view=door')
   pg.locator('#code').fill('BCDF-GHJK')
   with pg.expect_request('**/scan-preview'):pg.locator('#code-form').evaluate('(f)=>f.requestSubmit()')
   pg.locator('#walkin').click()
   expect(pg.locator('#wf')).to_have_count(0)
   expect(pg.locator('#nx-toast')).to_contain_text('Finish the current check-in first.')
   waiting.pop().fulfill(json={'ticket':{'id':'qa','name':'Synthetic Guest','code':'BCDF-GHJK','type':'paid'},'seat':None})
   expect(pg.get_by_role('region',name='Confirm guest')).to_be_visible()
   pg.get_by_role('button',name='Not them').click()
   pg.locator('#walkin').click()
   expect(pg.locator('#wf')).to_have_count(1)
   pg.keyboard.press('Escape')
   expect(pg.locator('#wf')).to_have_count(0)
   print(f'PASS pending scan before walk-in modal at {width}px',flush=True)
   ctx.close()
  b.close()
