import{designActions}from'./load-cases.mjs';
// SIA 263:2013 §§4.5.1,4.5.2 and5.2.9; C3:2016 and C4:2022.
// Optional member checks. Independent of the first-order force solver.
import {localActions} from '../sections/geometry.mjs';
import {roots} from './mechanics.mjs';
const gamma=1.05,pi=Math.PI;
export const bucklingCurves={a:.21,b:.34,c:.49,d:.76};
export function defaultStability(L=6){return {enabled:false,buckling:true,lateral:true,a:0,b:L,Lky:L,Lkz:L,Ld:L,curveY:'auto',curveZ:'auto',fabrication:'auto',slendernessLimit:200,confirmed:false,forks:false,ltbMethod:'auto',Mcr:0,Iw:0,useIw:false,alphaD:.21,C1:1,C2:0,k:1,kw:1,zg:0,mcrReference:'',iwSource:''};}
export const stabilityConfig=s=>({...defaultStability(s.L),...s.stability});
export function validateStability(s){const d=stabilityConfig(s),e=[],ok=n=>Number.isFinite(n);if(!d.enabled)return e;
 if(!ok(d.a)||!ok(d.b)||d.a<0||d.b<=d.a||d.b>s.L)e.push('Stabilité : le tronçon doit respecter 0 ≤ a < b ≤ L.');
 if(!d.buckling&&!d.lateral)e.push('Stabilité : choisissez au moins un contrôle (flambage ou déversement).');
 for(const key of d.buckling?['Lky','Lkz']:[])if(!ok(d[key])||d[key]<=0||d[key]>10000)e.push(`Stabilité : ${key} doit être positive et au plus égale à 10 000 m.`);
 if(d.lateral&&(!ok(d.Ld)||d.Ld<=0||d.Ld>10000))e.push('Stabilité : LD doit être positive et au plus égale à 10 000 m.');
 if(d.lateral&&d.ltbMethod==='manual'&&(!ok(d.Mcr)||d.Mcr<=0||d.Mcr>1e12))e.push('Stabilité : Mcr justifié doit être strictement positif (kNm).');
 if(d.lateral&&['auto','factors'].includes(d.ltbMethod)&&d.useIw&&(!ok(d.Iw)||d.Iw<0||d.Iw>1e18))e.push('Stabilité : Iw justifié doit être positif ou nul (cm⁶).');
 if(!['auto',...Object.keys(bucklingCurves)].includes(d.curveY)||!['auto',...Object.keys(bucklingCurves)].includes(d.curveZ))e.push('Stabilité : choisissez des courbes de flambage valides.');
 if(!['auto','rolled','hot','cold','welded','solid','unknown'].includes(d.fabrication))e.push('Stabilité : procédé de fabrication inconnu.');
 if(![160,200,250].includes(d.slendernessLimit))e.push('Stabilité : limite d’élancement 160, 200 ou 250 requise.');
 if(!['auto','factors','manual','restrained'].includes(d.ltbMethod))e.push('Stabilité : méthode de déversement inconnue.');
 if(d.lateral&&d.ltbMethod!=='restrained'&&fabricationFor(s.section,d.fabrication)==='welded'&&d.alphaD<.49)e.push('Stabilité : un profil soudé exige αD = 0,49 selon SIA 4.5.2.3.');
 if(d.lateral&&d.ltbMethod==='factors'){for(const key of ['C1','k','kw'])if(!ok(d[key])||d[key]<=0||d[key]>100)e.push(`Déversement : ${key} strictement positif et au plus égal à 100 requis.`);if(!ok(d.C2)||Math.abs(d.C2)>100||!ok(d.zg)||Math.abs(d.zg)>10000)e.push('Déversement : C2 entre −100 et 100 ; zg entre −10 000 et 10 000 mm requis.');}
 if(d.lateral&&!([.21,.49].includes(d.alphaD)))e.push('Stabilité : αD = 0,21 (laminé) ou 0,49 (soudé) requis.');return e;
}
export function reduction(lambda,alpha,plateau=.2){
 if(lambda<=plateau)return {chi:1,phi:.5*(1+alpha*(lambda-plateau)+lambda*lambda)};
 const phi=.5*(1+alpha*(lambda-plateau)+lambda*lambda),chi=Math.min(1,1/(phi+Math.sqrt(Math.max(0,phi*phi-lambda*lambda))));return {chi,phi};
}
export function fabricationFor(p,chosen='auto'){return chosen!=='auto'?chosen:p.shape==='I'?'rolled':['RHS','CHS'].includes(p.shape)?'hot':p.shape==='RECT'?'solid':'unknown';}
export function automaticCurves(p,fabrication='auto'){
 const type=fabricationFor(p,fabrication);if(type==='hot')return ['a','a'];if(['cold','solid'].includes(type))return ['c','c'];
 if(p.shape==='I'&&type==='rolled'){if(p.tf>100)return ['d','d'];return (p.h-p.tf)/p.b>1.2&&p.tf<=40?['a','b']:['b','c'];}
 if(p.shape==='I'&&type==='welded')return ['b',p.tf<=40?'c':'d'];return ['d','d'];
}
// Fork ends, load through shear centre, uniform major-axis moment. With Iw=0,
// the positive warping stiffness is conservatively omitted rather than estimated.
export function elasticMcr(E,nu,Iminor,J,Ld,Iw=0){const e=E*1e6,G=e/(2*(1+nu)),iz=Iminor*1e-8,j=J*1e-8,iw=Iw*1e-12;return pi/Ld*Math.sqrt(e*iz*G*j+(pi/Ld)**2*e*e*iz*iw)/1000;}
export function mcrFactors(E,nu,Iminor,J,Ld,Iw=0,{C1=1,C2=0,k=1,kw=1,zg=0}={}){
 const G=E/(2*(1+nu)),I=Iminor*1e4,j=J*1e4,iw=Iw*1e6,L=Ld*1000;
 const P=pi*pi*E*I/(k*L)**2,B=(k/kw)**2*iw/I,H=(k*L)**2*G*j/(pi*pi*E*I),e=C2*zg,root=Math.sqrt(B+H+e*e),lever=e>0?(B+H)/(root+e):root-e;
 return {Mcr:C1*P*lever/1e6,P,B,H,e,root,lever,C1,C2,C3:0,zg,zj:0,k,kw,Iw,G};
}
function fit(a,m,b){const c=2*(a+b-2*m);return [a,b-a-c,c];}
export function segmentEnvelope(s,r,a,b){
 const breaks=[...new Set([a,b,...r.breaks.filter(x=>x>a&&x<b)])].sort((x,y)=>x-y),positions=new Set(breaks);
 for(let i=0;i<breaks.length-1;i++){const x=breaks[i],y=breaks[i+1],f0=localActions(r.at(x,'right'),s.roll),fm=localActions(r.at((x+y)/2),s.roll),f1=localActions(r.at(y,'left'),s.roll);for(const key of ['N','My','Mz','Vy','Vz','T']){const p=fit(f0[key]||0,fm[key]||0,f1[key]||0);for(const u of roots(p.slice(1).map((v,i)=>v*(i+1))))if(u>0&&u<1)positions.add(x+u*(y-x));}}
 const stations=[...positions].flatMap(x=>(x===a?['right']:x===b?['left']:['left','right']).map(side=>localActions(r.at(x,side),s.roll)));
 const max=fn=>stations.reduce((a,b)=>fn(b)>fn(a)?b:a),N=max(f=>Math.max(0,-f.N)),My=max(f=>Math.abs(f.My)),Mz=max(f=>Math.abs(f.Mz)),Vy=max(f=>Math.abs(f.Vy)),Vz=max(f=>Math.abs(f.Vz)),T=max(f=>Math.abs(f.T||0));
 return {a,b,N:Math.max(0,-N.N),My:Math.abs(My.My),Mz:Math.abs(Mz.Mz),Vy:Math.abs(Vy.Vy),Vz:Math.abs(Vz.Vz),T:Math.abs(T.T||0),locations:{N,My,Mz,Vy,Vz,T},stations};
}
export function checkStability(s,r,kit,sectionReport){
 const d=stabilityConfig(s);if(!d.enabled)return {enabled:false,rows:[],issues:[]};
 const errors=validateStability(s);if(errors.length)return {enabled:true,invalid:true,rows:[],issues:errors,status:'incomplete',config:d};
 const hasEd=designActions(s),p=s.section,env=segmentEnvelope(s,r,d.a,d.b),rows=[],issues=[],major=p.Iy>=p.Iz?'y':'z',minor=major==='y'?'z':'y',keys={y:'My',z:'Mz'},W={y:p.Wy,z:p.Wz},I={y:p.Iy,z:p.Iz},curves=automaticCurves(p,d.fabrication),carbon=['S235','S355'].includes(s.material),cls=s.design?.sectionClass??'unknown',eligibleClass=['1','2','3'].includes(cls),A=p.A*100,NRk=A*s.fy/1000,MR={y:p.Wy*s.fy/1000/gamma,z:p.Wz*s.fy/1000/gamma},N=env.N;
 const consistent=sectionReport?.consistent??false;
 const symmetric=p.shape!=='FOLD'&&Math.abs(p.Iyz||0)<1e-10;
 if(!carbon)issues.push('SIA 263 : ce module ne valide pas les inox ou les aluminiums.');
 if(!eligibleClass)issues.push('Justifiez une classe 1, 2 ou 3 ; les sections efficaces de classe 4 ne sont pas calculées.');
 if(!hasEd)issues.push('Les actions du tronçon doivent être déclarées Ed pondérées.');
 if(s.design?.netSection)issues.push('Section percée : résistance et stabilité de la section nette à justifier séparément.');
 if(!symmetric)issues.push('Tôle ouverte dissymétrique : flambage par torsion / flexion-torsion et déversement hors du modèle normatif. Les valeurs affichées sont indicatives.');
 if(!d.confirmed)issues.push('Confirmez les longueurs effectives, les courbes et la justification des modes de flambage par torsion / flexion-torsion non calculés.');
 if(env.T>1e-8)issues.push('Torsion appliquée sur le tronçon : interaction avec gauchissement et stabilité à compléter.');
 if(!consistent)issues.push('La cohérence des dimensions, A, I et W doit être établie avant de conclure en stabilité.');
 const fabricationKnown=!(s.profile==='custom'&&d.fabrication==='auto')&&fabricationFor(p,d.fabrication)!=='unknown';
 if(!fabricationKnown)issues.push('Section personnalisée ou fabrication inconnue : choisir explicitement le procédé et justifier les courbes.');
 const ready=fabricationKnown&&carbon&&eligibleClass&&hasEd&&!s.design?.netSection&&symmetric&&d.confirmed&&consistent&&env.T<=1e-8;
 const row=(id,name,eta,ref,details,location,applicable=true,canPass=ready)=>{const status=!applicable?'na':!canPass?'incomplete':eta<=1+1e-9?'pass':'fail';const v={id,name,eta:applicable?eta:null,status,ref,details,location:location?{x:location.x,side:location.side}:null,scope:`Tronçon [${d.a} ; ${d.b}] m`};rows.push(v);return v;};
 const buckling={};
 // For unsymmetric sections, the two eigen-inertias are only an Euler indication.
 const mean=(p.Iy+p.Iz)/2,delta=Math.hypot((p.Iy-p.Iz)/2,p.Iyz||0),principal=symmetric?I:{y:mean+delta,z:mean-delta};
 for(const [j,axis]of ['y','z'].entries()){
  const length=d[axis==='y'?'Lky':'Lkz'],inertia=principal[axis],curve=d[axis==='y'?'curveY':'curveZ']==='auto'?curves[j]:d[axis==='y'?'curveY':'curveZ'],alpha=bucklingCurves[curve],i=Math.sqrt(inertia*1e4/A),slenderness=length*1000/i,Ncr=pi*pi*s.E*inertia*1e4/(length*1000)**2/1000,lambda=Math.sqrt(NRk/Ncr),red=reduction(lambda,alpha),NRd=red.chi*NRk/gamma;
  buckling[axis]={axis,length,curve,alpha,i,slenderness,Ncr,lambda,...red,NRd};
  if(d.buckling){row('buckling-'+axis,`Flambage autour de ${symmetric?axis+'ₛ':axis==='y'?'l’axe principal fort':'l’axe principal faible'}`,N/NRd,'SIA 4.5.1 (7–8)',`NEd,max=${N} kN ; Lk=${length} m ; courbe ${curve}, α=${alpha} ; Ncr=${Ncr} kN ; λ̄=${lambda} ; χ=${red.chi} ; NK,Rd=${NRd} kN.`,env.locations.N,N>1e-8);row('slenderness-'+axis,`Élancement λk · ${axis}ₛ`,slenderness/d.slendernessLimit,'SIA 4.5.1.7',`Lk/i=${slenderness} ; limite choisie=${d.slendernessLimit}.`,null,N>1e-8);}
 }
 let Mcr=null,chiD=null,phiD=null,mcrDetail=null,lambdaD=null,MD=MR[major],lateralReady=false,Wlambda=null;
 const Mmajor=env[keys[major]],Mminor=env[keys[minor]],locationMajor=env.locations[keys[major]],autoAllowed=p.shape==='I'&&major==='y';
 if(d.lateral){
  if(d.ltbMethod==='restrained'){lateralReady=ready&&d.forks;row('ltb','Déversement · maintien continu',0,'SIA 4.5.2',`Maintien latéral et torsionnel continu de la zone comprimée déclaré ; résistance de flexion élastique ${MR[major]} kNm conservée.`,locationMajor,Mmajor>1e-8,lateralReady);if(!d.forks)issues.push('Justifiez le maintien continu de la zone comprimée avant de considérer le déversement empêché.');}
  else{
   if(d.ltbMethod!=='manual'&&autoAllowed)mcrDetail=mcrFactors(s.E,s.nu,I[minor],p.K,d.Ld,d.useIw?d.Iw:0,d.ltbMethod==='factors'?d:{});
   Mcr=d.ltbMethod==='manual'?d.Mcr:mcrDetail?.Mcr??null;
   if(['auto','factors'].includes(d.ltbMethod)&&!autoAllowed)issues.push('Mcr automatique limité aux I/H bisymétriques fléchis autour de yₛ fort. Pour cette section, saisir un Mcr issu d’une analyse élastique adaptée.');
   if(!d.forks)issues.push(d.ltbMethod==='auto'?'Confirmez les appuis à fourche aux extrémités, le gauchissement libre et les charges au centre de cisaillement du modèle Mcr.':'Confirmez que Mcr correspond au tronçon, aux maintiens, à la hauteur des charges et à leur répartition réels.');
   if(Mcr>0){
    const q=major==='y'?kit.Z.Q?.[0]:kit.Y.Q?.[0],Wpl=q>0?2*q/1000:W[major];Wlambda=['1','2'].includes(cls)?Math.max(W[major],Wpl):W[major];
    lambdaD=Math.sqrt(Wlambda*s.fy/1000/Mcr);const redD=reduction(lambdaD,d.alphaD,.4);chiD=redD.chi;phiD=redD.phi;MD=chiD*MR[major];lateralReady=ready&&d.forks&&(d.ltbMethod==='manual'||autoAllowed)&&(d.ltbMethod!=='factors'||!!d.mcrReference?.trim());
    row('ltb',`Déversement · flexion ${major}ₛ`,Mmajor/MD,'SIA 4.5.2 (9–10), C3:2016',`|M${major}|max=${Mmajor} kNm ; LD=${d.Ld} m ; Mcr=${Mcr} kNm ; αD=${d.alphaD} ; W pour λ̄D=${Wlambda} cm³ ; λ̄D=${lambdaD} ; χD=${chiD} ; MD,Rd=${MD} kNm (résistance limitée à Wel).`,locationMajor,Mmajor>1e-8,lateralReady);
   }else row('ltb',`Déversement · flexion ${major}ₛ`,null,'SIA 4.5.2','Mcr doit être déterminé pour la géométrie et les maintiens réels.',locationMajor,Mmajor>1e-8,false);
  }
 }
 if(d.lateral&&d.ltbMethod==='factors'&&!d.mcrReference?.trim())issues.push('Coefficients Mcr : préciser la référence de C1, C2, k, kw et de la hauteur zg pour le cas réel.');
 if(N>1e-8&&!d.buckling)issues.push('Compression présente : seul le déversement est sélectionné ; le flambage et son interaction ne sont pas contrôlés.');
 if(d.buckling&&(N>1e-8)&&(env.My>1e-8||env.Mz>1e-8)){
  const neededLateral=Mmajor>1e-8,allReady=ready&&(!neededLateral||(d.lateral&&lateralReady));
  if(neededLateral&&!d.lateral)issues.push('Compression + flexion forte : le contrôle d’interaction reste incomplet tant que le déversement ou son maintien n’est pas justifié.');
  const dy=1-N/buckling[major].Ncr,dz=1-N/buckling[minor].Ncr;
  for(const axis of ['y','z']){
   const eta=dy<=0||dz<=0?Infinity:N/buckling[axis].NRd+Mmajor/MD/dy+Mminor/MR[minor]/dz;
   row('interaction-'+axis,`Compression + flexion · NK${axis},Rd`,eta,'SIA 5.2.9 ; (50) corrigée C4:2022',`Enveloppe du tronçon : Nmax=${N} kN à x=${env.locations.N.x} ; My,max=${env.My} kNm à x=${env.locations.My.x} ; Mz,max=${env.Mz} kNm à x=${env.locations.Mz.x}. ωfort=ωfaible=1 ; amplifications 1/(1−N/Ncr) ; NK,Rd=${buckling[axis].NRd} kN. Les maxima peuvent être non concomitants.`,null,true,allReady);
  }
 }
 // At high shear the elastic bending resistance must be reduced (SIA5.2.5).
 const highShear=sectionReport?.VRdy>0&&env.Vy>.5*sectionReport.VRdy||sectionReport?.VRdz>0&&env.Vz>.5*sectionReport.VRdz;
 if(highShear&&(Mmajor>1e-8||Mminor>1e-8)){issues.push('Fort cisaillement : réduction de la résistance en flexion selon SIA 5.2.5 à compléter pour les lignes de déversement et d’interaction.');for(const v of rows)if(v.id==='ltb'||v.id.startsWith('interaction-'))if(v.status!=='na')v.status='incomplete';}
 if(d.lateral&&Mminor>1e-8&&N<=1e-8){const eta=Mmajor/MD+Mminor/MR[minor];row('biaxial','Flexion biaxiale avec déversement',eta,'Enveloppe élastique conservative',`|Mfort|/MD,Rd + |Mfaible|/Mel,faible,Rd ; maxima du tronçon. Justification de l’interaction biaxiale avec déversement à compléter.`,null,true,false);issues.push('Flexion biaxiale sans compression : la somme élastique affichée est indicative ; interaction de stabilité à justifier séparément.');}
 issues.push('Voilement local exclu. La classification EN est présentée séparément ; la classe SIA reste à justifier. Les longueurs effectives ne sont pas déduites des appuis de flexion. Contrôle limité au tronçon sélectionné.');
 const active=rows.filter(v=>v.status!=='na'),status=active.some(v=>v.status==='fail')?'fail':active.some(v=>v.status==='incomplete')?'incomplete':active.length?'pass':'na';
 return {enabled:true,status,config:d,rows,issues,env,buckling,major,minor,Mcr,chiD,phiD,mcrDetail,lambdaD,MD,MR,Wlambda,ready,lateralReady,sectionPass:status==='pass'};
}
