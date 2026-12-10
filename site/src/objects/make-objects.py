"""OffScript fresh prop pack (Dec 2026). 20 vector props in the brand kit.
Tokens: paper #faf4e7, chalk #fffdf5, ink #141414, smoke #5a554e, rule #e4dcc8,
blue #1036af, yellow #ffd63b, red #e8382b, mint #aeef9d. Anton, Instrument Serif italic, Space Grotesk.
Repo copy (site/src/objects/make-objects.py). Run from /workspace-style folder with fonts/ (Anton, Space Grotesk, Instrument Serif TTFs) to regenerate svg/ and png/ previews; then copy svg/NN-*.svg to site/src/objects/object-NN.svg with ids renamed (cut -> obj-cut-NN). Needs Playwright Chromium for PNGs.
"""
import os, asyncio, json
P='#faf4e7'; C='#fffdf5'; K='#141414'; S='#5a554e'; R_='#e4dcc8'; B='#1036af'; Y='#ffd63b'; R='#e8382b'; M='#aeef9d'
A="font-family:Anton;"; G="font-family:'Space Grotesk';font-weight:700;"; I="font-family:'Instrument Serif';font-style:italic;"

FILTER=f'''<filter id="cut" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
<feMorphology in="SourceAlpha" operator="dilate" radius="7" result="d"/>
<feFlood flood-color="{C}"/><feComposite in2="d" operator="in" result="w"/>
<feOffset in="d" dx="8" dy="8" result="o"/><feFlood flood-color="{K}"/><feComposite in2="o" operator="in" result="s"/>
<feMerge><feMergeNode in="s"/><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'''

def svg(body, rot=0):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">'
            f'<defs>{FILTER}</defs><g filter="url(#cut)"><g transform="rotate({rot} 200 200)">{body}</g></g></svg>')

def t(x,y,s,txt,style,fill=K,anchor='start',extra=''):
    return f'<text x="{x}" y="{y}" style="{style}font-size:{s}px" fill="{fill}" text-anchor="{anchor}" {extra}>{txt}</text>'

props=[]
def add(slug,name,page,line,body,rot=0): props.append(dict(slug=slug,name=name,page=page,line=line,svg=svg(body,rot)))

# 01 The script page
bars=''.join(f'<rect x="{92 if i%3 else 130}" y="{128+i*22}" width="{[200,150,180,120,190,140,170][i]}" height="7" fill="{R_}"/>' for i in range(7))
strikes=''.join(f'<path d="M{86} {132+i*22} q60 -6 {[210,160,190][k]} 2" stroke="{R}" stroke-width="5" fill="none" stroke-linecap="round"/>' for k,i in enumerate([0,2,4]))
add('the-script','The script.','About, hero or story','Lines? Optional.',
 f'<path d="M70 40 H330 V318 l-14 10 -16 -9 -18 11 -15 -10 -17 9 -16 -11 -18 10 -15 -9 -16 11 -18 -10 -15 9 -17 -11 -15 10 Z" fill="{C}" stroke="{K}" stroke-width="3"/>'
 +t(92,78,13,'SCENE 1.',G,R)+t(92,98,12,'INT. A ROOM FULL OF STRANGERS.',G)+t(308,78,10,'DRAFT 01',G,S,'end')
 +bars+strikes+t(200,302,58,'just be you.',I,R,'middle')
 +f'<path d="M112 312 q88 12 178 -2" stroke="{B}" stroke-width="4" fill="none" stroke-linecap="round"/>',-4)

