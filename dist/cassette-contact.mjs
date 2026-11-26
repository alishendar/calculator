import {condenseSleeves} from './cassette-condensation.mjs?v=disque';
import {SheetBandMatrix} from './cassette-shell-band.mjs';

// Small-sliding, frictionless pin contact. Each sampled normal can transmit compression only.
// gap is the clearance between the sleeve and the tangent to the undeformed seat.
export function solveSleeveContact(K,F,supports,nodes,order,{radius,pinRadius,E,thickness,notchHeight},storage){
 const samples=[];
 for(const support of supports){
  const seat=support.z-(radius-pinRadius);
  const arc=support.patch.map(id=>{
   const [,y,z]=nodes[id],dy=y-support.y,dz=z-seat,length=Math.hypot(dy,dz);
   return {id,ny:dy/length,nz:Math.max(0,dz/length),angle:Math.atan2(Math.max(0,dz),dy)};
  }).sort((a,b)=>a.angle-b.angle);
  arc.forEach((p,i)=>{
   const width=((arc[i+1]?.angle??p.angle)-(arc[i-1]?.angle??p.angle))/2;
   samples.push({...p,support,iy:6*order[p.id]+1,iz:6*order[p.id]+2,
    gap:(radius-pinRadius)*(1-p.nz),k:200*E*thickness*width});
  });
 }
 // A single X datum removes free rigid translation along the sleeves. No force acts in X.
 const gauge=6*order[supports[0].node];
 const {S,load,index,recover}=condenseSleeves(K,F,samples.flatMap(s=>[s.iy,s.iz]),gauge,nodes,order,storage);
 for(const s of samples){s.iy=index(s.iy);s.iz=index(s.iz);}
 const loadNorm=F.reduce((sum,f)=>sum+Math.abs(f),0);
 const tolerance=Math.max(2e-7,loadNorm*2e-9);
 const gap=(s,u)=>s.gap+s.ny*u[s.iy]+s.nz*u[s.iz];
 const U=new Float64Array(S.n),T=new SheetBandMatrix(S.n,S.bw);
 let residual=0;
 for(let iter=0;iter<350;iter++){
  const grad=S.multiply(U);
  for(let j=0;j<S.n;j++)grad[j]-=load[j];
  for(const s of samples){
   s.opening=gap(s,U);
   s.compression=Math.max(0,-s.k*s.opening);
   grad[s.iy]-=s.ny*s.compression;grad[s.iz]-=s.nz*s.compression;
  }
  residual=grad.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
  if(residual<=tolerance){
   const sums=new Map(supports.map(s=>[s,{fy:0,fz:0,patch:[],penetration:0}]));
   for(const s of samples){
    if(!s.compression)continue;
    const re=sums.get(s.support);
    re.fy-=s.ny*s.compression;re.fz-=s.nz*s.compression;
    re.penetration=Math.max(re.penetration,-s.opening);
    re.patch.push({node:s.id,force:s.compression});
   }
   const reactions=supports.map(({patch,...support},i)=>{
    const {fy,fz,patch:contact,penetration}=sums.get(supports[i]);
    return {...support,fx:0,force:fy,fz,contact,penetration};
   });
   const sum=(field)=>reactions.reduce((t,r)=>t+r[field],0);
   const imbalance=[1,2].map((d,i)=>sum(['force','fz'][i])-F.reduce((v,f,k)=>v+(k%6===d?f:0),0));
   const full=recover(U),internal=K.multiply(full);
   if(samples.some(s=>full[6*order[s.id]+2]>notchHeight+radius-pinRadius))
    throw Error('Soulèvement au-delà de la retenue. L’engagement de la douille et le contact en grands déplacements sont à vérifier.');
   for(let j=0;j<F.length;j++)internal[j]-=F[j];
   for(const s of samples){const dof=6*order[s.id];internal[dof+1]-=s.ny*s.compression;internal[dof+2]-=s.nz*s.compression;}
   const fullResidual=internal.reduce((v,f)=>Math.max(v,Math.abs(f)),0);
   if(Math.max(fullResidual,...imbalance.map(Math.abs))>Math.max(.002,loadNorm*1e-5))
    throw Error('Équilibre des douilles insuffisant pour ce cas de charge (résidu '+Math.max(fullResidual,...imbalance.map(Math.abs)).toPrecision(3)+' N).');
   if(reactions.some(r=>r.penetration>.01))
    throw Error('Pénétration numérique excessive au siège. Le contact doit être vérifié avec un modèle local.');
   return {U:full,reactions,residual:fullResidual};
  }
  for(let j=0;j<S.n;j++)T.rows[j].set(S.rows[j]);
  for(const s of samples){
   // A small regularization of the search direction permits closure of initially open gaps.
   // It is absent from the residual and the reported reactions.
   const tangent=s.opening<=1e-12?s.k:s.k*(iter===0?.01:Math.max(1e-10,Math.min(.00002,residual/(loadNorm||1)*.001)));
   T.add(s.iy,s.iy,tangent*s.ny*s.ny);
   T.add(s.iz,s.iz,tangent*s.nz*s.nz);
   T.add(s.iy,s.iz,tangent*s.ny*s.nz);
  }
  const dir=T.solveInPlace(Float64Array.from(grad,g=>-g),new Set());
  const kd=S.multiply(dir);
  const linear=dir.reduce((sum,d,i)=>sum+d*kd[i],0);
  const slope=dir.reduce((sum,d,i)=>sum+d*grad[i],0);
  if(!(slope<0))break;
  for(const s of samples)s.rate=s.ny*dir[s.iy]+s.nz*dir[s.iz];
  function derivative(t){
   let v=slope+t*linear;
   for(const s of samples)v+=s.k*s.rate*(Math.min(0,s.opening+t*s.rate)-Math.min(0,s.opening));
   return v;
  }
  let lo=0,hi=1;
  if(derivative(1)>0){
   for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(derivative(mid)>0)hi=mid;else lo=mid;}
  }
  for(let j=0;j<S.n;j++)U[j]+=hi*dir[j];
 }
 throw Error('Équilibre du contact libre non atteint (résidu '+residual.toPrecision(3)+' N). Vérifie les appuis porteurs et les charges du cas.');
}
