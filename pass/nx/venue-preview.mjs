// Los Barbados Lounge, Mango Road, Kumasi. Photo reference (not reproduced):
// https://pbs.twimg.com/media/GPPkc9tawAAUg32.jpg and
// https://viewghana.com/place/los-barbados-lounge/
// All geometry is original and approximate. Preview never reads names or changes seats.
export function mountVenuePreview(canvas,{rows,perRow}){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas is unavailable');
 const faces=[],lights=[],labels=[];
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const face=(pts,fill,edge='')=>faces.push({pts,fill,edge,c:pts.reduce((v,p)=>v.map((x,i)=>x+p[i]/pts.length),[0,0,0])});
 const box=(x,y,z,w,h,d,p)=>{const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,o=y+h;const f=Array.isArray(p)?p:[p,p,p];
  face([[a,o,c],[a,o,e],[b,o,e],[b,o,c]],f[0]);face([[a,y,c],[a,o,c],[b,o,c],[b,y,c]],f[1]);face([[b,y,e],[b,o,e],[a,o,e],[a,y,e]],f[1]);face([[a,y,e],[a,o,e],[a,o,c],[a,y,c]],f[2]);face([[b,y,c],[b,o,c],[b,o,e],[b,y,e]],f[2])};
 const wood=['#8d5b3a','#624027','#422c22'],darkWood=['#63442e','#4c3024','#302118'],stone=['#8a7b66','#5b5245','#464039'],black=['#433c33','#282525','#1c1d23'];
 const plant=(x,z,s)=>{box(x,0,z,.98*s,.5*s,.78*s,stone);for(let i=0;i<13;i++){const a=i*2.39996,v=(.13+.25*(i%5)/4)*s,r=(.1+i%4*.07)*s,dx=Math.cos(a),dz=Math.sin(a),y=.51*s;
  face([[x,y,z],[x+v*dx-r*dz,y+(.46+.06*(i%3))*s,z+v*dz+r*dx],[x+(v+r)*dx,y+(.61+.08*(i%4))*s,z+(v+r)*dz],[x+v*dx+r*dz,y+.43*s,z+v*dz-r*dx]],['#71814c','#405c43','#405542','#84915a','#536b48'][i%5])}};
 // Large dark paving + lighter courtyard strips: intentional photo-inspired, not measurements.
 const tiles=['#4c4e50','#505050','#55524b','#535354','#5e5a52','#494a49'];
 for(let i=-9;i<9;i++)for(let j=-9;j<11;j++){const x=i*.96,z=j*.92;face([[x,0,z],[x,0,z+.9],[x+.94,0,z+.9],[x+.94,0,z]],tiles[((i*37+j*13)%6+6)%6],'#373838')}
 box(0,0,-8.05,17,.58,.34,stone);
 for(const side of [-1,1]){
  const x=side*6.6;
  box(x,.01,.0,3.12,.24,12.9,darkWood);box(x-side*1.54,.18,0,.03,.025,12.4,['#ffd19b','#df9555','#a56036']);
  for(let j=-7;j<=7;j++){const z=j*.86;box(x,.252,z,2.96,.014,.82,wood)}
  for(const z of [-5.86,0,5.86])for(const off of [-1.35,1.35])box(x+off,.25,z,.135,3.64,.15,wood);
  for(const off of [-1.45,1.45])box(x+off,3.76,0,.15,.19,12.15,wood);
  for(let j=-11;j<=11;j++){const z=j*.52;box(x,3.88,z,3.12,.115,.106,wood)}
  for(const z of [-5.0,-1.8,1.8,5.0]){box(x,.26,z,.93,.49,1.55,darkWood);box(x,.72,z,1.05,.10,1.68,['#ad875c','#7b563b','#513724']);plant(x-side*1.18,z+(.87*Math.sign(z)),.86)}
  box(side*8.25,0,0,.25,1.04,13.3,stone);
  for(let j=0;j<9;j++){const z=-5.54+j*1.4;lights.push({p:[x-side*.8,3.58-(j%3)*.09,z],size:.045});}
 }
 for(let k=0;k<3;k++){const z=-5.4+k*4.3;const wire=[];
  for(let i=0;i<17;i++){const t=i/16,x=-6.6+t*13.2,y=3.57-1.3*t*(1-t);wire.push([x,y,z]);if(i%2===1)lights.push({p:[x,y-.095,z],size:.061})}
  for(let i=1;i<wire.length;i++)face([wire[i-1],wire[i],[wire[i][0],wire[i][1]-.014,z],[wire[i-1][0],wire[i-1][1]-.014,z]],'#262329');
 }
 // The central stage, and chair count/labels, are Offscript’s illustrative event layout.
 box(0,.02,-6.75,7.55,.37,1.65,black);box(0,.36,-7.4,7.55,1.88,.11,['#44352f','#44352f','#372927']);
 labels.push({p:[0,1.58,-7.31],text:'LOS BARBADOS',sign:true});
 rows=clamp(Number.isInteger(rows)?rows:6,1,50);perRow=clamp(Number.isInteger(perRow)?perRow:8,1,20);
 const count=Math.min(rows,Math.floor(200/perRow)),stepX=Math.min(1.04,9.15/(perRow+1)),stepZ=Math.min(1.35,10.25/count),factor=Math.min(1,stepX/.88,stepZ/.9);
 for(let r=0;r<count;r++){const z=-4.9+(r+.5)*stepZ;for(let c=0;c<perRow;c++){const x=(c-(perRow-1)/2)*stepX;
  box(x,.27*factor,z,.47*factor,.12*factor,.49*factor,black);
  box(x,.34*factor,z+.21*factor,.47*factor,.36*factor,.095*factor,black);
  for(const k of [-1,1])box(x+k*.17*factor,0,z,.03*factor,.30*factor,.41*factor,['#8c6a44','#685137','#45382c']);
  if(c===0)labels.push({p:[x-.52*factor,.23*factor,z],text:'R'+(r+1)});
 }}
 let angle=.55,elevation=.64,distance=22,animation=0,pointer=null;
 const pos=([a,b,c],[x,y,z])=>a*x+b*y+c*z;
 function queue(){if(!animation)animation=requestAnimationFrame(paint)}
 function paint(){animation=0;const w0=canvas.clientWidth,h0=canvas.clientHeight;if(!w0||!h0)return;
  const ratio=Math.min(devicePixelRatio||1,1.65),w=Math.round(w0*ratio),h=Math.round(h0*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  let sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#172135');sky.addColorStop(.57,'#303851');sky.addColorStop(1,'#776258');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const ct=Math.cos(angle),st=Math.sin(angle),ce=Math.cos(elevation),se=Math.sin(elevation),target=[0,1.03,.1],cam=[st*ce*distance,target[1]+se*distance,target[2]+ct*ce*distance];
  const right=[ct,0,-st],up=[-st*se,ce,-ct*se],forward=[-st*ce,-se,-ct*ce],f=Math.min(w*.92,h*1.39);
  const dz=p=>pos(forward,p.map((n,i)=>n-cam[i]));
  const project=p=>{const q=p.map((n,i)=>n-cam[i]),z=pos(forward,q);return z<.45?null:[w/2+f*pos(right,q)/z,h*.52-f*pos(up,q)/z,z]};
  const order=faces.map(o=>[dz(o.c),o]).sort((a,b)=>b[0]-a[0]);
  for(const [,o] of order){const points=o.pts.map(project);if(points.some(p=>!p))continue;
   ctx.beginPath();ctx.moveTo(...points[0].slice(0,2));for(const p of points.slice(1))ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=o.fill;ctx.fill();
   if(o.edge){ctx.strokeStyle=o.edge;ctx.lineWidth=.65*ratio;ctx.stroke()}
  }
  for(const l of lights){const v=project(l.p);if(!v)continue;const [x,y]=v,r=clamp(f*l.size/v[2],1.3*ratio,6*ratio);const g=ctx.createRadialGradient(x,y,0,x,y,r*6);g.addColorStop(0,'#ffe9b8da');g.addColorStop(.43,'#ffb66336');g.addColorStop(1,'#ff9b4400');ctx.fillStyle=g;ctx.fillRect(x-r*6,y-r*6,r*12,r*12);
   ctx.beginPath();ctx.arc(x,y,r*.54,0,Math.PI*2);ctx.fillStyle='#fff0c9';ctx.fill()}
  for(const l of labels){const v=project(l.p);if(!v||l.sign&&Math.cos(angle)<.46||!l.sign&&w0<440&&Number(l.text.slice(1))%2===0)continue;
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+(l.sign?clamp(f*.25/v[2],9*ratio,26*ratio):9*ratio)+'px system-ui';ctx.fillStyle=l.sign?'#fff0c8':'#d9dce8';ctx.shadowColor=l.sign?'#e49e55':'#111';ctx.shadowBlur=l.sign?10*ratio:3*ratio;ctx.fillText(l.text,v[0],v[1]);ctx.shadowBlur=0}
 }
 const view=(mode)=>{if(mode==='eye'){angle=.08;elevation=.06;distance=14.5}else{angle=.55;elevation=.64;distance=22}queue()};
 const turn=(n)=>{angle+=n;queue()};const zoom=(n)=>{distance=clamp(distance+n,14,35);queue()};
 const down=e=>{if(!e.isPrimary||e.button!==0)return;pointer={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture?.(e.pointerId)};
 const move=e=>{if(pointer?.id!==e.pointerId)return;turn((pointer.x-e.clientX)*.009);elevation=clamp(elevation+(e.clientY-pointer.y)*.008,.11,1.13);pointer.x=e.clientX;pointer.y=e.clientY;queue()};
 const end=e=>{if(pointer?.id===e.pointerId)pointer=null};canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointercancel',end);canvas.addEventListener('pointerup',end);
 const observer=new ResizeObserver(queue);observer.observe(canvas);queue();
 return {view,turn,zoom,dispose(){observer.disconnect();cancelAnimationFrame(animation);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',end);canvas.removeEventListener('pointercancel',end)}};
}
