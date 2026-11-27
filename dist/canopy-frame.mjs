import {roofTributaries,tributaryLoads} from './canopy-tributaries.mjs';
import {supportReactions} from './support-reactions.mjs';
import {elasticSteelResistance} from './sections/resistance.mjs';
import {canopyResultViews,globalVector} from './canopy-results.mjs';
import {C5_PROFILES} from './profile-studio/steel-library.js';
import {sectionOutline} from './sections/sketch.mjs';
import {connectionCandidates,localFrame,meshFrame,solveFrame} from './profile-studio/frame3d.js';
import {restraintSymbol} from './restraint-symbol.mjs';
import {esc,table} from './facade-report.mjs';

const types={purlin:'Panne',cross:'Traverse',column:'Colonne',tie:'Tirant'};
const symbols={purlin:'P',cross:'T',column:'C',tie:'R'};
const colors={purlin:'#176279',cross:'#496985',column:'#376b57',tie:'#a95325'};
const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2}).format(n):'—';
export function initialFrame(){
 return {edge:150,nu:.3,rows:[]};
}
export function addMember(frame,kind){
 const rows=frame.rows;
 let n=1;while(rows.some(r=>r.id===symbols[kind]+n))n++;
 const p=rows.filter(r=>r.kind==='purlin').sort((a,b)=>a.x-b.x),last=p.at(-1);
 const base={id:symbols[kind]+n,kind,profile:last?.profile||''};
 if(kind==='purlin')return {...base,x:(last?.x??-1050)+1200,length:last?.length||2000,anchor:'fixed'};
 if(kind==='cross'){
  const depth=p.length?Math.min(...p.map(b=>b.length)):2000;
  const positions=[0,...rows.filter(r=>r.kind==='cross'&&r.y>0&&r.y<depth).map(r=>r.y),depth].sort((a,b)=>a-b);
  let gap=0,y=depth/2;
  for(let i=1;i<positions.length;i++)if(positions[i]-positions[i-1]>gap){
   gap=positions[i]-positions[i-1];y=(positions[i]+positions[i-1])/2;
  }
  return {...base,x:0,y,length:(last?.x??1200)+frame.edge,...(p.length?{leftOver:p[0].x,rightOver:frame.edge}:{})};
 }
 const parent=rows.find(r=>r.kind==='cross')||last;
 return {...base,parent:parent?.id||'',at:parent?Math.round(parent.length*.7):0,height:2800,angle:35};
}
const dofs=['ux','uy','uz','rx','ry','rz'];
const supportTypes={fixed:['Encastrement',dofs],pin:['Rotule fixe',dofs.slice(0,3)],sliding:['Rotule mobile suivant X',['ux','uz']],roller:['Rotule mobile suivant Y',['uy','uz']],fork:['Fourche',['uy','uz','rx']],guide:['Guide horizontal',['uy']],free:['Libre',[]]};
function locks(b){return supportTypes[b.anchor||(b.kind==='purlin'?'fixed':'pin')][1];}
const normalizeRef=v=>String(v||'').toUpperCase().replaceAll('×','X').replaceAll(',','.').replace(/\s/g,'');
const merchant=new Map(C5_PROFILES.flatMap(p=>[p.id,p.name].map(key=>[normalizeRef(key),p])));
function profileOf(b,profiles){
 const p={...profiles.find(p=>p.id===b.profile),...b.properties};
 const section=merchant.get(normalizeRef(p.catalogSection||p.sectionName||p.name));
 if(!section||p.fold||p.dxfSection||p.insulatedStudio)return p;
 const grade=String(p.material||p.grade||'');
 const steel=!grade||/acier|steel|^S\d{3}/i.test(grade),inox=/inox|1\.4\d{3}/i.test(grade),al=/alum|EN AW|6060|6082/i.test(grade);
 const rho=Number(p.rho)||(inox?7900:al?2700:steel?7850:0);
 const defaults={area:section.A,iy:section.Iy,iz:section.Iz,wy:section.Wy,wz:section.Wz,j:section.J,E:inox?200000:al?70000:steel?210000:undefined};
 for(const [key,val] of Object.entries(defaults))if(p[key]==null||p[key]===''||Number(p[key])===0)p[key]=val;
 if(!(Number(p.mass)>0))p.mass=steel&&!inox?section.mass:rho?p.area*rho/1e6:undefined;
 p.catalogSection=section.name;
 return p;
}
const propertyFields={name:'Référence du profilé',material:'Matériau / nuance',mass:'Masse linéique (kg/m)',area:'Aire A (mm²)',E:'Module E (MPa)',iy:'Inertie Iy (mm⁴)',iz:'Inertie Iz (mm⁴)',wy:'Module Wy (mm³)',wz:'Module Wz (mm³)',j:'Constante de torsion J (mm⁴)',G:'Module G (MPa)'};
function purlinRange(frame,r){
 const xs=frame.rows.filter(p=>p.kind==='purlin'&&p.length>=r.y).map(p=>p.x);
 return xs.length?[Math.min(...xs),Math.max(...xs)]:null;
}
const bases={global:[[1,0,0],[0,1,0],[0,0,1]],purlin:[[0,1,0],[-1,0,0],[0,0,1]],cross:[[1,0,0],[0,1,0],[0,0,1]]};
function jointOptions(cross,purlin){return cross.joints?.[purlin.id]||{basis:'global',locked:[true,true,true,true,true,true]};}
const faces={axis:'À l’axe',top:'Sur le profilé',bottom:'Sous le profilé',left:'Côté −y local',right:'Côté +y local'};
function braceJoint(bar,parent){
 const joint=bar.connection??{basis:'global',locked:Array(6).fill(true)};
 return {...joint,basis:joint.basis==='carrier'?parent.kind:joint.basis};
}
function tieReleased(bar,parent){
 const j=braceJoint(bar,parent),dir=localFrame(bar.start,bar.end)[0];
 return bases[j.basis].some((v,i)=>!j.locked[i]&&Math.abs(v.reduce((sum,x,k)=>sum+x*dir[k],0))>1e-9);
}
function canopyMesh(options){
 const {members,pointLoads}=options,connections={},links=[];
 const points=[...pointLoads];
 for(const pair of connectionCandidates(members)){
  const a=members.find(b=>b.id===pair.a),b=members.find(b=>b.id===pair.b);
  const brace=[a,b].find(r=>['column','tie'].includes(r.kind));
  if(brace&&brace.parent!==(brace===a?b:a).id){connections[pair.id]='none';continue;}
  const cross=a.kind==='cross'?a:b,purlin=cross===a?b:a;
  if(!brace&&(cross.kind!=='cross'||purlin.kind!=='purlin'))continue;
  // A truss transfers axial force only. Transverse releases perpendicular to its
  // axis carry zero stiffness already. Releases along its load path are removed before meshing.
  if(brace?.kind==='tie')continue;
  const joint=brace?braceJoint(brace,brace===a?b:a):jointOptions(cross,purlin);
  if(joint.locked.every(Boolean))continue;
  connections[pair.id]='none';
  links.push({i:points.length,joint});
  for(const [bar,t] of [[a,pair.t],[b,pair.s]])points.push({owner:bar.id,at:Math.max(0,Math.min(1,t))*Math.hypot(...bar.end.map((v,k)=>v-bar.start[k])),force:[0,0,0]});
 }
 const mesh=meshFrame({...options,connections,pointLoads:points});
 mesh.equalDofs=[];
 for(const {i,joint} of links){
  const [a,b]=mesh.pointLoads.slice(i,i+2).map(p=>p.node);
  joint.locked.forEach((locked,k)=>{
   if(!locked)return;
   const axis=bases[joint.basis][k%3].findIndex(v=>v!==0)+(k>=3?3:0);
   mesh.equalDofs.push([6*a+axis,6*b+axis]);
  });
 }
 return mesh;
}
function crossSpan(frame,r){
 if(r.kind!=='cross')return r;
 if(r.position!=='between'){
  const axes=purlinRange(frame,r);
  if(!axes||r.leftOver==null||r.rightOver==null)return r;
  const x=axes[0]-r.leftOver;
  return {...r,x,length:axes[1]+r.rightOver-x};
 }
 const ends=[r.from,r.to].map(id=>frame.rows.find(p=>p.kind==='purlin'&&p.id===id));
 if(ends.some(p=>!p)||ends[0]===ends[1])throw Error(r.id+' · choisis deux axes de pannes distincts.');
 if(ends.some(p=>p.length<r.y))throw Error(r.id+' · une panne se termine avant la traverse.');
 return {...r,x:Math.min(...ends.map(p=>p.x)),length:Math.abs(ends[0].x-ends[1].x)};
}
function crossing(parent,other){
 if(!parent||!other||parent.kind===other.kind)return null;
 const p=parent.kind==='purlin'?parent:other,t=parent.kind==='cross'?parent:other;
 if(t.y<0||t.y>p.length||p.x<t.x||p.x>t.x+t.length)return null;
 return parent.kind==='purlin'?t.y:p.x-t.x;
}
function memberGeometry(frame,r,bars){
 if(r.kind==='purlin'||r.kind==='cross'){
  const span=crossSpan(frame,r);
  return {...span,start:[span.x,r.kind==='cross'?span.y:0,0],
   end:r.kind==='cross'?[span.x+span.length,span.y,0]:[span.x,span.length,0]};
 }
  const p=bars.find(b=>b.id===r.parent);
  const at=r.intersection?crossing(p,bars.find(b=>b.id===r.intersection)):r.at;
  if(!p||at==null||!(at>=0&&at<=p.length))throw Error(r.id+' · choisis une barre porteuse et un point situé sur sa longueur.');
  const start=p.start.map((v,k)=>v+(p.end[k]-v)*at/p.length);
  if(r.kind==='tie'&&(!(r.angle>0&&r.angle<90)||start[1]<=0))throw Error(r.id+' · précise un angle entre 0 et 90° et une attache en avant du mur.');
  const end=r.kind==='column'?[start[0],start[1],-r.height]:[start[0],0,start[1]*Math.tan(r.angle*Math.PI/180)];
  return {...r,at,start,end};
}

