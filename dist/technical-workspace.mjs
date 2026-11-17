import {esc,table,printReport} from './facade-report.mjs';

const titles={'sous-constructions':'Sous-constructions',acroteres:'Acrotères'};
const fixings=['U contre U réglable','Oméga posé','Pose sur planche','Autre'];
const specs=[
 ['sheet','Tôle / matériau / nuance'],['sheetThickness','Épaisseur de la tôle (mm)','number'],
 ['spacing','Entraxe des sous-constructions (mm)','number'],['supportSection','Profilé de sous-construction / dimensions'],
 ['supportThickness','Épaisseur de la sous-construction (mm)','number'],['substrate','Support / substrat'],
 ['screws','Vis / référence / diamètre × longueur'],['screwSpacing','Entraxe des vis (mm)','number'],
 ['edgeDistances','Distances aux bords / dispositions particulières']
];
const options=(choices,current)=>choices.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>').join('');
const actionLabel=a=>[a.name,a.zone,a.context].filter(Boolean).join(' · ');
const elementLabel=e=>[e.name,e.elementName,e.kind].filter(Boolean).join(' · ');
const actionValue=a=>a.value==null||a.value===''?'—':String(a.value)+(a.unit?' '+a.unit:'');
const header=(value)=>'<h2>'+esc(value)+'</h2>';
const note=(value)=>value?.trim()?'<p style="white-space:pre-wrap">'+esc(value)+'</p>':'';
const id=()=>crypto.randomUUID();
const imageTypes=['image/png','image/jpeg','image/webp'];
const readImage=file=>new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>resolve(reader.result);
 reader.onerror=()=>reject(new Error('Impossible de lire cette image.'));
 reader.readAsDataURL(file);
});

function openStore(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('sottas-technical-studies',1);
  request.onupgradeneeded=()=>{
   request.result.createObjectStore('studies',{keyPath:'id'}).createIndex('scope',['projectId','kind']);
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
async function database(mode,operation){
 const db=await openStore();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('studies',mode);
   const request=operation(tx.objectStore('studies'));
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error??request.error);
  });
 }finally{db.close();}
}

function field(key,label,value,type='text'){
 const input=type==='textarea'?'<textarea rows="4" data-value="'+key+'">'+esc(value)+'</textarea>':
  '<input data-value="'+key+'" type="'+type+'" value="'+esc(value)+'"'+(type==='number'?' min="0" step="any"':'')+'>';
 return '<label class="field">'+esc(label)+input+'</label>';
}
function imageInput(file,key){
 return '<div class="technical-image"><label class="field">Image PNG, JPEG ou WebP<input type="file" accept="'+imageTypes.join(',')+'" data-image="'+key+'"></label>'+
  (file?'<figure><img data-preview="'+key+'" alt="'+esc(file.name)+'"><figcaption>'+esc(file.name)+'</figcaption></figure>'+
   '<button type="button" class="compact" data-clear-image="'+key+'">Retirer l’image</button>':'')+'</div>';
}
function referenceOptions(study,current){
 return options([['','Sans association'],...study.actions.map(a=>['action:'+a.id,'Action · '+actionLabel(a)]),
  ...study.cases.map(c=>['case:'+c.id,'Cas · '+(c.name||'Sans nom')+' ('+c.state+')'])],current);
}
function resultReference(study,value){
 if(value.startsWith('action:')){
  const a=study.actions.find(a=>a.id===value.slice(7));
  return a?'Action · '+actionLabel(a)+' · '+actionValue(a):'';
 }
 const c=study.cases.find(c=>'case:'+c.id===value);
 return c?'Cas · '+c.name+' ('+c.state+')':'';
}
async function figure(file,caption){
 if(!file)return '';
 return '<figure style="margin:8px 0 12px;break-inside:avoid"><img style="display:block;max-width:100%;max-height:150mm;object-fit:contain" src="'+
  esc(await readImage(file))+'" alt="'+esc(caption)+'"><figcaption>'+esc(caption)+'</figcaption></figure>';
}

