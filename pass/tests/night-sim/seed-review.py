"""Loopback-only demo, no live records or external sends."""
import json,urllib.request,sys
from harness import Sim,Ev
port=int(sys.argv[1]) if len(sys.argv)>1 else 18840
sim=Sim(port);sim.clock('2027-01-15T18:20:00Z')
e=Ev(sim,'demo-review')
r=e.create(title='OffScript Review Lab',edition='003',venue='Kumasi Cultural Centre, Ghana',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T22:00',features={'seating':True,'groups':True,'questions':True,'phones':True,'bonus':True,'label':'Round','prompts':['What are you working on this month?']},lineup=[{'at':'18:00','title':'Doors open','kind':'doors'},{'at':'18:30','title':'Welcome','kind':'talk'},{'at':'19:00','title':'Group conversations','kind':'talk'}])
assert '_status' not in r,r
names=['Akua Serwaa Mensah','Kwame Owusu','Ama Boateng','Kofi Tetteh','Adwoa Asante','Nana Osei','Yaa Darko','Yaw Appiah','Abena Quaye','Kwesi Antwi','Efua Sarpong','Kojo Agbeko']
for i in range(24):
 g=e.issue(names[i%12]+(' II' if i>=12 else ''),'+23324000'+str(i).zfill(4),7000,ref='REVIEW-'+str(i))[0]
 e.claim(g);e.profile(g,consent=True,nickname=g['name'].split()[0],interests=['finance','design','business'] if i%2==0 else ['technology','music','design'],goal='meet',participation='conversation',helpConsent=True,helpNeed='public speaking',helpOffer='graphic design',playConsent=True,followUpConsent=True)
sp=e.call('seat-plan',{'rows':6,'perRow':4})['seating'];e.call('seat-publish',{'expectedRevision':sp['revision']})
for g in e.guests[:16]:assert e.admit(g).get('_status') is None
plan=e.call('plan',{'mode':'checked-in','size':4,'rounds':3,'engine':'oago9'})['plan'];e.call('publish',{'round':1,'expectedRevision':plan['revision'],'minutes':20})
e.call('announce',{'text':'Welcome to the review lab. Find your table.'})
e.call('poll-add',{'question':'What would you like to discuss next?','options':['Design','Business','Finance'],'duration':1800})
req=urllib.request.Request(sim.O+'/api/pass/staff-auth/bootstrap',data=json.dumps({'key':'fictional-admin','username':'review-owner','password':'Review-Only-2027!','name':'Review Owner','email':'review@example.invalid'}).encode(),headers={'Origin':sim.O,'Content-Type':'application/json'},method='POST')
urllib.request.urlopen(req).read()
def private(g):
 r=e.call('private-key',{'confirmed':True},key=None,opener=g['opener']);assert r.get('key'),r;return r['key']
print(json.dumps({'team':sim.O+'/pass/team/?event=demo-review','guest':sim.O+'/pass/','username':'review-owner','password':'Review-Only-2027!','arrived':private(e.guests[0]),'waiting':private(e.guests[17]),'registered':24,'checkedIn':16},indent=2))
