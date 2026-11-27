import {bindSketch,createSketch,printCroppedSketch,sketchEditor} from './note-sketch.mjs';
import {captureTaskSlot,durationLabel,mountTaskAgenda,plannedLabel,taskSlotFields} from './task-agenda.mjs';
import {revisionSlot,bindRecordRevisions,bindCalculationVersions} from './calculation-versions.mjs';
import {participantRows} from './meeting-participants.mjs';
import {esc,printReport,table} from './facade-report.mjs';

const labels={approbations:'Suivi des approbations','pv-seances':'PV de séance',taches:'Mes tâches','documents-manquants':'Documents manquants'};
const textField=(key,label,type='text',required=false)=>({key,label,type,required});
const selection=(key,label,choices)=>({key,label,type:'select',choices});
const definitions={
 approbations:[
  textField('title','Objet ou référence du document','text',true),
  selection('document','Type de document',['Protocole / PV','Fiche technique matériau','Plan','Note de calcul','Fiche de validation matériau','Échantillon','Détail d’exécution','Méthode de pose','Autre']),
  textField('revision','Indice de révision'),textField('theme','Thème'),textField('owner','Responsable du suivi'),
  selection('senderRole','Fonction de l’expéditeur',['Chef de projet','Responsable technique','Dessinateur','Autre']),
  textField('sender','Nom de l’expéditeur'),textField('senderEmail','Courriel de l’expéditeur','email'),
  selection('visa','Visa externe',['Direction des travaux (DT)','Architecte','Ingénieur spécialisé','Maître d’ouvrage','Autre']),
  textField('recipient','Destinataire externe'),textField('recipientEmail','Courriel du destinataire','email'),
  textField('date','Date d’envoi','date'),textField('approvalDays','Délai prévu (jours calendaires)','number'),
  textField('due','Retour attendu','date'),textField('returned','Retour reçu le','date'),
  selection('decision','Décision',['Approuvé','Approuvé avec réserves','À corriger','Refusé']),
  textField('reviewDate','Date de contrôle de plausibilité','date'),
  textField('notes','Documents transmis, demande ou observations','textarea'),textField('answer','Réponse reçue','textarea')
 ],
 'pv-seances':[
  textField('title','Objet de la séance','text',true),textField('date','Date','date')
 ],
 'documents-manquants':[
  textField('title','Document attendu','text',true),textField('recipient','À qui demander'),textField('date','Date de la demande','date'),
  textField('nextReminder','Date de la prochaine relance','date'),
  textField('returned','Date de réception','date'),textField('notes','Demande et observations','textarea')
 ],
 taches:[
  textField('title','Tâche','text',true),textField('owner','Responsable'),textField('due','Échéance','date'),textField('minutes','Durée estimée (minutes)','number'),
  textField('source','Demande reçue de'),textField('notes','Détail de la tâche','textarea'),
  textField('received','Informations reçues','textarea'),textField('calculation','Lien vers le calcul')
 ]
};
const sentReminders=row=>[...new Set([...(row.sentReminders??[]),row.reminder,row.secondReminder].filter(Boolean))].sort();
const status=(page,row)=>page==='approbations'?(row.returned||row.answer?.trim()||row.decision?'Retour reçu':row.siaReport&&!row.date?'Validé en interne':'Sans retour'):
 page==='taches'?(row.done?'Terminée':'À faire'):page==='documents-manquants'?(row.done?'Validé':row.returned?'Reçu · à valider':sentReminders(row).length?'Rappel envoyé':row.date?'Demandé':'À demander'):'';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const safeLink=value=>/^#[\w/%.-]+$|^https?:\/\/[^\s]+$/i.test(value??'')?value:'';
const options=(list,value)=>list.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('');
const cell=(value)=>'<td>'+value+'</td>';
const asData=(file,kind)=>new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onerror=reject;
 reader.onload=()=>resolve({name:file.name,type:file.type,size:file.size,kind,data:reader.result});
 reader.readAsDataURL(file);
});
const attachmentKind=file=>file.kind??(/\.(?:eml|msg|mbox)$/i.test(file.name)||file.type==='message/rfc822'?'email':'document');
const nameKey=name=>name.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
const participantsOf=record=>Array.isArray(record?.attendance)?record.attendance:
 String(record?.participants??'').split(/[,;\r\n]+/).map(name=>name.trim()).filter(Boolean).map(name=>({name,present:true}));
const taskKey=row=>JSON.stringify([row.projectId,row.id]);
const attachmentLimit=2*1024*1024;

