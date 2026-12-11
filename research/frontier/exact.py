"""Exact small event oracle. One two-seat row layer + two group rounds.
Use a fixed, independently measurable lexicographic objective for all policies.
"""
import json, subprocess, itertools as it, time, random, resource
import numpy as np
from scipy.optimize import milp,Bounds,LinearConstraint
from scipy.sparse import lil_matrix
pairs=lambda g: it.combinations(g,2)

def trial(n,k,seed):
    rng=random.Random(seed)
    v=range(n)
    tags=[rng.randrange(4) if i%5 else -1 for i in v]
    blocked={(0,1),(3,4)}
    E=[e for e in pairs(v) if e not in blocked]
    match=lambda i,j:int(tags[i]>=0 and tags[i]==tags[j])
    layers=[2,k,k]
    scale=1+sum(n*(l-1)//2 for l in layers)
    def score(lists):
        seen=set()
        hits=0
        for r,l in zip(lists,layers,strict=True):
            assert sorted(it.chain(*r))==list(v)
            for g in r:
                assert len(g)==l
                for e in pairs(sorted(g)):
                    assert e in E
                    seen.add(e)
                    hits+=match(*e)
        return len(seen)*scale+hits
    def parts(v,l):
        if not v:
            yield []
            return
        for subset in it.combinations(v[1:],l-1):
            g=[v[0],*subset]
            if all(e in E for e in pairs(g)):
                for z in parts([i for i in v if i not in g],l):
                    yield [g]+z
    start=time.perf_counter()
    cols=[(t,g) for t,l in enumerate(layers) for g in it.combinations(v,l) if all(e in E for e in pairs(g))]
    h=len(cols)
    M=lil_matrix((3*n+len(E),h+len(E)))
    cost=np.zeros(M.shape[1])
    for col,(t,g) in enumerate(cols):
        for i in g:M[t*n+i,col]=1
        for e in pairs(g):
            M[3*n+E.index(e),col]=-1
            cost[col]-=match(*e)
    for j in range(len(E)):
        M[3*n+j,h+j]=1
        cost[h+j]=-scale
    con=LinearConstraint(M.tocsr(),[1]*(3*n)+[-np.inf]*len(E),[1]*(3*n)+[0]*len(E))
    ans=milp(cost,integrality=1,bounds=Bounds(0,1),constraints=con,options=dict(mip_rel_gap=0,time_limit=30))
    assert ans.success and ans.mip_gap<1e-8,ans.message
    plan=[[g for j,(t,g) in enumerate(cols) if ans.x[j]>.5 and t==r] for r in range(3)]
    target=score(plan)
    assert abs(target+ans.fun)<1e-6
    out=dict(n=n,size=k,seed=seed,radix=scale,opt=target,exactPlan=plan,ms=round(1000*(time.perf_counter()-start),2),nodes=ans.mip_node_count)
    if n==8:
        best=max(map(score,it.product(*(list(parts(list(v),l)) for l in layers))))
        assert best==target
        out['exhaustive']=best
    x=dict(guests=[dict(id=str(i),interests=[str(tags[i])],consent=tags[i]>=0) for i in v],
           blocks=[[str(i),str(j)] for i,j in sorted(blocked)],size=k,width=2,rounds=2)
    for mode in ['base','repair','joint','sparse','scale','guarded','universal']:
        r=subprocess.run(['node','cli.mjs'],input=json.dumps(dict(x,mode=mode)),text=True,capture_output=True)
        p=json.loads(r.stdout)
        if not p['ok']:
            out[mode]=p['error']
            continue
        value=score([[list(map(int,g)) for g in layer] for layer in [p['rows'],*p['schedule']]])
        assert value<=target
        out[mode]=dict(value=value,gap=target-value,distinct=value//scale,hits=value%scale)
    out['peakKiB']=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return out
if __name__=='__main__':
    for n,k in [(8,4),(12,3),(20,2)]:
        for seed in [37,197,509,881]:
            print(json.dumps(trial(n,k,seed)),flush=True)
