import {bindCalculationVersions} from './calculation-versions.mjs';
import {esc,reportButtons,archiveReport} from './facade-report.mjs';
import {windTable} from './charge-tables.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const steps=[
 ['general','Données générales'],['wind','Actions SIA'],['weight','Poids propre'],
 ['cladding','Statique du revêtement'],['frame','Ossature et consoles'],['rails','Contrôle statique des filières'],
 ['annexes','Plans et annexes'],['review','Contrôle de plausibilité']
];
const calculationTabs=new Set(['wind','weight','cladding','frame','rails']);

export function mountVentile(host,project,zone,{fields,save,actions}){
 const query=new URLSearchParams({sottasElement:project.id+':'+zone.id,sottasMenu:'1',sottasAnnexes:'1',v:'approbations'});
 host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar">'+
  '<a class="facade-sidebar-title" href="#atelier-ventile">Façades ventilées<span>Toutes les zones</span></a><nav aria-label="Étapes de la façade ventilée">'+
  steps.map(([id,title])=>'<button type="button" data-ventile-step="'+id+'">'+title+'</button>').join('')+
  '</nav></aside><div class="facade-content"><section class="panel" data-ventile-content></section>'+
  '<div class="atelier-embed" data-ventile-calculation hidden><iframe title="Calcul de façade ventilée" src="./facade-ventilee/?'+esc(query)+'"></iframe></div></div></div>';
 const panel=host.querySelector('[data-ventile-content]');
 const calculation=host.querySelector('[data-ventile-calculation]');
 const frame=calculation.querySelector('iframe');
 const windActions=actions.filter(a=>a.family==='Vent'&&a.unit==='kN/m²'&&!a.exteriorOnly&&Number.isFinite(Number(a.value))&&Number(a.value)!==0);
 let active='general',signature='',validated=false,ready=false,selectedWind='',archiveRequest,versionState,versionKey;
 const calculator=()=>frame.contentWindow?.TrameApp;
 function readVersion(){
  const model=calculator()?.capture()??null;
  const {calculationVersion,...info}=zone;
  const encoded=JSON.stringify([model,info,calculationVersion]);
  if(versionKey!==encoded){versionKey=encoded;versionState={model,info,calculationVersion};}
  return versionState;
 }
 const attestationKey='sottas-ventile-approval:'+project.id+':'+zone.id;
 const send=message=>frame.contentWindow?.postMessage(message,location.origin);
 function review(){
  panel.innerHTML='<h2>Contrôle de plausibilité</h2>'+
   (signature?'<p>Vérifie les données, les hypothèses et les résultats par un contrôle indépendant.</p>'+
    '<label class="check"><input type="checkbox" data-ventile-review'+(validated?' checked':'')+'> Je confirme avoir effectué le contrôle de plausibilité pour cette zone.</label>'+
    (validated?reportButtons('data-ventile-print'):''):
    '<p>Le calcul doit être disponible pour contrôler sa plausibilité.</p>');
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
   panel.innerHTML='<h2>Données générales</h2><div data-calculation-versions></div><form data-ventile-general><div class="form-grid">'+fields(zone)+'</div><p role="status"></p></form>';
   bindCalculationVersions(host,{read:readVersion,busy:()=>!ready,refresh:()=>show('general'),write:next=>{
    if(!next.model)throw Error('Attends le chargement du calcul.');
    const updated={...next.info,calculationVersion:next.calculationVersion};
    if(!save(updated))return false;
    Object.assign(zone,updated);
    calculator().restore(next.model);
    validated=false;
    send({type:'sottas-ventile-attest',signature,checked:false});
    return true;
   }});
  }
  if(tab==='wind')wind();
  if(tab==='review')review();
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
 host.onsubmit=event=>event.preventDefault();
 host.onchange=event=>{
  if(event.target.matches('[data-ventile-review]')){
   event.target.disabled=true;
   send({type:'sottas-ventile-attest',signature,checked:event.target.checked});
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
   send({type:'sottas-ventile-status'});
   if(calculationTabs.has(active))send({type:'sottas-study-tab',tab:active});
  }else if(message?.type==='sottas-ventile-height'&&Number.isFinite(message.height)){
   frame.style.height=Math.max(500,message.height)+'px';
  }else if(message?.type==='sottas-ventile-validation'){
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
   annexMarkup(project.id,zone.id).then(markup=>send({type:'sottas-annex-print-result',request,markup,
    reportProject:project,record:{...zone,quantity:undefined}}),
    error=>send({type:'sottas-annex-print-result',request,error:error.message}));
  }
 }
 window.addEventListener('message',receive);
 const observer=new MutationObserver(()=>{
  if(!host.isConnected){window.removeEventListener('message',receive);observer.disconnect();}
 });
 observer.observe(host.parentNode,{childList:true});
 show('general');
}
