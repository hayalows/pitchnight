"""Local-only benchmark replay. Run with full git history from research/frontier."""
from pathlib import Path
import json,subprocess,tempfile,hashlib,sys
root=Path(__file__).resolve().parents[2]
common='5f4eb2a9bdc6ee62f73cc02e13e63d05cac8765a'
def blob(ref,path):return subprocess.check_output(['git','show',ref+':'+path],cwd=root)
def run(file,*args,expected=0):
 p=subprocess.run(['node',str(file),*map(str,args)],cwd=root,capture_output=True,text=True)
 assert p.returncode==expected,p.stderr[:800]
 if expected:
  assert 'fairnessAccepted: 0' in p.stderr and 'Metrics changed for 20 guests' in p.stderr
  return 'historical comparison fails on added fairnessAccepted'
 return p.stdout
def compare(x,y):
 if isinstance(x,dict):
  omit={'ms','times','elapsed','p50','p95','max','environment'}
  keys=lambda a:{k for k in a if k not in omit and not k.endswith('Ms')}
  assert keys(x)==keys(y)
  for k in keys(x):compare(x[k],y[k])
 elif isinstance(x,list):
  assert len(x)==len(y)
  for a,b in zip(x,y):compare(a,b)
 elif isinstance(x,(float,int)) and not isinstance(x,bool):assert abs(x-y)<1e-12
 else:assert x==y
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp)
 for path in ['connection/tests/engine.e2e.mjs','pass/tests/v10-seating-comparison.e2e.mjs','pass/v095-group-evaluation.mjs']:
  r=json.loads(run(path));print(path,r.get('summary',len(r.get('scenarios',[]))))
 for stage,rev in [('group-prefilter','795b9f0e218b7b93e12d114d5ddc1c40149c825d'),('delta-comparison','0503d751357087ae11035479dfe69815ba5e9163')]:
  test='pass/tests/v10-'+stage+'.e2e.mjs'
  print(test,run(test,expected=1))
  for src in ['connection/engine.mjs','pass/compatibility.mjs','pass/intelligence-fast.mjs','pass/intelligence-v095.mjs','pass/seating-engine.mjs',test]:
   (d/src).parent.mkdir(exist_ok=True,parents=True);(d/src).write_bytes(blob(rev,src))
  print(rev,json.loads(run(d/test))['summary'])
 print('historical',run(Path(__file__).with_name('linked.mjs'),d/'pass'))
 print('current',run(Path(__file__).with_name('linked.mjs'),root/'pass'))
 bundle=(root/'pass/releases/v2.4.2-worker.mjs').read_bytes()
 assert hashlib.sha256(bundle).hexdigest()=='ea314839ca228a922665f3e912680d310f7a53b1312b66a9ce1af2448e6894ee'
 (d/'pass/edge.generated.mjs').write_bytes(bundle)
 (d/'pass/schema.sql').write_bytes((root/'pass/schema.sql').read_bytes())
 for case in ['seating-benchmark','v095-linked-stress']:
  f='pass/tests/'+case+'.e2e.mjs'
  (d/f).write_text((root/f).read_text().replace("import {createPassWorker} from '../worker.mjs';","import live from '../edge.generated.mjs'; const createPassWorker=()=>live;"))
  print(run(d/f))
 for phase,file,out in [(1,'benchmark','report'),(1,'stress','stress-results'),(2,'benchmark','results'),(2,'attention','attention-results')]:
  folder=d/('phase'+str(phase));folder.mkdir(exist_ok=True)
  path='research/common-ground/'+folder.name+'/'
  name=file+'.cjs';target=folder/(out+'.json')
  (folder/name).write_bytes(blob(common,path+name))
  subprocess.run(['node',name,str(target)],cwd=folder,stdout=subprocess.DEVNULL,check=True)
  compare(json.loads(blob(common,path+target.name)),json.loads(target.read_text()))
  print(phase,file,'matched within tolerance')
