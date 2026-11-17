import {sectionFaceWidth} from './sections/sketch.mjs';
import {defaultFacade,facadeModel,GRAVITY} from './facade-model.mjs';
import {supportLocks} from './facade-editor.mjs';
import {section,stiffness,solve,loadVector} from './facade-analysis.mjs';
import {profileAtMemberLength} from './profile-dxf/studio-record.mjs';

export const cornerKind='Élément d’angle 3D';
export const dofs=['uX','uY','uZ','θX','θY','θZ'];
export const nodesNames=['Angle bas','Face A bas','Face B bas','Angle haut','Face A haut','Face B haut'];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const pairs=[[0,3],[1,4],[2,5],[1,0],[0,2],[4,3],[3,5]];
export const barsNames=['Montant d’angle','Montant A','Montant B','Traverse A basse','Traverse B basse','Traverse A haute','Traverse B haute'];
const lockKeys=['ux','uy','uz','rx','ry','rz'];
const faceIndices={A:{members:[0,1,3,5],nodes:[0,1,3,4]},B:{members:[0,2,4,6],nodes:[0,2,3,5]}};

// Face Y runs from the corner outwards. Face X is perpendicular to the face.
function faceAxisMap(face,angle){
 if(face==='A')return [1,0,2,4,3,5];
 if(Math.abs(angle-90)<1e-8)return [0,1,2,3,4,5];
 return null;
}
function transformLocks(locks,map){
 if(map)return locks.map(i=>map[i]);
 if(locks.includes(0)!==locks.includes(1)||locks.includes(3)!==locks.includes(4))return null;
 return [...locks];
}

export function cornerFace(config,face){
 const width=config['width'+face]/1000,height=config.height/1000;
 if(config.faces?.[face])return {...structuredClone(config.faces[face]),width,height};
 const f=defaultFacade(),indices=faceIndices[face];
 f.width=width;
 f.height=height;
 f.posts[1].x=width;
 f.beams[1].y=height;
 [...f.posts,...f.beams].forEach((member,i)=>{
  member.ref=config.profiles?.[indices.members[i]]??'';
  member.rotation=config.rotations?.[indices.members[i]]??0;
 });
 indices.nodes.forEach((node,i)=>{
  if(face==='B'&&i%2===0)return;
  const global=config.supports?.[node]??[];
  if(!global.length)return;
  const local=transformLocks(global,faceAxisMap(face,config.angle));
  const locks=(local??global).map(j=>lockKeys[j]);
  f.supports.push({
   id:'a'+(node+1),name:nodesNames[node],x:i%2?width:0,y:i>=2?height:0,
   locks,type:'custom',stiffness:1,carries:locks.includes('uz'),
   ...(local?{}:{legacyLocks:global,legacyAngle:config.angle})
  });
 });
 return f;
}

export function cornerReferences(config){
 if(!config?.faces)return {profiles:config?.profiles??[],fills:[]};
 const profiles=new Set(),fills=new Set();
 for(const f of Object.values(config.faces)){
  for(const member of [...f.posts,...f.beams])if(member.ref)profiles.add(member.ref);
  for(const fill of Object.values(f.fills))if(fill.ref)fills.add(fill.ref);
 }
 return {profiles:[...profiles],fills:[...fills]};
}

export function cornerPreview(config){
 const base=cornerGeometry(config);
 if(!config.faces)return base;
 const nodes=[],bars=[],theta=config.angle*Math.PI/180;
 for(const face of ['A','B']){
  const f=cornerFace(config,face),{posts,beams}=facadeModel(f);
  const direction=face==='A'?[1,0]:[Math.cos(theta),Math.sin(theta)];
  const point=(x,z)=>{
   nodes.push([x*direction[0],x*direction[1],z]);
   return nodes.length-1;
  };
  for(const p of posts){
   if(face==='B'&&p.id==='left')continue;
   bars.push({name:face+' · '+p.name,a:point(p.x,p.y0),b:point(p.x,p.y1)});
  }
  const stations=new Map(posts.map(post=>[post.id,post.x]));
  for(const b of beams){
   if(!stations.has(b.start)||!stations.has(b.end))continue;
   bars.push({name:face+' · '+b.name,a:point(stations.get(b.start),b.y),b:point(stations.get(b.end),b.y)});
  }
 }
 return {nodes,bars,showNodeNames:false};
}

