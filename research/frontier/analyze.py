import statistics as s,json
def rows(name):
 return list(map(json.loads,open(name+'.jsonl')))
def totals(a,m,metrics):
 return {k:round(sum(x['out'][m][k] for x in a),3) for k in metrics.split()}
a=rows('universal')
assert len(a)==84
for m in ['base','guarded','universal']:
 print('presence',m,totals(a,m,'anchors covered overlap affinity repeats expected80 lost'),sum(x['out'][m]['lost']>0 for x in a))
print('witness',next((x['n'],x['seed'],x['k'],x['out']['guarded']['example']) for x in a if x['out']['guarded']['lost']))
a=rows('orbit')
assert len(a)==108
for fresh in [False,True]:
 b=[x for x in a if x['fresh']==fresh]
 for m in ['base','geometry','orbit']:
  print(fresh,m,totals(b,m,'anchors covered unique overlap repeats affinity expected80 violations'), 'anchor losses vs base',sum(x['out'][m]['anchors']<x['out']['base']['anchors'] for x in b))
 print('nonzero repeat base',sum(x['out']['base']['repeats']>0 for x in b))
a=rows('exact')
assert len(a)==12
for m in ['base','joint','repair','sparse','scale','guarded','universal']:
 print('oracle',m,'optimal',sum(x[m]['gap']==0 for x in a),'gap %',round(100*s.mean(x[m]['gap']/x['opt'] for x in a),2),'distinct shortfall',sum(x['opt']//x['radix']-x[m]['distinct'] for x in a))
a=rows('stress')
for n in [20,100,200,1000,10000]:
 for m in ['base','guarded','sparse','scale']:
  t=[x for x in a if x.get('mode')==m and x['n']==n]
  if t:
   assert len(set(x['hash'] for x in t))==1
   print(n,m,len(t),'median ms',round(s.median(x['ms'] for x in t),1),'peak MiB',round(max(x['rss'] for x in t)/1024,1))
for x in a[-6:]:print(x['n'],[(k,v.get('repeats'),v.get('overlap'),round(v.get('ms',0))) for k,v in x['out'].items()])
