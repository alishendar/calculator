import {esc} from './facade-report.mjs';

const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'});
const dateFormat=new Intl.DateTimeFormat('fr-CH',{dateStyle:'short',timeZone:'UTC'});
function planningTasks(folder){
 return [...(folder.tasks??[]),...(folder.folders??[]).flatMap(planningTasks)];
}
export function taskReminders(projects,now=new Date()){
 const today=dayFormat.format(now),tomorrow=dayFormat.format(new Date(+now+86400000));
 const overdue=[],soon=[];
 for(const project of projects){
  const tasks=[
   ...(project.administration?.taches??[]).filter(task=>!task.done).map(task=>({...task,route:'#taches/'+encodeURIComponent(task.id)})),
   ...(project.taskPlanning??[]).flatMap(planningTasks).filter(task=>Number(task.progress??0)<100)
    .map(task=>({...task,title:task.name,route:'#pilotage-taches'}))
  ];
  for(const task of tasks){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(task.due??'')||!Number.isFinite(Date.parse(task.due)))continue;
   const group=task.due<today?overdue:task.due<=tomorrow?soon:null;
   group?.push({...task,projectId:project.id,projectName:project.name});
  }
 }
 const order=(a,b)=>a.due.localeCompare(b.due);
 return {overdue:overdue.sort(order),soon:soon.sort(order)};
}
export function mountTaskReminders(host,projects,open){
 const titles={overdue:'Tâches en retard',soon:'Échéances dans les 24 h'};
 const dialog=document.createElement('dialog');
 dialog.className='task-reminder-dialog';
 dialog.setAttribute('aria-labelledby','task-reminder-title');
 document.body.append(dialog);
 const bell='<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zm5 3h4"/></svg>';
 host.innerHTML=Object.entries(titles).map(([id,title])=>'<button type="button" data-reminder="'+id+'" aria-haspopup="dialog" title="'+title+'">'+bell+
  (id==='overdue'?'En retard':'Dans les 24 h')+' <strong>0</strong></button>').join('');
 let active=null;
 function refresh(){
  const groups=taskReminders(projects());
  for(const [id,tasks] of Object.entries(groups))host.querySelector('[data-reminder='+id+'] strong').textContent=tasks.length;
  if(!dialog.open||!active)return;
  const tasks=groups[active];
  const title=dialog.querySelector('#task-reminder-title');
  const list=dialog.querySelector('[data-reminder-list]');
  title.textContent=titles[active];
  list.innerHTML=tasks.length?'<ul>'+tasks.map((task,index)=>'<li><button type="button" data-task-index="'+index+'">'+esc(task.title)+'</button>'+
   '<small>'+esc([task.projectName,task.owner,dateFormat.format(new Date(task.due))].filter(Boolean).join(' · '))+'</small></li>').join('')+'</ul>':
   '<p>Aucune tâche à signaler.</p>';
  list.onclick=event=>{
   const button=event.target.closest('[data-task-index]');
   if(!button)return;
   const task=tasks[Number(button.dataset.taskIndex)];
   dialog.close();open(task.projectId,task.route);
  };
 }
 host.onclick=event=>{
  const button=event.target.closest('[data-reminder]');
  if(!button)return;
  active=button.dataset.reminder;
  dialog.innerHTML='<h2 id="task-reminder-title"></h2><div data-reminder-list></div><form method="dialog"><button>Fermer</button></form>';
  dialog.showModal();refresh();
 };
 refresh();
 setInterval(refresh,60000);
 window.addEventListener('focus',refresh);
 window.addEventListener('sottas-tasks-changed',refresh);
 return refresh;
}
