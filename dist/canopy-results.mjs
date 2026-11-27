import {sectionEffort,ordinateDirection,localEffortDirection,effortDiagramLegend} from './effort-diagram.mjs';
import {esc,table} from './facade-report.mjs';
import {staticScheme} from './static-scheme.mjs';
import {restraintSymbol} from './restraint-symbol.mjs';
import {localFrame} from './profile-studio/frame3d.js';

const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3}).format(n):'—';
const names=['N','Vy','Vz','Mt','My','Mz'];
const units=['kN','kN','kN','kN·m','kN·m','kN·m'];
const norm=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export const globalVector=([width,depth,z])=>[-depth,width,z];
function sampleValues(sample,R,global){
 const f=[sample.N,sample.Vy,sample.Vz],m=[sample.T,sample.My,sample.Mz];
 const transform=v=>global?globalVector([0,1,2].map(i=>v.reduce((sum,k,j)=>sum+k*R[j][i],0))):v;
 return [...transform(f).map(v=>v/1000),...transform(m).map(v=>v/1e6)];
}
const path=(points,color,width=1)=>'<polyline points="'+points.map(p=>p.join(',')).join(' ')+'" stroke="'+color+'" fill="none" stroke-width="'+width+'"/>';
const text=(p,label,color='#263d49')=>'<text x="'+p[0]+'" y="'+p[1]+'" fill="'+color+'" font-size="10">'+esc(label)+'</text>';
function viewControls(o,state){
 if(!o.interactive)return '';
 const input=(key,label,type,attr)=>'<label>'+label+' <input type="'+type+'" data-canopy-result="'+key+'" '+attr+'></label>';
 return '<div class="row">'+input('yaw','Rotation horizontale','range','min="-180" max="180" value="'+o.yaw+'"')+
 input('tilt','Inclinaison verticale','range','min="-85" max="85" value="'+o.tilt+'"')+
 ['global','local'].map(key=>input(key,key==='global'?'Repère global':'Repères locaux','checkbox',o[key]?'checked':'')).join('')+
 (state==='ELS'?input('amp','Amplification','number','min="0" step="any" placeholder="Auto" value="'+esc(o.amp)+'"'):
 '<label>Repère des efforts <select data-canopy-result="basis"><option value="local">Local des barres</option><option value="global" '+(o.basis==='global'?'selected':'')+'>Global</option></select></label>')+'</div>';
}
export function canopyResultViews(result,state,mode,limit,strength,options){
 const o={yaw:32,tilt:25,global:true,local:true,basis:'local',amp:'',...options};
 const {bars,elements,loads,supports}=result;
 const theta=o.yaw*Math.PI/180,phi=o.tilt*Math.PI/180;
 const plane=([w,d,z])=>[w*Math.cos(theta)-d*Math.sin(theta),(w*Math.sin(theta)+d*Math.cos(theta))*Math.sin(phi)-z*Math.cos(phi)];
 const coords=bars.flatMap(b=>[b.start,b.end]).map(plane);
 const bounds=[0,1].map(i=>[Math.min(...coords.map(p=>p[i])),Math.max(...coords.map(p=>p[i]))]);
 const scale=Math.min(260/Math.max(1,bounds[0][1]-bounds[0][0]),170/Math.max(1,bounds[1][1]-bounds[1][0]));
 const project=p=>plane(p).map((v,i)=>(i?115:175)+(v-(bounds[i][0]+bounds[i][1])/2)*scale);
 const data=elements.map(el=>({bar:el.owner,points:el.samples.map(s=>{
  const t=(s.s-el.at)/el.L;
  return {axes:el.R,station:s.s,p:el.start.map((v,i)=>v+t*(el.end[i]-v)),disp:s.globalDisp,efforts:sampleValues(s,el.R,o.basis==='global'),local:sampleValues(s,el.R,false)};
 })}));
 const labels=o.basis==='global'?['Fx','Fy','Fz','Mx','My','Mz']:names;
 const effortValue=(p,k)=>o.basis==='global'?p.efforts[k]:sectionEffort(names[k],p.local[k]);
 const extent=Math.max(...bars.map(b=>norm(b.start,b.end)),1);
 function triad(at,dirs,color,labels){
  return dirs.map((dir,i)=>{const v=plane(dir),tip=at.map((a,k)=>a+18*v[k]);return path([at,tip],color)+text(tip,labels[i],color);}).join('');
 }
 function scene(kind,id,color){
  let content=bars.map(b=>path([project(b.start),project(b.end)],b.id===id?color:'#7c9099',b.id===id?4:1.5)).join('');
  let caption='';
  if(kind==='els'||typeof kind==='number'){
   let peak=0,critical;
   for(const el of data)for(const p of el.points){
    const value=kind==='els'?Math.hypot(...p.disp):effortValue(p,kind);
    if(!critical||Math.abs(value)>peak){peak=Math.abs(value);critical={id:el.bar,p,value};}
   }
   const amp=kind==='els'&&o.amp!==''?Number(o.amp):peak?extent*.14/peak:0;
   const tip=p=>{
    if(kind==='els')return project(p.p.map((v,i)=>v+amp*p.disp[i]));
    let direction;
    if(o.basis==='local')direction=localEffortDirection(p.axes,names[kind]);
    else {
     const x=p.axes[0],perpendicular=x.map((v,i)=>(i===2?1:0)-v*x[2]);
     const length=Math.hypot(...perpendicular);
     direction=length>1e-10?perpendicular.map(v=>v/length):p.axes[1];
    }
    return project(p.p.map((v,i)=>v+amp*direction[i]*effortValue(p,kind)));
   };
   for(const el of data){
    const curve=el.points.map(tip);
    content+=path(curve,kind==='els'?'#bc1327':'#007f84',2.4);
    if(kind!=='els')content+=el.points.filter((_,i)=>i%3===0).map(p=>path([project(p.p),tip(p)],'#609498',.7)).join('');
   }
   if(critical){
    const [x,y]=tip(critical.p);
    content+='<circle cx="'+x+'" cy="'+y+'" r="3.5" fill="#98223e"/>';
    caption='Pic · '+critical.id+' · x = '+fmt(critical.p.station)+' mm · '+fmt(critical.value)+' '+(kind==='els'?'mm · amplification × '+fmt(amp):units[kind]);
   }
  }
  for(const s of supports)content+=restraintSymbol(...project(s.point),s.fixed.map((v,i)=>v?['uy','ux','uz','ry','rx','rz'][i]:null).filter(Boolean),{scale:.6,label:s.id});
  if(o.local&&!id)for(const b of bars)content+=triad(project(b.start.map((v,i)=>(v+b.end[i])/2)),localFrame(b.start,b.end),'#aa1f39','xyz');
  if(o.global)content+=triad([34,211],[[0,-1,0],[1,0,0],[0,0,1]],'#1c343e','XYZ');
  return '<svg class="facade-3d" viewBox="0 0 350 245" role="img" aria-label="'+esc(id|| (kind==='els'?'Déformée ELS':labels[kind]))+'">'+content+'</svg>'+(caption?'<p>'+caption+'</p>':'');
 }
 function appliedLoads(b){
  const length=norm(b.start,b.end),applied=[];
  const add=(name,value,position=0,end=length,final=value)=>{
   if(!value&&!final)return;
   applied.push({name,value,final,axis:2,position,end,sign:Math.sign(value||final),label:name+' · '+fmt(value)+(final!==value?' → '+fmt(final):'')+(end==null?' kN':' kN/m')});
  };
  for(const l of loads.filter(l=>l.owner===b.id)){
   if(l.label==='Pression combinée'&&o.contributions?.length)for(const a of o.contributions)add(a.name,-a.value*l.w0,l.a,l.b,-a.value*l.w1);
   else add(l.label,l.q0[2],l.a,l.b,l.q1[2]);
  }
  for(const t of bars.filter(t=>t.kind==='tie')){
   const half=-result.weightFactor*t.weight/2000;
   if(t.parent===b.id)add('Poids propre '+t.id,half,t.at,null);
   if(t.id===b.id)add('Poids propre à l’ancrage',half,length,null);
  }
  return applied;
 }
 function memberLoads(b,memberColor){
  const length=norm(b.start,b.end),applied=appliedLoads(b);
  const stations=supports.filter(s=>s.memberId===b.id).map(s=>({position:norm(s.point,b.start),kind:'support',label:s.id,locks:s.fixed.flatMap((v,i)=>v?[['uy','ux','uz','ry','rx','rz'][i]]:[])}));
  return staticScheme({length,memberColor,loads:applied,stations,loadsOnMember:true,formatLength:v=>fmt(v)+' mm'})+(applied.length?'':'<p>Aucune charge extérieure directement appliquée.</p>');
 }
 const cards=()=>'<div class="facade-member-recaps">'+bars.map(b=>{
  const r=result.results.find(r=>r.id===b.id),cap=b.capacity;
  const samples=data.filter(el=>el.bar===b.id),points=samples.flatMap(el=>el.points);
  const maximum=fn=>points.reduce((m,p)=>Math.max(m,fn(p.local)),0);
  const demands=[maximum(v=>v[0]),maximum(v=>-v[0]),...[1,2,3,4,5].map(i=>maximum(v=>Math.abs(v[i])))];
  const keys=['Nt','Nc','Vy','Vz','Mt','My','Mz'];
  const ratios=keys.map((key,i)=>cap?.[key]>0?demands[i]/cap[key]:null);
  const status=ratios.some(v=>v>1)?'failed':!cap||r.slack||!points.length||ratios.some((v,i)=>v===null&&demands[i]>1e-8)?'pending':'passed';
  const color={pending:'#687b83',passed:'#19723e',failed:'#bc1327'}[status];
  const length=norm(b.start,b.end);
  let card='<h3>'+esc(b.id)+' · '+esc(b.profileName||'Profilé')+' <span style="color:'+color+'">'+({passed:'✓ OK',failed:'✗ Dépassé',pending:'À vérifier'})[status]+'</span></h3><h4>Situation de la barre</h4>'+scene(null,b.id,color)+table(['Section','Nuance','Longueur (mm)'],[[b.profileName||'—',b.material||'—',fmt(length)]])+'<h4>'+esc(o.caseName||state)+'</h4><h4>Schéma statique et charges ELU</h4>'+memberLoads(b,color);
  if(b.kind==='tie'&&points.length){
   const direction=globalVector(b.end.map((v,i)=>(v-b.start[i])/length));
   card+='<p>Effort axial suivant x local · '+fmt(points[0].local[0])+' kN. Composantes globales (Fx, Fy, Fz) · '+direction.map(v=>fmt(v*points[0].local[0])).join(' / ')+' kN.</p>';
  }
  card+='<h4>Diagrammes des efforts</h4><p>'+effortDiagramLegend+'</p><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.3rem">'+names.map((name,k)=>{
   const max=maximum(v=>Math.abs(v[k]));
   return '<figure style="margin:0"><figcaption>'+name+' · |max| '+fmt(max)+' '+units[k]+'</figcaption><svg viewBox="0 0 230 40" width="100%">'+path([[5,20],[225,20]],'#adbcc1')+samples.map(el=>path(el.points.map(p=>[5+220*p.station/length,20+ordinateDirection(name)*17*sectionEffort(name,p.local[k])/(max||1)]),'#13747b')).join('')+'</svg></figure>';
  }).join('')+'</div><h4>Contrôle élastique de section · SIA 263</h4>';
  card+=cap?'<p>fyd = '+fmt(cap.fd)+' MPa · γM1 = '+fmt(cap.gammaM1)+'</p>':'<p>Nuance et résistance de calcul à vérifier.</p>';
  card+=table(['Effort','Ed','Rd','Ed / Rd','Comparaison'],keys.map((key,i)=>[key+(i<4?' (kN)':' (kN·m)'),fmt(demands[i]),fmt(cap?.[key]),ratios[i]==null?'—':fmt(100*ratios[i])+' %',!points.length||r.slack?'À vérifier':demands[i]<=1e-8?'Non sollicité':ratios[i]==null?'À vérifier':ratios[i]>1?'Dépassé':'Dans la limite']));
  return '<article class="facade-member-recap">'+card+'</article>';
 }).join('')+'</div>';
 if(mode==='loads'){
  const groups=new Map(),colors=['#bd213c','#007483','#a34b10','#61409a','#276a37'];
  let base='';
  for(const b of bars){
   const a=project(b.start),end=project(b.end);
   const at=t=>a.map((v,i)=>v+(end[i]-v)*t);
   base+=path([a,end],'#83979d',2)+text(at(.04),b.id);
   const loads=appliedLoads(b);
   loads.forEach((l,i)=>{
    const layer=l.name.startsWith('Poids propre')?'Poids propre · profilés':l.name;
    if(!groups.has(layer))groups.set(layer,{color:colors[groups.size%colors.length],svg:''});
    const group=groups.get(layer),color=group.color;
    const point=l.end==null,vertical=l.sign<0?-1:1;
    const stations=point?[l.position/norm(b.start,b.end)]:Array.from({length:5},(_,k)=>(l.position+(l.end-l.position)*(k+.35+.5*(i+1)/(loads.length+1))/5)/norm(b.start,b.end));
    group.svg+='<g><title>'+esc(b.id+' · '+l.label)+'</title>';
    for(const t of stations){
     const [x,y]=at(t);
     group.svg+=path([[x,y+vertical*15],[x,y]],color,1.1)+path([[x-2,y+vertical*4],[x,y],[x+2,y+vertical*4]],color,1.2);
    }
    const pos=at(stations[Math.floor(stations.length/2)]);
    group.svg+=text([pos[0]+3,pos[1]+vertical*(14+8*i)],fmt(l.value)+(l.final!==l.value?' → '+fmt(l.final):'')+(point?' kN':' kN/m'),color)+'</g>';
   });
  }
  const layers=[...groups];
  const zones=result.zones,all=zones.flatMap(z=>z.polygon);
  const bounds=[0,1].map(i=>[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))]);
  const k=Math.min(...bounds.map(([a,b])=>270/Math.max(1,b-a)));
  const xy=p=>p.map((v,i)=>22+(v-bounds[i][0])*k);
  const carriers=bars.filter(b=>zones.some(z=>z.bar===b)),palette=['#9fc3d2','#bdd9be','#f0d5a7','#d1bedd','#dab8b2'];
  const area=b=>zones.filter(z=>z.bar===b).reduce((sum,z)=>sum+z.area/1e6,0);
  const total=carriers.reduce((sum,b)=>sum+area(b),0);
  const plan='<h3>Vue de dessus · surfaces tributaires</h3><svg role="img" aria-label="Surface de couverture attribuée à chaque profilé" viewBox="0 0 320 320" style="width:100%;max-width:32rem;background:#f4f7f8">'+zones.map(z=>'<polygon points="'+z.polygon.map(p=>xy(p).join(',')).join(' ')+'" fill="'+palette[carriers.indexOf(z.bar)%palette.length]+'" stroke="white"><title>'+esc(z.bar.id)+' · '+fmt(z.area/1e6)+' m²</title></polygon>').join('')+carriers.map(b=>{
   const a=xy(b.start.slice(0,2)),z=xy(b.end.slice(0,2));return path([a,z],'#425861',2)+text([(a[0]+z[0])/2+2,(a[1]+z[1])/2-3],b.id);
  }).join('')+'</svg>'+table(['Profilé','Surface (m²)','Part','Charge de couverture suivant Z (kN)'],carriers.map(b=>[b.id,fmt(area(b)),fmt(100*area(b)/total)+' %',fmt(loads.filter(l=>l.owner===b.id&&l.label==='Pression combinée').reduce((sum,l)=>sum+(l.q0[2]+l.q1[2])*(l.b-l.a)/2000,0))]))+'<p>Surface totale · '+fmt(total)+' m². Les charges du tableau proviennent de la pression de couverture. Le poids propre des profilés est compté séparément.</p>';
  return '<section data-load-overview><fieldset><legend>Charges à afficher</legend>'+layers.map(([name,g],i)=>'<label style="display:inline-flex;gap:.35rem;margin:.4rem;color:'+g.color+'"><input type="checkbox" data-load-toggle="'+i+'" checked '+(o.interactive?'':'disabled')+'>'+esc(name)+'</label>').join('')+'</fieldset>'+plan+'<svg class="facade-3d" style="display:block;max-width:58rem;margin:auto;width:100%" viewBox="-45 -20 440 275" aria-label="Charges appliquées sur la marquise">'+base+layers.map(([,g],i)=>'<g data-load-layer="'+i+'">'+g.svg+'</g>').join('')+triad([25,211],[[0,-1,0],[1,0,0],[0,0,1]],'#263d49','XYZ')+'</svg></section>';
 }
 const checks=()=>'<p>SIA 263 · Comparaisons élastiques individuelles sur section brute pour le cas sélectionné. Les interactions, le voilement, le flambement, le déversement et les assemblages restent à vérifier.</p>'+cards();
 if(mode==='profiles')return checks();
 return viewControls(o,state)+'<p>X global vers la façade · Y le long de la façade · Z vers le haut. Le x local suit chaque barre de son origine à son extrémité.</p>'+(state==='ELU'?'<p>'+(o.basis==='global'?'Composantes vectorielles globales.':effortDiagramLegend)+'</p>':'')+'<div class="facade-effort-grid">'+(state==='ELS'?'<div><h3>Déformée ELS</h3>'+scene('els')+'</div>':labels.map((label,i)=>'<div><h3>'+label+'</h3>'+scene(i)+'</div>').join(''))+'</div>'+(state==='ELU'&&mode!=='diagrams'?'<h2>ELU · Contrôle des profilés</h2>'+checks():'');
}
