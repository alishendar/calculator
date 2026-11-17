import {section,stiffness,solve,loadVector} from './facade-analysis.mjs';
import {profileAtMemberLength} from './profile-dxf/studio-record.mjs';

export const cornerKind='Élément d’angle 3D';
export const dofs=['uX','uY','uZ','θX','θY','θZ'];
export const nodesNames=['Angle bas','Face A bas','Face B bas','Angle haut','Face A haut','Face B haut'];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const pairs=[[0,3],[1,4],[2,5],[1,0],[0,2],[4,3],[3,5]];
export const barsNames=['Montant d’angle','Montant A','Montant B','Traverse A basse','Traverse B basse','Traverse A haute','Traverse B haute'];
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
 return {nodes,bars,reactions,displacements:nodes.map((_,i)=>u.slice(i*6,i*6+3).map(v=>v*1000))};
}
