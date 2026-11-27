import {mountToolNotes} from './personal-notes.mjs';
import {bindCalculationVersions} from './calculation-versions.mjs';
import {esc,reportButtons,printReport} from './facade-report.mjs';

import {plausibilityMarkup,savePlausibility,validationFor,fingerprint,attestationText} from './plausibility.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const steps=[['general','Informations générales'],['situation','Situation'],['loads','Charges'],
 ['welds','Soudures'],['base','Platines'],['results','Contrôle statique et résultats'],
 ['notes','Notes'],['annexes','Plans et annexes'],['review','Contrôle de plausibilité']];
const calculatorSteps={situation:'situation',loads:4,welds:5,base:6,results:'results'};

export function mountGuardrail(host,project,compassField,storage){
 const key=storage??('sottas-garde-corps:'+(project?.id??'local'));
 let general={};
 try{general=JSON.parse(localStorage.getItem(key+':general'))??{};}catch{}
 const write=()=>localStorage.setItem(key+':general',JSON.stringify(general));
 host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="#accueil">Garde-corps<span>SOTTAS Engineering</span></a>'+
  '<nav aria-label="Étapes du garde-corps">'+steps.map(([id,label])=>'<button type="button" data-guardrail-step="'+id+'">'+label+'</button>').join('')+
  '</nav></aside><div class="facade-content"><section class="panel" data-guardrail-panel></section>'+
  '<section class="panel" data-guardrail-atelier hidden></section></div></div>';
 const panel=host.querySelector('[data-guardrail-panel]'), atelier=host.querySelector('[data-guardrail-atelier]');
 let engine;
 const calculator=()=>engine;
 async function loadCalculator(){
  const [{mountGuardrailCalculator},{mountWorkshop}]=await Promise.all([import('./garde-corps/src/app.bundle.js'),import('./workshop-dom.mjs')]);
  const view=await mountWorkshop(atelier,'garde-corps','src/style.css');
  if(!host.isConnected)return;
  view.body.querySelectorAll(':scope > nav,main > aside > small,main > aside > h1,main > aside > p,footer').forEach(el=>el.remove());
  const sectionStyle=document.createElement('style');
  sectionStyle.textContent=`@media screen{
    [data-section="base"] #output:not([hidden]),[data-section="welds"] #output:not([hidden]){display:block!important}
    [data-section="base"] #output>:not(#baseSection),[data-section="welds"] #output>:not(#weldSection){display:none!important}
   }`;
  view.body.append(sectionStyle);
  view.body.querySelector('header').hidden=true;
  view.body.querySelector('#tabs').hidden=true;
  engine=mountGuardrailCalculator(view,key);
  show(active);
 }
 let active='general';
 const annexId=key==='sottas-garde-corps:'+(project?.id??'local')?'garde-corps':key;
 let versionRecord,versionStateKey;
 function versionState(){
  const {calculationVersion,...data}=general;
  const model=calculator()?.snapshot()??null;
  const value=JSON.stringify([data,model,calculationVersion]);
  if(versionStateKey!==value){versionStateKey=value;versionRecord={model,general:data,calculationVersion};}
  return versionRecord;
 }
 function setupVersions(){
  bindCalculationVersions(host,{read:versionState,refresh:()=>show('general'),write:next=>{
   if(!next.model)throw Error('Attends le chargement du calcul.');
   const before=localStorage.getItem(key);
   localStorage.setItem(key,JSON.stringify(next.model));
   const savedGeneral={...next.general,calculationVersion:next.calculationVersion};
   try{localStorage.setItem(key+':general',JSON.stringify(savedGeneral));}
   catch(error){if(before==null)localStorage.removeItem(key);else localStorage.setItem(key,before);throw error;}
   general=savedGeneral;
   calculator()?.restoreSnapshot(next.model);
   return true;
  }});
 }
 function context(){
  const model=calculator()?.signature();
  return model?{project:project?.id??'local',tool:'Garde-corps',id:annexId,label:general.name||'Garde-corps',
   href:location.hash||'#garde-corps',signature:fingerprint([model,general])}:null;
 }
 const field=(name,label,type='text')=>'<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(general[name]??'')+'"></label>';
 function show(step){
  active=step;
  for(const button of host.querySelectorAll('[data-guardrail-step]')){
   if(button.dataset.guardrailStep===step)button.setAttribute('aria-current','step');
   else button.removeAttribute('aria-current');
  }
  const embedded=Object.hasOwn(calculatorSteps,step);
  panel.hidden=embedded;
  atelier.hidden=!embedded;
  if(embedded){const view=atelier.shadowRoot?.querySelector('.sottas-guardrail');if(view)view.dataset.section=step;calculator()?.select(calculatorSteps[step]);return;}
  if(step==='review'){
   const review=context();
   panel.innerHTML=plausibilityMarkup(review)+(validationFor(review)?reportButtons('data-guardrail-report',{archive:Boolean(project?.id)}):'');
   return;
  }
  if(step==='notes'){
   panel.innerHTML='<h2>Notes</h2><div data-tool-notes></div>';
   mountToolNotes(panel.querySelector('[data-tool-notes]'),project,annexId,'Garde-corps',general.name);return;
  }
  if(step==='annexes'){
   panel.innerHTML='<h2>Plans et annexes</h2><div data-guardrail-annexes></div>';
   if(project)mountAnnexes(panel.querySelector('[data-guardrail-annexes]'),project.id,annexId,{paste:true}).catch(error=>{
    const target=panel.querySelector('[data-guardrail-annexes]');
    if(target)target.textContent=error.message;
   });
   else panel.querySelector('[data-guardrail-annexes]').textContent='Sélectionne un projet pour joindre des plans.';
   return;
  }
  if(step==='general')panel.innerHTML='<h2>Informations générales</h2>'+(storage?'':'<div data-calculation-versions></div>')+
   (project?'<p>Affaire '+esc([project.number,project.name].filter(Boolean).join(' · '))+'</p>':'')+
   '<form data-guardrail-general><div class="form-grid">'+field('number','Numéro de l’étude')+field('name','Nom de l’étude')+
   field('facade','Façade / niveau')+field('date','Date de l’étude','date')+compassField(general.orientation??'')+
   '<label class="field wide">Commentaires<textarea name="notes">'+esc(general.notes)+'</textarea></label></div><p role="status"></p></form>';
  if(step==='general')setupVersions();
 }
 loadCalculator().catch(error=>{atelier.textContent='Impossible de charger le garde-corps. '+error.message;});
 host.onsubmit=event=>{
  if(event.target.matches('[data-guardrail-general]'))event.preventDefault();
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const review=context();
  if(!review)return;
  const error=savePlausibility(review,event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else show('review');
 };
 host.oninput=event=>{
  const form=event.target.closest('[data-guardrail-general]');
  if(!form)return;
  const data=new FormData(form);
  Object.assign(general,Object.fromEntries(data),{orientation:data.getAll('orientation').join(', '),review:''});
  try{write();form.querySelector('[role=status]').textContent='Enregistré automatiquement.';}
  catch{form.querySelector('[role=status]').textContent='Enregistrement impossible.';}
 };
 host.onclick=async event=>{
  const button=event.target.closest('[data-guardrail-step]');
  if(button)show(button.dataset.guardrailStep);
  const report=event.target.closest('[data-guardrail-report]');
  if(!report)return;
  const review=context(),validation=validationFor(review),model=calculator()?.signature();
  if(!validation||!model)return;
  report.disabled=true;
  try{
   const annexes=project?await annexMarkup(project.id,annexId):'';
   if(!report.isConnected||validationFor(context())?.date!==validation.date)return;
   const intro='<h2>Informations générales</h2><p>'+esc([general.number,general.name,general.facade,general.date].filter(Boolean).join(' · '))+
    '</p><p>'+esc(general.notes??'')+'</p><h2>Contrôle de plausibilité</h2><p>'+esc(attestationText)+'</p>';
   const results=calculator().reportMarkup(model);
   if(results)printReport(project,'Rapport statique · '+review.label,intro+results+annexes,{record:versionState(),archive:report.hasAttribute('data-archive-report')?{button:report,context:review,validation}:null});
  }catch(error){panel.querySelector('[data-approval-status]').textContent=error.message;}
  finally{report.disabled=false;}
 };
 show(active);
}
