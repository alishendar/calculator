import {junctionFrame} from './facade-junction-frame.mjs';
import {profileAtMemberLength} from './profile-dxf/studio-record.mjs';
import {facadeModel, GRAVITY} from './facade-model.mjs';
import {supportLocks} from './facade-editor.mjs?v=junction-2';

import {profiles as catalogue} from './sections/catalog.mjs';
import {flatProfiles} from './sections/flats.mjs';
import {makeFold} from './sections/folded.mjs';

export function torsionConstant(profile){
 if(!profile)return null;
 if(positive(Number(profile.j??profile.torsion)))return Number(profile.j??profile.torsion);
 try{
  const shape=profile.fold?makeFold(profile.fold,profile.grade):catalogue[profile.catalogSection]??flatProfiles[profile.catalogSection];
  return positive(shape?.K)?shape.K*10000:null;
 }catch{return null}
}

const tolerance=1e-7;
const weight=GRAVITY/1000;
const close=(a,b)=>Math.abs(a-b)<tolerance;
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const matrix=n=>Array.from({length:n},()=>Array(n).fill(0));
const locks=['ux','uy','uz','rx','ry','rz'];
const positive=n=>Number.isFinite(n)&&n>0;

export function section(profile,{torsion=true}={}){
 const {area,iy,iz,nu}=profile??{};
 const iyz=Number(profile?.iyz??0);
 const E=Number(profile?.E), J=torsion?Number(torsionConstant(profile)):0;
 const v=Number(nu??.3);
 const missing=Object.entries({A:area,Iy:iy,Iz:iz,E,...(torsion?{J}:{})}).filter(([,value])=>!positive(Number(value))).map(([key])=>key);
 if(missing.length)throw Error('Propriétés manquantes ou non positives : '+missing.join(', ')+'.');
 if(!Number.isFinite(iyz)||Math.abs(iyz)>=Math.sqrt(iy*iz))throw Error('Inerties incohérentes : |Iyz| doit être inférieur à √(Iy × Iz).');
 if(!(v>=0&&v<.5))throw Error('Coefficient de Poisson invalide.');
 return {EA:E*area/1000, EIy:E*iy*1e-9, EIz:E*iz*1e-9, EIyz:E*iyz*1e-9, GJ:E*J*1e-9/(2*(1+v))};
}

export function stiffness(L,{EA,EIy,EIz,EIyz=0,GJ}){
 const k=matrix(12);
 for(const [i,v] of [[0,EA/L],[3,GJ/L]]){
  k[i][i]=k[i+6][i+6]=v;
  k[i][i+6]=k[i+6][i]=-v;
 }
 const q=12/L**3,r=6/L**2,t=4/L,u=2/L;
 const bending=[[q,r,-q,r],[r,t,-r,u],[-q,-r,q,-r],[r,u,-r,t]];
 const y=[1,5,7,11],z=[2,4,8,10],sign=[1,-1,1,-1];
 for(let a=0;a<4;a++)for(let b=0;b<4;b++){
  const value=bending[a][b];
  k[y[a]][y[b]]=EIz*value;
  k[z[a]][z[b]]=EIy*value*sign[a]*sign[b];
  // With Iyz = ∫ yz dA, longitudinal bending strain is −y u_y″ − z u_z″.
  k[y[a]][z[b]]=k[z[b]][y[a]]=EIyz*value*sign[b];
 }
 return k;
}

function localAxes(post,angle){
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const x=post?[0,0,1]:[0,1,0],y=post?[0,1,0]:[0,0,1],z=post?[-1,0,0]:[1,0,0];
 return [x,y.map((v,i)=>c*v+s*z[i]),z.map((v,i)=>c*v-s*y[i])];
}

const unstable=message=>Object.assign(new Error(message),{code:'FRAME_UNSTABLE'});

