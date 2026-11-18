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
 return record?.signature===c.signature&&record.context===c.context?record:null;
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
 delete records[id(c)];
 try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{}
}
export function savePlausibility(c,form){
 if(!c)return 'Relance le calcul avant de valider.';
 if(!form.elements.namedItem('review').checked)return 'Coche la case pour confirmer l’attestation.';
 return registerPlausibility(c);
}
export function registerPlausibility(c){
 const previous=validationFor(c);
 const records=read(),{project,tool,label,href,signature,context}=c;
 records[id(c)]={project,tool,id:c.id,label,href,signature,context,date:new Date().toISOString(),distribution:previous?.distribution};
 try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{return 'L’attestation ne peut pas être enregistrée dans ce navigateur.';}
 return '';
}
