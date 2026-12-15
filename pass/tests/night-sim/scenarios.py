import random, json, sys, time
from harness import Sim, Ev
random.seed(7)
FIRST = 'Ama Kofi Efua Yaw Akosua Kwesi Abena Kojo Adwoa Nana Esi Kwabena Selorm Dede Elikem Afia Kwame Akua Yaa Kweku Adjoa Fiifi Ekow Araba Mawuli Edem Sena Delali Naa Nii Aba Kobby Baaba Mensa Afua Kafui Eyram Dzifa Akos Papa'.split()
LAST = 'Owusu Mensah Asante Boateng Darko Appiah Osei Antwi Sarpong Yeboah Quaye Ofori Agbeko Lamptey Tsikata Boakye Asare Addo Amoah Frimpong Badu Acheampong Nkansah Opoku Tetteh Annan Quarshie Nyarko Ampofo Gyamfi'.split()
TAGS = 'music finance technology design business photography travel movies books sports fashion food'.split()
HELP = ['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production']
GOALS = ['meet','fun','professional','try','present']; PREFS = ['present','observe','games','conversation']
def name(i): return f'{FIRST[i % len(FIRST)]} {LAST[(i * 7) % len(LAST)]}'
def phone(i): return f'+23324{4000000 + i:07d}'
findings = []
def note(sc, ok, what, detail=''):
    findings.append({'scenario': sc, 'ok': ok, 'what': what, 'detail': detail})
    print(('PASS ' if ok else 'FIND ') + sc + ': ' + what + (' — ' + str(detail)[:220] if detail else ''), flush=True)

def tune_some(ev, share=0.75, help_share=0.4):
    for i, g in enumerate(ev.guests):
        ev.claim(g)
        if random.random() < share:
            need = random.choice(HELP) if random.random() < help_share else ''
            offer = random.choice(HELP) if random.random() < help_share else ''
            r = ev.profile(g, consent=True, interests=random.sample(TAGS, random.randint(1, 4)), goal=random.choice(GOALS), participation=random.choice(PREFS), nickname=g['name'].split()[0], helpConsent=bool(need or offer), helpNeed=need, helpOffer=offer, playConsent=random.random() < .6, followUpConsent=random.random() < .5)
            if '_status' in r: note('tune', False, 'profile save failed', r)

