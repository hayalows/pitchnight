import json,statistics as st,random
rows=[json.loads(l) for l in open('challenge.jsonl')]
assert len(rows)==168
for fresh in (False,True):
    a=[x['out'] for x in rows if x['fresh']==fresh]
    print('fresh',fresh,len(a),sum(x['n'] for x in rows if x['fresh']==fresh))
    for mode in ['base','joint','guarded']:
        print(mode,{k:round(sum(x[mode][k] for x in a),3) for k in 'seatAnchors seatValue eligible covered anchors overlap unique min repeats raw affinity robust disruption expected80 varying violations'.split()})
        print('regressions',[(k,sum(x[mode][k]<x['base'][k]-1e-7 for x in a)) for k in ['expected80','varying']])
    for k in ['overlap','anchors','covered','repeats','expected80','affinity','seatValue','disruption']:
        d=[x['guarded'][k]-x['base'][k] for x in a]
        print(k,'lower/equal/higher',sum(i< -1e-7 for i in d),sum(abs(i)<=1e-7 for i in d),sum(i>1e-7 for i in d))
        if k in ['overlap','anchors']:
            rng=random.Random(221);clusters=[st.mean(d[i::7]) for i in range(7)]
            bs=sorted(st.mean(rng.choices(clusters,k=7)) for _ in range(5000))
            print('mean, 95% family resampling',round(st.mean(d),3),round(bs[125],3),round(bs[4874],3))
    churn=[x for x in a if 'stable' in x]
    print('restored',sum(x['stable']['restored'] for x in churn))
    for mode in ['base','guarded','stable']:
        print('churn',mode,{k:round(sum(x[mode][k] for x in churn),3) for k in 'anchors overlap unique repeats affinity disruption retained'.split()})