async function printStudy(project,study){
 const acro=study.kind==='acroteres';
 const specifications=[
  ...specs.filter(([key])=>study[key]).map(([key,title])=>[title,study[key]]),
  ...(study.fixing?[['Type de sous-construction',study.fixing]]:[])
 ];
 const cases=study.cases.flatMap(c=>{
  const rows=study.actions.filter(a=>c.factors[a.id]!=null&&c.factors[a.id]!=='')
   .map(a=>{
    const value=a.value!=null&&a.value!==''?Number(a.value)*Number(c.factors[a.id]):NaN;
    return [actionLabel(a),c.factors[a.id],Number.isFinite(value)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:6}).format(value)+' '+(a.unit??''):'—'];
   });
  return ['<h3>'+esc(c.name)+' · '+esc(c.state)+'</h3>'+table(['Action','Coefficient','Valeur pondérée'],rows)+note(c.notes)];
 });
 const results=await Promise.all(study.results.map(async r=>'<h3>'+esc(r.title||'Résultat importé')+'</h3>'+
  note(resultReference(study,r.reference))+note(r.notes)+await figure(r.image,r.title||'Résultat importé')));
 const associated=(study.elements??[]).map(e=>elementLabel(project.elements.find(item=>item.id===e.id)??e));
 const out=header('Situation initiale')+note(study.location)+note(study.situation)+
  (associated.length?'<h3>Éléments associés</h3><ul>'+associated.map(label=>'<li>'+esc(label)+'</li>').join('')+'</ul>':'')+await figure(study.plan,'Plan ou capture de la situation initiale')+
  (study.actions.length?header('Actions retenues')+table(['Action','Valeur de référence','Provenance'],study.actions.map(a=>[actionLabel(a),actionValue(a),a.source])):'')+
  (cases.length?header('Cas de charge')+cases.join(''):'')+
  header('Paramètres et hypothèses de l’analyse')+note(study.parameters)+
  (acro?note(study.fixingNotes):'')+header('Résultats importés')+(results.join('')||'<p>Aucun résultat importé.</p>')+note(study.conclusion)+
  (acro?header('Consignes au dessin')+(specifications.length?table(['Prescription','Valeur'],specifications):'')+note(study.drawing):'');
 printReport(project,titles[study.kind]+' · '+study.name,out);
}