def scenario1(sim):
    sc = 'S1 15 Jan · 48 paid, 51 in'
    sim.clock('2027-01-10T12:00:00Z')
    ev = Ev(sim, 'pitch-night-003')
    ev.create(title='Pitch Night', edition='003', venue='Kumasi Creative Hub, Adum', programme='Doors 18:00. Pitches 19:00. Groups 20:15. Close 21:45.', eventDate='2027-01-15', opensAt='2027-01-15T18:00', endsAt='2027-01-15T22:00')
    for i in range(48): ev.issue(name(i), phone(i), 70)
    tune_some(ev)
    sp = ev.call('seat-plan', {'rows': 8, 'perRow': 6})
    note(sc, 'seating' in sp, 'seat draft for 48 passes in 48 seats', sp.get('seating', {}).get('metrics') or sp)
    pub = ev.call('seat-publish', {'expectedRevision': sp['seating']['revision']})
    note(sc, 'seating' in pub, 'seats published before the day')
    early = ev.call('scan-preview', {'admission': ev.guests[0]['code']})
    note(sc, early.get('_status') == 409, 'check-in refused before doors open', early.get('error'))
    sim.clock('2027-01-15T18:05:00Z')
    arrivals = ev.guests[:45]
    for g in arrivals[:40]: ev.admit(g, by_qr=True)
    dup = ev.admit(arrivals[0], by_qr=True)
    note(sc, dup.get('_status') == 409 and 'Already' in dup.get('error', ''), 'second scan of the same QR is refused', dup.get('error'))
    bad = ev.call('scan-preview', {'admission': 'ZZZZ-ZZZZ'})
    note(sc, bad.get('_status') == 404, 'unknown code refused', bad.get('error'))
    # 6 walk-ins at the door: seats are full
    walk = []
    for i in range(48, 54):
        r = ev.issue(name(i), phone(i), 80, ref=f'CASH-{i}')
        if isinstance(r, dict): note(sc, False, 'walk-in issue failed', r); continue
        walk += r
    for g in walk: ev.admit(g)
    seats = ev.call('seating')['seating']
    note(sc, True, 'walk-ins after seats were full', f"assigned={seats['assigned']} waiting={seats['waiting']} rows={seats['rows']}x{seats['perRow']}")
    grow = ev.call('seat-plan', {'rows': 9, 'perRow': 6})
    kept = grow.get('seating') and all(grow['seating']['slots'][i] == x for i, x in enumerate(seats['slots']) if x)
    note(sc, bool(grow.get('seating')) and grow['seating']['waiting'] == 0 and kept, 'host adds a row; walk-ins seated, nobody else moves', grow.get('error') or grow['seating']['waiting'])
    ws = ev.call('workspace')
    note(sc, ws['checkedIn'] == 46, 'arrivals counted', f"checked={ws['checkedIn']} booked={ws['booked']}")
    t = time.time(); pl = ev.call('plan', {'mode': 'checked-in', 'size': 5, 'rounds': 3, 'engine': 'oago9'}); dt = time.time() - t
    note(sc, pl.get('plan', {}).get('ok'), f'OAGO plan for {ws["checkedIn"]} guests in {dt:.1f}s', pl.get('plan', {}).get('metrics') or pl)
    pub = ev.call('publish', {'round': 1, 'expectedRevision': pl['plan']['revision'], 'minutes': 12})
    note(sc, pub.get('round') == 1, 'round 1 live')
    # 5 latecomers arrive during round 1
    for g in arrivals[40:45]: ev.admit(g)
    h = ev.call('host')
    note(sc, h['pendingLate'] == 5, 'late arrivals flagged for the host', f"pendingLate={h['pendingLate']}")
    d = ev.dash(arrivals[41])
    note(sc, d.get('waitingForGroup') is True, 'latecomer told to wait for the next round', {k: d.get(k) for k in ['waitingForGroup', 'round', 'paused']})
    # A guest withdraws consent mid-round
    withdrawer = next(g for g in arrivals[:40] if ev.dash(g)['profile']['consent'])
    ev.profile(withdrawer, consent=False)
    h2 = ev.call('host')
    live = bool(h2['round'] and h2['roundEndsAt'] and not h2['paused'])
    note(sc, live and len(h2['plan']['schedule']) == 1, 'withdrawal mid-round: round 1 keeps running, unplayed rounds cleared', {'paused': h2['paused'], 'rounds_left': len(h2['plan']['schedule']) if h2['plan'] else 0})

    # an edit that only adds an interest keeps the plan
    keeper = next(g for g in arrivals[5:] if ev.dash(g)['profile']['consent'])
    p = ev.dash(keeper)['profile']
    ev.profile(keeper, consent=True, interests=list(dict.fromkeys(p['interests'] + ['food']))[:12], goal=p['goal'], participation=p['participation'], nickname=p['nickname'])
    h3 = ev.call('host')
    note(sc, h3['plan'] and len(h3['plan']['schedule']) == len(h2['plan']['schedule']), 'adding an interest mid-round keeps the plan')
    poll = ev.call('poll-add', {'question': 'Which pitch gets the last slot?', 'options': ['Kente tech', 'Trotro app', 'Waakye franchise'], 'duration': 300})
    votes = sum(1 for g in arrivals[:30] if 'poll' in ev.call('vote', {'pollId': poll['poll']['id'], 'option': random.randrange(3)}, key=None, opener=g['opener']))
    note(sc, votes == 30, 'checked-in guests vote', votes)
    nv = ev.call('vote', {'pollId': poll['poll']['id'], 'option': 0}, key=None, opener=ev.guests[46]['opener'])
    note(sc, nv.get('_status') == 409, 'no-show cannot vote', nv.get('error'))
    sim.clock(add_ms=13 * 60000)
    rp = ev.call('repair-plan', {'size': 5, 'rounds': 2, 'engine': 'oago9'})
    note(sc, rp.get('plan', {}).get('ok'), 'host re-plans rounds 2-3 with latecomers', rp.get('plan', {}).get('metrics') or rp)
    h = ev.call('host')
    p2 = ev.call('publish', {'round': 2, 'expectedRevision': h['plan']['revision'], 'minutes': 12})
    included = set(x for grp in h['plan']['schedule'][1] for x in grp)
    late_in = all(g['id'] in included for g in arrivals[40:45])
    note(sc, p2.get('round') == 2 and late_in, 'round 2 includes the latecomers', p2)
    ph = ev.call('activity', {'kind': 'conversation', 'seconds': 180})
    note(sc, ph.get('_status') is None, 'phones down during a round', ph.get('error'))
    sim.clock('2027-01-15T22:05:00Z')
    d = ev.dash(arrivals[0])
    note(sc, d['event']['phase'] == 'completed', 'event closes itself at the end time', d['event']['phase'])
    return ev

