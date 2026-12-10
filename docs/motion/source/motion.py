import asyncio,os,sys
os.environ['PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS']='1'
from playwright.async_api import async_playwright
FPS=30; DUR=float(sys.argv[1]) if len(sys.argv)>1 else 12
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/workspace/work/chromelibs/hs.sh')
    pg=await b.new_page(viewport={'width':1080,'height':1350})
    await pg.goto('file:///workspace/work/os-props/motion.html'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(400)
    vb=await pg.evaluate("(()=>{const pa=document.querySelector('#end path');const bb=pa.getBBox();const v=[bb.x-4,bb.y-4,bb.width+8,bb.height+8].join(' ');document.querySelector('#end svg').setAttribute('viewBox',v);return v})()")
    print(vb)
    os.makedirs('frames',exist_ok=True)
    only=os.environ.get('ONLY')
    ts=[float(x) for x in only.split(',')] if only else [i/FPS for i in range(int(DUR*FPS))]
    for i,t in enumerate(ts):
      await pg.evaluate(f'frame({t})')
      await pg.screenshot(path=f'frames/{"t"+str(t) if only else "%04d"%i}.png' if only else f'frames/{i:04d}.png')
    await b.close()
asyncio.run(m())