export function mountAdministration(host,project,page,save,uid,workspace={}){
 let list=project?.administration?.[page]??[];
 let selected=null;
 const sketchHistory=new WeakMap();
 let all=page==='taches'&&location.hash.split('/')[1]==='tous';
 let sort=null,direction=0;
 let filters={};
 const otherProjects=()=>workspace.projects?.()??[];
 const missing=page==='documents-manquants';
 const readMissing=()=>project?.administration?.['documents-manquants']??[];
 const done=(p,row)=>p==='taches'||missing?row.done:status(p,row)!=='Sans retour';
 const readTasks=()=>project?.administration?.taches??[];
 function reminderPatch(record){
  const tasks=readTasks();
  const previous=tasks.find(task=>task.missingDocumentId===record.id);
  if(!record.nextReminder)return {taches:tasks.filter(task=>task!==previous)};
  if(!previous&&(record.done||record.returned))return {};
  const task={...previous,id:previous?.id??uid(),missingDocumentId:record.id,
   title:'Relancer · '+record.title,due:record.nextReminder,source:'Documents manquants',
   notes:previous?.notes??'',received:previous?.received??'',
   closedByReceipt:Boolean(record.done||record.returned),
   done:Boolean(record.done||record.returned||(previous?.due===record.nextReminder&&previous.done&&!previous.closedByReceipt))};
  return {taches:previous?tasks.map(item=>item===previous?task:item):[...tasks,task]};
 }
 function persist(next,patch={}){
  const administration={...project.administration,...patch,[page]:next};
  if(!save(administration))return false;
  list=next;
  project={...project,administration};
  return true;
 }
 function attachments(files=[],kind){
  const matches=files.map((file,index)=>({file,index})).filter(({file})=>!kind||attachmentKind(file)===kind);
  return matches.length?'<ul class="admin-attachments">'+matches.map(({file,index})=>
   '<li><button type="button" data-download="'+index+'">'+esc(file.name)+'</button> '+
   '<button type="button" data-detach="'+index+'">Retirer</button></li>').join('')+'</ul>':'';
 }
 function openMeeting(record){
  const roster=new Map();
  const remember=person=>{
   if(!person.name.trim())return;
   const key=nameKey(person.name),saved=roster.get(key)??{};
   roster.set(key,{name:person.name,company:person.company??saved.company??'',trade:person.trade??saved.trade??''});
  };
  for(const meeting of list)participantsOf(meeting).forEach(remember);
  for(const person of project.administration?.meetingParticipants??[])remember(typeof person==='string'?{name:person}:person);
  const attendance=new Map(participantsOf(record).map(person=>[nameKey(person.name),person]));
  for(const person of attendance.values())remember(person);
  const points=structuredClone(sourcePoints(record));
  const people=[...roster].map(([key,person])=>({...person,present:attendance.get(key)?.present??false}));
  return {...record,attendance:people.length?people:[{name:'',present:true}],
   points:points.length?points:[{id:uid(),title:'',notes:'',task:false}]};
 }
 const blocksOf=point=>point.blocks??[{text:point.notes??''}];
 const imageSource=file=>/^data:image\/(png|jpeg|webp|gif|bmp);base64,[a-z0-9+/=]+$/i.test(file?.data??'')?file.data:'';
 function sourcePoints(pv){
  return pv.points??(pv.notes?.trim()?[{id:'legacy-notes',title:'Échanges et décisions',notes:pv.notes}]:[]);
 }
 function referenceLabel(ref){
  return [ref.date,ref.meeting,'Point '+ref.number+' · '+ref.title].filter(Boolean).join(' — ');
 }
 function referenceContent(ref){
  return '<p style="white-space:pre-wrap">'+esc(ref.text)+'</p>'+
   (ref.files?.length?'<ul>'+ref.files.map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>':'');
 }
 function pointReferences(point,index){
  const refs=point.references??[];
  const options=list.filter(pv=>pv.id!==selected.id).map(pv=>{
   const choices=sourcePoints(pv).map((source,i)=>{
    if(!source.id||refs.some(r=>r.pvId===pv.id&&r.pointId===source.id))return '';
    return '<option value="'+esc(JSON.stringify([pv.id,source.id]))+'">'+esc('Point '+(i+1)+' · '+source.title)+'</option>';
   }).join('');
   return choices?'<optgroup label="'+esc([pv.date,pv.title].filter(Boolean).join(' · '))+'">'+choices+'</optgroup>':'';
  }).join('');
  if(!refs.length&&!options)return '';
  return '<section class="admin-point-refs" data-point-refs="'+index+'"><h4>Points annexés</h4>'+
   refs.map((ref,i)=>{
    const source=list.find(pv=>pv.id===ref.pvId);
    const exists=source&&sourcePoints(source).some(pt=>pt.id===ref.pointId);
    const link='#pv-seances/'+encodeURIComponent(ref.pvId)+'/'+encodeURIComponent(ref.pointId);
    return '<details><summary>'+esc(referenceLabel(ref))+'</summary>'+referenceContent(ref)+
     (exists?'<a target="_blank" rel="noopener" href="'+esc(link)+'">Ouvrir le point source</a> ':'')+
     '<button type="button" data-remove-reference="'+i+'">Retirer cette référence</button></details>';
   }).join('')+(options?'<div class="row"><label class="field">Point d’un autre PV<select data-reference-choice><option value="">Choisir un point</option>'+options+'</select></label><button type="button" data-add-reference>Annexer le point</button></div>':'')+'</section>';
 }
 function pointBlocks(point,index){
  return '<div data-point-blocks="'+index+'">'+blocksOf(point).map((block,position)=>{
   const field='point-block-'+index+'-'+position;
   if(!block.file)return '<label class="field">Texte<textarea name="'+field+'" data-point-text>'+esc(block.text)+'</textarea></label>';
   const src=imageSource(block.file);
   return '<figure class="admin-point-attachment">'+(src?'<img src="'+src+'" alt="'+esc(block.file.name)+'">':'')+
    '<figcaption><button type="button" data-point-download="'+position+'">'+esc(block.file.name)+'</button> '+
    '<button type="button" data-remove-block="'+position+'">Retirer</button></figcaption>'+
    '<label class="field">Légende ou référence d’annexe<input name="'+field+'" value="'+esc(block.caption)+'"></label></figure>';
  }).join('')+'<div class="admin-point-notes"><button type="button" data-add-point-note>Ajouter une note</button><div data-point-notes></div></div>'+
   '<div class="admin-point-followup">'+
    '<label class="row"><input type="checkbox" data-point-task name="point-task-'+index+'"'+(point.task?' checked':'')+'> Ajouter aux tâches</label>'+
    '<label class="row"><input type="checkbox" name="point-missing-'+index+'"'+(point.missing?' checked':'')+'> Ajouter aux documents manquants</label>'+
   '</div>'+
    '<div class="admin-task-parameters form-grid" data-point-task-fields'+(point.task?'':' hidden')+'>'+
    '<label class="field">Échéance<input type="date" name="point-due-'+index+'" value="'+esc(point.due)+'"></label>'+
    '<label class="field">Responsable<input name="point-owner-'+index+'" value="'+esc(point.owner)+'"></label></div>'+
   '<label class="field">Joindre des documents ou des images<input type="file" multiple data-point-import></label></div>';
 }
 function renderPointNotes(group){
  const pointIndex=Number(group.dataset.pointBlocks),point=selected.points[pointIndex];
  const pages=group.querySelector('[data-point-notes]');
  pages.replaceChildren();
  for(const [index,sketch] of (point.sketches??[]).entries()){
   const article=document.createElement('article');
   article.className='visit-sketch admin-point-sketch';
   article.innerHTML='<div class="row between"><h4>Note '+(index+1)+' · A4</h4><button type="button" data-remove-point-note="'+index+'">Retirer cette note</button></div>'+
    sketchEditor(sketch,'pv-'+pointIndex+'-'+index,{below:false});
   pages.append(article);
   const section=article.querySelector('[data-sketch]');
   section.querySelectorAll('input[required]').forEach(input=>input.required=false);
   if(!sketchHistory.has(sketch))sketchHistory.set(sketch,[]);
   bindSketch(section,sketch,()=>message('Enregistre le PV pour conserver les modifications.'),sketchHistory.get(sketch));
  }
 }
 function meetingFields(){
  return '<fieldset class="admin-wide admin-meeting"><legend>Participants du projet</legend>'+
   '<p class="muted">Coche les personnes présentes. Les coordonnées des participants sont réutilisables dans le prochain PV du projet.</p>'+
   participantRows(selected.attendance)+
   '<button type="button" data-add-participant>Ajouter un participant</button></fieldset>'+
   '<fieldset class="admin-wide admin-meeting"><legend>Échanges et décisions</legend>'+
   selected.points.map((point,index)=>'<section class="admin-meeting-point" data-meeting-point="'+esc(point.id)+'" aria-labelledby="pv-point-'+index+'"><div class="row between admin-point-header">'+
    '<h3 class="admin-point-heading" id="pv-point-'+index+'">Point '+(index+1)+'</h3>'+
    '<button type="button" data-remove-point="'+index+'">Retirer le point</button></div>'+
    '<label class="field">Titre du point<input name="point-title-'+index+'" value="'+esc(point.title)+'"></label>'+
    '<p class="muted">Colle une capture dans le texte pour l’insérer à cet endroit.</p>'+pointBlocks(point,index)+pointReferences(point,index)+'</section>').join('')+
   '<button type="button" data-add-point>Ajouter un point</button>'+
   '<p class="muted">Les points cochés sont ajoutés à Mes tâches à l’enregistrement. Les tâches déjà créées restent accessibles depuis Mes tâches.</p></fieldset>';
 }
 function captureMeeting(fields){
  const trim=key=>String(fields.get(key)??'').trim();
  return {...selected,title:trim('title'),date:trim('date'),
   attendance:selected.attendance.map((_,index)=>({
    name:trim('participant-'+index).replace(/\s+/g,' '),company:trim('company-'+index),trade:trim('trade-'+index),present:fields.has('present-'+index)
   })),
   points:selected.points.map((item,index)=>{
    const blocks=blocksOf(item).map((block,i)=>{
     const value=String(fields.get('point-block-'+index+'-'+i)??'');
     return block.file?{...block,caption:value}:{text:value};
    });
    return {...item,blocks,title:trim('point-title-'+index),notes:blocks.filter(block=>!block.file).map(block=>block.text.trim()).filter(Boolean).join('\n\n'),
     due:trim('point-due-'+index),owner:trim('point-owner-'+index),task:fields.has('point-task-'+index),missing:fields.has('point-missing-'+index)};
   })};
 }
 function meetingPatch(record){
  const tasks=[...readTasks()];
  const previous=list.find(meeting=>meeting.id===record.id);
  for(const point of record.points){
   if(!point.task)continue;
   const index=tasks.findIndex(task=>task.pvId===record.id&&task.pvPointId===point.id);
   if(index<0){
    tasks.push({id:uid(),title:point.title,notes:'',pvComment:point.notes,due:point.due,owner:point.owner,source:'PV · '+record.title,pvId:record.id,pvPointId:point.id,done:false});
   }else{
    const old=previous?.points?.find(item=>item.id===point.id);
    const task=tasks[index];
    const copiedNotes=task.pvComment==null&&task.notes===(old?.notes??point.notes);
    tasks[index]={...task,notes:copiedNotes?'':task.notes,pvComment:point.notes,
     ...((old?.due??'')!==point.due?{due:point.due}:{}),...((old?.owner??'')!==point.owner?{owner:point.owner}:{}),source:'PV · '+record.title};
   }
  }
  const documents=[...readMissing()];
  for(const point of record.points){
   if(point.missing&&!documents.some(row=>row.pvId===record.id&&row.pvPointId===point.id)){
    documents.push({id:uid(),title:point.title,notes:point.notes,pvId:record.id,pvPointId:point.id});
   }
  }
  return {taches:tasks,'documents-manquants':documents,meetingParticipants:record.attendance.map(({name,company,trade})=>({name,company,trade}))};
 }
 const sentDateField=date=>'<label class="field">Date du rappel envoyé<input type="date" name="sentReminder" value="'+esc(date)+'"></label>';
 function editor(){
  if(!selected)return '';
  const sourcePoint=page==='taches'&&selected.pvPointId
   ?project.administration?.['pv-seances']?.find(pv=>pv.id===selected.pvId)?.points?.find(point=>point.id===selected.pvPointId)
   :null;
  const visitPhoto=selected.visitPhotoId&&project.administration?.visits?.find(v=>v.id===selected.visitId)?.photos?.find(photo=>photo.id===selected.visitPhotoId);
  const pvComment=selected.pvComment??sourcePoint?.notes;
  const copiedNotes=sourcePoint&&selected.pvComment==null&&selected.notes===pvComment;
  return '<section class="panel"><h2>'+esc(selected.id?'Modifier la fiche':'Nouvelle fiche')+'</h2><form data-admin-editor>'+
   '<div class="form-grid">'+(pvComment?'<div class="admin-wide admin-pv-comment"><strong>Commentaire du PV</strong><p>'+esc(pvComment)+'</p></div>':'')+definitions[page].map(({key,label,type,required,choices})=>{
    const value=esc(key==='notes'&&copiedNotes?'':selected[key]??'');
    const input=type==='select'?'<select name="'+key+'">'+options([['','Sélectionner'],...choices.map(choice=>[choice,choice])],selected[key])+'</select>':
     type==='textarea'?'<textarea name="'+key+'">'+value+'</textarea>':
     '<input name="'+key+'" type="'+type+'" value="'+value+'" '+(required?'required':'')+(key==='minutes'?' min="1" max="1440" step="1"':'')+'>';
    return '<label class="field '+(type==='textarea'?'admin-wide':'')+'">'+esc(label)+input+'</label>';
    }).join('')+(page==='approbations'?
    '<div class="admin-wide form-grid">'+
    '<div><label class="field">Joindre des courriels<input type="file" multiple name="emailAttachments" accept=".eml,.msg,.mbox,message/rfc822"></label>'+attachments(selected.attachments,'email')+'</div>'+
    '<div><label class="field">Joindre les documents transmis<input type="file" multiple name="documentAttachments"></label>'+attachments(selected.attachments,'document')+'</div>'+
    '<p class="admin-wide muted">2 Mo au total par demande.</p></div>'+
    (selected.siaReport?'<div class="admin-wide row"><span class="admin-status admin-done">Plausibilité validée</span>'+
     '<button type="button" data-sia-download>Télécharger le rapport archivé</button>'+
     '<a href="'+esc(selected.siaReport.href??'#actions/plausibilite')+'">Ouvrir le calcul source</a></div>':''):'')+
   (page==='pv-seances'?meetingFields():'')+
   (missing?'<fieldset class="admin-wide"><legend>Rappels envoyés</legend><div class="form-grid" data-sent-dates>'+
    sentReminders(selected).map(sentDateField).join('')+'</div><button type="button" data-add-sent-date>Ajouter un rappel envoyé</button></fieldset>'+
    '<p class="admin-wide muted">La date de prochaine relance fixe l’échéance d’une tâche dans Mes tâches.</p><label class="row"><input style="width:auto" type="checkbox" name="done" '+(selected.done?'checked':'')+'> Document validé</label>'+
    '<div class="admin-wide"><label class="field">Joindre la demande, un courriel ou un justificatif<input type="file" multiple name="taskAttachments"></label>'+
    attachments(selected.attachments)+'<p class="muted">2 Mo de pièces jointes par document suivi.</p>'+
    (selected.pvId?'<a href="#pv-seances/'+encodeURIComponent(selected.pvId)+'">Ouvrir le PV source</a>':'')+'</div>':'')+
   (page==='taches'?taskSlotFields(selected)+'<label class="row"><input type="checkbox" name="done" '+(selected.done?'checked':'')+'> Terminée</label>'+
    '<div class="admin-wide"><label class="field">Joindre des fichiers à la demande<input type="file" multiple name="taskAttachments"></label>'+
    attachments(selected.attachments)+'<p class="muted">2 Mo au total par tâche.</p>'+
    (selected.visitId?'<a href="#controle-chantier/'+encodeURIComponent(selected.visitId)+(visitPhoto?'/'+encodeURIComponent(visitPhoto.id):'')+'">'+(visitPhoto?'Ouvrir la photo de la visite':'Ouvrir la visite de chantier')+'</a>':'')+
    (selected.missingDocumentId?'<a href="#documents-manquants/'+encodeURIComponent(selected.missingDocumentId)+'">Ouvrir le document à relancer</a>':'')+'</div>':'')+
   '</div><div class="row"><button class="primary">Enregistrer</button><button type="button" data-close-admin>Fermer</button>'+
   (selected.id?'<button type="button" data-delete-admin>Supprimer</button>':'')+'</div></form>'+
   (page==='pv-seances'&&selected.id?'<h3>Actions du PV</h3>'+
    readMissing().filter(row=>row.pvId===selected.id).map(row=>'<p><a href="#documents-manquants/'+encodeURIComponent(row.id)+'">Document manquant · '+esc(row.title)+'</a></p>').join('')+
    readTasks().filter(task=>task.pvId===selected.id).map(task=>'<p>'+esc(task.title)+' · '+esc(status('taches',task))+' · <a href="#taches/'+encodeURIComponent(task.id)+'">Ouvrir la tâche</a></p>').join('')+
    '<form data-pv-task><div class="form-grid"><label class="field">Action à suivre<input name="title" required></label>'+
    '<label class="field">Responsable<input name="owner"></label><label class="field">Échéance<input type="date" name="due"></label></div>'+
    '<div class="row"><button>Ajouter à la liste de tâches</button><button type="button" class="primary" data-print-pv>Imprimer le PV</button></div></form>':'')+
   '<p role="status" data-admin-message></p></section>';
 }
 const columnSets={
  approbations:[['title','Document'],['document','Type'],['theme','Thème'],['owner','Responsable'],['date','Envoi'],['due','Retour attendu'],['returned','Retour reçu'],['status','Statut'],['decision','Décision']],
  'pv-seances':[['title','Séance'],['date','Date'],['participants','Participants']],
  'documents-manquants':[['title','Document'],['recipient','Destinataire'],['date','Demande'],['nextReminder','Prochaine relance'],['sentReminders','Rappels envoyés'],['returned','Réception'],['status','Statut']],
  taches:[['title','Tâche'],['owner','Responsable'],['due','Échéance'],['minutes','Durée'],['plannedStart','Créneau prévu'],['status','Statut']]
 };
 function dataRows(){
  if(!all)return list.map(row=>({...row,projectId:project?.id,projectName:project?.name}));
  return otherProjects().flatMap(p=>(p.administration?.taches??[]).map(row=>({...row,projectId:p.id,projectName:p.name})));
 }
 function listing(){
  const rows=dataRows();
  const columns=all?[['projectName','Projet'],...columnSets[page]]:columnSets[page];
  const value=(row,key)=>key==='status'?status(page,row):key==='sentReminders'?sentReminders(row).join(' · '):key==='minutes'?durationLabel(row.minutes):key==='plannedStart'?plannedLabel(row.plannedStart,row.plannedEnd):String(row[key]??'');
  const filtered=visibleRows;
  const filterKeys=page==='pv-seances'?[]:missing?['recipient','status']:all?['projectId','task','owner','status']:page==='approbations'?['document','theme','owner','due','status','decision']:['task','owner','due','status'];
  const choices=filterKeys.map(key=>{
   if(key==='projectId')return '<label class="field">Projet<select data-filter="projectId">'+
    options([['','Tous les projets'],...otherProjects().map(item=>[item.id,item.name])],filters.projectId)+'</select></label>';
   if(key==='task'){
    const choices=rows.filter(row=>!filters.projectId||row.projectId===filters.projectId)
     .map(row=>[taskKey(row),all&&!filters.projectId?row.title+' · '+row.projectName:row.title]);
    return '<label class="field">Tâche<select data-filter="task">'+options([['','Toutes les tâches'],...choices],filters.task)+'</select></label>';
   }
   const unique=[...new Set(rows.map(row=>value(row,key)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
   return '<label class="field">'+esc(columns.find(([col])=>col===key)[1])+
    '<select data-filter="'+key+'">'+options([['','Tous'],...unique.map(v=>[v,v])],filters[key])+'</select></label>';
  }).join('');
  return (choices?'<div class="admin-filters">'+choices+'</div>':'')+
   (filtered.length?'<div class="admin-table"><table><thead><tr>'+
   columns.map(([key,name])=>'<th'+(sort===key?' aria-sort="'+(direction>0?'ascending':'descending')+'"':'')+'><button data-sort="'+key+'">'+esc(name)+(sort===key?(direction>0?' ↑':' ↓'):'')+'</button></th>').join('')+
   '<th>Actions</th></tr></thead><tbody>'+filtered.map((row,index)=>{
    const link=safeLink(row.calculation);
    return '<tr>'+columns.map(([key])=>{
     const entry=esc(value(row,key));
     if(missing&&key==='returned')return cell('<label class="row"><input style="width:auto" type="checkbox" data-mark-received="'+index+'"'+(row.returned?' checked':'')+'> Reçu</label>'+
      (entry?'<span class="muted">'+entry+'</span>':''));
     if(key==='status')return cell('<span class="admin-status '+(done(page,row)?'admin-done':'admin-open')+'">'+entry+'</span>');
     if(key==='due'&&row.due&&row.due<today()&&!done(page,row))return cell('<span class="admin-due">'+entry+' · En retard</span>');
     return cell(entry);
    }).join('')+cell('<div class="row">'+
     (page==='taches'?'<label><input type="checkbox" data-complete="'+index+'" '+(row.done?'checked':'')+'> Terminée</label>':'')+
     '<button data-edit="'+index+'">Ouvrir</button>'+(!all?revisionSlot(row.id):'<div data-project-task-revisions="'+esc(row.projectId)+'" data-task-id="'+esc(row.id)+'"></div>')+
     (link?(row.projectId===project?.id?'<a href="'+esc(link)+'">Calcul</a>':'<button data-calculation="'+index+'">Calcul</button>'):'')+'</div>')+'</tr>';
   }).join('')+'</tbody></table></div>':'<p>Aucune fiche pour cette sélection.</p>');
 }
 const agendaTasks=()=>[
  ...otherProjects().filter(p=>p.id!==project?.id).flatMap(p=>p.administration?.taches??[]),
  ...(page==='taches'?list:readTasks())
 ];
 function render(){
  const nav=Object.entries({...labels,'mes-notes':'Mes notes'}).map(([id,name])=>'<a href="#'+id+(id==='taches'?'/tous':'')+'" '+(id===page?'aria-current="page"':'')+'>'+esc(name)+'</a>').join('');
  host.className='admin-dashboard';
  host.innerHTML='<nav class="admin-links" aria-label="Administratif"><a href="#accueil">Accueil</a>'+nav+'</nav>'+
   (page==='taches'?'<section class="panel agenda-panel"><details data-agenda-details '+(selected?'':'open')+'><summary>Agenda Outlook</summary><div data-task-agenda></div></details></section>':'')+
   '<section class="panel"><div class="row between"><h2>'+esc(all?'Tous les projets':project?.name)+'</h2>'+
   '<div class="row">'+(page==='taches'?'<a href="#taches'+(all?'':'/tous')+'">'+(all?'Projet actif':'Tous mes projets')+'</a>':'')+
   (project?'<button class="primary" data-new-admin>'+(missing?'Nouveau document manquant':'Nouvelle '+(page==='taches'?'tâche':page==='approbations'?'demande':'fiche de séance'))+'</button>':'')+
   '</div></div><div data-admin-list></div><p data-list-message role="status"></p></section>'+editor();
  refresh();
  const form=host.querySelector('[data-admin-editor]');
  form?.addEventListener('submit',submit);
  form?.querySelectorAll('[data-point-blocks]').forEach(renderPointNotes);
  const agenda=host.querySelector('[data-task-agenda]');
  if(agenda){
   form?.querySelector('[data-find-slot]').addEventListener('click',()=>{host.querySelector('[data-agenda-details]').open=true;});
   mountTaskAgenda(agenda,{form,tasks:agendaTasks,taskId:selected?.id}).catch(error=>{agenda.textContent=error.message;});
  }
  host.querySelector('[data-pv-task]')?.addEventListener('submit',createTask);
 }
 let visibleRows=[];
 function refresh(){
  visibleRows=dataRows().filter(row=>Object.entries(filters).every(([key,entry])=>
   !entry||(key==='task'?taskKey(row):key==='status'?status(page,row):key==='sentReminders'?sentReminders(row).join(' · '):String(row[key]??''))===entry));
  if(sort)visibleRows.sort((a,b)=>{
   const first=sort==='status'?status(page,a):String(a[sort]??'');
   const second=sort==='status'?status(page,b):String(b[sort]??'');
   if(!first||!second)return Number(!first)-Number(!second);
   return direction*first.localeCompare(second,'fr',{numeric:true});
  });
  host.querySelector('[data-admin-list]').innerHTML=listing();
  bindRecordRevisions(host,()=>list,next=>{
   const revised=next.find(row=>!list.includes(row));
   if(!persist(next))return false;
   if(selected?.id===revised.id)selected=page==='pv-seances'?openMeeting(revised):revised;
   return true;
  },render);
  for(const container of host.querySelectorAll('[data-project-task-revisions]')){
   const projectId=container.dataset.projectTaskRevisions,id=container.dataset.taskId;
   const tasks=()=>otherProjects().find(p=>p.id===projectId)?.administration?.taches??[];
   bindCalculationVersions(host,{container,read:()=>tasks().find(row=>row.id===id),write:next=>{
    const rows=tasks().map(task=>task.id===id?next:task);
    return project?.id===projectId?persist(rows):workspace.saveTasks(projectId,rows);
   },refresh:render});
  }
 }
 const message=text=>{
  const target=host.querySelector('[data-admin-message]')??host.querySelector('[data-list-message]');
  target.textContent=text;
 };
 async function submit(event){
  event.preventDefault();
  const form=event.currentTarget;
  const button=form.querySelector('.primary');
  button.disabled=true;
  try{
   const fields=new FormData(form);
   const record={...(page==='pv-seances'?captureMeeting(fields):selected),id:selected.id??uid()};
   for(const {key} of definitions[page])record[key]=fields.get(key).trim();
   if(!record.title)return message('Saisir un titre.');
   if(page==='taches')try{captureTaskSlot(record,fields,agendaTasks().filter(task=>task.id!==record.id));}
   catch(error){return message(error.message);}
   if(page==='pv-seances'){
    if(record.points.some(point=>!point.title&&(point.notes||point.references?.length||point.task||point.missing||point.sketches?.length||point.blocks.some(block=>block.file))))return message('Donne un titre à chaque point renseigné.');
    record.points=record.points.filter(point=>point.title);
    record.attendance=record.attendance.filter(person=>person.name);
    const names=record.attendance.map(person=>nameKey(person.name));
    if(new Set(names).size!==names.length)return message('Chaque participant doit figurer une seule fois.');
    record.participants=record.attendance.filter(person=>person.present).map(person=>person.name).join(', ');
    record.notes=record.points.map(point=>[point.title,point.notes].filter(Boolean).join('\n')).join('\n\n');
   }
   if(missing){
    record.sentReminders=[...new Set(fields.getAll('sentReminder').filter(Boolean))].sort();
    delete record.reminder;
    delete record.secondReminder;
   }
   if(page==='taches'||missing){
    record.done=fields.has('done');
    if(record.calculation&&!safeLink(record.calculation))return message('Utiliser un lien https://, http:// ou une adresse interne commençant par #.');
    const files=[...form.elements.taskAttachments.files];
    const bytes=[...files,...(selected.attachments??[])].reduce((sum,file)=>sum+file.size,0);
    if(bytes>attachmentLimit)return message('Les pièces jointes doivent totaliser au maximum 2 Mo.');
    if(files.length)record.attachments=[...(selected.attachments??[]),...await Promise.all(files.map(file=>asData(file,'document')))];
   }
   if(page==='approbations'){
    if(record.approvalDays!==''&&(!Number.isSafeInteger(Number(record.approvalDays))||Number(record.approvalDays)<0||Number(record.approvalDays)>3650))
     return message('Le délai doit être un nombre entier de 0 à 3 650 jours.');
    if(record.date&&[record.due,record.returned].some(date=>date&&date<record.date))
     return message('Les dates de retour doivent être égales ou postérieures à l’envoi.');
    const files=[
     ...Array.from(form.elements.emailAttachments.files,file=>({file,kind:'email'})),
     ...Array.from(form.elements.documentAttachments.files,file=>({file,kind:'document'}))
    ];
    const bytes=files.reduce((sum,{file})=>sum+file.size,0)+(selected.attachments??[]).reduce((sum,file)=>sum+file.size,0);
    if(bytes>attachmentLimit)return message('Les pièces de cette demande doivent totaliser au maximum 2 Mo.');
    record.attachments=[...(selected.attachments??[]),...await Promise.all(files.map(({file,kind})=>asData(file,kind)))];
   }
   const next=selected.id?list.map(row=>row.id===record.id?record:row):[...list,record];
   if(!persist(next,page==='pv-seances'?meetingPatch(record):missing?reminderPatch(record):{}))return message('Enregistrement impossible. Vérifier l’espace disponible dans le navigateur.');
   selected=page==='pv-seances'?{...record,points:structuredClone(record.points)}:record;
   render();
   message('Fiche enregistrée.');
  }catch{
   message('Impossible de lire les pièces jointes.');
  }finally{button.disabled=false;}
 }
 function download(file){
  if(!/^data:[^,]*;base64,/i.test(file?.data??''))return;
  const a=document.createElement('a');
  a.href=file.data;a.download=file.name;a.click();
 }
 function createTask(event){
  event.preventDefault();
  const values=new FormData(event.currentTarget);
  const title=values.get('title').trim();
  if(!title)return message('Saisir une action.');
  const task={id:uid(),title,owner:values.get('owner').trim(),due:values.get('due'),
   source:'PV · '+selected.title,pvId:selected.id,done:false};
  const data={...project.administration,taches:[...readTasks(),task]};
  if(!save(data))return message('Impossible d’enregistrer la tâche.');
  project={...project,administration:data};
  render();
  message('Action ajoutée à la liste de tâches.');
 }
 host.oninput=event=>{
  const field=event.target;
  if(page!=='approbations'||!['date','approvalDays'].includes(field.name))return;
  const {date,approvalDays,due}=field.form.elements;
  if(!date.value||approvalDays.value==='')return;
  const days=Number(approvalDays.value);
  if(!Number.isSafeInteger(days)||days<0||days>3650)return;
  const target=new Date(date.value+'T00:00:00Z');
  target.setUTCDate(target.getUTCDate()+days);
  due.value=target.toISOString().slice(0,10);
 };
 let importing=false;
 async function insertPointFiles(target,files){
  if(importing||!files.length)return;
  const form=target.form,record=selected;
  if(!form||!record)return;
  const group=target.closest('[data-point-blocks]');
  const index=Number(group.dataset.pointBlocks);
  const textareas=[...group.querySelectorAll('[data-point-text]')];
  const textIndex=textareas.indexOf(target);
  const position=textIndex<0?-1:Number(target.name.split('-').at(-1));
  const start=target.selectionStart,end=target.selectionEnd;
  const bytes=record.points.flatMap(blocksOf).reduce((sum,block)=>sum+(block.file?.size??0),0);
  if(bytes+files.reduce((sum,file)=>sum+file.size,0)>attachmentLimit){
   message('Les pièces jointes du PV doivent totaliser au maximum 2 Mo.');
   if(target.type==='file')target.value='';
   return;
  }
  const submitButton=form.querySelector('.primary');
  importing=true;submitButton.disabled=true;
  try{
   const added=await Promise.all(files.map(async file=>({file:await asData(file,'document'),caption:''})));
   if(selected!==record||!form.isConnected)return;
   selected=captureMeeting(new FormData(form));
   const blocks=selected.points[index].blocks;
   let next;
   if(position>=0){
    const {text}=blocks[position];
    blocks.splice(position,1,{text:text.slice(0,start)},...added,{text:text.slice(end)});
    next=position+added.length+1;
   }else{
    blocks.push(...added,{text:''});
    next=blocks.length-1;
   }
   render();
   host.querySelector('[name="point-block-'+index+'-'+next+'"]')?.focus();
  }catch{message('Impossible de lire les pièces jointes.');}
  finally{importing=false;submitButton.disabled=false;}
 }
 host.onpaste=event=>{
  const target=event.target;
  if(!target.matches('[data-point-text]'))return;
  const files=[...(event.clipboardData?.files??[])];
  if(files.length){event.preventDefault();insertPointFiles(target,files);}
 };
 host.onchange=event=>{
  const el=event.target;
  if(el.hasAttribute('data-mark-received')){
   const row=visibleRows[Number(el.dataset.markReceived)];
   const record={...row,returned:el.checked?(row.returned||today()):'',done:el.checked&&Boolean(row.done)};
   delete record.projectId;delete record.projectName;
   if(!persist(list.map(item=>item.id===record.id?record:item),reminderPatch(record))){
    el.checked=!el.checked;
    return message('Impossible d’enregistrer la réception.');
   }
   if(selected?.id===record.id){
    selected={...selected,returned:record.returned,done:record.done};
    const fields=host.querySelector('[data-admin-editor]').elements;
    fields.returned.value=record.returned;
    fields.done.checked=record.done;
   }
   refresh();
   message(el.checked?'Réception enregistrée.':'Réception retirée.');
   host.querySelectorAll('[data-mark-received]')[visibleRows.findIndex(item=>item.id===record.id)]?.focus();
   return;
  }
  if(el.hasAttribute('data-point-import')){insertPointFiles(el,[...el.files]);return;}
  if(el.hasAttribute('data-point-task')){
   el.closest('.admin-meeting-point').querySelector('[data-point-task-fields]').hidden=!el.checked;
   return;
  }
  if(el.dataset.filter){
   filters[el.dataset.filter]=el.value;
   if(el.dataset.filter==='projectId')delete filters.task;
   refresh();
  }
  if(el.hasAttribute('data-complete')){
   const row=visibleRows[Number(el.dataset.complete)];
   const target=otherProjects().find(p=>p.id===row.projectId)??project;
   const next=(target.administration?.taches??[]).map(item=>item.id===row.id?{...item,done:el.checked}:item);
   const ok=target.id===project?.id?persist(next):workspace.saveTasks?.(target.id,next);
   if(!ok){el.checked=!el.checked;message('Impossible d’enregistrer la tâche.');return;}
   if(selected?.id===row.id){selected={...selected,done:el.checked};render();}else refresh();
  }
 };
 host.onclick=event=>{
  const el=event.target.closest('button');
  if(!el||importing)return;
  if(el.hasAttribute('data-add-sent-date')){
   const dates=el.form.querySelector('[data-sent-dates]');
   dates.insertAdjacentHTML('beforeend',sentDateField(today()));
   dates.lastElementChild.querySelector('input').focus();
   return;
  }
  const refPanel=el.closest('[data-point-refs]');
  if(refPanel){
   const index=Number(refPanel.dataset.pointRefs);
   selected=captureMeeting(new FormData(el.form));
   const point=selected.points[index],refs=[...(point.references??[])];
   if(el.hasAttribute('data-add-reference')){
    const choice=refPanel.querySelector('[data-reference-choice]');
    if(!choice.value){choice.focus();return;}
    const [pvId,pointId]=JSON.parse(choice.value),pv=list.find(row=>row.id===pvId&&row.id!==selected.id);
    const items=pv?sourcePoints(pv):[],n=items.findIndex(row=>row.id===pointId);
    if(n<0||refs.some(ref=>ref.pvId===pvId&&ref.pointId===pointId))return;
    const source=items[n],blocks=blocksOf(source);
    refs.push({pvId,pointId,number:n+1,meeting:pv.title,date:pv.date,title:source.title,
     text:blocks.filter(b=>!b.file).map(b=>b.text).join('\n\n'),
     files:blocks.filter(b=>b.file).map(b=>[b.file.name,b.caption].filter(Boolean).join(' · '))});
   }else if(el.hasAttribute('data-remove-reference'))refs.splice(Number(el.dataset.removeReference),1);
   else return;
   point.references=refs;render();return;
  }
  const group=el.closest('[data-point-blocks]');
  if(group){
   if(el.hasAttribute('data-add-point-note')||el.hasAttribute('data-remove-point-note')){
    const point=selected.points[Number(group.dataset.pointBlocks)],notes=point.sketches??=[];
    const adding=el.hasAttribute('data-add-point-note');
    if(adding)notes.push(createSketch('a4'));
    else notes.splice(Number(el.dataset.removePointNote),1);
    renderPointNotes(group);
    message('Enregistre le PV pour conserver les modifications.');
    const focus=adding?group.querySelector('[data-point-notes]').lastElementChild.querySelector('[data-pad]'):
     group.querySelector('[data-add-point-note]');
    focus.focus();
    return;
   }
   if(el.hasAttribute('data-remove-block')){
    selected=captureMeeting(new FormData(el.form));
    selected.points[Number(group.dataset.pointBlocks)].blocks.splice(Number(el.dataset.removeBlock),1);
    render();
   }else if(el.hasAttribute('data-point-download')){
    download(blocksOf(selected.points[Number(group.dataset.pointBlocks)])[Number(el.dataset.pointDownload)].file);
   }
   return;
  }
  if(el.dataset.sort){
   const key=el.dataset.sort;
   direction=sort===key?(direction===-1?1:0):-1;
   sort=direction?key:null;
   refresh();
   host.querySelector('[data-sort="'+key+'"]')?.focus();
   return;
  }
  if(el.hasAttribute('data-new-admin')){selected=page==='pv-seances'?openMeeting({date:today()}):page==='approbations'?{approvalDays:'14'}:{};render();return;}
  if(el.hasAttribute('data-close-admin')){selected=null;render();return;}
  if(el.hasAttribute('data-edit')||el.hasAttribute('data-calculation')){
   const row=visibleRows[Number(el.dataset.edit??el.dataset.calculation)];
   if(row.projectId!==project?.id){
    workspace.openProject?.(row.projectId,el.hasAttribute('data-calculation')?safeLink(row.calculation):'#taches/'+encodeURIComponent(row.id));return;
   }
   selected=list.find(item=>item.id===row.id);
   if(page==='pv-seances')selected=openMeeting(selected);
   render();
  }
  if(el.hasAttribute('data-add-participant')||el.hasAttribute('data-add-point')||el.hasAttribute('data-remove-point')){
   const fields=new FormData(el.form);
   selected=captureMeeting(fields);
   if(el.hasAttribute('data-add-participant'))selected.attendance.push({name:'',present:true});
   if(el.hasAttribute('data-add-point'))selected.points.push({id:uid(),title:'',notes:'',task:false});
   if(el.hasAttribute('data-remove-point'))selected.points.splice(Number(el.dataset.removePoint),1);
   render();
   const focus=el.hasAttribute('data-add-point')?'[name="point-title-'+(selected.points.length-1)+'"]':
    el.hasAttribute('data-add-participant')?'[name="participant-'+(selected.attendance.length-1)+'"]':'[data-add-point]';
   host.querySelector(focus)?.focus();
   return;
  }
  if(el.hasAttribute('data-delete-admin')&&confirm('Supprimer cette fiche ?')){
   if(!persist(list.filter(row=>row.id!==selected.id),missing?{taches:readTasks().filter(task=>task.missingDocumentId!==selected.id)}:{}))return message('Impossible de supprimer cette fiche.');
   selected=null;render();
  }
  if(el.hasAttribute('data-detach')){
   const files=selected.attachments.filter((_,index)=>index!==Number(el.dataset.detach));
   if(!persist(list.map(row=>row.id===selected.id?{...row,attachments:files}:row)))return message('Impossible de retirer cette pièce jointe.');
   selected={...selected,attachments:files};render();
  }
  if(el.hasAttribute('data-download')){
   const file=selected.attachments[Number(el.dataset.download)];
   download(file);
  }
  if(el.hasAttribute('data-sia-download')){
   const url=URL.createObjectURL(new Blob([selected.siaReport.html],{type:'text/html;charset=utf-8'}));
   const link=document.createElement('a');
   link.href=url;
   link.download='Note-de-calcul-'+selected.siaReport.validatedAt.slice(0,10)+'.html';
   link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if(el.hasAttribute('data-print-pv')){
   const meeting=list.find(record=>record.id===selected.id);
   const tasks=readTasks().filter(task=>task.pvId===meeting.id);
   const attendance=participantsOf(meeting);
   const people=attendance.length?table(['Participant','Entreprise','Métier / fonction','Présence'],attendance.map(person=>[person.name,person.company,person.trade,person.present?'Présent':'Absent'])):'<p>Aucun participant renseigné.</p>';
   const points=sourcePoints(meeting).map((point,pointIndex)=>'<h3>'+esc(point.title)+'</h3>'+blocksOf(point).map(block=>{
    if(!block.file)return '<p style="white-space:pre-wrap">'+esc(block.text)+'</p>';
    const src=imageSource(block.file);
    return '<figure style="break-inside:avoid">'+(src?'<img style="max-width:100%;max-height:180mm" src="'+src+'" alt="'+esc(block.file.name)+'">':'')+
     '<figcaption>Annexe · '+esc(block.file.name)+(block.caption?' · '+esc(block.caption):'')+'</figcaption></figure>';
   }).join('')+(point.sketches??[]).map((sketch,index)=>{
    const drawing=printCroppedSketch(sketch,'pv-'+pointIndex+'-'+index);
    return drawing?'<figure class="admin-pv-printed-note"><h4>Note '+(index+1)+'</h4>'+drawing+'</figure>':'';
   }).join('')+
    (point.references??[]).map(ref=>'<aside><h4>Point annexé · '+esc(referenceLabel(ref))+'</h4>'+referenceContent(ref)+'</aside>').join('')+(point.task&&(point.due||point.owner)?'<p>'+[point.due&&'Échéance · '+esc(point.due),point.owner&&'Responsable · '+esc(point.owner)].filter(Boolean).join(' · ')+'</p>':'')).join('');
   printReport(project,'PV · '+meeting.title,'<style>.admin-pv-printed-note{margin:4mm auto;break-inside:avoid;max-width:155mm}.admin-pv-printed-note svg{display:block;max-height:222mm}</style><p>'+esc(meeting.date)+'</p><h2>Participants</h2>'+people+
    '<h2>Échanges et décisions</h2>'+points+'<h2>Actions</h2><ul>'+
    tasks.map(task=>'<li>'+esc([task.title,task.owner,task.due,status('taches',task)].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>',{record:meeting});
  }
 };
 if(!all)selected=list.find(row=>encodeURIComponent(row.id)===location.hash.split('/')[1])??null;
 if(page==='pv-seances'&&selected)selected=openMeeting(selected);
 render();
 if(page==='pv-seances'&&selected){
  const target=location.hash.split('/')[2];
  const section=[...host.querySelectorAll('[data-meeting-point]')].find(el=>encodeURIComponent(el.dataset.meetingPoint)===target);
  if(section){section.scrollIntoView({block:'start'});section.querySelector('input[name^="point-title-"]')?.focus({preventScroll:true});}
 }
}
