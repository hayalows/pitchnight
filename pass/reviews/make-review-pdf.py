from pathlib import Path
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader,simpleSplit
from reportlab.lib.pagesizes import A4
import json,os
root=Path(os.environ['TEMP'])/'offscript-pass-v25-review-20261215'
base=root/'v253-ui-baseline';final=root/'v253-ui-final'
out=Path('pass/reviews/offscript-v253-review.pdf')
W,H=A4;c=canvas.Canvas(str(out),pagesize=A4);c.setTitle('OffScript V2.5.3 | Event Readiness Lab')
cream='#F7F2E6';ink='#151515';blue='#1637AE';yellow='#FFD328';muted='#655F54';rule='#D5CDBD';red='#D73E30'
def rect(x,y,w,h,fill):
 c.setFillColor(HexColor(fill));c.rect(x,y,w,h,fill=1,stroke=0)
def txt(x,y,t,size=11,bold=False,fill=ink):
 c.setFillColor(HexColor(fill));c.setFont('Helvetica-Bold' if bold else 'Helvetica',size);c.drawString(x,y,t)
def para(x,y,t,w=W-88,size=10.5,lead=14,fill=ink,bold=False):
 for line in simpleSplit(t,'Helvetica-Bold' if bold else 'Helvetica',size,w):
  txt(x,y,line,size,bold,fill);y-=lead
 return y
def head(n,k,title,sub):
 rect(0,0,W,H,cream);rect(0,H-12,W,12,yellow);txt(44,H-42,'OFFSCRIPT  /  REVIEW LAB',10,True,blue);txt(W-120,H-42,'15 DEC 2026',9,True,muted)
 txt(44,H-72,k.upper(),10,True,red);txt(44,H-107,title,24,True);para(44,H-128,sub,size=10,fill=muted)
 c.setStrokeColor(HexColor(rule));c.line(44,43,W-44,43);txt(44,26,'V2.5.3  /  SYNTHETIC DATA  /  NOT DEPLOYED',8,True,muted);txt(W-58,26,str(n),9,True)
def snap(path,x,top,w,h,crop=None):
 im=Image.open(path).convert('RGB')
 if crop:im=im.crop(crop)
 ratio=min(w/im.width,h/im.height);iw,ih=im.width*ratio,im.height*ratio
 c.drawImage(ImageReader(im),x,top-ih,iw,ih);c.setStrokeColor(HexColor(ink));c.setLineWidth(.6);c.rect(x,top-ih,iw,ih,stroke=1,fill=0)
 return top-ih
def chip(x,y,w,num,label):
 rect(x,y,w,70,ink);txt(x+12,y+35,num,23,True,yellow);para(x+12,y+17,label,w-24,8.5,10,fill=cream)
def section(y,title,body):
 txt(44,y,title,12,True,blue);return para(44,y-19,body,size=10.5,lead=15)-18
def done():c.showPage()
F=json.loads((root/'v253-final-events.json').read_text());rs=F['results'];passed=sum(bool(x['ok']) for x in rs);n=sum(x['registered'] for x in rs);arr=sum(x['arrived'] for x in rs)
assert len(rs)==100 and passed==100,('Final suite not complete',len(rs),passed)
head(1,'Executive review','Ready for your review.','A mobile-first candidate built on the proven V2.5.2 experience.')
chip(44,590,159,'30 / 30','Original full events');chip(218,590,159,'100 / 100','Final full events');chip(392,590,159,'500','Paired planner cases')
y=para(44,562,f'The final suite processed {n:,} synthetic registrations and {arr:,} check-ins, across event sizes from 2 to 200. The first redesign also passed 30 matched lifecycle runs. All eight browser sizes passed the final layout suite.',size=11,lead=16)-22
y=section(y,'Guest experience','Faster access to admission QR, editable saved preferences, compact summary, downloadable ticket image and clearer seat status.')
y=section(y,'Team experience','Registered, arrived and not-arrived counts link to the matching guest list. Booking forms no longer obscure the list on this route.')
y=section(y,'Design direction','The original OffScript typography, ticket colours, stickers, private-code flow and Passport were retained. The redesign deliberately removes decorative props from saved preferences.')
txt(44,y,'Decision: keep production untouched.',13,True,red)
para(44,y-23,'Review the candidate in the isolated laptop lab. Approve deployment separately after checking key flows on a real phone and at a real event.',size=10.5,lead=15)
done()
head(2,'Guest / entry','One code. Less scrolling.','The same 1280 x 600 laptop viewport, before and after.')
txt(44,660,'V2.5.2  /  BUTTON BELOW THE FOLD',9,True,muted)
b=snap(base/'gate-short-laptop.png',44,646,W-88,238)
txt(44,b-22,'V2.5.3  /  BUTTON IN VIEW',9,True,blue)
b=snap(final/'gate-short-laptop.png',44,b-35,W-88,238)
para(44,b-20,'Primary button bottom: 705 px before, 444 px after. Passkey access, private code, booking link and recovery remain available.',size=10,lead=13);done()
head(3,'Guest / preferences','See it. Change it.','The default card is compact; details stay one tap away.')
txt(44,659,'BEFORE',9,True,muted);txt(310,659,'AFTER',9,True,blue)
snap(base/'prefs-iphone.png',44,647,235,486,(0,0,390,844));snap(final/'prefs-iphone.png',310,647,235,486,(0,0,390,844))
txt(44,142,'584 px to 295 px',18,True,blue)
para(44,123,'49.5% less height at 390 px. Edit remains available after saving; cancellation discards an unsaved change. Decorative props stay on the ticket, not inside preferences.',size=10,lead=13);done()
head(4,'Guest / admission','A pass worth keeping.','A prominent door action and a private downloadable image.')
txt(44,660,'LIVE GUEST PASS',9,True,muted);txt(310,660,'EXPORTED PNG',9,True,blue)
snap(final/'ticket-iphone.png',44,646,235,460,(0,0,390,844));snap(final/'ticket-download.png',310,646,235,460)
txt(44,142,'The QR was decoded independently.',13,True,blue)
para(44,122,'Its payload matched the signed admission token; early entry was rejected. The image includes admission information, not the private sign-in link. Check the live pass for changes. Staff still need connectivity to validate admission.',size=10,lead=13);done()
head(5,'Staff / event control','The room at a glance.','Counts are actionable; existing role permissions remain in force.')
snap(final/'team-run-laptop.png',44,661,W-88,290)
txt(44,356,'ONE CLICK TO THE GUEST LIST',9,True,blue)
snap(final/'team-list-mobile.png',44,344,180,270,(0,0,390,844));y=327
for item in ['Registered opens all valid passes.','Arrived opens checked-in guests.','Not arrived opens the waiting list.','Manage seating opens the seat planner.','Scanner role can find guests by name without access to booking/payment records.']:
 y=para(248,y,item,303,10,14)-10
