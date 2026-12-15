"""Unified guest interface integration on an isolated in-memory event."""
import json,os,random,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
from harness import Sim,Ev
PORT=int(os.environ.get('PORT','18811'));O=f'http://localhost:{PORT}';OUT=Path(os.environ['V252_OUT']);OUT.mkdir(exist_ok=True)
sim=Sim(PORT);sim.clock('2027-01-10T12:00:00Z');random.seed(252)
slug='demo-v252-guest';e=Ev(sim,slug)
e.create(title='Pitch Night',edition='002',venue='Kumasi Creative Hub',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T22:00',lineup=[{'at':'18:00','title':'Doors open','kind':'doors'},{'at':'19:00','title':'Pitch presentations','kind':'pitch'}])
for i in range(7):
 g=e.issue('Nana Akua Serwaa Boatemaa-Frimpong '+str(i),'+23324456'+str(i).zfill(4),7000,ref='TEST-'+str(i))[0]
 if i<6:
  e.claim(g);e.profile(g,consent=True,interests=['design','business'],playConsent=True,followUpConsent=True)
assert e.call('pilot-mode',{'on':True,'confirmed':True}).get('event',{}).get('pilot')
assert e.call('announce',{'text':'Please take your seats.'})
def session(ctx,g):
 jar=next(h.cookiejar for h in g['opener'].handlers if hasattr(h,'cookiejar'));ctx.add_cookies([{'name':ck.name,'value':ck.value,'domain':'localhost','path':ck.path or '/'} for ck in jar])
def wait(pg):pg.locator('#guest-dashboard').wait_for(state='visible',timeout=15000)
def check(pg):
 assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),pg.evaluate('({scroll:document.documentElement.scrollWidth,viewport:innerWidth})')
