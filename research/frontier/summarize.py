import json,random,statistics as st,collections
def read(p): return [json.loads(s) for s in open(p+'.jsonl')]
a=read('results')
assert len(a)==180 and len({(x['seed'],x['k'],x['n']) for x in a})==len(a)
print('failures',[(x['n'],x['k'],r) for x in a for r in x['out'] if 'error' in r])
for x in a:x['p']={r['mode']:r for r in x['out'] if 'error' not in r}
print('plans',sum(len(x['p']) for x in a))
small=[x for x in a if x['seed']!=37 and x['n']<=200]
big=[x for x in a if x['seed']!=37 and x['n']>200]
def report(xs,modes):
 print('events',len(xs),'guests',sum(x['n'] for x in xs))
 for mode in modes:
  p=[x['p'][mode] for x in xs if mode in x['p']]
  print(mode,' '.join(k+'='+str(round(sum(v[k] for v in p),2)) for k in 'eligible covered seatAnchors anchors affinity raw seatValue robust overlap unique repeats expected80 disruption violations'.split()),'median_ms',round(st.median(v['ms'] for v in p),2))
report(small,['base','repair','joint','sparse','scale'])
report(big,['sparse','scale'])
for k in 'overlap anchors seatAnchors affinity robust expected80 disruption repeats min'.split():
 ds=[x['p']['joint'][k]-x['p']['base'][k] for x in small]
 clusters=[[d for d,x in zip(ds,small) if x['k']==kind] for kind in sorted(set(x['k'] for x in small))]
 rng=random.Random(72);bs=sorted(st.mean(map(st.mean,rng.choices(clusters,k=7))) for _ in range(4000))
 print(k,'down/equal/up',sum(d< -1e-7 for d in ds),sum(abs(d)<=1e-7 for d in ds),sum(d>1e-7 for d in ds),'range',min(ds),max(ds),'mean',round(st.mean(ds),3),'bootstrap',round(bs[100],3),round(bs[3899],3))
for kind in sorted(set(x['k'] for x in small)):
 print(kind,[[round(sum(x['p'][m][k] for x in small if x['k']==kind),2) for k in ['overlap','anchors','repeats','expected80']] for m in ['base','joint']])
for n in sorted(set(x['n'] for x in a)):
 xs=[x for x in small+big if x['n']==n]
 print(n,'maxRSS MiB',round(max(x['peakKiB'] for x in xs)/1024,1),'median timings',[(m,round(st.median(x['p'][m]['ms'] for x in xs),1)) for m in xs[0]['p']])
for m in ['base','repair','joint','sparse','scale']:
 gaps=[x[m]['gap'] for x in read('exact')]
 print(m,'exact',gaps.count(0), 'mean relative gap',st.mean(x[m]['gap']/x['opt'] for x in read('exact')))
