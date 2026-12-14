import json,sys,numpy as np
r=list(map(json.loads,open(sys.argv[1])))
for purpose in ['group','seat']:
    for n in [25,50,100,200,500,2000,5000]:
        for name in ['v242','oago','fast','best','next']:
            a=np.array([[x['ms'],x['hits'],x['repeats'],x['min']] for x in r if (x['purpose'],x['n'],x['name'])==(purpose,n,name)])
            if len(a):print(purpose,n,name,len(a),np.round([*np.percentile(a[:,0],[50,95]),*a[:,1:].mean(0)],2))
