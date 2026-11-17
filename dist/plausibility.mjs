import {cornerReferences} from './corner-model.mjs';
const storageKey='sottas-plausibility-v2';
const read=()=>{try{return JSON.parse(localStorage.getItem(storageKey))??{}}catch{return {}}};
const id=c=>JSON.stringify([c.project,c.tool,c.id]);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const pn=value=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:5}).format(value);
const axes=['X','Y','Z'];
export function reactionExercise(loads,supports){
 const candidates=axes.flatMap((_,axis)=>{
  const relevant=loads.filter(l=>l.axis===axis&&l.value!==0);
  const locked=supports.filter(a=>a.locks.includes(axis));
  const magnitudes=relevant.map(l=>Math.abs(l.value)*(l.length??1));
  if(!locked.length||!relevant.length)return [];
  return axes.flatMap((_,arm)=>{
   if(arm===axis)return [];
   const ordered=[...locked].sort((a,b)=>a.position[arm]-b.position[arm]);
   const first=ordered[0],last=ordered.at(-1),span=last.position[arm]-first.position[arm];
   const score=magnitudes.reduce((sum,value)=>sum+value,0);
   const leverage=relevant.reduce((sum,l)=>sum+Math.abs(l.value*(l.length??1)*(l.center[arm]-first.position[arm])),0);
   return [{axis,arm,relevant,first,last,span,leverage,score:score*(span>1e-7?2:1)}];
  });
 }).sort((a,b)=>b.score-a.score||b.leverage-a.leverage||b.span-a.span);
 const chosen=candidates[0];
 if(!chosen)return null;
 const {axis,arm,relevant,first,last,span}=chosen;
 const coordinate=axes[arm],direction=axes[axis],two=span>1e-7,origin=first.position[arm];
 const force=relevant.reduce((sum,l)=>sum+l.value*(l.length??1),0);
 const moment=relevant.reduce((sum,l)=>sum+l.value*(l.length??1)*(l.center[arm]-origin),0);
 const second=two?-moment/span:0;
 const label=a=>a.name+' ('+coordinate+' = '+pn(a.position[arm])+' m)';
 const describe=two?'Modèle simplifié à deux appuis : seuls '+label(first)+' et '+label(last)+' reprennent les forces suivant '+direction+'. Aucun couple aux appuis dans ce modèle.':
  'Modèle simplifié à un encastrement : '+label(first)+' reprend les forces suivant '+direction+' et le moment associé.';
 const momentAxis=3-arm-axis;
 const sign=(axis-arm+3)%3===1?1:-1;
 return {context:describe, loads:relevant.map(l=>[l.name,pn(l.value)+(l.length==null?' kN':' kN/m'),
  l.length==null?'Ponctuelle':pn(l.length)+' m',pn(l.center[arm])+' m']),
  coordinate,questions:[
   {label:'Quelle réaction signée suivant '+direction+' trouves-tu à '+first.name+', en kN ?',hint:'Utilise l’équilibre des forces et des moments. Compte les charges réparties sur leur longueur chargée.',expected:-force-second,tolerance:Math.max(.02,Math.abs(force-second)*.002)},
   two?{label:'Et à '+last.name+', quelle réaction signée suivant '+direction+' obtiens-tu, en kN ?',hint:'Prends les moments autour de '+first.name+' et utilise le bras de levier entre les deux appuis.',expected:second,tolerance:Math.max(.02,Math.abs(second)*.002)}:
    {label:'Quel couple de réaction signé autour de '+axes[momentAxis]+' faut-il à '+first.name+', en kN·m ?',hint:'Prends les moments au droit de l’encastrement avec la règle de la main droite.',expected:-sign*moment,tolerance:Math.max(.02,Math.abs(moment)*.002)}
  ]};
}
function fingerprint(value){
 let a=0x811c9dc5,b=0x369c9a01;
 for(const char of JSON.stringify(value)??''){
  const n=char.codePointAt(0);
  a=Math.imul(a^n,16777619);b=Math.imul(b^n,2246822519);
 }
 return a.toString(36)+':'+b.toString(36);
}
export function facadeValidationContext(project,element,study,actions){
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
export function currentValidations(project,availableActions){
 return validatedCalculations(project.id).filter(record=>{
  const element=project.elements.find(e=>e.id===record.id);
  if(!element)return false;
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
 });
}
export function validationFor(c){
 if(!c)return null;
 const record=read()[id(c)];
 return record?.signature===c.signature&&record.context===c.context?record:null;
}
export function validatedCalculations(project){
 return Object.values(read()).filter(v=>v.project===project).sort((a,b)=>b.date.localeCompare(a.date));
}
export function plausibilityMarkup(c){
 if(!c)return '<p>Un calcul complet avec des charges et des appuis est nécessaire pour générer le contrôle de plausibilité.</p>';
 const saved=validationFor(c);
 return '<h2>Contrôle de plausibilité</h2><p>'+esc(c.label)+'</p><p>'+esc(c.contextText)+'</p>'+
  '<div class="report-table"><table><thead><tr><th>Charge</th><th>Intensité signée</th><th>Longueur chargée</th><th>'+esc(c.coordinate)+' du point d’application / centre</th></tr></thead>'+
  '<tbody>'+c.loads.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('')+
  '</tbody></table></div><form data-plausibility>'+
  c.questions.map((q,i)=>'<p><label>'+esc(q.label)+'<br><small>'+esc(q.hint)+'</small><br><input required inputmode="decimal" name="q'+i+
   '" value="'+esc(saved?.answers[i]??'')+'"></label></p>').join('')+
  '<p><label><input required type="checkbox" name="review" '+(saved?'checked':'')+'> '+esc(c.review)+'</label></p>'+
  '<button type="submit">Valider le contrôle</button><p role="status">'+(saved?'✓ Contrôle validé. Le rapport peut être imprimé.':
   'Réponds aux trois vérifications pour autoriser l’impression du rapport.')+'</p></form>';
}
export function savePlausibility(c,form){
 if(!c)return 'Relance le calcul avant de valider.';
 const answers=[],errors=[];
 c.questions.forEach((q,i)=>{
  const raw=form.elements.namedItem('q'+i).value.trim();
  const answer=Number(raw.replace(/[\s’']/g,'').replace('−','-').replace(',','.'));
  answers.push(raw);
  if(!raw||!Number.isFinite(answer)||!Number.isFinite(q.expected)||Math.abs(answer-q.expected)>q.tolerance)errors.push(i+1);
 });
 if(errors.length)return 'Vérifie les réponses '+errors.join(', ')+' et leurs unités.';
 if(!form.elements.namedItem('review').checked)return 'Confirme la vérification du schéma.';
 const records=read(),{project,tool,label,href,signature,context}=c;
 records[id(c)]={project,tool,id:c.id,label,href,signature,context,answers,date:new Date().toISOString()};
 try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{return 'Le contrôle ne peut pas être enregistré dans ce navigateur.';}
 return '';
}
