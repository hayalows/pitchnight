import json,collections,numpy as np
for f in ['initial','replay','structured','bounded']:
    x=collections.defaultdict(list)
    for line in open(f+'.jsonl'):
        r=json.loads(line)
        x[r['purpose'],r['n'],r['name']].append([r[k] for k in ('ms','hits','repeats','min')])
    assert len(x)==(16 if f=='bounded' else 24) and all(len(a)==20 for a in x.values())
    print(f,'purpose size engine p50 p95 meanHits meanRepeats meanMinimumContacts')
    for key,a in sorted(x.items()):
        a=np.array(a)
        print(*key,np.round([*np.percentile(a[:,0],[50,95]),*a[:,1:].mean(0)],2))
        if key[2]=='oago':
            b=np.asarray(x[key[:2]+('v242' if f=='bounded' else 'v241',)])
            d=a[:,1]-b[:,1]
            print('paired hit delta and approximate 95% half width',round(d.mean(),2),round(2.093*d.std(ddof=1)/20**.5,2))
