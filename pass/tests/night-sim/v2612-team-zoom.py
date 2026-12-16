"""Phone navigation and 200% reproduction with real synthetic 200 guest Worker data.
Run from repo root with PASS_SIM_WORKER and OFFSCRIPT_CHROME paths. No external access."""
import os,socket,subprocess,sys,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.dont_write_bytecode=True
sys.path.insert(0,'pass/tests/night-sim')
from harness import Sim,Ev
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
worker=Path(os.getenv('PASS_SIM_WORKER','pass/edge.generated.mjs'))
print('Worker SHA-256:',hashlib.sha256(worker.read_bytes()).hexdigest(),flush=True)
server=subprocess.Popen(['node','pass/tests/night-sim/sim-preview.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port);origin=sim.O
out=Path(os.environ['OFFSCRIPT_QA_SCREENSHOTS']) if os.environ.get('OFFSCRIPT_QA_SCREENSHOTS') else None
if out:out.mkdir(parents=True,exist_ok=True)
try:
 sim.clock('2027-01-20T12:00:00Z')
 e=Ev(sim,'qa-zoom');assert e.create(title='Fictional 200-person night',edition='QA',venue='Synthetic venue',eventDate='2027-01-20',opensAt='2027-01-20T18:00',endsAt='2027-01-21T01:30')['event']
 guests=[]
 for k in range(0,200,10):
  r=e.call('issue',{'reference':'FICTIONAL-'+str(k),'amount':0,'verified':True,'guests':[{'name':f'Guest {i+1:03d} Test', 'phone':'+1202555'+str(1000+i)} for i in range(k,k+10)]})
  guests+=r['passes']
 assert len(guests)==200
 sim.clock('2027-01-20T18:32:00Z')
 for g in guests[:100]:assert e.call('scan',{'admission':g['code'],'confirmed':True})['ticket']['checkedIn']
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('OFFSCRIPT_CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
  session=None
  for w,h in [(320,568),(390,844),(414,896)]:
   c=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce',is_mobile=True,has_touch=True,storage_state=session)
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   if not session:
    assert c.request.post(origin+'/api/pass/staff-auth/bootstrap',data={'username':'qa-zoom-owner','password':'Fictional roster owner password only','name':'Fictional owner','email':'qa-zoom@example.invalid','key':'fictional-admin'},headers={'Origin':origin}).ok
    session=c.storage_state()
   pg=c.new_page();errors=[];pg.on('pageerror',lambda err:errors.append(str(err)));pg.goto(origin+'/pass/team/?event=qa-zoom&view=bookings')
   expect(pg.locator('#tabs .nx-tab-badge')).to_have_text('99+')
   expect(pg.locator('.nx-booking-row')).to_have_count(200)
   for zoom in (100,125,150,200):
    pg.evaluate("z=>document.documentElement.style.fontSize=z+'%'",zoom)
    fit=pg.evaluate("""()=>{
      const el=s=>document.querySelector(s),box=s=>el(s).getBoundingClientRect();
      return {phaseOverlap:box('.nx-bar .nx-phase').right-box('.nx-meter').left,
       scroll:el('#tabs').scrollWidth-el('#tabs').clientWidth,moreOverflow:box('#tabs [data-view=more]').right-innerWidth,
       badgeOverflow:box('#tabs .nx-tab-badge').right-box('#tabs [data-view=door]').right,
       filterOverflow:Math.max(...[...document.querySelectorAll('.nx-booking-tools .nx-filters button')].map(n=>n.scrollWidth-n.clientWidth))};
    }""")
    print(w,zoom,fit,flush=True)
    if out and zoom in (100,200):pg.screenshot(path=out/f'team-bar-{w}-{zoom}.png')
    assert max(fit.values())<=0.5,(w,zoom,fit)
   for view in ('more','run','groups','door','bookings'):
    pg.locator('#tabs [data-view='+view+']').tap()
    expect(pg.locator('main[data-route='+view+']')).to_be_visible()
   assert not errors,errors
   print('PASS',w,'all five tabs by touch at 200% root text',flush=True);c.close()
finally:server.terminate();server.wait(timeout=5)
