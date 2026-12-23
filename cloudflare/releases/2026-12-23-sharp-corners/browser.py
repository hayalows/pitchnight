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
  for node in p.locator(".px-ticket:visible,.px-door:visible,.nx-card:visible,.ur-metrics span:visible,.nx-pulse-tile:visible,.os-tools button:visible,.nx-main .btn:visible,.px-key button:visible").all():
   assert node.evaluate("el=>getComputedStyle(el).borderTopLeftRadius==='0px'"),(label,node.get_attribute('class'))
  if label in ['pass','run','bookings','gate','tone']:
   from PIL import Image
   import io,base64
   pic=Image.open(io.BytesIO(p.screenshot())).convert('RGB')
   pic.thumbnail((660,620))
   out=io.BytesIO();pic.save(out,format='JPEG',quality=52,optimize=True)
   val=base64.b64encode(out.getvalue()).decode()
   for idx in range(0,len(val),2500):print('SHOT'+label+sys.argv[1]+' '+val[idx:idx+2500],flush=True)
 p.goto(base+'/pass/e/demo-003/');show('gate')
 for v in ['run','bookings','door','seats','groups']:
  p.goto(base+'/pass/team/?event=demo-003&view='+v)
  show(v);assert "/pass/team/e/demo-003/" in p.url
  if v=='bookings':
   p.locator('.os-stock summary').click()
   assert p.locator('.ur-tiers').is_visible()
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
 p.goto(base+'/events/e/demo-003/')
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
 p.locator('.os-edge').wait_for()
 print('VISUAL',sys.argv[1],p.locator('#admission-qr').bounding_box(),flush=True)
 assert p.locator(".os-place").inner_text()
 assert p.locator(".os-date").inner_text()
 p.locator('[data-door-open]').focus()
 p.keyboard.press('Enter')
 p.locator('[data-door-close]').click()
 p.locator('.os-custom').click()
 p.locator('[data-swatches] button').nth(3).click()
 assert p.locator('.px-ticket').get_attribute('data-tone')=='mint'
 p.locator('[data-style-toggle]').click()
 p.evaluate('window.scrollTo(0,0)')
 show('tone')
 from PIL import Image
 import io,zxingcpp
 def decode(image):
  read=zxingcpp.read_barcodes(image)
  assert len(read)==1, "QR could not be read"
  return read[0].text
 live=decode(Image.open(io.BytesIO(p.locator('#admission-qr').screenshot())))
 with p.expect_download() as down:
  p.locator('#guest-download').click()
 card=Image.open(down.value.path())
 assert decode(card)==live
 assert card.getpixel((100,120))[:3]==(174,239,157)
 pic=card.convert("RGB")
 pic.thumbnail((340,500))
 out=io.BytesIO();pic.save(out,format='JPEG',quality=54)
 import base64
 val=base64.b64encode(out.getvalue()).decode()
 for idx in range(0,len(val),2500):print('SHOTimage'+sys.argv[1]+' '+val[idx:idx+2500],flush=True)
 print("QR AND PNG MATCH",sys.argv[1],flush=True)
 for width in [320,375,414,768,1024,1440]:
  p.set_viewport_size({"width":width,"height":812})
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
  assert decode(Image.open(io.BytesIO(p.locator('#admission-qr').screenshot())))==live
 p.set_viewport_size({"width":int(sys.argv[1]),"height":812})
 print("QR WIDTHS PASSED",flush=True)
 assert p.url==base+'/pass/e/demo-003/',p.url.split('#')[0]
 p.reload()
 p.locator('#admission-qr svg').wait_for()
 assert p.locator('.px-ticket').get_attribute('data-tone')=='mint'
 p.locator('#guest-pref-edit').click()
 show('preferences')
 p.locator('#profile-private').click()
 p.wait_for_function("document.querySelector('#guest-seat-label').textContent.match(/R[0-9]+-/)")
 print('CHOICE PASSED',sys.argv[1],flush=True)
 p.goto(base+"/pass/team/?event=demo-003&view=bookings")
 p.locator("#contact-open").click()
 p.locator("#contact-search").fill("024 000" if sys.argv[1]=="390" else "ama@")
 p.locator("#contact-results article").first.wait_for()
 assert p.locator("#contact-results article").count()==1
 assert p.locator("#contact-results a").first.get_attribute("href")==("https://wa.me/233240000000" if sys.argv[1]=="390" else "mailto:ama@example.com")
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
 p.locator('#attendance').select_option('in')
 p.locator('#clear-find').click()
 assert p.locator('#contact-search').input_value()==''
 print("CONTACTS PASSED")
 p.goto(base+"/pass/team/?event=demo-003&view=event")
 p.locator("#os-overview").wait_for()
 p.route("**/api/pass/operations",lambda r:r.fulfill(json={"summary":[{"title":"Testing","tier":"Regular","event":"demo-003","gross":9000,"tickets":2,"capacity":30,"paid":1,"attempts":2,"pending":1,"review":0,"accepted":1}],"contacts":[{"email":"test@example.com","event":"demo-003","phone":"","tickets":2,"gross":9000}],"tasks":[],"at":1798033000000,"mail":True}))
 p.locator("#os-overview").click()
 p.get_by_text("All linked events",exact=True).wait_for()
 assert "GH₵90.00" in p.locator("#os-stats").inner_text()
 p.get_by_text("Customer history",exact=True).click()
 p.locator("#os-find").fill("test@")
 assert "1 matching contacts" in p.locator("#os-buyers").inner_text()
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
 p.get_by_role("button",name="Close",exact=True).last.click()
 p.locator("#os-copy").click()
 p.locator("#ef-slug").wait_for()
 assert p.locator("#ef-title").input_value()
 assert not p.locator("#ef-slug").input_value()
 assert not p.locator("#ef-ed").input_value()
 assert not p.locator("#ef-date").input_value()
 assert not p.locator("#os-pilot-start").is_checked()
 print("DRAFT TEMPLATE PASSED")
 b.close()
