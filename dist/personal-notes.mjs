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
async function readPublishedNotes(){
 const db=await database(true);
 try{
  const records=await transaction(db,'readonly',store=>store.getAll());
  return records.filter(record=>record.shareInPersonal===true&&record.source&&record.kind!=='folder')
   .map(record=>upgradeNote({...record,readOnly:true}));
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
export async function notesMarkup(project,id,{heading='Notes des annexes'}={}){
 const notes=(await readNotebook(noteScope(project,id))).filter(r=>r.kind!=='folder').map(upgradeNote);
 return notes.length?'<style>.note-print-sheet{break-inside:avoid}.note-print-sheet svg{max-height:245mm}</style><section><h2>'+esc(heading)+'</h2>'+notes.sort((a,b)=>a.changed-b.changed).map((note,i)=>
  '<article><h3>'+esc(note.theme||'Note '+(i+1))+'</h3><p>'+esc(note.date)+'</p>'+noteContents(note)+'</article>'
 ).join('')+'</section>':'';
}
export function mountCalculationNotes(host,project,id,options={}){
 if(!document.querySelector('link[href*="personal-notes.css"]')){
  const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./personal-notes.css',import.meta.url).href;
  document.head.append(link);
 }
 return mountNotes(host,{...options,scope:noteScope(project,id)});
}
export function mountToolNotes(host,project,studyId,tool,study='',{legacyKey,legacyText}={}){
 if(!host)return;
 if(!project?.id){host.textContent='Sélectionne un projet pour enregistrer des notes.';return;}
 return mountCalculationNotes(host,project.id,legacyKey??JSON.stringify(['notes',tool,studyId]),{
  source:{tool,project:project.name||project.number||'',study},legacyText
 }).catch(error=>{if(host.isConnected)host.textContent='Impossible de charger les notes. '+error.message;});
}
export async function mountNotes(host,{scope=null,source=null,legacyText=''}={}){
 const [records,published]=await Promise.all([readNotebook(scope),scope?[]:readPublishedNotes()]);
 if(!host.isConnected)return;
 const legacyId='legacy:'+scope;
 if(scope&&legacyText?.trim()&&!records.some(record=>record.id===legacyId)){
  const note={id:legacyId,scope,theme:'Consignes existantes',date:'',changed:Date.now(),source,
   blocks:[{...newPage(),labels:[{x:34,y:34,width:832,html:esc(legacyText).replace(/\r?\n/g,'<br>')}]}]};
  await writeNote(note);records.push(note);
 }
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
  theme:(a,b)=>String(a.theme).localeCompare(String(b.theme),'fr')
 };
 const visibleNotes=()=>notes.filter(n=>folder==='all'||(n.readOnly?folder==='tool-notes':(n.folder||'')===folder)).sort(comparisons[sort]);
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
  container.innerHTML=folderButton('all','Toutes les notes','')+(!scope?folderButton('tool-notes','Notes des outils',''):'')+folderButton('','Sans section','')+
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
  host.querySelector('.note-list').innerHTML=visibleNotes().map(n=>'<button type="button" data-id="'+esc(n.id)+'" draggable="'+(!n.readOnly)+'" aria-current="'+(n===note)+'">'+esc(n.theme||'Sans thème')+
   '<small>'+esc(n.date)+(n.readOnly?' · '+esc(n.source.tool)+' · Lecture seule':'')+'</small></button>').join('')||
   '<p>Aucune note ici.</p>';
 }
 async function moveNote(item,id){
  if(!item||item.readOnly||id==='all'||id==='tool-notes'||(id&&!folders.some(f=>f.id===id))||(item.folder||'')===id)return;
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
  dragged=notes.find(n=>n.id===button.dataset.id&&!n.readOnly);
  if(!dragged){event.preventDefault();return;}
  event.dataTransfer.setData('text/plain',dragged.id);event.dataTransfer.effectAllowed='move';
 };
 host.ondragover=event=>{
  const target=event.target.closest('[data-note-folder]');
  if(!dragged||!target||['all','tool-notes'].includes(target.dataset.noteFolder))return;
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
  tree();list();
  const editor=host.querySelector('[data-editor]');
  if(!note){editor.textContent='Ajoute une note pour commencer.';return;}
  if(note.readOnly){
   const origin=[note.source.tool,note.source.project,note.source.study].filter(Boolean).map(esc).join(' · ');
   editor.innerHTML='<article class="shared-note"><h2>'+esc(note.theme||'Note')+'</h2><p>'+esc(note.date)+'</p>'+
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
   '<label class="field">Classer dans<select data-note-destination>'+folderSelect().map(([id,label])=>'<option value="'+esc(id)+'" '+((note.folder||'')===id?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label></details>'+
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
  if(action==='new'){note={id:noteId(),scope,folder:folder==='all'||folder==='tool-notes'?'':folder,theme:'',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()),blocks:[newPage()]};notes.unshift(note);if(folder==='tool-notes')folder='all';render();save();host.querySelector('.note-properties').open=true;host.querySelector('[data-theme]').focus();return;}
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