export function cornerWeight(config,project){
 const entries=[];
 for(const face of ['A','B']){
  const f=cornerFace(config,face);
  for(const member of [...f.posts,...f.beams]){
   const profile=project.profiles.find(p=>p.id===member.ref);
   if(!profile)throw Error('Face '+face+' · Choisis le profilé de '+member.name+'.');
   const width=sectionFaceWidth(profile,member.rotation);
   if(width!==null)member.face=width/1000;
   else if(Object.hasOwn(member,'manualFace'))member.face=member.manualFace;
   if(!member.massMode||member.massMode==='project'){
    if(profile.mass==null||profile.mass===''||!Number.isFinite(Number(profile.mass))||Number(profile.mass)<=0)
     throw Error('Face '+face+' · Renseigne la masse du profilé '+profile.name+'.');
    member.value=Number(profile.mass);
    member.unit='kg/m';
   }
  }
  const bays=facadeModel(f);
  if(bays.issues.length)throw Error('Face '+face+' · '+bays.issues[0]);
  for(const cell of bays.cells){
   const fill=f.fills[cell.id];
   const record=project.fills.find(r=>r.id===fill?.ref);
   const mass=record?.mass!==''&&record?.mass!=null?record.mass:record?.glassMass;
   if(mass==null||mass===''||!Number.isFinite(Number(mass))||Number(mass)<0)
    throw Error('Face '+face+' · Renseigne le remplissage et sa masse pour R'+cell.index+'.');
   Object.assign(fill,{mode:'manual',value:Number(mass),unit:'kg/m²'});
  }
  const {components}=facadeModel(f);
  const post=components.find(row=>row.id==='left'&&row.type==='Montant');
  if(!post)throw Error('Face '+face+' · Montant d’angle manquant.');
  entries.push({post,ref:f.posts.find(m=>m.id==='left').ref,components,extra:f.extraPercent??0});
 }
 if(entries[0].ref!==entries[1].ref||Math.abs(entries[0].post.mass-entries[1].post.mass)>1e-6)
  throw Error('Utilise le même profilé et les mêmes paramètres de masse pour le montant d’angle des deux faces.');
 const rows=entries.map(({components,post,extra},i)=>{
  const sum=type=>components.filter(row=>row.type===type&&!(i===1&&row===post)).reduce((acc,row)=>acc+row.mass,0);
  const frame=sum('Montant')+sum('Traverse');
  const base=components.filter(row=>row.type!=='Complément'&&!(i===1&&row===post)).reduce((acc,row)=>acc+row.mass,0);
  const accessories=base*extra/100;
  return {frame,fills:base-frame,accessories,mass:base+accessories};
 });
 const total=rows.reduce((a,row)=>a+row.mass,0);
 return {rows,total,weight:total*GRAVITY/1000};
}

function analysisConfig(config){
 if(!config.faces)return config;
 const profiles=[],rotations=[],supports=nodesNames.map(()=>[]);
 const same=(a,b)=>Math.abs(a-b)<1e-8;
 for(const [face,indices] of Object.entries(faceIndices)){
  const f=cornerFace(config,face);
  const {posts,beams,issues}=facadeModel(f);
  if(issues.length)throw Error('Face '+face+' · '+issues[0]);
  if(posts.length!==2||beams.length!==2||Object.values(f.junctions??{}).some(locks=>locks.length))
   throw Error('Face '+face+' · le solveur 3D accepte uniquement les montants et traverses de rive avec des jonctions rigides.');
  [...posts,...beams].forEach((member,i)=>{
   const index=indices.members[i],rotation=Number(member.rotation??0);
   if(index===0&&face==='B'){
    if(profiles[0]!==member.ref||rotations[0]!==rotation)throw Error('Choisis le même profilé et la même rotation pour le montant d’angle sur les deux faces.');
   }else{
    profiles[index]=member.ref;
    rotations[index]=rotation;
   }
  });
  for(const support of f.supports){
   const position=[[0,0],[f.width,0],[0,f.height],[f.width,f.height]].findIndex(([x,z])=>same(support.x,x)&&same(support.y,z));
   const local=supportLocks(support).map(key=>lockKeys.indexOf(key));
   if(!local.length)continue;
   if(position<0)throw Error('Face '+face+' · '+support.name+' doit être placé à un des quatre coins pour le calcul 3D.');
   const legacy=support.legacyLocks,unchanged=legacy&&support.legacyAngle===config.angle&&
    legacy.length===local.length&&legacy.every(i=>local.includes(i));
   const global=unchanged?legacy:transformLocks(local,faceAxisMap(face,config.angle));
   if(!global)throw Error('Face '+face+' · le solveur ne gère pas ce blocage oblique pour '+support.name+'.');
   const node=indices.nodes[position];
   supports[node]=[...new Set([...supports[node],...global])];
  }
 }
 return {...config,profiles,rotations,supports};
}

