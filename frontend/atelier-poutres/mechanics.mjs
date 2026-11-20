import {effectiveModel,validateCases} from './load-cases.mjs';
import {foldFamily} from './folded.mjs';
import {solveCoupled} from './coupled.mjs';
import {solveTorsion} from './torsion.mjs';
import {localActions,compliance,normalParts,toGlobal,rectangleJ} from '../sections/geometry.mjs';
import {aluminium,materialReference} from '../sections/materials.mjs';
import {getSupports,solveSupports} from './supports.mjs';
export {getSupports,support,supportTypes,restraintKeys} from './supports.mjs';
import {profiles} from '../sections/catalog.mjs';
export {profiles};
export const materialData={...aluminium,
 S235:{label:'Acier S235',E:210000,nu:.3,rho:7850},
 S355:{label:'Acier S355',E:210000,nu:.3,rho:7850},
 '1.4301':{label:'Inox 1.4301',E:200000,nu:.3,rho:7900},
 '1.4401':{label:'Inox 1.4401',E:200000,nu:.3,rho:8000},
};
export function yieldStrength(material,p,form='long') {
 const ref=materialReference(material,p,form);if(ref)return ref.valid?ref.fy:NaN;
 if(material.startsWith('1.'))return material==='1.4301'?({long:190,hot:210,cold:230}[form]??190):({long:200,hot:220,cold:240}[form]??200);
 return material==='S355'?355:235; // Fixed nominal strengths requested by the user; SIA product scope to confirm.
}
export const vector=(m,alpha=0,beta=0)=>{
 const a=alpha*Math.PI/180,b=beta*Math.PI/180;
 const clean=n=>Math.abs(n)<1e-12*Math.max(1,Math.abs(m))?0:n;
 return {X:clean(m*Math.sin(b)),Y:clean(m*Math.cos(b)*Math.sin(a)),Z:clean(m*Math.cos(b)*Math.cos(a))};
};
export const point=(m=20,a=3,alpha=0,beta=0)=>({m,a,alpha,beta});
export const distributed=(m=8,a=0,b=6,alpha=0,beta=0)=>({m,a,b,alpha,beta});
export function defaultModel(){return {version:4,roll:0,selfWeight:false,gammaG:1.35,torques:[],torqueDistributed:[],L:6,profile:'HEB 200',section:{...profiles['HEB 200']},material:'S235',materialForm:'long',...materialData.S235,fy:235,C:30,xC:6,points:[point(-20)],distributed:[distributed(-8)]};}
export function courseModel(){return {...defaultModel(),L:10,C:16*Math.cos(Math.PI/6),xC:5,points:[point(-20,2),point(-8,5)],distributed:[]};}
export function migrate(s){
 if(s?.version===4)return s.section?.shape==='RECT'&&s.section.K===0?{...s,section:{...s.section,K:rectangleJ(s.section.b,s.section.h)}}:s;
 if(s?.version===2||s?.version===3){
  // The old transverse axes pointed opposite the new user-defined Y and Z.
  // Rotate both axes by 180° about X while preserving every physical action.
  const turn=l=>Math.abs(l.beta)<1e-12?{...l,m:-l.m}:{...l,alpha:((l.alpha+360)%360)-180};
  return {...s,version:4,points:s.points.map(turn),distributed:s.distributed.map(turn)};
 }
 if(!s || !Number.isFinite(s.L))return defaultModel();
 const n=defaultModel();n.L=s.L;n.C=s.C??0;n.xC=s.xC??s.L;n.E=s.E??n.E;
 n.profile=profiles[s.profile]?s.profile:'HEB 200';n.section={...profiles[n.profile]};
 if(s.profile==='custom'){n.profile='custom';for(const [a,b]of [['I','Iy'],['W','Wy'],['A','A'],['Av','Avz']])if(s[a]>0)n.section[b]=s[a];}
 n.points=(s.points??[]).map(p=>point(p.P,p.a));if(s.F)n.points.push(point(s.F,s.xF));n.distributed=s.q?[distributed(s.q,0,s.L)]:[];return migrate({...n,version:2});
}
export function validate(s){
 const errors=[],ok=n=>typeof n==='number'&&Number.isFinite(n),p=s?.section;
 if(!s||!p)return ['Données du modèle ou de la section manquantes.'];
 if(!ok(s.L)||s.L<=0||s.L>1000)errors.push('L doit être strictement positive et au plus égale à 1 000 m.');
 for(const k of (p.shape==='PROJECT'?['E','rho']:['E','fy','rho']))if(!ok(s[k])||s[k]<=0||s[k]>1e12)errors.push(`${k} doit être strictement positif (maximum 10¹²).`);
 const matRef=materialReference(s.material,p,s.materialForm);if(matRef&&!matRef.valid&&!s.fyManual)errors.push(matRef.note+' Saisissez fy sur certificat pour poursuivre le calcul élastique.');

 if(!ok(s.nu)||s.nu<0||s.nu>=.5)errors.push('ν doit être compris entre 0 et 0,5 (0,5 exclu).');
 for(const k of (p.shape==='PROJECT'?['A','Iy','Iz']:['A','Iy','Iz','Wy','Wz','h','b']))if(!ok(p[k])||p[k]<=0||p[k]>1e12)errors.push(`Section : ${k} doit être strictement positif (maximum 10¹²).`);
 if(!['I','CHS','RHS','RECT','FOLD','PROJECT'].includes(p.shape))errors.push('Géométrie de section inconnue.');
 if(p.shape==='I'){
  for(const k of ['tw','tf','r'])if(!ok(p[k])||p[k]<0||((k==='tw'||k==='tf')&&p[k]===0))errors.push(`Géométrie : ${k} non valide.`);
  if(p.tw>=p.b||p.tf*2>=p.h||p.r>Math.min((p.b-p.tw)/2,(p.h-2*p.tf)/2))errors.push('Épaisseurs ou congés incompatibles avec la section I.');
 }else if(!['RECT','FOLD','PROJECT'].includes(p.shape)&&(!ok(p.t)||p.t<=0||p.t*2>=Math.min(p.h,p.b)))errors.push('L’épaisseur du tube doit être positive et inférieure à la demi-dimension minimale.');
 if(p.shape==='CHS'&&Math.abs(p.h-p.b)>1e-8)errors.push('Un tube rond doit avoir b = h = D.');
 if(p.shape==='RHS'&&(!ok(p.r)||!ok(p.ri)||p.r<0||p.ri<0||p.r>Math.min(p.h,p.b)/2||p.ri>Math.min(p.h-2*p.t,p.b-2*p.t)/2))errors.push('Les rayons du tube rectangulaire sont incompatibles avec ses dimensions.');
 if(!ok(s.C)||Math.abs(s.C)>1e6)errors.push('La force axiale doit être comprise entre −10⁶ et +10⁶ kN.');
 if(!ok(s.xC)||s.xC<0||s.xC>s.L)errors.push('La position de la force axiale doit être comprise entre 0 et L.');
 for(const [key,name,max]of [['points','P',24],['distributed','q',12]]){
  if(!Array.isArray(s[key])||s[key].length>max){errors.push(`Au plus ${max} charges ${name} sont acceptées.`);continue;}
  s[key].forEach((l,i)=>{
   if(!l||!ok(l.m)||Math.abs(l.m)>1e6)errors.push(`${name}${i+1} : intensité non valide (±10⁶ maximum).`);
   for(const k of ['alpha','beta'])if(!l||!ok(l[k])||Math.abs(l[k])>360)errors.push(`${name}${i+1} : angle ${k} entre −360° et +360° requis.`);
   if(!l||!ok(l.a)||l.a<0||l.a>s.L)errors.push(`${name}${i+1} : position de départ entre 0 et L requise.`);
   if(key==='distributed'&&(!l||!ok(l.b)||l.b<=l.a||l.b>s.L))errors.push(`${name}${i+1} : fin b strictement après a et au plus égale à L.`);
  });
 }
 if(!ok(s.roll??0)||Math.abs(s.roll??0)>360)errors.push('Rotation de section : angle entre −360° et 360°.');
 if(!ok(s.gammaG??1.35)||(s.gammaG??1.35)<0||(s.gammaG??1.35)>10)errors.push('γG doit être compris entre 0 et 10.');
 if(!['FOLD','PROJECT'].includes(p.shape)&&Math.abs(p.Iyz??0)>1e-10)errors.push('Iyz doit être nul pour les géométries doublement symétriques du catalogue.');
 if(p.shape==='PROJECT'&&p.Iy*p.Iz<=(p.Iyz||0)**2)errors.push('Tenseur d’inertie du profilé du projet invalide.');
 if(p.shape==='FOLD'&&p.fold?.materialFamily!==foldFamily(s.material))errors.push('Matière de la tôle modifiée : choisissez la matrice adaptée et cliquez sur Créer / appliquer la section.');
 if(p.shape==='FOLD'&&(!p.boundary?.length||!p.midline?.length||p.Iy*p.Iz<=(p.Iyz||0)**2))errors.push('Section pliée invalide : recréez sa géométrie.');
 for(const key of ['torques','torqueDistributed']){const ls=s[key]??[];if(!Array.isArray(ls)||ls.length>12){errors.push('Au plus 12 charges de torsion de chaque type.');continue;}for(const v of ls)if(!ok(v.m)||Math.abs(v.m)>1e6||!ok(v.a)||v.a<0||v.a>s.L||(key==='torqueDistributed'&&(!ok(v.b)||v.b<=v.a||v.b>s.L)))errors.push('Torsion : intensité ±10⁶ et positions 0 ≤ a < b ≤ L requises.');}
 if(!ok(p.K??0)||(p.K??0)<0)errors.push('Constante de torsion J (K) : valeur positive ou nulle requise.');
 errors.push(...validateCases(s));
 const supports=getSupports(s);
 if(!Array.isArray(supports)||!supports.length||supports.length>12)errors.push('Définissez de 1 à 12 appuis.');
 else supports.forEach((v,i)=>{
  if(!ok(v.a)||v.a<0||v.a>s.L)errors.push(`S${i+1} : position entre 0 et L requise.`);
  if(!['X','Y','Z','RX','RY','RZ'].some(k=>v[k]===true))errors.push(`S${i+1} : aucun degré de liberté bloqué.`);
  if(supports.some((w,j)=>j<i&&Math.abs(w.a-v.a)<s.L*1e-10))errors.push(`S${i+1} : deux appuis occupent la même position ; réunissez leurs blocages.`);
 });
 return errors;
}
const add=(a,b)=>Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]||0)+(b[i]||0));
const mul=(a,b)=>{const c=Array(a.length+b.length-1).fill(0);a.forEach((x,i)=>b.forEach((y,j)=>c[i+j]+=x*y));return c;};
const derivative=a=>a.slice(1).map((v,i)=>v*(i+1));
export const polynomialAt=(a,x)=>a.reduceRight((v,c)=>v*x+c,0);
export function roots(coeff,lo=0,hi=1){
 let a=[...coeff],scale=Math.max(...a.map(Math.abs),1e-100);
 while(a.length>1&&Math.abs(a.at(-1))<scale*1e-14)a.pop();
 if(a.length<2)return [];
 if(a.length===2){const r=-a[0]/a[1];return r>=lo&&r<=hi?[r]:[];}
 const div=[lo,...roots(derivative(a),lo,hi).filter(x=>x>lo&&x<hi),hi],out=[];
 const push=x=>{if(!out.some(y=>Math.abs(x-y)<1e-9))out.push(x);};
 for(const x of div)if(Math.abs(polynomialAt(a,x))<scale*1e-11)push(x);
 for(let i=0;i<div.length-1;i++){
  let l=div[i],r=div[i+1],fl=polynomialAt(a,l),fr=polynomialAt(a,r);
  if(fl*fr>=0)continue;
  for(let k=0;k<60;k++){const m=(l+r)/2,fm=polynomialAt(a,m);if(fl*fm<=0)r=m;else{l=m;fl=fm;}}
  push((l+r)/2);
 }
 return out.sort((a,b)=>a-b);
}
const unique=xs=>[...new Set(xs)].sort((a,b)=>a-b);
export function sectionNormalRange(p,f){
 if(p.shape==='PROJECT')return {min:null,max:null,abs:null};
 f=localActions(f);
 if(p.shape==='FOLD'){const values=p.boundary.map(([y,z])=>{const v=normalParts(p,f,y,z);return v.N+v.My+v.Mz;});const min=Math.min(...values),max=Math.max(...values);return {min,max,abs:Math.max(Math.abs(min),Math.abs(max))};}
 const n=f.N*10/p.A,by=f.My*1000/p.Wy,bz=-f.Mz*1000/p.Wz;
 let amplitude;
 if(p.shape==='CHS')amplitude=Math.hypot(by,bz);
 else if(p.shape==='RHS'){
  const gy=bz/(p.b/2),gz=by/(p.h/2);amplitude=Math.abs(gy)*(p.b/2-p.r)+Math.abs(gz)*(p.h/2-p.r)+p.r*Math.hypot(gy,gz);
 }else amplitude=Math.abs(by)+Math.abs(bz);
 return {min:n-amplitude,max:n+amplitude,abs:Math.abs(n)+amplitude};
}
export function solve(s){
 const errors=validate(s);if(errors.length)throw new Error(errors.join(' '));
 s=effectiveModel(s);
 const {L,E,section:p}=s,EIy=E*p.Iy*1e-5,EIz=E*p.Iz*1e-5;
 const pts=s.points.map((l,i)=>({...l,...vector(l.m,l.alpha,l.beta),label:`P${i+1}`}));
 const qs=s.distributed.map((l,i)=>({...l,...vector(l.m,l.alpha,l.beta),label:`q${i+1}`}));
 const massPerMetre=p.A*1e-4*s.rho,weight=massPerMetre*9.80665/1000;
 if(s.selfWeight)qs.push({a:0,b:L,X:0,Y:0,Z:-(s.gammaG??1.35)*weight,label:'G · γG',m:-(s.gammaG??1.35)*weight});
 const structural=solveSupports(s,pts,qs),{fields,reactions,residual}=structural;
 if(Math.abs(s.roll??0)>1e-10||Math.abs(p.Iyz??0)>1e-10){Object.assign(fields,solveCoupled(s,pts,qs,reactions));for(const key of ['Y','Z'])residual[key]=reactions.reduce((z,v)=>z+v[key],0)+pts.reduce((z,v)=>z+v[key],0)+qs.reduce((z,v)=>z+v[key]*(v.b-v.a),0);residual.My=reactions.reduce((z,v)=>z+v.MY-v.a*v.Z,0)-pts.reduce((z,v)=>z+v.a*v.Z,0)-qs.reduce((z,v)=>z+(v.a+v.b)/2*v.Z*(v.b-v.a),0);residual.Mz=reactions.reduce((z,v)=>z+v.MZ+v.a*v.Y,0)+pts.reduce((z,v)=>z+v.a*v.Y,0)+qs.reduce((z,v)=>z+(v.a+v.b)/2*v.Y*(v.b-v.a),0);}
 const torqueQs=[...(s.torqueDistributed??[])],sc=toGlobal(p.shearCenter?.y??0,p.shearCenter?.z??0,s.roll);
 if(s.selfWeight&&Math.abs(sc[0])>1e-7)torqueQs.push({a:0,b:L,m:sc[0]/1000*(s.gammaG??1.35)*weight,label:'G · excentricité centre de cisaillement'});
 const torsion=solveTorsion(s,s.torques??[],torqueQs,reactions),breaks=unique([...structural.breaks,...torsion.breaks]);residual.Mx=torsion.residual;const Cb=compliance(s); 
 // Legacy end-reaction magnitudes retained for the simply-supported references.
 const first=reactions.find(v=>v.a===0)??{X:0,Y:0,Z:0},last=reactions.find(v=>v.a===L)??{Y:0,Z:0};
 const RA={X:first.X,Y:-first.Y,Z:-first.Z},RB={Y:-last.Y,Z:-last.Z};
 function at(x,side='right'){
  x=Math.max(0,Math.min(L,x));if(x===0)side='right';if(x===L)side='left';
  const z=fields.Z(x,side),y=fields.Y(x,side),axial=fields.X(x,side);
  const f={x,side,viewFrom:s.viewFrom??'start',roll:s.roll??0,...torsion.field(x,side),N:axial.N,Vy:y.V,Vz:z.V,My:z.M,Mz:-y.M,ux:axial.u*1000,uy:y.v*1000,uz:z.v*1000,sy:y.slope,sz:z.slope};
  f.deflection=Math.hypot(f.uy,f.uz);f.normal=sectionNormalRange(p,f);return f;
 }
 let candidates=[...breaks],deflectionCandidates=[...breaks];
 for(let i=0;i<breaks.length-1;i++){
  const a=breaks[i],b=breaks[i+1],d=b-a,mid=(a+b)/2,f=at(a,'right');
  const qy=qs.filter(l=>mid>l.a&&mid<l.b).reduce((z,l)=>z+l.Y,0),qz=qs.filter(l=>mid>l.a&&mid<l.b).reduce((z,l)=>z+l.Z,0);
  if(qz){const t=f.Vz/qz;if(t>0&&t<d)candidates.push(a+t);}
  if(qy){const t=f.Vy/qy;if(t>0&&t<d)candidates.push(a+t);}
  const cy=[f.uy/1000,f.sy*d,(Cb.yy*f.Mz-Cb.yz*f.My)/2*d*d,-(Cb.yy*f.Vy+Cb.yz*f.Vz)/6*d**3,(Cb.yy*qy+Cb.yz*qz)/24*d**4];
  const cz=[f.uz/1000,f.sz*d,(Cb.yz*f.Mz-Cb.zz*f.My)/2*d*d,-(Cb.yz*f.Vy+Cb.zz*f.Vz)/6*d**3,(Cb.yz*qy+Cb.zz*qz)/24*d**4];
 const tq=torqueQs.filter(v=>mid>v.a&&mid<v.b).reduce((z,v)=>z+v.m,0);if(tq){const t=f.T/tq;if(t>0&&t<d)candidates.push(a+t);}
  for(const poly of [derivative(cy),derivative(cz),add(mul(cy,derivative(cy)),mul(cz,derivative(cz)))])for(const t of roots(poly))deflectionCandidates.push(a+t*d);
  // Normal stress envelope: bounded maximization after dense interval bracketing.
  const n=48,values=Array.from({length:n+1},(_,j)=>at(a+d*j/n).normal.abs);
  for(let j=0;j<=n;j++)if((j===0||values[j]>=values[j-1])&&(j===n||values[j]>=values[j+1])){
   let left=a+d*Math.max(0,j-1)/n,right=a+d*Math.min(n,j+1)/n;
   for(let z=0;z<35;z++){const t1=left+(right-left)/3,t2=right-(right-left)/3;if(at(t1).normal.abs<at(t2).normal.abs)left=t1;else right=t2;}
   candidates.push((left+right)/2);
  }
 }
 const samples=unique([...candidates,...deflectionCandidates]).flatMap(x=>[at(x,'left'),at(x,'right')]);
 const maxBy=fn=>samples.reduce((a,b)=>fn(b)>fn(a)?b:a);
 const extrema={};for(const k of ['N','Vy','Vz','My','Mz','uy','uz','deflection','T','phi'])extrema[k]=maxBy(f=>Math.abs(f[k]));
 extrema.normal=maxBy(f=>f.normal.abs);
 return {loadFactors:s.loadFactors,loadLevel:s.loadLevel,axialValue:-s.C,axialFactor:s.axialFactor??1,torques:s.torques,weightFactor:s.gammaG,massPerMetre,totalMass:massPerMetre*L,weight,G:torsion.G,GJ:torsion.GJ,torqueQs,at,RA,RB,reactions,EIy,EIz,pts,qs,breaks,extrema,residual,axialDisplacement:fields.X(L,'left').u*1000};
}
