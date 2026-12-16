"""Fictional 200-person browser test; set PASS_SIM_WORKER to a built Worker if needed."""
import os,sys,socket,subprocess
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
sys.dont_write_bytecode=True
from harness import Sim,Ev
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
server=subprocess.Popen(['node',str(Path(__file__).with_name('sim-preview.mjs'))],env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port);origin=sim.O;sim.clock('2027-01-20T12:00:00Z')
try:
 e=Ev(sim,'qa-200');assert e.create(title='Fictional 200-person night',edition='QA',venue='Fixture only',eventDate='2027-01-20',opensAt='2027-01-20T18:00',endsAt='2027-01-21T01:30')['event']
 guests=[]
 for k in range(0,200,10):
  r=e.call('issue',{'reference':'FICTIONAL-'+str(k),'amount':0,'verified':True,'guests':[{'name':(f'Guest {i+1:03d}' if i%10 else f'Guest {i+1:03d} Ama Adjoa Boatemaa Mensah Owusu Amankwah'), 'phone':'+1202555'+str(1000+i)} for i in range(k,k+10)]})
  guests+=r['passes']
 assert len(guests)==200
 sim.clock('2027-01-20T18:32:00Z')
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
  auth={'username':'qa-200-owner','password':'Fictional roster owner password only'}
  admitted=0; session=None
  for count in [150,25,1,0]:
   for g in guests[admitted:200-count]:assert e.call('scan',{'admission':g['code'],'confirmed':True})['ticket']['checkedIn']
   admitted=200-count
   for w,h in [(320,568),(390,844),(414,896),(1366,768)]:
    c=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce',is_mobile=w<500,has_touch=w<500,storage_state=session)
    c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    def post(action,b):return c.request.post(origin+'/api/pass/staff-auth/'+action,data=b,headers={'Origin':origin})
    if session is None:
     assert post('bootstrap',{**auth,'email':'qa-200-owner@example.invalid','name':'Fictional owner','key':'fictional-admin'}).ok
     session=c.storage_state()
    if count==150 and w==414:
     inv=post('invite',{'email':'scanner@example.invalid','role':'scanner'});assert inv.ok,inv.text()
     sc=b.new_context(viewport={'width':414,'height':896},is_mobile=True,has_touch=True)
     sc.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
     accepted=sc.request.post(origin+'/api/pass/staff-auth/accept',data={'token':inv.json()['token'],'name':'Fictional scanner','username':'scanner-qa','password':'Synthetic scanner password 2027'},headers={'Origin':origin});assert accepted.ok,accepted.text()
     sctab=sc.new_page();sctab.goto(origin+'/pass/team/?event=qa-200')
     scanner_card=sctab.get_by_role('region',name='Not here yet',exact=True)
     expect(scanner_card.get_by_role('link',name='Message',exact=False)).to_have_count(0)
     scanner_card.get_by_role('button',name='View 150 waiting').click()
     expect(sctab.locator('[data-route=door]')).to_be_visible()
     expect(sctab.locator('#door-wait-count')).to_have_text('150')
     sctab.locator('#door-q').fill('Guest 175')
     expect(sctab.locator('#door-list li')).to_have_count(1)
     sc.close();print('PASS scanner role: 150 waiting opens and searches Door roster without contacts',flush=True)
    pg=c.new_page();errors=[];pg.on('pageerror',lambda err:errors.append(str(err)));pg.goto(origin+'/pass/team/?event=qa-200')
    card=pg.get_by_role('region',name='Not here yet',exact=True)
    expect(card.locator('.nx-arrivals-count')).to_have_text(str(count))
    assert card.locator('li').count()==min(4,count)
    assert pg.evaluate('document.documentElement.scrollWidth')==w
    if count:
     expect(card).to_contain_text(f'{200-count} of 200 checked in so far')
     cta=card.get_by_role('button',name=f'View {count} waiting',exact=True)
     expect(cta).to_be_visible()
     if count>4:expect(card).to_contain_text(f'Showing 4 of {count}')
     if count in [150,1] and w in [320,1366]:
      cta.click()
      expect(pg.locator('[data-f=wait]')).to_have_attribute('aria-pressed','true')
      expect(pg.locator('li.nx-booking-row')).to_have_count(count)
    else:
     expect(card).to_contain_text('Everyone with an active pass checked in')
     expect(card.get_by_role('button')).to_have_count(0)
    assert not errors,errors;print(f'PASS {200-count} arrived / {count} waiting at {w}px',flush=True);c.close()
finally:server.terminate();server.wait(timeout=4)
