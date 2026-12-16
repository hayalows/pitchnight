"""Synthetic Money UI regression; build the Worker first (or set PASS_SIM_WORKER)."""
import copy,json,os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
from subprocess import check_output
repo=Path(__file__).resolve().parents[2]
module=Path(os.environ.get('PASS_SIM_WORKER',repo/'pass/edge.generated.mjs')).resolve().as_uri()
script="""import w from '%s';const p=['/pass/team/','/pass/nx.css','/pass/nx-team.mjs','/pass/nx-common.mjs'];console.log(JSON.stringify(Object.fromEntries(await Promise.all(p.map(async x=>{const r=await w.fetch(new Request('https://qa.offscript.test'+x),{},{});return[x,[await r.text(),r.headers.get('content-type')]]})))));"""%module
base_assets=json.loads(check_output(['node','--input-type=module','-e',script]))
chrome=os.environ.get('OFFSCRIPT_CHROME')
initial=dict(receipts=0,refunds=0,expenses=0,recordedBalance=0,entries=[],payments=[])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=chrome,args=['--no-sandbox'])
 for mode in ['new-confirmed','new-unclear','new-rejected']:
  state={'writes':0,'refresh':0}
  assets=copy.deepcopy(base_assets)
  def route(r):
   k=urlparse(r.request.url).path
   if k in assets:return r.fulfill(body=assets[k][0],content_type=assets[k][1])
   a=k.split('/')[-1]
   if a=='status':data={'account':{'name':'Fictional Owner','owner':True}}
   elif a=='workspace':data={'event':{'title':'Fictional case','edition':'QA','features':{}},'permissions':['admin'],'director':{'facts':{}}}
   elif a=='host':data={}
   elif a=='signal':
    state['refresh']+=1
    if state['writes']:return r.fulfill(status=503,json={'error':'Balance refresh unavailable'})
    data={'finance':initial,'paid':0,'complimentary':0}
   elif a=='finance-entry':
    state['writes']+=1
    if mode=='new-unclear':return r.abort('connectionreset')
    if mode=='new-rejected':return r.fulfill(status=409,json={'error':'Reference already recorded'})
    body=r.request.post_data_json
    data={'finance':{**initial,'expenses':body['amount'],'recordedBalance':-body['amount'],'entries':[{'at':1760000000000,'kind':body['kind'],'amount':body['amount'],'reference':body['reference'],'note':body['note']}]}}
   else:return r.fulfill(status=404)
   r.fulfill(json=data,status=201 if a=='finance-entry' else 200)
  c=b.new_context(viewport={'width':390,'height':844});c.route('**/*',route)
  pg=c.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto('https://qa.offscript.test/pass/team/?event=fictional&view=money')
  pg.locator('#mx-note').fill('Fictional hall hire');pg.locator('#mx-ref').fill('TEST-1');pg.locator('#mx-amt').fill('90.50');pg.locator('#mx-ok').check();pg.locator('#mx button[type=submit],#mx button:not([type])').click()
  if mode=='new-confirmed':
   expect(pg.locator('.nx-ledger')).to_contain_text('Fictional hall hire');expect(pg.locator('#mx-ref')).to_have_value('');expect(pg.locator('#nx-toast')).to_contain_text('Recorded in the ledger');assert state['refresh']==1
  if mode=='new-unclear':
   expect(pg.locator('#mx-err')).to_contain_text('Check its reference in Movements');expect(pg.locator('#mx-ref')).to_have_value('TEST-1')
  if mode=='new-rejected':
   expect(pg.locator('#mx-err')).to_contain_text('Reference already recorded');expect(pg.locator('#mx-ref')).to_have_value('TEST-1')
  assert state['writes']==1 and not errors,(state,errors)
  print('PASS',mode,state,flush=True);c.close()
