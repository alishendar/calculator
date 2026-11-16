import{sectionLoops}from'./section.mjs';
import{toGlobal}from'./geometry.mjs';
const fmt=n=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2}).format(n),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function beamPoint(x,L){return [130+740*x/L,185+265*x/L];}
export function projectedVector(X,Y,Z){return [.92*X+.74*Y,(265/740)*.92*X-.44*Y-Z];}
export function spatialAbscissa(e,rect,L){const px=(e.clientX-rect.left)/rect.width*1000,py=(e.clientY-rect.top)/rect.height*560;return Math.max(0,Math.min(L,((px-130)*740+(py-185)*265)/(740**2+265**2)*L));}
export function spatialMarkup(s,r,x){
 const P=a=>beamPoint(a,s.L),line=(a,b,color,width=2,extra='')=>`<path d="M${a}L${b}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`,arrow=(a,b,color)=>line(a,b,color,2,`marker-end="url(#spatial-${color==='#c85b42'?'load':color==='#087e80'?'support':'axis'})"`),text=(a,b,v,color='#43606c')=>`<text x="${a}" y="${b}" fill="${color}" font-size="12">${esc(v)}</text>`;
 const defs=`<defs>${[['load','#c85b42'],['support','#087e80'],['axis','#43606c']].map(([id,c])=>`<marker id="spatial-${id}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="${c}"/></marker>`).join('')}</defs>`;
 let out=defs+line(P(0),P(s.L),'#203845',5);
 // Draw each distributed vector in the same global axes; intensities remain kN/m along X.
 for(const [qi,q] of r.qs.entries()){const v=projectedVector(q.X,q.Y,q.Z),len=Math.hypot(...v);if(len<1e-12)continue;const d=v.map(v=>v/len*(80+qi%3*12)),tail=a=>P(a).map((v,i)=>v-d[i]),n=Math.max(2,Math.ceil((q.b-q.a)/s.L*10));out+=line(tail(q.a),tail(q.b),'#c85b42',1.2);for(let i=0;i<=n;i++)out+=arrow(tail(q.a+(q.b-q.a)*i/n),P(q.a+(q.b-q.a)*i/n),'#c85b42');const [u,w]=tail(q.a);out+=text(u+5,w-10,q.label,'#a44d38');}
 for(const [pi,p] of [...r.pts,...(r.axialValue?[{a:s.xC,X:r.axialValue,Y:0,Z:0,label:'Fx'}]:[])].entries()){const v=projectedVector(p.X,p.Y,p.Z),len=Math.hypot(...v);if(len<1e-12)continue;const head=P(p.a),tail=head.map((v,i)=>v-[...projectedVector(p.X,p.Y,p.Z)][i]/len*90);out+=arrow(tail,head,'#c85b42')+text(Math.max(25,Math.min(945,tail[0]+5)),Math.max(82,Math.min(525,tail[1]-7-(pi%4)*15)),p.label,'#a44d38');}
 for(const v of r.reactions){const [a,b]=P(v.a);out+=`<path d="M${a} ${b+4}l-14 22h28Z" fill="#eef8f4" stroke="#087e80" stroke-width="1.7"/>`+text(a+20,b+35,`${v.label} · ${fmt(v.a)} m`,'#087e80');if(v.restraints.RY||v.restraints.RZ)out+=line([a-18,b-12],[a+18,b+16],'#087e80',3);if(!v.restraints.X)out+=`<circle cx="${a-7}" cy="${b+30}" r="3" fill="white" stroke="#087e80"/><circle cx="${a+7}" cy="${b+30}" r="3" fill="white" stroke="#087e80"/>`;}
 for(const t of r.torques??[]){const [a,b]=P(t.a);out+=`<path d="M${a-18} ${b-8}a20 16 0 1 ${t.m>=0?1:0} 26 16" fill="none" stroke="#b26d92" stroke-width="2"/>`+text(a+20,b+16,`T=${fmt(t.m)} kNm`,'#965778');}
 for(const t of r.torqueQs??[]){const [a,b]=P((t.a+t.b)/2);out+=text(a+12,b+65,`mT=${fmt(t.m)} kNm/m · [${fmt(t.a)} ; ${fmt(t.b)}]`,'#965778');}
 const p=s.section,loops=sectionLoops(p),points=loops.flat(),size=Math.max(...points.map(v=>Math.hypot(...v)),1),scale=66/size,[cx,cy]=P(x),cut=(y,z)=>{const [Y,Z]=toGlobal(y,z,s.roll);const [a,b]=projectedVector(0,Y,Z);return [cx+a*scale,cy+b*scale];},path=loops.map(loop=>loop.map(([y,z],i)=>`${i?'L':'M'}${cut(y,z)}`).join(' ')+'Z').join(' ');
 out+=`<path d="${path}" fill="#cfebe5" fill-opacity=".88" fill-rule="evenodd" stroke="#087e80" stroke-width="2"/>`;
 const axis=(X,Y,Z,label,color='#43606c')=>{const [a,b]=projectedVector(X,Y,Z),end=[cx+a,cy+b];return arrow([cx,cy],end,color)+text(end[0]+5,end[1]-5,label,color);};
 out+=axis(76,0,0,'X')+axis(0,85,0,'Y')+axis(0,0,90,'Z');
 if(Math.abs(s.roll??0)>1e-8){for(const [y,z,label]of [[size*.8,0,'yₛ'],[0,size*.8,'zₛ']]){const end=cut(y,z);out+=line([cx,cy],end,'#087e80',1.5,'stroke-dasharray="4 3"')+text(end[0]+5,end[1]+12,label,'#087e80');}}
 out+=`<circle cx="${cx}" cy="${cy}" r="3" fill="#203845"/>`+text(cx-65,cy+100,`Coupe x=${fmt(x)} m · θ=${fmt(s.roll??0)}°`)+text(25,28,'Actions ELU · coupe agrandie · composantes détaillées sous le schéma')+text(25,53,'X longitudinal · Y transversal · Z vertical')+text(725,535,`L=${fmt(s.L)} m`);
 return `<title>Modèle spatial, coupe analysée à x=${fmt(x)} m, rotation ${fmt(s.roll??0)} degrés.</title>${out}`;
}
export function renderSpatial(el,s,r,x){el.setAttribute('viewBox','0 0 1000 560');el.innerHTML=spatialMarkup(s,r,x);}

export function spatialLoadLegend(s,r){return [...r.qs.map(q=>[q.label,q.X,q.Y,q.Z,'kN/m']),...r.pts.map(p=>[p.label,p.X,p.Y,p.Z,'kN']),...(r.axialValue?[['Fx',r.axialValue,0,0,'kN']]:[])].map(([name,X,Y,Z,unit])=>`<span><b>${esc(name)}</b> : X ${fmt(X)} ; Y ${fmt(Y)} ; Z ${fmt(Z)} ${unit}</span>`).join('');}
