"""Run with the directory printed by reproduce.sh. Ignore timing and peak memory."""
from pathlib import Path
import sys,json
root=Path(sys.argv[1])
def metrics(x):
    if isinstance(x,list):return [metrics(v) for v in x]
    if isinstance(x,dict):return {k:metrics(v) for k,v in x.items() if k not in ('cpu','ms','peakKiB')}
    return x
for f in ['design','validation','venue']+['runs/'+str(i) for i in range(20)]:
    path=Path(f+'.json')
    assert metrics(json.loads(path.read_text()))==metrics(json.loads((root/path).read_text())),path
for f in ['pairs','panel','seats']:
    path=Path(f+'.jsonl')
    def rows(p):return [metrics(json.loads(r)) for r in p.read_text().splitlines()]
    assert rows(path)==rows(root/path),path
def solved(p):return [row[:4]+row[5:] for row in json.loads(p.read_text())]
assert solved(Path('shifted.json'))==solved(root/'shifted.json')
print('All reference checks passed.')
