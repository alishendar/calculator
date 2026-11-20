import {normalParts,localActions,toGlobal,toLocal,polygonContains} from '../sections/geometry.mjs';
import {torsionStress} from './torsion.mjs';
import {foldShear} from './folded.mjs';
import {sectionNormalRange} from './mechanics.mjs';
const pi=Math.PI;
function rrWidth(b,h,r,z){const v=Math.abs(z),H=h/2;if(v>=H)return 0;if(v<=H-r)return b;return b-2*r+2*Math.sqrt(Math.max(0,r*r-(v-(H-r))**2));}
export function stripWidth(p,axis,s){
 const v=Math.abs(s),h=axis==='Z'?p.h:p.b,b=axis==='Z'?p.b:p.h;
 if(v>=h/2)return 0;
 if(p.shape==='RECT')return b;
 if(p.shape==='CHS'){const R=p.h/2,r=R-p.t;return 2*Math.sqrt(Math.max(0,R*R-v*v))-(v<r?2*Math.sqrt(r*r-v*v):0);}
 if(p.shape==='RHS')return rrWidth(b,h,p.r,s)-rrWidth(b-2*p.t,h-2*p.t,p.ri,s);
 if(axis==='Z'){
  const z0=p.h/2-p.tf-p.r;
  if(v>=p.h/2-p.tf)return p.b;
  if(v<=z0)return p.tw;
  return p.tw+2*(p.r-Math.sqrt(Math.max(0,p.r*p.r-(v-z0)**2)));
 }
 const y0=p.tw/2;
 if(v<=y0)return p.h;
 if(v>=y0+p.r)return 2*p.tf;
 return 2*(p.tf+p.r-Math.sqrt(Math.max(0,p.r*p.r-(v-y0-p.r)**2)));
}
function inRR(b,h,r,y,z){const Y=Math.abs(y),Z=Math.abs(z);if(Y>b/2||Z>h/2)return false;return Y<=b/2-r||Z<=h/2-r||(Y-b/2+r)**2+(Z-h/2+r)**2<=r*r+1e-9;}
export function contains(p,y,z){
 if(p.shape==='FOLD')return polygonContains(p.boundary,y,z);
 if(p.shape==='RECT')return Math.abs(y)<=p.b/2&&Math.abs(z)<=p.h/2;
 if(p.shape==='CHS'){const d=y*y+z*z;return d<=(p.h/2)**2+1e-8&&d>=(p.h/2-p.t)**2-1e-8;}
 if(p.shape==='RHS')return inRR(p.b,p.h,p.r,y,z)&&!inRR(p.b-2*p.t,p.h-2*p.t,p.ri,y,z);
 const Y=Math.abs(y),Z=Math.abs(z);if(Y>p.b/2||Z>p.h/2)return false;
 if(Y<=p.tw/2||Z>=p.h/2-p.tf)return true;
 const z0=p.h/2-p.tf-p.r;
 return Y<=p.tw/2+p.r&&Z>=z0&&(Y-p.tw/2-p.r)**2+(Z-z0)**2>=p.r*p.r-1e-8;
}
function shearProfile(p,axis,n=1600){
 const H=(axis==='Z'?p.h:p.b)/2,d=H/n,w=Array.from({length:n+1},(_,i)=>stripWidth(p,axis,Math.min(H-1e-8,i*d))),Q=Array(n+1).fill(0);
 let inertia=0,area=0;
 for(let i=n-1;i>=0;i--){const a=i*d,b=(i+1)*d;Q[i]=Q[i+1]+(a*w[i]+b*w[i+1])*d/2;area+=(w[i]+w[i+1])*d;inertia+=(a*a*w[i]+b*b*w[i+1])*d;}
 return {inertia,area,Q,w,H,d,n,value(s){const v=Math.abs(s);if(v>=H)return 0;const i=Math.min(n-1,Math.floor(v/d)),u=v/d-i,q=Q[i]*(1-u)+Q[i+1]*u,width=stripWidth(p,axis,v);return width>1e-12?q/(inertia*width):0;}};
}
export function createStressKit(p){
 const folded=p.shape==='FOLD',flow=folded?foldShear(p):null,Y=folded?{area:p.A*100,inertia:p.Iz*1e4}:shearProfile(p,'Y'),Z=folded?{area:p.A*100,inertia:p.Iy*1e4}:shearProfile(p,'Z');
 function stress(f,y,z){
  const l=localActions(f),v=normalParts(p,l,y,z),sy=folded?flow.stress(l.Vy,0,y,z):{Y:l.Vy*1000*Y.value(y),Z:0},sz=folded?flow.stress(0,l.Vz,y,z):{Y:0,Z:l.Vz*1000*Z.value(z)},tt=torsionStress(p,l.T||0,y,z),sigma=v.N+v.My+v.Mz,shearY=sy.Y+sz.Y+tt.Y,shearZ=sy.Z+sz.Z+tt.Z;
  return {...v,Vy:sy.Y,Vz:sz.Z,T:Math.sign(l.T||0)*Math.hypot(tt.Y,tt.Z),tauTy:tt.Y,tauTz:tt.Z,shearY,shearZ,VyVector:sy,VzVector:sz,TVector:tt,sigma,vm:Math.sqrt(sigma*sigma+3*(shearY*shearY+shearZ*shearZ))};
 }
 const sample=[],ny=90,nz=90,y0=p.yMin??-p.b/2,z0=p.zMin??-p.h/2;
 for(let i=0;i<=ny;i++)for(let j=0;j<=nz;j++){const y=y0+p.b*i/ny,z=z0+p.h*j/nz;if(contains(p,y,z))sample.push([y,z]);}
 for(const loop of sectionLoops(p))for(const v of loop)sample.push(v);
 if(folded)for(const v of p.midline)sample.push(v);
 let cachedKey,cachedPeaks;
 function peaks(f){const key=[f.N,f.My,f.Mz,f.Vy,f.Vz,f.T,f.roll].join(',');if(key===cachedKey)return cachedPeaks;const q={N:0,My:0,Mz:0,Vy:0,Vz:0,T:0,sigma:sectionNormalRange(p,f).abs,vm:0};for(const [y,z]of sample){const v=stress(f,y,z);for(const k of ['N','My','Mz','T','vm'])q[k]=Math.max(q[k],Math.abs(v[k]));q.Vy=Math.max(q.Vy,Math.hypot(v.VyVector.Y,v.VyVector.Z));q.Vz=Math.max(q.Vz,Math.hypot(v.VzVector.Y,v.VzVector.Z));}cachedKey=key;cachedPeaks=q;return q;}
 let criticalKey,criticalValue;
 function criticalPoint(f,criterion='sigmaAbs'){
  const key=[criterion,f.N,f.My,f.Mz,f.Vy,f.Vz,f.T,f.roll].join(',');if(key===criticalKey)return criticalValue;
  const normal=['sigmaAbs','compression','tension'].includes(criterion),candidates=normal?sectionLoops(p).flat():[...sample];
  if(normal&&['CHS','RHS'].includes(p.shape)){
   const l=localActions(f),parts=(y,z)=>{const a=normalParts(p,l,y,z);return a.N+a.My+a.Mz;},base=parts(0,0),gy=parts(1,0)-base,gz=parts(0,1)-base,g=Math.hypot(gy,gz);
   if(g>0)for(const sign of [-1,1])candidates.push(p.shape==='CHS'?[sign*p.h/2*gy/g,sign*p.h/2*gz/g]:[sign*(Math.sign(gy)*(p.b/2-p.r)+p.r*gy/g),sign*(Math.sign(gz)*(p.h/2-p.r)+p.r*gz/g)]);
  }
  let best=null;for(const [y,z]of candidates){if(!contains(p,y,z))continue;const v=stress(f,y,z),value=criterion==='vm'?v.vm:criterion==='shear'?Math.hypot(v.shearY,v.shearZ):v.sigma,score=criterion==='compression'?-value:criterion==='tension'?value:Math.abs(value);if(!best||score>best.score+1e-12)best={y,z,value,score,criterion,active:criterion==='compression'?value<0:criterion==='tension'?value>0:score>0,approximate:!normal};}
  criticalKey=key;criticalValue=best;return best;
 }
 return {stress,peaks,criticalPoint,Y,Z};
}
function rrLoop(b,h,r){
 const points=[];for(const [cy,cz,a]of [[b/2-r,-h/2+r,-pi/2],[b/2-r,h/2-r,0],[-b/2+r,h/2-r,pi/2],[-b/2+r,-h/2+r,pi]])for(let i=0;i<=14;i++)points.push([cy+r*Math.cos(a+i*pi/28),cz+r*Math.sin(a+i*pi/28)]);return points;
}
export function sectionLoops(p){
 if(p.shape==='PROJECT')return p.loops??[];
 if(p.shape==='FOLD')return [p.boundary];
 if(p.shape==='RECT'){const c=[[-p.b/2,-p.h/2],[p.b/2,-p.h/2],[p.b/2,p.h/2],[-p.b/2,p.h/2]];return [c.flatMap((v,i)=>Array.from({length:8},(_,j)=>[v[0]+(c[(i+1)%4][0]-v[0])*j/8,v[1]+(c[(i+1)%4][1]-v[1])*j/8]))];}
 if(p.shape==='CHS')return [p.h/2,p.h/2-p.t].map(r=>Array.from({length:128},(_,i)=>[r*Math.cos(i*2*pi/128),r*Math.sin(i*2*pi/128)]));
 if(p.shape==='RHS')return [rrLoop(p.b,p.h,p.r),rrLoop(p.b-2*p.t,p.h-2*p.t,p.ri)];
 const B=p.b/2,H=p.h/2,w=p.tw/2,t=p.tf,r=p.r,points=[[-B,-H],[B,-H],[B,-H+t],[w+r,-H+t]];
 const arc=(cy,cz,a,b)=>{for(let i=1;i<=12;i++)points.push([cy+r*Math.cos(a+(b-a)*i/12),cz+r*Math.sin(a+(b-a)*i/12)]);};
 arc(w+r,-H+t+r,-pi/2,-pi);points.push([w,H-t-r]);arc(w+r,H-t-r,pi,pi/2);points.push([B,H-t],[B,H],[-B,H],[-B,H-t],[-w-r,H-t]);arc(-w-r,H-t-r,pi/2,0);points.push([-w,-H+t+r]);arc(-w-r,-H+t+r,0,-pi/2);points.push([-B,-H+t]);return [points];
}
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*Math.max(0,Math.min(1,t))));
export function stressColor(value,peak,vm=false){
 const t=peak>1e-12?Math.min(1,Math.abs(value)/peak):0;
 const c=vm?mix([244,246,242],[218,82,45],t):(value<0?mix([242,245,246],[34,98,187],t):mix([246,243,240],[202,51,51],t));return `rgb(${c.join(',')})`;
}
// Fixed axonometric stress diagram: each ordinate is displaced in the direction
// of its stress component. Normal stress is plotted along X, as in the reference.
export function drawSection(canvas,p,f,kit,kind='sigma',camera=null,selected=null){
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const width=canvas.width,height=canvas.height,loops=sectionLoops(p),peaks=kit.peaks(f),peak=peaks[kind],H=Math.max(p.b,p.h),amplitude=H*.9;
 const normal=!['Vy','Vz','T'].includes(kind),get=(y,z)=>kit.stress(f,y,z)[kind];
 const viewSign=f.viewFrom==='end'?-1:1;
 const raw=(x,y,z)=>{const [Y,Z]=toGlobal(y,z,f.roll);return [.88*x-.72*viewSign*Y,-.38*viewSign*x-.36*Y-.88*Z];};
 const displaced=(y,z)=>{const d=peak>1e-12?amplitude/peak:0;if(!normal){const v=kit.stress(f,y,z)[kind+'Vector'];return [0,y+d*v.Y,z+d*v.Z];}return [d*get(y,z),y,z];};
 const axes=[[H*.95,0,0],[0,...toLocal(H*.7,0,f.roll)],[0,...toLocal(0,H*.7,f.roll)]];
 const bounds=[...loops.flatMap(loop=>loop.flatMap(([y,z])=>[raw(0,y,z),raw(...displaced(y,z))])),...axes.map(v=>raw(...v)),raw(0,0,0)];
 const xmin=Math.min(...bounds.map(v=>v[0])),xmax=Math.max(...bounds.map(v=>v[0])),ymin=Math.min(...bounds.map(v=>v[1])),ymax=Math.max(...bounds.map(v=>v[1]));
 const scale=Math.min((width-66)/(xmax-xmin),(height-68)/(ymax-ymin)),ox=(width-(xmin+xmax)*scale)/2,oy=(height-14-(ymin+ymax)*scale)/2;
 const project=(x,y,z)=>{const [u,v]=raw(x,y,z);return [ox+u*scale,oy+v*scale];};
 ctx.clearRect(0,0,width,height);ctx.fillStyle='#fbfcfc';ctx.fillRect(0,0,width,height);
 const path=points=>{ctx.beginPath();points.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath();};
 const arrow=(a,b,color,label='')=>{const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<2)return;ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();const t=Math.atan2(b[1]-a[1],b[0]-a[0]),d=Math.min(6,length*.35);path([b,[b[0]-d*Math.cos(t-.42),b[1]-d*Math.sin(t-.42)],[b[0]-d*Math.cos(t+.42),b[1]-d*Math.sin(t+.42)]]);ctx.fill();if(label){ctx.font='italic 12px sans-serif';ctx.fillText(label,b[0]+5,b[1]+3);}};
 // The real profile in the undeformed cut plane; tube voids remain empty.
 ctx.beginPath();for(const loop of loops){loop.forEach(([y,z],i)=>i?ctx.lineTo(...project(0,y,z)):ctx.moveTo(...project(0,y,z)));ctx.closePath();}ctx.fillStyle='#e7edef';ctx.fill('evenodd');
 // Ribbons joining the cut to its stress ordinates. Split normal-stress sign
 // changes exactly, so no red surface crosses into compression.
 const segments=[];
 for(const loop of loops)for(let i=0;i<loop.length;i++){
  const a=loop[i],b=loop[(i+1)%loop.length],va=get(...a),vb=get(...b),parts=[a];
  if(normal&&kind!=='vm'&&va*vb<0){const t=va/(va-vb);parts.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}parts.push(b);
  for(let j=0;j<parts.length-1;j++){const c=parts[j],d=parts[j+1];segments.push({c,d,value:get((c[0]+d[0])/2,(c[1]+d[1])/2),order:(c[1]+d[1])/2});}
 }
 segments.sort((a,b)=>a.order-b.order);
 for(const {c,d,value} of segments){path([project(0,...c),project(...displaced(...c)),project(...displaced(...d)),project(0,...d)]);ctx.globalAlpha=.25;ctx.fillStyle=stressColor(value,peak,kind==='vm');ctx.fill();ctx.globalAlpha=1;}
 // The ordinate curve/surface edge; base section is always outlined in black.
 for(const {c,d,value} of segments){ctx.beginPath();ctx.moveTo(...project(...displaced(...c)));ctx.lineTo(...project(...displaced(...d)));ctx.strokeStyle=stressColor(value,peak,kind==='vm');ctx.lineWidth=1.5;ctx.stroke();}
 for(const loop of loops){path(loop.map(([y,z])=>project(0,y,z)));ctx.strokeStyle='#223b47';ctx.lineWidth=1.4;ctx.stroke();}
 const probes=[];
 for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){const y=(p.yMin??-p.b/2)+p.b*i/6,z=(p.zMin??-p.h/2)+p.h*j/6;if(contains(p,y,z))probes.push([y,z]);}
 for(const loop of loops)for(let i=0;i<loop.length;i+=Math.max(1,Math.floor(loop.length/12)))probes.push(loop[i]);
 const skip=Math.max(1,Math.ceil(probes.length/36));for(let i=0;i<probes.length;i+=skip){const [y,z]=probes[i],v=get(y,z),a=project(0,y,z),b=project(...displaced(y,z));const color=kind==='vm'?'#bc582d':v<0?'#2262bb':'#ca3333';if(normal&&v<0)arrow(b,a,color);else arrow(a,b,color);}
 // Neutral line in the physical cut, clipped to actual material.
 if(['My','Mz','sigma'].includes(kind)){
  const base=kit.stress(f,0,0)[kind],gy=kit.stress(f,1,0)[kind]-base,gz=kit.stress(f,0,1)[kind]-base,n=base,den=gy*gy+gz*gz;
  if(den>1e-20){ctx.save();ctx.beginPath();for(const loop of loops){loop.forEach(([y,z],i)=>i?ctx.lineTo(...project(0,y,z)):ctx.moveTo(...project(0,y,z)));ctx.closePath();}ctx.clip('evenodd');const y0=-n*gy/den,z0=-n*gz/den,d=H*2/Math.sqrt(den);ctx.beginPath();ctx.moveTo(...project(0,y0+gz*d,z0-gy*d));ctx.lineTo(...project(0,y0-gz*d,z0+gy*d));ctx.strokeStyle='#385661';ctx.setLineDash([4,3]);ctx.stroke();ctx.restore();}
 }
 const origin=project(0,0,0);ctx.setLineDash([3,4]);for(const a of axes){ctx.beginPath();ctx.moveTo(...origin);ctx.lineTo(...project(...a));ctx.strokeStyle='#657d87';ctx.lineWidth=.8;ctx.stroke();}ctx.setLineDash([]);
 axes.forEach((v,i)=>{const tip=project(...v),a=[origin[0]+.8*(tip[0]-origin[0]),origin[1]+.8*(tip[1]-origin[1])];arrow(a,tip,'#536e7a',['X','Y','Z'][i]);});
 if(selected&&contains(p,selected.y,selected.z)){const a=project(0,selected.y,selected.z);ctx.beginPath();ctx.arc(...a,4,0,2*pi);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#172f3c';ctx.stroke();}
 ctx.font='10px sans-serif';ctx.fillStyle='#68808a';ctx.fillText(kind==='vm'?'Ordonnées de σVM (scalaire positif)':normal?'Flèches longitudinales ∝ σx':'Flèches transversales ∝ τ',14,height-12);
 return {project,peak,unproject(u,v){const U=(u-ox)/scale,V=(v-oy)/scale,y=-U/(.72*viewSign),z=-(V+.36*y)/.88;const [localY,localZ]=toLocal(y,z,f.roll);return {y:localY,z:localZ};}};
}
