"""Keep deep seat-map rows and lateral scrolling intact when requesting suggestions."""
import os, socket, subprocess
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from harness import Sim, Ev
with socket.socket() as s:
    s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
server=subprocess.Popen(['node',str(Path(__file__).with_name('sim-preview.mjs'))],
                        env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,text=True)
assert server.stdout.readline().startswith('sim on')
sim=Sim(port)
try:
    e=Ev(sim,'test-deep-seat')
    sim.clock('2027-02-08T18:05:00Z')
    assert e.create(title='Fictional seat advice',edition='QA',venue='Fixture',eventDate='2027-02-08',
                    opensAt='2027-02-08T18:00',endsAt='2027-02-08T22:00')['event']
    for i in range(0,116,8):
        assert len(e.call('issue',{'verified':True,'amount':0,'reference':f'FICT-{i}','guests':[
            {'name':f'Test person {n:03d}','phone':f'+12025552{n:03d}'} for n in range(i,min(i+8,116))]})['passes'])==min(8,116-i)
    plan=e.call('seat-plan',{'rows':12,'perRow':10})['seating']
    assert e.call('seat-publish',{'expectedRevision':plan['revision']})['seating']['published']
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ['OFFSCRIPT_CHROME'],args=['--no-sandbox'])
        session=None
        for w,h in [(320,568),(390,650),(1440,700)]:
            ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=w<500,has_touch=w<500,
                              reduced_motion='reduce',storage_state=session)
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(sim.O+'/') else r.abort())
            if session is None:
                assert ctx.request.post(sim.O+'/api/pass/staff-auth/bootstrap',headers={'Origin':sim.O},
                    data={'username':'fixture-seat','password':'Fictional seat password 777',
                        'name':'Test owner','email':'qa@example.invalid','key':'fictional-admin'}).ok
                session=ctx.storage_state()
            for row in [8,9]:
                pg=ctx.new_page(); errors=[]; pg.on('pageerror',lambda er:errors.append(str(er)))
                pg.goto(sim.O+'/pass/team/?event='+e.slug+'&view=seats')
                controls=pg.locator(f'[data-seat-position^="{row},"][data-seat-guest]')
                expect(controls.first).to_be_visible()
                n=controls.count()
                seat=controls.nth(min(n-1,5))
                code=seat.get_attribute('data-seat-guest')
                # Position the actual row, including a lateral scroll on narrow screens.
                seat.evaluate("el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})")
                pos=seat.get_attribute('data-seat-position')
                measure=lambda: pg.evaluate("""pos=>[scrollY, document.querySelector('.nx-room').scrollLeft,
                  document.querySelector('[data-seat-position="'+pos+'"]').getBoundingClientRect().top]""",pos)
                start=measure()
                assert start[0]>250,(w,row,start)
                if w<500:seat.tap()
                else:seat.click()
                expect(pg.locator('#seat-pick')).to_be_visible()
                if w<500:pg.locator('#seat-pick').tap()
                else:pg.locator('#seat-pick').press('Enter')
                expect(pg.locator('#seat-moving-name')).to_be_visible()
                expect(pg.locator('.nx-room .suggested').first).to_be_attached()
                pg.wait_for_timeout(250)
                end=measure()
                assert all(abs(a-b)<=1 for a,b in zip(start,end)),(w,row,start,end)
                focused=pg.evaluate("()=>[document.activeElement.id,document.activeElement.dataset.seatGuest]")
                assert focused[0]=='seat-moving-name' or focused[1]==code,(w,row,focused)
                assert not errors,errors
                print(f'PASS {w}×{h} row {row}: preserved page y={end[0]}, map x={end[1]} and focus',flush=True)
                pg.close()
            ctx.close()
finally:
    server.terminate();server.wait(timeout=5)
