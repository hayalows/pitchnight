"""Browser regression checks. Run only against the disposable sim-preview.mjs server."""
import json, os, urllib.request
from playwright.sync_api import sync_playwright,expect
from harness import Sim,Ev
port=int(os.environ.get('PORT','18843'))
sim=Sim(port)
sim.clock('2027-01-15T17:00:00Z')
e=Ev(sim,'qa-access-scope')
assert e.create(title='Fictional event',edition='QA',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T23:00').get('event')
g=e.issue('Fictional attendee','+12025550101',0,ref='SYNTHETIC')[0]
assert e.claim(g).get('claimed')
jar=next(h.cookiejar for h in g['opener'].handlers if hasattr(h,'cookiejar'))
cookies=[{'name':c.name,'value':c.value,'domain':'localhost','path':c.path or '/'} for c in jar]
pw='Synthetic QA Owner 2027!'
req=urllib.request.Request(sim.O+'/api/pass/staff-auth/bootstrap',method='POST',headers={'Origin':sim.O,'Content-Type':'application/json'},data=json.dumps({'key':'fictional-admin','username':'qa-owner','name':'Fictional owner','email':'owner@example.invalid','password':pw}).encode())
urllib.request.urlopen(req).read()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox'])
 for w,h in [(320,740),(1366,768)]:
  ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=w<900,has_touch=w<900)
  pg=ctx.new_page()
  pg.goto(sim.O+'/pass/team/?event='+e.slug+'&view=team')
  pg.locator('#lu').fill('qa-owner');pg.locator('#lp').fill(pw);pg.locator('#login button[type=submit],#login button.btn').first.click()
  expect(pg.locator('#inv')).to_contain_text('applies to every event')
  pg.locator('#inv-email').fill(f'door{w}@example.invalid')
  pg.get_by_role('button',name='Create invite link').click()
  expect(pg.locator('#inv-out')).to_contain_text('role applies across all events')
  link=pg.locator('#inv-out p').nth(1).inner_text()
  invite_page=ctx.new_page()
  invite_page.goto(link)
  expect(invite_page.get_by_role('heading',name='You’re already signed in.')).to_be_visible()
  invite_page.get_by_role('button',name='Back to your events').click()
  expect(invite_page.get_by_role('heading',name='Pick the night.')).to_be_visible()
  invite_page.close()
  pg.keyboard.press('Escape')
  pg.locator('[data-cancel-invite]').last.click()
  expect(pg.locator('#inv-ready')).to_be_hidden()

  ctx.close()
  guest=b.new_context(viewport={'width':w,'height':h},is_mobile=w<900,has_touch=w<900)
  gp=guest.new_page()
  guest.add_cookies(cookies)
  gp.goto(f'{sim.O}/pass/?event={e.slug}')
  expect(gp.locator('#guest-dashboard')).to_be_visible()
  btn=gp.locator('#guest-door-quick')
  btn.focus();gp.keyboard.press('Enter');expect(gp.locator('#door-mode')).to_be_visible()
  gp.keyboard.press('Escape');expect(gp.locator('#door-mode')).to_be_hidden()
  expect(btn).to_be_focused()
  guest.close()
  print('PASS',w,'invite scope and QR focus restore on real Worker',flush=True)
 b.close()
