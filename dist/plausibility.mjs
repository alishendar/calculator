import {cornerReferences} from './corner-model.mjs';
const storageKey='sottas-plausibility-attestation-v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(storageKey))??{}}catch{return {}}};
const id=c=>JSON.stringify([c.project,c.tool,c.id]);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function fingerprint(value){
 let a=0x811c9dc5,b=0x369c9a01;
 for(const char of JSON.stringify(value)??''){
  const n=char.codePointAt(0);
  a=Math.imul(a^n,16777619);b=Math.imul(b^n,2246822519);
 }
 return a.toString(36)+':'+b.toString(36);
}
export function elementValidationContext({quantity,...element}){
 return fingerprint(element);
}
export function facadeValidationContext(project,{quantity,...element},study,actions){
 return fingerprint([element,study,project.profiles,project.fills,actions.map(a=>[a.id,a.value,a.unit,a.source,a.normal,a.exteriorOnly,a.zone,a.family])]);
}
const asNumber=value=>value==null||String(value).trim()===''?null:Number(value);
function geometrySnapshot({history,quantity,revisionNotes,revisionDate,...element}){
 return element;
}
export function calculationDependencies(project,element,actions=[],linked=[]){
 const elements=[element,...linked.map(ref=>project.elements.find(item=>item.id===ref.id))].filter(Boolean);
 const profileIds=new Set(),fillIds=new Set();
 for(const e of elements){
  [e.profile,e.secondary].filter(Boolean).forEach(id=>profileIds.add(id));
  if(e.fill)fillIds.add(e.fill);
  const grid=e.facade??e.grid;
  [...(grid?.posts??[]),...(grid?.beams??grid?.rails??[])].forEach(row=>{if(row.ref)profileIds.add(row.ref);});
  Object.values(grid?.fills??{}).forEach(row=>{const id=typeof row==='string'?row:row.ref;if(id)fillIds.add(id);});
  if(e.corner){
   const refs=cornerReferences(e.corner);
   refs.profiles.forEach(id=>profileIds.add(id));
   refs.fills.forEach(id=>fillIds.add(id));
  }
 }
 const snapshots=[];
 for(const e of elements){
  snapshots.push({key:'element:'+e.id,label:'Géométrie / axes · '+e.name,signature:fingerprint(geometrySnapshot(e))});
  snapshots.push({key:'version:'+e.id,label:'Version de la fiche · '+e.name,signature:String((e.history?.length??0)+1)});
 }
 for(const [ids,records,label] of [[profileIds,project.profiles,'Profilé'],[fillIds,project.fills,'Remplissage']]){
  for(const id of ids){
   const item=records.find(r=>r.id===id);
   snapshots.push({key:label+':'+id,label:label+' · '+(item?.name??id),signature:item?fingerprint(geometrySnapshot(item)):null});
  }
 }
 for(const action of new Map(actions.filter(a=>a.id&&a.id!=='G').map(a=>[a.id,a])).values()){
  const value=asNumber(action.value);
  snapshots.push({key:'action:'+action.id,label:action.name??action.id,value,unit:action.unit??'',
   signature:fingerprint([value,action.unit??'',action.zone??'',action.family??'',action.normal??null,action.exteriorOnly??null])});
 }
 return snapshots;
}
function readLocal(key){
 try{return JSON.parse(localStorage.getItem(key)??'null');}catch{return null;}
}
export function ventilatedActions(project,id,availableActions){
 const scope=project.id+':'+id;
 const study=readLocal('trame-study-v1:'+scope),model=readLocal('trame-elastic-v1:'+scope);
 const applied=study?.appliedWind;
 const selections=[
  study?.sottasWindKey&&applied&&{id:study.sottasWindKey,name:applied.label,unit:'kN/m²',value:applied.wind==='suction'?-applied.value:applied.value},
  model?.seismic?.id&&{id:model.seismic.id,name:model.seismic.label,unit:'kN',value:model.seismic.force}
 ].filter(Boolean);
 return selections.map(action=>({...availableActions.find(item=>item.id===action.id),...action}));
}
export function dependencyDifferences(before,after){
 const lookup=new Map(after.map(row=>[row.key,row]));
 return before.flatMap(old=>{
  const now=lookup.get(old.key);
  if(now?.signature===old.signature)return [];
  if(old.key.startsWith('action:')){
   const value=row=>row.value==null?'—':new Intl.NumberFormat('fr-CH',{maximumFractionDigits:6}).format(row.value)+(row.unit?' '+row.unit:'');
   return ['Action · '+old.label+' : '+value(old)+(now?' → '+value(now)+(old.value===now.value&&old.unit===now.unit?' (paramètres modifiés)':''):' → supprimée ou désactivée')];
  }
  return [old.label+(now?.signature?' modifié':' supprimé')];
 });
}
export function changedProjectActions(project,selected,available){
 const before=calculationDependencies(project,null,selected);
 return dependencyDifferences(before,calculationDependencies(project,null,available));
}
export function calculationReview(project,availableActions,studies=[],siaSignature){
 const actions=[...availableActions,...project.actions];
 const list=currentValidations(project,availableActions,studies,siaSignature);
 const currentIds=new Set(list.map(id));
 const stored=read();
 let updated=false;
 const review=validatedCalculations(project.id).flatMap(record=>{
  const element=project.elements.find(e=>e.id===record.id);
  const study=studies.find(item=>item.id===record.id);
  const bolt=record.tool==='Assemblages vissés'?readLocal('sottas-assemblages:'+project.id):null;
  if(!element&&!study&&!bolt&&record.tool!=='Actions SIA')return [];
  const saved=record.dependencies??calculationDependencies(project,null,study?.actions??bolt?.actions??(
   record.tool==='Façade ventilée'?ventilatedActions(project,record.id,actions):[]));
  const dependencies=saved.map(row=>row.key);
  const liveActions=actions.filter(action=>dependencies.includes('action:'+action.id));
  const live=calculationDependencies(project,element,liveActions,study?.elements??[]);
  const reasons=dependencyDifferences(saved,live);
  const current=currentIds.has(id(record))&&!record.invalidated&&!reasons.length;
  if(current&&!record.dependencies&&record.tool!=='Actions SIA'){
   const baseline=record.tool==='Façade'?actions.filter(action=>project.facadeStudies?.[record.id]?.actions.includes(action.id)):
    record.tool==='Façade ventilée'?ventilatedActions(project,record.id,actions):study?.actions??bolt?.actions??[];
   if(stored[id(record)]?.date===record.date){
    stored[id(record)].dependencies=calculationDependencies(project,element,baseline,study?.elements??[]);
    updated=true;
   }
  }
  if(current&&!record.history?.length)return [];
  const href=record.href??'#'+(record.tool==='Acrotères'?'acroteres':'sous-constructions')+'/'+encodeURIComponent(record.id);
  if(!current&&!reasons.length)reasons.push(record.tool==='Actions SIA'?'Hypothèses ou données SIA modifiées.':'Données du calcul ou de l’élément modifiées depuis la validation.');
  return [{...record,href,reasons,current}];
 });
 if(updated)try{localStorage.setItem(storageKey,JSON.stringify(stored));}catch{}
 return review;
}
export function beamValidationContext(height,profile){
 return fingerprint([Number(height)||0,profile??null]);
}
export function beamSignature(model){
 const {inspection,...inputs}=model;
 return JSON.stringify(inputs);
}
export function cornerSignature(project,element,cases){
 const refs=cornerReferences(element.corner);
 const parts=[element.corner,cases,refs.profiles.map(id=>project.profiles.find(p=>p.id===id))];
 if(element.corner.faces)parts.push(refs.fills.map(id=>project.fills.find(f=>f.id===id)));
 return fingerprint(parts);
}
export function technicalSignature(study){
 return JSON.stringify(study,(_,value)=>value instanceof File?[value.name,value.size,value.lastModified]:value);
}
export function currentValidations(project,availableActions,studies=[],siaSignature){
 return validatedCalculations(project.id).filter(record=>{
  if(record.tool==='Actions SIA')return record.signature===siaSignature;
  if(record.tool==='Assemblages vissés'){
   try{return record.signature===fingerprint(JSON.parse(localStorage.getItem('sottas-assemblages:'+project.id)));}catch{return false;}
  }
  if(['Acrotères','Sous-constructions'].includes(record.tool)){
   const study=studies.find(s=>s.id===record.id);
   if(!study)return false;
   const signature=technicalSignature(study);
   return record.signature===signature||record.signature===fingerprint(signature);
  }
  return currentElementValidation(record,project,availableActions);
 }).map(record=>({...record,href:record.href??('#'+(record.tool==='Acrotères'?'acroteres':'sous-constructions')+'/'+encodeURIComponent(record.id))}));
}
function currentElementValidation(record,project,availableActions){
  const element=project.elements.find(e=>e.id===record.id);
  if(!element)return false;
  if(record.invalidated)return false;
  if(record.tool==='Façade ventilée')return element.kind==='Façade ventilée'&&record.context===elementValidationContext(element);
  if(record.tool==='Angle 3D')return Boolean(element.corner)&&record.signature===cornerSignature(project,element,project.cornerStudies?.[element.id]??[]);
  if(record.tool==='Façade'){
   const study=project.facadeStudies?.[element.id];
   const actions=[...project.actions,...availableActions].filter(a=>a.id!=='G'&&study?.actions.includes(a.id));
   return record.context===facadeValidationContext(project,element,study,actions);
  }
  try{
   const model=JSON.parse(localStorage.getItem('atelier-poutres-v2:'+project.id+':'+element.id));
   const profile=project.profiles.find(p=>'sottas:'+p.id===model.profile);
   return record.signature===beamSignature(model)&&record.context===beamValidationContext(element.height,profile);
  }catch{return false;}
}
export function validationFor(c){
 if(!c)return null;
 const record=read()[id(c)];
 return !record?.invalidated&&record?.signature===c.signature&&record.context===c.context&&
  (!record.dependencies||!c.dependencies||!dependencyDifferences(record.dependencies,c.dependencies).length)?record:null;
}
export function validatedCalculations(project){
 return Object.values(read()).filter(v=>v.project===project).sort((a,b)=>b.date.localeCompare(a.date));
}
const attestationParagraphs=[
 'J’ai pris connaissance du fait que ce calcul est automatisé et que ses résultats peuvent comporter des erreurs.',
 'J’ai vérifié les données, les hypothèses et les résultats par des contrôles de plausibilité indépendants de l’outil.',
 'J’assume la responsabilité de ce calcul et de l’utilisation de ses résultats.'
];
export const attestationText=attestationParagraphs.join(' ');
export const attestationCheckbox=(checked=false)=>'<label class="attestation-check"><input required type="checkbox" name="review" '+(checked?'checked':'')+'>'+
 '<span>'+attestationParagraphs.map(text=>'<span>'+esc(text)+'</span>').join('')+'</span></label>';

