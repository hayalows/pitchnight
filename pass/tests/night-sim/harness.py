"""Synthetic event harness for OffScript Pass: real Worker + OAGO 9 on a controllable clock."""
import json, urllib.request, urllib.error, http.cookiejar, random, time, socket
# Local test-only: skip IPv6 when simulator is bound to IPv4 on Windows.
_original_getaddrinfo=socket.getaddrinfo
def _getaddrinfo(host,port,*a,**kw):
    return _original_getaddrinfo('127.0.0.1' if host=='localhost' else host,port,*a,**kw)
socket.getaddrinfo=_getaddrinfo

class Sim:
    def __init__(s, port=18800):
        s.O = f'http://localhost:{port}'
    def clock(s, iso=None, add_ms=None):
        q = f'set={iso}' if iso else f'add={add_ms}'
        return json.loads(urllib.request.urlopen(s.O + '/__clock?' + q).read())

class Ev:
    def __init__(s, sim, slug, key='fictional-admin'):
        s.sim, s.slug, s.key = sim, slug, key
        s.guests = []  # dicts with pass + opener
        s.log = []
    def call(s, action, body=None, key='staff', opener=None, slug=None):
        h = {'Content-Type': 'application/json', 'Origin': s.sim.O}
        if key == 'staff': h['Authorization'] = 'Bearer ' + s.key
        req = urllib.request.Request(f'{s.sim.O}/api/pass/{slug or s.slug}/{action}', data=None if body is None else json.dumps(body).encode(), headers=h, method='GET' if body is None else 'POST')
        t = time.time()
        try:
            r = (opener or urllib.request.build_opener()).open(req, timeout=60)
            out = json.loads(r.read()); ok = True
        except urllib.error.HTTPError as e:
            try: out = json.loads(e.read())
            except Exception: out = {}
            out['_status'] = e.code; ok = False
        s.log.append((action, ok, round((time.time() - t) * 1000)))
        return out
    def create(s, **kw):
        return s.call('create', kw)
    def issue(s, name, phone, amount=70, ref=None, extra=None):
        ref = ref or f'MOMO-{random.randrange(10**9)}'
        r = s.call('issue', {'reference': ref, 'amount': amount, 'verified': True, 'guests': [{'name': name, 'phone': phone}] + (extra or [])})
        if 'passes' not in r: return r
        out = []
        for p in r['passes']:
            cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
            g = {**p, 'opener': op, 'amount': amount}
            s.guests.append(g); out.append(g)
        return out
    def claim(s, g):
        return s.call('claim', {'code': g['code'], 'token': g['claim']}, key=None, opener=g['opener'])
    def profile(s, g, **body):
        return s.call('profile', body, key=None, opener=g['opener'])
    def dash(s, g):
        return s.call('dashboard', key=None, opener=g['opener'])
    def admit(s, g, by_qr=False):
        adm = s.dash(g).get('admission') if by_qr else g['code']
        prev = s.call('scan-preview', {'admission': adm})
        if '_status' in prev: return prev
        return s.call('scan', {'admission': adm, 'confirmed': True})
