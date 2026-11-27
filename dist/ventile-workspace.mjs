import {mountVentileConnections,ventileConnectionsReport} from './ventile-connections.mjs';
import {mountToolNotes,toolNotesMarkup,studyNoteTitle} from './personal-notes.mjs';
import {plausibilityMarkup} from './plausibility.mjs';
import {bindDoubleReview} from './report-workflow.mjs';
import {esc,reportButtons,archiveReport} from './facade-report.mjs';
import {windTable} from './charge-tables.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const steps=[
 ['general','Données générales'],['wind','Actions SIA'],['weight','Poids propre'],
 ['frame','Ossature et consoles'],['rails','Contrôle statique des filières'],['cladding','Contrôle statique du revêtement'],
 ['connections','Connexions des filières'],['notes','Notes'],['annexes','Plans et annexes'],['review','Contrôle de plausibilité']
];
const calculationTabs=new Set(['wind','weight','cladding','frame','rails']);

export function mountVentile(host,project,zone,{fields,save,actions}){
 const query=new URLSearchParams({sottasElement:project.id+':'+zone.id,sottasMenu:'1',sottasAnnexes:'1',v:'support-revetement'});
 host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar">'+
  '<a class="facade-sidebar-title" href="#atelier-ventile">Façades ventilées<span>Toutes les zones</span></a><nav aria-label="Étapes de la façade ventilée">'+
  steps.map(([id,title])=>'<button type="button" data-ventile-step="'+id+'">'+title+'</button>').join('')+
  '</nav></aside><div class="facade-content"><section class="panel" data-ventile-content></section>'+
  '<div class="atelier-embed" data-ventile-calculation hidden><iframe title="Calcul de façade ventilée" src="./facade-ventilee/?'+esc(query)+'"></iframe></div></div></div>';
 const panel=host.querySelector('[data-ventile-content]');
 const calculation=host.querySelector('[data-ventile-calculation]');
 const frame=calculation.querySelector('iframe');
 const windActions=actions.filter(a=>a.family==='Vent'&&a.unit==='kN/m²'&&!a.exteriorOnly&&Number.isFinite(Number(a.value))&&Number(a.value)!==0);
 let active='general',signature='',validated=false,ready=false,selectedWind='',archiveRequest;
 const calculator=()=>frame.contentWindow?.TrameApp;
 const attestationKey='sottas-ventile-approval:'+project.id+':'+zone.id;
 const send=message=>frame.contentWindow?.postMessage(message,location.origin);
 function review(){
  if(!signature){panel.innerHTML='<h2>Contrôle de plausibilité</h2>'+plausibilityMarkup(null);return;}
  const context={project:project.id,id:zone.id,tool:'Façade ventilée',label:zone.name||zone.number||'Façade ventilée',signature};
  panel.innerHTML=plausibilityMarkup(context,{saved:validated,requestContext:JSON.stringify([project.id,'ventile',zone.id,signature])})+
   (validated?reportButtons('data-ventile-print'):'');
  bindDoubleReview(panel.querySelector('[data-plausibility]'));
 }
 function wind(){
  panel.innerHTML='<h2>Actions SIA</h2><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   '<section class="facade-action-group"><h3>Vent</h3><p>Sélectionne la pression ou la succion à appliquer à cette zone.</p>'+
   (windActions.length?windTable(windActions,[selectedWind]):'<p>Aucun cas de vent net disponible dans le projet.</p>')+'</section>';
 }
 function show(tab){
  active=tab;
  host.querySelectorAll('[data-ventile-step]').forEach(button=>{
   if(button.dataset.ventileStep===tab)button.setAttribute('aria-current','step');
   else button.removeAttribute('aria-current');
  });
  calculation.hidden=!calculationTabs.has(tab);
  panel.hidden=calculationTabs.has(tab)&&tab!=='wind';
  if(calculationTabs.has(tab)&&ready)send({type:'sottas-study-tab',tab});
  if(tab==='general'){
   panel.innerHTML='<h2>Données générales</h2><form data-ventile-general><div class="form-grid">'+fields(zone)+'</div><p role="status"></p></form>';

  }
  if(tab==='wind')wind();
  if(tab==='review')review();
  if(tab==='connections'){
   panel.innerHTML='<h2>Connexions des filières</h2><div data-ventile-connections></div>';
   const target=panel.querySelector('[data-ventile-connections]');
   if(!ready){target.textContent='Chargement du modèle des filières…';return;}
   mountVentileConnections(target,calculator()?.getState(),zone.railConnections,zone.railConnectionSelection,(config,selection)=>{
    const next={railConnections:config,railConnectionSelection:selection};
    if(!save(next))return false;
    Object.assign(zone,next);
    send({type:'sottas-ventile-connections',config});
    return true;
   });
  }
  if(tab==='notes'){
   panel.innerHTML='<h2>Notes</h2><div data-tool-notes></div>';
   mountToolNotes(panel.querySelector('[data-tool-notes]'),project,zone.id,'Façades ventilées',studyNoteTitle(zone.name,zone.elementName));
  }
  if(tab==='annexes'){
   const annexes=document.createElement('div');
   panel.replaceChildren(annexes);
   mountAnnexes(annexes,project.id,zone.id).catch(error=>{annexes.textContent=error.message;});
  }
 }
 host.oninput=event=>{
  const form=event.target.closest('[data-ventile-general]');
  if(!form)return;
  const values=new FormData(form);
  const updated=Object.fromEntries(values);
  updated.orientation=values.getAll('orientation').join(', ');
  if(save(updated)){
   Object.assign(zone,updated);
   form.querySelector('[role=status]').textContent='Enregistré automatiquement.';
  }else form.querySelector('[role=status]').textContent='Enregistrement impossible.';
 };
 host.onsubmit=event=>{
  event.preventDefault();
  const form=event.target;
  if(!form.matches('[data-plausibility]')||!form.elements.review.checked||!signature)return;
  send({type:'sottas-ventile-attest',signature,checked:true});
 };
 host.onchange=event=>{
  if(validated&&event.target.matches('[data-plausibility] input[name=review]')&&!event.target.checked){
   send({type:'sottas-ventile-attest',signature,checked:false});
  }
 };
 host.onclick=event=>{
  const button=event.target.closest('button');
  if(button?.dataset.ventileStep)show(button.dataset.ventileStep);
  if(button?.dataset.wind&&ready)send({type:'sottas-apply-project-wind',id:button.dataset.wind});
  if(button?.matches('[data-ventile-print]')&&validated){
   if(!button.hasAttribute('data-archive-report'))send({type:'sottas-ventile-print'});
   else if(!archiveRequest){
    const request=crypto.randomUUID();
    archiveRequest={button,request,signature};
    button.disabled=true;
    send({type:'sottas-ventile-archive',request});
   }
  }
 };
 function receive(event){
  if(event.source!==frame.contentWindow||event.origin!==location.origin)return;
  const message=event.data;
  if(message?.type==='sottas-actions-ready'){
   ready=true;
   send({type:'sottas-project-actions',actions,language:window.sottasLanguage});
   send({type:'sottas-ventile-connections',config:zone.railConnections??{}});
   send({type:'sottas-ventile-status'});
   if(active==='connections')show(active);
   if(calculationTabs.has(active))send({type:'sottas-study-tab',tab:active});
  }else if(message?.type==='sottas-ventile-height'&&Number.isFinite(message.height)){
   frame.style.height=Math.max(500,message.height)+'px';
  }else if(message?.type==='sottas-ventile-validation'){
   if(signature===message.signature&&validated===Boolean(message.signature&&message.validated))return;
   signature=message.signature;
   validated=Boolean(signature&&message.validated);
   if(active==='review')review();
  }else if(message?.type==='sottas-ventile-wind'){
   selectedWind=message.id??'';
   if(active==='wind')wind();
  }else if(message?.type==='sottas-ventile-archive-result'&&archiveRequest&&message.request===archiveRequest.request){
   const pending=archiveRequest;
   archiveRequest=null;
   pending.button.disabled=false;
   if(!validated||signature!==pending.signature)return;
   if(message.error){
    const status=pending.button.closest('.attestation-actions')?.querySelector('[data-approval-status]');
    if(status)status.textContent=message.error;
    return;
   }
   let validation;
   try{validation=JSON.parse(localStorage.getItem(attestationKey));}catch{}
   if(validation?.signature!==signature){
    validation={signature,date:new Date().toISOString()};
    try{localStorage.setItem(attestationKey,JSON.stringify(validation));}catch{}
   }
   archiveReport(project,'Rapport statique · Façade ventilée',message.html,{button:pending.button,validation:{...validation,context:String(zone.calculationVersion?.previous?.length??0)},
    context:{tool:'Façade ventilée',id:zone.id,href:'#atelier-ventile/'+encodeURIComponent(zone.id)}});
  }else if(message?.type==='sottas-annex-print'&&validated){
   const request=message.request;
   Promise.all([toolNotesMarkup(project,zone.id,'Façades ventilées',studyNoteTitle(zone.name,zone.elementName)),annexMarkup(project.id,zone.id)])
    .then(([notes,annexes])=>send({type:'sottas-annex-print-result',request,
     markup:ventileConnectionsReport(calculator()?.getState(),zone.railConnections,zone.railConnectionSelection)+notes+annexes,
    reportProject:project,record:{...zone,quantity:undefined}}))
    .catch(error=>send({type:'sottas-annex-print-result',request,error:error.message}));
  }
 }
 window.addEventListener('message',receive);
 const observer=new MutationObserver(()=>{
  if(!host.isConnected){window.removeEventListener('message',receive);observer.disconnect();}
 });
 observer.observe(host.parentNode,{childList:true});
 show('general');
}
