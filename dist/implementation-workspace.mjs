import {esc} from './facade-report.mjs';

export function mountImplementation(host,project,page,save){
 const transport=page==='transport';
 const noun=transport?'transport':'levage';
 const url='#'+page;
 let records=project.implementation?.[page]??[];
 const id=location.hash.split('/')[1];
 const selected=records.find(record=>encodeURIComponent(record.id)===id);
 const creating=id==='nouveau';
 const field=(key,label,value='')=>'<label class="field">'+label+'<input name="'+key+'" value="'+esc(value)+'"'+(key==='name'?' required':'')+'></label>';
 if(!selected&&!creating){
  host.innerHTML='<section class="panel"><div class="row between"><h2>'+ (transport?'Transports':'Levages')+' du projet</h2>'+
   '<button type="button" class="primary" data-implementation-new>Nouveau '+noun+'</button></div>'+
   (records.length?'<ul class="list">'+records.map(r=>'<li class="row between"><strong>'+esc([r.number,r.name].filter(Boolean).join(' · '))+
    '</strong><a href="'+url+'/'+encodeURIComponent(r.id)+'">Ouvrir</a></li>').join('')+'</ul>':
    '<p>Aucun '+noun+' enregistré.</p>')+'</section>';
  host.querySelector('[data-implementation-new]').onclick=()=>{location.hash=url+'/nouveau';};
  return;
 }
 const record=selected??{};
 const recordId=selected?.id??crypto.randomUUID();
 host.innerHTML='<section class="panel"><a href="'+url+'">'+(transport?'Tous les transports':'Tous les levages')+'</a>'+
  '<h2>Données générales</h2><form><div class="form-grid">'+
  field('number','Numéro',record.number)+field('name','Nom',record.name)+field('location','Chantier / emplacement',record.location)+
  '<label class="field">Commentaires<textarea name="notes">'+esc(record.notes)+'</textarea></label></div>'+
  '<p role="status"></p></form></section>';
 const form=host.querySelector('form');
 function persistForm(){
  const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
  const status=form.querySelector('[role=status]');
  if(!values.name){status.textContent='Renseigne le nom de la fiche.';return;}
  const next={...values,id:recordId};
  const updated=records.some(r=>r.id===recordId)?records.map(r=>r.id===next.id?next:r):[...records,next];
  if(!save(updated)){status.textContent='Impossible d’enregistrer la fiche.';return;}
  records=updated;
  status.textContent='Enregistrement automatique effectué.';
  if(creating&&!host.querySelector('iframe')){
   history.replaceState(history.state,'',url+'/'+encodeURIComponent(recordId));
   mountModule(recordId);
  }
 }
 form.onsubmit=event=>{event.preventDefault();persistForm();};
 form.oninput=persistForm;
 if(selected)mountModule(recordId);
 function mountModule(id){
  const params=new URLSearchParams({module:transport?'transport':'grue',project:project.id,record:id});
  host.insertAdjacentHTML('beforeend','<div class="atelier-embed implementation-embed"><iframe '+
   (transport?'id="sottas-transport-frame" scrolling="no" ':'')+'title="'+esc(noun)+'" src="./transport-levage/index.html?'+esc(params.toString())+
   (transport?'#transport':'#levage')+'"></iframe></div>');
 }
}