def scenario2(sim):
    sc = 'S2 45 booked, 43 in'
    sim.clock('2027-02-01T10:00:00Z')
    ev = Ev(sim, 'offscript-connect-02')
    ev.create(title='OffScript Connect', edition='02', venue='Kumasi', programme='Doors 18:30. Groups 19:00.', eventDate='2027-02-06', opensAt='2027-02-06T18:30', endsAt='2027-02-06T21:30')
    # group bookings: one payment covers 3 friends
    ev.issue(name(100), phone(100), 210, extra=[{'name': name(101), 'phone': phone(101)}, {'name': name(102), 'phone': phone(102)}])
    for i in range(103, 145): ev.issue(name(i), phone(i), 70 if i % 9 else 0)
    note(sc, len(ev.guests) == 45, 'group booking + singles', len(ev.guests))
    dupref = ev.call('issue', {'reference': ev.call('records')['payments'][0]['reference'], 'amount': 70, 'verified': True, 'guests': [{'name': 'X Y', 'phone': '+233244999999'}]})
    note(sc, dupref.get('_status') == 409, 'same MoMo reference twice is refused', dupref.get('error'))
    tune_some(ev, share=.9)
    sp = ev.call('seat-plan', {'rows': 8, 'perRow': 6}); ev.call('seat-publish', {'expectedRevision': sp['seating']['revision']})
    # a guest blocks someone before the night
    a, b = ev.guests[5], ev.guests[6]
    sim.clock('2027-02-06T18:35:00Z')
    noshow = {ev.guests[10]['id'], ev.guests[20]['id']}
    for g in ev.guests:
        if g['id'] not in noshow: ev.admit(g)
    ev.call('block', {'target': b['id']}, key=None, opener=a['opener'])
    pl = ev.call('plan', {'mode': 'checked-in', 'size': 4, 'rounds': 4, 'engine': 'oago9'})
    sched = pl['plan']['schedule']
    together = any(a['id'] in grp and b['id'] in grp for r in sched for grp in r)
    absent = any(x in noshow for r in sched for grp in r for x in grp)
    note(sc, not together, 'blocked pair never shares a table', pl['plan']['metrics'])
    note(sc, not absent, 'no-shows left out of groups')
    seats = ev.call('seating')['seating']
    empty = sum(1 for x in seats['slots'] if not x)
    note(sc, True, 'empty seats on the night', f'{empty} empty of {len(seats["slots"])}, 2 belong to no-shows')
    recs = ev.dash(a)['recommendations']
    note(sc, all(r['id'] != b['id'] for r in recs), 'blocked guest never suggested')
    # mutual hello
    c, d_ = ev.guests[7], ev.guests[8]
    ra = ev.call('interest', {'target': d_['id'], 'on': True}, key=None, opener=c['opener'])
    rb = ev.call('interest', {'target': c['id'], 'on': True}, key=None, opener=d_['opener'])
    m = ev.dash(c)['matches']
    note(sc, any(x['id'] == d_['id'] for x in m), 'say hi both ways makes a mutual', (ra, rb))
    return ev