export function solve(K,F,free,describe){
 const n=free.length;
 const scale=free.map(i=>Math.sqrt(K[i][i]));
 const unlinked=scale.findIndex(v=>!positive(v));
 if(unlinked>=0)throw unstable('Ossature instable : aucune rigidité sur '+describe(free[unlinked])+'. Vérifier les attaches et les jonctions de cette zone.');
 const A=free.map((i,r)=>[...free.map((j,c)=>K[i][j]/scale[r]/scale[c]),F[i]/scale[r]]);
 for(let i=0;i<n;i++){
  let pivot=i;
  for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[pivot][i]))pivot=j;
  if(Math.abs(A[pivot][i])<1e-10){
   throw unstable('Ossature instable ou quasi instable : le solveur détecte un mouvement non retenu impliquant '+describe(free[i])+'. Vérifier les blocages des attaches et les degrés libérés aux jonctions. Le mouvement peut concerner plusieurs barres.');
  }
  [A[i],A[pivot]]=[A[pivot],A[i]];
  for(let j=i+1;j<n;j++){
   const ratio=A[j][i]/A[i][i];
   for(let k=i+1;k<=n;k++)A[j][k]-=ratio*A[i][k];
  }
 }
 const u=Array(K.length).fill(0), q=Array(n).fill(0);
 for(let i=n-1;i>=0;i--){
  q[i]=(A[i][n]-q.slice(i+1).reduce((sum,v,j)=>sum+v*A[i][i+j+1],0))/A[i][i];
  u[free[i]]=q[i]/scale[i];
 }
 return u;
}

export function loadVector(axes,L,loads){
 const result=Array(12).fill(0);
 for(const {start,end,vector} of loads){
  const [x,y,z]=axes.map(axis=>dot(axis,vector));
  // Three-point Gauss quadrature exactly integrates cubic shape functions times linear loads.
  for(const [root,w] of [[-Math.sqrt(.6),5/9],[0,8/9],[Math.sqrt(.6),5/9]]){
   const p=(start+end+root*(end-start))/2;
   const t=p/L, t2=t*t, t3=t2*t;
   const h=[1-3*t2+2*t3,L*(t-2*t2+t3),3*t2-2*t3,L*(-t2+t3)];
   const f=[(1-t)*x,h[0]*y,h[0]*z,0,-h[1]*z,h[1]*y,t*x,h[2]*y,h[2]*z,0,-h[3]*z,h[3]*y];
   f.forEach((v,i)=>{result[i]+=v*w*(end-start)/2});
  }
 }
 return result;
}

