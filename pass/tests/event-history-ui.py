"""Fictional signed-in navigation tests against the local Worker; run from repo root."""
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
  for i,w in enumerate((320,414,1366)):
   c=b.new_context(viewport={'width':w,'height':844},is_mobile=w<600,has_touch=w<600,reduced_motion='reduce')
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   auth={'username':'picker-owner','password':'Fictional owner password','name':'Fictional Owner','email':'owner@example.invalid','key':'fictional-admin'}
   assert c.request.post(origin+'/api/pass/staff-auth/'+('login' if i else 'bootstrap'),data=auth,headers={'Origin':origin}).ok
   pg=c.new_page();errors=[];pg.on('pageerror',lambda err:(errors.append(err.stack),print(pg.url,err.stack)))
   pg.set_default_timeout(4000)
   def route(view):
    expect(pg.locator('main#main')).to_have_attribute('data-route',view, timeout=2500)
    assert pg.url==origin+'/pass/team/?event=overnight'+('&view='+view if view!='run' else ''),pg.url
   def visit(view):
    pg.locator('[data-view='+view+']:visible').first.click()
    route(view)
   def start():
    pg.goto(origin+'/pass/team/?event=overnight');route('run')
   def wait_for_return(old):
    pg.wait_for_function('old=>location.href===old',arg=old)
   def post(action,body,context=c):
    return context.request.post(origin+'/api/pass/staff-auth/'+action,data=body,headers={'Origin':origin})
   start();visit('bookings')
   pg.go_back();route('run')
   pg.go_forward();route('bookings')
   print(w,'basic navigation')
   for v,selector in [('bookings','input[name=n]'),('money','#mx-note'),('event','#ef-title')]:
    start()
    prev='run'
    if w<600 and v!='bookings':visit('more');prev='more'
    visit(v);visit('run');pg.go_back();route(v)
    if v=='bookings' and pg.locator('#issue').is_hidden():pg.locator('#booking-toggle').click()
    field=pg.locator(selector)
    value='Fictional private detail '+v;field.fill(value)
    url=pg.url
    state=pg.evaluate('history.state')
    assert set(state)=={'scope','at','view'}
    assert value not in str(state) and value not in url
    for operation in [pg.go_back,pg.go_forward]:
     pg.once('dialog',lambda d:d.dismiss());operation()
     wait_for_return(url)
     route(v);expect(field).to_have_value(value);expect(field).to_be_focused()
     assert state==pg.evaluate('history.state')
    pg.once('dialog',lambda d:d.accept());pg.go_back();route(prev)
    pg.go_forward();route(v)
    assert field.input_value()!=value
    print(w,v,'cancel both directions keeps draft; confirmed discard')
   start();visit('bookings');visit('door')
   pg.evaluate("history.go(-2)");route('run');pg.evaluate("history.go(2)");route('door')
   pg.route(origin+'/api/pass/staff-auth/status',lambda r:r.fulfill(status=503,json={'error':'offline'}),times=1)
   old=pg.url;pg.go_back();expect(pg.locator('#nx-toast')).to_contain_text('check access');wait_for_return(old);route('door')
   pg.go_back();route('bookings')
   print(w,'multi-step travel + connection error recovered')
   pg.locator('#switch').click()
   expect(pg.locator('.nx-evlist')).to_be_visible()
   pg.locator('[data-ev=same-day]').click()
   expect(pg.locator('main[data-route]')).to_be_visible()
   expect(pg.locator('#switch')).to_contain_text('Fictional same-day')
   old=pg.url;pg.go_back();wait_for_return(old)
   expect(pg.locator('#switch')).to_contain_text('Fictional same-day')
   print(w,'no cross-event restoration')
   start();visit('bookings');visit('more')
   pg.locator('#so').click();expect(pg.locator('#lu')).to_be_visible()
   old=pg.url;pg.go_back();wait_for_return(old)
   expect(pg.locator('#lu')).to_be_visible()
   assert not pg.locator('main[data-route]').count()
   assert post('login',auth).ok
   start();visit('bookings');visit('run')
   assert post('logout',{}).ok
   pg.go_back();expect(pg.locator('#lu')).to_be_visible()
   assert not pg.locator('main[data-route]').count()
   print(w,'logout + remote expiry')
   assert post('login',auth).ok
   start();visit('bookings');visit('run')
   inv=post('invite',{'email':str(w)+'scanner@example.invalid','role':'scanner'});assert inv.ok,inv.text()
   scanner=b.new_context()
   accepted=post('accept',{'token':inv.json()['token'],'name':'Fictional scanner','username':'scanner-'+str(w),'password':'Synthetic scanner password'},scanner)
   assert accepted.ok,accepted.text()
   c.add_cookies(scanner.cookies())
   pg.go_back();expect(pg.locator('.nx-evlist')).to_be_visible()
   pg.locator('[data-ev=overnight]').click();route('run')
   assert not pg.locator('[data-view=bookings]').count()
   assert not errors,errors
   print(w,'account changed to scanner: no bookings replay')
   scanner.close();c.close()
finally:
 server.terminate();server.wait(timeout=4)