def scenario3(sim):
    sc = 'S3 50 booked, 60 in'
    sim.clock('2027-03-01T10:00:00Z')
    ev = Ev(sim, 'pitch-night-004')
    ev.create(title='Pitch Night', edition='004', venue='Kumasi', programme='Doors 18:00.', eventDate='2027-03-06', opensAt='2027-03-06T18:00', endsAt='2027-03-06T22:00')
    for i in range(200, 250): ev.issue(name(i), phone(i), 70)
    tune_some(ev, share=.5)
    sp = ev.call('seat-plan', {'rows': 9, 'perRow': 6}); ev.call('seat-publish', {'expectedRevision': sp['seating']['revision']})
    sim.clock('2027-03-06T18:10:00Z')
    for g in ev.guests: ev.admit(g)
    for i in range(250, 260):
        r = ev.issue(name(i), phone(i), 100, ref=f'DOOR-{i}')
        if isinstance(r, list): ev.admit(r[0])
    s = ev.call('seating')['seating']
    note(sc, True, '10 walk-ins on a 54-seat layout', f"assigned={s['assigned']} waiting={s['waiting']}")
    grow = ev.call('seat-plan', {'rows': 11, 'perRow': 6})
    note(sc, 'seating' in grow and grow['seating']['waiting'] == 0, 'host adds two rows after publishing', grow.get('error') or grow.get('seating', {}).get('waiting'))
    t = time.time(); pl = ev.call('plan', {'mode': 'checked-in', 'size': 6, 'rounds': 4, 'engine': 'oago9'})
    note(sc, pl.get('plan', {}).get('ok'), f'OAGO plan for 60 in {time.time()-t:.1f}s', pl.get('plan', {}).get('metrics') or pl)
    return ev

def scenario4(sim):
    sc = 'S4 edge: tiny and revoked'
    sim.clock('2027-04-01T10:00:00Z')
    ev = Ev(sim, 'tiny-test')
    ev.create(title='Tiny Test', edition='T1', venue='Office', programme='', eventDate='2027-04-02', opensAt='2027-04-02T18:00', endsAt='2027-04-02T20:00')
    for i in range(300, 303): ev.issue(name(i), phone(i), 0)
    sim.clock('2027-04-02T18:01:00Z')
    ev.admit(ev.guests[0])
    pl = ev.call('plan', {'mode': 'checked-in', 'size': 4, 'rounds': 2, 'engine': 'oago9'})
    note(sc, pl.get('_status') == 409, 'groups need two checked-in guests', pl.get('error'))
    rv = ev.call('revoke', {'code': ev.guests[1]['code']})
    sc2 = ev.call('scan-preview', {'admission': ev.guests[1]['code']})
    note(sc, sc2.get('_status') == 404, 'revoked pass refused at the door', (rv.get('error'), sc2.get('error')))
    other = ev.call('scan-preview', {'admission': ev.guests[2]['code']}, slug='pitch-night-003')
    note(sc, other.get('_status') in (404, 409), 'pass from another event refused', other.get('error'))
    return ev

def scenario5(sim):
    sc = 'S5 load: 150 booked, 130 in'
    sim.clock('2027-05-01T10:00:00Z')
    ev = Ev(sim, 'big-night')
    ev.create(title='OffScript Big Night', edition='01', venue='Accra', programme='', eventDate='2027-05-08', opensAt='2027-05-08T18:00', endsAt='2027-05-08T23:00')
    for i in range(400, 550): ev.issue(name(i) + f' {i}', phone(i), 120)
    tune_some(ev, share=.7, help_share=.5)
    sim.clock('2027-05-08T18:30:00Z')
    for g in ev.guests[:130]: ev.admit(g)
    t = time.time(); pl = ev.call('plan', {'mode': 'checked-in', 'size': 6, 'rounds': 5, 'engine': 'oago9'})
    note(sc, pl.get('plan', {}).get('ok'), f'OAGO plan for 130 in {time.time()-t:.1f}s', pl.get('plan', {}).get('metrics') or pl)
    slow = sorted(ev.log, key=lambda x: -x[2])[:3]
    note(sc, slow[0][2] < 8000, 'slowest calls (ms)', slow)
    return ev

