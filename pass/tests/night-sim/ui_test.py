"""Browser test of the Night UI against the simulation server. Screenshots + overflow + console errors."""
import json, sys, os, subprocess, random, urllib.request
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from harness import Sim, Ev
from scenarios import name, phone, tune_some, TAGS
random.seed(3)
PORT = 18802; O = f'http://localhost:{PORT}'; OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/night-ui-shots'
os.makedirs(OUT, exist_ok=True)
sim = Sim(PORT)
sim.clock('2027-01-10T12:00:00Z')
EV = 'night-ui-' + str(random.randrange(10**6))
ev = Ev(sim, EV)
ev.create(title='Pitch Night', edition='003', venue='Kumasi Creative Hub, Adum', programme='Doors 18:00. Pitches 19:00. Groups 20:15. Close 21:45.', eventDate='2027-01-15', opensAt='2027-01-15T18:00', endsAt='2027-01-15T22:00')
for i in range(48): ev.issue(name(i) if i != 7 else 'Nana Akua Serwaa Boatemaa-Frimpong Ofosuhene', phone(i), 70 if i % 6 else 0)
tune_some(ev, share=.8)
sp = ev.call('seat-plan', {'rows': 8, 'perRow': 6}); ev.call('seat-publish', {'expectedRevision': sp['seating']['revision']})
fresh = ev.issue('Kwame Asare', '+233244111222', 70)[0]  # never claimed: tests the link
before = ev.guests[45]  # claimed, will not check in
sim.clock('2027-01-15T18:20:00Z')
for g in ev.guests[:34]: ev.admit(g)
pl = ev.call('plan', {'mode': 'checked-in', 'size': 5, 'rounds': 3, 'engine': 'oago9'})
ev.call('publish', {'round': 1, 'expectedRevision': pl['plan']['revision'], 'minutes': 12})
for g in ev.guests[34:37]: ev.admit(g)  # latecomers
poll = ev.call('poll-add', {'question': 'Which pitch should get the last slot?', 'options': ['Kente tech', 'Trotro app', 'Waakye franchise'], 'duration': 600})
for g in ev.guests[:12]: ev.call('vote', {'pollId': poll['poll']['id'], 'option': random.randrange(3)}, key=None, opener=g['opener'])
# owner account
b = urllib.request.Request(O + '/api/pass/staff-auth/bootstrap', data=json.dumps({'key': 'fictional-admin', 'username': 'iconka', 'password': 'night-test-password-1', 'name': 'Iconka', 'email': 'iconka@example.com'}).encode(), headers={'Content-Type': 'application/json', 'Origin': O}, method='POST')
try: urllib.request.urlopen(b)
except Exception as e: print('bootstrap', getattr(e, 'code', e))
# fake camera showing the QR of a guest who is not in yet
door_guest = ev.guests[40]
adm = ev.dash(door_guest)['admission']
# Portable fake camera Y4M, no ffmpeg dependency. QR contains synthetic admission only.
import pathlib,tempfile
camera=str(pathlib.Path(tempfile.gettempdir())/'offscript-v25-qr.y4m')
matrix=json.loads(subprocess.check_output(['node','-e',"const q=require('./pass/node_modules/qrcode-generator')(0,'M');q.addData(process.argv[1]);q.make();console.log(JSON.stringify(Array.from({length:q.getModuleCount()},(_,y)=>Array.from({length:q.getModuleCount()},(_,x)=>q.isDark(y,x)))))",adm]))
n=len(matrix);scale=640//(n+8);side=scale*(n+8);w,h=960,720
frame=bytearray([235])*(w*h)
left=(w-side)//2;top=(h-side)//2
for y in range(n):
 for x in range(n):
  if matrix[y][x]:
   for r in range(scale):
    at=(top+(y+4)*scale+r)*w+left+(x+4)*scale
    frame[at:at+scale]=bytes([16])*scale
