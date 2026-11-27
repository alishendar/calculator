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
function pad(b,i){
 const id='grid-'+i;
 return '<svg class="note-pad" data-pad="'+i+'" aria-label="Croquis" viewBox="0 0 900 420"><defs><pattern id="'+id+'" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#bdd1de"/></pattern></defs><rect width="900" height="420" fill="'+(b.grid?'url(#'+id+')':'white')+'"/>'+b.strokes.map(s=>'<polyline fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" stroke="'+esc(s.color)+'" points="'+esc(s.points.join(' '))+'"/>').join('')+'</svg>';
}
export async function mountNotes(host){
 const db=await database(),notes=await transaction(db,'readonly',s=>s.getAll());
 let note=notes.sort((a,b)=>b.changed-a.changed)[0],revision=0,selection,ink='#203c50',stroke;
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
  editor.innerHTML='<div class="form-grid"><label class="field">Thème<input data-theme value="'+esc(note.theme)+'"></label><label class="field">Date<input type="date" data-date value="'+esc(note.date)+'"></label></div><div class="note-tools">'+btn('bullets','Liste à puces')+btn('numbers','Liste numérotée')+'<label>Lignes <input data-rows type="number" min="1" max="50" value="3" required></label><label>Colonnes <input data-cols type="number" min="1" max="20" value="3" required></label>'+btn('table','Insérer un tableau')+btn('sketch','Ajouter un croquis')+'</div><div class="note-paper">'+note.blocks.map((b,i)=>b.type==='text'?'<div role="textbox" aria-multiline="true" aria-label="Texte de la note" contenteditable="true" class="note-text" data-text="'+i+'">'+clean(b.html)+'</div>':'<div class="note-tools"><label>Couleur <input type="color" data-color value="'+ink+'"></label><label><input type="checkbox" data-grid="'+i+'" '+(b.grid?'checked':'')+'> Quadrillage</label><button data-undo="'+i+'">Annuler le dernier trait</button></div>'+pad(b,i)).join('')+'</div><div class="note-tools">'+btn('save','Enregistrer')+btn('print','Imprimer la note')+'<span role="status"></span></div>';
 }
 function remember(){
  const sel=getSelection(),el=sel.anchorNode?.parentElement?.closest('[data-text]')??sel.anchorNode?.closest?.('[data-text]');
  if(sel.rangeCount&&el&&host.contains(el)&&el.contains(sel.focusNode))selection={el,range:sel.getRangeAt(0).cloneRange()};
 }
 host.addEventListener('keyup',remember);host.addEventListener('pointerup',remember);host.addEventListener('focusout',remember);
 host.oninput=e=>{
  const t=e.target;
  if(t.hasAttribute('data-color')){ink=t.value;host.querySelectorAll('[data-color]').forEach(input=>input.value=ink);return;}
  if(t.hasAttribute('data-theme'))note.theme=t.value;
  else if(t.hasAttribute('data-date'))note.date=t.value;
  else if(t.hasAttribute('data-grid')){note.blocks[t.dataset.grid].grid=t.checked;host.querySelector('[data-pad="'+t.dataset.grid+'"] rect').setAttribute('fill',t.checked?'url(#grid-'+t.dataset.grid+')':'white');}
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
   win.document.write('<!doctype html><meta charset="utf-8"><title>'+esc(note.theme||'Note')+'</title><style>body{font:12pt system-ui}table{width:100%;border-collapse:collapse}td,th{border:1px solid;padding:5px}svg{width:100%;break-inside:avoid}p,div{overflow-wrap:anywhere}</style><h1>'+esc(note.theme||'Note')+'</h1><p>'+esc(note.date)+'</p>'+note.blocks.map((b,i)=>b.type==='text'?clean(b.html):pad(b,i)).join(''));win.document.close();win.focus();win.print();return;
  }
  if(action==='sketch'){note.blocks.push({type:'sketch',strokes:[],grid:false},textBlock());render();save();[...host.querySelectorAll('[data-pad]')].at(-1).scrollIntoView({block:'nearest'});return;}
  if(t.hasAttribute('data-undo')){note.blocks[t.dataset.undo].strokes.pop();render();save();return;}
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
 const point=(svg,e)=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return [Math.round(p.x),Math.round(p.y)];};
 host.onpointerdown=e=>{
  const svg=e.target.closest('[data-pad]');if(!svg||stroke||e.button!==0)return;
  e.preventDefault();svg.setPointerCapture(e.pointerId);const p=point(svg,e),data={color:ink,points:[p,[p[0]+.01,p[1]]]};
  note.blocks[svg.dataset.pad].strokes.push(data);
  const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
  for(const [k,v] of Object.entries({fill:'none',stroke:ink,'stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round',points:data.points.join(' ')}))line.setAttribute(k,v);
  svg.append(line);stroke={id:e.pointerId,svg,line,data};
 };
 host.onpointermove=e=>{if(stroke?.id!==e.pointerId)return;const p=point(stroke.svg,e),pt=stroke.svg.createSVGPoint();[pt.x,pt.y]=p;stroke.data.points.push(p);stroke.line.points.appendItem(pt);};
 host.onpointerup=host.onpointercancel=host.onlostpointercapture=e=>{if(stroke?.id===e.pointerId){stroke=null;save();}};
 render();
}