def shot(pg,name):
 pg.evaluate('window.scrollTo(0,0)');pg.wait_for_timeout(150);pg.screenshot(path=str(OUT/(name+'.png')),full_page=True)
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 errors=[]
 for w,h in ([] if os.environ.get('V252_FAST') else [(320,568),(390,844),(768,1024),(1280,600),(1440,900)]):
  c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,reduced_motion='reduce')
  session(c,e.guests[0]);pg=c.new_page();pg.on('pageerror',lambda er:errors.append(str(er)));pg.on('dialog',lambda d:d.accept())
  pg.goto(f'{O}/pass/?event={slug}');wait(pg)
  assert pg.locator('.px-ticket').is_visible() and pg.locator('#guest-pilot').is_visible()
  assert pg.locator('#guest-announcement').is_visible() and 'Please take' in pg.locator('#guest-announcement').inner_text()
  assert pg.locator('.pg-lineup li').count()==2
  check(pg);shot(pg,f'pass-{w}')
  pg.locator('[data-door-open]').click();assert pg.locator('#door-mode').is_visible();pg.locator('[data-door-close]').click()
  pg.locator('[data-style-toggle]').click();assert pg.locator('#ticket-style').is_visible()
  pg.locator('[data-guest-pane=live]').click();assert pg.locator('#guest-room-locked').is_visible()
  pg.locator('[data-guest-pane=connect]').click()
  if pg.locator('#edit-profile').is_visible():pg.locator('#edit-profile').click()
  assert pg.locator('#play-consent').is_visible() and pg.locator('#help-consent').is_visible() and pg.locator('#followup-consent').is_visible()
  check(pg);shot(pg,f'preferences-{w}')
  pg.locator('[data-guest-pane=history]').click();pg.locator('.pp-cover').first.wait_for()
  assert pg.locator('#passport-pilot').is_visible() and pg.locator('#passport-stamp').is_hidden()
  shot(pg,f'passport-cover-{w}')
  pg.locator('[data-leaf="0"] .pp-front').click();assert pg.locator('.pp.is-open').count()
  pg.locator('[data-pp-next]').click();assert 'stamps' in pg.locator('[data-pp-where]').inner_text().lower()
  check(pg);shot(pg,f'passport-open-{w}')
  pg.goto(f'{O}/pass/classic/?event={slug}&tab=passport');wait(pg)
  assert '/classic/' not in pg.url and pg.locator('#passport-book').is_visible()
  assert pg.locator('#key-settings').count()==1 and pg.locator('#passkey-settings').count()==1
  print('PASS guest layout, QR dialog, style, preferences, native book and redirect',w,h,flush=True);c.close()
 # fresh link through old classic path preserves fragment and claims
 g=e.guests[6];c=b.new_context(viewport={'width':390,'height':844});pg=c.new_page();pg.on('pageerror',lambda er:errors.append(str(er)));pg.on('dialog',lambda d:d.accept())
 pg.goto(f'{O}/pass/classic/?event={slug}#code={g["code"]}&claim={g["claim"]}');wait(pg);assert '/classic/' not in pg.url;pg.wait_for_timeout(700)
 assert pg.locator('#ticket-person').inner_text().strip();pg.locator('[data-guest-pane=connect]').click()
 if pg.locator('#edit-profile').is_visible():pg.locator('#edit-profile').click()
 pg.locator('#consent').check();pg.locator('#interest-list input[value=design]').check();pg.locator('#help-consent').check();pg.select_option('#help-need','graphic design');pg.select_option('#help-offer','web development');pg.locator('#play-consent').check();pg.locator('#followup-consent').check()
 pg.locator('#profile-save').click();pg.locator('#profile-summary').wait_for(timeout=10000);pg.wait_for_timeout(350);assert pg.locator('#profile-summary').is_visible()
 pg.locator('#key-settings summary').click();pg.locator('#create-key').click();pg.wait_for_timeout(700);assert pg.locator('#key-result').is_visible(),pg.locator('#guest-status').inner_text();key=pg.input_value('#key-result-value');assert len(key)>16
 pg.wait_for_timeout(500);pg.locator('#dismiss-key').click();pg.locator('#logout').click();pg.locator('#claim-panel').wait_for()
 pg.fill('#private-code',key);pg.locator('#key-form button[type=submit]').click();wait(pg)
 assert pg.locator('#ticket-person').inner_text().strip()
 print('PASS fresh claim via redirect, saved consent fields, private-code generation, sign-out and native reopen',flush=True)
 c.close()
 # actual server state drives new guest panels and OAGO group
 for g in e.guests[:6]:assert e.admit(g).get('ticket')
 sp=e.call('seat-plan',{'rows':2,'perRow':4});assert sp.get('seating');assert e.call('seat-publish',{'expectedRevision':sp['seating']['revision']}).get('seating')
 plan=e.call('plan',{'mode':'checked-in','size':3,'rounds':3,'engine':'oago9'});assert e.call('publish',{'round':1,'expectedRevision':plan['plan']['revision'],'minutes':8}).get('round')==1
 poll=e.call('poll-add',{'question':'Which topic next?','options':['Design','Business'],'duration':600});assert poll.get('poll')
 c=b.new_context(viewport={'width':390,'height':844});session(c,e.guests[0]);pg=c.new_page();pg.on('pageerror',lambda er:errors.append(str(er)));pg.on('dialog',lambda d:d.accept())
 pg.goto(f'{O}/pass/?event={slug}&tab=room');wait(pg)
 pg.locator('#guest-group-card').wait_for(timeout=10000);assert 'find table' in pg.locator('#my-group').inner_text().lower()
 assert pg.locator('#guest-poll-card').is_visible() and 'which topic' in pg.locator('#my-poll').inner_text().lower(),pg.locator('#my-poll').inner_text()
 check(pg);shot(pg,'live-390')
 pg.locator('[data-guest-pane=connect]').click();assert pg.locator('#guest-social').is_visible();shot(pg,'connect-390')
 pg.locator('[data-guest-pane=ticket]').click();assert 'row ' in pg.locator('#guest-seat-location').inner_text().lower(),pg.locator('#guest-seat-location').inner_text();shot(pg,'checked-in-390')
 assert not errors,errors
 print('PASS actual assigned seat, OAGO round, live poll, connection panel and zero browser exceptions',flush=True)
 b.close()
 print('ALL V252 GUEST CHECKS PASSED',flush=True)