uv=bytes([128])*(w*h//2)
with open(camera,'wb') as out:
 out.write(b'YUV4MPEG2 W960 H720 F10:1 Ip A1:1 C420jpeg\n')
 for _ in range(40):out.write(b'FRAME\n'+frame+uv)


errors = []; report = []
def add_session(ctx, g):
    jar = next(h.cookiejar for h in g['opener'].handlers if hasattr(h, 'cookiejar'))
    ctx.add_cookies([{'name': ck.name, 'value': ck.value, 'domain': 'localhost', 'path': ck.path or '/'} for ck in jar])
def watch(pg, tag):
    pg.on('pageerror', lambda e: errors.append((tag, str(e))))
    pg.on('console', lambda m: errors.append((tag, m.text)) if m.type == 'error' and 'favicon' not in m.text and '404' not in m.text else None)
def check(pg, tag):
    ov = pg.evaluate('document.documentElement.scrollWidth-innerWidth')
    small = pg.evaluate("""[...document.querySelectorAll('button,a,input,select')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.height<32&&!e.closest('.nx-rail,.nx-why,.nx-feed,.nx-tl')}).map(e=>(e.textContent||e.getAttribute('aria-label')||e.id).trim().slice(0,30)).slice(0,6)""")
    report.append({'tag': tag, 'overflow': ov, 'small_targets': small})
def shot(pg, tag, full=True):
    if full: pg.add_style_tag(content='body{position:relative}.nx-tabs,.nx-stepbar,.nx-teamtabs{position:absolute!important}')
    pg.wait_for_timeout(250); check(pg, tag); pg.screenshot(path=f'{OUT}/{tag}.png', full_page=full)

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'), headless=True, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture='+camera])
    # ---- Guest: fresh link at 390 ----
    c = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); pg = c.new_page(); watch(pg, 'guest')
    pg.goto(f'{O}/pass/?event={EV}#code={fresh["code"]}&claim={fresh["claim"]}')
    pg.get_by_role('heading', name='Hi,').wait_for(timeout=10000); shot(pg, 'g01-before-door-390')
    pg.click('#tune-start'); shot(pg, 'g02-tune-step1'); pg.click('#tune-next'); assert pg.locator('#tune-next').is_visible(); pg.click('[data-consent="yes"]')
    for step in range(2, 6):
        pg.click('#tune-next'); pg.wait_for_timeout(150)
        if step == 2:
            for t in ['design', 'business', 'technology']: pg.click(f'[data-tag="{t}"]')
        if step == 3: pg.click('[data-goal="meet"]'); pg.click('[data-part="conversation"]')
        if step == 4: pg.click('[data-need="graphic design"]'); pg.click('[data-offer="accounting"]')
        shot(pg, f'g0{step+1}-tune-step{step}')
    pg.check('#play'); pg.click('#tune-next'); pg.get_by_text('Preferences saved').wait_for(timeout=8000)
    prof = ev.call('records')  # staff sanity only
    shot(pg, 'g07-after-tune')
    pg.click('#door-open'); pg.wait_for_timeout(300); shot(pg, 'g08-door-mode', full=False); pg.keyboard.press('Escape')
    for tab in ['room', 'people', 'passport']:
        pg.click(f'[data-tab="{tab}"]'); pg.wait_for_timeout(200); shot(pg, f'g09-{tab}-before')
    c.close()
    # ---- Guest in the room (checked in, round live) ----
    g = ev.guests[2]
    for w in [360, 390, 768, 1280]:
        c = br.new_context(viewport={'width': w, 'height': 860}, device_scale_factor=2 if w < 500 else 1); pg = c.new_page(); watch(pg, f'guest-in-{w}')
        add_session(c, g); pg.goto(f'{O}/pass/?event={EV}')
        pg.locator('.nx-air,.nx-hello').first.wait_for(timeout=10000); shot(pg, f'g10-tonight-in-{w}')
        if w == 390:
            pg.locator('[data-vote="1"]').first.click(); pg.get_by_text('Vote saved').wait_for(timeout=5000)
            pg.click('[data-tab="room"]'); shot(pg, 'g11-room-in')
            pg.click('[data-tab="people"]'); shot(pg, 'g12-people-in')
            hi = pg.locator('[data-hi]').first
            if hi.count(): hi.click(); pg.get_by_text('Hi sent').wait_for(timeout=5000); shot(pg, 'g13-people-hi')
        c.close()
    # latecomer
    c = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); pg = c.new_page(); watch(pg, 'late')
    g = ev.guests[35]; add_session(c, g); pg.goto(f'{O}/pass/?event={EV}'); pg.locator('.nx-hello').wait_for(); shot(pg, 'g14-latecomer'); c.close()
    # entry and bad link
    c = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); pg = c.new_page(); watch(pg, 'entry')
    pg.goto(f'{O}/pass/'); pg.locator('#open-input').wait_for(); shot(pg, 'g15-entry')
    pg.fill('#open-input', 'ABCD-EFGH'); pg.click('#open-form button[type=submit]'); pg.wait_for_timeout(400); shot(pg, 'g16-entry-door-code-error')
    pg.fill('#open-input', f'{O}/pass/?event={EV}#code=AAAA-BBBB&claim=' + 'a' * 48); pg.click('#open-form button[type=submit]'); pg.wait_for_timeout(800); shot(pg, 'g17-entry-bad-link')
    c.close()

    # ---- Team ----
    for w, h in [(1440, 900), (390, 844), (768, 1024), (1280, 800), (1920, 1080), (2560, 1440)]:
        c = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 500 else 1); pg = c.new_page(); watch(pg, f'team-{w}')
        pg.goto(f'{O}/pass/team/?event={EV}')
        pg.fill('#lu', 'iconka'); pg.fill('#lp', 'night-test-password-1')
        if w == 1440: shot(pg, 't00-signin-1440')
        pg.click('#login button.btn'); pg.locator('.nx-pagehead').wait_for(timeout=10000); pg.wait_for_timeout(500)
        shot(pg, f't01-run-{w}')
        views = ['door', 'groups', 'seats', 'bookings', 'live', 'more'] if w in (1440, 390) else ['groups', 'door']
        for v in views:
            pg.goto(f'{O}/pass/team/?event={EV}&view={v}'); pg.locator('.nx-pagehead').wait_for(timeout=10000); pg.wait_for_timeout(600)
            shot(pg, f't-{v}-{w}')
            if v == 'door' and w == 390:
                pg.click('#cam-start'); pg.locator('.nx-confirm').wait_for(timeout=15000); shot(pg, 't-door-scan-confirm-390')
                pg.click('#admit'); pg.get_by_text('Welcome in').wait_for(timeout=8000); shot(pg, 't-door-admitted-390')
                pg.click('#cam-stop')
                pg.fill('#code', door_guest['code']); pg.press('#code', 'Enter'); pg.wait_for_timeout(700); shot(pg, 't-door-duplicate-390')
                pg.fill('#door-q', name(44)[:5]); pg.wait_for_timeout(300); shot(pg, 't-door-name-search-390')
            if v == 'groups' and w == 1440:
                late = pg.locator('#g-repair')
                report.append({'tag': 'groups-late-banner', 'visible': late.count() > 0})
            if v == 'bookings' and w == 1440:
                pg.fill('[data-guest] [name=n]', 'Kwame Asare Junior'); pg.fill('[data-guest] [name=p]', '0244 123 456')
                pg.fill('#amt', '70'); pg.fill('#ref', 'MOMO 5551234'); pg.check('#ver'); pg.click('#issue button.btn')
                pg.locator('#issued').wait_for(timeout=8000); shot(pg, 't-bookings-issued-1440')
        c.close()
    br.close()
json.dump({'report': report, 'errors': errors}, open(f'{OUT}/report.json', 'w'), indent=1)
bad = [r for r in report if r.get('overflow', 0) > 1]
print('pages', len(report), 'overflow', bad, '\nerrors', errors[:15])
print('small targets', [r for r in report if r.get('small_targets')][:8])
