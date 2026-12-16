"""Guest entry error recovery with the bundled Worker and fictional guest rows."""
import os,sys,socket,subprocess,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.dont_write_bytecode=True
from harness import Sim,Ev
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
server=subprocess.Popen(['node',str(Path(__file__).with_name('sim-preview.mjs'))],env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port);O=sim.O
chrome=os.environ.get('OFFSCRIPT_CHROME')
out=Path(os.environ['OFFSCRIPT_QA_SCREENSHOTS']) if os.environ.get('OFFSCRIPT_QA_SCREENSHOTS') else None
if out:out.mkdir(parents=True,exist_ok=True)
measure="""sel=>Object.fromEntries(sel.map(s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return [s,null];const r=e.getBoundingClientRect();return [s,{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),txt:e.innerText?.trim().slice(0,100),title:e.getAttribute('aria-label')}]}))"""
def refresh(pg):
 with pg.expect_response(lambda r:'/dashboard' in r.url and r.request.method=='GET',timeout=14000):
  pg.locator('#refresh-event').click()
def select(pg,pane):
 pg.locator('[data-guest-pane='+pane+']').click()
def active(pg):
 return pg.evaluate("({tag:document.activeElement.tagName,id:document.activeElement.id,txt:document.activeElement.innerText?.trim().slice(0,55),role:document.activeElement.getAttribute('role')})")
def data(pg, width, stage, sels):
 print(width,stage,json.dumps({'doc':pg.evaluate('({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,y:scrollY})'),'el':pg.evaluate(measure,sels)}),flush=True)
def shot(pg, width, stage):
 if out:pg.screenshot(path=str(out/('guest-entry-'+str(width)+'-'+stage+'.png')))
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=chrome,args=['--no-sandbox','--disable-dev-shm-usage'])
  for w,h in [(320,568),(390,844),(414,896),(768,1024),(1366,768),(1440,900)]:
   sim.clock('2027-01-15T17:55:00Z')
   e=Ev(sim,'guest-ux-'+str(w)); title='Synthetic Offscript '+str(w)
   assert e.create(title=title,edition='QA',venue='Fictional Event at the Example Centre',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T23:00',lineup=[dict(at='18:00',title='Doors open',kind='doors'),dict(at='18:10',title='Opening pitches',kind='pitch')]).get('event')
   for i in range(5):assert isinstance(e.issue('Fictional Nana Akua Serwaa Boatemaa-Frimpong '+str(i),'+1202555010'+str(i),0,ref='QA-'+str(i)),list)
   g=e.guests[0]
   c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<500,has_touch=w<500,reduced_motion='reduce',timezone_id='Africa/Accra')
   def assets(r):
    from urllib.parse import urlparse
    from pathlib import Path
    path=urlparse(r.request.url).path
    if path in ('/assets/fonts/anton-props.woff2','/assets/fonts/space-grotesk-props.woff2'):
     return r.fulfill(body=Path(path.lstrip('/')).read_bytes(),content_type='font/woff2')
    return r.continue_() if r.request.url.startswith(O+'/') else r.abort()
   c.route('**/*',assets)
   c.add_init_script("""window.labShifts=[];try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.labShifts.push([e.value,e.hadRecentInput]);}).observe({type:'layout-shift',buffered:true})}catch(e){};""")
   pg=c.new_page();errs=[];pg.on('pageerror',lambda er:errs.append(str(er)));pg.on('dialog',lambda d:d.accept())
   pg.goto(O+'/pass/')
   expect(pg.locator('#private-code')).to_be_visible()
   pg.set_default_timeout(4000)
   pg.evaluate('()=>document.fonts.ready')
   field=pg.locator('#private-code');button=pg.locator('#key-form button[type=submit]');note=pg.locator('#guest-status')
   original=field.get_attribute('aria-describedby')
   field.fill('0000-0000-0000-0000')
   for attempt in [1,2]:
    with pg.expect_response(lambda r:r.url.endswith('/access/open') and r.status==401):button.click()
    expect(note).to_contain_text('invalid')
    expect(field).to_be_focused();expect(field).to_have_attribute('aria-invalid','true')
    assert field.get_attribute('aria-describedby')=='guest-status '+original
    expect(button).to_be_enabled()
    assert note.bounding_box()['y'] >= button.bounding_box()['height']+button.bounding_box()['y']-1
    assert field.bounding_box()['y']>0
    expect(note).to_be_in_viewport(ratio=.9)
   shot(pg,w,'gate-final-invalid')
   field.fill('WWWW-WWWW-WWWW-WWWW')
   expect(note).to_be_hidden();assert not field.get_attribute('aria-invalid')
   assert field.get_attribute('aria-describedby')==original
   print(w,"PASS repeated wrong code inline, focus, retype, visible submit",flush=True)
   def network_fail(route):route.abort('failed')
   pg.route('**/api/pass/access/open',network_fail)
   button.click();expect(note).to_contain_text('Connection interrupted');expect(field).to_be_focused();assert not field.get_attribute('aria-invalid');pg.unroute('**/api/pass/access/open',network_fail)
   field.fill('0000-0000-0000-0000');expect(note).to_be_hidden()
   held=[]
   def held_response(route):held.append(route)
   pg.route('**/api/pass/access/open',held_response)
   button.click();expect(button).to_be_disabled();pg.wait_for_timeout(100);assert len(held)==1
   field.fill(g['key']);held[0].fulfill(status=401,content_type='application/json',body='{"error":"Rejected old code"}')
   expect(button).to_be_enabled();expect(note).to_be_hidden();assert not field.get_attribute('aria-invalid');assert field.get_attribute('aria-describedby')==original
   pg.unroute('**/api/pass/access/open',held_response)
   print(w,'PASS offline retry; stale failure ignored on changed code',flush=True)
   pg.keyboard.press('Enter');expect(pg.locator('#ticket-person')).to_contain_text(g['name']);expect(note).to_contain_text('Pass opened')
   expect(note).to_be_visible()
   assert note.evaluate("el=>!el.closest('#key-form')")
   refresh(pg);expect(note).to_contain_text("Event refreshed");expect(note).to_be_visible()
   assert not errs,errs
   print(w,'PASS corrected Enter, status back to dashboard',flush=True)
   c.close()
  b.close()
finally:server.terminate();server.wait(timeout=5)
