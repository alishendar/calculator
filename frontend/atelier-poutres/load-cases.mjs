import{actionFactor,actionList,validateAction}from'./actions.mjs';
// Legacy v8 cases are retained for saved models and numerical comparisons only.
export const baseCases=gammaG=>[
 {id:'base',name:'Actions saisies',kind:'other',gamma:1,psi:1,enabled:true},
 {id:'self',name:'Poids propre',kind:'G',gamma:gammaG??1.35,psi:1,enabled:true}
];
export function casesFor(s){return s.loadCases??baseCases(s.gammaG);}
export function caseFactor(s,id='base'){
 if(!s.loadCases)return id==='self'?(s.gammaG??1.35):1;
 const c=s.loadCases.find(v=>v.id===id);if(!c)return NaN;
 if(c.enabled===false||(s.loadSelection&&s.loadSelection!=='combined'&&s.loadSelection!==id))return 0;
 return s.loadLevel==='characteristic'?1:c.gamma*c.psi;
}
export function validateCases(s){
 if(s.actionMode==='per-load')return [...actionList(s),...(!s.selfWeight?[{...s.selfAction,name:'Poids propre automatique'}]:[])].flatMap(a=>validateAction(a,a.name));
 if(!s.loadCases)return [];
 const e=[],cs=s.loadCases,ids=cs.map(v=>v.id);
 if(!cs.length||cs.length>16)e.push('Cas de charge : définir de 1 à 16 cas.');
 if(new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!id))e.push('Cas de charge : identifiants distincts requis.');
 if(!ids.includes('base')||!ids.includes('self'))e.push('Conservez les cas de base et de poids propre.');
 for(const c of cs){if(typeof c.name!=='string'||!c.name.trim()||c.name.length>80)e.push('Chaque cas demande un nom (80 caractères maximum).');
  if(!Number.isFinite(c.gamma)||c.gamma<0||c.gamma>10||!Number.isFinite(c.psi)||c.psi<0||c.psi>1)e.push(`${c.name||'Cas'} : γ entre 0 et 10 et ψ entre 0 et 1 requis.`);}
 if(s.loadSelection&&s.loadSelection!=='combined'&&!ids.includes(s.loadSelection))e.push('Le cas isolé sélectionné n’existe plus.');
 for(const group of ['points','distributed','torques','torqueDistributed'])for(const l of s[group]??[])if(!ids.includes(l.caseId??'base'))e.push('Réaffectez la charge à un cas existant.');
 if(!ids.includes(s.axialCaseId??'base'))e.push('Réaffectez la force axiale à un cas existant.');
 return e;
}
export function effectiveModel(s){
 if(s.actionMode==='per-load'){
  const limitState=s.limitState==='ELS'?'ELS':'ELU';
  const factor=(load,id)=>s.beamCaseFactors?(s.beamCaseFactors[id]??0):actionFactor(load,limitState);
  const scale=(type,list)=>list.map((load,index)=>{
   const value=factor(load,load.combinationId??type+'-'+index);
   return {...load,m:load.m*value,characteristic:load.m,factor:value};
  });
  const axialFactor=s.C?factor(s.axialAction,'axial'):1;
  const weightFactor=factor(s.selfAction,'G');
  return {...s,C:s.C*axialFactor,points:scale('points',s.points),distributed:scale('distributed',s.distributed),
   torques:scale('torques',s.torques??[]),torqueDistributed:scale('torqueDistributed',s.torqueDistributed??[]),
   gammaG:weightFactor,selfWeight:s.selfWeight&&weightFactor!==0,axialFactor,loadLevel:limitState,
   loadFactors:actionList(s).map(a=>({...a,gamma:a.gammaU,psi:a.psiS,factor:factor(a,a.id==='self'?'G':a.combinationId??a.id)}))};

 }
 if(!s.loadCases)return {...s,loadFactors:baseCases(s.gammaG).map(c=>({...c,factor:c.gamma*c.psi})),loadLevel:'legacy'};
 const scale=l=>{const factor=caseFactor(s,l.caseId??'base');return {...l,m:l.m*factor,characteristic:l.m,factor,caseId:l.caseId??'base'};};
 const axialFactor=caseFactor(s,s.axialCaseId??'base'),weightFactor=caseFactor(s,'self');
 return {...s,C:s.C*axialFactor,points:s.points.map(scale),distributed:s.distributed.map(scale),torques:(s.torques??[]).map(scale),torqueDistributed:(s.torqueDistributed??[]).map(scale),gammaG:weightFactor,
  selfWeight:s.selfWeight&&weightFactor!==0,axialFactor,
  loadFactors:s.loadCases.map(c=>({...c,factor:caseFactor(s,c.id)}))};
}
export function designActions(s){return s.design?.loadsEd!==false&&(s.actionMode==='per-load'?s.limitState!=='ELS':s.loadLevel!=='characteristic');}
