from playwright.sync_api import sync_playwright
from pathlib import Path
import json
root=Path.cwd();url='https://offscriptgh.com/memories/pitch-night-001/'
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 for w,h in [(320,480),(390,600),(414,736),(844,390),(667,375),(1440,900)]:
  c=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
  c.route(url,lambda r:r.fulfill(status=200,content_type='text/html',body=(root/'site/memories-pitch-night-001.html').read_bytes()))
  def photo(r):
   file=root/'assets/pitch-night-001/photos'/r.request.url.split('/')[-1]
   if file.is_file():r.fulfill(status=200,content_type='image/webp',body=file.read_bytes())
   else:r.continue_()
  c.route('**/assets/pitch-night-001/photos/*.webp',photo)
  pg=c.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url,wait_until='domcontentloaded',timeout=20000)
  pg.locator('.mem-frame button').first.click()
  for i in range(62):
   pg.wait_for_function("""()=>{const i=document.querySelector('.mem-view-img');return i.complete&&i.naturalWidth>0&&!i.src.endsWith('-sm.webp')}""",timeout=8000)
   z=pg.evaluate("""()=>{const i=document.querySelector('.mem-view-img'),s=document.querySelector('.mem-view-stage'),a=i.getBoundingClientRect(),b=s.getBoundingClientRect();return {fit:getComputedStyle(i).objectFit,inside:a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1,positive:b.width>0&&b.height>0,transform:getComputedStyle(i).transform}}""")
   assert z['inside'] and z['positive'] and z['fit']=='contain' and z['transform']=='none',(w,h,i,z)
   assert pg.locator('.mem-view-cap span').text_content().endswith(f'{i+1} of 62')
   if i<61:pg.keyboard.press('ArrowRight')
  pg.locator('.v-zoom').click();assert pg.locator('.v-zoom').get_attribute('aria-pressed')=='true';pg.locator('.v-zoom').click()
  pg.keyboard.press('Escape');pg.locator('[data-play=""]').click();pg.locator('.s-next').click();pg.wait_for_function("document.querySelector('.mem-story-img').naturalWidth>0")
  assert pg.evaluate("""()=>{let i=document.querySelector('.mem-story-img'),s=document.querySelector('.mem-story-stage'),a=i.getBoundingClientRect(),b=s.getBoundingClientRect();return getComputedStyle(i).objectFit==='contain'&&a.height<=b.height+1&&a.width<=b.width+1}""")
  assert not errors,errors
  print('PASS all 62 full photos + replay',w,h,flush=True)
  if w==844:pg.keyboard.press('Escape');pg.locator('.mem-frame button').first.click();pg.wait_for_function("document.querySelector('.mem-view-img').naturalWidth>0");pg.screenshot(path=str(Path.home()/'AppData/Local/Temp/memory-fit-landscape.png'))
  c.close()
 b.close()
