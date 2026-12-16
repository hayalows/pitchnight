"""Test-only version switch on one disposable event database."""
from pathlib import Path
import os, subprocess, socket, urllib.request
from harness import Sim, Ev
root=Path(__file__).resolve().parents[3]
old=os.environ["OAGO9_WORKER"]
new=root/"pass"/"edge.generated.mjs"
src=Path(__file__).with_name("sim-preview.mjs").read_text()
src=src.replace("const db=new DatabaseSync", "const newer=(await import((await import('node:url')).pathToFileURL(process.env.OAGO10_WORKER).href)).default;let v=9;\nconst db=new DatabaseSync",1)
src=src.replace("if(url.pathname==='/__clock')", "if(url.pathname==='/__version'){v=Number(url.searchParams.get('v'));res.end('ok');return}\n if(url.pathname==='/__clock')",1)
src=src.replace("await worker.fetch", "await (v===10?newer:worker).fetch",1)
# Keep the file beside sim-preview to preserve its relative fixture path.
test=Path(__file__).with_name('.oago-ab-rollback-test.mjs')
test.write_text(src)
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
p=subprocess.Popen(["node",str(test)],env={**os.environ,"PORT":str(port),
    "PASS_SIM_WORKER":old,"OAGO10_WORKER":str(new)},stdout=subprocess.PIPE,text=True)
try:
 assert p.stdout.readline().startswith("sim on")
 s=Sim(port);e=Ev(s,"rollback-room")
 def switch(v):
  assert urllib.request.urlopen(s.O+"/__version?v="+str(v)).read()==b"ok"
 s.clock("2027-02-16T17:00:00Z")
 assert "event" in e.create(title="Fictional rollback",edition="QA",venue="Fixture",eventDate="2027-02-16",opensAt="2027-02-16T18:00",endsAt="2027-02-16T23:00")
 gs=[]
 for i in range(20):
  g=e.issue("Synthetic "+str(i),f"+155588800{i:02d}",amount=0)[0];gs.append(g)
  e.claim(g);e.profile(g,consent=True,interests=[["music","books","food"][i%3]])
 old_seats=e.call("seat-plan",{"rows":5,"perRow":4})["seating"]
 assert "seating" in e.call("seat-publish",{"expectedRevision":old_seats["revision"]})
 s.clock("2027-02-16T18:05:00Z")
 for g in gs[:18]:
  assert "_status" not in e.admit(g)
 plan=e.call("plan",{"mode":"checked-in","size":4,"rounds":4,"engine":"oago9"})["plan"]
 assert e.call("publish",{"round":1,"expectedRevision":plan["revision"],"minutes":20})["round"]==1
 prefix=e.call("host")["plan"]["schedule"][0]
 switch(10)
 assert "_status" not in e.admit(gs[18])
 cap=e.call("seat-plan",{"rows":5,"perRow":4})["seating"]
 assert cap["slots"]==old_seats["slots"]
 out=e.call("repair-plan",{"size":4,"rounds":3,"engine":"oago9"})["plan"]
 assert out["engine"]=="oago9" and out["schedule"][0]==prefix
 assert any(gs[18]["id"] in table for table in out["schedule"][1])
 switch(9)
 prev=e.call("host")["plan"]
 assert prev["schedule"]==out["schedule"] and prev["revision"]==out["revision"]
 assert "_status" not in e.profile(gs[0],consent=False)
 host=e.call("host")
 assert host["plan"]["schedule"]==[prefix] and host["round"]==1
 print("PASS: v9 event → v10 seat and group repair → v9 restored; published assignments and withdrawal intact")
finally:
 p.terminate();p.wait(timeout=10);test.unlink(missing_ok=True)
