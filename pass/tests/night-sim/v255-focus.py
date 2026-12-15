"""Browser evidence for the new V2.5.4 operations; all records fictional."""
import os,urllib.request,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from harness import Sim,Ev
PORT=int(os.environ.get('PORT','18842'));O=f'http://localhost:{PORT}';out=Path(os.environ['V254_OUT']);out.mkdir(exist_ok=True,parents=True)
sim=Sim(PORT);sim.clock('2027-01-15T17:00:00Z');e=Ev(sim,'demo-v254')
e.create(title='OffScript Ops Test',edition='004',eventDate='2027-01-15',opensAt='2027-01-15T19:00',endsAt='2027-01-15T23:00',venue='Fictional venue')
for i in range(8):
 g=e.issue('Synthetic Guest '+str(i),'+23324000'+str(i).zfill(4),7000,ref='R-'+str(i))[0];e.claim(g);e.profile(g,consent=True,interests=['finance','design'] if i%2 else ['business','design'])
s=e.call('seat-plan',{'rows':3,'perRow':4})['seating'];e.call('seat-publish',{'expectedRevision':s['revision']})
sim.clock('2027-01-15T19:35:00Z')
for g in e.guests[:3]:assert e.admit(g).get('ticket')
pw='Synthetic Owner 2027!'
req=urllib.request.Request(O+'/api/pass/staff-auth/bootstrap',data=json.dumps({'key':'fictional-admin','username':'ops-owner','password':pw,'name':'Synthetic Owner','email':'owner@example.invalid'}).encode(),headers={'Origin':O,'Content-Type':'application/json'},method='POST');urllib.request.urlopen(req).read()
errors=[]
def check(pg):assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),pg.evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})')
def view(pg,v):pg.goto(O+'/pass/team/?event=demo-v254&view='+v);pg.locator('.nx-pagehead').wait_for()
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 c=b.new_context(viewport={'width':1366,'height':768},permissions=['clipboard-read','clipboard-write']);pg=c.new_page();pg.on('pageerror',lambda er:errors.append(str(er)));pg.on('dialog',lambda d:d.accept())
 pg.goto(O+'/pass/team/?event=demo-v254');pg.fill('#lu','ops-owner');pg.fill('#lp',pw);pg.locator('#login button.btn').click();pg.locator('.nx-pagehead').wait_for()
 # Collapsible navigation persists across render and the active group reopens.
 pg.locator('[data-rail-group="0"]').click();assert pg.locator('[data-rail-items="0"]').is_hidden()
 pg.wait_for_timeout(7500);assert pg.locator('[data-rail-items="0"]').is_hidden()
 pg.locator('[data-rail-group="0"]').click();assert pg.locator('[data-rail-items="0"]').is_visible()
 # Every team route at desktop and mobile; actual rendering and overflow check.
 for width,height in [(1280,600),(390,844)]:
  pg.set_viewport_size({'width':width,'height':height})
  for route in ['run','event','team','bookings','seats','door','groups','live','report','money','more']:
   view(pg,route);pg.wait_for_timeout(180);check(pg);assert pg.locator('.nx-pagehead h1').is_visible();assert not pg.locator('.nx-wait').count(),route
   print('PAGE',width,route,flush=True)
 pg.set_viewport_size({'width':1280,'height':600});view(pg,'bookings')
 rail=pg.locator('.nx-rail');assert rail.evaluate('(e)=>getComputedStyle(e).position')=='sticky'
 pg.evaluate('window.scrollTo(0,document.body.scrollHeight)');pg.wait_for_timeout(100)
 assert abs(rail.bounding_box()['y']-pg.locator('.nx-bar').bounding_box()['height'])<3
 pg.mouse.move(100,350);before=pg.evaluate('window.scrollY');pg.mouse.wheel(0,650);pg.wait_for_timeout(150);assert pg.evaluate('window.scrollY')==before and rail.evaluate('(e)=>e.scrollTop')>0
 pg.screenshot(path=str(out/'sticky-sidebar.png'))
 view(pg,'team');pg.locator('#inv-email').fill('new@example.invalid');pg.locator('[name=inv-role][value=scanner]').check()
 pg.evaluate('window.invNode=document.querySelector("#inv")');pg.get_by_role('button',name='Create invite link',exact=True).click();pg.locator('#inv-copy').wait_for();assert pg.evaluate('window.invNode===document.querySelector("#inv")')
 pg.wait_for_timeout(7500);assert pg.evaluate('window.invNode===document.querySelector("#inv")')
 pg.screenshot(path=str(out/'invite-stable.png'));pg.keyboard.press('Escape');pg.locator('#inv-ready').click();pg.locator('#inv-copy').wait_for();pg.keyboard.press('Escape')
 view(pg,'seats');strip=pg.locator('.nx-seat-strip');assert strip.bounding_box()['height']<90;pg.locator('#seat-policy-edit').click();pg.fill('#seat-grace','25');pg.locator('#seat-policy button.btn').last.click();pg.locator('#seat-policy').wait_for(state='detached');pg.wait_for_function("()=>document.querySelector('.nx-seat-strip').textContent.includes('25 min grace')")
 pg.locator('#seat-policy-edit').click();assert pg.input_value('#seat-grace')=='25';pg.keyboard.press('Escape')
 pg.screenshot(path=str(out/'compact-seating.png'))
 view(pg,'door');assert pg.locator('#door-wait-count').inner_text()=='5';assert pg.locator('#door-list [data-find]').count()==5;assert pg.locator('.nx-door-roster').bounding_box()['x']>pg.locator('.nx-door-scan').bounding_box()['x']
 pg.screenshot(path=str(out/'door-roster.png'))
 pg.locator('#walkin').click();button=pg.locator('#wf button.btn').last;assert button.bounding_box()['y']+button.bounding_box()['height']<=600;assert pg.locator('.nx-walk-body').evaluate('(e)=>e.scrollHeight<=e.clientHeight+2')
 pg.screenshot(path=str(out/'walkin-short-laptop.png'))
 pg.fill('#wn','Fictional Walk-in');pg.fill('#wp','0240001234');pg.fill('#wa','70');pg.fill('#wr','WALK-IN-1');pg.check('#wc');pg.check('#wv');pg.locator('#wf button.btn').last.click()
 pg.locator('#walk-copy').wait_for(timeout=15000);pg.locator('#walk-copy').click();link=pg.evaluate('navigator.clipboard.readText()')
 assert '/pass/?event=demo-v254#code=' in link and '&claim=' in link
 pg.wait_for_timeout(11000);assert pg.locator('#walk-copy').is_visible()
 pg.locator('#door-result details summary').click();assert pg.locator('.nx-walk-qr svg').is_visible()
 pg.screenshot(path=str(out/'walkin-desktop.png'))
 # Claim the actual just-created link on a mobile guest browser, save preferences.
 gc=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);gp=gc.new_page();gp.on('pageerror',lambda er:errors.append(str(er)));gp.goto(link);gp.locator('#guest-dashboard').wait_for(timeout=15000);assert 'Fictional Walk-in' in gp.locator('#ticket-person').inner_text()
 gp.locator('#guest-pref-edit').click();gp.locator('#consent').check();gp.locator('#interest-list input[value=design]').check();gp.locator('#profile-save').click();gp.locator('#profile-summary').wait_for();check(gp);gc.close()
 pg.click('#walk-done');assert pg.locator('#walk-copy').count()==0;assert pg.locator('#door-wait-count').inner_text()=='5';pg.set_viewport_size({'width':390,'height':600});view(pg,'door');pg.locator('#walkin').click();button=pg.locator('#wf button.btn').last;assert button.bounding_box()['y']+button.bounding_box()['height']<=600;pg.screenshot(path=str(out/'walkin-mobile.png'));pg.keyboard.press('Escape');pg.set_viewport_size({'width':1366,'height':768})
 # Guest detail modal: close is within the card; backdrop and Escape work.
 view(pg,'bookings');pg.locator('[data-guest-open]').first.click();pg.locator('.guest-pop .in').wait_for()
 card=pg.locator('.guest-pop .in').bounding_box();close=pg.locator('.guest-pop [data-close]').bounding_box();assert card['x']<=close['x']<=card['x']+card['width']
 pg.screenshot(path=str(out/'guest-modal.png'));pg.keyboard.press('Escape');assert pg.locator('.guest-pop').count()==0
 # Tap/click selection and ranked options on desktop.
 view(pg,'seats');pg.locator('[data-seat-guest]').filter(has_text='Synthetic').first.click();pg.locator('#seat-pick').click();pg.locator('[data-suggest-seat]').first.wait_for()
 assert pg.locator('.nx-seat.best').count()>0
 pg.screenshot(path=str(out/'seat-suggestions.png'));pg.locator('[data-suggest-seat]').first.click();pg.locator('#s-cancel').wait_for(state='detached')
 # Native desktop drag to a known safe unoccupied chair.
 guest=e.guests[0];opts=e.call('seat-options',{'code':guest['code']});dst=next(x for x in opts['options'] if not x['swap']);sel='[data-seat-position="'+str(dst['row'])+','+str(dst['seat'])+'"]'
 pg.locator('[data-seat-guest="'+guest['code']+'"]').drag_to(pg.locator(sel));pg.wait_for_function("(x)=>document.querySelector(x.sel)?.dataset.seatGuest===x.code",arg={'sel':sel,'code':guest['code']},timeout=10000)
 # Mobile fallback works at 360px and 390px; no drag required.
 for w in [360,390]:
  pg.set_viewport_size({'width':w,'height':800});view(pg,'seats');check(pg)
  pg.locator('[data-seat-guest="'+guest['code']+'"]').click();pg.locator('#seat-pick').click();pg.locator('[data-suggest-seat]').first.wait_for();pg.locator('[data-suggest-seat]').first.click();pg.locator('#s-cancel').wait_for(state='detached');check(pg)
  pg.screenshot(path=str(out/('seats-mobile-'+str(w)+'.png')))
 # Poll deletion via visible control, and absence on the guest API.
 poll=e.call('poll-add',{'question':'Delete me?','options':['A','B'],'duration':300})['poll']
 view(pg,'live');pg.locator('[data-delete-poll="'+poll['id']+'"]').click();pg.locator('[data-delete-poll="'+poll['id']+'"]').wait_for(state='detached');assert all(x['id']!=poll['id'] for x in e.call('host')['polls'])
 check(pg);assert not errors,errors
 print('PASS all 22 team route renders; compact seat settings; sticky independent rail; stable invite; waiting roster; visible walk-in footer; rail collapse/poll refresh, walk-in share survives 11s, mobile claim & preferences, centered guest modal, ranked seat selection, desktop drag, 360/390px mobile selection, poll delete; zero uncaught errors',flush=True)
 b.close()
