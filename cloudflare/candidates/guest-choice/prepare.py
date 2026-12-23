import json,hashlib,shutil
from pathlib import Path
src=Path('baseline/cloudflare/releases/2026-12-23-pass69-test16-site40')
manifest=json.loads((src/'manifest.json').read_text())
for d,w in manifest['workers'].items():
 Path(d).mkdir(exist_ok=True)
 for n,m in w['modules'].items():
  b=(src/d/n).read_bytes()
  if hashlib.sha256(b).hexdigest()!=m['sha256']:
   import subprocess
   b=subprocess.check_output(['git','show','HEAD:'+str((src/d/n).relative_to('baseline')).replace('\\','/')],cwd='baseline')
  assert hashlib.sha256(b).hexdigest()==m['sha256'],n
  Path(d,n).write_bytes(b)
 for n,(h,parts) in json.loads(Path(d+'.json').read_text(encoding='utf8')).items():
  f=Path(d,n);a=f.read_bytes() if f.exists() else b''
  b=b''.join(x.encode() if isinstance(x,str) else a[x[0]:x[0]+x[1]] for x in parts)
  assert hashlib.sha256(b).hexdigest()==h,n
  f.write_bytes(b)
print('sources verified')
