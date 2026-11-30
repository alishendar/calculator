import {esc} from './facade-report.mjs';

const day=86400000;
const formatter=new Intl.DateTimeFormat('fr-CH',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?Date.parse(value):NaN;
export function planningEntries(folder,path=[]){
 const names=[...path,folder.name];
 return [...(folder.tasks??[]).map(task=>({task,path:names.join(' / ')})),
  ...(folder.folders??[]).flatMap(child=>planningEntries(child,names))];
}
export function schedulePlanning(zones){
 const tasks=new Map(zones.flatMap(zone=>planningEntries(zone)).map(({task})=>[task.id,task]));
 const resolved=new Map(),visiting=new Set();
 function resolve(id){
  if(resolved.has(id))return resolved.get(id);
  if(visiting.has(id))throw Error('Ce lien créerait une boucle entre les tâches.');
  const task=tasks.get(id);
  visiting.add(id);
  let next=task;
  if(task.predecessor){
   if(!tasks.has(task.predecessor))next={...task,predecessor:''};
   else{
    const previous=resolve(task.predecessor);
    const finish=date(previous.due),duration=date(task.due)-date(task.start);
    if(!Number.isFinite(finish))throw Error('Renseigne une échéance pour la tâche précédente.');
    if(!Number.isFinite(duration)||duration<0)throw Error('Renseigne le début et l’échéance de la tâche à lier.');
    const iso=value=>new Date(value).toISOString().slice(0,10);
    next={...task,start:iso(finish),due:iso(finish+duration)};
   }
  }
  visiting.delete(id);
  resolved.set(id,next);
  return next;
 }
 const map=folder=>({...folder,tasks:(folder.tasks??[]).map(task=>resolve(task.id)),folders:(folder.folders??[]).map(map)});
 return zones.map(map);
}
export function planningGantt(rows,today,allRows=rows){
 if(!rows.length)return '<p>Aucune tâche pour cette sélection.</p>';
 const names=new Map(allRows.map(({task})=>[task.id,task.name]));
 const schedule=rows.map(row=>({...row,from:date(row.task.kind==='milestone'?row.task.due:row.task.start),to:date(row.task.due)}));
 const dated=schedule.filter(row=>Number.isFinite(row.from)&&Number.isFinite(row.to)&&row.from<=row.to)
  .sort((a,b)=>a.from-b.from||a.to-b.to);
 const unknown=schedule.length-dated.length;
 const note=unknown?'<p class="muted">'+unknown+' tâche(s) sans période complète. Elles restent visibles dans le tableau des tâches.</p>':'';
 if(!dated.length)return note;
 const start=dated[0].from,end=Math.max(...dated.map(row=>row.to))+day;
 const span=end-start;
 const current=date(today);
 const position=value=>100*(value-start)/span;
 const ticks=[...new Set(Array.from({length:5},(_,i)=>start+Math.floor((span/day-1)*i/4)*day))];
 const marker=current>=start&&current<end?'<i class="planning-today" title="Aujourd’hui" style="left:'+position(current)+'%"></i>':'';
 return note+'<div class="planning-gantt-scroll" tabindex="0" aria-label="Chronologie du planning"><div class="planning-gantt">'+
 '<div class="planning-gantt-head">Tâche / responsable</div><div class="planning-gantt-axis">'+
 ticks.map(value=>'<span style="left:'+position(value)+'%">'+esc(formatter.format(value))+'</span>').join('')+'</div>'+
 dated.map(({task,path,from,to})=>{
  const progress=Math.min(100,Math.max(0,Number(task.progress)||0));
  const milestone=task.kind==='milestone';
  const label=milestone?formatter.format(to):formatter.format(from)+' au '+formatter.format(to)+' · '+progress+' %';
  const dependency=names.get(task.predecessor);
  return '<div class="planning-gantt-label"><strong>'+esc((milestone?'Jalon · ':'')+task.name)+'</strong><small>'+esc([path,task.owner,label,dependency?'Après '+dependency:''].filter(Boolean).join(' · '))+'</small></div>'+
   '<div class="planning-gantt-track">'+marker+(milestone?
   '<span class="planning-gantt-milestone'+(to<current&&progress<100?' late':'')+'" style="left:'+position(to+day/2)+'%" aria-hidden="true"></span>':
   '<span class="planning-gantt-bar'+(to<current&&progress<100?' late':'')+
   '" style="left:'+position(from)+'%;width:'+100*(to-from+day)/span+'%" aria-hidden="true"><i style="width:'+progress+'%"></i></span>')+'</div>';
 }).join('')+'</div></div><p class="muted">La partie foncée de chaque barre indique l’avancement saisi.</p>';
}
export function planningProgress(rows){
 return '<div class="planning-progress">'+rows.map(([label,value,depth=0])=>'<div class="planning-progress-row">'+
  '<span style="padding-inline-start:'+Math.min(depth,5)*12+'px">'+esc(label)+'</span>'+
  (value==null?'<span class="muted">Aucune tâche</span>':'<progress max="100" value="'+value+'" aria-label="'+esc(label)+'"></progress><strong>'+value+' %</strong>')+
  '</div>').join('')+'</div>';
}
