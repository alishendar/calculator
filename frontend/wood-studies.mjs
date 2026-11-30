import {mountToolNotes,toolNotesMarkup,studyNoteTitle} from './personal-notes.mjs';
import {mountAnnexes,addAnnexFiles,annexMarkup} from './plan-annexes.mjs';
import {mountWorkshop} from './workshop-dom.mjs';
import {bindCalculationVersions} from './calculation-versions.mjs';
import {esc,reportSection,cloneReportContent} from './facade-report.mjs';

const modules=[
 ['poutres','Poutres'],['plateaux','Plateaux'],['assemblages','Assemblages'],
 ['stabilite','Stabilité'],['reduction','Réduction en bout'],['outils','Outils et références']
];
const legacyKeys=['beam','plateau','joint','stabilityForm','reductionForm','sectionTool'].map(key=>'sottas-wood-v1-'+key)
 .concat('sottas-wood-beam-supports','sottas-wood-beam-loads-v1');

export function mountWoodStudies(host,project,save,uid){
 const studies=project.woodStudies??[];
 const active=studies.find(study=>encodeURIComponent(study.id)===location.hash.split('/')[1]);
 const label=study=>modules.find(([id])=>id===study.module)?.[1]??modules[0][1];
 const link=study=>'#atelier-bois/'+encodeURIComponent(study.id);
 const fields=study=>[['number','Numéro'],['name','Nom de l’analyse'],['zone','Zone'],['situation','Situation'],['description','Description']].map(([key,title])=>
  '<label class="field">'+title+(key==='situation'||key==='description'?'<textarea name="'+key+'">'+esc(study[key]??'')+'</textarea>':'<input name="'+key+'" value="'+esc(study[key]??'')+'" '+(key==='name'?'required':'')+'>')+'</label>').join('');
 if(active){
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><strong>'+esc(active.name)+'</strong><nav>'+
   [['info','Informations générales'],...modules,['notes','Notes'],['annexes','Plans et annexes']].map(([key,title])=>'<button data-wood-tab="'+key+'">'+title+'</button>').join('')+'</nav></aside>'+
   '<div class="facade-content"><section class="panel" data-info><h2>Informations générales</h2><form><div class="form-grid">'+fields(active)+'</div><button>Enregistrer</button><span role="status"></span></form></section>'+
   '<section class="panel" data-calc></section><section class="panel" data-wood-notes hidden></section><section class="panel" data-annexes hidden></section></div></div>';
  const info=host.querySelector('[data-info]'),calc=host.querySelector('[data-calc]'),annex=host.querySelector('[data-annexes]');
  const notePanel=host.querySelector('[data-wood-notes]');
  let selected=active.module||'poutres',selectModule,notesMounted=false;
  function select(key){
   selected=key;info.hidden=key!=='info';annex.hidden=key!=='annexes';notePanel.hidden=key!=='notes';calc.hidden=!info.hidden||!annex.hidden||!notePanel.hidden;
   if(!notePanel.hidden&&!notesMounted){notesMounted=true;notePanel.innerHTML='<h2>Notes</h2><div data-tool-notes></div>';mountToolNotes(notePanel.querySelector('[data-tool-notes]'),project,active.id,'Atelier bois',studyNoteTitle(active.number,active.name),{annexKey:'bois:'+active.id});}
   for(const btn of host.querySelectorAll('[data-wood-tab]'))btn.setAttribute('aria-current',btn.dataset.woodTab===key?'step':'false');
   if(!calc.hidden)selectModule?.(key);
  }
  host.querySelector('nav').onclick=e=>{if(e.target.dataset.woodTab)select(e.target.dataset.woodTab);};
  info.querySelector('form').onsubmit=e=>{
   e.preventDefault();
   const changes=Object.fromEntries(new FormData(e.target));
   if(!changes.name.trim())return;
   if(save(studies.map(item=>item.id===active.id?{...item,...changes}:item))){
    host.querySelector('aside strong').textContent=changes.name;
    info.querySelector('[role=status]').textContent='Fiche enregistrée.';
   }
  };
  mountAnnexes(annex,project.id,'bois:'+active.id,{paste:true}).catch(error=>{annex.textContent=error.message;});
  select(selected);
  (async()=>{
   const [{mountWoodCalculator},view,{installWorkflow}]=await Promise.all([import('./atelier-bois/workspace.mjs'),mountWorkshop(calc,'atelier-bois','style.css'),import('./report-workflow.mjs')]);
   if(!host.isConnected)return;
   const help=view.getElementById('toggleHelp');
   view.body.prepend(help);
   view.querySelectorAll('header,.hero,nav,footer').forEach(el=>el.remove());
   const style=document.createElement('style');
   style.textContent='.wood-workspace{display:block!important;max-width:none!important;padding:0!important}#toggleHelp{float:right}';
   view.body.append(style);
   const printStyle=document.createElement('style');printStyle.textContent='@media print{body:has(#wood-studies)>header,body:has(#wood-studies)>aside,body:has(#wood-studies)>footer,body:has(#wood-studies) .ventile-heading,#wood-studies .facade-sidebar{display:none!important}#wood-studies .facade-workspace{display:block!important}}';host.append(printStyle);
   const lifetime=new AbortController(),observer=new MutationObserver(()=>{
    if(!host.isConnected){lifetime.abort();observer.disconnect();}
   });
   observer.observe(document.body,{subtree:true,childList:true});
   async function reportContext(){
    const [notes,annexes]=await Promise.all([
     toolNotesMarkup(project,active.id,'Atelier bois',studyNoteTitle(info.querySelector('[name=number]').value,host.querySelector('aside strong').textContent),{annexKey:'bois:'+active.id}),
     annexMarkup(project.id,'bois:'+active.id)
    ]);
    return {project,notes,annexes,general:reportSection('Informations générales',cloneReportContent(info,{omit:null}))};
   }
   selectModule=mountWoodCalculator(view,{search:'?'+new URLSearchParams({project:project.id,study:active.id}),hash:'#'+active.module},lifetime.signal,reportContext);
   const dispose=installWorkflow(view.body);lifetime.signal.addEventListener('abort',()=>dispose?.(),{once:true});
   select(selected);
  })().catch(error=>{calc.textContent='Impossible de charger les calculs bois. '+error.message;});
  return;
 }
 let canImport=false;
 try{canImport=legacyKeys.some(key=>localStorage.getItem(key)!=null);}catch{}
 host.innerHTML='<section class="panel atelier-record"><div class="row between"><h2>Analyses bois du projet</h2><button type="button" class="primary" data-show-wood-new>Nouvelle analyse</button></div>'+
  (studies.length?'<ul class="list">'+studies.map(study=>'<li class="row between"><span><strong>'+esc([study.number,study.name,study.zone].filter(Boolean).join(' · '))+'</strong> · '+esc(label(study))+
   '</span><div class="row"><a class="button" href="'+link(study)+'">Ouvrir</a><div data-wood-version="'+esc(study.id)+'"></div></div></li>').join('')+'</ul>':'<p>Aucune analyse bois enregistrée.</p>')+
  '<form data-wood-new hidden><div class="form-grid">'+fields({})+''+
  '<label class="field">Module à ouvrir<select name="module">'+modules.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select></label></div>'+
  '<label class="field">Images et PDF<input type="file" name="annexes" multiple accept="application/pdf,image/png,image/jpeg,image/webp"></label>'+
  (canImport?'<label class="row"><input type="checkbox" name="importDraft"> Reprendre les dernières saisies locales de l’ancien Atelier Bois</label>':'')+
  '<button class="primary">Créer l’analyse</button><p role="status"></p></form></section>';
 const names=['beam','plateau','joint','stabilityForm','reductionForm','sectionTool'];
 for(const container of host.querySelectorAll('[data-wood-version]')){
  const item=studies.find(study=>study.id===container.dataset.woodVersion);
  const name=names[modules.findIndex(([id])=>id===item.module)]??names[0];
  const prefix='sottas-wood-v1-'+name,suffix=':'+encodeURIComponent(project.id)+':'+encodeURIComponent(item.id);
  const key=prefix+suffix,versionKey=prefix+':versions'+suffix;
  const snapshot={
   data:JSON.parse(localStorage.getItem(key)??'{}'),
   calculationVersion:JSON.parse(localStorage.getItem(versionKey)??'null')
  };
  bindCalculationVersions(host,{container,read:()=>snapshot,refresh:()=>mountWoodStudies(host,project,save,uid),write:next=>{
   const previous=localStorage.getItem(key);
   localStorage.setItem(key,JSON.stringify(next.data));
   try{localStorage.setItem(versionKey,JSON.stringify(next.calculationVersion));}
   catch(error){if(previous==null)localStorage.removeItem(key);else localStorage.setItem(key,previous);throw error;}
  }});
 }
 const form=host.querySelector('[data-wood-new]');
 host.querySelector('[data-show-wood-new]').onclick=()=>{form.hidden=false;form.elements.name.focus();};
 form.onsubmit=async event=>{
  event.preventDefault();
  const fields=new FormData(form);
  const output=form.querySelector('[role=status]');
  const study={...Object.fromEntries(['number','zone','situation','description'].map(key=>[key,fields.get(key)])),id:uid(),name:fields.get('name').trim(),module:fields.get('module')};
  if(!study.name)return void(output.textContent='Saisir un nom pour l’analyse.');
  const submit=form.querySelector('button.primary');if(submit.disabled)return;submit.disabled=true;
  const copied=[];
  try{
   if(fields.has('importDraft')){
    const suffix=':'+encodeURIComponent(project.id)+':'+encodeURIComponent(study.id);
    for(const key of legacyKeys){
     const value=localStorage.getItem(key);
     if(value!=null){localStorage.setItem(key+suffix,value);copied.push(key+suffix);}
    }
   }
   if(!save([...studies,study]))throw Error();
   try{if(form.elements.annexes.files.length)await addAnnexFiles(project.id,'bois:'+study.id,form.elements.annexes.files);}
   catch(error){form.hidden=true;const message=document.createElement('p');message.textContent='Analyse créée. '+error.message+' Ajoute les pièces depuis la rubrique Images et PDF.';const open=document.createElement('a');open.href=link(study);open.textContent='Ouvrir l’analyse';host.append(message,open);return;}
   location.hash=link(study);
  }catch{
   for(const key of copied)try{localStorage.removeItem(key);}catch{}
   submit.disabled=false;output.textContent='Impossible d’enregistrer cette analyse. Vérifier l’espace de stockage du navigateur.';
  }
 };
}
