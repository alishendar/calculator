import {polygonProperties} from './geometry.mjs';
// V, thickness, inside radius, 90° bend deduction, neutral factor, minimum leg.
const rows={
 steel:[[10,1,1.5,2.1,.37,7.5],[12,1,2,2.2,.42,8.5],[10,1.5,1.5,2.8,.37,8],[12,1.5,1.5,3,.3,9],[16,1.5,2.5,3.2,.37,11.5],[12,2,1.75,3.6,.37,9.5],[16,2,2.25,3.8,.37,12],[16,2.5,2,4.6,.37,12.5],[24,2.5,3,4.8,.38,18],[16,3,2.75,5.3,.4,13],[24,3,3.5,5.7,.38,18.5],[24,4,3,7,.41,19.5],[32,4,3.5,7.6,.31,24],[40,5,5,9,.4,30],[40,6,6,12,.28,31]],
 inox:[[10,1,1.75,2.2,.37,7.5],[12,1,2,2.4,.32,8.5],[10,1.5,1.75,3,.32,8],[12,1.5,2,3.2,.29,9],[16,1.5,2.5,3.4,.28,11.5],[12,2,2.5,3.8,.4,9.5],[16,2,3,4.3,.35,12],[16,2.5,2,4.8,.31,12.5],[24,2.5,3,5.2,.28,18],[16,3,3.5,5.7,.38,13],[24,3,4.5,6.2,.28,18.5],[24,4,3.5,7.4,.34,19.5],[32,4,4.5,7.8,.27,24],[40,5,6,10,.33,30],[40,6,6,12,.28,31]],
 alu:[[10,1,1.5,2.05,.41,7.5],[12,1,2,2.2,.42,8.5],[10,1.5,1,2.5,.4,8],[12,1.5,1,2.5,.4,9],[16,1.5,1.5,2.6,.5,11.5],[12,2,1.5,3.2,.46,9.5],[16,2,1.5,3.4,.44,12],[16,2.5,2,4,.49,12.5],[24,2.5,2.25,4.2,.45,18],[12,3,2,4.8,.44,10.5],[16,3,2.5,4.8,.48,13],[24,3,2.5,5,.45,18.5],[24,4,3,6.5,.48,19.5],[32,4,3.5,6.8,.43,24],[32,5,4,7.9,.49,25],[40,5,4,8.1,.46,30],[40,6,6,10.6,.42,31]]
};
export const foldFamily=material=>material?.startsWith('1.')?'inox':['5005','6060T6','6060T66','6082T6'].includes(material)?'alu':'steel';
export const tooling=material=>rows[foldFamily(material)].map((r,i)=>({id:String(i),V:r[0],t:r[1],ri:r[2],BD:r[3],k:r[4],min:r[5]}));
const generalT=[1,1.5,2,2.5,3,4,5,6],generalL=[7.5,11.5,12,12.5,18.5,19.5,30,31];
const uTable={1:[[14,14],[17,20],[19,30],[20,35],[20,40],[22,50],[32,60],[45,70],[55,80]],2:[[16,14],[17,20],[19,30],[20,35],[20,40],[22,50],[32,60],[45,70],[55,80]],3:[[18,20],[19,20],[21,30],[22,35],[22,40],[24,50],[34,60],[47,70],[57,80]],4:[[24,35],[24,40],[26,50],[36,60],[49,70],[59,80]],5:[[35,50],[40,60],[51,70],[61,80]],6:[[40,60],[53,70],[63,80]]};
// The internal U of an omega must clear the same workshop envelope as a U section.
export function omegaClearance({H,B},t){
 const limits=uTable[t===1.5?2:t===2.5?3:t];
 if(!limits)return null;
 const maxH=Math.max(0,...limits.filter(([minB])=>B>=minB).map(([,height])=>height));
 if(H<=maxH)return '';
 const minB=limits.find(([,height])=>H<=height)?.[0];
 return ['H = '+H+' mm','B = '+B+' mm','t = '+t+' mm',
  maxH?'H ≤ '+maxH+' mm':'B ≥ '+limits[0][0]+' mm',
  minB&&minB>B?'B ≥ '+minB+' mm (H = '+H+' mm)':''].filter(Boolean).join(' · ');
}
const closedT=[1,2,3,4,5],closedA=[24,26,30,40,54],closedB=[15,16,18,28,40],closedC=[11,12,13,20,30],closedD=[12,12,14,16,19];
export function makeFold(input,material){
 const {type='U',H=60,B=50,C=15}=input,tool=tooling(material).find(v=>v.id===String(input.tool??6));if(!tool)throw new Error('Choisissez un outillage de pliage complet.');
 const {t,ri}=tool,errors=[],family=foldFamily(material),idx=generalT.indexOf(t),min=Math.max(tool.min,family==='inox'&&t===4?24:generalL[idx]);
 if(![H,B,C].every(v=>Number.isFinite(v)&&v>0&&v<=2000))throw new Error('Dimensions pliées : valeurs positives, au plus 2 000 mm.');
 const legs=type==='L'?[H,B]:type==='U'?[H,B]:[H,B,C];if(legs.some(v=>v<min))errors.push(`Longueurs extérieures ≥ ${min} mm requises (géométrie et matrice M${tool.V}).`);
 if(['Z','OMEGA'].includes(type)){const ts=[1,1.5,2,3,4,5],vs=[12,13,14,21,28,40],i=ts.findIndex(v=>v>=t);if(i<0)errors.push('Limite de décalage non fournie à cette épaisseur.');else if(H<vs[i])errors.push(`Décalage H ≥ ${vs[i]} mm requis (ligne ${ts[i]} mm conservative).`);}
 if(type==='OMEGA'){
  const clearance=omegaClearance({H,B},t);
  if(clearance)errors.push('Oméga non pliable selon le tableau d’encombrement atelier. '+clearance+'.');
  if(clearance===null)errors.push('Tableau d’encombrement absent pour cette épaisseur.');
 }
 if(type==='U'&&!uTable[t===1.5?2:t===2.5?3:t]?.some(([a,b])=>B>=a&&H<=b))errors.push('U : couple largeur B / hauteur H hors du tableau d’encombrement fourni (H ≤ 80 mm).');
 if(type==='UC'){const i=closedT.findIndex(v=>v>=t);if(i<0)errors.push('U avec retours : tableau limité à t ≤ 5 mm.');else{if(B<closedA[i]||H<closedB[i]||C>closedC[i]||B-2*C<closedD[i])errors.push(`U avec retours : B≥${closedA[i]}, H≥${closedB[i]}, C≤${closedC[i]}, ouverture B−2C≥${closedD[i]} mm (ligne ${closedT[i]} mm).`);}}
 if(errors.length)throw new Error(errors.join(' '));
 const left=-(B-t)/2,right=(B-t)/2,bottom=t/2,top=H-t/2;let v;
 switch(type){case'L':v=[[t/2,H],[t/2,t/2],[B,t/2]];break;case'Z':v=[[t-C,top],[t/2,top],[t/2,bottom],[B,bottom]];break;case'OMEGA':v=[[-B/2-C,bottom],[left,bottom],[left,top],[right,top],[right,bottom],[B/2+C,bottom]];break;case'UC':v=[[-B/2+C,top],[left,top],[left,bottom],[right,bottom],[right,top],[B/2-C,top]];break;default:v=[[left,H],[left,bottom],[right,bottom],[right,H]];}
 const R=ri+t/2,path=[v[0]],directions=v.slice(1).map((b,i)=>{const a=v[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<2*R&&i>0&&i<v.length-2)throw new Error('Les rayons de pliage se chevauchent : augmentez les dimensions.');return [(b[0]-a[0])/l,(b[1]-a[1])/l];});
 for(let i=1;i<v.length-1;i++){
  const a=directions[i-1],b=directions[i],q=v[i],cross=a[0]*b[1]-a[1]*b[0],start=[q[0]-R*a[0],q[1]-R*a[1]],center=[start[0]-cross*R*a[1],start[1]+cross*R*a[0]],angle=Math.atan2(start[1]-center[1],start[0]-center[0]);path.push(start);
  for(let j=1;j<=24;j++)path.push([center[0]+R*Math.cos(angle+cross*j*Math.PI/48),center[1]+R*Math.sin(angle+cross*j*Math.PI/48)]);
 }
 path.push(v.at(-1));
 // Strip boundary: offset the sampled circular midline, square end cuts.
 const offset=sign=>path.map((q,i)=>{let normals=[];for(const j of [i-1,i])if(j>=0&&j<path.length-1){const a=path[j],b=path[j+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l>1e-9)normals.push([-(b[1]-a[1])/l,(b[0]-a[0])/l]);}const n=normals.reduce((a,b)=>[a[0]+b[0],a[1]+b[1]],[0,0]),d=normals.length===2?1+normals[0][0]*normals[1][0]+normals[0][1]*normals[1][1]:1;return [q[0]+sign*t/2*n[0]/d,q[1]+sign*t/2*n[1]/d];});
 const loop=[...offset(1),...offset(-1).reverse()],g=polygonProperties(loop),center=q=>[q[0]-g.cy,q[1]-g.cz],boundary=loop.map(center),midline=path.map(center),ys=boundary.map(v=>v[0]),zs=boundary.map(v=>v[1]),yMin=Math.min(...ys),yMax=Math.max(...ys),zMin=Math.min(...zs),zMax=Math.max(...zs),length=path.slice(1).reduce((z,v,i)=>z+Math.hypot(v[0]-path[i][0],v[1]-path[i][1]),0),nb=v.length-2;
 const p={shape:'FOLD',family:'Tôle pliée',name:`Tôle ${type} · ${H}×${B}×${t}`,A:g.A/100,Iy:g.Iy/1e4,Iz:g.Iz/1e4,Iyz:g.Iyz/1e4,Wy:g.Iy/Math.max(Math.abs(zMin),Math.abs(zMax))/1000,Wz:g.Iz/Math.max(Math.abs(yMin),Math.abs(yMax))/1000,K:length*t**3/3/1e4,h:zMax-zMin,b:yMax-yMin,t,r:ri+t,ri,Avy:g.A/100,Avz:g.A/100,boundary,midline,yMin,yMax,zMin,zMax,fold:{...input,type,H,B,C,tool:tool.id,materialFamily:family},fabrication:{...tool,bends:nb,min,angle:90,developed:length-nb*R*Math.PI/2+nb*(ri+tool.k*t)*Math.PI/2}};
 p.flatFaces=directions.flatMap(([dy,dz],i)=>[-1,1].map(sign=>{
  const a=v[i],b=v[i+1],start=i?R:0,end=i<directions.length-1?R:0;
  const offset=[-sign*t*dz/2,sign*t*dy/2];
  return {id:i+':'+sign,a:center([a[0]+dy*start+offset[0],a[1]+dz*start+offset[1]]),
   b:center([b[0]-dy*end+offset[0],b[1]-dz*end+offset[1]])};
 })).filter(face=>Math.hypot(face.a[0]-face.b[0],face.a[1]-face.b[1])>1e-6);
 const flow=foldShear(p);p.shearCenter={y:flow.centerY,z:flow.centerZ};return p;
}
const cache=new WeakMap();
export function foldShear(p){
 if(cache.has(p))return cache.get(p);
 const path=p.midline,t=p.t,segments=path.slice(1).map((b,i)=>{const a=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return {a,b,l,dy:(b[0]-a[0])/l,dz:(b[1]-a[1])/l,y:(a[0]+b[0])/2,z:(a[1]+b[1])/2};}),area=segments.reduce((s,v)=>s+v.l*t,0),cy=segments.reduce((s,v)=>s+v.y*v.l*t,0)/area,cz=segments.reduce((s,v)=>s+v.z*v.l*t,0)/area;
 let Iy=0,Iz=0,Iyz=0;for(const v of segments){const y=v.y-cy,z=v.z-cz;Iy+=t*v.l*(z*z+(v.b[1]-v.a[1])**2/12);Iz+=t*v.l*(y*y+(v.b[0]-v.a[0])**2/12);Iyz+=t*v.l*(y*z+(v.b[0]-v.a[0])*(v.b[1]-v.a[1])/12);}
 const D=Iy*Iz-Iyz*Iyz;let prev=[0,0];for(const v of segments){v.q0=[...prev];v.dq=[-t*(Iy*(v.y-cy)-Iyz*(v.z-cz))/D,-t*(-Iyz*(v.y-cy)+Iz*(v.z-cz))/D];v.q=v.q0.map((q,j)=>q+v.dq[j]*v.l/2);prev=v.q0.map((q,j)=>q+v.dq[j]*v.l);}
 const R=[[0,0],[0,0]];for(const v of segments)for(let j=0;j<2;j++){R[0][j]+=v.q[j]*v.dy*v.l;R[1][j]+=v.q[j]*v.dz*v.l;}const det=R[0][0]*R[1][1]-R[0][1]*R[1][0],inv=[[R[1][1]/det,-R[0][1]/det],[-R[1][0]/det,R[0][0]/det]];
 for(const v of segments)for(const key of ['q0','dq','q']){const a=v[key];v[key]=[a[0]*inv[0][0]+a[1]*inv[1][0],a[0]*inv[0][1]+a[1]*inv[1][1]];}
 const torque=[0,0];for(const v of segments)for(let j=0;j<2;j++)torque[j]+=v.q[j]*(v.y*v.dz-v.z*v.dy)*v.l;
 const kit={centerY:torque[1],centerZ:-torque[0],segments,stress(Vy,Vz,y,z){let best;for(const v of segments){const u=Math.max(0,Math.min(v.l,(y-v.a[0])*v.dy+(z-v.a[1])*v.dz)),dist=Math.hypot(y-v.a[0]-u*v.dy,z-v.a[1]-u*v.dz);if(!best||dist<best.dist)best={v,u,dist};}const {v,u}=best,q=(v.q0[0]+v.dq[0]*u)*Vy*1000+(v.q0[1]+v.dq[1]*u)*Vz*1000;return {Y:q/t*v.dy,Z:q/t*v.dz};}};cache.set(p,kit);return kit;
}
