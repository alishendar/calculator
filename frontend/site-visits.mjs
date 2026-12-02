import {bindSketch,createSketch,printSketch,sketchEditor} from './note-sketch.mjs';
import {revisionSlot,bindRecordRevisions} from './calculation-versions.mjs';
import {participantRows} from './meeting-participants.mjs';
import {esc,printReport,table} from './facade-report.mjs';
import {prepareCoverImage} from './project-cover.mjs';

const route='#controle-chantier';
const url=id=>route+'/'+encodeURIComponent(id);
const names=text=>[...new Set(String(text||'').split(/[;\n]+/).map(s=>s.trim()).filter(Boolean))];
// Photos gardées sur le serveur (/api/files/…) quand le site est connecté à la base : un téléphone n'a que
// quelques Mo pour le site. Sans serveur (hors ligne, mode local), la photo reste dans le navigateur.
const serverPhoto=/^\/api\/files\/\d+$/;
const dataPhoto=/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i;
const photoSource=src=>serverPhoto.test(src??'')?new URL(src,location.origin).href:dataPhoto.test(src??'')?src:'';
async function storePhoto(dataUrl,name,projectId){
 let hub;try{hub=window.top.sottasHub;}catch{}
 if(!hub?.enabled||!projectId)return dataUrl;
 try{
  await hub.flush?.(); // un projet tout neuf doit exister sur le serveur
  const blob=await (await fetch(dataUrl)).blob();
  const r=await fetch('/api/files?projectId='+encodeURIComponent(projectId)+'&name='+encodeURIComponent(name||'photo'),
   {method:'POST',credentials:'same-origin',headers:{'content-type':blob.type},body:blob});
  if(!r.ok)return dataUrl;
  return (await r.json()).url;
 }catch{return dataUrl;}
}

function visitReport(visit,tasks){
 const participants=visit.attendance.filter(person=>person.name.trim());
 const numbers=new Map(visit.photos.map((photo,i)=>[photo.id,i+1]));
 const sections=['<p>'+esc(visit.date)+'</p>'+(visit.title?'<h2 translate="no">'+esc(visit.title)+'</h2>':'')];
 if(participants.length)sections.push('<h2>Participants de la visite</h2>',table(
  ['Participant','Entreprise','Métier / fonction','Présence'],
  participants.map(p=>[p.name,p.company,p.trade,p.present?'Présent':'Absent'])));
 if(visit.photos.length)sections.push('<h2>Photos de la visite</h2>');
 for(const photo of visit.photos){
  const src=photoSource(photo.src);
  const location=[['Zone',photo.zone],['Orientation',photo.orientation],['Étage',photo.floor]]
   .filter(([,value])=>value?.trim()).map(([label,value])=>'<strong>'+label+'</strong> · <span translate="no">'+esc(value)+'</span>').join(' · ');
  sections.push('<figure style="margin:4mm 0;break-inside:avoid"><h3>Photo '+numbers.get(photo.id)+'</h3>'+
   (src?'<img style="display:block;max-width:100%;max-height:125mm" src="'+src+'" alt="'+esc(photo.name)+'">':'')+
   '<figcaption><div translate="no">'+esc(photo.name)+'</div>'+(location?'<div>'+location+'</div>':'')+'</figcaption></figure>'+
   (photo.comment?'<p translate="no">'+esc(photo.comment)+'</p>':''));
 }
 if(visit.sketches?.length){
  sections.push('<h2>Croquis et notes</h2>');
  for(const [i,sketch] of visit.sketches.entries()){
   sections.push('<figure style="margin:4mm 0;break-inside:avoid"><h3 translate="no">'+esc(sketch.title||'Croquis '+(i+1))+'</h3>'+printSketch(sketch,i)+
    (sketch.comment?'<figcaption style="white-space:pre-wrap" translate="no">'+esc(sketch.comment)+'</figcaption>':'')+'</figure>');
  }
 }
 if(tasks.length)sections.push('<h2>Tâches de la visite</h2>',table(
  ['Photo','Tâche','Responsable','Échéance','Détail de la tâche','État'],
  tasks.map(t=>[numbers.get(t.visitPhotoId)??'—',t.title,t.owner,t.due,t.notes,t.done?'Terminée':'À faire'])));
 return sections.join('');
}