export function facadeLoads(f, actions){
 const model=facadeModel(f);
 if(model.issues.length)throw Error(model.issues.join(' '));
 const members=[
  ...model.posts.map(p=>({...p,post:true,at:(model.leftEdge(p)+model.rightEdge(p))/2,
   start:p.spanMode==='between'?center(model.beamRange(model.beamMap[p.startBeam||'bottom'])):
    model.beamMap.bottom.y>0||p.endLocks?.start?.length?0:center(model.beamRange(model.beamMap.bottom)),
   end:p.spanMode==='between'?center(model.beamRange(model.beamMap[p.endBeam||'top'])):
    model.beamMap.top.y<f.height||p.endLocks?.end?.length?f.height:center(model.beamRange(model.beamMap.top))})),
  ...model.beams.map(b=>({...b,post:false,at:center(model.beamRange(b)),start:postAxis(b.start),end:postAxis(b.end)}))
 ];
 function center([a,b]){return (a+b)/2}
 function postAxis(id){const p=model.postMap[id];return (model.leftEdge(p)+model.rightEdge(p))/2}
 const lines=[],fullWidthLoads=[],seismicPoints=[];
 function add(id,member,start,end,axis,value,source,weightGroup){
  const m=members.find(m=>m.id===member);
  if(!m||!Number.isFinite(value)||start<m.start-tolerance||end>m.end+tolerance||end<=start)
   throw Error('Charge sans parcours valide · '+source);
  lines.push({id,member,start,end,axis,value,source,weightGroup});
 }
 const extra=1+(f.extraPercent??0)/100;
 if(actions.some(a=>a.id==='G')){
  for(const m of members){
   const component=model.components.find(c=>c.id===m.id);
   const intervals=model.solids.filter(s=>s.owner===m.id);
   for(const s of intervals){
    const a=m.post?s.y:s.x,b=a+(m.post?s.height:s.width);
    const start=Math.max(a,m.start),end=Math.min(b,m.end);
    if(end>start)add('G',m.id,start,end,2,-weight*extra*component.kgM*(b-a)/(end-start),component.tag,'profiles');
   }
  }
  for(const c of model.cells){
   if(c.bearingIssue||!c.bearingSegment)throw Error('R'+c.index+' · '+(c.bearingIssue??'Traverse porteuse manquante.'));
   const {owner}=c.bearingSegment;
   const force=c.mass*weight*extra;
   if(c.bearingBlocks){
    const [a,b]=c.bearingBlocks;
    const cg=model.components.find(x=>x.id===c.id).x;
    const ratio=(cg-a.x)/(b.x-a.x);
    if(ratio<0||ratio>1)throw Error('R'+c.index+' · centre de gravité hors des axes des cales.');
    [a,b].forEach((s,i)=>add('G',owner,s.x-s.length/2,s.x+s.length/2,2,-force*(i?ratio:1-ratio)/s.length,'R'+c.index+' · cale '+(i+1),'fills'));
   }else{
    const cg=model.components.find(x=>x.id===c.id).x;
    const {x,width}=c.bearingSegment;
    const half=Math.min(cg-x,x+width-cg);
    add('G',owner,cg-half,cg+half,2,-force/(2*half),'R'+c.index+' · appui linéaire','fills');
   }
  }
 }
 for(const a of actions.filter(a=>a.id!=='G')){
  if(a.placement?.seismic){
   const {y,z,axis,sign,transfer}=a.placement;
   if(![y,z].every(Number.isFinite)||y<0||y>f.width||z<0||z>f.height||![0,1,2].includes(axis)||![-1,1].includes(sign)||a.unit!=='kN')
    throw Error('Vérifier les coordonnées et le sens du point sismique · '+a.name);
   const active=members.filter(m=>z>=0&&(m.post?z>=m.start-tolerance&&z<=m.end+tolerance:close(m.at,z)&&y>=m.start-tolerance&&y<=m.end+tolerance));
   const direct=active.find(m=>m.post&&close(m.at,y))??active.find(m=>!m.post);
   const value=Number(a.value)*sign;
   function apply(m,s,ratio){
    const position=Math.max(m.start,Math.min(m.end,s));
    lines.push({id:a.id,member:m.id,start:position,end:position,axis,value:value*ratio,source:a.name,point:true});
   }
   if(direct)apply(direct,direct.post?z:y,1);
   else{
    const left=active.filter(m=>m.post&&m.at<y).sort((a,b)=>b.at-a.at)[0];
    const right=active.filter(m=>m.post&&m.at>y).sort((a,b)=>a.at-b.at)[0];
    if(transfer!=='posts'||!left||!right)throw Error('Point sismique hors ossature · confirmer le transfert aux deux montants voisins ou choisir un point sur l’ossature.');
    const ratio=(y-left.at)/(right.at-left.at);
    apply(left,z,1-ratio);apply(right,z,ratio);
   }
   seismicPoints.push({id:a.id,y,z,axis,value});
   continue;
  }
  if(a.placement?.fullWidth){
   const {height,sign}=a.placement;
   if(!Number.isFinite(height)||height<0||height>f.height||![-1,1].includes(sign)||a.unit!=='kN/m')
    throw Error('Vérifier la hauteur et le sens du garde-corps · '+a.name);
   const active=members.filter(m=>m.post&&height>=m.start-tolerance&&height<=m.end+tolerance).sort((a,b)=>a.at-b.at);
   if(active[0]?.id!=='left'||active.at(-1)?.id!=='right')
    throw Error('Les deux montants de rive doivent être présents à la hauteur du garde-corps.');
   const q=Number(a.value)*sign;
   fullWidthLoads.push({id:a.id,height,width:f.width,value:q,axis:0});
   for(const [i,m] of active.entries()){
    const left=i?(active[i-1].at+m.at)/2:0;
    const right=i<active.length-1?(m.at+active[i+1].at)/2:f.width;
    const position=Math.max(m.start,Math.min(m.end,height));
    lines.push({id:a.id,member:m.id,start:position,end:position,axis:0,value:q*(right-left),source:a.name,point:true,fullWidth:true});
   }
   continue;
  }
  if(a.placement){
   const {member,axis,sign,start,end}=a.placement;
   const m=members.find(m=>m.id===member),point=a.unit==='kN';
   const from=m?.start+start,to=point?from:m?.start+end;
   if(!m||![0,1,2].includes(axis)||![-1,1].includes(sign)||!Number.isFinite(start)||(!point&&!Number.isFinite(end))||!Number.isFinite(from)||!Number.isFinite(to)||start<0||to>m.end+tolerance||(!point&&to<=from))
    throw Error('Position de charge à vérifier · '+a.name);
   if(point)lines.push({id:a.id,member,start:from,end:from,axis,value:Number(a.value)*sign,source:a.name,point:true});
   else add(a.id,member,from,to,axis,Number(a.value)*sign,a.name);
   continue;
  }
  if(a.unit!=='kN/m²'||!Number.isFinite(Number(a.value))||String(a.value).trim()==='')
   throw Error('Action sans pression surfacique valide · '+a.name);
  const pressure=Number(a.value);
  for(const c of model.cells){
   const [left,right,bottom,top]=c.id.split('|');
   if(!model.postMap[left]||!model.postMap[right]||!model.beamMap[bottom]||!model.beamMap[top])
    throw Error('R'+c.index+' · les quatre côtés doivent être reliés à l’ossature.');
   const h=c.height,w=c.width;
   // Uniform equivalents preserve the resultant of the 45° tributary areas on each edge.
   const narrow=Math.min(h,w), side=h*narrow/2-narrow**2/4, rail=w*narrow/2-narrow**2/4;
   for(const id of [left,right])add(a.id,id,c.y,c.y+h,0,pressure*side/h,'R'+c.index);
   for(const id of [bottom,top])add(a.id,id,c.x,c.x+w,0,pressure*rail/w,'R'+c.index);
  }
 }
 return {model,members,lines,fullWidthLoads,seismicPoints};
}

