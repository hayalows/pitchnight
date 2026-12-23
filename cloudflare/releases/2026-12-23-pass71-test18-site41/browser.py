from playwright.sync_api import sync_playwright
import re,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-sandbox'])
 p=b.new_page(viewport={'width':int(sys.argv[1]),'height':812})
 base='https://offscriptgh.com'
 def route(r):
  u=r.request.url
  if u.startswith('https://checkout.paystack.com/'):
   return r.fulfill(content_type='text/html',body='<a href="'+base+'/pass/checkout/#reference=OS-T-'+'A'*32+'">Simulate approved</a>')
  if u==base+'/offscript.css' or u.startswith(base+'/assets/fonts/'):return r.fulfill(body='',content_type='text/css')
  if not u.startswith(base):return r.abort()
  res=r.fetch(url=u.replace(base,'http://127.0.0.1:8901'),max_redirects=0)
  if res.status>=400: print('HTTP',res.status,u.split('?')[0][:85])
  r.fulfill(response=res)
 p.route('**/*',route)
 p.on('pageerror',lambda e:print('ERROR',str(e)[:160]))
 p.set_default_timeout(8500)
 p.on('dialog',lambda d:d.accept())
 def show(label):
  p.wait_for_timeout(450)
  print(label,p.url.split('?')[0],p.evaluate('document.documentElement.scrollWidth-innerWidth'),p.locator('body').inner_text().replace('\n',' ')[330:555],flush=True)
  p.screenshot(path=label+sys.argv[1]+'.png')
 for v in ['run','bookings','door','seats','groups']:
  p.goto(base+'/pass/team/?event=demo-001&view='+v)
  show(v)
  if v=='seats':
   p.locator('[data-seat-guest^="room-"]').first.click()
   p.locator('[data-seat-empty].suggested,[data-seat-empty].seat-caution').first.wait_for()
   show('choose')
   dest=p.locator('[data-seat-empty].suggested,[data-seat-empty].seat-caution').first.get_attribute('data-seat-empty')
   with p.expect_response(lambda r:r.url.endswith('/seat-move')) as move:
    p.locator('[data-seat-empty="'+dest+'"]').click()
   assert move.value.ok
   p.locator('[data-seat-position="'+dest+'"][data-seat-guest^="room-"]').wait_for()
   p.reload()
   p.locator('[data-seat-position="'+dest+'"][data-seat-guest^="room-"]').wait_for()
   print('MOVED',dest,flush=True)
   show('moved')
  assert not p.locator('#walkin:visible,#booking-toggle:visible').count()
 p.goto(base+'/events/e/demo-001/')
 p.locator('.test-cta').click();show('ticket')
 p.locator('[data-names] input').first.fill('Ama Doe')
 p.locator('.ed-checkout-submit').click()
 assert p.locator('[data-contact-error]').is_visible()
 if sys.argv[1]=='390':p.locator('[data-wa]').fill('024 000 0000')
 else:p.locator('[data-mail]').fill('ama@example.com')
 p.get_by_text('Continue to Paystack',exact=False).first.click();show('provider')
 p.get_by_text('Simulate approved').click();p.wait_for_timeout(2400);show('pass')
 print('CHECK',sys.argv[1],p.locator('#admission-qr svg').count(),p.locator('body').inner_text()[550:840],flush=True)
 assert p.locator('#admission-qr svg').count()==1
 assert 'Ama Doe' in p.locator('body').inner_text()
 assert 'Get my seat' in p.locator('body').inner_text() or 'GET MY SEAT' in p.locator('body').inner_text()
 p.locator('#guest-pref-edit').click()
 show('preferences')
 p.locator('#profile-private').click()
 p.wait_for_function("document.querySelector('#guest-seat-label').textContent.match(/R[0-9]+-/)")
 print('CHOICE PASSED',sys.argv[1],flush=True)
 p.goto(base+"/pass/team/?event=demo-001&view=bookings")
 p.locator("#contact-open").click()
 p.locator("#contact-search").fill("024 000" if sys.argv[1]=="390" else "ama@")
 p.locator("#contact-results article").first.wait_for()
 assert p.locator("#contact-results article").count()==1
 assert p.locator("#contact-results a").first.get_attribute("href")==("https://wa.me/233240000000" if sys.argv[1]=="390" else "mailto:ama@example.com")
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
 print("CONTACTS PASSED")
 b.close()
