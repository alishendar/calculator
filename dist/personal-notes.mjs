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
async function readNotes(scope){
 const db=await database(Boolean(scope));
 try{return (await transaction(db,'readonly',store=>scope?store.index('scope').getAll(scope):store.getAll())).map(upgradeNote);}
 finally{db.close();}
}
async function writeNote(note){
 const db=await database(Boolean(note.scope));
 try{await transaction(db,'readwrite',store=>store.put(note));}
 finally{db.close();}
}
export async function copyNotes(project,from,to){
 const records=await readNotes(noteScope(project,from));
 if(!records.length)return;
 const db=await database(true);
 try{await transaction(db,'readwrite',store=>{
  for(const record of records)store.add({...record,id:noteId(),scope:noteScope(project,to)});
 });}finally{db.close();}
}
const noteContents=note=>note.blocks.map((page,i)=>'<section class="note-print-sheet">'+printSketch(page,i)+'</section>').join('');
export async function notesMarkup(project,id,{heading='Notes des annexes'}={}){
 const notes=await readNotes(noteScope(project,id));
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
 const notes=await readNotes(scope);
 if(!host.isConnected)return;
 const sketchHistory=new WeakMap();
 let note=notes.sort((a,b)=>b.changed-a.changed)[0],revision=0,pendingSave=Promise.resolve();
 host.innerHTML='<div class="note-layout"><aside class="panel">'+btn('new','Ajouter une note')+'<nav class="note-list"></nav></aside><section class="panel" data-editor></section></div>';
 const list=()=>{host.querySelector('nav').innerHTML=notes.map(n=>'<button data-id="'+esc(n.id)+'" aria-current="'+(n===note)+'">'+esc(n.theme||'Sans thème')+'<small>'+esc(n.date)+'</small></button>').join('');};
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
  list();
  const editor=host.querySelector('[data-editor]');
  if(!note){editor.textContent='Ajoute une note pour commencer.';return;}
  editor.innerHTML='<div class="form-grid"><label class="field">Thème<input data-theme value="'+esc(note.theme)+'"></label>'+
   '<label class="field">Date<input type="date" data-date value="'+esc(note.date)+'"></label></div>'+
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
  if(t.dataset.id){note=notes.find(n=>n.id===t.dataset.id);render();return;}
  const action=t.dataset.act;
  if(action==='new'){note={id:noteId(),scope,theme:'',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()),blocks:[newPage()]};notes.unshift(note);render();save();host.querySelector('[data-theme]').focus();return;}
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
