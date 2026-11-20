import {restraintSymbol,locksFromBeam} from '../restraint-symbol.mjs';
import{sectionLoops}from'./section.mjs';
import{toGlobal}from'../sections/geometry.mjs';
const fmt=n=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2}).format(n),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function beamPoint(x,L){return [130+740*x/L,185+265*x/L];}
export function projectedVector(X,Y,Z){return [.92*X+.74*Y,(265/740)*.92*X-.44*Y-Z];}
export function spatialAbscissa(e,rect,L){const px=(e.clientX-rect.left)/rect.width*1000,py=(e.clientY-rect.top)/rect.height*560;return Math.max(0,Math.min(L,((px-130)*740+(py-185)*265)/(740**2+265**2)*L));}
export function spatialMarkup(s,r,x,view=r.loadLevel){
 const P=a=>beamPoint(a,s.L),line=(a,b,color,width=2,extra='')=>`<path d="M${a}L${b}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`,arrow=(a,b,color)=>line(a,b,color,2,`marker-end="url(#spatial-${color==='#c85b42'?'load':color==='#087e80'?'support':'axis'})"`),text=(a,b,v,color='#43606c')=>`<text x="${a}" y="${b}" fill="${color}" font-size="12">${esc(v)}</text>`;
 const defs=`<defs>${[['load','#c85b42'],['support','#087e80'],['axis','#43606c']].map(([id,c])=>`<marker id="spatial-${id}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="${c}"/></marker>`).join('')}</defs>`;
 let out=defs+line(P(0),P(s.L),'#203845',5);
 // Draw each distributed vector in the same global axes; intensities remain kN/m along X.
 for(const [qi,q] of r.qs.entries()){const v=projectedVector(q.X,q.Y,q.Z),len=Math.hypot(...v);if(len<1e-12)continue;const d=v.map(v=>v/len*(80+qi%3*12)),tail=a=>P(a).map((v,i)=>v-d[i]),n=Math.max(2,Math.ceil((q.b-q.a)/s.L*10));out+=line(tail(q.a),tail(q.b),'#c85b42',1.2);for(let i=0;i<=n;i++)out+=arrow(tail(q.a+(q.b-q.a)*i/n),P(q.a+(q.b-q.a)*i/n),'#c85b42');const [u,w]=tail(q.a);out+=text(u+5,w-10,q.label,'#a44d38');}
 for(const [pi,p] of [...r.pts,...(r.axialValue?[{a:s.xC,X:r.axialValue,Y:0,Z:0,label:'Fx'}]:[])].entries()){const v=projectedVector(p.X,p.Y,p.Z),len=Math.hypot(...v);if(len<1e-12)continue;const head=P(p.a),tail=head.map((v,i)=>v-[...projectedVector(p.X,p.Y,p.Z)][i]/len*90);out+=arrow(tail,head,'#c85b42')+text(Math.max(25,Math.min(945,tail[0]+5)),Math.max(82,Math.min(525,tail[1]-7-(pi%4)*15)),p.label,'#a44d38');}
 for(const v of r.reactions){
  const [a,b]=P(v.a);
  out+=restraintSymbol(a,b,locksFromBeam(v.restraints),{scale:1.8,label:v.label})+text(a+23,b+35,`${v.label} · ${fmt(v.a)} m`,'#2c7039');
 }
 for(const t of (r.torques??[]).filter(t=>t.m)){const [a,b]=P(t.a);out+=`<path d="M${a-18} ${b-8}a20 16 0 1 ${t.m>=0?1:0} 26 16" fill="none" stroke="#b26d92" stroke-width="2"/>`+text(a+20,b+16,`T=${fmt(t.m)} kNm`,'#965778');}
 for(const t of (r.torqueQs??[]).filter(t=>t.m)){const [a,b]=P((t.a+t.b)/2);out+=text(a+12,b+65,`mT=${fmt(t.m)} kNm/m · [${fmt(t.a)} ; ${fmt(t.b)}]`,'#965778');}
 const dimensionPoint=(a,offset)=>{const [px,py]=P(a);return [px,py+offset];};
 const stations=[
  ...r.pts.filter(p=>p.X||p.Y||p.Z).map(p=>[p.a,p.label]),
  ...r.qs.filter(q=>q.X||q.Y||q.Z).flatMap(q=>[[q.a,q.label+' début'],[q.b,q.label+' fin']]),
  ...(r.axialValue?[[s.xC,'Fx']]:[]),
  ...(r.torques??[]).flatMap((t,i)=>t.m?[[t.a,'T'+(i+1)]]:[]),
  ...(r.torqueQs??[]).flatMap((t,i)=>t.m?[[t.a,'mT'+(i+1)+' début'],[t.b,'mT'+(i+1)+' fin']]:[])
 ];
 const offsets=new Map();
 for(const [a,label] of stations){
  if(!offsets.has(a))offsets.set(a,[]);
  offsets.get(a).push(label);
 }
 const dim='#647982';
 out+=line(dimensionPoint(0,64),dimensionPoint(s.L,64),dim,1);
 for(const a of [0,s.L])out+=line(dimensionPoint(a,54),dimensionPoint(a,73),dim,1);
 const [dx,dy]=dimensionPoint(s.L/2,64);
 out+=text(dx,dy+20,'L = '+fmt(s.L)+' m',dim);
 for(const [a,labels] of offsets){
  const [px,py]=dimensionPoint(a,36);
  out+=line(dimensionPoint(a,25),dimensionPoint(a,46),dim,1)+
   '<circle cx="'+px+'" cy="'+py+'" r="2.5" fill="'+dim+'"><title>'+esc(labels.join(', '))+' · x = '+fmt(a)+' m</title></circle>'+
   text(px+4,py-6,fmt(a)+' m',dim);
 }
 const p=s.section,loops=sectionLoops(p),points=loops.flat(),size=Math.max(...points.map(v=>Math.hypot(...v)),1),scale=66/size,[cx,cy]=P(x),cut=(y,z)=>{const [Y,Z]=toGlobal(y,z,s.roll);const [a,b]=projectedVector(0,Y,Z);return [cx+a*scale,cy+b*scale];},path=loops.map(loop=>loop.map(([y,z],i)=>`${i?'L':'M'}${cut(y,z)}`).join(' ')+'Z').join(' ');
 out+=`<path d="${path}" fill="#cfebe5" fill-opacity=".88" fill-rule="evenodd" stroke="#087e80" stroke-width="2"/>`;
 const axis=(X,Y,Z,label,color='#43606c')=>{const [a,b]=projectedVector(X,Y,Z),end=[cx+a,cy+b];return arrow([cx,cy],end,color)+text(end[0]+5,end[1]-5,label,color);};
 out+=axis(76,0,0,'X')+axis(0,85,0,'Y')+axis(0,0,90,'Z');
 if(Math.abs(s.roll??0)>1e-8){for(const [y,z,label]of [[size*.8,0,'yₛ'],[0,size*.8,'zₛ']]){const end=cut(y,z);out+=line([cx,cy],end,'#087e80',1.5,'stroke-dasharray="4 3"')+text(end[0]+5,end[1]+12,label,'#087e80');}}
 out+=`<circle cx="${cx}" cy="${cy}" r="3" fill="#203845"/>`+text(cx-65,cy+100,`Coupe x=${fmt(x)} m · θ=${fmt(s.roll??0)}°`)+text(25,28,view==='géométrie'?'Géométrie et appuis · coupe agrandie':(view==='caractéristique'?'Actions caractéristiques':'Actions '+view)+' · coupe agrandie')+text(25,53,'X longitudinal · Y transversal · Z vertical');
 return `<title>Modèle spatial, coupe analysée à x=${fmt(x)} m, rotation ${fmt(s.roll??0)} degrés.</title>${out}`;
}
export function renderSpatial(el,s,r,x,view){el.setAttribute('viewBox','0 0 1000 560');el.innerHTML=spatialMarkup(s,r,x,view);}

export function spatialLoadLegend(s,r){
 const vector=(load,unit)=>'<span><b>'+esc(load.label)+'</b> · x '+fmt(load.a)+(Number.isFinite(load.b)?' à '+fmt(load.b):'')+' m · X '+fmt(load.X)+' · Y '+fmt(load.Y)+' · Z '+fmt(load.Z)+' '+unit+'</span>';
 return [
  ...r.pts.filter(p=>p.X||p.Y||p.Z).map(p=>vector(p,'kN')),
  ...r.qs.filter(q=>q.X||q.Y||q.Z).map(q=>vector(q,'kN/m')),
  ...(r.axialValue?[vector({label:'Fx',a:s.xC,X:r.axialValue,Y:0,Z:0},'kN')]:[]),
  ...(r.torques??[]).flatMap((t,i)=>t.m?['<span><b>T'+(i+1)+'</b> · x '+fmt(t.a)+' m · '+fmt(t.m)+' kN·m</span>']:[]),
  ...(r.torqueQs??[]).flatMap((t,i)=>t.m?['<span><b>mT'+(i+1)+'</b> · x '+fmt(t.a)+' à '+fmt(t.b)+' m · '+fmt(t.m)+' kN·m/m</span>']:[])
 ].join('');
}
