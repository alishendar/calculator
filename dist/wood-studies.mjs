import {bindCalculationVersions} from './calculation-versions.mjs';
import {esc} from './facade-report.mjs';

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
 if(active){
  const query=new URLSearchParams({embedded:'1',project:project.id,study:active.id});
  const hash=modules.some(([id])=>id===active.module)?active.module:modules[0][0];
  host.innerHTML='<section class="panel atelier-record"><div class="row between"><a href="#atelier-bois">Toutes les analyses bois</a>'+
   '<strong>'+esc(active.name)+'</strong></div></section><div class="atelier-embed"><iframe id="wood-workspace-frame" title="Atelier Bois · '+
   esc(active.name)+'" src="./atelier-bois/index.html?'+esc(query.toString())+'#'+hash+'"></iframe></div>';
  return;
 }
 let canImport=false;
 try{canImport=legacyKeys.some(key=>localStorage.getItem(key)!=null);}catch{}
 host.innerHTML='<section class="panel atelier-record"><div class="row between"><h2>Analyses bois du projet</h2><button type="button" class="primary" data-show-wood-new>Nouvelle analyse</button></div>'+
  (studies.length?'<ul class="list">'+studies.map(study=>'<li class="row between"><span><strong>'+esc(study.name)+'</strong> · '+esc(label(study))+
   '</span><div class="row"><a class="button" href="'+link(study)+'">Ouvrir</a><div data-wood-version="'+esc(study.id)+'"></div></div></li>').join('')+'</ul>':'<p>Aucune analyse bois enregistrée.</p>')+
  '<form data-wood-new hidden><div class="form-grid"><label class="field">Nom de l’analyse<input name="name" required></label>'+
  '<label class="field">Module à ouvrir<select name="module">'+modules.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select></label></div>'+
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
 form.onsubmit=event=>{
  event.preventDefault();
  const fields=new FormData(form);
  const output=form.querySelector('[role=status]');
  const study={id:uid(),name:fields.get('name').trim(),module:fields.get('module')};
  if(!study.name)return void(output.textContent='Saisir un nom pour l’analyse.');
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
   location.hash=link(study);
  }catch{
   for(const key of copied)try{localStorage.removeItem(key);}catch{}
   output.textContent='Impossible d’enregistrer cette analyse. Vérifier l’espace de stockage du navigateur.';
  }
 };
}