# 02 Clapperboard
stripes=''.join(f'<polygon points="{78+i*44},0 {100+i*44},0 {78+i*44+12},34 {56+i*44+12},34" fill="{C if i%2 else K}"/>' for i in range(6))
add('clapperboard','Take one.','About, how a night works','Real life has no retakes.',
 f'<g transform="rotate(-13 70 150)"><rect x="66" y="116" width="268" height="34" fill="{K}"/><g transform="translate(0,116)">{stripes}</g><rect x="66" y="116" width="268" height="34" fill="none" stroke="{K}" stroke-width="4"/></g>'
 f'<rect x="66" y="152" width="268" height="186" fill="{K}"/>'
 f'<rect x="66" y="152" width="268" height="34" fill="{C}"/>'
 +''.join(f'<polygon points="{78+i*44},152 {100+i*44},152 {90+i*44},186 {68+i*44},186" fill="{K}"/>' for i in range(6))
 +f'<line x1="66" y1="250" x2="334" y2="250" stroke="{C}" stroke-width="2"/><line x1="200" y1="250" x2="200" y2="338" stroke="{C}" stroke-width="2"/>'
 +t(82,212,12,'SCENE',G,C)+t(82,242,34,'REAL LIFE.',A,Y)
 +t(82,274,12,'TAKE',G,C)+t(82,322,44,'01',A,Y)+t(214,274,12,'RETAKES',G,C)+t(214,322,44,'NONE.',A,R),2)

# 03 Red pen strike
add('red-pen','Cross it out.','Home story, About','The usual? Struck out.',
 t(200,232,118,'USUAL',A,K,'middle')+f'<path d="M52 196 C120 176 230 210 352 180" stroke="{R}" stroke-width="16" fill="none" stroke-linecap="round"/>'
 +f'<g transform="rotate(-32 300 290)"><rect x="210" y="272" width="150" height="38" fill="{R}" stroke="{K}" stroke-width="4"/><rect x="330" y="272" width="44" height="38" fill="{K}"/><polygon points="210,276 186,291 210,306" fill="{K}"/><rect x="236" y="282" width="70" height="18" fill="{C}"/>'
 +t(271,296,13,'EDIT RED',G,K,'middle')+'</g>'
 +t(70,122,22,'beyond the',I,B),0)

# 04 Name tag
add('name-tag','First name only.','Join, Pass preferences','No titles. No LinkedIn.',
 f'<rect x="50" y="90" width="300" height="230" fill="{C}" stroke="{K}" stroke-width="4"/><rect x="50" y="90" width="300" height="86" fill="{R}"/><rect x="50" y="90" width="300" height="86" fill="none" stroke="{K}" stroke-width="4"/>'
 +t(200,146,52,'HELLO',A,C,'middle')+t(200,168,14,'MY NAME IS',G,C,'middle')
 +t(200,262,54,'first name only.',I,B,'middle')
 +f'<line x1="78" y1="276" x2="322" y2="276" stroke="{R_}" stroke-width="3"/>'+t(200,304,12,'NO TITLES. NO LINKEDIN.',G,S,'middle'),3)

# 05 Polaroid
add('polaroid','First hello.','About, gallery','Proof it happened.',
 f'<rect x="92" y="54" width="216" height="268" fill="{C}" stroke="{K}" stroke-width="3"/><rect x="108" y="70" width="184" height="184" fill="{B}"/>'
 f'<circle cx="200" cy="140" r="52" fill="{Y}"/>'
 f'<circle cx="158" cy="172" r="20" fill="{R}" stroke="{K}" stroke-width="3"/><path d="M122 254 C122 214 194 214 194 254 Z" fill="{R}" stroke="{K}" stroke-width="3"/>'
 f'<circle cx="242" cy="172" r="20" fill="{C}" stroke="{K}" stroke-width="3"/><path d="M206 254 C206 214 278 214 278 254 Z" fill="{C}" stroke="{K}" stroke-width="3"/>'
 +t(200,300,30,'first hello. 2026',I,K,'middle')
 +f'<rect x="150" y="38" width="100" height="32" fill="{Y}" opacity=".85" transform="rotate(-6 200 54)"/>',6)

