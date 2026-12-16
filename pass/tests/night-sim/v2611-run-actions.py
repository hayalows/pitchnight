"""Real local Worker and temporary synthetic staff, exercise the advisory buttons and visible role dashboard."""
import os,sys,socket,subprocess
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
sys.dont_write_bytecode=True
from harness import Sim,Ev
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
server=subprocess.Popen(['node',str(Path(__file__).with_name('sim-preview.mjs'))],env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port);origin=sim.O;sim.clock('2027-01-20T12:00:00Z')
captures=os.getenv('RUN_SHOTS');states={};checks=0
try:
 def create(slug,features={},lineup=[]):
  e=Ev(sim,slug)
  assert e.create(title='Pitch night',edition='001',venue='Mango Road',eventDate='2027-01-20',opensAt='2027-01-20T18:00',endsAt='2027-01-21T01:30',features=features,lineup=lineup)['event']
  return e
 e=create('qa-run',lineup=[{'at':'18:00','title':'Arrivals'},{'at':'20:00','title':'Meet the founders'}])
 empty=create('qa-empty')
 quiet=create('qa-free',dict(seating=False,groups=False,questions=False,phones=False,bonus=False))
 for ev in (e,quiet):
  for i in range(3):assert isinstance(ev.issue('Ama '+str(i+1),'+1202555010'+str(i)),list)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
  def ctx(w=1280,session=None):
   c=b.new_context(viewport={'width':w,'height':896 if w==414 else 740 if w<500 else 880},reduced_motion='reduce',is_mobile=w<500,has_touch=w<500,storage_state=session)
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort());return c
  def auth(c,action,**kw):
   r=c.request.post(origin+'/api/pass/staff-auth/'+action,data=kw,headers={'Origin':origin}); assert r.ok,r.text()
   return r.json()
  owner=ctx(); auth(owner,'bootstrap',name='Fictional owner',email='owner@example.invalid',username='owner-qa',password='Temporary fictional owner QA password 01',key='fictional-admin');states['owner']=owner.storage_state()
  for role in ('scanner','issuer','host','custom'):
   inv=auth(owner,'invite',role=role,email=role+'@example.invalid',roleName='Usher',permissions=['host','scanner'])
   c=ctx();auth(c,'accept',token=inv['token'],name='Fictional '+role,username=role+'-qa',password='Temporary fictional password '+role)
   states[role]=c.storage_state();c.close()
  def test(role,ev,route,widths=None,shot=None,form=False,closed=False):
   global checks
   for w in (widths or (360,1280)):
    c=ctx(w,states[role]);pg=c.new_page();pg.set_default_timeout(12000);errs=[];pg.on("pageerror",lambda err:errs.append(str(err)))
    pg.goto(origin+'/pass/team/?event='+ev.slug);action=pg.locator('.nx-director');expect(action).to_be_visible()
    next=action.locator('[data-view]');actual=next.get_attribute('data-view') if next.count() else None
    if captures and shot:pg.screenshot(path=str(Path(captures)/(shot+'-'+str(w)+'.png')),full_page=True)
    print(w,role,ev.slug,action.locator('h2').inner_text(),actual,'expected',route,flush=True)
    assert route==actual,(role,route,actual,action.inner_text());assert pg.evaluate('document.documentElement.scrollWidth')==w
    assert not pg.evaluate("""[...document.querySelectorAll('#main .nx-pulse-tile,#main .nx-steps li,#main .nx-director')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.innerText)"""),'overflows'
    steps=pg.locator('.nx-steps').all_text_contents()
    if role=='scanner': assert not any(any(x in s.lower() for x in ('pass','seat','group','close the night','preferences')) for s in steps),steps
    if role=='issuer': assert not any(any(x in s.lower() for x in ('seat','group','close the night')) for s in steps),steps
    if closed:assert 'still expected' not in pg.locator('#main').inner_text().lower() and pg.locator('.nx-steps button,.nx-mark,#lu-next').count()==0
    if ev is quiet:
     assert pg.locator('#main [data-view=groups],#main [data-view=seats]').count()==0
    if route:
     if w>500:next.focus();next.press('Enter')
     else:next.tap()
     expect(pg.locator('[data-route='+route+']')).to_be_visible()
     if form:expect(pg.locator('#issue')).to_be_visible()
    assert not errs,errs
    c.close();checks+=1
  test('owner',empty,'bookings',form=True)
  test('host',e,'seats',shot='seat')
  test('custom',e,'seats')
  test('issuer',e,'bookings',shot='issuer')
  test('scanner',e,'door')
  test('owner',quiet,'bookings')
  test('host',quiet,'live')
  draft=e.call('seat-plan',{'rows':2,'perRow':4});assert 'seating' in draft,draft
  test('owner',e,'seats')
  assert 'seating' in e.call('seat-publish',{'expectedRevision':draft['seating']['revision']})
  sim.clock('2027-01-20T18:32:00Z')
  test('owner',e,'door',widths=[320,360,414,768,1280],shot='door')
  test('scanner',e,'door',shot='scanner');test('issuer',e,'bookings',form=True)
  for ev in (e,quiet):
   for g in ev.guests[:2]:assert ev.admit(g)['ticket']['checkedIn']
  test('owner',e,'groups')
  test('owner',quiet,'door')
  test('host',quiet,'live')
  assert e.call('poll-add',dict(question='Who should pitch first?',options=['Ama','Nana'],duration=300))['poll']
  test('host',e,'live',shot='poll')
  sim.clock('2027-01-20T18:38:00Z')
  assert 'activity' in e.call('activity',dict(kind='conversation',seconds=180))
  test('owner',e,'live',shot='phones')
  sim.clock('2027-01-21T02:00:00Z')
  test('owner',e,'report',shot='closed',closed=True);test('scanner',e,None,closed=True);test('issuer',e,'bookings',closed=True)
  print('PASS',checks,'Run the night routes and role checks',flush=True)
finally:server.terminate();server.wait(timeout=4)

