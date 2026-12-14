"""Distil exact edge decisions into a tiny shared message function."""
import sys,json,time,resource
import numpy as np
from scipy.optimize import milp,LinearConstraint,Bounds
from scipy.sparse import csc_matrix
start=time.monotonic()
X,Y,hold=[],[],[]
for line in sys.stdin:
    seed,n,edges=json.loads(line)
    m=len(edges)
    if not m:
        if seed>=602000: hold.append([seed,0])
        continue
    i,j,w=np.array(edges).T
    A=csc_matrix((np.ones(2*m),(np.r_[i,j],np.tile(np.arange(m),2))),shape=(n,m))
    opt=milp(-w,integrality=1,bounds=Bounds(0,1),constraints=LinearConstraint(A,0,1),options={'mip_rel_gap':0})
    assert opt.success and opt.mip_gap<1e-8
    if seed>=602000:
        hold.append([seed,round(-opt.fun)])
        continue
    maxima=np.zeros(n)
    np.maximum.at(maxima,i,w)
    np.maximum.at(maxima,j,w)
    deg=np.bincount(np.r_[i,j],minlength=n)
    for a,b,c in edges:
        X.append([c/10,*sorted((1/deg[a],1/deg[b])),*sorted(((c-maxima[a])/10,(c-maxima[b])/10)),1])
    Y.extend(opt.x)
assert len(hold)==500
json.dump(hold,open('targets.json','w'))
rng=np.random.default_rng(615)
x,y=np.array(X),np.rint(Y)
a=rng.normal(0,.4,(6,12))
b=rng.normal(0,.4,12)
loss=[]
for epoch in range(35):
    order=rng.permutation(len(y))
    for batch in np.array_split(order,round(len(y)/256)):
        h=np.tanh(x[batch]@a)
        p=1/(1+np.exp(-h@b))
        err=(p-y[batch])/len(batch)
        a-=.15*x[batch].T@((err[:,None]*b)*(1-h*h))
        b-=.15*h.T@err
    z=np.tanh(x@a)@b
    loss.append(float(np.mean(np.logaddexp(0,z)-z*y)))
json.dump(dict(a=a.tolist(),b=b.tolist(),edges=len(y),loss=loss),open('net.json','w'))
print(len(y),loss[0],loss[-1],time.monotonic()-start,resource.getrusage(0))