# 06 Admit two strangers
perf=''.join(f'<circle cx="276" cy="{132+i*16}" r="3" fill="{K}"/>' for i in range(9))
add('admit-two','Admit two strangers.','Events, Pass ticket','Leave as friends.',
 f'<path d="M40 112 H360 V160 a16 16 0 0 0 0 32 V280 H40 V192 a16 16 0 0 0 0 -32 Z" fill="{Y}" stroke="{K}" stroke-width="4"/>'+perf
 +t(64,150,14,'OFFSCRIPT · EDITION 002',G,K)+t(64,206,50,'ADMIT TWO',A,K)+t(64,256,42,'STRANGERS.',A,B)
 +f'<g transform="rotate(-90 318 196)">'+t(318,190,16,'LEAVE AS',G,K,'middle')+t(318,212,16,'FRIENDS',G,R,'middle')+'</g>',-6)

# 07 Wristband
add('wristband','All access.','Pass guest page, Checked in','All access to good people.',
 f'<path d="M24 150 H320 l50 50 -50 50 H24 Z" fill="{R}" stroke="{K}" stroke-width="4"/><circle cx="56" cy="200" r="13" fill="{C}" stroke="{K}" stroke-width="3"/>'
 +f'<line x1="300" y1="150" x2="300" y2="250" stroke="{K}" stroke-width="2" stroke-dasharray="6 5"/>'
 +t(84,208,44,'OFFSCRIPT · 002',A,C)+t(84,234,13,'ALL ACCESS TO GOOD PEOPLE.',G,Y),-10)

# 08 Coat check tag
add('coat-check','Coat check.','Pass, before doors','Leave your small talk here.',
 f'<path d="M136 40 H264 L300 76 V360 H100 V76 Z" fill="{M}" stroke="{K}" stroke-width="4"/><circle cx="200" cy="80" r="12" fill="{C}" stroke="{K}" stroke-width="3"/>'
 f'<path d="M200 68 C190 20 250 10 260 -10" stroke="{K}" stroke-width="3" fill="none"/>'
 +t(200,128,13,'COAT CHECK',G,K,'middle')+t(200,220,92,'№12',A,K,'middle')
 +f'<line x1="124" y1="244" x2="276" y2="244" stroke="{K}" stroke-width="2" stroke-dasharray="6 5"/>'
 +t(200,284,26,'Leave your',I,K,'middle')+t(200,314,26,'small talk here.',I,R,'middle'),8)

# 09 Boarding pass
bc=''.join(f'<rect x="{308+i*5}" y="152" width="{[2,4,2,3,2,4,2][i%7]}" height="116" fill="{K}"/>' for i in range(10))
add('boarding-pass','Now boarding.','Events, Pass countdown','From usual to OffScript.',
 f'<rect x="30" y="110" width="340" height="170" fill="{C}" stroke="{K}" stroke-width="4"/><rect x="30" y="110" width="340" height="34" fill="{B}"/>'
 +t(46,133,13,'BOARDING PASS · OFFSCRIPT AIR',G,C)
 +t(46,166,11,'FROM',G,S)+t(46,214,50,'USL',A,K)+t(46,234,11,'THE USUAL',G,S)
 +f'<path d="M122 196 H170 M158 184 L172 196 L158 208" stroke="{R}" stroke-width="5" fill="none"/>'
 +t(186,166,11,'TO',G,S)+t(186,214,50,'OFS',A,R)+t(186,234,11,'OFF SCRIPT',G,S)
 +t(46,256,11,'SEAT: NEXT TO A STRANGER',G,K)+t(46,272,11,'BOARDING: NOW.',G,B)
 +f'<line x1="298" y1="146" x2="298" y2="276" stroke="{K}" stroke-width="2" stroke-dasharray="5 5"/>'+bc,-5)

