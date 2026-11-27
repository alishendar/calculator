import {bindSketch,printSketch,sketchEditor} from './note-sketch.mjs';
import {esc} from './facade-report.mjs';

const allowed=new Set('P BR DIV OL UL LI B STRONG I EM U TABLE THEAD TBODY TR TD TH'.split(' '));
function clean(value){
 const root=document.createElement('template');root.innerHTML=value;
 for(const el of [...root.content.querySelectorAll('*')]){
  if(!allowed.has(el.tagName))el.replaceWith(...el.childNodes);
  else for(const attr of [...el.attributes])el.removeAttribute(attr.name);
 }
 return root.innerHTML;
}
function database(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('sottas-personal-notes',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('notes',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
function transaction(db,mode,run){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('notes',mode),req=run(tx.objectStore('notes'));
  tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);
 });
}
const textBlock=()=>({type:'text',html:''});
const btn=(id,label)=>'<button type="button" data-act="'+id+'">'+label+'</button>';
export async function mountNotes(host){
 const db=await database(),notes=await transaction(db,'readonly',s=>s.getAll());
 const sketchHistory=new WeakMap();
 let note=notes.sort((a,b)=>b.changed-a.changed)[0],revision=0,selection;
 host.innerHTML='<div class="note-layout"><aside class="panel">'+btn('new','Ajouter une note')+'<nav class="note-list"></nav></aside><section class="panel" data-editor></section></div>';
 const list=()=>{host.querySelector('nav').innerHTML=notes.map(n=>'<button data-id="'+esc(n.id)+'" aria-current="'+(n===note)+'">'+esc(n.theme||'Sans thème')+'<small>'+esc(n.date)+'</small></button>').join('');};
 function save(){
  const version=++revision,status=host.querySelector('[role=status]');
  note.changed=Date.now();status.textContent='Enregistrement…';
  transaction(db,'readwrite',s=>s.put(note)).then(()=>{if(version===revision)status.textContent='Note enregistrée sur cet appareil.';},()=>{if(version===revision)status.textContent='Enregistrement impossible sur cet appareil.';});
 }
 function render(){
  selection=null;list();const editor=host.querySelector('[data-editor]');
  if(!note){editor.textContent='Ajoute une note pour commencer.';return;}
  editor.innerHTML='<div class="form-grid"><label class="field">Thème<input data-theme value="'+esc(note.theme)+'"></label><label class="field">Date<input type="date" data-date value="'+esc(note.date)+'"></label></div><div class="note-tools">'+btn('bullets','Liste à puces')+btn('numbers','Liste numérotée')+'<label>Lignes <input data-rows type="number" min="1" max="50" value="3" required></label><label>Colonnes <input data-cols type="number" min="1" max="20" value="3" required></label>'+btn('table','Insérer un tableau')+btn('sketch','Ajouter un croquis')+'</div><div class="note-paper">'+note.blocks.map((b,i)=>b.type==='text'?'<div role="textbox" aria-multiline="true" aria-label="Texte de la note" contenteditable="true" class="note-text" data-text="'+i+'">'+clean(b.html)+'</div>':sketchEditor(b,i)).join('')+'</div><div class="note-tools">'+btn('save','Enregistrer')+btn('print','Imprimer la note')+'<span role="status"></span></div>';
  for(const section of editor.querySelectorAll('[data-sketch]')){
   const sketch=note.blocks[section.dataset.sketch];
   if(!sketchHistory.has(sketch))sketchHistory.set(sketch,[]);
   bindSketch(section,sketch,save,sketchHistory.get(sketch));
  }
 }
 function remember(){
  const sel=getSelection(),el=sel.anchorNode?.parentElement?.closest('[data-text]')??sel.anchorNode?.closest?.('[data-text]');
  if(sel.rangeCount&&el&&host.contains(el)&&el.contains(sel.focusNode))selection={el,range:sel.getRangeAt(0).cloneRange()};
 }
 host.addEventListener('keyup',remember);host.addEventListener('pointerup',remember);host.addEventListener('focusout',remember);
 host.oninput=e=>{
  const t=e.target;
  if(t.hasAttribute('data-theme'))note.theme=t.value;
  else if(t.hasAttribute('data-date'))note.date=t.value;

  else if(t.closest('[data-text]')){const el=t.closest('[data-text]');note.blocks[el.dataset.text].html=clean(el.innerHTML);remember();}
  else return;
  list();save();
 };
 host.onpaste=e=>{if(e.target.closest('[data-text]')){e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));}};
 host.ondrop=e=>{if(e.target.closest('[data-text]'))e.preventDefault();};
 host.onclick=e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.id){note=notes.find(n=>n.id===t.dataset.id);render();return;}
  const action=t.dataset.act;
  if(action==='new'){note={id:crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-'),theme:'',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()),blocks:[textBlock()]};notes.unshift(note);render();save();host.querySelector('[data-theme]').focus();return;}
  if(action==='save'){save();return;}
  if(action==='print'){
   const win=open('','_blank');if(!win){host.querySelector('[role=status]').textContent='Autorise la fenêtre d’impression.';return;}
   win.document.write('<!doctype html><meta charset="utf-8"><title>'+esc(note.theme||'Note')+'</title><style>body{font:12pt system-ui}table{width:100%;border-collapse:collapse}td,th{border:1px solid;padding:5px}svg{width:100%;break-inside:avoid}p,div{overflow-wrap:anywhere}</style><h1>'+esc(note.theme||'Note')+'</h1><p>'+esc(note.date)+'</p>'+note.blocks.map((b,i)=>b.type==='text'?clean(b.html):printSketch(b,i)).join(''));win.document.close();win.focus();win.print();return;
  }
  if(action==='sketch'){note.blocks.push({type:'sketch',strokes:[],grid:false},textBlock());render();save();[...host.querySelectorAll('[data-pad]')].at(-1).scrollIntoView({block:'nearest'});return;}
  if(t.hasAttribute('data-text-below')){
   const index=Number(t.dataset.textBelow)+1;
   if(note.blocks[index]?.type!=='text'){note.blocks.splice(index,0,textBlock());render();save();}
   host.querySelector('[data-text="'+index+'"]').focus();return;
  }
  if(!['table','bullets','numbers'].includes(action))return;
  const rows=host.querySelector('[data-rows]'),cols=host.querySelector('[data-cols]');
  if(action==='table'&&(!rows.reportValidity()||!cols.reportValidity()))return;
  const el=selection?.el??[...host.querySelectorAll('[data-text]')].at(-1),range=selection?.range??document.createRange();
  if(!selection){range.selectNodeContents(el);range.collapse(false);}
  el.focus();const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
  if(action==='table'){const row='<tr>'+'<td><br></td>'.repeat(+cols.value)+'</tr>';document.execCommand('insertHTML',false,'<table><tbody>'+row.repeat(+rows.value)+'</tbody></table><p><br></p>');}
  else document.execCommand(action==='bullets'?'insertUnorderedList':'insertOrderedList');
  note.blocks[el.dataset.text].html=clean(el.innerHTML);remember();save();
 };

 render();
}
