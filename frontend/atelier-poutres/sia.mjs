import{designActions}from'./load-cases.mjs';
import{plasticModuli,plasticEnvelope}from'./plastic.mjs';
import {localActions} from '../sections/geometry.mjs';
// SIA 263:2013, supplied licensed copy, §§3.2.2.5,4.1.3,4.3.5,5.2.
// Section resistance only. Optional member stability is evaluated in stability.mjs; local buckling remains excluded.
import {roots,polynomialAt} from './mechanics.mjs';
export const GAMMA1=1.05,GAMMA2=1.25;
export const defaultDesign=()=>({loadsEd:true,netSection:false,sectionClass:'unknown',method:'EE'});
const add=(a,b)=>Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]||0)+(b[i]||0));
const scale=(a,c)=>a.map(x=>x*c),derivative=a=>a.slice(1).map((x,i)=>x*(i+1));
const mul=(a,b)=>{const out=Array(a.length+b.length-1).fill(0);a.forEach((x,i)=>b.forEach((y,j)=>out[i+j]+=x*y));return out;};
const fit=(a,m,b)=>{const c=2*(b+a-2*m);return [a,b-a-c,c];};
// Conservative bounds for beam shear stresses, not the band-averaged visualization.
// Since Q(s)<=Q(0), and the minimum strip width of an I is tw (Z),2tf (Y),
// the I bounds dominate every Jourawski strip. Tube rounded end-caps are bounded
// by H*t; the flat wall region has strip width >=2t. A 2% numerical/rounding margin
// is explicit, in addition to the SIA resistance factor.
export function shearBounds(p,kit){
 const IY=Math.min(p.Iy*1e4,kit.Z.inertia),IZ=Math.min(p.Iz*1e4,kit.Y.inertia);
 let y,z;
 if(p.shape==='RECT')y=z=1.5/Math.min(p.A*100,p.b*p.h);
 else if(p.shape==='I'){y=kit.Y.Q[0]/(IZ*2*p.tf);z=kit.Z.Q[0]/(IY*p.tw);}
 else if(p.shape==='CHS')y=z=2/(p.A*100);
 else{y=Math.max(kit.Y.Q[0]/(2*p.t),p.b/2*p.t)/IZ;z=Math.max(kit.Z.Q[0]/(2*p.t),p.h/2*p.t)/IY;}
 return {Y:y*1000*1.02,Z:z*1000*1.02}; // MPa per kN
}
export function checkSIA(s,r,kit,design={}){
 const globalResult=r;r={...r,at:(x,side)=>localActions(globalResult.at(x,side),s.roll??0)};
 const extraT=Math.abs(globalResult.extrema.T?.T??0)>1e-10;
 if(s.section.shape==='FOLD')return indicativeReport(s,globalResult,kit,'Tôle ouverte non doublement symétrique : contrôle normatif de cette géométrie non implémenté.');

 const d={...defaultDesign(s.L),...design,loadsEd:designActions({...s,design})},p=s.section,fy=s.fy,fd=fy/GAMMA1,tauD=fy/Math.sqrt(3)/GAMMA1,bounds=shearBounds(p,kit);
 const result={method:d.method,gammaM1:GAMMA1,gammaM2:GAMMA2,fy,fd,tauD,bounds,rows:[],issues:[],design:d};
 const addRow=(name,eta,ref,details,status,location=null)=>{const row={name,eta,ref,details,location:location?{x:location.x,side:location.side}:null,scope:location?'coupe':'Toute la poutre · section constante',status:status??(eta<=1+1e-9?'pass':'fail')};result.rows.push(row);return row;};
 const carbon=s.material==='S235'||s.material==='S355';
 if(!carbon)result.issues.push('Inox / aluminium : règles complémentaires de matériau et de dimensionnement requises ; aucune conclusion SIA 263 pour ces nuances dans ce prototype.');
 if(!d.loadsEd)result.issues.push('Charges non déclarées Ed : combinaisons et pondération SIA 260 à établir.');
 if(d.netSection)result.issues.push('Percements déclarés : la section nette, les concentrations et l’influence sur la flexion ne sont pas modélisés.');
 const differences=[['A [cm²]',kit.Z.area/100,p.A],['Iy [cm⁴]',kit.Z.inertia/1e4,p.Iy],['Iz [cm⁴]',kit.Y.inertia/1e4,p.Iz],['Iy/Wy [mm]',p.Iy/p.Wy*10,p.h/2],['Iz/Wz [mm]',p.Iz/p.Wz*10,p.b/2]].map(([name,calculated,entered])=>({name,calculated,entered,error:Math.abs(calculated/entered-1)})),bad=differences.filter(v=>v.error>=.035),consistent=!bad.length;
 result.consistent=consistent;result.geometryDifferences=bad;
 if(!consistent)result.issues.push('I, W et géométrie divergent de plus de 3,5 % : '+bad.map(v=>`${v.name} : géométrie / rapport=${v.calculated}, référence saisie / demi-dimension=${v.entered}, écart=${v.error*100} %`).join(' ; ')+'. Propriétés à remettre en cohérence avant une conclusion normative.');
 const wp=d.method!=='EE'?plasticModuli(p):null,plasticCaps=wp?{N:fd*Math.min(p.A,wp.A)/10,My:fd*wp.Wy/1000,Mz:fd*wp.Wz/1000,Vy:tauD/bounds.Y,Vz:tauD/bounds.Z}:null;
 const positions=new Set(r.breaks),keys=['N','My','Mz','Vy','Vz'];
 for(let j=0;j<r.breaks.length-1;j++){
  const a=r.breaks[j],b=r.breaks[j+1],L=b-a,f0=r.at(a,'right'),fm=r.at((a+b)/2),f1=r.at(b,'left'),polys=Object.fromEntries(keys.map(k=>[k,fit(f0[k],fm[k],f1[k])]));
  let sub=new Set([0,1]);for(const k of ['N','My','Mz'])for(const x of roots(polys[k]))sub.add(x);
  if(plasticCaps){
   const cuts=new Set([0,1]);for(const key of keys)for(const u of roots(polys[key]))cuts.add(u);const sorted=[...cuts].sort((a,b)=>a-b);
   for(const u of sorted)positions.add(a+u*L);
   for(let i=0;i<sorted.length-1;i++){const lo=sorted[i],hi=sorted[i+1],mid=(lo+hi)/2,sum=keys.reduce((acc,key)=>add(acc,scale(polys[key],Math.sign(polynomialAt(polys[key],mid))/plasticCaps[key])),[0]);for(const u of roots(derivative(sum),lo,hi))positions.add(a+u*L);}
  }
  const ss=[...sub].sort((a,b)=>a-b);for(const u of ss)positions.add(a+u*L);
  for(let k=0;k<ss.length-1;k++){
   const low=ss[k],high=ss[k+1],mid=(low+high)/2;
   const sigma=add(add(scale(polys.N,Math.sign(polynomialAt(polys.N,mid))*10/p.A),scale(polys.My,Math.sign(polynomialAt(polys.My,mid))*1000/p.Wy)),scale(polys.Mz,Math.sign(polynomialAt(polys.Mz,mid))*1000/p.Wz));
   const vm2=add(mul(sigma,sigma),add(scale(mul(polys.Vy,polys.Vy),3*bounds.Y*bounds.Y),scale(mul(polys.Vz,polys.Vz),3*bounds.Z*bounds.Z)));
   for(const u of roots(derivative(vm2),low,high))positions.add(a+u*L);
   for(const u of roots(derivative(sigma),low,high))positions.add(a+u*L);
  }
 }
 const stations=[...positions].flatMap(x=>[r.at(x,'left'),r.at(x,'right')]);
 const max=fn=>stations.reduce((a,b)=>fn(b)>fn(a)?b:a);
 const stressEnvelope=f=>Math.abs(f.N)*10/p.A+Math.abs(f.My)*1000/p.Wy+Math.abs(f.Mz)*1000/p.Wz;
 const etaEE=f=>Math.sqrt(stressEnvelope(f)**2+3*((f.Vy*bounds.Y)**2+(f.Vz*bounds.Z)**2))/fd;
 result.critical=max(etaEE);result.etaEE=etaEE(result.critical);
 const classEligible=['1','2','3'].includes(d.sectionClass);
 result.classEligible=classEligible;
 if(d.sectionClass==='4')result.issues.push('Classe 4 déclarée : section efficace et position de son centre de gravité à calculer séparément ; la section brute ne peut pas être validée.');
 else if(!classEligible)result.issues.push('Classe de section non renseignée : justifiez séparément une classe 1, 2 ou 3 pour conclure sur les résistances élastiques de la section brute.');
 const normal=max(f=>stressEnvelope(f));addRow('Nx + My + Mz · enveloppe élastique',stressEnvelope(normal)/fd,'4.3.5 ; 5.2.6 (54), corrigée C1',`Section x=${normal.x} m ; somme des contributions absolues, résistances Wel.`,classEligible?undefined:'incomplete',normal);
 const vy=max(f=>Math.abs(f.Vy)),vz=max(f=>Math.abs(f.Vz));result.VRdy=tauD/bounds.Y;result.VRdz=tauD/bounds.Z;
 addRow('Cisaillement Vy · borne élastique',Math.abs(vy.Vy)/result.VRdy,'5.2.4 ; 4.3.5.4',`VRd,y conservatif=${result.VRdy} kN ; sans plastification.`,undefined,vy);
 addRow('Cisaillement Vz · borne élastique',Math.abs(vz.Vz)/result.VRdz,'5.2.4 ; 4.3.5.4',`VRd,z conservatif=${result.VRdz} kN ; sans plastification.`,undefined,vz);
 addRow('Interaction Nx / My / Mz / Vy / Vz',result.etaEE,'3.2.2.5 ; 4.3.5.4 ; 5.2.8',`Borne supérieure de von Mises à x=${result.critical.x} m. Maxima de contraintes additionnés conservativement, sans utiliser la carte approchée.`,classEligible?undefined:'incomplete',result.critical);
 if(d.method!=='EE'&&plasticCaps){
  const envelope=plasticEnvelope(stations,plasticCaps),eligible=d.method==='EP'?['1','2'].includes(d.sectionClass):d.sectionClass==='1';
  result.plastic=true;result.moduli=wp;result.plasticCapacities=plasticCaps;result.etaPlastic=envelope.eta;result.plasticTerms=envelope.terms;result.critical=envelope.critical;result.normativeComplete=false;result.systemPlastic=false;result.rows=[];
  const localReady=carbon&&d.loadsEd&&!d.netSection&&consistent&&eligible&&!extraT;result.localReady=localReady;
  for(const [key,name,unit]of [['N','Effort normal','kN'],['My','Flexion Myₛ avec Wpl,y','kNm'],['Mz','Flexion Mzₛ avec Wpl,z','kNm'],['Vy','Cisaillement Vyₛ · borne élastique','kN'],['Vz','Cisaillement Vzₛ · borne élastique','kN']]){const q=max(f=>Math.abs(f[key]));addRow(name,Math.abs(q[key])/plasticCaps[key],key==='My'||key==='Mz'?'SZS C5/18 · résistance pure fy Wpl / γM1':'Résistance pure / borne élastique',`Action=${Math.abs(q[key])} ${unit} ; résistance locale=${plasticCaps[key]} ${unit}. ${key==='My'||key==='Mz'?wp.source:'Les résistances pures ne se cumulent pas indépendamment.'}`,localReady?undefined:'incomplete',q);}
  addRow('Interaction plastique locale · borne linéaire',envelope.eta,'Borne conservative explicitée ; pas les équations SIA (44–48)',`η=|N|/NRd+|Myₛ|/Mpl,y,Rd+|Mzₛ|/Mpl,z,Rd+|Vyₛ|/Vel,y,Rd+|Vzₛ|/Vel,z,Rd. Contributions=${Object.entries(envelope.terms).map(([k,v])=>k+':'+v).join(' ; ')}.`,localReady?undefined:'incomplete',envelope.critical);
  result.boundPass=localReady&&result.rows.every(row=>row.status==='pass');
  result.issues.push('Interactions plastiques SIA à compléter : la somme linéaire est une borne locale conservative par superposition de champs admissibles ; les équations (44–48), les conditions des tableaux 5a/5b et les limitations locales ne sont pas reproduites.');
  if(d.method==='PP')result.issues.push('PP global non calculé : les résistances locales de classe 1 utilisent Wpl, mais les efforts restent ceux de l’analyse élastique sans rotules ni redistribution.');
  if(!eligible)result.issues.push('La classe déclarée ne permet pas la méthode plastique sélectionnée.');
 }
 result.sectionReady=d.method==='EE'&&carbon&&d.loadsEd&&!d.netSection&&consistent&&classEligible;
 if(!result.sectionReady&&!result.plastic)for(const row of result.rows)row.status='incomplete';
 const sectionRows=result.rows;
 result.sectionPass=result.sectionReady&&sectionRows.every(row=>row.status==='pass');
 result.issues.push('Flambage et déversement : contrôles optionnels dans le tableau de stabilité s’ils sont activés. Voilement local exclu ; efforts au premier ordre.');
 result.issues.push('Introduction locale des forces et appuis (§4.6), assemblages, fatigue, incendie et aptitude au service ne sont pas vérifiés par ce module de section.');
 if(extraT){const indicative=indicativeReport(s,globalResult,kit,'Torsion de Saint-Venant : interaction avec gauchissement et justification normative à compléter.');result.rows.push(indicative.rows.at(-1));if(result.plastic){result.torsionIndicative={critical:indicative.critical,etaVM:indicative.etaEE};}else{result.critical=indicative.critical;result.etaEE=indicative.etaEE;}result.indicative=true;result.issues.push(...indicative.issues);result.sectionReady=false;result.sectionPass=false;for(const row of result.rows)row.status='incomplete';}
 result.status=result.rows.some(row=>row.status==='fail')?'fail':result.sectionPass?'pass':'incomplete';
 return result;
}