done()
head(6,'Engine / evidence','Relevance over randomness.','500 paired synthetic cases; 498 produced a valid plan in both engines.')
txt(44,658,'MEASURE',9,True,muted);txt(287,658,'PREVIOUS',9,True,muted);txt(437,658,'OAGO 9',9,True,blue)
rows=[('Shared-interest guest-rounds','84.3%','96.9%'),('Relevant skill opportunities','8,008','22,116'),('Guests with a skill opportunity','6,055','12,327'),('Unique potential encounters','191,679','191,675'),('Repeated encounters','2,423','2,427'),('Median planning time','40.76 ms','4.90 ms'),('Valid plans','498 / 500','498 / 500')]
for i,(a,b,d) in enumerate(rows):
 y=632-i*31;txt(44,y,a,10,True);txt(287,y,b,10);txt(437,y,d,10,True,blue);c.setStrokeColor(HexColor(rule));c.line(44,y-10,W-44,y-10)
txt(44,384,'2.76x relevant skill opportunities',18,True,blue)
y=para(44,361,'Both engines received the same rosters, capacities and exclusions. OAGO 9 generated nearly the same number of unique potential encounters while improving relevance. Two cases produced no plan in either engine; safety constraints were not bypassed.',size=11,lead=15)-16
txt(44,y,'This is not measured social impact.',12,True,red)
para(44,y-22,'An assigned opportunity is not a confirmed conversation or friendship. Local planner timing is not page-loading speed. Real attendee outcomes and production traffic have not been measured.',size=10.5,lead=15);done()
head(7,'Verification / next decision','Review before release.','Reproducible tests, explicit limitations and a simple acceptance plan.')
y=655
for title,body in [
 ('Lifecycle tests',f'Original: 30/30; first candidate: 30/30; final candidate: 100/100. Final: {F["calls"]:,} API calls and {F["checks"]:,} assertions. Actual bundled Worker, disposable in-memory SQLite, controlled clock and synthetic identities.'),
 ('Adversarial coverage','Role separation, invite replay, one-time links, premature admission, seat draft/publish boundaries, no-shows, late arrivals, exclusion-safe groups, consent withdrawal, mutual matching and blind voting.'),
 ('Browser evidence','Eight viewport sizes from 320 x 568 to 1920 x 1080 using Edge/Chromium. No horizontal overflow or uncaught browser errors in tested flows. QR decoding, filtered roster counts and Passport interaction passed.'),
 ('What remains','Physical iPhone Safari, Samsung devices, slow real networks, actual guest behaviour and real email, WhatsApp and payment delivery are not certified by these simulations. The local preview is not a public staging site.'),
 ('Review checklist','Open a guest pass, edit and cancel preferences, save and scan the image, inspect the published seat, join a live round, then use the Team roster filters. Confirm the changes feel natural before authorizing deployment.'),
 ('Design references','MasterCraft and Product Design OS guided the iterations. Nielsen Norman Group: Progressive Disclosure and Visibility of System Status. W3C WCAG 2.2: target size and reflow. Playwright: device emulation documentation.')
]:y=section(y,title,body)
done();c.save()
import pymupdf
d=pymupdf.open(out);print('PDF',out,'pages',len(d),'bytes',out.stat().st_size)
for i in range(len(d)):d[i].get_pixmap(matrix=pymupdf.Matrix(1,1)).save(str(root/('review-pdf-page-%s.png'%(i+1))))
