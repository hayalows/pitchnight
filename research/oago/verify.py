"""Compare archived quality metrics with a fresh reproduction, ignoring timing."""
from pathlib import Path
import json,sys
root=Path(sys.argv[1])
def read(p):
    return json.loads(p.read_text())
def clean(d):
    return {k:v for k,v in d.items() if k not in {'scenario','ms','layoutAndCheckMs','cpu','peakKiB'}}
for f in ['model','validation','repair','joint','guarded']:
    p=Path(f+'.json')
    assert read(p)==read(root/p),f
for i in range(20):
    p=Path('runs',str(i)+'.json')
    assert clean(read(p))==clean(read(root/p)),p
for name in ['bounded','structured','replay','scale']:
    p=Path(name+'.jsonl')
    def rows(q):
        return [clean(json.loads(x)) for x in q.read_text().splitlines()]
    assert rows(p)==rows(root/p),name
def oracle(p):
    return [[*r[:4],*[a[:2] for a in r[5:]]] for r in read(p)]
assert oracle(Path('oracle.json'))==oracle(root/'oracle.json')
print('Quality metrics reproduced')
