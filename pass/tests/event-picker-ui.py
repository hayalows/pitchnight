"""Playwright smoke of the real staff event picker on a disposable local simulator."""
import os,socket,subprocess,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent/'night-sim'))
from harness import Ev,Sim

with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
server=subprocess.Popen(['node','pass/tests/night-sim/sim-preview.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port);origin=sim.O
try:
 sim.clock('2027-01-19T17:50:00Z')
 for slug,opens,ends in [('overnight','2027-01-19T18:00','2027-01-20T01:30'),
                         ('same-day','2027-01-20T19:00','2027-01-20T23:00'),
                         ('oldest','2027-01-02T18:00','2027-01-02T23:00'),
                         ('recent','2027-01-09T18:00','2027-01-09T23:00')]:
  assert Ev(sim,slug).create(title='Fictional '+slug,edition='QA',eventDate=opens[:10],opensAt=opens,endsAt=ends).get('event')
 with sync_playwright() as p:
  launch={'headless':True}
  if os.getenv('CHROMIUM_EXECUTABLE'):
   launch.update(executable_path=os.environ['CHROMIUM_EXECUTABLE'],args=['--no-sandbox'])
  b=p.chromium.launch(**launch)
  for i,w in enumerate((390,1366)):
   c=b.new_context(viewport={'width':w,'height':844},reduced_motion='reduce')
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   auth={'username':'picker-owner','password':'Fictional owner password','name':'Fictional Owner','email':'owner@example.invalid','key':'fictional-admin'}
   assert c.request.post(origin+'/api/pass/staff-auth/'+('login' if i else 'bootstrap'),data=auth,headers={'Origin':origin}).ok
   pg=c.new_page();errors=[];pg.on('pageerror',lambda err:errors.append(str(err)))
   def picker(when,slug):
    sim.clock(when+'Z')
    pg.goto(origin+'/pass/team/?event='+slug)
    pg.locator('#switch').click()
    expect(pg.locator('.nx-evlist')).to_be_visible()
   def badge(slug,text):
    expect(pg.locator('[data-ev="'+slug+'"] .nx-phase')).to_have_text(text)
   picker('2027-01-19T17:50:00','overnight')
   badge('overnight','Before doors');badge('same-day','Tomorrow')
   picker('2027-01-20T00:35:00','overnight')
   badge('overnight','Doors open');badge('same-day','Before doors')
   order=pg.locator('[data-ev]').evaluate_all('(items)=>items.map(x=>x.dataset.ev)')
   assert order==['overnight','same-day','recent','oldest'],order
   picker('2027-01-20T19:05:00','same-day')
   badge('same-day','Doors open');badge('overnight','Finished')
   expect(pg.locator('[data-ev]').first).to_have_attribute('data-ev','same-day')
   pg.goto(origin+'/pass/team/?event=qa-missing-event')
   expect(pg.locator('#picker-notice')).to_contain_text('That event is not available')
   expect(pg.locator('#picker-notice')).to_be_focused()
   expect(pg.locator('.nx-evlist')).to_be_visible()
   assert '/?event=' not in pg.url and pg.locator('input[type="password"]').count()==0
   pg.route(origin+'/api/pass/staff-auth/events',lambda route:route.fulfill(status=503,json={'error':'Event list unavailable'}),times=1)
   pg.reload()
   expect(pg.get_by_role('alert')).to_contain_text('Event list unavailable')
   pg.get_by_role('button',name='Try again').click()
   expect(pg.locator('.nx-evlist')).to_be_visible()
   assert pg.locator('main#main').count()==1
   pg.route(origin+'/api/pass/same-day/host',lambda route:route.fulfill(status=503,json={'error':'Temporary connection issue'}),times=1)
   pg.goto(origin+'/pass/team/?event=same-day&view=money')
   expect(pg.locator('main#main')).to_contain_text('Couldn’t load Money')
   expect(pg.get_by_text('Still signed in')).to_be_visible()
   assert pg.locator('input[type="password"]').count()==0
   pg.get_by_role('button',name='Try again').click()
   expect(pg.locator('[data-route=money]')).to_be_visible()
   assert not errors,errors
   print(w,'PASS before doors, live after midnight, finished after closing, same-day reopening and newest-first archive')
   c.close()
finally:
 server.terminate();server.wait(timeout=4)