export function plausibilityMarkup(c){
 if(!c)return '<p>Termine le calcul avant de pouvoir l’attester.</p>';
 const saved=validationFor(c);
 return '<div class="attestation-card"><h2>Contrôle de plausibilité</h2><p class="attestation-object">'+esc(c.label)+'</p><form data-plausibility>'+
  attestationCheckbox(Boolean(saved))+'<div class="attestation-actions"><button class="attestation-save" type="submit">Enregistrer l’attestation</button><p role="status">'+
  (saved?'Attestation enregistrée.':'Enregistre l’attestation pour autoriser l’impression du rapport.')+'</p></div></form></div>';
}
const internalRecipients=['chef','rt','dessin'];
const externalApprovals=['dt','archi','ingenieur'];
export function saveDistribution(record,key,checked){
 if(![...internalRecipients,'externe',...externalApprovals].includes(key))return false;
 const records=read(),saved=records[id(record)];
 if(!saved||saved.signature!==record.signature||saved.context!==record.context)return false;
 const distribution={...saved.distribution};
 if(externalApprovals.includes(key)&&!distribution.externe)return false;
 distribution[key]=Boolean(checked);
 if(key==='externe'&&!checked)for(const approval of externalApprovals)delete distribution[approval];
 saved.distribution=distribution;
 try{localStorage.setItem(storageKey,JSON.stringify(records));return true;}catch{return false;}
}
export function clearPlausibility(c){
 const records=read();
 if(!records[id(c)])return;
 records[id(c)].invalidated=true;
 try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{}
}
export function savePlausibility(c,form){
 if(!c)return 'Relance le calcul avant de valider.';
 if(!form.elements.namedItem('review').checked)return 'Coche la case pour confirmer l’attestation.';
 return registerPlausibility(c);
}
export function registerPlausibility(c){
 const previous=validationFor(c);
 const records=read(),{project,tool,label,href,signature,context,dependencies}=c;
 const old=records[id(c)];
 const history=old?[...(old.history??[])]:[];
 if(old&&!previous){
  const {history:prior,...superseded}=old;
  history.push(superseded);
 }
 records[id(c)]={project,tool,id:c.id,label,href,signature,context,dependencies,date:new Date().toISOString(),distribution:previous?.distribution,history};
 try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{return 'L’attestation ne peut pas être enregistrée dans ce navigateur.';}
 return '';
}