export function analyseFacade(f,basis,profiles,terms){
 const {members,lines}=basis;
 const memberProfiles=members.map(member=>{
  const profile=profiles.find(item=>item.id===member.ref);
  try{return profileAtMemberLength(profile,(member.end-member.start)*1000);}
  catch(error){throw Error(member.name+' · '+(profile?.name??'Profilé à sélectionner')+' · '+error.message);}
 });
 const missingTorsion=members.filter((_,i)=>!positive(torsionConstant(memberProfiles[i]))).map(member=>member.name);
 const torsion=missingTorsion.length===0;
 const nodes=[],pieces=[],supports=[],pointLoads=[];
 const node=(y,z)=>{
  const old=nodes.findIndex(v=>close(v[1],y)&&close(v[2],z));
  if(old>=0)return old;
  nodes.push([0,y,z]);
  return nodes.length-1;
 };
 const intersects=(m,t)=>m.post!==t.post&&t.at>=m.start-tolerance&&t.at<=m.end+tolerance&&m.at>=t.start-tolerance&&m.at<=t.end+tolerance;
 const released=new Map();
 let extraDofs=0;
 // A released component adds a relative displacement in the selected junction basis.
 const junctionTerms=(m,n,i)=>{
  const terms=[[n*6+i,1]];
  const [,y,z]=nodes[n];
  if(m.post||!close(m.at,z))return terms;
  const post=members.find(p=>p.post&&close(p.at,y)&&intersects(m,p));
  if(!post)return terms;
  const key=post.id+'|'+m.id,free=f.junctions?.[key];
  if(!free?.length)return terms;
  const frame=junctionFrame(f,key);
  const reference=frame==='post'?post:frame==='rail'?m:null;
  const axes=reference?localAxes(reference.post,Number(reference.rotation)||0):[[1,0,0],[0,1,0],[0,0,1]];
  const offset=i-i%3;
  for(const [j,axis] of axes.entries()){
   const factor=axis[i%3], component=offset+j;
   if(Math.abs(factor)<1e-12||!free.includes(locks[component]))continue;
   const dof=key+'|'+component;
   if(!released.has(dof))released.set(dof,extraDofs++);
   terms.push([-(released.get(dof)+1),factor]);
  }
  return terms;
 };
 const supportOn=(m,a)=>close(m.at,m.post?a.x:a.y)||(m.post&&(m.id==='left'&&close(a.x,0)||m.id==='right'&&close(a.x,f.width)))||(!m.post&&(m.id==='bottom'||m.id==='top')&&close(a.y,m.y));
 const position=(m,a)=>m.post?a.y:a.x;
 const endpoints=(m,a)=>Math.abs(position(m,a))<tolerance?m.start:close(position(m,a),m.post?f.height:f.width)?m.end:position(m,a);
 const anchors=(f.supports??[]).map(a=>{
  const candidates=members.filter(m=>supportOn(m,a)&&endpoints(m,a)>=m.start-tolerance&&endpoints(m,a)<=m.end+tolerance);
  if(!candidates.length)throw Error('Attache hors axe de profilé · '+a.name);
  const post=candidates.find(m=>m.post),rail=candidates.find(m=>!m.post);
  if(post&&(close(a.y,post.start)||close(a.y,post.end)||close(a.y,0)||close(a.y,f.height)))
   return {...a,member:post,yModel:post.at,zModel:endpoints(post,a)};
  if(post&&rail&&intersects(post,rail))return {...a,yModel:post.at,zModel:rail.at,member:post};
  if(candidates.length!==1)throw Error('Position d’attache ambiguë · '+a.name);
  const [m]=candidates;
  return {...a,member:m,yModel:m.post?m.at:endpoints(m,a),zModel:m.post?endpoints(m,a):m.at};
 });
 const explicitAnchors=anchors.slice();
 for(const m of members.filter(member=>member.post)){
  for(const [end,label] of [['start','Pied'],['end','Tête']]){
   const blocked=m.endLocks?.[end];
   const overridden=explicitAnchors.some(a=>close(a.yModel,m.at)&&close(a.zModel,m[end]));
   if(blocked?.length&&!overridden)anchors.push({name:label+' · '+m.name,locks:blocked,member:m,yModel:m.at,zModel:m[end]});
  }
 }
 for(const [i,m] of members.entries()){
  const profile=memberProfiles[i];
  let props;
  try{props=section(profile,{torsion})}catch(error){throw Error(m.name+' · '+(profile?.name??'Profilé à sélectionner')+' · '+error.message)}
  const loads=lines.filter(l=>l.member===m.id&&terms[l.id]);
  for(const l of loads.filter(l=>l.point))pointLoads.push({...l,member:m,node:m.post?node(m.at,l.start):node(l.start,m.at)});
  const points=[m.start,m.end,...members.filter(t=>intersects(m,t)).map(t=>t.at),...loads.flatMap(l=>[l.start,l.end])];
  for(const a of anchors){
   const at=m.post?a.yModel:a.zModel,p=m.post?a.zModel:a.yModel;
   if(close(m.at,at)&&p>=m.start-tolerance&&p<=m.end+tolerance)points.push(p);
  }
  const sorted=points.sort((a,b)=>a-b).filter((p,i,all)=>!i||!close(p,all[i-1]));
  for(let i=1;i<sorted.length;i++){
   const start=sorted[i-1],end=sorted[i],L=end-start;
   const ends=[start,end].map(p=>m.post?node(m.at,p):node(p,m.at));
   const axes=localAxes(m.post,Number(m.rotation)||0);
   const T=Array.from({length:12},(_,r)=>Array.from({length:12},(_,c)=>Math.floor(r/3)===Math.floor(c/3)?axes[r%3][c%3]:0));
   const k=stiffness(L,props);
   const applied=loads.filter(l=>!l.point&&l.start<end-tolerance&&l.end>start+tolerance).map(l=>({start:Math.max(start,l.start)-start,end:Math.min(end,l.end)-start,vector:[0,1,2].map(axis=>axis===l.axis?l.value*terms[l.id]:0)}));
   pieces.push({member:m.id,ends,L,T,k,load:loadVector(axes,L,applied),applied,props,start,end});
  }
 }
 if(nodes.length>180)throw Error('Le modèle dépasse la capacité de calcul de cette version (180 nœuds).');
 const anchorNodes=anchors.map(a=>nodes.findIndex(v=>close(v[1],a.yModel)&&close(v[2],a.zModel)));
 for(const p of pieces){
  const m=members.find(m=>m.id===p.member);
  p.dofs=p.ends.flatMap(n=>locks.map((_,i)=>junctionTerms(m,n,i)));
 }
 const pointDofs=pointLoads.map(l=>junctionTerms(l.member,l.node,l.axis));
 const base=nodes.length*6, resolveDof=i=>i<0?base-i-1:i;
 const K=matrix(base+extraDofs),F=Array(K.length).fill(0);
 for(const p of pieces){
  p.dofs=p.dofs.map(terms=>terms.map(([i,value])=>[resolveDof(i),value]));
  const kT=p.k.map(row=>row.map((_,i)=>dot(row,p.T.map(t=>t[i]))));
  p.dofs.forEach((row,i)=>{
   const column=p.T.map(t=>t[i]);
   const load=dot(column,p.load);
   for(const [r,weight] of row)F[r]+=weight*load;
   p.dofs.forEach((col,j)=>{
    const stiffness=dot(column,kT.map(t=>t[j]));
    for(const [r,wi] of row)for(const [c,wj] of col)K[r][c]+=wi*stiffness*wj;
   });
  });
 }
 pointLoads.forEach((l,i)=>{
  for(const [dof,weight] of pointDofs[i])F[resolveDof(dof)]+=weight*l.value*terms[l.id];
 });
 const restrained=new Set();
 for(const [index,a] of anchors.entries()){
  const n=anchorNodes[index];
  if(n<0)throw Error('Attache non raccordée · '+a.name);
  const blocked=supportLocks(a).map(d=>locks.indexOf(d)).filter(i=>i>=0);
  const dofs=locks.map((_,i)=>n*6+i);
  if(blocked.some(i=>restrained.has(dofs[i])))throw Error('Attaches superposées avec un même blocage · '+a.name);
  blocked.forEach(i=>restrained.add(dofs[i]));
  supports.push({name:a.name,n,blocked,dofs});
 }
 const descriptions=['translation X','translation Y','translation Z','rotation X','rotation Y','rotation Z'];
 const describe=dof=>{
  if(dof>=base){
   const [key]=[...released].find(([,value])=>value===dof-base)??[''];
   const [post,rail,i]=key.split('|');
   const frame=junctionFrame(f,post+'|'+rail);
   const movement=frame==='post'||frame==='rail'?descriptions[i].toLowerCase()+' (local '+(frame==='post'?'du montant':'de la traverse')+')':descriptions[i];
   return movement+' à la jonction '+[post,rail].map(id=>members.find(m=>m.id===id)?.name??id).join(' / ');
  }
  const [,y,z]=nodes[Math.floor(dof/6)];
  const names=[...new Set(pieces.filter(p=>p.ends.includes(Math.floor(dof/6))).map(p=>members.find(m=>m.id===p.member)?.name??p.member))];
  const metres=v=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:4}).format(v);
  return descriptions[dof%6]+' au nœud Y = '+metres(y)+' m, Z = '+metres(z)+' m'+(names.length?' ('+names.join(' / ')+')':'');
 };
 const releasedRotations=new Set([...released].filter(([key])=>Number(key.split('|').at(-1))>=3)
  .map(([,index])=>base+index));
 const freeSpins=new Set();
 const memberNodes=new Map(members.map(member=>[member.id,new Set()]));
 for(const piece of pieces)for(const n of piece.ends)memberNodes.get(piece.member).add(n);
 function relativeSpin(rail,n,spin){
  const directions=new Map();
  for(const [axis,i] of [3,4,5].entries()){
   const terms=pieces.find(piece=>piece.member===rail.id&&piece.ends.includes(n));
   const at=terms.ends.indexOf(n)*6+i;
   for(const [id,value] of terms.dofs[at].slice(1)){
    if(!directions.has(id))directions.set(id,[0,0,0]);
    directions.get(id)[axis]=value;
   }
  }
  const remainder=spin.slice(),entries=[];
  for(const [id,axis] of directions){
   const value=dot(axis,spin);
   if(Math.abs(value)>1e-12)entries.push([id,value]);
   axis.forEach((component,j)=>{remainder[j]-=component*value;});
  }
  return Math.hypot(...remainder)<1e-10?entries:null;
 }
 const baseSpin=(n,spin)=>spin.flatMap((value,i)=>Math.abs(value)>1e-12?[[n*6+3+i,value]]:[]);
 function useSpin(entries){
  if(!entries?.length||entries.some(([i])=>restrained.has(i)||freeSpins.has(i)))return;
  // Remove a numerical reference only for a torsional mode with no stiffness or load work.
  if(K.some(row=>{
   const terms=entries.map(([j,v])=>row[j]*v);
   return Math.abs(terms.reduce((sum,v)=>sum+v,0))>1e-9*Math.max(1,terms.reduce((sum,v)=>sum+Math.abs(v),0));
  }))return;
  const work=entries.reduce((sum,[i,v])=>sum+F[i]*v,0);
  if(Math.abs(work)>1e-10)return;
  const datum=entries.reduce((best,item)=>Math.abs(item[1])>Math.abs(best[1])?item:best);
  freeSpins.add(datum[0]);
 }
 for(const rail of members.filter(member=>!member.post)){
  const spin=localAxes(false,Number(rail.rotation)||0)[0];
  const rotations=[...memberNodes.get(rail.id)].map(n=>
   members.some(post=>post.post&&memberNodes.get(post.id).has(n))?relativeSpin(rail,n,spin):baseSpin(n,spin));
  if(torsion){
   if(rotations.every(Boolean))useSpin(rotations.flat());
  }else rotations.forEach(useSpin);
 }
 if(!torsion){
  for(const post of members.filter(member=>member.post)){
   const spin=localAxes(true,Number(post.rotation)||0)[0];
   for(const n of memberNodes.get(post.id)){
    const adjustments=members.filter(rail=>!rail.post&&memberNodes.get(rail.id).has(n))
     .map(rail=>relativeSpin(rail,n,spin.map(value=>-value)));
    if(adjustments.every(Boolean))useSpin([...baseSpin(n,spin),...adjustments.flat()]);
   }
  }
 }
 const free=F.map((_,i)=>i).filter(i=>!restrained.has(i)&&!freeSpins.has(i)&&
  (torsion||F[i]!==0||!(i<base?i%6>=3:releasedRotations.has(i))||K[i].some(value=>value!==0)));
 let u;
 try{u=solve(K,F,free,describe);}
 catch(error){
  if(torsion)throw error;
  throw Object.assign(new Error('Modèle sans torsion non résolu. '+error.message+' Renseigner J pour calculer avec la torsion.'),{code:error.code});
 }
 const reactions=supports.map(a=>({...a,values:locks.map((_,i)=>a.blocked.includes(i)?dot(K[a.dofs[i]],u)-F[a.dofs[i]]:0)}));
 for(const p of pieces){
  const d=p.T.map(row=>dot(row,p.dofs.map(terms=>terms.reduce((sum,[i,weight])=>sum+weight*u[i],0))));
  const force=p.k.map((row,i)=>dot(row,d)-p.load[i]);
  const q=[0,1,2].map(i=>p.applied.reduce((s,l)=>s+p.T[i][0]*l.vector[0]+p.T[i][1]*l.vector[1]+p.T[i][2]*l.vector[2],0));
  const extrema=[0,p.L,q[1]?-force[1]/q[1]:0,q[2]?-force[2]/q[2]:0].filter(x=>x>=0&&x<=p.L);
  const effortAt=x=>[-force[0]-q[0]*x,-force[1]-q[1]*x,-force[2]-q[2]*x,-force[3],-force[4]-force[2]*x-q[2]*x*x/2,-force[5]+force[1]*x+q[1]*x*x/2];
  p.effortStations=extrema;
  p.efforts=extrema.map(effortAt);
  p.effortCurve=Array.from({length:17},(_,i)=>effortAt(p.L*i/16));
  const axes=p.T.slice(0,3).map(row=>row.slice(0,3));
  const globalAt=x=>{
   const e=effortAt(x);
   return [0,3].flatMap(offset=>[0,1,2].map(i=>axes.reduce((sum,axis,j)=>sum+axis[i]*e[offset+j],0)));
  };
  const a=globalAt(0),mid=globalAt(p.L/2),b=globalAt(p.L);
  const roots=a.map((v,i)=>{
   const quadratic=2*(v+b[i]-2*mid[i]);
   return quadratic===0?NaN:-(b[i]-v-quadratic)/(2*quadratic);
  }).filter(t=>t>0&&t<1);
  p.globalEffortStations=[0,p.L,...roots.map(t=>t*p.L)];
  p.globalEfforts=p.globalEffortStations.map(globalAt);
  p.globalEffortCurve=Array.from({length:17},(_,i)=>globalAt(p.L*i/16));
  p.displacements=Array.from({length:17},(_,i)=>{
   const t=i/16,h=[1-3*t*t+2*t**3,p.L*t*(1-t)**2,3*t*t-2*t**3,p.L*t*t*(t-1)];
   const correction=t*t*(1-t)**2*p.L**4/24;
   const local=[d[0]*(1-t)+d[6]*t+q[0]*p.L**2*t*(1-t)/(2*p.props.EA),
    dot(h,[d[1],d[5],d[7],d[11]])+(q[1]*p.props.EIy-q[2]*p.props.EIyz)*correction/(p.props.EIz*p.props.EIy-p.props.EIyz**2),
    dot(h,[d[2],-d[4],d[8],-d[10]])+(q[2]*p.props.EIz-q[1]*p.props.EIyz)*correction/(p.props.EIz*p.props.EIy-p.props.EIyz**2)];
   return [0,1,2].map(j=>dot(local,[p.T[0][j],p.T[1][j],p.T[2][j]]));
  });
 }
 return {nodes,pieces,reactions,members,torsion,missingTorsion};
}


export function facadeStability(facade,profiles=[]){
 try{
  const basis=facadeLoads(facade,[]);
  const result=analyseFacade(facade,basis,profiles,{});
  return {state:'stable',message:result.torsion?
   'Aucun mouvement libre détecté avec les profils, attaches et jonctions définis.' :
   'Aucun mouvement libre détecté dans le même modèle sans torsion que le calcul statique.'};
 }catch(error){
  return {state:error.code==='FRAME_UNSTABLE'?'unstable':'pending',message:error.message};
 }
}