# 10 Fortune slip
add('fortune','Your fortune.','Pass live, conversation starters','You will talk to someone new tonight.',
 f'<path d="M110 250 C110 160 290 160 290 250 C250 220 150 220 110 250 Z" fill="{Y}" stroke="{K}" stroke-width="4"/>'
 f'<path d="M34 136 L366 124 L368 216 L36 228 Z" fill="{C}" stroke="{K}" stroke-width="3"/>'
 +f'<g transform="rotate(-2.2 200 178)">'+t(200,164,26,'You will talk to someone',I,K,'middle')+t(200,192,26,'new tonight.',I,R,'middle')+'</g>'
 +f'<g transform="rotate(-2.2 200 178)">'+t(200,214,11,'LUCKY NUMBERS · 0 0 2',G,S,'middle')+'</g>',-4)

# 11 Matchbook
add('matchbook','Strike up.','Connection page, About','Strike up a conversation.',
 f'<rect x="96" y="60" width="200" height="280" fill="{K}"/><rect x="96" y="300" width="200" height="40" fill="{S}"/>'
 +''.join(f'<circle cx="{106+(i%20)*10}" cy="{310+(i//20)*10}" r="1.6" fill="{K}"/>' for i in range(60))
 +t(196,142,58,'STRIKE',A,C,'middle')+t(196,198,58,'UP A',A,C,'middle')+t(196,250,30,'CONVERSATION.',A,Y,'middle')
 +t(196,282,11,'OFFSCRIPT · GHANA',G,C,'middle')
 +f'<g transform="rotate(28 320 230)"><rect x="314" y="150" width="12" height="160" fill="{C}" stroke="{K}" stroke-width="3"/><ellipse cx="320" cy="146" rx="11" ry="14" fill="{R}" stroke="{K}" stroke-width="3"/><path d="M320 132 C300 110 316 92 320 70 C326 92 342 110 320 132 Z" fill="{Y}" stroke="{K}" stroke-width="3"/></g>',-3)

# 12 Cassette
add('cassette','Side B.','Off Beat, music nights','Small talk? Skip to side B.',
 f'<rect x="40" y="100" width="320" height="200" fill="{C}" stroke="{K}" stroke-width="4"/><rect x="62" y="118" width="276" height="112" fill="{B}"/>'
 f'<rect x="120" y="160" width="160" height="52" fill="{K}"/>'
 +''.join(f'<circle cx="{x}" cy="186" r="18" fill="{C}" stroke="{Y}" stroke-width="4"/><circle cx="{x}" cy="186" r="6" fill="{K}"/>' for x in (154,246))
 +t(76,148,24,'SIDE B · REAL TALK.',A,C)
 +t(76,262,22,'small talk',I,S)+f'<line x1="74" y1="255" x2="172" y2="255" stroke="{R}" stroke-width="4"/>'+t(180,262,22,'(skip)',I,R)
 +f'<polygon points="100,300 300,300 280,266 120,266" fill="none" stroke="{K}" stroke-width="3"/>'
 +''.join(f'<circle cx="{x}" cy="284" r="6" fill="{K}"/>' for x in (150,250)),5)

# 13 Walkie
add('walkie','Copy that.','Team workspace','Door to host. Over.',
 f'<rect x="120" y="20" width="16" height="80" fill="{K}"/><rect x="96" y="92" width="120" height="250" fill="{K}"/>'
 f'<rect x="112" y="110" width="88" height="40" fill="{M}"/>'+t(156,138,20,'CH 02',A,K,'middle')
 +''.join(f'<rect x="112" y="{168+i*14}" width="88" height="6" fill="{S}"/>' for i in range(6))
 +f'<rect x="84" y="150" width="12" height="54" fill="{Y}"/>'
 +f'<path d="M220 70 H372 V160 H262 L236 186 L244 160 H220 Z" fill="{Y}" stroke="{K}" stroke-width="4"/>'
 +t(296,126,32,'COPY THAT.',A,K,'middle'),-4)

