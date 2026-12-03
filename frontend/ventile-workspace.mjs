import {mountVentileConnections,ventileConnectionsReport} from './ventile-connections.mjs?v=rapport-toles-fixations';
import {mountToolNotes,toolNotesMarkup,studyNoteTitle} from './personal-notes.mjs';
import {plausibilityMarkup} from './plausibility.mjs';
import {bindDoubleReview} from './report-workflow.mjs';
import {esc,reportButtons,archiveReport} from './facade-report.mjs';
import {windTable,combinationGrid,newLoadCase} from './charge-tables.mjs';
import {factorFor} from './sia260-factors.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const steps=[
 ['general','Données générales'],['wind','Actions SIA'],['weight','Poids propre'],['cases','Cas de charges ELU / ELS'],
 ['frame','Ossature et consoles'],['rails','Contrôle statique des filières'],['cladding','Contrôle statique du revêtement'],
 ['connections','Connexions des filières'],['notes','Notes'],['annexes','Plans et annexes'],['review','Contrôle de plausibilité']
];
const calculationTabs=new Set(['wind','weight','cladding','frame','rails']);

export function mountVentile(host,project,zone,{fields,save,actions}){
 const query=new URLSearchParams({sottasElement:project.id+':'+zone.id,sottasMenu:'1',sottasAnnexes:'1',v:'grille-cas-charges'});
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
 const deadLoad={id:'G',family:'Permanente',name:'Poids propre du revêtement'};
 const manualWindId='vent-saisi';
 const editFields='[data-case-name],[data-case-state],[data-sia-mode],[data-case-leading],[data-sia-favourable],[data-factor]';
 const savedCases=()=>zone.railLoadCases??[];
 const selectedActions=()=>zone.railWindActions??(selectedWind?[selectedWind]:[]);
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
  if(!ready){panel.innerHTML='<h2>Actions SIA</h2><p>Chargement des actions…</p>';return;}
  panel.innerHTML='<h2>Actions SIA</h2><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   '<section class="facade-action-group"><h3>Vent</h3><p>Sélectionne les actions à utiliser dans les cas de charges de cette zone.</p>'+
   (windActions.length?windTable(windActions,selectedActions()):'<p>Aucun cas de vent net disponible dans le projet.</p>')+'</section>';
 }
 function caseActions(){
  const selected=windActions.filter(a=>selectedActions().includes(a.id));
  const model=calculator()?.capture();
  const value=model?.params?.w;
  if(!selected.length&&String(value??'').trim()!==''&&Number.isFinite(Number(value)))
   selected.push({id:manualWindId,family:'Vent',name:'Vent saisi',unit:'kN/m²',value:Number(value)*(model.wind==='suction'?-1:1)});
  return [deadLoad,...selected];
 }
 function storeCases(next){
  if(!save(next))return false;
  Object.assign(zone,next);
  syncCases();
  return true;
 }
 function migrateCases(){
  if(zone.railLoadCases)return;
  const record=calculator()?.capture();
  if(!record)return;
  const old=record.study??{};
  const prior=old.cases??[{id:'initial',factors:record.params,windKey:old.sottasWindKey,pressure:record.params.w}];
  const ids=[...new Set(prior.map(item=>item.windKey).filter(id=>windActions.some(action=>action.id===id)))];
  if(!ids.length&&windActions.length===1)ids.push(windActions[0].id);
  const cases=[];
  const selection={};
  for(const item of prior)for(const [state,g,w] of [['ELU','gg','gw'],['ELS','sg','sq']]){
   const next=newLoadCase(cases,state,item.id+'-'+state);
   if(item.name&&prior.length>1)next.name=item.name+' · '+state;
   next.terms={G:Number(item.factors?.[g]??record.params[g]??1),
    [item.windKey||ids[0]||manualWindId]:Number(item.factors?.[w]??record.params[w]??1)};
   cases.push(next);
   if(!selection[state]||item.id===old.caseId)selection[state]=next.id;
  }
  storeCases({railLoadCases:cases,railCaseSelection:selection,railWindActions:ids});
 }
 function resolvedCase(item,rows){
  if(!item)return null;
  const entries=Object.entries(item.terms).filter(([,value])=>String(value).trim()!==''&&Number(value)!==0);
  const ignored=entries.some(([id,value])=>!Number.isFinite(Number(value))||!rows.some(action=>action.id===id));
  const g=Number(item.terms.G??0);
  if(!entries.length||ignored||!Number.isFinite(g)||g<0)return null;
  const wind=entries.reduce((sum,[id,value])=>id==='G'?sum:sum+Number(value)*Number(rows.find(action=>action.id===id).value),0);
  return Number.isFinite(wind)?{name:item.name,g,wind}:null;
 }
 function activeCases(){
  const rows=caseActions(),cases=savedCases(),selection=zone.railCaseSelection??{};
  return Object.fromEntries(['ELU','ELS'].map(state=>[state,resolvedCase(cases.find(item=>item.state===state&&item.id===selection[state]),rows)]));
 }
 function syncCases(){
  if(ready)calculator()?.setLoadCases(activeCases());
 }
 function renderCases(){
  if(!ready){panel.innerHTML='<h2>Cas de charges ELU / ELS</h2><p>Chargement des actions…</p>';return;}
  const rows=caseActions(),cases=savedCases(),selection=zone.railCaseSelection??{},applied=activeCases();
  panel.innerHTML='<h2>Cas de charges ELU / ELS</h2>'+combinationGrid(rows,cases)+
   '<div class="form-grid">'+['ELU','ELS'].map(state=>'<label class="field">Cas '+state+' appliqué<select data-ventile-case-state="'+state+'">'+
    '<option value="">Choisir un cas</option>'+cases.filter(item=>item.state===state).map(item=>'<option value="'+esc(item.id)+'"'+
    (selection[state]===item.id?' selected':'')+(resolvedCase(item,rows)?'':' disabled')+'>'+esc(item.name)+'</option>').join('')+'</select></label>').join('')+'</div>'+
   (!applied.ELU||!applied.ELS?'<p>Un cas renseigné est requis pour chaque état limite. Vérifie les actions sélectionnées et le coefficient du poids propre, qui doit être positif ou nul.</p>':'')+
   '<p role="status" data-ventile-case-status></p>';
 }
 function changeCases(cases,selection=zone.railCaseSelection??{}){
  if(storeCases({railLoadCases:cases,railCaseSelection:selection}))renderCases();
  else panel.querySelector('[data-ventile-case-status]').textContent='Enregistrement impossible.';
 }
 // Le rapport est paginé dans le cadre du calcul : un cadre masqué (display:none) n'a pas de mise en page
 // et Paged.js échoue (« getBoundingClientRect » de null). Pendant l'impression, le cadre est rendu hors écran.
 function startPrintLayout(){
  if(!calculation.hidden)return;
  calculation.dataset.printLayout='';
  calculation.style.cssText='position:fixed;left:-20000px;top:0;width:'+Math.max(panel.offsetWidth,900)+'px;height:900px;pointer-events:none';
  calculation.hidden=false;
 }
 function endPrintLayout(){
  if(!('printLayout' in calculation.dataset))return;
  delete calculation.dataset.printLayout;
  calculation.style.cssText='';
  calculation.hidden=!calculationTabs.has(active);
 }
 function show(tab){
  active=tab;
  host.querySelectorAll('[data-ventile-step]').forEach(button=>{
   if(button.dataset.ventileStep===tab)button.setAttribute('aria-current','step');
   else button.removeAttribute('aria-current');
  });
  endPrintLayout();
  calculation.hidden=!calculationTabs.has(tab);
  panel.hidden=calculationTabs.has(tab)&&tab!=='wind';
  if(calculationTabs.has(tab)&&ready)send({type:'sottas-study-tab',tab});
  if(tab==='general'){
   panel.innerHTML='<h2>Données générales</h2><form data-ventile-general><div class="form-grid">'+fields(zone)+'</div><p role="status"></p></form>';

  }
  if(tab==='wind')wind();
  if(tab==='cases')renderCases();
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
  const input=event.target;
  if(active==='cases'&&input.dataset.ventileCaseState){
   changeCases(savedCases(),{...zone.railCaseSelection,[input.dataset.ventileCaseState]:input.value});
   return;
  }
  if(active==='cases'&&input.matches(editFields)){
   const id=input.closest('[data-case]').dataset.case;
   const cases=savedCases().map(item=>{
    if(item.id!==id)return item;
    if(input.hasAttribute('data-case-name'))return {...item,name:input.value.trim()||item.name};
    if(input.hasAttribute('data-case-state'))return {...item,state:input.value,siaMode:'manual'};
    if(input.hasAttribute('data-sia-mode'))return {...item,siaMode:input.value};
    if(input.hasAttribute('data-case-leading'))return {...item,leading:input.value};
    if(input.hasAttribute('data-sia-favourable'))return {...item,favourable:input.checked};
    return {...item,terms:{...item.terms,[input.dataset.factor]:input.value}};
   });
   changeCases(cases);
   return;
  }
  if(validated&&event.target.matches('[data-plausibility] input[name=review]')&&!event.target.checked){
   send({type:'sottas-ventile-attest',signature,checked:false});
  }
 };
 host.onclick=event=>{
  const button=event.target.closest('button');
  if(button?.dataset.ventileStep)show(button.dataset.ventileStep);
  if(button?.dataset.wind&&ready){
   const id=button.dataset.wind,selected=new Set(selectedActions());
   const fromManual=selected.size===0;
   if(selected.has(id))selected.delete(id);else selected.add(id);
   const next={railWindActions:[...selected]};
   if(fromManual&&selected.size)next.railLoadCases=savedCases().map(item=>{
    if(!Object.hasOwn(item.terms,manualWindId))return item;
    const {[manualWindId]:previous,...terms}=item.terms;
    return {...item,leading:item.leading===manualWindId?id:item.leading,terms:{...terms,[id]:terms[id]??previous}};
   });
   if(storeCases(next)){
    if(selected.size)send({type:'sottas-apply-project-wind',id:selected.has(id)?id:[...selected][0]});
    else send({type:'sottas-clear-project-wind'});
    wind();
   }
  }
  if(active==='cases'&&button?.matches('[data-add-case],[data-delete-case],[data-factor-preset]')){
   const cases=savedCases();
   if(button.dataset.addCase){changeCases([...cases,newLoadCase(cases,button.dataset.addCase,crypto.randomUUID())]);return;}
   if(button.dataset.deleteCase){changeCases(cases.filter(item=>item.id!==button.dataset.deleteCase));return;}
   const id=button.closest('[data-case]').dataset.case;
   const action=caseActions().find(item=>item.id===button.dataset.factorPreset);
   changeCases(cases.map(item=>item.id===id?{...item,terms:{...item.terms,[action.id]:factorFor(action,item)}}:item));
   return;
  }
  if(button?.matches('[data-ventile-print]')&&validated){
   if(!button.hasAttribute('data-archive-report')){startPrintLayout();send({type:'sottas-ventile-print'});}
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
  if(message?.type==='sottas-overview-print'&&message.state!=='started')endPrintLayout();
  if(message?.type==='sottas-actions-ready'){
   ready=true;
   send({type:'sottas-project-actions',actions,language:window.sottasLanguage});
   send({type:'sottas-ventile-connections',config:zone.railConnections??{}});
   migrateCases();
   syncCases();
   send({type:'sottas-ventile-status'});
   if(['connections','cases','wind'].includes(active))show(active);
   if(calculationTabs.has(active))send({type:'sottas-study-tab',tab:active});
  }else if(message?.type==='sottas-ventile-open-tab'&&['weight','cladding','cases','wind'].includes(message.tab)){
   show(message.tab);
  }else if(message?.type==='sottas-ventile-height'&&Number.isFinite(message.height)){
   frame.style.height=Math.max(500,message.height)+'px';
  }else if(message?.type==='sottas-ventile-validation'){
   if(signature===message.signature&&validated===Boolean(message.signature&&message.validated))return;
   signature=message.signature;
   validated=Boolean(signature&&message.validated);
   if(active==='review')review();
  }else if(message?.type==='sottas-ventile-wind'){
   selectedWind=message.id??'';
   syncCases();
   if(active==='wind')wind();
  }else if(message?.type==='sottas-ventile-manual-wind'){
   syncCases();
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
