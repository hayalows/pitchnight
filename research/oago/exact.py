import json,sys,time,resource
import numpy as np
from scipy.optimize import milp,LinearConstraint,Bounds
from scipy.sparse import csc_matrix
rows=[]
for line in sys.stdin:
    seed,n,edges,r=json.loads(line)
    m=len(edges)
    assert m
    i,j,w=np.array(edges).T
    A=csc_matrix((np.ones(2*m),(np.r_[i,j],np.tile(np.arange(m),2))),shape=(n,m))
    start=time.perf_counter()
    result=milp(-w,integrality=1,bounds=Bounds(0,1),constraints=LinearConstraint(A,0,1),options={'mip_rel_gap':0})
    assert result.success and result.mip_gap<1e-8
    opt=round(-result.fun)
    assert all(a[0]<=opt for a in r)
    rows.append([seed,n,m,opt,1000*(time.perf_counter()-start),*r])
assert len(rows)==500
json.dump(rows,open('oracle.json','w'))
s=np.array([[a[0] for a in row[5:]] for row in rows])
o=np.array([r[3] for r in rows])
d=s[:,2]-s[:,1]
print(s.sum(0),o.sum(),(s/o[:,None]).mean(0),(s==o[:,None]).sum(0),d.mean(),1.96*d.std(ddof=1)/len(d)**.5)
print(np.median([[r[4]]+[a[2] for a in r[5:]] for r in rows],0),resource.getrusage(0))