def scenario6(sim):
    sc = 'S6 talk night, no rounds'
    sim.clock('2027-06-01T10:00:00Z')
    ev = Ev(sim, 'founders-talk-01')
    r = ev.create(title='Founders Talk', edition='01', venue='KNUST', eventDate='2027-06-05', opensAt='2027-06-05T17:30', endsAt='2027-06-05T19:30',
        features={'groups': False, 'seating': True, 'questions': True, 'phones': False, 'bonus': False, 'label': 'Round'},
        lineup=[{'at': '17:30', 'title': 'Doors open', 'kind': 'doors'}, {'at': '18:00', 'title': 'Talk', 'kind': 'talk'}, {'at': '19:00', 'title': 'Q and A', 'kind': 'talk'}])
    note(sc, r.get('event', {}).get('features', {}).get('groups') is False, 'event created with rounds switched off')
    for i in range(600, 630): ev.issue(name(i), phone(i), 5000)
    sp = ev.call('seat-plan', {'rows': 5, 'perRow': 6}); ev.call('seat-publish', {'expectedRevision': sp['seating']['revision']})
    sim.clock('2027-06-05T17:40:00Z')
    for g in ev.guests[:27]: ev.admit(g)
    pl = ev.call('plan', {'mode': 'checked-in', 'size': 4, 'rounds': 2, 'engine': 'oago9'})
    note(sc, pl.get('_status') == 409, 'groups cannot start when switched off', pl.get('error'))
    for g in ev.guests[:3]: ev.claim(g)
    ev.call('now', {'index': 1})
    ev.call('announce', {'text': 'Talk starting. Please find your seat.'})
    d = ev.dash(ev.guests[0])
    note(sc, d['event']['nowIndex'] == 1 and d['event']['announcement']['text'].startswith('Talk'), 'guests see what is on now and the team message')
    poll = ev.call('poll-add', {'question': 'Best part?', 'options': ['Story', 'Numbers'], 'duration': 300})
    note(sc, 'poll' in poll, 'questions still work')
    # mid-event edit: talk runs late, lineup updated
    lu = d['event']['lineup']; lu[2]['at'] = '19:15'
    e2 = ev.call('edit-event', {'title': 'Founders Talk', 'edition': '01', 'venue': 'KNUST', 'lineup': lu, 'features': d['event']['features']})
    note(sc, e2.get('event', {}).get('lineup', [{}])[-1].get('at') == '19:15', 'team edits the lineup during the event')
    sim.clock('2027-06-05T19:31:00Z')
    rp = ev.call('report')
    note(sc, rp['checkedIn'] == 27 and rp['noShows'] == 3 and rp['rounds']['played'] == 0 and rp['money']['receipts'] == 30 * 5000, 'report after the night', {k: rp[k] for k in ['booked', 'checkedIn', 'noShows', 'walkIns']})

