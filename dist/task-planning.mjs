import {revisionSlot,bindRecordRevisions} from './calculation-versions.mjs';
import {planningEntries,planningGantt,planningProgress,schedulePlanning} from './task-planning-charts.mjs';
import {esc} from './facade-report.mjs';

const workflow=['Dessin','Mise en plan','Approbation','Commande de la matière','Plans de fabrication','Mise en fabrication'];
const number=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
const hour=value=>value==null?'—':number.format(value)+' h';
const sum=values=>values.some(value=>value!=null)?values.reduce((total,value)=>total+(value??0),0):null;
const entries=record=>[...(record.tasks??[]),...(record.folders??[]).flatMap(entries)];
const findFolder=(record,id)=>{
 for(const child of record?.folders??[]){
  if(child.id===id)return child;
  const found=findFolder(child,id);
  if(found)return found;
 }
};
const changeFolder=(record,id,update)=>({...record,folders:(record.folders??[]).flatMap(child=>
 child.id===id?update(child)??[]:changeFolder(child,id,update))});
const zoneLabel=zone=>[zone.number,zone.name].filter(Boolean).join(' · ');
const average=tasks=>tasks.length?Math.round(tasks.reduce((total,task)=>total+task.progress,0)/tasks.length):null;
const pct=value=>value==null?'—':value+' %';
const difference=(budget,actual)=>budget==null||actual==null?null:actual-budget;

export function zoneHours(zone){
 return Object.fromEntries(['budget','actual'].map(key=>[key,sum([zone[key],...(zone.folders??[]).map(folder=>zoneHours(folder)[key])])]));
}

