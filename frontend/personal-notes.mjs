import {cleanNoteHtml,noteTextStyles} from './note-content.mjs';
import {bindSketch,createSketch,printCroppedSketch,printSketch,sketchEditor} from './note-sketch.mjs';
import {esc,printReportDocument} from './facade-report.mjs';

function database(scoped=false){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(scoped?'sottas-calculation-notes':'sottas-personal-notes',1);
  req.onupgradeneeded=()=>{
   const store=req.result.createObjectStore('notes',{keyPath:'id'});
   if(scoped)store.createIndex('scope','scope');
  };
  req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};req.onerror=()=>reject(req.error);
 });
}
function transaction(db,mode,run){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('notes',mode),req=run(tx.objectStore('notes'));
  tx.oncomplete=()=>resolve(req?.result);tx.onabort=()=>reject(tx.error??req?.error);
 });
}
const newPage=()=>createSketch('a4');
function upgradeNote(note){
 const blocks=[];
 for(const block of note.blocks??[]){
  if(block.type==='sketch'){blocks.push({...block,paper:'a4'});continue;}
  const html=cleanNoteHtml(block.html||'');
  const probe=document.createElement('template');probe.innerHTML=html;
  if(probe.content.textContent.trim()||probe.content.querySelector('table,input')){
   blocks.push({...newPage(),labels:[{x:34,y:34,width:832,html}]});
  }
 }
 return {...note,blocks:blocks.length?blocks:[newPage()]};
}
const btn=(id,label)=>'<button type="button" data-act="'+id+'">'+label+'</button>';
const noteScope=(project,id)=>JSON.stringify([project,id]);
export const studyNoteTitle=(number,name)=>[number,name].map(value=>String(value??'').trim()).filter(Boolean).join(' · ');
const toolBook='tool-notes';
const toolBookName='Notes des outils';
const toolSection=note=>note.source.tool==='Façades ventilées'?'Façade ventilée':note.source.tool;
const toolFolder=name=>'tool:'+name;
const noteName=note=>note.readOnly?(note.source.study||note.theme||note.source.tool):(note.theme||'Sans thème');
const noteId=()=>crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-');
async function readNotebook(scope){
 const db=await database(Boolean(scope));
 try{return await transaction(db,'readonly',store=>scope?store.index('scope').getAll(scope):store.getAll());}
 finally{db.close();}
}
async function readPublishedNotes(){
 const db=await database(true);
 try{
  const records=await transaction(db,'readonly',store=>store.getAll());
  let projects=[];
  try{projects=JSON.parse(localStorage.getItem('sottas-statique-v1'))?.projects??[];}catch{}
  return records.filter(record=>record.shareInPersonal===true&&record.source&&record.kind!=='folder')
   .map(record=>{
    const [projectId,key]=JSON.parse(record.scope);
    const project=projects.find(item=>item.id===projectId);
    const source={...record.source,project:project?.name??record.source.project};
    if(toolSection(record)==='Façade ventilée'&&project){
     let id=key;
     if(key.startsWith('["notes",'))id=JSON.parse(key)[2];
     const zone=project.elements?.find(item=>item.id===id);
     if(zone)source.study=studyNoteTitle(zone.name,zone.elementName);
    }
    return upgradeNote({...record,source,readOnly:true});
   });
 }finally{db.close();}
}
async function writeNote(note){
 const db=await database(Boolean(note.scope));
 try{await transaction(db,'readwrite',store=>store.put(note));}
 finally{db.close();}
}
export async function copyNotes(project,from,to){
 const records=await readNotebook(noteScope(project,from));
 if(!records.length)return;
 const db=await database(true),folderIDs=new Map(records.filter(r=>r.kind==='folder').map(folder=>[folder.id,noteId()]));
 try{await transaction(db,'readwrite',store=>{
  for(const record of records)store.add({...record,id:folderIDs.get(record.id)??noteId(),
   folder:folderIDs.get(record.folder)??'',parent:folderIDs.get(record.parent)??'',scope:noteScope(project,to)});
 });}finally{db.close();}
}
const noteContents=note=>note.blocks.map((page,i)=>'<section class="note-print-sheet">'+printSketch(page,i)+'</section>').join('');
function noteDate(){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
}
function loadToolNote(project,studyId,tool,study,{annexKey=studyId,legacyKey,legacyText}={}){
 const scope=noteScope(project.id,JSON.stringify(['notes',tool,studyId]));
 const id='study-note:'+scope;
 const legacyId='legacy:'+scope;
 const source={tool,project:project.name||project.number||'',study};
 const scopes=[...new Set([scope,...[annexKey,legacyKey].filter(key=>key!=null).map(key=>noteScope(project.id,key))])];
 return database(true).then(async db=>{
  let note;
  try{
   await transaction(db,'readwrite',store=>{
    const records=[];
    let pending=scopes.length;
    for(const from of scopes){
     const request=store.index('scope').getAll(from);
     request.onsuccess=()=>{
      records.push(...request.result.filter(item=>item.kind!=='folder'));
      if(--pending)return;
      const current=records.find(item=>item.id===id);
      const previous=records.filter(item=>item.id!==id).sort((a,b)=>(a.changed??0)-(b.changed??0));
      const first=current??previous[0];
      const blocks=[...(current?[current]:[]),...previous].flatMap(item=>upgradeNote(item).blocks);
      const imported=current?.importedLegacyText||previous.some(item=>item.id===legacyId);
      const migrateText=Boolean(legacyText?.trim()&&!imported);
      if(migrateText)blocks.push({...newPage(),labels:[{x:34,y:34,width:832,html:esc(legacyText).replace(/\r?\n/g,'<br>')}]});
      note={id,scope,source,theme:first?.theme??'',date:first?.date||noteDate(),
       changed:first?.changed??Date.now(),blocks:blocks.length?blocks:[newPage()],
       shareInPersonal:records.some(item=>item.shareInPersonal===true),importedLegacyText:Boolean(imported||migrateText)};
      if(previous.length||migrateText||(current&&JSON.stringify(current.source)!==JSON.stringify(source))){
       store.put(note);
       for(const item of previous)store.delete(item.id);
      }
     };
    }
   });
  }finally{db.close();}
  return note;
 });
}
export async function toolNotesMarkup(project,studyId,tool,study='',options={}){
 if(!project?.id)return '';
 const note=await loadToolNote(project,studyId,tool,study,options);
 const sketches=note.blocks.map((page,i)=>printCroppedSketch(page,'rapport-note-'+i)).filter(Boolean);
 if(!sketches.length)return '';
 return '<style>.report-note-sketch{display:block;break-inside:avoid;margin:0 0 3mm}.report-note-sketch svg{display:block;max-height:235mm}</style>'+
  '<section><div class="report-note-sketch"><h2>Notes</h2>'+(note.theme?'<p>'+esc(note.theme)+'</p>':'')+sketches[0]+'</div>'+
  sketches.slice(1).map(sketch=>'<div class="report-note-sketch">'+sketch+'</div>').join('')+'</section>';
}
export async function mountToolNotes(host,project,studyId,tool,study='',options={}){
 if(!host)return;
 if(!project?.id){host.textContent='Sélectionne un projet pour enregistrer des notes.';return;}
 try{
  const note=await loadToolNote(project,studyId,tool,study,options);
  if(!host.isConnected)return;
  if(!document.querySelector('link[href*="personal-notes.css"]')){
   const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./personal-notes.css',import.meta.url).href;
   document.head.append(link);
  }
  await mountNotes(host,{scope:note.scope,source:note.source,initialNote:note});
 }catch(error){if(host.isConnected)host.textContent='Impossible de charger les notes. '+error.message;}
}
export async function mountNotes(host,{scope=null,source=null,initialNote=null}={}){
 const single=Boolean(initialNote);
 const [records,published]=single?[[initialNote],[]]:await Promise.all([readNotebook(scope),scope?[]:readPublishedNotes()]);
 if(!host.isConnected)return;
 const notes=[...records.filter(r=>r.kind!=='folder').map(upgradeNote),...published];
 const folders=records.filter(r=>r.kind==='folder');
 const sketchHistory=new WeakMap();
 const sorts={'recent':'Dernière modification','date-desc':'Date décroissante','date-asc':'Date croissante','theme':'Thème A–Z'};
 const sortKey='sottas-notes-sort:'+String(scope??'personal');
 let sort='recent',folder='all',dragged,revision=0,pendingSave=Promise.resolve();
 try{sort=localStorage.getItem(sortKey)||sort;}catch{}
 if(!Object.hasOwn(sorts,sort))sort='recent';
 const comparisons={
  recent:(a,b)=>b.changed-a.changed,
  'date-desc':(a,b)=>String(b.date).localeCompare(String(a.date)),
  'date-asc':(a,b)=>String(a.date).localeCompare(String(b.date)),
  theme:(a,b)=>noteName(a).localeCompare(noteName(b),'fr')
 };
 const manualToolBook=folders.find(item=>!item.parent&&item.name.localeCompare(toolBookName,'fr',{sensitivity:'base'})===0);
 const sharedBookId=manualToolBook?.id??toolBook;
 const sharedGroups=[...new Set(published.map(toolSection))].sort((a,b)=>a.localeCompare(b,'fr'));
 const sharedSections=new Map(sharedGroups.map(name=>[name,folders.find(item=>item.parent===sharedBookId&&
  item.name.localeCompare(name,'fr',{sensitivity:'base'})===0)?.id??toolFolder(name)]));
 const noteFolder=item=>item.readOnly?sharedSections.get(toolSection(item)):(item.folder||'');
 const selectedNotes=id=>notes.filter(item=>noteFolder(item)===id).sort(comparisons[sort]);
 const visibleNotes=()=>folder==='all'?notes.slice().sort(comparisons[sort]):
  folder===sharedBookId?notes.filter(item=>item.readOnly||item.folder===sharedBookId).sort(comparisons[sort]):selectedNotes(folder);
 let note=visibleNotes()[0],creationParent=null;
 const expanded=new Set([...folders.filter(record=>!record.parent).map(record=>record.id),sharedBookId]);
 const collapsedSections=new Set();
 try{
  const saved=JSON.parse(localStorage.getItem(sortKey+':expanded')||'null');
  if(Array.isArray(saved)){expanded.clear();saved.forEach(id=>expanded.add(id));if(!saved.includes(toolBook)&&!folders.some(item=>item.id===sharedBookId))expanded.add(sharedBookId);}
  const collapsed=JSON.parse(localStorage.getItem(sortKey+':collapsed-sections')||'null');
  if(Array.isArray(collapsed))collapsed.forEach(id=>collapsedSections.add(id));
 }catch{}
 host.innerHTML=single?'<section data-editor></section>':'<div class="note-layout"><aside class="panel">'+btn('new','Ajouter une note')+

  '<p data-folder-status role="status"></p>'+
  '<label class="field">Trier les notes<select data-note-sort>'+Object.entries(sorts).map(([value,label])=>'<option value="'+value+'" '+(value===sort?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
  '<nav class="note-folders" aria-label="Carnets et notes"></nav></aside><section class="panel" data-editor></section></div>';
 const ordered=records=>records.slice().sort((a,b)=>a.name.localeCompare(b.name,'fr'));
 const books=()=>ordered(folders.filter(f=>!f.parent));
 const sections=id=>ordered(folders.filter(f=>f.parent===id));
 const folderSelect=()=>[['','Sans section'],...books().flatMap(book=>[[book.id,book.name],
  ...sections(book.id).map(child=>[child.id,book.name+' / '+child.name])])];
 const color=id=>['#24628b','#008077','#a54959','#7363a2','#967135'][[...id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%5];
 function folderButton(id,label,icon){
  return '<button type="button" class="note-branch" data-note-folder="'+esc(id)+'" aria-current="'+(id===folder)+'">'+icon+'<span>'+esc(label)+'</span></button>';
 }
 function creationForm(parent){
  if(creationParent!==parent)return '';
  const label=parent?'Nom de la section':'Nom du carnet';
  return '<div class="note-folder-form"><label class="field">'+label+'<input data-folder-name aria-label="'+label+'" maxlength="80"></label><div><button type="button" data-create-folder>Créer</button> <button type="button" data-cancel-folder>Annuler</button></div></div>';
 }
 function noteList(items){
  if(!items.length)return '';
  return '<div class="note-list">'+items.map(item=>'<button type="button" data-id="'+esc(item.id)+
   '" draggable="'+(!item.readOnly)+'" aria-current="'+(item===note)+'">'+esc(noteName(item))+
   '<small>'+esc(item.date)+(item.readOnly?' · Lecture seule':'')+'</small></button>').join('')+'</div>';
 }
 function sectionBranch(child){
  const open=!collapsedSections.has(child.id);
  const arrow='<button type="button" class="note-disclosure" data-section-toggle aria-expanded="'+open+'" aria-label="'+
   esc((open?'Replier la section ':'Déplier la section ')+child.name)+'">'+(open?'▾':'▸')+'</button>';
  const mark='<span class="note-section-mark" style="--folder-color:'+color(child.id)+'" aria-hidden="true"></span>';
  return '<div class="note-section"><div class="note-book-row">'+arrow+folderButton(child.id,child.name,mark)+'</div>'+
   (open?noteList(selectedNotes(child.id)):'')+'</div>';
 }
 function tree(){
  if(single)return;
  const container=host.querySelector('.note-folders');
  try{
   localStorage.setItem(sortKey+':expanded',JSON.stringify([...expanded]));
   localStorage.setItem(sortKey+':collapsed-sections',JSON.stringify([...collapsedSections]));
  }catch{}
  const visibleBooks=books();
  if(!manualToolBook)visibleBooks.unshift({id:sharedBookId,name:toolBookName});
  container.innerHTML=folderButton('all','Toutes les notes','')+folderButton('','Sans section','')+noteList(selectedNotes(''))+
   visibleBooks.map(book=>{
    const open=expanded.has(book.id),shared=book.id===sharedBookId,virtual=shared&&!manualToolBook;
    const tint=color(book.id),name=shared?toolBookName:book.name;
    const symbol='<span class="note-book-icon" style="--folder-color:'+tint+'" aria-hidden="true"></span>';
    const children=sections(book.id);
    if(shared)children.push(...sharedGroups.filter(name=>sharedSections.get(name)===toolFolder(name)).map(name=>({id:toolFolder(name),name})));
    return '<div class="note-book"><div class="note-book-row"><button type="button" class="note-disclosure" data-book-toggle="'+esc(book.id)+'" aria-expanded="'+open+'" aria-label="'+esc((open?'Replier ':'Déplier ')+name)+'">'+(open?'▾':'▸')+'</button>'+
     folderButton(book.id,name,symbol)+'</div>'+
     (open?'<div class="note-sections">'+noteList(selectedNotes(book.id))+ordered(children).map(sectionBranch).join('')+
      (virtual?(sharedGroups.length?'':'<p>Aucune note partagée.</p>'):
       '<button type="button" class="note-new-folder" data-start-folder="'+esc(book.id)+'">＋ Nouvelle section</button>'+creationForm(book.id))+'</div>':'')+'</div>';
   }).join('')+'<button type="button" class="note-new-folder" data-start-folder="">＋ Nouveau carnet</button>'+creationForm('');
 }
 async function moveNote(item,id){
  if(!item||item.readOnly||id==='all'||(id&&!folders.some(f=>f.id===id))||(item.folder||'')===id)return;
  await pendingSave;
  try{
   const changed=Date.now();
   await writeNote({...item,folder:id,changed});
   item.folder=id;item.changed=changed;
   if(folder!=='all')folder=id;
   const destination=folders.find(f=>f.id===id);if(destination?.parent){expanded.add(destination.parent);collapsedSections.delete(id);}
   note=item;render();
   host.querySelector('[data-folder-status]').textContent='Note déplacée.';
  }catch{host.querySelector('[data-folder-status]').textContent='Impossible de déplacer la note.';}
 }
 async function makeFolder(){
  const field=host.querySelector('[data-folder-name]'),button=host.querySelector('[data-create-folder]');
  if(!field||button.disabled||creationParent===null)return;
  const name=field.value.trim(),parent=creationParent,status=host.querySelector('[data-folder-status]');
  if(!name||(!parent&&name.localeCompare(toolBookName,'fr',{sensitivity:'base'})===0)||folders.some(f=>(f.parent||'')===parent&&f.name.localeCompare(name,'fr',{sensitivity:'base'})===0)){
   status.textContent='Choisis un nom différent dans ce niveau.';field.focus();return;
  }
  const record={id:noteId(),kind:'folder',scope,name,parent};
  button.disabled=true;
  try{
   await writeNote(record);folders.push(record);creationParent=null;
   if(parent)expanded.add(parent);else expanded.add(record.id);
   render();status.textContent=parent?'Section créée.':'Carnet créé.';
  }catch{status.textContent='Enregistrement impossible.';}
  finally{button.disabled=false;}
 }
 host.onkeydown=event=>{
  if(event.target.hasAttribute('data-folder-name')&&event.key==='Enter'){event.preventDefault();makeFolder();}
 };
 host.ondragstart=event=>{
  const button=event.target.closest('.note-list [data-id]');
  if(!button)return;
  dragged=notes.find(n=>n.id===button.dataset.id&&!n.readOnly);
  if(!dragged){event.preventDefault();return;}
  event.dataTransfer.setData('text/plain',dragged.id);event.dataTransfer.effectAllowed='move';
 };
 host.ondragover=event=>{
  const target=event.target.closest('[data-note-folder]');
  if(!dragged||!target||(target.dataset.noteFolder&&!folders.some(item=>item.id===target.dataset.noteFolder)))return;
  event.preventDefault();event.dataTransfer.dropEffect='move';target.classList.add('is-drop-target');
 };
 host.ondragleave=event=>event.target.closest('[data-note-folder]')?.classList.remove('is-drop-target');
 host.ondrop=event=>{
  const target=event.target.closest('[data-note-folder]');
  if(!dragged||!target)return;
  event.preventDefault();target.classList.remove('is-drop-target');moveNote(dragged,target.dataset.noteFolder);dragged=null;
 };
 host.ondragend=()=>{dragged=null;host.querySelector('.is-drop-target')?.classList.remove('is-drop-target');};
 host.onchange=event=>{
  if(event.target.hasAttribute('data-note-sort')){sort=event.target.value;try{localStorage.setItem(sortKey,sort);}catch{}tree();}
  if(event.target.hasAttribute('data-note-destination'))moveNote(note,event.target.value);
  if(event.target.hasAttribute('data-note-publish')&&source&&note&&!note.readOnly){note.shareInPersonal=event.target.checked;save();}
 };
 function save(){
  if(!note||note.readOnly)return;
  if(source)note.source=source;
  const version=++revision,status=host.querySelector('[data-note-status]');
  note.changed=Date.now();status.textContent='Enregistrement…';
  const record=structuredClone(note);
  pendingSave=pendingSave.then(()=>writeNote(record)).then(
   ()=>{if(version===revision)status.textContent='Note enregistrée sur cet appareil.';},
   ()=>{if(version===revision)status.textContent='Enregistrement impossible sur cet appareil.';}
  );
 }
 let addPageToView,activePage,activatePage,disposePageView=()=>{};
 function render(){
  disposePageView();
  tree();
  const editor=host.querySelector('[data-editor]');
  if(!note){editor.textContent='Ajoute une note pour commencer.';return;}
  if(note.readOnly){
   const origin=[note.source.tool,note.source.project,note.source.study].filter(Boolean).map(esc).join(' · ');
   editor.innerHTML='<article class="shared-note"><h2>'+esc(noteName(note))+'</h2><p>'+esc(note.date)+'</p>'+
    '<p><strong>Lecture seule</strong> · '+origin+'</p>'+btn('print','Imprimer la note')+noteContents(note)+'<p role="status" data-note-status></p></article>';
   for(const box of editor.querySelectorAll('input[type=checkbox]'))box.disabled=true;
   return;
  }
  editor.innerHTML='<div class="note-sheet-workspace"><div class="note-pages"></div><aside class="note-palette" aria-label="Outils de la note">'+
   '<div class="note-tools">'+btn('page','Ajouter une page')+btn('save','Enregistrer')+btn('print','Imprimer la note')+'</div>'+
   (source?'<label class="row"><input type="checkbox" data-note-publish '+(note.shareInPersonal?'checked':'')+'> Afficher dans Mes notes</label>':'')+
   '<details class="note-properties"><summary>Informations de la note</summary>'+
   '<label class="field">Thème<input data-theme value="'+esc(note.theme)+'"></label>'+
   '<label class="field">Date<input type="date" data-date value="'+esc(note.date)+'"></label>'+
   (single?'':'<label class="field">Classer dans<select data-note-destination>'+folderSelect().map(([id,label])=>'<option value="'+esc(id)+'" '+((note.folder||'')===id?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>')+'</details>'+
   '<h3 data-active-sheet></h3><div data-note-palette></div><p role="status" data-note-status></p></aside></div>';
  const deck=editor.querySelector('.note-pages'),palette=editor.querySelector('[data-note-palette]');
  const sheets=[],events=new AbortController();
  let scheduled=0;
  activePage=null;
  addPageToView=(page,index)=>{
   const sheet=document.createElement('section');
   sheet.className='note-sheet';sheet.dataset.notePage=index;
   sheet.innerHTML='<h3>Page '+(index+1)+' · A4</h3>'+sketchEditor(page,index,{below:false});
   deck.append(sheet);
   if(!sketchHistory.has(page))sketchHistory.set(page,[]);
   const section=sheet.querySelector('[data-sketch]'),controls=bindSketch(section,page,save,sketchHistory.get(page));
   const entry={...controls,sheet,section,index};sheets.push(entry);
   return entry;
  };
  activatePage=entry=>{
   if(!entry||activePage===entry)return;
   const previous=activePage;
   if(previous)previous.section.prepend(previous.toolbar);
   activePage=entry;
   palette.append(entry.toolbar);
   editor.querySelector('[data-active-sheet]').textContent='Outils · page '+(entry.index+1);
   if(previous&&previous.preferences().tool!==entry.preferences().tool)entry.setTool(previous.preferences().tool);
  };
  function followScroll(){
   if(scheduled)return;
   scheduled=requestAnimationFrame(()=>{
    scheduled=0;
    if(!deck.isConnected){disposePageView();return;}
    const target=window.innerHeight*.42;
    let best,nearest=Infinity;
    for(const item of sheets){
     const {top,bottom}=item.sheet.getBoundingClientRect();
     const distance=Math.max(top-target,target-bottom,0);
     if(distance<nearest){best=item;nearest=distance;}
    }
    if(best)activatePage(best);
   });
  }
  function followFocus(event){
   const sheet=event.target.closest('[data-note-page]');
   if(sheet)activatePage(sheets[Number(sheet.dataset.notePage)]);
  }
  const signal=events.signal;
  window.addEventListener('scroll',followScroll,{capture:true,passive:true,signal});
  window.addEventListener('resize',followScroll,{signal});
  deck.addEventListener('pointerdown',followFocus,{capture:true,signal});
  deck.addEventListener('focusin',followFocus,{signal});
  disposePageView=()=>{events.abort();if(scheduled)cancelAnimationFrame(scheduled);};
  note.blocks.forEach(addPageToView);activatePage(sheets[0]);followScroll();
 }
 host.oninput=event=>{
  const field=event.target;
  if(field.hasAttribute('data-theme'))note.theme=field.value;
  else if(field.hasAttribute('data-date'))note.date=field.value;
  else return;
  tree();save();
 };
 host.onclick=e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.hasAttribute('data-section-toggle')){
   const id=t.nextElementSibling.dataset.noteFolder;
   if(collapsedSections.has(id))collapsedSections.delete(id);else collapsedSections.add(id);
   tree();
   [...host.querySelectorAll('[data-section-toggle]')].find(button=>button.nextElementSibling.dataset.noteFolder===id)?.focus();
   return;
  }
  if(t.hasAttribute('data-book-toggle')){
   const id=t.dataset.bookToggle;if(expanded.has(id))expanded.delete(id);else expanded.add(id);
   tree();host.querySelector('[data-book-toggle="'+id+'"]')?.focus();return;
  }
  if(t.hasAttribute('data-start-folder')){
   creationParent=t.dataset.startFolder;tree();host.querySelector('[data-folder-name]')?.focus();return;
  }
  if(t.hasAttribute('data-create-folder')){makeFolder();return;}
  if(t.hasAttribute('data-cancel-folder')){creationParent=null;tree();return;}
  if(t.hasAttribute('data-note-folder')){
   folder=t.dataset.noteFolder;
   const chosen=folders.find(f=>f.id===folder);
   if(chosen)expanded.add(chosen.parent||chosen.id);
   else if(folder===sharedBookId||sharedGroups.some(name=>toolFolder(name)===folder))expanded.add(sharedBookId);
   else if(folder==='all')for(const book of [sharedBookId,...books().map(item=>item.id)])expanded.add(book);
   collapsedSections.delete(folder);
   note=visibleNotes().includes(note)?note:visibleNotes()[0];render();return;
  }
  if(t.dataset.id){note=notes.find(n=>n.id===t.dataset.id);folder=noteFolder(note);render();return;}
  const action=t.dataset.act;
  if(action==='new'){note={id:noteId(),scope,folder:folders.some(item=>item.id===folder)?folder:'',theme:'',date:noteDate(),blocks:[newPage()]};notes.unshift(note);folder=note.folder;collapsedSections.delete(folder);render();save();host.querySelector('.note-properties').open=true;host.querySelector('[data-theme]').focus();return;}
  if(action==='save'){save();return;}
  if(action==='print'){
   const title=esc(noteName(note));
   const pages=note.blocks.map((page,i)=>'<section class="sheet"><header><strong>'+title+'</strong><span>'+esc(note.date)+' · '+(i+1)+' / '+note.blocks.length+'</span></header>'+printSketch(page,i)+'</section>').join('');
   printReportDocument(noteName(note),'<!doctype html><meta charset="utf-8"><title>'+title+'</title><style>@page{size:A4 portrait;margin:8mm}body{margin:0;font:10pt system-ui}.sheet{width:190mm;margin:auto;break-inside:avoid;break-after:page}.sheet:last-child{break-after:auto}svg{display:block;width:100%;height:auto}header{display:flex;justify-content:space-between;gap:1rem;min-height:6mm;margin-bottom:1mm}header strong{overflow-wrap:anywhere}*{print-color-adjust:exact}'+noteTextStyles+'</style>'+pages);
   return;
  }
  if(action==='page'){
   const prefs=activePage?.preferences()??{};
   const page={...newPage(),penColor:prefs.penColor,penWidth:prefs.penWidth,grid:Boolean(prefs.grid)};
   note.blocks.push(page);
   const entry=addPageToView(page,note.blocks.length-1);
   activatePage(entry);save();
   entry.sheet.scrollIntoView({block:'start'});
   entry.board.querySelector('[data-pad]').focus({preventScroll:true});
  }
 };

 render();
}