# 14 Tally counter
add('clicker','Every click counts.','Team check-in, arrivals meter','Every click is a person.',
 f'<rect x="180" y="40" width="40" height="44" fill="{R}" stroke="{K}" stroke-width="4"/>'
 f'<circle cx="200" cy="200" r="118" fill="{C}" stroke="{K}" stroke-width="5"/><circle cx="200" cy="200" r="100" fill="none" stroke="{R_}" stroke-width="6"/>'
 f'<rect x="118" y="162" width="164" height="72" fill="{K}"/>'
 +''.join(f'<rect x="{126+i*52}" y="170" width="44" height="56" fill="{C}"/>' for i in range(3))
 +''.join(t(148+i*52,218,46,d,A,K,'middle') for i,d in enumerate('006'))
 +t(200,272,20,'every click is a person.',I,R,'middle')
 +f'<path d="M300 280 q50 40 30 90" stroke="{K}" stroke-width="5" fill="none"/>',0)

# 15 On air
add('on-air','On air.','Team live room','Live room. Be kind.',
 f'<rect x="52" y="130" width="296" height="124" fill="{K}"/><rect x="68" y="146" width="264" height="92" fill="{R}"/>'
 f'<rect x="76" y="154" width="248" height="10" fill="{C}" opacity=".35"/>'
 +t(200,226,72,'ON AIR',A,C,'middle')
 +f'<rect x="96" y="94" width="10" height="36" fill="{K}"/><rect x="294" y="94" width="10" height="36" fill="{K}"/>'
 +f'<rect x="118" y="276" width="164" height="36" fill="{Y}" stroke="{K}" stroke-width="3"/>'+t(200,300,13,'LIVE ROOM. BE KIND.',G,K,'middle'),-3)

# 16 Spike tape
def tape(rot,fill,label,col,lx=200):
    return (f'<g transform="rotate({rot} 200 200)"><path d="M30 176 l6 -4 -4 -6 H364 l4 6 -6 4 6 6 -4 6 4 6 -6 4 6 6 -4 6 H34 l-4 -6 4 -6 -6 -4 4 -6 -4 -6 Z" fill="{fill}" stroke="{K}" stroke-width="3"/>'
            +t(lx,212,24,label,A,col,'middle')+'</g>')
add('spike-mark','Hit your mark.','Live room, host mode','Your spot. Stand here.',
 tape(30,B,'STAGE.',C,296)+tape(-30,Y,'HIT YOUR MARK.',K,116),0)

# 17 Red string
add('red-string','Tied.','Connection page','Some threads are worth pulling.',
 f'<rect x="40" y="70" width="130" height="96" fill="{C}" stroke="{K}" stroke-width="3" transform="rotate(-6 105 118)"/>'
 +t(104,136,44,'YOU.',A,K,'middle')
 +f'<rect x="230" y="232" width="130" height="96" fill="{Y}" stroke="{K}" stroke-width="3" transform="rotate(5 295 280)"/>'
 +t(296,298,44,'THEM.',A,B,'middle')
 +f'<path d="M150 80 C150 200 190 150 210 190 C232 236 160 236 190 200 C214 170 260 230 292 246" stroke="{R}" stroke-width="5" fill="none" stroke-linecap="round"/>'
 +f'<circle cx="150" cy="78" r="12" fill="{R}" stroke="{K}" stroke-width="3"/><circle cx="294" cy="248" r="12" fill="{B}" stroke="{K}" stroke-width="3"/>'
 +t(110,300,48,'tied.',I,R,'middle'),0)

# 18 Tin cans
def can(x,fill):
    return (f'<path d="M{x} 210 h64 l-6 92 h-52 Z" fill="{fill}" stroke="{K}" stroke-width="4"/>'
            f'<ellipse cx="{x+32}" cy="210" rx="32" ry="10" fill="{C}" stroke="{K}" stroke-width="4"/>'
            f'<line x1="{x+3}" y1="236" x2="{x+61}" y2="236" stroke="{K}" stroke-width="3"/><line x1="{x+5}" y1="276" x2="{x+59}" y2="276" stroke="{K}" stroke-width="3"/>')
