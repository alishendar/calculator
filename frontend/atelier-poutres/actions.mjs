// SIA 260:2013, type-2 factors selected per action, not an automatic combination generator.
export const actionTypes={dead:'Poids propre / charge permanente G',useful:'Charge utile Q',wind:'Vent',snow:'Neige',guardrail:'Garde-corps',custom:'Autre / valeurs déjà pondérées'};
export const occupancy={AB:'A/B · habitation / bureaux',CD:'C/D · rassemblement / commerces',E:'E · stockage',F:'F · véhicules légers',G:'G · véhicules lourds',H:'H · toiture inaccessible'};
export function psiValues(a){
 if(a.actionType==='dead')return [1,1,1];
 if(a.actionType==='wind')return [.6,.5,0];
 // h0 is the reference altitude of SIA 261, Annex D, not the site altitude.
 // Lower h0 would give a negative psi2: require a justified manual choice instead of clipping it.
 if(a.actionType==='snow'){const h=Number(a.h0);return Number.isFinite(h)&&h>=1000?[1-60/h,1-250/h,1-1000/h]:null;}
 if(a.actionType==='useful')return {AB:[.7,.5,.3],CD:[.7,.7,.6],E:[1,.9,.8],F:[.7,.7,.6],G:[.7,.5,.3],H:[0,0,0]}[a.occupancy]??null;
 // No universal guardrail psi is specified in SIA 260 table 2.
 return null;
}
export function presetFactor(a,which,preset){
 const ps=psiValues(a),G=a.actionType==='dead';
 if(which==='ELU'){
  if(preset==='main')return G?1.35:1.5;
  if(preset==='favourable')return G?.8:0;
  if(preset==='accompany')return G?1.35:ps?1.5*ps[0]:NaN;
 }else{
  if(G)return 1;
  if(preset==='rare-main')return 1;
  const i={'rare-accompany':0,'frequent-main':1,'frequent-accompany':2,quasi:2}[preset];
  if(i!==undefined)return ps?ps[i]:NaN;
 }
 return NaN;
}
export function newAction(type='useful'){return {actionType:type,occupancy:'AB',h0:'',eluPreset:type==='custom'?'custom':'main',elsPreset:type==='custom'?'custom':'rare-main',gammaU:type==='dead'?1.35:type==='custom'?1:1.5,psiS:1};}
export function normalizeAction(a={},legacyFactor=1){return {...newAction('custom'),...a,gammaU:a.gammaU??legacyFactor,psiS:a.psiS??1};}
export const actionFactor=(a,limitState='ELU')=>limitState==='ELS'?a.psiS:a.gammaU;
export function validateAction(a,label){const e=[];if(!Object.hasOwn(actionTypes,a.actionType))e.push(`${label} : type d’action inconnu.`);for(const [k,name]of [['gammaU','ELU'],['psiS','ELS']])if(!Number.isFinite(a[k])||a[k]<0||a[k]>10)e.push(`${label} : facteur ${name} entre 0 et 10 requis. Renseignez la catégorie d’usage ou h0 pour un coefficient SIA ; pour le garde-corps, justifiez le facteur libre.`);return e;}
export function actionList(s){return [...['points','distributed','torques','torqueDistributed'].flatMap((key,j)=>(s[key]??[]).map((l,i)=>({...l,id:`${key}-${i}`,name:`${['P','q','T','mT'][j]}${i+1}`,kind:actionTypes[l.actionType]??'Autre'}))),...(s.C?[{...s.axialAction,id:'axial',name:'Force axiale',kind:actionTypes[s.axialAction?.actionType]??'Autre'}]:[]),...(s.selfWeight?[{...s.selfAction,id:'self',name:'Poids propre automatique',kind:actionTypes.dead}]:[])];}

export function factorBasis(a){
 const ps=psiValues(a),G=a.actionType==='dead',num=v=>Number.isFinite(v)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:4}).format(v):'à justifier';
 const u=a.eluPreset==='main'?(G?'γG,sup=1,35':'γQ=1,50'):a.eluPreset==='accompany'?(G?'γG,sup=1,35':`γQ=1,50 × ψ0=${num(ps?.[0])}`):a.eluPreset==='favourable'?(G?'γG,inf=0,80':'variable favorable omise, facteur 0'):'facteur libre';
 const v=G?'G : facteur 1':({'rare-main':'rare principale : 1','rare-accompany':`rare accompagnante : ψ0=${num(ps?.[0])}`,'frequent-main':`fréquente principale : ψ1=${num(ps?.[1])}`,'frequent-accompany':`fréquente accompagnante : ψ2=${num(ps?.[2])}`,quasi:`quasi permanente : ψ2=${num(ps?.[2])}`}[a.elsPreset]??'facteur libre');
 return `ELU : ${u} ; ELS : ${v}. SIA 260, type 2, tableau 1 / (16) ; ELS (20)–(22), tableau 2.`;
}
