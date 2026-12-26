import json,pathlib,subprocess,sys,os
from playwright.sync_api import sync_playwright
D=pathlib.Path(__file__).resolve().parent
mode=sys.argv[1] if len(sys.argv)>1 else 'local';srv=None
if mode=='local':
 srv=subprocess.Popen(['node',str(D/'serve.mjs')],stdout=subprocess.PIPE,text=True)
 origin='http://127.0.0.1:'+srv.stdout.readline().strip()
else: origin='https://offscriptgh.com'
nav=['Home','About','Events','Memories','Join us']
utils=['Find my Pass','Prop Studio','Email us']
paths=['/','/about/','/events/','/memories/','/join/','/privacy/','/memories/pitch-night-001/','/offscript-menu-test-not-found/','/events/e/demo-001/']
report=[]
base=None
if mode=='local':
 base=subprocess.Popen(['node',str(D/'serve.mjs'),'base'],stdout=subprocess.PIPE,text=True)
 bo='http://127.0.0.1:'+base.stdout.readline().strip()
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
  for wi,he in [(320,568),(390,844),(844,390),(1366,768)]:
   ctx=b.new_context(viewport={'width':wi,'height':he},reduced_motion='reduce',has_touch=wi<900)
   if mode=='local':ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin,bo)) else r.abort())
   ref=ctx.new_page() if mode=='local' else None;pg=ctx.new_page();pg.set_default_timeout(6000);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
   for path in paths:
    response=pg.goto(origin+path,wait_until='domcontentloaded');assert response.status==(404 if path=='/offscript-menu-test-not-found/' else 200),(path,response.status)
    navs=pg.locator('#site-menu .menu-links a');row=pg.locator('#site-menu .menu-note a')
    assert navs.all_text_contents()==nav,(path,navs.all_text_contents());assert row.all_text_contents()==utils,(path,row.all_text_contents())
    assert pg.locator('.site-header .nav a').all_text_contents()==['About','Events','Memories','Join us'];assert row.nth(0).get_attribute('href')=='/find-my-pass/' and row.nth(0).get_attribute('data-os-board') is None
    assert row.nth(1).get_attribute('href')=='/events/pitch-night-001/props.html' and row.nth(2).get_attribute('href').startswith('mailto:')
    assert pg.locator('#site-menu .menu-sheet-foot>a').inner_text().strip().lower()=='get on the list'
    if pg.locator('.menu-btn').is_visible():
     btn=pg.locator('.menu-btn');btn.focus();pg.keyboard.press('Enter');pg.locator('#site-menu .menu-links').wait_for(state='visible');pg.wait_for_timeout(300)
     for loc in [*navs.all(),*row.all()]:
      loc.focus();loc.scroll_into_view_if_needed();assert loc.evaluate('''a=>{const z=a.getBoundingClientRect();return z.height>=42&&a.contains(document.elementFromPoint(z.left+z.width/2,z.top+z.height/2))}'''),(wi,he,path,loc.text_content())
     assert pg.locator('#site-menu').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
     if wi==390 and path in ['/events/','/events/e/demo-001/']:pg.screenshot(path=str(D/(mode+'-'+('detail' if '/e/' in path else 'events')+'-390.png')))
     pg.keyboard.press('Escape');pg.wait_for_timeout(300);assert btn.evaluate("e=>document.activeElement===e"),(path,'focus restoration')
     if path in ['/events/','/events/e/demo-001/']:
      btn.click();row.nth(0).click();assert pg.url.startswith(origin+'/find-my-pass/');assert pg.locator('h1').inner_text().lower()=='find my pass.'
    width=pg.evaluate('document.documentElement.scrollWidth')
    if width>wi+1 and ref:
     ref.goto(pg.url.replace(origin,bo),wait_until='domcontentloaded')
     before=ref.evaluate('document.documentElement.scrollWidth')
     assert width<=before+1,(wi,he,path,pg.url,width,before)
    elif width>wi+1 and not ref: assert path=='/privacy/',(path,wi,width)
    report.append({'viewport':[wi,he],'route':path})
   assert not errs,(wi,he,errs);ctx.close()
  b.close()
 print(json.dumps({'mode':mode,'routeViewportCases':len(report),'errors':0,'cases':report})); 
finally:
 if srv:srv.terminate();srv.wait()
 if base:base.terminate();base.wait()
