"""Browser test, part 2: event management tools in the Night UI (settings, lineup, create event, team access,
guest details, money, report, announcements, an event with rounds switched off)."""
import json, sys, os, random, urllib.request, re
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from harness import Sim, Ev
from scenarios import name, phone, tune_some
random.seed(11)
PORT = 18802; O = f'http://localhost:{PORT}'; OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/night-ui-shots2'
os.makedirs(OUT, exist_ok=True)
sim = Sim(PORT); sim.clock('2027-01-10T12:00:00Z')
EV = 'tools-' + str(random.randrange(10**6))
ev = Ev(sim, EV)
ev.create(title='Pitch Night', edition='003', venue='Kumasi Creative Hub', eventDate='2027-01-15', opensAt='2027-01-15T18:00', endsAt='2027-01-15T22:00',
          lineup=[{'at': '18:00', 'title': 'Doors open', 'kind': 'doors'}, {'at': '19:00', 'title': 'Pitches', 'kind': 'pitch'}, {'at': '20:15', 'title': 'Groups', 'kind': 'groups'}, {'at': '21:30', 'title': 'Winner and close', 'kind': 'close'}],
          features={'label': 'Scene', 'prompts': ['What are you building right now?', 'Best advice you ignored?']})
for i in range(24): ev.issue(name(i), phone(i), 7000 if i % 5 else 0)
tune_some(ev, share=.8)
sim.clock('2027-01-15T18:30:00Z')
for g in ev.guests[:20]: ev.admit(g)
ev.call('finance-entry', {'kind': 'expense', 'reference': 'VENUE-1', 'note': 'Venue deposit', 'amount': 50000, 'verified': True})
pl = ev.call('plan', {'mode': 'checked-in', 'size': 4, 'rounds': 3, 'engine': 'oago9'}); ev.call('publish', {'round': 1, 'expectedRevision': pl['plan']['revision'], 'minutes': 10})
ev.call('poll-add', {'question': 'Which pitch wins?', 'options': ['Kente tech', 'Trotro app'], 'duration': 600})
for g in ev.guests[:14]: ev.call('vote', {'pollId': ev.call('host')['polls'][0]['id'], 'option': random.randrange(2)}, key=None, opener=g['opener'])
# talk event with rounds off
ev2 = Ev(sim, EV + '-talk')
ev2.create(title='Founders Talk', edition='01', venue='KNUST', eventDate='2027-01-15', opensAt='2027-01-15T17:30', endsAt='2027-01-15T22:00', features={'groups': False, 'phones': False, 'bonus': False}, lineup=[{'at': '17:30', 'title': 'Doors open', 'kind': 'doors'}, {'at': '18:00', 'title': 'Talk', 'kind': 'talk'}])
ev2.issue('Akua Talk', '+233244555000', 5000); ev2.claim(ev2.guests[0]); ev2.admit(ev2.guests[0])
ev2.call('announce', {'text': 'Talk starts in 5 minutes. Phones on silent please.'}, )
b = urllib.request.Request(O + '/api/pass/staff-auth/bootstrap', data=json.dumps({'key': 'fictional-admin', 'username': 'iconka', 'password': 'night-test-password-1', 'name': 'Iconka', 'email': 'iconka@example.com'}).encode(), headers={'Content-Type': 'application/json', 'Origin': O}, method='POST')
try: urllib.request.urlopen(b)
except Exception as e: pass
errors = []; report = []
def add_session(ctx, g):
    jar = next(h.cookiejar for h in g['opener'].handlers if hasattr(h, 'cookiejar'))
    ctx.add_cookies([{'name': c.name, 'value': c.value, 'domain': 'localhost', 'path': c.path or '/'} for c in jar])
def watch(pg, tag):
    pg.on('pageerror', lambda e: errors.append((tag, str(e))))
    pg.on('console', lambda m: errors.append((tag, m.text)) if m.type == 'error' and not re.search(r'40[0-9]|409', m.text) else None)
def shot(pg, tag):
    pg.add_style_tag(content='body{position:relative}.nx-tabs,.nx-stepbar,.nx-teamtabs{position:absolute!important}')
    pg.wait_for_timeout(250); report.append({'tag': tag, 'overflow': pg.evaluate('document.documentElement.scrollWidth-innerWidth')}); pg.screenshot(path=f'{OUT}/{tag}.png', full_page=True)
def login(pg, ev_slug, view='run'):
    pg.goto(f'{O}/pass/team/?event={ev_slug}&view={view}'); pg.fill('#lu', 'iconka'); pg.fill('#lp', 'night-test-password-1'); pg.click('#login button.btn'); pg.locator('.nx-pagehead').wait_for(timeout=10000); pg.wait_for_timeout(500)
