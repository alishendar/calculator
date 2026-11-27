import {cleanNoteHtml,noteTextStyles} from './note-content.mjs';
import {bindSketch,createSketch,printSketch,sketchEditor} from './note-sketch.mjs';
import {esc} from './facade-report.mjs';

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
const noteId=()=>crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-');
async function readNotebook(scope){
 const db=await database(Boolean(scope));
 try{return await transaction(db,'readonly',store=>scope?store.index('scope').getAll(scope):store.getAll());}
 finally{db.close();}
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
export async function notesMarkup(project,id,{heading='Notes des annexes'}={}){
 const notes=(await readNotebook(noteScope(project,id))).filter(r=>r.kind!=='folder').map(upgradeNote);
 return notes.length?'<style>.note-print-sheet{break-inside:avoid}.note-print-sheet svg{max-height:245mm}</style><section><h2>'+esc(heading)+'</h2>'+notes.sort((a,b)=>a.changed-b.changed).map((note,i)=>
  '<article><h3>'+esc(note.theme||'Note '+(i+1))+'</h3><p>'+esc(note.date)+'</p>'+noteContents(note)+'</article>'
 ).join('')+'</section>':'';
}
export function mountCalculationNotes(host,project,id){
 if(!document.querySelector('link[href*="personal-notes.css"]')){
  const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./personal-notes.css',import.meta.url).href;
  document.head.append(link);
 }
 return mountNotes(host,{scope:noteScope(project,id)});
}
export async function mountNotes(host,{scope=null}={}){
 const records=await readNotebook(scope);
 if(!host.isConnected)return;
 const notes=records.filter(r=>r.kind!=='folder').map(upgradeNote);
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
  theme:(a,b)=>String(a.theme).localeCompare(String(b.theme),'fr')
 };
 const visibleNotes=()=>notes.filter(n=>folder==='all'||(n.folder||'')===folder).sort(comparisons[sort]);
 let note=visibleNotes()[0],creationParent=null;
 const expanded=new Set(folders.filter(record=>!record.parent).map(record=>record.id));
 try{
  const saved=JSON.parse(localStorage.getItem(sortKey+':expanded')||'null');
  if(Array.isArray(saved)){expanded.clear();saved.forEach(id=>expanded.add(id));}
 }catch{}
 host.innerHTML='<div class="note-layout"><aside class="panel">'+btn('new','Ajouter une note')+

  '<p data-folder-status role="status"></p><nav class="note-folders" aria-label="Dossiers"></nav>'+
  '<label class="field">Trier les notes<select data-note-sort>'+Object.entries(sorts).map(([value,label])=>'<option value="'+value+'" '+(value===sort?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
  '<nav class="note-list" aria-label="Notes"></nav></aside><section class="panel" data-editor></section></div>';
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
 function tree(){
  const container=host.querySelector('.note-folders');
  try{localStorage.setItem(sortKey+':expanded',JSON.stringify([...expanded]));}catch{}
  container.innerHTML=folderButton('all','Toutes les notes','')+folderButton('','Sans section','')+
   books().map(book=>{
    const open=expanded.has(book.id),tint=color(book.id);
    const symbol='<span class="note-book-icon" style="--folder-color:'+tint+'" aria-hidden="true"></span>';
    return '<div class="note-book"><div class="note-book-row"><button type="button" class="note-disclosure" data-book-toggle="'+esc(book.id)+'" aria-expanded="'+open+'" aria-label="'+esc((open?'Replier ':'Déplier ')+book.name)+'">'+(open?'▾':'▸')+'</button>'+
     folderButton(book.id,book.name,symbol)+'</div>'+
     (open?'<div class="note-sections">'+sections(book.id).map(child=>folderButton(child.id,child.name,
      '<span class="note-section-mark" style="--folder-color:'+color(child.id)+'" aria-hidden="true"></span>')).join('')+
      '<button type="button" class="note-new-folder" data-start-folder="'+esc(book.id)+'">＋ Nouvelle section</button>'+creationForm(book.id)+'</div>':'')+'</div>';
   }).join('')+'<button type="button" class="note-new-folder" data-start-folder="">＋ Nouveau carnet</button>'+creationForm('');
 }
 function list(){
  host.querySelector('.note-list').innerHTML=visibleNotes().map(n=>'<button type="button" data-id="'+esc(n.id)+'" draggable="true" aria-current="'+(n===note)+'">'+esc(n.theme||'Sans thème')+'<small>'+esc(n.date)+'</small></button>').join('')||
   '<p>Aucune note ici.</p>';
 }
 async function moveNote(item,id){
  if(!item||id==='all'||(id&&!folders.some(f=>f.id===id))||(item.folder||'')===id)return;
  await pendingSave;
  try{
   const changed=Date.now();
   await writeNote({...item,folder:id,changed});
   item.folder=id;item.changed=changed;
   if(folder!=='all')folder=id;
   const destination=folders.find(f=>f.id===id);if(destination?.parent)expanded.add(destination.parent);
   note=item;render();
   host.querySelector('[data-folder-status]').textContent='Note déplacée.';
  }catch{host.querySelector('[data-folder-status]').textContent='Impossible de déplacer la note.';}
 }
 async function makeFolder(){
  const field=host.querySelector('[data-folder-name]'),button=host.querySelector('[data-create-folder]');
  if(!field||button.disabled||creationParent===null)return;
  const name=field.value.trim(),parent=creationParent,status=host.querySelector('[data-folder-status]');
  if(!name||folders.some(f=>(f.parent||'')===parent&&f.name.localeCompare(name,'fr',{sensitivity:'base'})===0)){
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
  dragged=notes.find(n=>n.id===button.dataset.id);
  event.dataTransfer.setData('text/plain',dragged.id);event.dataTransfer.effectAllowed='move';
 };
 host.ondragover=event=>{
  const target=event.target.closest('[data-note-folder]');
  if(!dragged||!target||target.dataset.noteFolder==='all')return;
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
  if(event.target.hasAttribute('data-note-sort')){sort=event.target.value;try{localStorage.setItem(sortKey,sort);}catch{}list();}
  if(event.target.hasAttribute('data-note-destination'))moveNote(note,event.target.value);
 };
 function save(){
  const version=++revision,status=host.querySelector('[data-note-status]');
  note.changed=Date.now();status.textContent='Enregistrement…';
  const record=structuredClone(note);
  pendingSave=pendingSave.then(()=>writeNote(record)).then(
   ()=>{if(version===revision)status.textContent='Note enregistrée sur cet appareil.';},
   ()=>{if(version===revision)status.textContent='Enregistrement impossible sur cet appareil.';}
  );
 }
 function render(){
  tree();list();
  const editor=host.querySelector('[data-editor]');
  if(!note){editor.textContent='Ajoute une note pour commencer.';return;}
  editor.innerHTML='<div class="form-grid"><label class="field">Thème<input data-theme value="'+esc(note.theme)+'"></label>'+
   '<label class="field">Date<input type="date" data-date value="'+esc(note.date)+'"></label>'+
   '<label class="field">Classer dans<select data-note-destination>'+folderSelect().map(([id,label])=>'<option value="'+esc(id)+'" '+((note.folder||'')===id?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label></div>'+
   note.blocks.map((page,index)=>'<section class="note-sheet"><h3>Page '+(index+1)+' · A4</h3>'+sketchEditor(page,index,{below:false})+'</section>').join('')+
   '<div class="note-tools">'+btn('page','Ajouter une page')+btn('save','Enregistrer')+btn('print','Imprimer la note')+'<span role="status" data-note-status></span></div>';
  for(const section of editor.querySelectorAll('[data-sketch]')){
   const sketch=note.blocks[section.dataset.sketch];
   if(!sketchHistory.has(sketch))sketchHistory.set(sketch,[]);
   bindSketch(section,sketch,save,sketchHistory.get(sketch));
  }
 }
 host.oninput=event=>{
  const field=event.target;
  if(field.hasAttribute('data-theme'))note.theme=field.value;
  else if(field.hasAttribute('data-date'))note.date=field.value;
  else return;
  list();save();
 };
 host.onclick=e=>{
  const t=e.target.closest('button');if(!t)return;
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
   const chosen=folders.find(f=>f.id===folder);if(chosen)expanded.add(chosen.parent||chosen.id);
   note=visibleNotes().includes(note)?note:visibleNotes()[0];render();return;
  }
  if(t.dataset.id){note=notes.find(n=>n.id===t.dataset.id);render();return;}
  const action=t.dataset.act;
  if(action==='new'){note={id:noteId(),scope,folder:folder==='all'?'':folder,theme:'',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()),blocks:[newPage()]};notes.unshift(note);render();save();host.querySelector('[data-theme]').focus();return;}
  if(action==='save'){save();return;}
  if(action==='print'){
   const win=open('','_blank');
   if(!win){host.querySelector('[data-note-status]').textContent='Autorise la fenêtre d’impression.';return;}
   const title=esc(note.theme||'Note');
   const pages=note.blocks.map((page,i)=>'<section class="sheet"><header><strong>'+title+'</strong><span>'+esc(note.date)+' · '+(i+1)+' / '+note.blocks.length+'</span></header>'+printSketch(page,i)+'</section>').join('');
   win.document.write('<!doctype html><meta charset="utf-8"><title>'+title+'</title><style>@page{size:A4 portrait;margin:8mm}body{margin:0;font:10pt system-ui}.sheet{width:190mm;margin:auto;break-inside:avoid;break-after:page}.sheet:last-child{break-after:auto}svg{display:block;width:100%;height:auto}header{display:flex;justify-content:space-between;gap:1rem;min-height:6mm;margin-bottom:1mm}header strong{overflow-wrap:anywhere}*{print-color-adjust:exact}'+noteTextStyles+'</style>'+pages);
   win.document.close();win.focus();win.print();return;
  }
  if(action==='page'){
   note.blocks.push(newPage());render();save();
   const sheet=[...host.querySelectorAll('.note-sheet')].at(-1);
   sheet.scrollIntoView({block:'start'});sheet.querySelector('[data-pad]').focus({preventScroll:true});
  }
 };

 render();
}