add('tin-cans','No signal needed.','Phones down moment','Phones down. Talk up.',
 can(34,Y)+can(302,B)+f'<path d="M66 210 C140 120 260 120 334 210" stroke="{R}" stroke-width="4" fill="none"/>'
 +t(200,104,42,'NO SIGNAL',A,K,'middle')+t(200,150,40,'needed.',I,R,'middle'),0)

# 19 Mini map
folds=''.join(f'<polygon points="{50+i*75},90 {125+i*75},{80 if i%2 else 100} {125+i*75},{330 if i%2 else 310} {50+i*75},{310 if i%2 else 330}" fill="{C if i%2 else P}" stroke="{K}" stroke-width="3"/>' for i in range(4))
add('map','Getting there.','Pass "The night" card, directions','You are here. They are there.',
 folds+''.join(f'<line x1="50" y1="{140+i*50}" x2="350" y2="{140+i*50}" stroke="{R_}" stroke-width="5"/>' for i in range(4))
 +f'<path d="M100 280 C140 250 130 180 200 200 C260 216 250 140 300 130" stroke="{K}" stroke-width="4" stroke-dasharray="8 8" fill="none"/>'
 +f'<path d="M100 282 c-18 -22 -18 -46 0 -46 c18 0 18 24 0 46 Z" fill="{R}" stroke="{K}" stroke-width="3"/>'
 +f'<path d="M300 132 c-18 -22 -18 -46 0 -46 c18 0 18 24 0 46 Z" fill="{B}" stroke="{K}" stroke-width="3"/>'
 +f'<rect x="58" y="296" width="120" height="24" fill="{K}"/>'+t(118,313,11,'YOU ARE HERE',G,C,'middle')
 +f'<rect x="250" y="58" width="100" height="24" fill="{Y}" stroke="{K}" stroke-width="2"/>'+t(300,75,11,'THEY ARE HERE',G,K,'middle'),-4)

# 20 Puzzle
pa='M0 0 H140 V50 C160 40 175 55 175 70 C175 85 160 100 140 90 V140 H0 Z'
pb='M0 0 H140 V140 H0 V90 C20 100 35 85 35 70 C35 55 20 40 0 50 Z'
add('puzzle','You fit.','Connection page, groups','Some people just fit.',
 f'<g transform="translate(44 120) rotate(-6 70 70)"><path d="{pa}" fill="{Y}" stroke="{K}" stroke-width="4"/>'+t(70,96,64,'YOU',A,K,'middle')+'</g>'
 +f'<g transform="translate(196 140) rotate(5 70 70)"><path d="{pb}" fill="{B}" stroke="{K}" stroke-width="4"/>'+t(84,96,64,'FIT.',A,C,'middle')+'</g>'
 +t(200,340,26,'some people just do.',I,R,'middle'),0)

# 21 Rubber stamp
add('rubber-stamp','Stamped.','Pass history, passport','Proof you showed up.',
 f'<ellipse cx="200" cy="330" rx="130" ry="26" fill="none" stroke="{R}" stroke-width="6" stroke-dasharray="14 8"/>'
 +t(200,340,26,'STAMPED.',A,R,'middle')
 +f'<rect x="120" y="210" width="160" height="56" fill="{R}" stroke="{K}" stroke-width="4"/><rect x="104" y="196" width="192" height="22" fill="{K}"/>'
 +f'<rect x="178" y="96" width="44" height="100" fill="{Y}" stroke="{K}" stroke-width="4"/><circle cx="200" cy="82" r="34" fill="{Y}" stroke="{K}" stroke-width="4"/>'
 +t(200,246,20,'OFFSCRIPT',A,C,'middle'),-6)