def step_up(pg):
    if pg.locator('#su-pw').count(): pg.fill('#su-pw', 'night-test-password-1'); pg.click('#su button.btn')

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True)
    for w, h in [(1440, 900), (390, 844)]:
        c = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 500 else 2); pg = c.new_page(); watch(pg, f'team-{w}')
        login(pg, EV); shot(pg, f'u01-run-lineup-{w}')
        for v in ['event', 'report', 'money', 'live', 'groups', 'team', 'more']:
            pg.goto(f'{O}/pass/team/?event={EV}&view={v}'); pg.locator('.nx-pagehead').wait_for(timeout=10000); pg.wait_for_timeout(600); shot(pg, f'u-{v}-{w}')
        if w == 1440:
            # mark the lineup, send a message
            pg.goto(f'{O}/pass/team/?event={EV}'); pg.locator('#lu-next').wait_for(); pg.click('#lu-next'); pg.get_by_text('Guests now see').wait_for(timeout=8000)
            pg.goto(f'{O}/pass/team/?event={EV}&view=live'); pg.fill('#an-text', 'Pitches start in 5 minutes. Find your seat.'); pg.click('#an button'); pg.get_by_text('Sent to every guest pass').wait_for(timeout=8000)
            # edit lineup: add an item and rename rounds back
            pg.goto(f'{O}/pass/team/?event={EV}&view=event'); pg.locator('#evf').wait_for()
            pg.click('#lu-add'); pg.locator('[data-lu="title"]').last.fill('Food and mingling'); pg.locator('[data-lu="at"]').last.fill('21:00')
            pg.click('#evf button.btn:not([type=button])'); pg.wait_for_timeout(600); step_up(pg); pg.get_by_text('Guests see the changes').wait_for(timeout=8000); shot(pg, 'u-event-saved-1440')
            # money entry (needs password confirm)
            pg.goto(f'{O}/pass/team/?event={EV}&view=money'); pg.locator('#mx').wait_for()
            pg.fill('#mx-note', 'Printing'); pg.fill('#mx-amt', '120.50'); pg.fill('#mx-ref', 'MOMO PRINT 77'); pg.check('#mx-ok'); pg.click('#mx button.btn'); pg.wait_for_timeout(500); step_up(pg)
            pg.locator('#nx-toast').filter(has_text='Recorded').wait_for(timeout=8000); shot(pg, 'u-money-recorded-1440')
            # guest details and new link
            pg.goto(f'{O}/pass/team/?event={EV}&view=bookings'); pg.locator('[data-guest-open]').first.wait_for(); pg.locator('[data-guest-open]').last.click(); pg.locator('#gs-new').wait_for(timeout=8000); shot(pg, 'u-guest-sheet-1440')
            pg.once('dialog', lambda d: d.accept()); pg.click('#gs-new'); pg.locator('#gs-out .btn').wait_for(timeout=8000); shot(pg, 'u-guest-newlink-1440'); pg.keyboard.press('Escape')
            # invite a door helper, then accept in a fresh browser
            pg.goto(f'{O}/pass/team/?event={EV}&view=team'); pg.locator('#inv').wait_for(); pg.fill('#inv-email', 'door@example.com'); pg.click('#inv button.btn'); pg.wait_for_timeout(500); step_up(pg)
            pg.locator('#inv-out .nx-card').wait_for(timeout=8000); link = re.search(r'https?://\S+#invite=[a-f0-9]{64}', pg.inner_text('#inv-out')).group(0); shot(pg, 'u-team-invited-1440')
            c2 = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); p2 = c2.new_page(); watch(p2, 'invitee')
            p2.goto(link); p2.locator('#acc').wait_for(); shot(p2, 'u-invite-accept-390')
            p2.fill('#ac-name', 'Kojo Door'); p2.fill('#ac-user', 'kojo.door'); p2.fill('#ac-pw', 'door-crew-password-1'); p2.click('#acc button.btn')
            p2.locator('[data-ev]').first.wait_for(timeout=8000); p2.locator(f'[data-ev="{EV}"]').click(); p2.locator('.nx-pagehead').wait_for(timeout=8000); p2.wait_for_timeout(500)
            tabs = p2.locator('.nx-teamtabs a').all_inner_texts(); report.append({'tag': 'door-role-tabs', 'tabs': tabs}); shot(p2, 'u-door-role-run-390'); c2.close()
            # create a new event from the picker
            pg.click('#switch'); pg.locator('#new-ev').wait_for(); pg.click('#new-ev'); pg.locator('#evf').wait_for(); pg.click('[data-tpl="mixer"]'); pg.wait_for_timeout(200)
            pg.fill('#ef-title', 'OffScript Mixer'); pg.fill('#ef-ed', '02'); pg.fill('#ef-date', '2027-02-20'); pg.fill('#ef-open', '18:30'); pg.fill('#ef-end', '21:30'); pg.fill('#ef-venue', 'Accra'); shot(pg, 'u-create-event-1440')
            pg.click('#evf button.btn:not([type=button])'); pg.wait_for_timeout(500); step_up(pg); pg.get_by_text('Event created').wait_for(timeout=8000); shot(pg, 'u-created-1440')
        c.close()
    # guests: announcement + scene prompt, and the talk event with rounds off
    c = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); pg = c.new_page(); watch(pg, 'guest')
    add_session(c, ev.guests[1]); pg.goto(f'{O}/pass/?event={EV}'); pg.locator('.nx-hello').wait_for(); shot(pg, 'u-guest-scene-announce')
    c.close()
    c = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); pg = c.new_page(); watch(pg, 'guest-talk')
    add_session(c, ev2.guests[0]); pg.goto(f'{O}/pass/?event={EV}-talk'); pg.locator('.nx-hello').wait_for(); shot(pg, 'u-guest-talk-no-rounds')
    pg.click('[data-tab="room"]'); shot(pg, 'u-guest-talk-room'); c.close()
    br.close()
json.dump({'report': report, 'errors': errors}, open(f'{OUT}/report.json', 'w'), indent=1)
print('pages', len(report), 'overflow', [r for r in report if r.get('overflow', 0) > 1]); print('extra', [r for r in report if 'tabs' in r]); print('errors', errors[:12])