export function mountVisits(host,project,update,uid,compassField){
 const records=project.administration?.visits??[];
 const visit=records.find(v=>encodeURIComponent(v.id)===location.hash.split('/')[1]);
 if(!visit){
  host.innerHTML='<section class="panel"><div class="row between"><h2>Visites du projet</h2><button class="primary" data-new>Nouvelle visite</button></div>'+
   (records.length?'<ul class="list">'+[...records].sort((a,b)=>b.date.localeCompare(a.date)).map(v=>'<li class="row between"><span>'+esc(v.date)+' · '+esc(v.title||'Visite de chantier')+'</span><a class="button" href="'+url(v.id)+'">Ouvrir</a>'+revisionSlot(v.id)+'</li>').join('')+'</ul>':'<p>Aucune visite enregistrée.</p>')+'<p role="status"></p></section>';
  bindRecordRevisions(host,()=>records,list=>update(admin=>{admin.visits=list;}),()=>window.dispatchEvent(new Event('hashchange')));
  host.querySelector('[data-new]').onclick=e=>{
   e.stopPropagation();
   const item={id:uid(),date:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),title:'',attendees:'',photos:[]};
   if(update(admin=>{admin.visits=[...(admin.visits??[]),item];}))location.hash=url(item.id);
   else host.querySelector('[role=status]').textContent='Enregistrement impossible.';
  };
  return;
 }
 const draft=structuredClone(visit);
 draft.sketches??=[];
 draft.attendance??=names(draft.attendees).map(name=>({name,company:'',trade:'',present:true}));
 if(!draft.attendance.length)draft.attendance.push({name:'',company:'',trade:'',present:true});
 let tasks=(project.administration?.taches??[]).filter(t=>t.visitId===visit.id);
 host.innerHTML='<section class="panel"><h2>Visite de chantier</h2><div class="form-grid"><label class="field">Objet de la visite<input data-field="title" value="'+esc(draft.title)+'"></label><label class="field">Date de la visite<input type="date" required data-field="date" value="'+esc(draft.date)+'"></label></div><fieldset class="admin-meeting"><legend>Participants de la visite</legend><div data-attendance></div><button type="button" data-add-person>Ajouter un participant</button></fieldset></section>'+
  '<section class="panel"><h2>Photos de la visite</h2><div data-photos></div><div class="visit-photo-inputs"><label class="field">Ajouter des photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" data-files></label><label class="field">Prendre une photo<input type="file" accept="image/*" capture="environment" data-files></label></div></section>'+
  '<section class="panel"><h2>Croquis et notes</h2><button type="button" data-new-sketch>Ajouter un croquis</button><div data-visit-sketches></div></section>'+
  '<p role="status" aria-live="polite" data-status></p><section class="panel"><h2>Tâches de la visite</h2><ul data-tasks></ul><datalist id="visit-people"></datalist></section>'+
  '<div class="row"><button type="button" class="primary" data-print>Imprimer / PDF</button></div>';
 const $=s=>host.querySelector(s),status=text=>{$('[data-status]').textContent=text;};
 $('[data-print]').onclick=()=>printReport(project,'Contrôle de chantier',visitReport(draft,tasks),{record:draft});
 function persist(task){
  if(!draft.date){status('Indique la date de la visite.');return false;}
  const ok=update(admin=>{
   admin.visits=admin.visits.map(v=>v.id===draft.id?structuredClone(draft):v);
   if(task)admin.taches=[...(admin.taches??[]),task];
  });
  status(ok?(window.top.sottasHub?.enabled?'Enregistré.':'Enregistré sur cet appareil.'):'Enregistrement impossible. Vérifie l’espace disponible dans ce navigateur.');
  return ok;
 }
 const sketches=$('[data-visit-sketches]');
 let nextSketchIndex=0;
 function addSketchEditor(sketch){
  const index=nextSketchIndex++;
  const article=document.createElement('article');
  article.className='visit-sketch';
  article.innerHTML='<div class="row between visit-sketch-heading"><label class="field">Titre du croquis<input data-visit-sketch-title placeholder="Croquis '+(draft.sketches.indexOf(sketch)+1)+'"></label>'+
   '<button type="button" data-remove-visit-sketch>Supprimer le croquis</button></div>'+
   sketchEditor(sketch,index)+'<label class="field">Notes sous le croquis<textarea aria-label="Notes sous le croquis" rows="3"></textarea></label>';
  const title=article.querySelector('input'),comment=article.querySelector('textarea');
  title.value=sketch.title??'';
  comment.value=sketch.comment??'';
  title.oninput=()=>{sketch.title=title.value;};
  comment.oninput=()=>{sketch.comment=comment.value;};
  title.onchange=comment.onchange=()=>persist();
  article.querySelector('[data-text-below]').onclick=()=>comment.focus();
  article.querySelector('[data-remove-visit-sketch]').onclick=()=>{
   const at=draft.sketches.indexOf(sketch);
   if(at<0)return;
   const hasContent=sketch.title?.trim()||sketch.comment?.trim()||sketch.strokes?.length||sketch.labels?.length||sketch.images?.length;
   if(hasContent&&!confirm('Supprimer ce croquis et son contenu ?'))return;
   draft.sketches.splice(at,1);
   if(!persist()){draft.sketches.splice(at,0,sketch);return;}
   article.remove();
   const titles=[...sketches.querySelectorAll('[data-visit-sketch-title]')];
   titles.forEach((field,i)=>{field.placeholder='Croquis '+(i+1);});
   (titles[at]??titles.at(-1)??$('[data-new-sketch]')).focus();
   status('Croquis supprimé.');
  };
  sketches.append(article);
  bindSketch(article.querySelector('[data-sketch]'),sketch,()=>persist(),[]);
  return title;
 }
 draft.sketches.forEach(addSketchEditor);
 $('[data-new-sketch]').onclick=()=>{
  const sketch=createSketch();
  draft.sketches.push(sketch);
  if(persist())addSketchEditor(sketch).focus();
  else draft.sketches.pop();
 };
 const participants=$('[data-attendance]');
 participants.innerHTML=participantRows(draft.attendance);
 $('[data-add-person]').onclick=()=>{
  draft.attendance.push({name:'',company:'',trade:'',present:true});
  participants.innerHTML=participantRows(draft.attendance);
  participants.lastElementChild.querySelector('input').focus();
 };
 const personFields={participant:'name',company:'company',trade:'trade',present:'present'};
 function updatePerson(input){
  const row=input.closest('[data-person-index]');
  if(!row)return false;
  const field=personFields[input.name.split('-')[0]];
  if(!field)return false;
  draft.attendance[Number(row.dataset.personIndex)][field]=field==='present'?input.checked:input.value;
  draft.attendees=draft.attendance.filter(person=>person.present&&person.name.trim()).map(person=>person.name.trim()).join('\n');
  return true;
 }
 const people=()=>{$('#visit-people').innerHTML=names(draft.attendees).map(n=>'<option value="'+esc(n)+'"></option>').join('');};
 function listTasks(){
  $('[data-tasks]').innerHTML=tasks.map(t=>'<li><a href="#taches/'+encodeURIComponent(t.id)+'">'+esc(t.title)+'</a> · '+(t.done?'Terminée':'À faire')+'</li>').join('');
 }
 people();listTasks();
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 let speech=null;
 function photoCard(photo){
  const card=document.createElement('figure');card.className='visit-photo';
  card.innerHTML='<img alt="'+esc(photo.name)+'"><figcaption><div class="visit-photo-location">'+
   '<label class="field">Zone<input type="text" data-photo-location="zone" value="'+esc(photo.zone)+'"></label>'+
   '<label class="field">Étage<input type="text" data-photo-location="floor" value="'+esc(photo.floor)+'"></label>'+
   compassField(photo.orientation??'')+'</div><label class="field">Commentaire de la photo<textarea></textarea></label><div class="row"><button type="button" data-dictate>Dicter le commentaire</button><button type="button" data-remove>Retirer la photo</button></div><small aria-live="polite"></small></figcaption>';
  card.querySelector('img').src=photo.src;
  for(const input of card.querySelectorAll('[data-photo-location]')){
   input.oninput=()=>{photo[input.dataset.photoLocation]=input.value;};
   input.onchange=()=>persist();
  }
  const compass=card.querySelector('.compass-field');
  compass.onchange=()=>{
   photo.orientation=[...compass.querySelectorAll('input:checked')].map(input=>input.value).join(', ');
   persist();
  };
  const field=card.querySelector('textarea'),mic=card.querySelector('[data-dictate]'),hint=card.querySelector('small');
  field.value=photo.comment??'';
  field.oninput=()=>{photo.comment=field.value;};
  field.onchange=()=>persist();
  mic.disabled=!Recognition;
  if(!Recognition)hint.textContent='La dictée vocale est indisponible dans ce navigateur.';
  mic.onclick=()=>{
   if(speech){if(speech.mic===mic)speech.rec.stop();return;}
   const rec=new Recognition();
   rec.lang=({fr:'fr-CH',de:'de-CH',en:'en-GB',es:'es-ES'})[window.sottasLanguage]||'fr-CH';
   rec.continuous=true;rec.interimResults=true;
   const reset=()=>{
    if(speech?.rec!==rec)return;
    speech=null;mic.textContent='Dicter le commentaire';mic.setAttribute('aria-pressed','false');
    host.querySelectorAll('[data-dictate]').forEach(b=>b.disabled=false);
   };
   speech={rec,mic};mic.textContent='Arrêter la dictée';mic.setAttribute('aria-pressed','true');
   host.querySelectorAll('[data-dictate]').forEach(b=>b.disabled=b!==mic);
   hint.textContent='Écoute en cours…';
   rec.onresult=e=>{
    if(!host.isConnected||speech?.rec!==rec)return;
    const final=[],partial=[];
    for(let i=e.resultIndex;i<e.results.length;i++)(e.results[i].isFinal?final:partial).push(e.results[i][0].transcript.trim());
    if(final.length){const pad=field.value&&!/\s$/.test(field.value)?' ':'';field.value+=pad+final.join(' ');photo.comment=field.value;persist();}
    hint.textContent=partial.join(' ')||'Écoute en cours…';
   };
   let failed=false;
   rec.onerror=e=>{failed=true;hint.textContent=e.error==='not-allowed'?'Autorise le microphone pour dicter le commentaire.':'Dictée interrompue. Tu peux réessayer.';};
   rec.onend=()=>{if(!failed)hint.textContent='';reset();};
   try{rec.start();}catch{hint.textContent='Impossible de démarrer la dictée.';reset();}
  };
  card.querySelector('[data-remove]').onclick=()=>{
   const index=draft.photos.indexOf(photo);
   draft.photos.splice(index,1);
   if(!persist()){draft.photos.splice(index,0,photo);return;}
   if(speech?.mic===mic)speech.rec.abort();
   card.remove();
  };
  card.dataset.photoId=photo.id;card.tabIndex=-1;
  const section=document.createElement('div');
  section.innerHTML='<label class="row"><input type="checkbox" style="width:auto"> Créer une tâche pour cette photo</label><form class="form-grid" hidden><label class="field admin-wide">Tâche à créer<input name="title" required></label><label class="field">Responsable<input name="owner" list="visit-people"></label><label class="field">Échéance<input type="date" name="due"></label><label class="field admin-wide">Détail de la tâche<textarea name="notes"></textarea></label><div><button class="primary">Créer la tâche</button></div></form>';
  card.append(section);
  const toggle=section.querySelector('input'),form=section.querySelector('form');
  toggle.onchange=()=>{
   form.hidden=!toggle.checked;
   if(toggle.checked)form.elements.title.focus();
  };
  function showTask(task){
   const link=document.createElement('a');
   link.href='#taches/'+encodeURIComponent(task.id);link.textContent=task.title;
   section.replaceChildren(link);
  }
  const linked=tasks.find(t=>t.visitPhotoId===photo.id);
  if(linked)showTask(linked);
  form.onsubmit=e=>{
  e.preventDefault();
  const form=e.currentTarget,values=new FormData(form),title=values.get('title').trim();
  if(!title){form.elements.title.value='';form.elements.title.reportValidity();return;}
  const task={id:uid(),visitId:visit.id,visitPhotoId:photo.id,title,owner:values.get('owner').trim(),due:values.get('due'),notes:values.get('notes').trim(),source:'Visite de chantier · '+(draft.title||draft.date),done:false};
  if(persist(task)){tasks.push(task);listTasks();showTask(task);status('Tâche ajoutée à Mes tâches.');}
 };
  return card;
 }
 draft.photos.forEach(photo=>$('[data-photos]').append(photoCard(photo)));
 const requested=location.hash.split('/')[2];
 if(requested){
  const target=[...host.querySelectorAll('[data-photo-id]')].find(card=>encodeURIComponent(card.dataset.photoId)===requested);
  target?.focus();
 }
 host.oninput=e=>{updatePerson(e.target);if(e.target.dataset.field)draft[e.target.dataset.field]=e.target.value;};
 host.onchange=e=>{if(updatePerson(e.target)||e.target.dataset.field){people();persist();}};
 const photoInputs=host.querySelectorAll('[data-files]');
 async function addPhotos(event){
  const input=event.target,files=Array.from(input.files);
  if(!files.length)return;
  photoInputs.forEach(field=>field.disabled=true);
  $('[data-print]').disabled=true;
  try{
   const added=[];
   for(const file of files)added.push({id:uid(),name:file.name,src:await storePhoto(await prepareCoverImage(file),file.name,project.id),comment:''});
   if(!host.isConnected)return;
   draft.photos.push(...added);
   if(persist()){
    const cards=added.map(photoCard);
    $('[data-photos]').append(...cards);
    if(cards.length===1)cards[0].querySelector('[data-photo-location="zone"]').focus();
   }
   else draft.photos.splice(draft.photos.length-added.length,added.length);
  }catch(error){status(error.message);}
  finally{photoInputs.forEach(field=>field.disabled=false);input.value='';$('[data-print]').disabled=false;}
 }
 photoInputs.forEach(input=>input.onchange=addPhotos);
 // Photos encore dans le navigateur (prises avant l'enregistrement sur le serveur) : envoyées puis remplacées par leur adresse.
 (async()=>{
  const local=draft.photos.filter(photo=>dataPhoto.test(photo.src??''));
  let moved=0;
  for(const photo of local){
   const src=await storePhoto(photo.src,photo.name,project.id);
   if(!host.isConnected)return;
   if(src!==photo.src){photo.src=src;moved++;}
  }
  if(moved)persist();
 })();
 const observer=new MutationObserver(()=>{if(!host.isConnected){speech?.rec.abort();observer.disconnect();}});
 observer.observe(host.parentNode,{childList:true});
}
