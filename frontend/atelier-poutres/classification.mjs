// EC9 2007 §§6.1.4,6.3.3: classify N/My/Mz separately, not their combined stress.
// EC3 results are conservative local plate classifications, separate from SIA declarations.
import{localActions,normalParts}from'../sections/geometry.mjs';
import{roots}from'./mechanics.mjs';
import{materialReference}from'../sections/materials.mjs';
export const ec9Limits={A:{plain:{internal:[11,16,22],outstand:[3,4.5,6]},welded:{internal:[9,13,18],outstand:[2.5,4,4]}},B:{plain:{internal:[13,16.5,18],outstand:[3.5,4.5,5]},welded:{internal:[10,13.5,15],outstand:[3,3.5,4]}}};
export function ec9Eta(psi){return psi>=-1?.7+.3*psi:.8/(1-psi);}
export function classifyPlate({b,t,s1,s2,type='internal',family='A',welded=false,fy=250,compression=false,freeEnd=1,aluminium=true}){
 const values=[s1,s2],max=Math.max(...values);if(max<=0)return{classValue:0,label:'Non comprimé',active:false};
 const psi=Math.min(...values)/max,epsilon=Math.sqrt((aluminium?250:235)/fy),maxAtFree=type==='outstand'&&values[freeEnd]>=values[1-freeEnd]-1e-12;
 const eta=aluminium&&(type==='internal'||!maxAtFree)?ec9Eta(psi):1,beta=eta*b/t,q=beta/epsilon;
 let limits;
 if(aluminium)limits=ec9Limits[family][welded?'welded':'plain'][type];
 else{const c3=type==='internal'?(psi>-1?42/(.67+.33*psi):62*(1-psi)*Math.sqrt(-psi)):14;limits=type==='internal'?[33,38,c3]:[9,10,c3];}
 let classValue=q<=limits[0]+1e-10?1:q<=limits[1]+1e-10?2:q<=limits[2]+1e-10?3:4;
 const axialPair=aluminium&&compression&&q<=limits[1]+1e-10;if(axialPair)classValue=2;
 return{active:true,classValue,label:axialPair?'1–2':String(classValue),axialPair,b,t,psi,eta,epsilon,beta,q,limits:[...limits],maxAtFree};
}
export function platesFor(p){
 const plate=(name,a,b,t,type='internal',freeEnd=1,width)=>({name,a,b,t,type,freeEnd,width:width??Math.hypot(b[0]-a[0],b[1]-a[1])});
 if(p.shape==='I'){const z=(p.h-p.tf)/2,v=[plate('Âme',[0,-p.h/2+p.tf],[0,p.h/2-p.tf],p.tw)];for(const sign of [-1,1])for(const side of [-1,1])v.push(plate(`Semelle ${sign>0?'haute':'basse'} · ${side>0?'+yₛ':'-yₛ'}`,[side*p.tw/2,sign*z],[side*p.b/2,sign*z],p.tf,'outstand'));return v;}
 if(p.shape==='RHS'){const y=(p.b-p.t)/2,z=(p.h-p.t)/2,yy=p.b/2-p.t,zz=p.h/2-p.t;return[plate('Paroi haute',[-yy,z],[yy,z],p.t),plate('Paroi basse',[-yy,-z],[yy,-z],p.t),plate('Paroi +yₛ',[y,-zz],[y,zz],p.t),plate('Paroi -yₛ',[-y,-zz],[-y,zz],p.t)];}
 if(p.shape==='FOLD'&&p.fold.type!=='UC'){
  const{H,B,C,type}=p.fold,t=p.t,left=-(B-t)/2,right=(B-t)/2,bottom=t/2,top=H-t/2;let v;
  if(type==='L')v=[[t/2,H],[t/2,t/2],[B,t/2]];
  else if(type==='Z')v=[[t-C,top],[t/2,top],[t/2,bottom],[B,bottom]];
  else if(type==='OMEGA')v=[[-B/2-C,bottom],[left,bottom],[left,top],[right,top],[right,bottom],[B/2+C,bottom]];
  else v=[[left,H],[left,bottom],[right,bottom],[right,H]];
  const shift=[v[0][0]-p.midline[0][0],v[0][1]-p.midline[0][1]];v=v.map(a=>[a[0]-shift[0],a[1]-shift[1]]);
  return v.slice(1).map((b,i)=>plate(`Paroi ${i+1}`,v[i],b,t,i===0||i===v.length-2?'outstand':'internal',i===0?0:1));
 }
 return [];
}
export function actionStations(s,r){
 const positions=new Set(r.breaks);
 for(let i=0;i<r.breaks.length-1;i++){const a=r.breaks[i],b=r.breaks[i+1],f0=localActions(r.at(a,'right'),s.roll),fm=localActions(r.at((a+b)/2),s.roll),f1=localActions(r.at(b,'left'),s.roll);for(const key of ['N','My','Mz']){const c=2*(f0[key]+f1[key]-2*fm[key]),poly=[f0[key],f1[key]-f0[key]-c,c];for(const u of roots([poly[1],2*poly[2]]))if(u>0&&u<1)positions.add(a+(b-a)*u);}}
 return [...positions].flatMap(x=>[localActions(r.at(x,'left'),s.roll),localActions(r.at(x,'right'),s.roll)]);
}
export function classifySection(s,r){
 const p=s.section,aluminium=['5005','6060T6','6060T66','6082T6'].includes(s.material),steel=['S235','S355'].includes(s.material),config=s.classification??{},family=s.material==='5005'?'B':'A',welded=!!config.welded;
 const result={aluminium,steel,family,welded,epsilon:Math.sqrt((aluminium?250:235)/s.fy),standard:aluminium?'SN EN 1999-1-1:2007 · 6.1.4, tableau 6.2 ; 6.3.3':steel?'EN 1993-1-1 · tableau 5.2 · borne conservative':'Matériau hors domaine automatique',components:[],issues:[],complete:false};
 if(!aluminium&&!steel){result.issues.push('Classification inox non implémentée : justifier séparément la classe avec les règles du matériau.');return result;}
 if(p.shape==='RECT'){result.issues.push('Section rectangulaire pleine : les règles de parois minces de ce module ne déterminent pas sa classe. Justification spécifique requise.');return result;}
 if(p.shape==='FOLD'&&p.fold.type==='UC'){result.issues.push('U à retours : raidissement de bord. Les modes locaux et de distorsion des éléments renforcés selon 6.1.4.3 ne sont pas calculés ; aucune classe automatique annoncée.');return result;}
 const mat=materialReference(s.material,p,s.materialForm);if(aluminium&&mat&&!mat.valid&&!s.fyManual){result.issues.push('Le produit est hors domaine matière ; f0 doit être justifié par certificat.');return result;}
 const plates=platesFor(p),stations=actionStations(s,r),specs=[['N','Compression N',-1],['My','My,s positif',1],['My','My,s négatif',-1],['Mz','Mz,s positif',1],['Mz','Mz,s négatif',-1]];
 for(const[key,name,sign]of specs){const f=stations.reduce((a,b)=>sign*b[key]>sign*a[key]?b:a),amplitude=sign*f[key];if(amplitude<=1e-8)continue;
  const unit={N:0,My:0,Mz:0};unit[key]=sign;const rows=[];
  if(p.shape==='CHS'){
   const beta=aluminium?3*Math.sqrt((p.h-p.t)/p.t):p.h/p.t,epsilon=aluminium?result.epsilon:result.epsilon**2,limits=aluminium?ec9Limits[family][welded?'welded':'plain'].internal:[50,70,90],q=beta/epsilon,axialPair=aluminium&&key==='N'&&q<=limits[1]+1e-10;
   const classValue=axialPair?2:q<=limits[0]+1e-10?1:q<=limits[1]+1e-10?2:q<=limits[2]+1e-10?3:4;
   rows.push({name:'Tube circulaire',b:p.h-p.t,t:p.t,psi:null,eta:1,beta,epsilon,q,limits:[...limits],classValue,label:axialPair?'1–2':String(classValue),axialPair,active:true,tube:true});
  }else for(const plate of plates){const sigma=a=>{const v=normalParts(p,unit,...a);return -(v.N+v.My+v.Mz);};const q=classifyPlate({b:plate.width,t:plate.t,s1:sigma(plate.a),s2:sigma(plate.b),type:plate.type,freeEnd:plate.freeEnd,family,welded,fy:s.fy,compression:key==='N',aluminium});if(q.active)rows.push({...q,name:plate.name,type:plate.type});}
  const worst=rows.reduce((a,b)=>b.classValue>a.classValue||(b.classValue===a.classValue&&a.axialPair&&!b.axialPair)?b:a,{classValue:0});result.components.push({key,name,sign,amplitude,location:{x:f.x,side:f.side},rows,classValue:worst.classValue,label:worst.label??'Non comprimé',governing:worst.name,axialPair:worst.axialPair});
 }
 const worst=result.components.reduce((a,b)=>b.classValue>a.classValue||(b.classValue===a.classValue&&a.axialPair&&!b.axialPair)?b:a,{classValue:0});result.classValue=worst.classValue;result.label=worst.label??'Aucune composante comprimante';result.governing=worst.name;result.complete=true;
 result.issues.push('Largeurs majorantes sans déduction favorable des congés et rayons ; classification locale conservative. Les effets favorables de paroi moins sollicitée ne sont pas exploités.');
 if(aluminium){result.issues.push('N, My et Mz sont classés séparément selon 6.3.3. La classe enveloppe ne remplace pas les interactions de résistance aluminium, non implémentées.');if(welded)result.issues.push('Ligne soudée du tableau 6.2 : indépendante de la réduction HAZ de résistance, qui reste à vérifier séparément.');}
 else result.issues.push('Bornes EN 1993 : classes 1/2 vérifiées sans gain de gradient plastique ; classe 3 interne selon gradient élastique. Ce résultat ne remplace pas la classe SIA justifiée saisie dans les hypothèses.');
 return result;
}