export async function mountTechnicalWorkspace(host,project,kind,availableActions){
 const title=titles[kind],acro=kind==='acroteres';
 const available=[...new Map(availableActions.map(a=>[a.id,a])).values()];
 let studies=await database('readonly',store=>store.index('scope').getAll([project.id,kind]));
 if(!host.isConnected)return;
 let draft=null,pane=0,busy=false;
 const tabs=['Situation initiale',...(acro?['Tôle et fixation']:[]),'Actions','Cas de charge','Analyse et résultats',...(acro?['Consignes au dessin']:[])];
 const getImage=key=>key==='plan'?draft.plan:draft.results.find(r=>r.id===key)?.image;
 const setImage=(key,value)=>{
  if(key==='plan')draft.plan=value;
  else{
   const result=draft.results.find(r=>r.id===key);
   if(result)result.image=value;
  }
 };
 function renderList(){
  draft=null;
  host.innerHTML='<section class="panel"><div class="row between"><h2>'+esc(title)+' du projet</h2><button class="primary" type="button" data-new-study>'+
   (acro?'Nouvel acrotère':'Nouvelle sous-construction')+'</button></div>'+
   (studies.length?'<ul class="list">'+[...studies].sort((a,b)=>a.name.localeCompare(b.name,'fr',{numeric:true})).map(record=>
    '<li class="row between"><div><strong>'+esc(record.name)+'</strong><span class="muted">'+esc(record.location??'')+'</span></div>'+
    '<button type="button" data-edit="'+esc(record.id)+'">Ouvrir</button></li>').join('')+'</ul>':'<p>Aucune fiche enregistrée pour ce projet.</p>')+'</section>';
 }
 function linkedElements(){
  const elements=[...new Map([...(draft.elements??[]),...project.elements].map(e=>[e.id,e])).values()];
  return '<fieldset><legend>Éléments associés</legend>'+(elements.length?'<div class="technical-actions">'+elements.map(e=>
   '<label><input type="checkbox" data-element-link="'+esc(e.id)+'" '+((draft.elements??[]).some(item=>item.id===e.id)?'checked':'')+
   '><span>'+esc(elementLabel(e))+'</span></label>').join('')+'</div>':'<p>Aucun élément enregistré dans la géométrie du projet.</p>')+'</fieldset>';
 }
 function actionPane(){
  const displayed=[...new Map([...available,...draft.actions].map(a=>[a.id,a])).values()];
  return header('Actions')+(displayed.length?'<div class="technical-actions">'+displayed.map(a=>
   '<label><input type="checkbox" data-action="'+esc(a.id)+'" '+(draft.actions.some(b=>b.id===a.id)?'checked':'')+
   '><span><strong>'+esc(actionLabel(a))+'</strong><small>'+esc([actionValue(a),a.source].filter(Boolean).join(' · '))+'</small></span></label>').join('')+'</div>':
   '<p>Aucune action disponible. Les actions du projet se définissent dans <a href="#actions">Actions SIA</a>.</p>');
 }
 function casesPane(){
  return header('Cas de charge')+draft.cases.map(c=>'<fieldset data-case="'+esc(c.id)+'"><legend>Cas de charge</legend><div class="form-grid">'+
   '<label class="field">Nom du cas<input data-case-key="name" value="'+esc(c.name)+'"></label>'+
   '<label class="field">État limite<select data-case-key="state">'+options([['ELU','ELU'],['ELS','ELS'],['Autre','Autre']],c.state)+'</select></label></div>'+
   '<div class="technical-factors">'+draft.actions.map(a=>'<label class="field">'+esc(actionLabel(a))+
    '<input type="number" step="any" data-factor="'+esc(a.id)+'" value="'+esc(c.factors[a.id])+'" placeholder="Exclue"></label>').join('')+'</div>'+
   '<label class="field">Hypothèses de la combinaison<textarea data-case-key="notes">'+esc(c.notes)+'</textarea></label>'+
   '<button type="button" class="compact" data-remove-case="'+esc(c.id)+'">Retirer le cas</button></fieldset>').join('')+
   '<button type="button" data-add-case>Ajouter un cas</button>';
 }
 function resultsPane(){
  return header('Analyse et résultats')+field('parameters','Paramètres de l’analyse, hypothèses, appuis et méthode',draft.parameters,'textarea')+
   draft.results.map(r=>'<fieldset data-result="'+esc(r.id)+'"><legend>Résultat importé</legend><div class="form-grid">'+
    '<label class="field">Titre / grandeur représentée<input data-result-key="title" value="'+esc(r.title)+'"></label>'+
    '<label class="field">Action ou cas correspondant<select data-result-key="reference">'+referenceOptions(draft,r.reference)+'</select></label></div>'+
    '<label class="field">Interprétation, unités ou remarques<textarea data-result-key="notes">'+esc(r.notes)+'</textarea></label>'+
    imageInput(r.image,r.id)+'<button type="button" class="compact" data-remove-result="'+esc(r.id)+'">Retirer le résultat</button></fieldset>').join('')+
   '<button type="button" data-add-result>Ajouter un résultat</button>'+field('conclusion','Conclusion',draft.conclusion,'textarea');
 }
 function renderEditor(){
  const content=[
   ()=>header('Situation initiale')+'<div class="form-grid">'+field('name','Référence / nom',draft.name)+field('location','Zone / repère sur plan',draft.location)+'</div>'+
    field('situation','Description de la situation initiale',draft.situation,'textarea')+(acro?'':linkedElements())+imageInput(draft.plan,'plan'),
   ...(acro?[()=>header('Tôle et fixation')+'<div class="form-grid">'+specs.map(([key,label,type])=>field(key,label,draft[key],type)).join('')+
    '<label class="field">Type de sous-construction<select data-value="fixing">'+options([['','Choisir'],...fixings.map(v=>[v,v])],draft.fixing)+'</select></label></div>'+
    field('fixingNotes','Méthode de fixation / montage',draft.fixingNotes,'textarea')]:[]),
   actionPane,casesPane,resultsPane,
   ...(acro?[()=>header('Consignes au dessin')+field('drawing','Dispositions à transmettre au dessinateur',draft.drawing,'textarea')]:[])
  ];
  host.innerHTML='<div class="technical-workspace"><nav aria-label="Étapes de la fiche">'+tabs.map((name,i)=>
   '<button type="button" data-pane="'+i+'"'+(i===pane?' aria-current="step"':'')+'>'+name+'</button>').join('')+'</nav>'+
   '<section class="panel"><div class="row between"><button type="button" data-back>Retour à la liste</button><strong>'+esc(draft.name||'Nouvelle fiche')+'</strong>'+
   '<div class="row"><button type="button" class="primary" data-save>Enregistrer</button><button type="button" data-print>Imprimer le rapport</button></div></div>'+
   '<p role="status"></p>'+content[pane]()+'</section></div>';
  for(const img of host.querySelectorAll('[data-preview]')){
   readImage(getImage(img.dataset.preview)).then(url=>{if(img.isConnected)img.src=url;}).catch(()=>{});
  }
 }
 function message(text){const status=host.querySelector('[role=status]');if(status)status.textContent=text;}
 function check(){
  if(!draft.name?.trim())throw Error('Renseigne la référence dans Situation initiale.');
  if(specs.some(([key,,type])=>type==='number'&&draft[key]!==''&&draft[key]!=null&&!(Number(draft[key])>0)))
   throw Error('Les épaisseurs et entraxes renseignés doivent être positifs.');
  if(draft.cases.some(c=>!c.name.trim()))throw Error('Donne un nom à chaque cas de charge.');
  if(draft.cases.some(c=>Object.values(c.factors).some(v=>v!==''&&!Number.isFinite(Number(v)))))throw Error('Vérifie les coefficients des cas.');
 }
 async function save(print){
  if(busy)return;
  busy=true;
  try{
   check();
   const record=structuredClone(draft);
   record.name=record.name.trim();
   await database('readwrite',store=>store.put(record));
   studies=[...studies.filter(s=>s.id!==record.id),record];
   message('Fiche enregistrée.');
   if(print)await printStudy(project,record);
  }catch(error){message(error.message||'Enregistrement impossible dans ce navigateur.');}
  finally{busy=false;}
 }
 host.oninput=event=>{
  const {target}=event,d=target.dataset;
  if(d.value)draft[d.value]=target.value;
  else if(d.caseKey||d.factor){
   const c=draft.cases.find(c=>c.id===target.closest('[data-case]').dataset.case);
   if(d.caseKey)c[d.caseKey]=target.value;
   else c.factors[d.factor]=target.value;
  }else if(d.resultKey){
   const result=draft.results.find(r=>r.id===target.closest('[data-result]').dataset.result);
   result[d.resultKey]=target.value;
  }
 };
 host.onchange=async event=>{
  const {target}=event,d=target.dataset;
  if(d.action){
   if(target.checked){
    const item=available.find(a=>a.id===d.action);
    if(!item)return;
    const {id,name,value,unit,zone,context,source}=item;
    draft.actions.push({id,name,value,unit,zone,context,source});
   }else{
    const linked=draft.results.some(r=>r.reference==='action:'+d.action)||draft.cases.some(c=>c.factors[d.action]!=null&&c.factors[d.action]!=='');
    if(linked){target.checked=true;message('Retire d’abord cette action des cas et des résultats qui la référencent.');return;}
    draft.actions=draft.actions.filter(a=>a.id!==d.action);
    for(const c of draft.cases)delete c.factors[d.action];
   }
  }
  if(d.elementLink){
   draft.elements=(draft.elements??[]).filter(e=>e.id!==d.elementLink);
   const element=project.elements.find(e=>e.id===d.elementLink);
   if(target.checked&&element){
    const {id,name,elementName,kind}=element;
    draft.elements.push({id,name,elementName,kind});
   }
  }
  const file=target.files?.[0];
  if(!d.image||!file)return;
  const editing=draft;
  busy=true;
  try{
   if(!imageTypes.includes(file.type))throw Error('Choisis une image PNG, JPEG ou WebP.');
   const image=await createImageBitmap(file);
   image.close();
   if(!host.isConnected||editing!==draft)return;
   setImage(d.image,file);
   renderEditor();
  }catch(error){message(error.message||'Impossible d’ouvrir l’image.');}
  finally{busy=false;}
 };
 host.onclick=event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  const d=button.dataset;
  if(d.newStudy!=null||d.edit){
   const old=studies.find(s=>s.id===d.edit);
   draft=old?structuredClone(old):{id:id(),name:'',kind,projectId:project.id,actions:[],cases:[],results:[]};
   pane=0;renderEditor();return;
  }
  if(d.back!=null){renderList();return;}
  if(d.save!=null||d.print!=null){save(d.print!=null);return;}
  if(d.pane!=null)pane=Number(d.pane);
  else if(d.clearImage)setImage(d.clearImage,null);
  else if(d.addCase!=null)draft.cases.push({id:id(),name:'Cas '+(draft.cases.length+1),state:'ELU',factors:{},notes:''});
  else if(d.removeCase){
   if(draft.results.some(r=>r.reference==='case:'+d.removeCase)){message('Retire d’abord l’association à ce cas dans les résultats.');return;}
   draft.cases=draft.cases.filter(c=>c.id!==d.removeCase);
  }
  else if(d.addResult!=null)draft.results.push({id:id(),title:'',notes:'',reference:'',image:null});
  else if(d.removeResult)draft.results=draft.results.filter(r=>r.id!==d.removeResult);
  else return;
  renderEditor();
 };
 renderList();
}
