from playwright.sync_api import sync_playwright
import json,sys
from pathlib import Path
root=Path.cwd()
base='https://offscriptgh.com'; hub='/memories/'; event='/memories/pitch-night-001/'
local='--local' in sys.argv; strict='--strict' in sys.argv
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 for w,h in [(1280,600),(1280,672),(1366,768),(1920,1080),(1440,900),(768,1024),(414,736),(320,568),(844,390)]:
  c=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
  if local:
   for route,file in [(hub,'site/memories.html'),(event,'site/memories-pitch-night-001.html')]:
    def handler(f):return lambda r:r.fulfill(status=200,content_type='text/html',body=(root/f).read_bytes())
    c.route(base+route,handler(file))
  pg=c.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.goto(base+hub,wait_until='domcontentloaded');pg.evaluate('document.fonts.ready')
  metrics=pg.evaluate("""()=>{const r=s=>{let e=document.querySelector(s),b=e.getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,height:b.height}};return {browse:r('.mh-actions .btn'),cover:r('.mh-cover'),mast:r('.mh-mast'),overflow:document.documentElement.scrollWidth-innerWidth}}""")
  print('HUB',w,h,json.dumps(metrics),flush=True)
  if w in [1280,414,1920] and h!=672:pg.screenshot(path=str(Path.home()/'AppData/Local/Temp'/f'chapter-{"after" if local else "before"}-hub-{w}.png'))
  if strict:assert metrics['browse']['bottom']<=h and metrics['browse']['top']>=0 and metrics['overflow']==0,(w,h,metrics)
  pg.goto(base+event,wait_until='domcontentloaded');pg.evaluate('document.fonts.ready')
  hero=pg.locator('.mem-actions a').bounding_box()
  print('EVENT CTA',w,h,hero,flush=True)
  if strict:assert hero['y']+hero['height']<=h,(w,h,hero)
  if w in [1280,414,1920] and h!=672:pg.screenshot(path=str(Path.home()/'AppData/Local/Temp'/f'chapter-{"after" if local else "before"}-event-{w}.png'))
  links=pg.locator('.mem-parts a')
  for idx in ([2,4,0,3,1] if strict else [2]):
   link=links.nth(idx);target=link.get_attribute('href')
   link.click()
   pg.wait_for_timeout(350)
   z=pg.evaluate("""id=>{const s=document.querySelector(id),nav=document.querySelector('.mem-parts'),head=s.querySelector('.mem-part-head'),prev=s.previousElementSibling;return {nav:nav.getBoundingClientRect().bottom,section:s.getBoundingClientRect().top,heading:head.getBoundingClientRect().top,prevBottom:prev?.getBoundingClientRect().bottom??null,active:document.querySelector('.mem-parts a[aria-current]')?.getAttribute('href'),hash:location.hash,overflow:document.documentElement.scrollWidth-innerWidth}}""",target)
   print('CHAPTER',w,h,idx+1,json.dumps(z),flush=True)
   if strict:
    assert -1<=z['section']-z['nav']<=5 and 0<=z['heading']-z['nav']<=35 and (z['prevBottom'] is None or z['prevBottom']<=z['nav']+5) and z['active']==target and z['hash']==target and z['overflow']==0,(w,h,z)
   if idx==2 and w==1280 and h==600:pg.screenshot(path=str(Path.home()/'AppData/Local/Temp'/f'chapter-{"after" if local else "before"}-jump.png'))
  if strict:
   # keyboard entry + mode switch + browser back
   links.nth(2).focus();pg.keyboard.press('Enter');pg.wait_for_timeout(200)
   assert pg.locator('.mem-parts a[aria-current]').get_attribute('href')==links.nth(2).get_attribute('href')
   pg.go_back();pg.wait_for_timeout(200)
   assert pg.locator('.mem-parts a[aria-current]').get_attribute('href')==pg.evaluate('location.hash')
   pg.goto(base+event+links.nth(2).get_attribute('href'),wait_until='domcontentloaded')
   pg.wait_for_timeout(350)
   assert pg.locator('.mem-parts a[aria-current]').get_attribute('href')==pg.evaluate('location.hash')
   assert not errors,errors
  c.close()
 b.close()