export function cornerGeometry(config){
 const {widthA,widthB,height,angle}=config;
 if(![widthA,widthB,height].every(v=>Number.isFinite(v)&&v>0)||!(angle>0&&angle<180))
  throw Error('Renseigne des dimensions positives et un angle strictement compris entre 0° et 180°.');
 const theta=angle*Math.PI/180,points=[[0,0],[widthA/1000,0],[widthB*Math.cos(theta)/1000,widthB*Math.sin(theta)/1000]];
 const nodes=[0,height/1000].flatMap(z=>points.map(p=>[...p,z]));
 const bars=pairs.map(([a,b],i)=>{
  const d=nodes[b].map((v,j)=>v-nodes[a][j]),L=Math.hypot(...d),x=d.map(v=>v/L);
  const axisY=i<3?[1,0,0]:[0,0,1],axisZ=cross(x,axisY);
  const rotation=Number(config.rotations?.[i]??0)*Math.PI/180;
  const y=axisY.map((v,k)=>v*Math.cos(rotation)+axisZ[k]*Math.sin(rotation));
  return {a,b,L,i,name:barsNames[i],axes:[x,y,cross(x,y)],profile:config.profiles?.[i]};
 });
 return {nodes,bars};
}
export function analyseCorner(config,profiles,loads){
 config=analysisConfig(config);
 const {nodes,bars}=cornerGeometry(config);
 const K=Array.from({length:36},()=>Array(36).fill(0)),F=Array(36).fill(0);
 const blocked=new Set();
 for(const [n,locks] of (config.supports??[]).entries())
  for(const j of locks)blocked.add(n*6+j);
 for(const load of loads){
  if(!Number.isInteger(load.target)||!['node','bar'].includes(load.kind)||load.target<0||
     load.target>=(load.kind==='node'?nodes.length:bars.length)||load.values.length!==3||!load.values.every(Number.isFinite))
   throw Error('Vérifie les cibles et les composantes des charges.');
  if(load.kind==='node')load.values.forEach((v,i)=>{F[load.target*6+i]+=v;});
 }
 for(const bar of bars){
  const {a,b,L,axes,i}=bar;
  const profile=profiles.find(p=>p.id===bar.profile);
  try{bar.k=stiffness(L,section(profileAtMemberLength(profile,L*1000)));}
  catch(error){throw Error(bar.name+' · '+error.message);}
  bar.ids=[a,b].flatMap(n=>dofs.map((_,j)=>n*6+j));
  bar.T=Array.from({length:12},(_,r)=>Array.from({length:12},(_,c)=>Math.floor(r/3)===Math.floor(c/3)?axes[r%3][c%3]:0));
  const vector=[0,0,0];
  for(const load of loads.filter(l=>l.kind==='bar'&&l.target===i))
   load.values.forEach((v,j)=>{vector[j]+=v;});
  bar.load=loadVector(axes,L,[{start:0,end:L,vector}]);
  bar.q=axes.map(axis=>dot(axis,vector));
  const kt=bar.k.map(row=>bar.T.map((_,j)=>row.reduce((sum,v,k)=>sum+v*bar.T[k][j],0)));
  bar.ids.forEach((r,j)=>{
   F[r]+=bar.T.reduce((sum,row,k)=>sum+row[j]*bar.load[k],0);
   bar.ids.forEach((c,l)=>{K[r][c]+=bar.T.reduce((sum,row,k)=>sum+row[j]*kt[k][l],0);});
  });
 }
 const u=solve(K,F,F.map((_,i)=>i).filter(i=>!blocked.has(i)),i=>dofs[i%6]+' · '+nodesNames[Math.floor(i/6)]);
 const reactions=nodes.map((_,n)=>dofs.map((_,i)=>{
  const d=n*6+i;return blocked.has(d)?dot(K[d],u)-F[d]:0;
 }));
 for(const bar of bars){
  const displacement=bar.T.map(row=>dot(row,bar.ids.map(i=>u[i])));
  const force=bar.k.map((row,i)=>dot(row,displacement)-bar.load[i]),[qx,qy,qz]=bar.q;
  const extrema=[0,bar.L,qy?-force[1]/qy:0,qz?-force[2]/qz:0].filter(x=>x>=0&&x<=bar.L);
  const curve=x=>[-force[0]-qx*x,-force[1]-qy*x,-force[2]-qz*x,-force[3],
   -force[4]-force[2]*x-qz*x*x/2,-force[5]+force[1]*x+qy*x*x/2];
  bar.max=dofs.map((_,i)=>Math.max(...extrema.map(x=>Math.abs(curve(x)[i]))));
 }
 return {nodes,bars,reactions,supports:config.supports,displacements:nodes.map((_,i)=>u.slice(i*6,i*6+3).map(v=>v*1000))};
}
