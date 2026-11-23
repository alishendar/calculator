import {esc} from './facade-report.mjs';

const steps=[['general','Informations générales'],['situation','Situation']];

export function mountGuardrail(host,project,compassField){
 const key='sottas-garde-corps:'+(project?.id??'local');
 let general={};
 try{general=JSON.parse(localStorage.getItem(key+':general'))??{};}catch{}
 const write=()=>localStorage.setItem(key+':general',JSON.stringify(general));
 host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="#accueil">Garde-corps<span>SOTTAS Statique</span></a>'+
  '<nav aria-label="Étapes du garde-corps">'+steps.map(([id,label])=>'<button type="button" data-guardrail-step="'+id+'">'+label+'</button>').join('')+
  '</nav></aside><div class="facade-content"><section class="panel" data-guardrail-panel></section>'+
  '<div class="atelier-embed" data-guardrail-atelier hidden><iframe title="Calcul du garde-corps" src="./garde-corps/?'+
  esc(new URLSearchParams({embedded:'1',storage:key}))+'" style="width:100%;height:80vh;min-height:650px;border:0"></iframe></div></div></div>';
 const panel=host.querySelector('[data-guardrail-panel]'), atelier=host.querySelector('[data-guardrail-atelier]'),frame=atelier.querySelector('iframe');
 const calculator=()=>frame.contentWindow?.SottasGuardrail;
 let active='general';
 const field=(name,label,type='text')=>'<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(general[name]??'')+'"></label>';
 function show(step){
  active=step;
  for(const button of host.querySelectorAll('[data-guardrail-step]')){
   if(button.dataset.guardrailStep===step)button.setAttribute('aria-current','step');
   else button.removeAttribute('aria-current');
  }
  const embedded=step==='situation';
  panel.hidden=embedded;
  atelier.hidden=!embedded;
  if(embedded){calculator()?.select('situation');return;}
  if(step==='general')panel.innerHTML='<h2>Informations générales</h2>'+
   (project?'<p>Affaire '+esc([project.number,project.name].filter(Boolean).join(' · '))+'</p>':'')+
   '<form data-guardrail-general><div class="form-grid">'+field('number','Numéro de l’étude')+field('name','Nom de l’étude')+
   field('facade','Façade / niveau')+field('date','Date de l’étude','date')+compassField(general.orientation??'')+
   '<label class="field wide">Commentaires<textarea name="notes">'+esc(general.notes)+'</textarea></label></div><p role="status"></p></form>';
 }
 frame.addEventListener('load',()=>{if(active!=='general')show(active);});
 host.onsubmit=event=>{if(event.target.matches('[data-guardrail-general]'))event.preventDefault();};
 host.oninput=event=>{
  const form=event.target.closest('[data-guardrail-general]');
  if(!form)return;
  const data=new FormData(form);
  Object.assign(general,Object.fromEntries(data),{orientation:data.getAll('orientation').join(', '),review:''});
  try{write();form.querySelector('[role=status]').textContent='Enregistré automatiquement.';}
  catch{form.querySelector('[role=status]').textContent='Enregistrement impossible.';}
 };
 host.onclick=event=>{
  const button=event.target.closest('[data-guardrail-step]');
  if(button)show(button.dataset.guardrailStep);
 };
 show(active);
}