def scenario7(sim):
    sc = 'S7 mixer: scenes, prompts, money, lost phone'
    sim.clock('2027-07-01T10:00:00Z')
    ev = Ev(sim, 'offscript-mixer-01')
    ev.create(title='OffScript Mixer', edition='01', venue='Accra', eventDate='2027-07-03', opensAt='2027-07-03T18:30', endsAt='2027-07-03T21:30',
        features={'groups': True, 'seating': False, 'questions': True, 'phones': True, 'bonus': True, 'label': 'Scene', 'prompts': ['What are you building?', 'Best advice you ignored?']})
    for i in range(700, 736): ev.issue(name(i), phone(i), 10000)
    tune_some(ev, share=.85, help_share=.5)
    sp = ev.call('seat-plan', {'rows': 6, 'perRow': 6})
    note(sc, sp.get('_status') == 409, 'seating refused when switched off', sp.get('error'))
    sim.clock('2027-07-03T18:40:00Z')
    # lost phone: guest 5 gets a new link before the door; old link dies
    old = ev.guests[5]
    rec = ev.call('recover', {'code': old['code']})
    oldd = ev.dash(old)
    note(sc, 'pass' in rec and oldd.get('_status') in (401, 404), 'new link for a lost phone; old link stops working', oldd.get('error'))
    newp = rec['pass']
    for g in ev.guests[:30]:
        if g is old: ev.call('scan', {'admission': newp['code'], 'confirmed': True})
        else: ev.admit(g)
    stale = ev.call('scan-preview', {'admission': old['code']})
    note(sc, stale.get('_status') == 404, 'old door code refused after the new link')
    pl = ev.call('plan', {'mode': 'checked-in', 'size': 5, 'rounds': 3, 'engine': 'oago9'})
    ev.call('publish', {'round': 1, 'expectedRevision': pl['plan']['revision'], 'minutes': 10})
    d = ev.dash(ev.guests[0])
    note(sc, d['event']['features']['label'] == 'Scene' and d['event']['features']['prompts'][0].startswith('What'), 'guests see scenes and the table talk prompt')
    # money: an expense and a refund for one cancelled guest
    ex = ev.call('finance-entry', {'kind': 'expense', 'reference': 'VENUE-01', 'note': 'Venue', 'amount': 150000, 'verified': True})
    pay = ev.call('records')['payments'][-1]['reference']
    rf = ev.call('finance-entry', {'kind': 'refund', 'reference': 'REFUND-01', 'target': pay, 'note': 'Could not come', 'amount': 10000, 'verified': True})
    too = ev.call('finance-entry', {'kind': 'refund', 'reference': 'REFUND-02', 'target': pay, 'note': 'Twice', 'amount': 10000, 'verified': True})
    rv = ev.call('revoke', {'code': ev.guests[-1]['code']})
    hh = ev.call('host')
    note(sc, hh['plan'] is not None and not hh['paused'] and hh['roundEndsAt'], 'cancelling a pass mid-scene keeps the scene running', {'paused': hh['paused']})
    ev.call('repair-plan', {'size': 5, 'rounds': 2, 'engine': 'oago9'}) if len(hh['plan']['schedule']) < 2 else None
    note(sc, 'finance' in ex and 'finance' in rf and too.get('_status') == 409, 'expense, refund, and a double refund refused', too.get('error'))
    sim.clock(add_ms=11 * 60000)
    h = ev.call('host'); ev.call('publish', {'round': 2, 'expectedRevision': h['plan']['revision'], 'minutes': 10})
    sim.clock('2027-07-03T21:35:00Z')
    rp = ev.call('report')
    note(sc, rp['rounds']['played'] == 2 and rp['rounds']['label'] == 'Scene' and rp['money']['balance'] == 36 * 10000 - 150000 - 10000 and rp['revoked'] == 1, 'night report: scenes, meetings, money', {'meetings': rp['rounds']['uniqueMeetings'], 'avg': rp['rounds']['avgNewPeople'], 'balance': rp['money']['balance']})

if __name__ == '__main__':
    sim = Sim(int(sys.argv[1]) if len(sys.argv) > 1 else 18800)
    which = sys.argv[2:] or ['1', '2', '3', '4', '5', '6', '7']
    for w in which:
        try: globals()['scenario' + w](sim)
        except Exception as e:
            import traceback; traceback.print_exc(); note('S' + w, False, 'scenario crashed', repr(e))
    json.dump(findings, open(str(__import__('pathlib').Path(__import__('tempfile').gettempdir())/'night-sim-findings.json'), 'w'), indent=1)