export function mountTaskPlanning(host,project,save,uid){
 let zones=project.taskPlanning??[];
 let zoneId=zones[0]?.id,folderId=null,notice='';
 let ganttScope='project',ganttOwner='';
 const projectRows=()=>zones.flatMap(zone=>planningEntries({...zone,name:zoneLabel(zone)}));
 const selectedZone=()=>zones.find(zone=>zone.id===zoneId);
 const selectedFolder=()=>findFolder(selectedZone(),folderId);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
 const field=(key,label,value,type='text',attrs='')=>'<label class="field">'+label+'<input data-field="'+key+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
 const hours=record=>field('budget','Heures prévues propres au dossier',record.budget,'number','min="0" step="any"')+
  field('actual','Heures réelles propres au dossier',record.actual,'number','min="0" step="any"');
 const button=(action,label,attrs='')=>'<button type="button" data-planning-action="'+action+'" '+attrs+'>'+esc(label)+'</button>';
 function persist(next){
  try{next=schedulePlanning(next);}catch(error){
   host.querySelector('[data-planning-status]').textContent=error.message;
   return false;
  }
  if(!save(next)){
   notice='Enregistrement impossible.';
   host.querySelector('[data-planning-status]').textContent=notice;
   return false;
  }
  zones=next;
  notice='Modifications enregistrées.';
  return true;
 }
 function updateZone(updater){return persist(zones.map(zone=>zone.id===zoneId?updater(zone):zone));}
 function updateFolder(updater){
  return updateZone(zone=>folderId?changeFolder(zone,folderId,updater):updater(zone));
 }
 function summary(){
  const tasks=zones.flatMap(entries);
  const done=tasks.filter(task=>task.progress===100).length;
  const late=tasks.filter(task=>task.due&&task.due<today&&task.progress<100).length;
  const totals=zones.map(zoneHours);
  const budget=sum(totals.map(row=>row.budget)),actual=sum(totals.map(row=>row.actual));
  const variance=difference(budget,actual);
  const progress=average(tasks);
  return '<div class="planning-metrics">'+[
   ['Avancement moyen',pct(progress)],['Tâches terminées',done+' / '+tasks.length],['En retard',late],
   ['Heures prévues',hour(budget)],['Heures réelles',hour(actual)],['Écart réel − prévu',hour(variance)]
  ].map(([label,value],index)=>'<div><span>'+label+'</span><strong'+(index===5&&variance>0?' class="planning-over"':'')+'>'+value+'</strong></div>').join('')+'</div>';
 }
 const folderProgress=(folders,depth=1)=>(folders??[]).flatMap(folder=>[
  [folder.name,average(entries(folder)),depth],...folderProgress(folder.folders,depth+1)
 ]);
 function charts(){
  if(!zones.length)return '';
  return '<section class="panel"><h2>Avancement global</h2><p class="muted">Chaque tâche compte de la même façon dans la moyenne.</p>'+
   planningProgress([['Projet',average(zones.flatMap(entries))],...zones.map(zone=>[zoneLabel(zone),average(entries(zone))])])+'</section>'+
   '<div class="planning-zone-charts">'+zones.map(zone=>'<section class="panel"><h3>'+esc(zoneLabel(zone))+'</h3>'+
    planningProgress([['Total de la zone',average(entries(zone))],...folderProgress(zone.folders)])+'</section>').join('')+'</div>';
 }
 function gantt(){
  const selected=selectedFolder()??selectedZone();
  if(!selected)return '';
  const rows=ganttScope==='folder'?planningEntries(selected):projectRows();
  const owners=[...new Set(rows.map(({task})=>task.owner?.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  const owner=ganttOwner;
  const option=(value,label,active)=>'<option value="'+esc(value)+'"'+(active?' selected':'')+'>'+esc(label)+'</option>';
  return '<section class="panel"><div class="row between"><h2>Planning de Gantt</h2>'+button('add-milestone','Ajouter un jalon')+'</div><div class="form-grid">'+
   '<label class="field">Périmètre<select data-gantt-scope>'+option('project','Tout le projet',ganttScope==='project')+
    option('folder',selectedFolder()?'Dossier sélectionné et sous-dossiers':'Zone sélectionnée et sous-dossiers',ganttScope==='folder')+'</select></label>'+
   '<label class="field">Responsable<select data-gantt-owner>'+option('','Toutes les personnes',!owner)+
    owners.map(name=>option(name,name,name===owner)).join('')+
    (owner&&!owners.includes(owner)?option(owner,owner+' · aucune tâche ici',true):'')+'</select></label></div>'+
   planningGantt(owner?rows.filter(({task})=>task.owner?.trim()===owner):rows,today,projectRows())+'</section>';
 }
 function breakdown(zone){
  const rows=[zone,...(zone.folders??[])].map(row=>({...row,...zoneHours(row),tasks:entries(row)}));
  return '<div class="report-table"><table><thead><tr><th>Dossier</th><th>Avancement</th><th>Prévues</th><th>Réelles</th><th>Écart</th></tr></thead><tbody>'+
   rows.map(row=>{
    const variance=difference(row.budget,row.actual);
    return '<tr><th scope="row">'+esc(row.name)+'</th><td>'+pct(average(row.tasks))+'</td><td>'+hour(row.budget)+'</td><td>'+hour(row.actual)+
     '</td><td'+(variance>0?' class="planning-over"':'')+'>'+hour(variance)+'</td></tr>';
   }).join('')+'</tbody></table></div>';
 }
 function taskRows(folder){
  if(!folder.tasks?.length)return '<p>Aucune tâche dans ce sous-dossier.</p>';
  const all=projectRows();
  return '<div class="report-table"><table class="planning-tasks"><thead><tr><th>Tâche</th><th>Notes</th><th>Responsable</th><th>Date de début</th><th>Échéance</th><th>Après</th><th>Avancement</th><th>Actions</th></tr></thead><tbody>'+
   folder.tasks.map(task=>'<tr data-task="'+esc(task.id)+'"><td>'+field('name','<span class="planning-sr">Tâche</span>',task.name,'text','required')+(task.kind==='milestone'?'<small>Jalon</small>':'')+
    '</td><td><textarea aria-label="Notes" data-field="notes" rows="2">'+esc(task.notes)+'</textarea>'+
    '</td><td>'+field('owner','<span class="planning-sr">Responsable</span>',task.owner)+
    '</td><td>'+(task.kind==='milestone'?'—':field('start','<span class="planning-sr">Date de début</span>',task.start,'date',task.predecessor?'readonly':''))+
    '</td><td>'+field('due','<span class="planning-sr">Échéance</span>',task.due,'date')+
    '<small data-task-late class="planning-over"'+(task.due&&task.due<today&&task.progress<100?'':' hidden')+'>En retard</small>'+
    '</td><td>'+(task.kind==='milestone'?'—':'<select data-field="predecessor" aria-label="Prédécesseur de '+esc(task.name)+'"><option value="">Aucun lien</option>'+
     all.filter(row=>row.task.id!==task.id).map(row=>'<option value="'+esc(row.task.id)+'"'+(row.task.id===task.predecessor?' selected':'')+'>'+esc(row.path+' / '+row.task.name)+'</option>').join('')+'</select>')+
    '</td><td>'+field('progress','<span class="planning-sr">Avancement (%)</span>',task.progress,'number','min="0" max="100" step="1" required')+
    '</td><td>'+button('remove-task','Supprimer')+'</td></tr>').join('')+'</tbody></table></div>';
 }
 function folderLinks(zone,folders,level=1){
  return (folders??[]).map(child=>button('select-folder',child.name,'class="planning-folder" style="--planning-depth:'+Math.min(level,5)+'" data-zone="'+esc(zone.id)+'" data-folder="'+esc(child.id)+'"'+(folderId===child.id?' aria-current="true"':''))+
   folderLinks(zone,child.folders,level+1)).join('');
 }
 function render(){
  const zone=selectedZone(),folder=selectedFolder(),record=folder??zone;
  host.innerHTML='<div class="admin-dashboard task-planning"><section class="panel"><h2>Vue d’ensemble du projet</h2><div data-planning-summary>'+summary()+'</div></section>'+
   '<div class="planning-layout"><aside class="panel"><h2>Zones et sous-dossiers</h2><nav aria-label="Zones du projet">'+zones.map(item=>
    '<div class="planning-zone">'+button('select-zone',zoneLabel(item),'data-zone="'+esc(item.id)+'"'+(zoneId===item.id&&!folderId?' aria-current="true"':''))+
    revisionSlot(item.id)+folderLinks(item,item.folders)+
    '</div>').join('')+'</nav>'+button('add-zone','Nouvelle zone','class="primary"')+'</aside>'+
    '<section class="panel">'+(record?'<div class="row between"><h2>'+esc(folder?zoneLabel(zone)+' / '+folder.name:zoneLabel(zone))+'</h2>'+
     button(folder?'remove-folder':'remove-zone',folder?'Supprimer le sous-dossier':'Supprimer la zone')+'</div>'+
     '<div class="form-grid" data-folder-fields>'+(!folder?field('number','Numéro de zone',zone.number):'')+
     field('name',folder?'Nom du sous-dossier':'Nom de la zone',record.name,'text','required')+hours(record)+'</div>'+
     '<p class="muted">Le total additionne les heures saisies dans ce dossier et dans tous ses sous-dossiers.</p>'+
     '<div data-planning-breakdown>'+breakdown(record)+'</div>'+button('add-folder','Nouveau sous-dossier')+
     '<h3>Tâches du dossier</h3><div class="row">'+button('add-task','Nouvelle ligne de tâche','class="primary"')+
     button('add-workflow','Ajouter les tâches types')+'</div><p class="muted">Dans « Après », choisis une tâche précédente. La suivante démarre à la date de fin de la tâche précédente et garde sa durée.</p>'+taskRows(record):
     '<p>Crée une zone pour commencer le suivi.</p>')+'<p data-planning-status role="status">'+esc(notice)+'</p></section></div><div class="planning-charts" data-planning-charts>'+charts()+'</div><div data-planning-gantt>'+gantt()+'</div></div>';
  bindRecordRevisions(host,()=>zones,persist,render);
 }
 const newTask=name=>({id:uid(),name,owner:'',start:'',due:'',progress:0});
 host.onclick=event=>{
  const control=event.target.closest('[data-planning-action]');
  if(!control)return;
  const action=control.dataset.planningAction;
  const folder=selectedFolder()??selectedZone();
  if(action==='select-zone'||action==='select-folder'){
   zoneId=control.dataset.zone;folderId=control.dataset.folder??null;notice='';render();return;
  }
  if(action==='add-zone'){
   const id=uid();
   if(persist([...zones,{id,number:String(zones.length+1),name:'Nouvelle zone',budget:null,actual:null,folders:[],tasks:[]}])){
    zoneId=id;folderId=null;render();host.querySelector('[data-field=name]').select();
   }
   return;
  }
  if(action==='add-folder'){
   const id=uid(),name='Sous-dossier '+((folder.folders??[]).length+1);
   if(updateFolder(parent=>({...parent,folders:[...(parent.folders??[]),{id,name,budget:null,actual:null,tasks:[],folders:[]}]}))){
    folderId=id;render();host.querySelector('[data-field=name]').select();
   }
   return;
  }
  if(action==='add-milestone'){
   const milestone={...newTask('Nouveau jalon'),kind:'milestone'};
   if(updateFolder(item=>({...item,tasks:[...(item.tasks??[]),milestone]}))){
    render();
    host.querySelector('[data-task="'+CSS.escape(milestone.id)+'"] [data-field=due]')?.focus();
   }
   return;
  }
  if(action==='add-task'||action==='add-workflow'){
   const names=action==='add-task'?['Nouvelle tâche']:workflow.filter(name=>!(folder.tasks??[]).some(task=>task.name.toLowerCase()===name.toLowerCase()));
   if(!names.length)return;
   if(updateFolder(item=>({...item,tasks:[...(item.tasks??[]),...names.map(newTask)]}))){
    render();
    if(action==='add-task')host.querySelector('tbody tr:last-child [data-field=name]').select();
   }
   return;
  }
  if(action==='remove-task'){
   if(!confirm('Supprimer cette tâche ?'))return;
   const id=control.closest('[data-task]').dataset.task;
   if(updateFolder(item=>({...item,tasks:item.tasks.filter(task=>task.id!==id)})))render();
  }else if(action==='remove-folder'){
   if(confirm('Supprimer ce sous-dossier et ses tâches ?')&&updateZone(zone=>changeFolder(zone,folderId,()=>null))){
    folderId=null;render();
   }
  }else if(action==='remove-zone'){
   if(confirm('Supprimer cette zone, ses sous-dossiers et ses tâches ?')&&persist(zones.filter(zone=>zone.id!==zoneId))){
    zoneId=zones[0]?.id;folderId=null;render();
   }
  }
 };
 host.onchange=event=>{
  const input=event.target,key=input.dataset.field;
  if(input.matches('[data-gantt-scope],[data-gantt-owner]')){
   if(input.hasAttribute('data-gantt-scope'))ganttScope=input.value;else ganttOwner=input.value;
   host.querySelector('[data-planning-gantt]').innerHTML=gantt();
   host.querySelector(input.hasAttribute('data-gantt-scope')?'[data-gantt-scope]':'[data-gantt-owner]').focus();
   return;
  }
  if(!key)return;
  const status=host.querySelector('[data-planning-status]');
  const value=input.type==='number'?(input.value===''?null:input.valueAsNumber):input.value.trim();
  if(!input.validity.valid||(key==='name'&&!value)){
   status.textContent='Corrige le champ pour enregistrer la modification.';
   return;
  }
  const row=input.closest('[data-task]');
  const patch=record=>({...record,[key]:value});
  if(row){
   const saved=(selectedFolder()??selectedZone()).tasks.find(task=>task.id===row.dataset.task);
   const revised=patch(saved);
   if((key==='start'||key==='due')&&revised.start&&revised.due&&revised.start>revised.due){
    input.value=saved[key]??'';
    status.textContent='La date de début doit être antérieure ou égale à l’échéance.';
    return;
   }
   if(!updateFolder(folder=>({...folder,tasks:folder.tasks.map(task=>task.id===row.dataset.task?revised:task)}))){input.value=saved[key]??'';return;}
   const tasks=new Map((selectedFolder()??selectedZone()).tasks.map(task=>[task.id,task]));
   for(const line of host.querySelectorAll('[data-task]')){
    const task=tasks.get(line.dataset.task);
    const start=line.querySelector('[data-field=start]');
    if(start){start.value=task.start??'';start.readOnly=Boolean(task.predecessor);}
    line.querySelector('[data-field=due]').value=task.due??'';
    line.querySelector('[data-task-late]').hidden=!(task.due&&task.due<today&&task.progress<100);
   }
  }else{
   if(!(folderId?updateFolder(patch):updateZone(patch)))return;
   if(key==='name'||key==='number'){render();return;}
  }
  host.querySelector('[data-planning-breakdown]').innerHTML=breakdown(selectedFolder()??selectedZone());
  host.querySelector('[data-planning-summary]').innerHTML=summary();
  host.querySelector('[data-planning-charts]').innerHTML=charts();
  host.querySelector('[data-planning-gantt]').innerHTML=gantt();
  status.textContent=notice;
 };
 render();
}
