import {esc} from './facade-report.mjs';
import {calendars,configuredClient,configuredTenant,connectOutlook,disconnectOutlook,outlookError,outlookSession,readBusy,redirectUri} from './outlook-calendar.mjs';
import {addDays,availableDays,dateInZurich,inZurich,slotLabel,timeInZurich} from './task-agenda-slots.mjs';

const prefs={date:null,start:'08:00',end:'17:00',calendars:null};
const validMs=ms=>Number.isFinite(ms);
export const durationLabel=value=>Number(value)>0?Math.floor(Number(value)/60)+' h '+String(Number(value)%60).padStart(2,'0'):'—';
export const plannedLabel=(start,end)=>start&&end?slotLabel(Number(start),Number(end)):'—';
export function taskSlotFields(task){
 const start=task.plannedStart?Number(task.plannedStart):null;
 return '<fieldset class="admin-wide"><legend>Créneau de travail</legend><div class="form-grid"><label class="field">Jour prévu<input name="plannedDay" type="date" value="'+(start?dateInZurich(start):'')+'"></label><label class="field">Heure de début (Zurich)<input name="plannedTime" type="time" value="'+(start?timeInZurich(start):'')+'"></label></div><button type="button" data-find-slot>Proposer des créneaux libres</button><div role="status" data-slot-options></div></fieldset>';
}
export function captureTaskSlot(record,fields,otherTasks){
 const duration=record.minutes===''?0:Number(record.minutes),day=fields.get('plannedDay'),time=fields.get('plannedTime');
 if(record.minutes!==''&&(!Number.isSafeInteger(duration)||duration<1||duration>1440))throw Error('Prévois une durée de 1 à 1 440 minutes.');
 if(!day&&!time){delete record.plannedStart;delete record.plannedEnd;return;}
 if(!day||!time||!duration)throw Error('Renseigne le jour, l’heure et la durée pour enregistrer un créneau.');
 const start=inZurich(day,time),end=start+duration*60000;
 if(!validMs(start)||dateInZurich(start)!==day||timeInZurich(start)!==time)throw Error('L’heure choisie n’existe pas à cette date.');
 if(record.due&&end>inZurich(addDays(record.due,1)))throw Error('Le créneau se termine après l’échéance.');
 if(otherTasks.some(t=>!t.done&&t.plannedStart<end&&t.plannedEnd>start))throw Error('Une autre tâche occupe déjà ce créneau.');
 record.plannedStart=start;record.plannedEnd=end;
}
export async function mountTaskAgenda(host,{form,tasks,taskId}){
 const account=await outlookSession();
 if(!host.isConnected)return;
 const abort=new AbortController();
 const status=()=>host.querySelector('[data-agenda-status]');
 const showError=error=>{if(error.name!=='AbortError'&&host.isConnected)status().textContent=error.message;};
 let ids=[],available=[],requestVersion=0;
 if(!account){
  const clientId=configuredClient();
  host.innerHTML='<div class="row"><label class="field">Adresse Outlook<input type="email" autocomplete="email" data-outlook-email placeholder="nom@entreprise.ch"></label><button type="button" data-outlook-connect>Connecter Outlook</button></div>'+
   '<p data-agenda-status role="status">'+esc(outlookError||'Après connexion Microsoft, sélectionne les calendriers à utiliser pour les disponibilités.')+'</p>'+
   '<details><summary>Configuration Microsoft Entra</summary><label class="field">Identifiant public de l’application<input data-outlook-client placeholder="Application (client) ID" value="'+esc(clientId)+'"></label><label class="field">Identifiant de l’annuaire (pour une application réservée à ton organisation)<input data-outlook-tenant placeholder="Directory (tenant) ID" value="'+esc(configuredTenant()==='common'?'':configuredTenant())+'"></label><p>Adresse de retour du site à déclarer comme application monopage : <code>'+esc(redirectUri())+'</code></p></details>';
  host.querySelector('[data-outlook-connect]').onclick=async e=>{
   const email=host.querySelector('[data-outlook-email]'),client=host.querySelector('[data-outlook-client]');
   if(!email.value||!email.reportValidity()){email.focus();return;}
   e.currentTarget.disabled=true;
   try{await connectOutlook(email.value.trim(),client.value.trim()||clientId,host.querySelector('[data-outlook-tenant]').value.trim()||'common');}
   catch(error){showError(error);if(!client.value)client.closest('details').open=true;host.querySelector('[data-outlook-connect]').disabled=false;}
  };
  if(form)form.querySelector('[data-find-slot]').onclick=()=>{form.querySelector('[data-slot-options]').textContent='Connecte Outlook pour vérifier les disponibilités. Tu peux aussi indiquer un créneau dans la fiche.';};
  return;
 }
 host.innerHTML='<div class="row"><strong>Outlook connecté</strong><button type="button" data-outlook-off>Déconnecter</button></div><fieldset><legend>Calendriers à prendre en compte</legend><div data-calendar-list></div></fieldset>'+
  '<div class="row"><label class="field">À partir du<input data-agenda-date type="date" value="'+esc(prefs.date||dateInZurich())+'" min="'+dateInZurich()+'"></label><label class="field">Début de journée<input data-agenda-start type="time" value="'+prefs.start+'"></label><label class="field">Fin de journée<input data-agenda-end type="time" value="'+prefs.end+'"></label><button type="button" data-agenda-refresh>Actualiser</button></div>'+
  '<p data-agenda-status role="status">Importation des calendriers…</p><div data-agenda-days></div>';
 host.querySelector('[data-outlook-off]').onclick=()=>{abort.abort();disconnectOutlook();prefs.calendars=null;mountTaskAgenda(host,{form,tasks,taskId});};
 function readSettings(){
  const get=key=>host.querySelector('[data-agenda-'+key+']');
  const start=get('date'),from=get('start').value,to=get('end').value;
  if(!start.value||!start.validity.valid||!from||!to||from>=to)throw Error('Vérifie la date et les horaires de travail.');
  if(!ids.length)throw Error('Sélectionne au moins un calendrier.');
  return {date:start.value,start:from,end:to};
 }
 let busy=[];
 async function refresh(){
  const version=++requestVersion,output=host.querySelector('[data-agenda-days]');
  available=[];output.textContent='';status().textContent='Lecture des disponibilités…';
  try{
   const settings=readSettings();
   const events=await readBusy(account,ids,inZurich(settings.date),inZurich(addDays(settings.date,14)),abort.signal);
   if(version!==requestVersion||abort.signal.aborted||!host.isConnected)return false;
   Object.assign(prefs,settings);busy=events;
   const reserved=tasks().filter(t=>!t.done&&Number.isFinite(t.plannedStart)&&Number.isFinite(t.plannedEnd));
   available=availableDays({start:prefs.date,days:14,busy:[...busy,...reserved.map(t=>[t.plannedStart,t.plannedEnd])],dayStart:prefs.start,dayEnd:prefs.end});
   output.innerHTML='<details open><summary>Disponibilités sur 14 jours · heure de Zurich</summary><ul class="agenda-days">'+available.filter(d=>!d.closed).map(d=>'<li><strong>'+esc(d.date)+'</strong><span>'+(d.minutes?durationLabel(d.minutes)+' libres':'Aucun créneau libre')+'</span><small>'+d.slots.map(([a,b])=>timeInZurich(a)+'–'+timeInZurich(b)).join(' · ')+'</small></li>').join('')+'</ul></details>';
   status().textContent='Calendriers actualisés.';return true;
  }catch(error){if(version===requestVersion)showError(error);return false;}
 }
 host.querySelector('[data-agenda-refresh]').onclick=refresh;
 host.onchange=e=>{
  if(!e.target.hasAttribute('data-calendar-id'))return;
  ids=[...host.querySelectorAll('[data-calendar-id]:checked')].map(el=>el.value);
  prefs.calendars=ids;refresh();
 };
 if(form)form.querySelector('[data-find-slot]').onclick=async()=>{
  const output=form.querySelector('[data-slot-options]'),duration=form.elements.minutes.valueAsNumber,due=form.elements.due.value;
  if(!Number.isInteger(duration)||duration<=0){output.textContent='Renseigne la durée estimée de la tâche.';form.elements.minutes.focus();return;}
  output.textContent='Recherche dans Outlook…';
  if(!await refresh()){output.textContent='Disponibilités Outlook indisponibles.';return;}
  const reserved=tasks().filter(t=>!t.done&&t.id!==taskId&&Number.isFinite(t.plannedStart)&&Number.isFinite(t.plannedEnd));
  const days=availableDays({start:prefs.date,days:14,busy:[...busy,...reserved.map(t=>[t.plannedStart,t.plannedEnd])],dayStart:prefs.start,dayEnd:prefs.end});
  const options=days.filter(d=>!due||d.date<=due).flatMap(d=>d.slots.map(([a,b])=>[Math.ceil(a/60000)*60000,b]).filter(([a,b])=>b-a>=duration*60000).map(([a])=>a));
  if(!options.length){output.textContent='Aucun créneau assez long avant l’échéance dans les 14 jours affichés.';return;}
  output.innerHTML='<div class="row">'+options.slice(0,8).map(a=>'<button type="button" data-slot="'+a+'">'+slotLabel(a,a+duration*60000)+'</button>').join('')+'</div>';
  output.querySelectorAll('[data-slot]').forEach(button=>button.onclick=()=>{
   if(form.elements.minutes.valueAsNumber!==duration||form.elements.due.value!==due){output.textContent='Relance la recherche avec la nouvelle durée ou échéance.';return;}
   const start=Number(button.dataset.slot);form.elements.plannedDay.value=dateInZurich(start);form.elements.plannedTime.value=timeInZurich(start);
   output.textContent='Créneau choisi. Enregistre la tâche pour le conserver.';
  });
 };
 try{
  const items=await calendars(account,abort.signal);
  if(!host.isConnected||abort.signal.aborted)return;
  if(!items.length){status().textContent='Ce compte Outlook ne contient aucun calendrier accessible.';return;}
  ids=prefs.calendars?.filter(id=>items.some(item=>item.id===id))??items.map(item=>item.id);
  host.querySelector('[data-calendar-list]').innerHTML=items.map(item=>'<label class="row"><input type="checkbox" data-calendar-id value="'+esc(item.id)+'" '+(ids.includes(item.id)?'checked':'')+'>'+esc(item.name)+'</label>').join('');
  await refresh();
 }catch(error){showError(error);}
}
