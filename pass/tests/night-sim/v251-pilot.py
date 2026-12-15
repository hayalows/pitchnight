"""Synthetic pilot lifecycle test: no production network or data."""
import os,sys,random
from harness import Sim,Ev
PORT=int(os.environ.get('PORT','18803'))
sim=Sim(PORT);sim.clock('2027-01-10T12:00:00Z');random.seed(251)
e=Ev(sim,'demo-v251-review')
assert 'event' in e.create(title='Demo Pitch Night',edition='001',venue='Kumasi Creative Hub',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T22:00',lineup=[{'at':'18:00','title':'Doors open','kind':'doors'},{'at':'19:00','title':'Pitches','kind':'pitch'}])
for i in range(6):
 g=e.issue('Synthetic Guest '+str(i),'+23324455'+str(i).zfill(4),7000,ref='TEST-'+str(i))[0]
 assert e.claim(g).get('claimed')
 e.profile(g,consent=True,interests=['design','business'])
assert e.admit(e.guests[0]).get('_status')==409
assert e.call('pilot-mode',{'on':True,'confirmed':True},key='fictional-scanner').get('_status')==403
real=Ev(sim,'real-v251-review');real.create(title='Actual event',edition='01',eventDate='2027-01-15',opensAt='2027-01-15T18:00',endsAt='2027-01-15T22:00');real.issue('Real synthetic guest','+233244555777',0)
assert real.call('pilot-mode',{'on':True,'confirmed':True}).get('_status')==409
r=e.call('pilot-mode',{'on':True,'confirmed':True});assert r.get('event',{}).get('pilot'),r
assert e.call('workspace')['event']['phase']=='open'
for g in e.guests:assert e.admit(g).get('ticket')
r=e.call('edit-event',{'title':'Demo Pitch Night','edition':'001','venue':'Pilot venue','eventDate':'2027-01-11','opensAt':'2027-01-11T17:30','endsAt':'2027-01-11T21:15','lineup':[{'at':'19:00','title':'Pilot discussion','kind':'talk'}]})
assert r.get('event',{}).get('eventDate')=='2027-01-11',r
plan=e.call('plan',{'mode':'checked-in','size':3,'rounds':5,'engine':'oago9'});assert len(plan['plan']['schedule'])==5
assert e.call('publish',{'round':1,'expectedRevision':plan['plan']['revision'],'minutes':10}).get('round')==1
poll=e.call('poll-add',{'question':'Pilot question?','options':['A','B'],'duration':600});assert poll.get('poll')
r=e.call('vote',{'pollId':poll['poll']['id'],'option':1},key=None,opener=e.guests[0]['opener']);assert r.get('poll'),r
# past end time does not automatically close a pilot
sim.clock('2027-02-01T12:00:00Z');assert e.call('workspace')['event']['phase']=='open'
poll=e.call('poll-add',{'question':'Past date?','options':['A','B'],'duration':600});assert poll.get('poll')
r=e.call('vote',{'pollId':poll['poll']['id'],'option':0},key=None,opener=e.guests[0]['opener']);assert r.get('poll'),r
assert e.call('complete-event',{}).get('event')
assert not e.call('passport',key=None,opener=e.guests[0]['opener'])['eligible']
assert e.call('passport-stamp',{'consent':True},key=None,opener=e.guests[0]['opener']).get('_status')==403
assert e.call('pilot-mode',{'on':False,'confirmed':True}).get('event')
sim.clock('2027-01-10T12:00:00Z')
restored=e.call('workspace');assert not restored['event']['pilot'] and restored['event']['eventDate']=='2027-01-15' and restored['checkedIn']==0
assert e.admit(e.guests[0]).get('_status')==409
print('PASS pilot timing, admin-only access, real-event protection, early admissions, schedule edit, planning, polling past end time, completion, stamp exclusion, restoration and strict mode')