export function geometry(frame,issues){
 const bars=[];
 const ordered=[...frame.rows.filter(r=>['purlin','cross'].includes(r.kind)),...frame.rows.filter(r=>['column','tie'].includes(r.kind))];
 for(const row of ordered){
  try{bars.push(memberGeometry(frame,row,bars));}
  catch(error){if(!issues)throw error;issues.push(error.message);}
 }
 return bars;
}
export function changeCarrier(frame,row,parentId){
 const bars=geometry(frame,[]);
 const previous=bars.find(b=>b.id===row.id),parent=bars.find(b=>b.id===parentId);
 row.parent=parentId;
 delete row.intersection;
 if(!parent)return;
 const position=previous?(parent.kind==='purlin'?previous.start[1]:previous.start[0]-parent.x):row.at;
 row.at=Math.max(0,Math.min(parent.length,Number(position)||0));
 if(row.kind==='tie'&&parent.kind==='purlin'&&row.at===0)row.at=parent.length;
}
export function calculateFrame(frame,profiles,pressure,weightFactor=0){
 if(!Number.isFinite(weightFactor)||weightFactor<0)throw Error('Coefficient du poids propre invalide.');
 let weight=0;
 const bars=geometry(frame),purlins=bars.filter(b=>b.kind==='purlin').sort((a,b)=>a.x-b.x);
 if(!purlins.length)throw Error('Ajoute au moins une panne.');
 if(purlins.some((p,i)=>i&&p.x===purlins[i-1].x))throw Error('Deux pannes occupent le même axe.');
 const supports=[],loads=[];
 for(const b of bars){
  const p=profileOf(b,profiles);
  if(!p.name&&!p.area)throw Error(b.id+' · choisis un profilé du projet.');
  const section={A:+p.area,Iy:+p.iy,Iz:+p.iz,J:+p.j,E:+p.E,G:+p.G||+p.E/(2*(1+frame.nu)),Wy:+p.wy,Wz:+p.wz};
  if(b.kind==='tie'&&!(section.A>0&&section.E>0))throw Error(b.id+' · complète A et E dans la fiche du tirant.');
  if(b.kind!=='tie'&&Object.values(section).some(v=>!(v>0&&Number.isFinite(v))))throw Error(b.id+' · complète A, E, Iy, Iz, J, Wy et Wz dans la fiche du profilé.');
  const saved=profiles.find(entry=>entry.id===b.profile);
  const matchingGrade=!b.properties?.material||b.properties.material===saved?.material||b.properties.material===saved?.grade;
  b.capacity=matchingGrade?elasticSteelResistance(p):null;
  if(b.capacity&&['area','iy','iz','wy','wz'].some(key=>b.properties?.[key]!=null&&Number(b.properties[key])!==Number(saved?.[key]))){b.capacity.Vy=null;b.capacity.Vz=null;}
  b.section=section;b.profileName=p.sectionName||p.name;b.material=p.material||p.grade;
  const length=Math.hypot(...b.end.map((v,i)=>v-b.start[i]));
  const mass=Number(p.mass)||Number(p.rho)*section.A/1e6;
  if(weightFactor&&!(mass>0&&Number.isFinite(mass)))throw Error(b.id+' · renseigne la masse linéique du profilé (kg/m) pour son poids propre.');
  b.gravity=(mass>0?mass:0)*9.80665/1000;
  b.weight=b.gravity*length;weight+=b.weight;
  if(weightFactor&&b.kind!=='tie'){
   const q=[0,0,-weightFactor*b.gravity];
   loads.push({owner:b.id,a:0,b:length,q0:q,q1:q,label:'Poids propre'});
  }
  if(b.kind!=='cross'&&locks(b).length)supports.push({id:b.id,memberId:b.id,point:b.kind==='purlin'?b.start:b.end,fixed:dofs.map(d=>locks(b).includes(d))});
 }
 const zones=roofTributaries(frame,purlins,bars);
 loads.push(...tributaryLoads(zones,pressure));
 const ties=bars.filter(b=>b.kind==='tie');
 for(const tie of ties)tie.axialOnly=true;
 const released=new Set(ties.filter(b=>tieReleased(b,bars.find(p=>p.id===b.parent))).map(b=>b.id));
 const inactive=new Set(released),visited=new Set();
 let solved;
 while(true){
  const key=[...inactive].sort().join(',');
  if(visited.has(key))throw Error('Équilibre des tirants non convergé.');
  visited.add(key);
  const members=bars.filter(b=>!inactive.has(b.id));
  const pointLoads=ties.map(b=>({owner:b.parent,at:b.at,force:[0,0,-weightFactor*b.weight/2]}));
  const total=members.reduce((n,b)=>n+Math.hypot(...b.end.map((v,i)=>v-b.start[i])),0);
  const mesh=canopyMesh({members,supports:supports.filter(s=>!inactive.has(s.id)),loads,pointLoads,defaultConnection:'weld',maxSegment:Math.max(450,total/170)});
  solved=solveFrame(mesh);
  let changed=false;
  for(const [i,tie] of ties.entries()){
   if(released.has(tie.id))continue;
   const d=solved.nodes[mesh.pointLoads[i].node].displacement;
   const axis=tie.end.map((v,i)=>v-tie.start[i]),length=Math.hypot(...axis);
   const force=-tie.section.E*tie.section.A*axis.reduce((n,v,k)=>n+v*d[k],0)/(length*length);
   if(!inactive.has(tie.id)&&force<-.01){inactive.add(tie.id);changed=true;break;}
   if(inactive.has(tie.id)&&force>.01){inactive.delete(tie.id);changed=true;break;}
  }
  if(!changed)break;
 }
 const results=bars.map(b=>{
  let stress=0,deflection=0,axial=0,my=0,mz=0;
  for(const el of solved.elements.filter(e=>e.owner===b.id))for(const s of el.samples){
   axial=Math.max(axial,Math.abs(s.N));my=Math.max(my,Math.abs(s.My));mz=Math.max(mz,Math.abs(s.Mz));
   const bending=b.kind==='tie'?0:Math.abs(s.My)/b.section.Wy+Math.abs(s.Mz)/b.section.Wz;
   stress=Math.max(stress,Math.abs(s.N)/b.section.A+bending);
   deflection=Math.max(deflection,Math.abs(s.globalDisp[2]));
  }
  return {id:b.id,resistance:b.resistance,slack:inactive.has(b.id),axial,my,mz,stress,deflection};
 });
 let force=solved.appliedForce[2];
 for(const tie of ties){
  const half=weightFactor*tie.weight/2;
  if(!half)continue;
  let reaction=solved.reactions.find(r=>r.id===tie.id);
  if(!reaction){reaction={id:tie.id,values:[0,0,0,0,0,0]};solved.reactions.push(reaction);}
  reaction.values[2]+=half;force-=half;
 }
 return {zones,results,reactions:solved.reactions,force,weight,weightFactor,bars,supports,loads,elements:solved.elements};
}
export function frameResults(frame,result,state,mode,limit,strength,options={}){
 if(mode==='reactions')return supportReactions(result.bars.map(b=>[globalVector(b.start),globalVector(b.end)]),result.reactions.map(r=>({name:r.id,point:globalVector(result.supports.find(s=>s.id===r.id).point),values:[...globalVector(r.values.slice(0,3)).map(v=>v/1000),...globalVector(r.values.slice(3)).map(v=>v/1e6)]})));
 const views=canopyResultViews(result,state,mode,limit,strength,options);
 if(mode==='profiles'||mode==='diagrams'&&state==='ELU')return views;
 const reactions=table(['Appui','Fx (kN)','Fy (kN)','Fz (kN)','Mx (kN·m)','My (kN·m)','Mz (kN·m)'],result.reactions.map(r=>[r.id,...globalVector(r.values.slice(0,3)).map(v=>fmt(v/1000)),...globalVector(r.values.slice(3)).map(v=>fmt(v/1e6))]));
 if(mode==='loads')return views+'<p>Poids propre caractéristique des barres · '+fmt(result.weight/1000)+' kN · coefficient '+fmt(result.weightFactor)+'</p><p>Charge verticale totale · '+fmt(result.force/1000)+' kN</p>'+reactions;
 const slack=result.results.filter(r=>r.slack).map(r=>esc(r.id));
 const tieNote=slack.length?'<p>Tirants détendus · '+slack.join(', ')+'</p>':'';
 return views+tieNote+(state==='ELS'?table(['Barre','Flèche verticale max. (mm)','Limite (mm)','Utilisation'],result.results.map(r=>[r.id,r.slack?'—':fmt(r.deflection),fmt(limit),!r.slack&&limit>0?fmt(100*r.deflection/limit)+' %':'—'])):
 table(['Barre','|N| (kN)','|My| (kN·m)','|Mz| (kN·m)','Contrainte normale enveloppe (MPa)','Utilisation¹'],result.results.map(r=>[r.id,fmt(r.axial/1000),fmt(r.my/1e6),fmt(r.mz/1e6),fmt(r.stress),(r.resistance||strength)>0?fmt(100*r.stress/(r.resistance||strength))+' %':'—']))+'<p>¹ Rapport à la résistance de la barre ou, si elle est vide, à la résistance commune.</p>')+(mode==='diagrams'?'':reactions);
}
export function dimensionFields(frame,row){
 const p=frame.rows.filter(r=>r.kind==='purlin').sort((a,b)=>a.x-b.x);
 const prev=p[p.findIndex(b=>b.id===row.id)-1];
 if(row.kind==='purlin')return [...(prev?[['pitch','Entraxe depuis '+prev.id,row.x-prev.x]]:[]),['length','Longueur de panne',row.length]];
 if(row.kind==='cross'){
  const dims=[['y','Mur → traverse',row.y]],axes=purlinRange(frame,row);
  if(row.position==='between')return dims;
  if(!axes)return [...dims,['length','Longueur de traverse',row.length]];
  const span=crossSpan(frame,row);
  return [...dims,['leftOver','Débord gauche depuis l’axe de panne',axes[0]-span.x],['rightOver','Débord droit depuis l’axe de panne',span.x+span.length-axes[1]]];
 }
 const parent=frame.rows.find(p=>p.id===row.parent);
 return [...(row.intersection?[]:[[ 'at',parent?.kind==='cross'?'Largeur depuis le bord gauche de la traverse':'Profondeur depuis le début de la panne',row.at]]),row.kind==='column'?['height','Hauteur de colonne',row.height]:['angle','Angle avec l’horizontale',row.angle]];
}
export function setDimension(frame,row,key,v){
 if(key==='resistance'&&Number.isNaN(v)){delete row.resistance;return;}
 if(!Number.isFinite(v)||(v<0&&key!=='at')||(['pitch','length','height','angle'].includes(key)&&v===0)||(key==='angle'&&v>=90))throw Error('Cote hors domaine.');
 if(key==='nu'){if(v>=.5)throw Error('Le coefficient doit être inférieur à 0,5.');frame.nu=v;}
 else if(key==='at'){const parent=crossSpan(frame,frame.rows.find(p=>p.id===row.parent));const at=v;if(at<0||at>parent.length)throw Error('Point hors de la barre porteuse.');row.at=at;}
 else if(['leftOver','rightOver'].includes(key)){
  const dims=Object.fromEntries(dimensionFields(frame,row).map(([id,,n])=>[id,n]));
  row.leftOver=dims.leftOver;row.rightOver=dims.rightOver;row[key]=v;
  const span=crossSpan(frame,row);if(span.length<=0)throw Error('La traverse doit avoir une longueur positive.');
  row.x=span.x;row.length=span.length;
 }
 else if(key==='edge')frame.edge=v;
 else if(key==='roofLeft'||key==='roofRight')frame[key]=v;
 else if(key==='pitch'){
  const old=dimensionFields(frame,row).find(d=>d[0]==='pitch');
  if(!old)throw Error('Panne précédente introuvable.');
  for(const c of frame.rows.filter(b=>b.kind==='cross'&&b.position!=='between'&&b.leftOver==null)){
   const axes=purlinRange(frame,c);
   if(axes){c.leftOver=axes[0]-c.x;c.rightOver=c.x+c.length-axes[1];}
  }
  const shift=v-old[2],start=row.x;
  for(const bar of frame.rows)if(bar.kind==='purlin'&&bar.x>=start)bar.x+=shift;
 }else row[key]=v;
}
function contours(profile){
 if(profile.dxfSection?.length){
  const loops=profile.dxfSection.filter(loop=>loop.length>=3);
  if(!loops.length)return [];
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
  for(const loop of loops)for(const [x,y] of loop){left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);}
  return loops.map(loop=>loop.map(([x,y])=>[x-(left+right)/2,y-(top+bottom)/2]));
 }
 const section=sectionOutline({...profile,catalogSection:profile.catalogSection||profile.sectionName||profile.name})?.p;
 if(!section)return [];
 const {shape,b,h,t,tf,tw}=section,x=b/2,y=h/2;
 const rect=(x,y)=>[[-x,-y],[x,-y],[x,y],[-x,y]];
 const circle=r=>Array.from({length:40},(_,i)=>[r*Math.cos(i*Math.PI/20),r*Math.sin(i*Math.PI/20)]);
 if(shape==='FOLD')return [section.boundary];
 if(shape==='I')return [[[-x,-y],[x,-y],[x,-y+tf],[tw/2,-y+tf],[tw/2,y-tf],[x,y-tf],[x,y],[-x,y],[-x,y-tf],[-tw/2,y-tf],[-tw/2,-y+tf],[-x,-y+tf]]];
 if(shape==='ROUND')return [circle(x)];
 if(shape==='CHS')return [circle(x),circle(x-t)];
 if(shape==='RHS')return [rect(x,y),rect(x-t,y-t)];
 return shape==='RECT'?[rect(x,y)]:[];
}
function extrude(bar,loops,project,depth){
 if(!loops.length)return '';
 const [,u,v]=localFrame(bar.start,bar.end,0),faces=[];
 const ring=(origin,loop)=>loop.map(([a,b])=>origin.map((n,i)=>n+a*u[i]+b*v[i]));
 const path=poly=>'M'+poly.map(p=>project(p).join(',')).join('L')+'Z';
 const caps=[[],[]];
 for(const loop of loops){
  const first=ring(bar.start,loop),last=ring(bar.end,loop);
  caps[0].push(path(first));caps[1].push(path(last));
  for(let i=0;i<loop.length;i++){
   const j=(i+1)%loop.length,points=[first[i],first[j],last[j],last[i]];
   faces.push({z:points.reduce((n,p)=>n+depth(p),0)/4,d:path(points),fill:i%2?'#608592':'#87a7af'});
  }
 }
 for(const [i,end] of [bar.start,bar.end].entries())faces.push({z:depth(end),d:caps[i].join(''),fill:'#b3c7cb'});
 return '<g data-section-solid="">'+faces.sort((a,b)=>a.z-b.z).map(f=>'<path d="'+f.d+'" fill="'+f.fill+'" fill-rule="evenodd" stroke="#355762" stroke-width=".6" stroke-linejoin="round"/>').join('')+'</g>';
}
export function frameView(frame,profiles,selected,angle=32,interactive=true,camera={}){
 const row=frame.rows.find(r=>r.id===selected)||frame.rows[0];
 const issues=[];
 const bars=geometry(frame,issues),message=issues.join(' ');
 const rad=angle*Math.PI/180;
 const elevation=(camera.elevation??25)*Math.PI/180;
 const depth=([x,y,z])=>(x*Math.sin(rad)+y*Math.cos(rad))*Math.cos(elevation)+z*Math.sin(elevation);
 const project=([x,y,z])=>[x*Math.cos(rad)-y*Math.sin(rad),(x*Math.sin(rad)+y*Math.cos(rad))*Math.sin(elevation)-z*Math.cos(elevation)];
 const width=Math.max(1,...bars.map(b=>Math.max(b.start[0],b.end[0]))),wall=[[0,0,-200],[width,0,-200],[width,0,500],[0,0,500]];
 const pts=[...wall,...bars.flatMap(b=>[b.start,b.end])].map(project);
 const xx=pts.map(p=>p[0]),yy=pts.map(p=>p[1]),x0=Math.min(...xx),y0=Math.min(...yy);
 const k=Math.min(600/Math.max(1,Math.max(...xx)-x0),260/Math.max(1,Math.max(...yy)-y0));
 const pt=p=>{const [x,y]=project(p);return [85+(x-x0)*k,55+(y-y0)*k];};
 const line=(a,b,attr)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" '+attr+'/>';
 const dims=row?dimensionFields(frame,row):[];
 const attr=id=>' tabindex="0" role="button" aria-label="'+(camera.remove?'Enlever ':'Définir le profilé ')+esc(id)+'" data-frame-pick="'+esc(id)+'"';
 const occupied=[];
 const segments=bars.map(b=>[pt(b.start),pt(b.end)]);
 function clearOfBars(x,y,width){
  return segments.every(([[ax,ay],[bx,by]])=>{
   // Distance to the label in coordinates scaled by its half-width and height.
   const u=(ax-x)/(width/2+9),v=(ay-y+5)/16,dx=(bx-ax)/(width/2+9),dy=(by-ay)/16;
   const t=Math.max(0,Math.min(1,-(u*dx+v*dy)/(dx*dx+dy*dy||1)));
   return Math.hypot(u+t*dx,v+t*dy)>1.35;
  });
 }
 function labelPosition(x,y,width){
  const place=[0,-20,20,-40,40,-60,60,-80,80,-100,100].map(d=>[Math.max(width/2+4,Math.min(796-width/2,x)),Math.max(16,Math.min(396,y+d))]);
  const pos=place.find(([cx,cy])=>clearOfBars(cx,cy,width)&&occupied.every(([px,py,w])=>Math.abs(cy-py)>15||Math.abs(cx-px)>(width+w)/2+3))||place[0];
  occupied.push([...pos,width]);return pos;
 }
 const dimensionLines=bars.map(b=>{
  const dimensions=dimensionFields(frame,b);
  if(b.kind==='cross'&&b.position==='between')dimensions.push(['span','Entre axes '+b.from+' – '+b.to,b.length]);
  const carrier=bars.find(p=>p.id===b.parent);
  if(b.intersection&&carrier)dimensions.push(['attachment','Distance depuis le début de '+carrier.id,b.at]);
  return dimensions.map(([key,label,value],index)=>{
  let a=b.start,end=b.end;
  if(key==='pitch'||key==='x') {end=b.start;a=[end[0]-value,end[1],0];}
  if(key==='leftOver'){end=[b.x+value,b.y,0];}
  if(key==='rightOver'){a=[b.end[0]-value,b.y,0];}
  if(key==='edge'){a=b.end;end=[a[0]+value,a[1],0];}
  if(key==='y'){end=b.start;a=[end[0],0,0];}
  if(key==='at'||key==='attachment'){end=b.start;a=carrier.start;}
  const p=pt(a),q=pt(end),dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy)||1;
  const offset=(index%2?1:-1)*(48+(b.kind==='cross'?18:0)),ox=-dy/length*offset,oy=dx/length*offset;
  const u=[p[0]+ox,p[1]+oy],v=[q[0]+ox,q[1]+oy];
  const stroke='stroke="#95521d" stroke-width="1"';
  const derived=['span','attachment'].includes(key);
  const caption=(key==='leftOver'?'Débord G · ':key==='rightOver'?'Débord D · ':'')+fmt(value)+(key==='angle'?'°':' mm'),mx=(u[0]+v[0])/2,midY=(u[1]+v[1])/2;
  const [lx,ly]=labelPosition(mx,midY-3,caption.length*7);
  return '<g pointer-events="none" '+(interactive&&!camera.remove&&!derived?'data-bar="'+esc(b.id)+'" data-value="'+value+'" aria-label="'+esc(b.id+' · '+label)+'" data-frame-dim="'+key+'" role="button" tabindex="0" style="cursor:pointer"':'')+'><title>'+esc(label)+'</title>'+line(p,u,stroke)+line(q,v,stroke)+line(u,v,stroke)+''+
   (Math.abs(ly-midY)>12?line([mx,midY],[lx,ly],stroke):'')+'<rect pointer-events="'+(interactive&&!camera.remove&&!derived?'all':'none')+'" x="'+(lx-caption.length*4-4)+'" y="'+(ly-14)+'" width="'+(caption.length*8+8)+'" height="19" rx="3" fill="white" fill-opacity=".94"/><text pointer-events="'+(interactive&&!camera.remove&&!derived?'all':'none')+'" x="'+lx+'" y="'+ly+'" fill="#784317" stroke="white" stroke-width="4" paint-order="stroke" text-anchor="middle">'+caption+'</text></g>';
 }).join('');}).join('');
 function triad(origin,basis,label){
  const colors=['#a63435','#267844','#215b9b'],o=project([0,0,0]);
  return '<g pointer-events="none" aria-label="'+esc(label)+'">'+(basis==='global'?[[0,-1,0],[1,0,0],[0,0,1]]:bases[basis]).map((v,i)=>{
   const q=project(v),x=origin[0]+32*(q[0]-o[0]),y=origin[1]+32*(q[1]-o[1]);
   const ang=Math.atan2(y-origin[1],x-origin[0]),wing=f=>[x-5*Math.cos(ang+f),y-5*Math.sin(ang+f)];
   return line(origin,[x,y],'stroke="'+colors[i]+'" stroke-width="2"')+line([x,y],wing(.5),'stroke="'+colors[i]+'"')+line([x,y],wing(-.5),'stroke="'+colors[i]+'"')+'<text x="'+(x+3)+'" y="'+y+'" fill="'+colors[i]+'">'+'XYZ'[i]+'</text>';
  }).join('')+'<text x="'+(origin[0]-18)+'" y="'+(origin[1]+44)+'">'+esc(label)+'</text></g>';
 }
 const crossings=[];
 for(const c of bars.filter(b=>b.kind==='cross'))for(const p of bars.filter(b=>b.kind==='purlin'))if(crossing(c,p)!=null)crossings.push({c,p});
 const visibleJoints=crossings.filter(({c,p})=>c.id===row?.id||p.id===row?.id);
 const focused=visibleJoints.find(({c,p})=>c.id+'|'+p.id===camera.focusJoint)||visibleJoints[0];
 const basisNames={global:'Global',purlin:'Panne',cross:'Traverse'};
 const localTriad=focused?triad(pt([focused.p.x,focused.c.y,0]),jointOptions(focused.c,focused.p).basis,focused.c.id+' × '+focused.p.id+' · '+basisNames[jointOptions(focused.c,focused.p).basis]):'';
 const viewBox=camera.box?.join(' ')||'0 0 800 410';
 const sections=new Map(bars.map(b=>[b.id,contours(profileOf(b,profiles))]));
 const heightOf=b=>{
  let low=Infinity,high=-Infinity;
  for(const loop of sections.get(b.id))for(const [,v] of loop){low=Math.min(low,v);high=Math.max(high,v);}
  return Number.isFinite(low)?high-low:0;
 };
 const zOf=b=>{
  if(b.kind!=='cross'||!['above','below'].includes(b.position))return 0;
  const crossed=bars.filter(p=>p.kind==='purlin'&&crossing(p,b)!=null);
  const half=(heightOf(b)+Math.max(0,...crossed.map(heightOf)))/2;
  return (b.position==='above'?1:-1)*(half||6/k);
 };
 const displayed=bar=>{
  if(!bar.parent)return bar;
  const parent=bars.find(p=>p.id===bar.parent);if(!parent)return bar;
  const contour=sections.get(parent.id).flat(),face=bar.face||'axis';
  let side=0,up=zOf(parent);
  if(contour.length){
   const ys=contour.map(p=>p[0]),zs=contour.map(p=>p[1]);
   if(face==='left')side=Math.min(...ys);
   if(face==='right')side=Math.max(...ys);
   if(face==='top')up+=Math.max(...zs);
   if(face==='bottom')up+=Math.min(...zs);
  }
  const lateral=localFrame(parent.start,parent.end)[1];
  const start=bar.start.map((v,i)=>v+side*lateral[i]+(i===2?up:0));
  const end=bar.kind==='column'?[start[0],start[1],start[2]-bar.height]:[start[0],0,start[2]+start[1]*Math.tan(bar.angle*Math.PI/180)];
  return {...bar,start,end};
 };
 const layer=b=>Math.sign(zOf(b))*Math.sign(Math.sin(elevation)||1);
 const figure='<svg data-canopy-scene="" style="width:100%;aspect-ratio:800/410;touch-action:none;user-select:none;cursor:grab;max-height:40rem;background:#f5f7f8;font:14px system-ui" viewBox="'+viewBox+'" aria-label="Marquise en trois dimensions"><polygon points="'+wall.map(p=>pt(p).join(',')).join(' ')+'" fill="'+(bars.length?'#d8e0e3':'none')+'"/>'+
 [...bars].sort((a,b)=>layer(a)-layer(b)||depth(a.start)+depth(a.end)-depth(b.start)-depth(b.end)).map(b=>{
  b=displayed(b);
  const dz=zOf(b),displayPoint=p=>pt([p[0],p[1],p[2]+dz]);
  const a=displayPoint(b.start),end=displayPoint(b.end),chosen=b.id===row?.id;
  const solid=extrude(b,sections.get(b.id),displayPoint,depth);
  return '<g '+(interactive?attr(b.id):'')+' style="cursor:pointer">'+(solid||line(a,end,'stroke="'+colors[b.kind]+'" stroke-width="'+(b.kind==='tie'?3:chosen?8:5)+'"'))+(interactive?line(a,end,'stroke="transparent" stroke-width="16"'):'')+
   (b.kind==='cross'?'':restraintSymbol(...(b.kind==='purlin'?a:end),locks(b).map(d=>d.replace(/[xy]/,v=>v==='x'?'y':'x')),{label:b.id}))+
   '<text x="'+((a[0]+end[0])/2+4)+'" y="'+((a[1]+end[1])/2-6)+'" stroke="white" stroke-width="3" paint-order="stroke">'+esc(b.id)+'</text></g>';
 }).join('')+dimensionLines+triad([55,58],'global','Global')+localTriad+'</svg>';
 if(camera.sceneOnly)return figure;
 const props=p=>[p?.material||p?.grade||'—',...['area','iy','iz','wy','wz','j','E'].map(key=>p?.[key]||'—')];
 const inventory=table(['Barre','Profilé','Matière','A (mm²)','Iy (mm⁴)','Iz (mm⁴)','Wy (mm³)','Wz (mm³)','J (mm⁴)','E (MPa)'],frame.rows.map(b=>{const p=profileOf(b,profiles);return [b.id,p?.name||'À choisir',...props(p)];}));
 const poseNames={below:'Sous les pannes',above:'Sur les pannes',axis:'Dans le plan des axes',between:'Entre axes'};
 const jointTable=table(['Liaison','Repère','Mouvements relatifs bloqués'],crossings.map(({c,p})=>{
  const j=jointOptions(c,p);return [c.id+' × '+p.id,basisNames[j.basis],(j.basis==='global'?['uy','ux','uz','ry','rx','rz']:dofs).filter((_,i)=>j.locked[i]).join(', ')||'Aucun'];
 }));
 if(!interactive)return figure+inventory+jointTable+table(['Barre','Type','Géométrie','Appui / barre porteuse'],frame.rows.map(b=>[b.id,types[b.kind],dimensionFields(frame,b).map(([key,name,v])=>name+' '+fmt(v)+(key==='angle'?'°':' mm')).join(' · '),b.kind==='cross'?[poseNames[b.position||'axis'],b.position==='between'?b.from+' – '+b.to:''].filter(Boolean).join(' · '):[...(b.parent?[faces[b.face||'axis'],(b.connection?.basis==='carrier'?'Local porteuse':'Global')+' · '+(b.connection?.basis==='carrier'?dofs:['uy','ux','uz','ry','rx','rz']).filter((_,i)=>b.connection?.locked?.[i]??true).join(', ')]:[]),supportTypes[b.anchor||(b.kind==='purlin'?'fixed':'pin')][0],b.parent,b.intersection].filter(Boolean).join(' · ')]));
 const menu=(key,label,options,value)=>'<label class="field">'+label+'<select data-frame-field="'+key+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
 const activeBar=bars.find(b=>b.id===row?.id);
 const coordinates=activeBar&&['column','tie'].includes(activeBar.kind)?'<p>Attache · largeur depuis le bord gauche <b>'+fmt(activeBar.start[0])+' mm</b> · profondeur depuis le mur <b>'+fmt(activeBar.start[1])+' mm</b></p>':'';
 const jointEditor=visibleJoints.map(({c,p})=>{
  const j=jointOptions(c,p),id=esc(c.id+'|'+p.id);
  return '<fieldset data-joint="'+id+'"><legend>Liaison '+esc(c.id+' × '+p.id)+'</legend><label>Repère de la liaison <select data-joint-basis>'+Object.entries(basisNames).map(([key,name])=>'<option value="'+key+'" '+(key===j.basis?'selected':'')+'>'+name+'</option>').join('')+'</select></label> <button type="button" data-show-joint>Afficher le repère</button><p>Mouvements relatifs bloqués</p><div style="display:flex;gap:1em;flex-wrap:wrap">'+(j.basis==='global'?['Uy','Ux','Uz','θy','θx','θz']:['Ux','Uy','Uz','θx','θy','θz']).map((name,i)=>'<label><input style="width:auto" type="checkbox" data-joint-dof="'+i+'" '+(j.locked[i]?'checked':'')+'> '+name+'</label>').join('')+'</div></fieldset>';
 }).join('');
 const braceEditor=row?.parent?(()=>{
  const j=row.connection??{basis:'global',locked:Array(6).fill(true)};
  const labels=j.basis==='global'?['Uy','Ux','Uz','θy','θx','θz']:['Ux','Uy','Uz','θx','θy','θz'];
  return '<fieldset><legend>Liaison '+esc(row.id)+' × '+esc(row.parent)+'</legend>'+
   menu('jointBasis','Repère de la liaison',[['global','Global'],['carrier','Local de la barre porteuse']],j.basis)+
   '<p>Mouvements relatifs bloqués</p>'+labels.map((name,i)=>'<label style="display:inline-flex;margin-right:1rem"><input type="checkbox" style="width:auto" data-brace-dof="'+i+'" '+(j.locked[i]?'checked':'')+'> '+name+'</label>').join('')+
   (row.kind==='tie'?'<p>Le tirant travaille uniquement en traction et ne transmet aucun moment.</p>':'')+
   (row.face&&row.face!=='axis'?'<p>La vue situe la fixation sur la face choisie. Le calcul relie les axes et néglige le moment d’excentricité.</p>':'')+'</fieldset>';
 })():'';
 const firstX=Math.min(...frame.rows.filter(b=>b.kind==='purlin').map(b=>b.x));
 const roofFields=Number.isFinite(firstX)?'<details><summary>Largeur de toiture chargée hors des axes de rive</summary>'+[['roofLeft','Gauche',frame.roofLeft??firstX],['roofRight','Droite',frame.roofRight??frame.edge]].map(([key,name,v])=>'<label class="field">'+name+' (mm)<input type="number" min="0" step="any" data-frame-field="'+key+'" value="'+v+'"></label>').join('')+'</details>':'';
 const captions={purlin:'Ajouter une panne',cross:'Ajouter une traverse',column:'Ajouter une colonne',tie:'Ajouter un tirant'};
 return '<div class="row">'+Object.keys(types).map(t=>'<button type="button" data-frame-add="'+t+'"'+((t==='column'||t==='tie')&&!frame.rows.some(r=>['cross','purlin'].includes(r.kind))?' disabled':'')+'>'+captions[t]+'</button>').join('')+
 '<button type="button" data-frame-remove-mode aria-pressed="'+!!camera.remove+'" '+(!frame.rows.length?'disabled':'')+'>'+ (camera.remove?'Annuler la suppression':'Enlever un élément')+'</button></div><div data-removal-status role="status">'+(camera.remove?'Clique sur l’élément à enlever.':'')+'</div>'+
 '<button type="button" data-camera-fit>Recadrer la vue</button><label class="field">Coefficient de Poisson pour G si absent de la fiche<input type="number" data-frame-field="nu" step="0.01" value="'+frame.nu+'"></label>'+'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:1rem;align-items:start"><div>'+figure+(message?'<p role="status">'+esc(message)+'</p>':'')+
 '</div>'+(row?'<details class="member-editor" data-canopy-card open><summary>'+esc(row.id)+' · '+types[row.kind]+'</summary><div class="pad">'+coordinates+'<div class="form-grid">'+menu('selected','Barre',frame.rows.map(r=>[r.id,r.id+' · '+types[r.kind]]),row.id)+menu('profile','Profilé du projet',[['','Saisie de section'],...profiles.map(p=>[p.id,p.name])],row.profile)+
 (camera.profileCreation?'<div class="admin-wide"><button type="button" data-new-canopy-profile="'+esc(row.id)+'">Nouveau profilé du catalogue</button></div>':'')+
 Object.entries(propertyFields).map(([key,label])=>'<label class="field">'+label+'<input data-frame-property="'+key+'" '+(['name','material'].includes(key)?'type="text"':'type="number" step="any" min="0"')+' value="'+esc(profileOf(row,profiles)[key]??'')+'"></label>').join('')+
 (row.kind!=='cross'?menu('anchor',row.kind==='purlin'?'Ancrage au mur':'Appui en extrémité',Object.entries(supportTypes).filter(([key])=>row.kind!=='tie'||key==='pin').map(([key,[name]])=>[key,name]),row.anchor||(row.kind==='purlin'?'fixed':'pin')):'')+
 (row.kind==='cross'?menu('position','Position de la traverse',[['axis','Dans le plan des axes'],['below','Sous les pannes'],['above','Sur les pannes'],['between','Entre deux pannes']],row.position||'axis')+(row.position==='between'?['from','to'].map((key,i)=>menu(key,i?'Au deuxième axe':'Du premier axe',frame.rows.filter(r=>r.kind==='purlin').map(r=>[r.id,r.id]),row[key])).join(''):''):'')+
 (['column','tie'].includes(row.kind)?menu('parent','Barre porteuse',frame.rows.filter(r=>['purlin','cross'].includes(r.kind)).map(r=>[r.id,r.id+' · '+types[r.kind]]),row.parent)+menu('face','Face de fixation sur la barre porteuse',Object.entries(faces),row.face||'axis')+menu('intersection','Point d’attache',[['','Position le long de la barre'],...bars.filter(b=>['purlin','cross'].includes(b.kind)&&crossing(bars.find(p=>p.id===row.parent),b)!=null).map(b=>[b.id,'Intersection '+row.parent+' × '+b.id])],row.intersection||''):'')+
 '<label class="field">Résistance normale de cette barre (MPa, facultatif)<input data-frame-field="resistance" type="number" min="0" step="any" value="'+(row.resistance||'')+'"></label>'+
 dims.map(([key,label,v])=>'<label class="field">'+esc(label)+(key==='angle'?' (°)':' (mm)')+'<input data-frame-field="'+key+'" type="number" step="any" value="'+v+'"></label>').join('')+'</div><button type="button" data-frame-remove>Retirer '+esc(row.id)+'</button>'+jointEditor+braceEditor+'</div></details>':'')+'</div>'+roofFields+
 (bars.some(b=>b.kind==='cross'&&['above','below'].includes(b.position))?'<p>Les traverses superposées sont décalées sur le dessin. Le calcul relie leurs axes aux croisements et néglige l’excentricité de pose.</p>':'')+
 (row&&!contours(profileOf(row,profiles)).length?'<p>Barre représentée par son axe. Choisis une section du catalogue ou un profilé avec contour pour afficher sa forme.</p>':'')+
 '<p><a href="#profils">Profilés et remplissages</a></p>'+inventory;
}
