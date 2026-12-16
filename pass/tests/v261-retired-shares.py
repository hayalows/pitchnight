import json,os,subprocess,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from urllib.parse import urlparse
repo=Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix='offscript-retired-') as tmp:
 asset=Path(tmp)/'assets.json'
 subprocess.run(['node',str(Path(__file__).with_name('v260-assets.mjs')),str(repo),str(asset)],check=True)
 assets=json.loads(asset.read_text())
 def guest(id,name,code,claim):
  return {'id':id,'name':name,'code':code,'claim':claim,'phone':'+233200000001','type':'paid','reference':'FICTIONAL','revoked':False}
 first=guest('qa-a','Fictional A','BCDF-GHJK','a'*48)
 sibling=guest('qa-b','Fictional B','JKMN-PQRS','b'*48)
 new=guest('qa-a','Fictional A','PQRS-TVWX','c'*48)
 state={'tickets':[],'fail_records':False}
 def route(r):
  path=urlparse(r.request.url).path
  if path in assets:
   body,ctype,*_=assets[path];return r.fulfill(body=body,content_type=ctype)
  if not path.startswith('/api/pass/'):return r.fulfill(status=404)
  a=path.split('/')[-1]
  if a=='status':data={'account':{'owner':True,'name':'QA'}}
  elif a=='workspace':data={'event':{'title':'Fictional team','edition':'QA','phase':'open','features':{'seating':False}},'permissions':['admin'],'director':{'facts':{'checked':0,'total':len(state['tickets']),'waiting':0,'preferencesSaved':0,'seatPending':0,'seatingStatus':'unset','openPolls':0},'action':{'title':'Fixture','body':'Test'}}}
  elif a=='host':data={'round':0,'guests':[]}
  elif a=='records':
   if state['fail_records']:return r.fulfill(status=503,json={'error':'Synthetic refresh failure'})
   data={'tickets':state['tickets']}
  elif a=='issue':
   state['tickets']=[first,sibling]
   data={'passes':state['tickets']}
  elif a=='guest-detail':return r.fulfill(status=403,json={'error':'Fixture uses local guest record'})
  elif a=='recover':
   assert r.request.post_data_json['code']==first['code']
   state['tickets']=[new,sibling];state['fail_records']=True;data={'pass':new}
  elif a=='revoke':
   assert r.request.post_data_json['code']==sibling['code']
   state['tickets']=[new,{**sibling,'revoked':True}];data={'revoked':True}
  else:data={}
  r.fulfill(json=data)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('OFFSCRIPT_CHROME'),args=['--no-sandbox'])
  pg=b.new_page(viewport={'width':1280,'height':800})
  pg.route('**/*',route)
  pg.goto('https://qa.offscript.test/pass/team/?event=fictional&view=bookings')
  pg.locator('#booking-toggle').click()
  form=pg.locator('#issue')
  form.locator('[name=n]').fill('Fictional A');form.locator('[name=p]').fill('0200000001')
  pg.locator('#ref').fill('QA TEST PAYMENT');pg.locator('#amt').fill('20');pg.locator('#ver').check()
  form.get_by_role('button',name='Issue pass').click()
  expect(pg.locator('#issued').get_by_text('Fictional A')).to_be_visible()
  expect(pg.locator('#issued').get_by_text('Fictional B')).to_be_visible()
  pg.get_by_role('button',name='Open Fictional A').click()
  pg.once('dialog',lambda d:d.accept())
  pg.get_by_role('button',name='Send a new link').click()
  expect(pg.locator('#gs-out')).to_contain_text('PQRS-TVWX')
  expect(pg.locator('#issued').get_by_text('Fictional A')).to_have_count(0)
  expect(pg.locator('#issued').get_by_text('Fictional B')).to_have_count(1)
  expect(pg.get_by_role('button',name='Send a new link')).to_have_count(0)
  pg.get_by_role('button',name='Close guest details').click()
  pg.get_by_role('button',name='Open Fictional B').click()
  pg.once('dialog',lambda d:d.accept('CANCEL'))
  pg.get_by_role('button',name='Cancel pass').click()
  expect(pg.locator('#issued')).to_have_count(0)
  print('PASS recovery replaces the visible link, preserves a sibling pass, and retires stale actions even if records refresh fails')
  b.close()
