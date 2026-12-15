from playwright.sync_api import sync_playwright
from pathlib import Path
import json
root=Path.cwd()
origin='https://offscriptgh.com'
hub='/memories/'; archive='/memories/pitch-night-001/'
def local(c):
 def handler(file):
  return lambda r:r.fulfill(status=200,content_type='text/html',body=(root/file).read_bytes())
 for path,file in [(hub,'site/memories.html'),(archive,'site/memories-pitch-night-001.html')]:
  c.route(origin+path,handler(file))
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 for width in [320,390,768,1440]:
  c=b.new_context(viewport={'width':width,'height':844 if width<900 else 950},reduced_motion='reduce',accept_downloads=True)
  local(c);pg=c.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  for name,path in [('hub',hub),('event',archive)]:
   pg.goto(origin+path,wait_until='domcontentloaded',timeout=15000);pg.wait_for_timeout(800)
   assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width)
   if width in [390,1440]:pg.screenshot(path=str(Path.home()/ 'AppData/Local/Temp'/f'memory-room-{name}-{width}.png'),animations='disabled')
   if name=='event':
    assert pg.locator('.mem-frame button').count()==62
    pg.get_by_role('link',name='Browse all 62 photos',exact=False).click();pg.wait_for_timeout(200)
    if width in [390,1440]:pg.screenshot(path=str(Path.home()/ 'AppData/Local/Temp'/f'memory-room-grid-{width}.png'),animations='disabled')
    pg.get_by_role('button',name='Filmstrip',exact=True).click();assert not pg.locator('#photo-roll').evaluate("el=>el.classList.contains('mem-grid')")
    pg.get_by_role('button',name='Grid',exact=True).click();assert pg.locator('#photo-roll').evaluate("el=>el.classList.contains('mem-grid')")
    photo=pg.locator('.mem-frame button').first;photo.focus();pg.keyboard.press('Enter');pg.locator('.mem-view[open]').wait_for();pg.wait_for_timeout(400)
    assert pg.locator('.v-save').get_attribute('href').endswith('img-9495.webp')
    if width==390:
     with pg.expect_download(timeout=15000) as download:pg.locator('.v-save').click()
     assert download.value.suggested_filename.endswith('img-9495.webp')
    pg.locator('.v-zoom').click();assert pg.locator('.v-zoom').get_attribute('aria-pressed')=='true'
    pg.locator('.v-zoom').click();pg.keyboard.press('ArrowRight');assert pg.locator('.mem-view-cap span').text_content().endswith('2 of 62')
    if width in [390,1440]:pg.screenshot(path=str(Path.home()/ 'AppData/Local/Temp'/f'memory-room-view-{width}.png'),animations='disabled')
    pg.keyboard.press('Escape');assert photo.evaluate('el=>document.activeElement===el')
    pg.locator('[data-play=""]').click();pg.locator('.mem-story[open]').wait_for();pg.locator('.s-next').click();assert pg.locator('.s-count').text_content().endswith('1 of 62')
    pg.locator('.s-fit').click();assert pg.locator('.mem-story').evaluate("el=>el.classList.contains('fill')")
    pg.locator('.s-fit').click();pg.wait_for_timeout(250)
    if width in [390,1440]:pg.screenshot(path=str(Path.home()/ 'AppData/Local/Temp'/f'memory-room-story-{width}.png'),animations='disabled')
    pg.keyboard.press('Escape');assert not pg.locator('.mem-story').evaluate('el=>el.open')
    pg.goto(origin+archive+'#p-9507',wait_until='domcontentloaded');pg.locator('.mem-view[open]').wait_for();assert pg.locator('.mem-view-cap span').text_content().endswith('8 of 62')
    pg.keyboard.press('Escape')
   assert not errors,(name,width,errors)
  print('PASS',width,flush=True);c.close()
 # failure and recovery test: block full photo, then retry without failure
 c=b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce');local(c);pg=c.new_page();pattern='**/img-9495.webp';pg.route(pattern,lambda r:r.abort())
 pg.goto(origin+archive,wait_until='domcontentloaded');pg.locator('.mem-frame button').first.click();pg.locator('.mem-view-error').wait_for(state='visible',timeout=5000);pg.unroute(pattern);pg.locator('.v-retry').click();pg.locator('.mem-view-error').wait_for(state='hidden');pg.wait_for_function("document.querySelector('.mem-view-img').src.endsWith('img-9495.webp')");print('PASS full-image failure and retry',flush=True)
 b.close()
