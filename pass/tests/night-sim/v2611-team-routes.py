"""Fictional Team UI coverage; run against a locally built Worker only."""
import os,sys,socket,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.dont_write_bytecode=True
from harness import Sim,Ev
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
server=subprocess.Popen(['node',str(Path(__file__).with_name('sim-preview.mjs'))],env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port);origin=sim.O;sim.clock('2027-01-21T18:30:00Z')
out=Path(os.environ['OFFSCRIPT_QA_SCREENSHOTS']) if os.environ.get('OFFSCRIPT_QA_SCREENSHOTS') else None
if out:out.mkdir(parents=True,exist_ok=True)
try:
 e=Ev(sim,'qa-team-all');assert e.create(title='Fictional Staff Audit',edition='QA',venue='Synthetic venue',eventDate='2027-01-21',opensAt='2027-01-21T18:00',endsAt='2027-01-22T01:30',lineup=[{'at':'18:00','title':'Doors'},{'at':'18:40','title':'First round'},{'at':'00:20','title':'Last table'}])['event']
 guests=[]
 for k in range(0,36,9):
  x=e.call('issue',{'reference':f'QA-{k}','amount':900,'verified':True,'guests':[{'name':f'Fictional Guest {n:02d} Mensah Boateng','phone':'+12025550'+str(100+n)} for n in range(k,k+9)]})
  assert 'passes' in x,x;guests+=x['passes']
 for g in guests[:19]:assert e.call('scan',{'admission':g['code'],'confirmed':True})['ticket']['checkedIn']
 plan=e.call('seat-plan',{'rows':8,'perRow':6});assert 'seating' in plan
 assert e.call('seat-publish',{'expectedRevision':plan['seating']['revision']})['seating']['published']
 assert e.call('plan',{'mode':'checked-in','size':4,'rounds':3,'engine':'oago9'})['plan']
 route_order=['event','team','bookings','seats','door','groups','live','report','money','more','run']
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
  session=None
  for w,h in [(1024,600),(1440,820),(414,896),(320,568)]:
   c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<500,has_touch=w<500,reduced_motion='reduce',storage_state=session)
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   if session is None:
    assert c.request.post(origin+'/api/pass/staff-auth/bootstrap',headers={'Origin':origin},data={'username':'qa-overview','password':'Fictional overview audit password','name':'Fictional Owner','email':'qa-overview@example.invalid','key':'fictional-admin'}).ok
    session=c.storage_state()
   pg=c.new_page();errors=[];pg.on('pageerror',lambda x:errors.append(str(x)));pg.goto(origin+'/pass/team/?event='+e.slug)
   expect(pg.locator('main[data-route=run]')).to_be_visible()
   if w>900:
    # On a small laptop the viewport must expose the rail's real scrolling behavior.
    for method in ['direct','wheel']:
     rail=pg.locator('.nx-rail');home=rail.locator('[data-view=run]')
     before=home.bounding_box()['y']
     if method=='direct':rail.evaluate('(r)=>r.scrollTop=r.scrollHeight')
     else:
      rail.hover(position={'x':210,'y':180});pg.mouse.wheel(0,336)
     pg.wait_for_timeout(120)
     after=home.bounding_box()['y']; scroll=rail.evaluate('(r)=>r.scrollTop')
     assert abs(after-before)<=1.0,(w,method,before,after,scroll)
     assert scroll>30,(w,method)
    home.click();expect(pg.locator('main[data-route=run]')).to_be_visible()
   for view in route_order:
    if w>900:pg.locator(f'.nx-rail [data-view={view}]').click()
    else:pg.goto(origin+'/pass/team/?event='+e.slug+'&view='+view)
    expect(pg.locator('main[data-route='+view+']')).to_be_visible()
    assert pg.evaluate('document.documentElement.scrollWidth')==w,(w,view)
    if view=='event' and w in [414,1024]:
     writes=[]
     pg.on('request',lambda req:writes.append(req.url) if req.method=='POST' and req.url.endswith('/rehearse-end') else None)
     pg.locator('#ef-title').fill('Fictional draft to keep')
     pg.locator('#ev-rehearse').click()
     expect(pg.locator('#nx-toast')).to_contain_text('Save or discard your event changes')
     expect(pg.locator('#ef-title')).to_have_value('Fictional draft to keep')
     assert not writes,writes
     pg.once('dialog',lambda d:d.accept());pg.locator('#ef-discard').click()
     expect(pg.locator('#ef-title')).to_have_value('Fictional Staff Audit')
     pg.locator('#ev-rehearse').click();expect(pg.locator('#ev-rehearse')).to_have_text('Resume event')
     pg.locator('#ev-rehearse').click();expect(pg.locator('#ev-rehearse')).to_have_text('Preview end screen')
     assert len(writes)==2,writes
     print('PASS',w,'dirty event settings block mode change; discard then preview and resume work',flush=True)
    if out and w in [1024,414]:pg.screenshot(path=str(out/f'{w}-{view}.png'))
   assert not errors,(w,errors)
   print(f'PASS {w}×{h}: all {len(route_order)} Team views, no horizontal overflow or browser errors',flush=True)
   c.close()
finally:server.terminate();server.wait(timeout=4)