function indicativeReport(s,r,kit,reason){
 const positions=new Set([...r.breaks,r.extrema.normal.x,r.extrema.T.x]);for(let i=0;i<=32;i++)positions.add(s.L*i/32);
 let critical=r.at(0),vm=0,t=0,ts=critical;
 for(const x of positions)for(const side of ['left','right']){const f=r.at(x,side),v=kit.peaks(f);if(v.vm>vm){vm=v.vm;critical=f;}if(v.T>t){t=v.T;ts=f;}}
 const fd=s.fy/GAMMA1,location=f=>({x:f.x,side:f.side}),row=(name,eta,at,details)=>({name,eta,location:location(at),scope:'Coupe échantillonnée',status:'incomplete',ref:'Calcul élastique indicatif',details});
 return {gammaM1:GAMMA1,fy:s.fy,fd,sectionReady:false,sectionPass:false,indicative:true,critical,etaEE:vm/fd,status:'incomplete',issues:[reason,'Valeurs élastiques indicatives ; aucune conformité SIA annoncée. Maxima von Mises estimés sur maillage transversal et stations longitudinales, à affiner pour un dimensionnement.','Gauchissement libre seulement ; bimoment et concentrations locales exclus. Flambage et déversement : voir le module optionnel et ses limites. Voilement local exclu.'],rows:[row('Contrainte normale · géométrie réelle',r.extrema.normal.normal.abs/fd,r.extrema.normal,'Tenseur complet et contour arrondi.'),row('Cisaillement de torsion · Saint-Venant',Math.sqrt(3)*t/fd,ts,'Distribution élastique approchée ; gauchissement libre.'),row('Von Mises avec torsion · indicatif',vm/fd,critical,'Addition vectorielle des cisaillements au même point ; recherche numérique sur maillage, sans verdict normatif.')]};
}