# 22 Mini passport
add('mini-passport','Got my stamp.','Pass history, About','One book. Every edition.',
 f'<rect x="110" y="60" width="190" height="270" fill="{B}" stroke="{K}" stroke-width="4"/><rect x="122" y="72" width="166" height="246" fill="none" stroke="{Y}" stroke-width="2"/>'
 f'<circle cx="205" cy="160" r="44" fill="none" stroke="{Y}" stroke-width="4"/>'+t(205,172,34,'Of',A,Y,'middle')
 +t(196,248,30,'PASSPORT',A,Y,'middle')+t(196,280,18,'beyond the usual.',I,C,'middle')
 +f'<rect x="276" y="56" width="16" height="278" fill="{R}" stroke="{K}" stroke-width="3"/>'
 +f'<g transform="rotate(14 120 300)"><ellipse cx="120" cy="300" rx="62" ry="40" fill="{C}" stroke="{R}" stroke-width="5"/>'+t(120,296,20,'ED. 002',A,R,'middle')+t(120,314,10,'ATTENDED',G,R,'middle')+'</g>',4)
# 23 Luggage tag
add('next-stop','Next stop.','Events, countdown','Next stop: the next edition.',
 f'<path d="M60 140 H300 L350 200 L300 260 H60 Z" fill="{Y}" stroke="{K}" stroke-width="4"/><circle cx="310" cy="200" r="12" fill="{C}" stroke="{K}" stroke-width="3"/>'
 +f'<path d="M322 200 C360 160 380 120 372 70" stroke="{K}" stroke-width="3" fill="none"/>'
 +t(80,176,13,'DESTINATION',G,K)+t(80,232,56,'NEXT STOP.',A,K)+t(80,252,13,'NEXT EDITION · DATE SOON',G,B),-7)
# 24 Envelope
add('invite','You are invited.','Join, list sign-up','Open when ready.',
 f'<rect x="50" y="110" width="300" height="190" fill="{C}" stroke="{K}" stroke-width="4"/><path d="M50 110 L200 220 L350 110" fill="none" stroke="{K}" stroke-width="4"/>'
 +f'<path d="M50 300 L170 200 M350 300 L230 200" stroke="{K}" stroke-width="3"/>'
 +f'<circle cx="200" cy="220" r="34" fill="{R}" stroke="{K}" stroke-width="4"/>'+t(200,232,30,'Of',A,C,'middle')
 +t(200,90,40,'YOU ARE INVITED.',A,B,'middle')+t(200,340,24,'open when ready.',I,R,'middle'),3)

FONTS=os.path.abspath('fonts')
CSS=f"""@font-face{{font-family:Anton;src:url(file://{FONTS}/Anton.ttf)}}
@font-face{{font-family:'Space Grotesk';src:url(file://{FONTS}/SpaceGrotesk.ttf);font-weight:300 700}}
@font-face{{font-family:'Instrument Serif';font-style:italic;src:url(file://{FONTS}/InstrumentSerif-Italic.ttf)}}"""

async def render():
    os.environ['PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS']='1'
    from playwright.async_api import async_playwright
    os.makedirs('svg',exist_ok=True); os.makedirs('png',exist_ok=True)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/workspace/work/chromelibs/hs.sh')
        pg=await b.new_page(device_scale_factor=2)
        await pg.set_viewport_size({'width':440,'height':440})
        for n,pr in enumerate(props,1):
            fn=f"{n:02d}-{pr['slug']}"
            open(f'svg/{fn}.svg','w').write(pr['svg'])
            open('/tmp/p.html','w').write(f"<html><head><style>{CSS}html,body{{margin:0;background:transparent}}svg{{display:block;margin:20px}}</style></head><body>{pr['svg']}</body></html>")
            await pg.goto('file:///tmp/p.html')
            await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(120)
            await pg.screenshot(path=f'png/{fn}.png',omit_background=True)
        await b.close()
    json.dump([{k:v for k,v in pr.items() if k!='svg'}|{'file':f"{n:02d}-{pr['slug']}"} for n,pr in enumerate(props,1)],open('props.json','w'),indent=1)

if __name__=='__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__))); asyncio.run(render()); print(len(props))
