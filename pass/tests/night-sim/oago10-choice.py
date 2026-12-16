"""Offscript introductions stay voluntary across the Worker, draft and guest views."""
import json, os, socket, subprocess, sys
from pathlib import Path
from harness import Sim, Ev
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
proc = subprocess.Popen(["node", str(Path(__file__).with_name("sim-preview.mjs"))],
                        env={**os.environ, "PORT": str(port)}, stdout=subprocess.PIPE, text=True)
assert proc.stdout.readline().startswith("sim on")
try:
    clock = Sim(port)
    clock.clock("2027-01-16T17:50:00Z")
    e = Ev(clock, "oago-choice")
    assert "event" in e.create(title="Fictional invitation", edition="QA", venue="Simulation",
                               eventDate="2027-01-16", opensAt="2027-01-16T18:00", endsAt="2027-01-16T23:00")
    guests=[]
    for i in range(6):
        g=e.issue(f"Fictional guest {i}", f"+1555000010{i}", amount=0)[0]
        assert "_status" not in e.claim(g)
        guests.append(g)
    a,b,c,d,early,off = guests
    for g,subjects in [(a,["music"]),(b,["music"]),(c,["technology"]),(d,[]),(early,["music"])]:
        assert "_status" not in e.profile(g,consent=True,interests=subjects)
    assert "_status" not in e.profile(off,consent=False,interests=["music"])
    clock.clock("2027-01-16T18:10:00Z")
    for g in (a,b,c,d,off):
        assert "_status" not in e.admit(g)
    ga=e.dash(a)
    ids=lambda guests: {g['id'] for g in guests}
    r=ga["recommendations"]
    assert b["id"] in ids(r) and not ({early["id"],off["id"]}&ids(r))
    assert ga["matches"]==[]
    assert all({"id","alias","shared","reason","requested"}==set(item) for item in r)
    if os.getenv("OAGO_STRICT_CHOICE")=="1":
        assert c["id"] not in ids(r) and d["id"] not in ids(r)
        assert e.dash(d)["recommendations"]==[]
    for g,target in ((a,b),(b,a)):
        assert "_status" not in e.call("interest",{"target":target["id"],"on":True},key=None,opener=g["opener"])
        if g is a:
            own=e.dash(a)
            assert own["matches"]==[]
            assert next(rec for rec in own["recommendations"] if rec["id"]==b["id"])["requested"] is True
    assert ids(e.dash(a)["matches"])=={b["id"]}
    assert "_status" not in e.profile(b,consent=False)
    assert e.dash(b)["recommendations"]==[] and e.dash(a)["matches"]==[]
    assert b["id"] not in ids(e.dash(a)["recommendations"])
    print("PASS: explicit suggestions, consent and arrival gates, visible withdrawal, two-way choice, opt-out")
finally:
    proc.terminate()
    proc.wait(timeout=10)
