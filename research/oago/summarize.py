import json,collections,numpy as np
x=collections.defaultdict(list)
for line in open('replay.jsonl'):
    r=json.loads(line)
    x[r['purpose'],r['n'],r['name']].append([r[k] for k in ('ms','hits','repeats','min')])
assert len(x)==24 and all(len(a)==20 for a in x.values())
for key,a in sorted(x.items()):
    a=np.array(a)
    print(*key,np.round([*np.percentile(a[:,0],[50,95]),*a[:,1:].mean(0)],2))
