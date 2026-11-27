import {copyNotes,mountCalculationNotes,notesMarkup} from './personal-notes.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const types=['application/pdf','image/png','image/jpeg','image/webp'];
const isPDF=file=>file.type==='application/pdf'||(!file.type&&/\.pdf$/i.test(file.name));
const scope=(projectId,elementId)=>JSON.stringify([projectId,elementId]);
const folder=new URL('./vendor/pdfjs/',import.meta.url);
let pdfModule;
async function openPDF(file){
 pdfModule??=import('./vendor/pdfjs/legacy/build/pdf.min.mjs');
 const pdfjs=await pdfModule;
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('legacy/build/pdf.worker.min.mjs',folder).href;
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),
  cMapUrl:new URL('cmaps/',folder).href,cMapPacked:true,standardFontDataUrl:new URL('standard_fonts/',folder).href,
  wasmUrl:new URL('wasm/',folder).href,iccUrl:new URL('iccs/',folder).href,isEvalSupported:false,disableWorkerRendering:true});
 try{return {pdf:await task.promise,close:()=>task.destroy()};}
 catch(error){await task.destroy();throw error;}
}
async function storage(mode,operation){
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('sottas-plan-annexes',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('files',{keyPath:'id'}).createIndex('scope','scope');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('files',mode),request=operation(tx.objectStore('files'));
   tx.oncomplete=()=>resolve(request?.result);
   tx.onabort=()=>reject(tx.error??request?.error);
  });
 }finally{db.close();}
}
export const readAnnexes=(project,id)=>storage('readonly',store=>store.index('scope').getAll(scope(project,id)))
 .then(records=>records.sort((a,b)=>a.added-b.added));
export async function copyAnnexes(project,from,to){
 const records=await readAnnexes(project,from);
 if(records.length)await storage('readwrite',store=>{
  for(const record of records)store.add({...record,id:crypto.randomUUID(),scope:scope(project,to)});
 });
 await copyNotes(project,from,to);
}
const dataURL=file=>new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>resolve(reader.result);
 reader.onerror=()=>reject(reader.error);
 reader.readAsDataURL(file);
});
async function pdfPage(pdf,n,pixelLimit,maxScale,intent){
 const page=await pdf.getPage(n),base=page.getViewport({scale:1});
 const scale=Math.min(maxScale,pixelLimit/Math.max(base.width,base.height));
 const viewport=page.getViewport({scale}),canvas=document.createElement('canvas');
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 try{
  await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport,intent}).promise;
  return {src:canvas.toDataURL('image/png'),landscape:base.width>base.height};
 }finally{canvas.width=canvas.height=0;page.cleanup();}
}
export const annexStyle='<style>@page annex-landscape{size:A4 landscape;margin:13mm}@page annex-portrait{size:A4 portrait;margin:13mm}.annex-print-page{break-before:page}.annex-print-page.landscape{page:annex-landscape}.annex-print-page.portrait{page:annex-portrait}.annex-print-page img{display:block;max-width:100%;max-height:230mm;object-fit:contain;margin:auto}.annex-print-page.landscape img{max-height:150mm}.annex-print-page p{white-space:pre-wrap;overflow-wrap:anywhere;margin:3mm 0}</style>';
export async function annexMarkup(project,id){
 const [records,notes]=await Promise.all([readAnnexes(project,id),notesMarkup(project,id,{heading:String(id).startsWith('drawing:')?'Notes des consignes au dessin':'Notes des annexes'})]);
 return notes+await annexRecordsMarkup(records);
}
export async function previewAnnexPDF(file,{detailed=false}={}){
 if(!isPDF(file))throw Error('Choisis un rapport PDF.');
 const {pdf,close}=await openPDF(file);
 try{return {...await pdfPage(pdf,1,detailed?3000:1000,detailed?4:1.5,'display'),pages:pdf.numPages};}
 finally{await close();}
}
export async function annexRecordsMarkup(records,{heading='Annexe'}={}){
 if(!records.length)return '';
 const detail=(label,value)=>value?.trim()?'<p><strong>'+label+'</strong> · '+esc(value)+'</p>':'';
 const pageMarkup=(record,i,n,count,src,landscape)=>'<section class="annex-print-page '+(landscape?'landscape':'portrait')+
  '"><h2>'+esc(heading)+' '+(i+1)+' · '+esc(record.file.name)+(count>1?' · Page '+n+' / '+count:'')+'</h2>'+
  (n===1?detail('Annotation',record.annotation)+detail('Commentaire',record.comment):'')+
  '<img src="'+esc(src)+'" alt="'+esc(record.file.name)+'"></section>';
 let output=annexStyle;
 for(const [i,record] of records.entries()){
  if(!isPDF(record.file)){
   const bitmap=await createImageBitmap(record.file);
   const landscape=bitmap.width>bitmap.height;
   bitmap.close();
   output+=pageMarkup(record,i,1,1,await dataURL(record.file),landscape);
   continue;
  }
  const {pdf,close}=await openPDF(record.file);
  try{
   for(let n=1;n<=pdf.numPages;n++){
    const {src,landscape}=await pdfPage(pdf,n,3600,3.3,'print');
    output+=pageMarkup(record,i,n,pdf.numPages,src,landscape);
   }
  }finally{await close();}
 }
 return output;
}

export async function addAnnexFiles(project,id,files){
   const batch=[];
   for(const file of files){
    let pages=null;
    if(isPDF(file)){
     const {pdf,close}=await openPDF(file);
     try{pages=pdf.numPages;}finally{await close();}
    }else if(types.includes(file.type)){
     const bitmap=await createImageBitmap(file);bitmap.close();
    }else throw Error('Format non pris en charge pour '+file.name+'.');
    batch.push({id:crypto.randomUUID(),scope:scope(project,id),added:Date.now(),file,pages,annotation:'',comment:''});
   }
   await storage('readwrite',store=>{for(const record of batch)store.put(record);});
 return batch;
}
export async function mountAnnexes(host,project,id,{heading='Plans et annexes',paste=false,notes=true}={}){
 if(notes){
  const files=document.createElement('div'),section=document.createElement('section'),editor=document.createElement('div');
  section.className='annex-notes-section';
  const title=document.createElement('h3');
  title.textContent=String(id).startsWith('drawing:')?'Notes des consignes au dessin':'Notes des annexes';
  section.append(title,editor);host.replaceChildren(files,section);
  mountCalculationNotes(editor,project,id).catch(error=>{if(editor.isConnected)editor.textContent='Impossible de charger les notes. '+error.message;});
  host=files;
 }
 let records=await readAnnexes(project,id),busy=false;
 const pages=new Map();
 if(!host.isConnected)return;
 function message(value){host.querySelector('[data-annex-status]').textContent=value;}
 function render(){
  host.innerHTML=(heading?'<h2>'+esc(heading)+'</h2>':'')+'<label class="field">Ajouter des plans PDF ou des images<input type="file" multiple accept="'+types.join(',')+
   '" data-annex-import></label>'+
   (paste?'<button type="button" class="compact annex-paste" data-annex-paste>Cliquer ici, puis coller (Ctrl+V / ⌘V)</button>':'')+
   '<p data-annex-status role="status"></p>'+
   (records.length?'<ul class="list">'+records.map(record=>'<li data-annex-id="'+esc(record.id)+'"><div class="row between"><strong>'+
    esc(record.file.name)+(record.pages?' · '+record.pages+' p.':'')+'</strong><div class="row"><button type="button" class="compact" data-annex-open>Ouvrir l’original</button>'+
    '<button type="button" class="compact" data-annex-remove>Retirer</button></div></div>'+
    '<figure style="margin:12px 0;max-width:540px"><div data-annex-viewport style="overflow:auto;max-height:390px"><img style="display:block;width:100%;height:auto" data-annex-preview alt="'+esc(record.file.name)+'"></div>'+
    '<figcaption class="row"><span data-annex-preview-caption aria-live="polite"></span>'+
    (record.pages>1?'<button type="button" class="compact" data-annex-page="-1" aria-label="Page précédente">Précédente</button>'+
     '<button type="button" class="compact" data-annex-page="1" aria-label="Page suivante">Suivante</button>':'')+'</figcaption></figure>'+
    '<label class="field">Annotation (repère, page ou détail)<input data-annex-field="annotation" value="'+esc(record.annotation)+'"></label>'+
    '<label class="field">Commentaire<textarea data-annex-field="comment" rows="2">'+esc(record.comment)+'</textarea></label></li>').join('')+
    '</ul>':'<p>Aucune annexe enregistrée.</p>');
  for(const row of host.querySelectorAll('[data-annex-id]')){
   const record=records.find(r=>r.id===row.dataset.annexId);
   if(record)preview(row,record);
   const view=row.querySelector('[data-annex-viewport]'),img=row.querySelector('[data-annex-preview]');
   let zoom=1;
   view.addEventListener('wheel',event=>{
    if(Math.abs(event.deltaX)<=Math.abs(event.deltaY))return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?view.clientWidth:1;
    const next=Math.max(1,Math.min(8,zoom*Math.exp(-Math.max(-240,Math.min(240,event.deltaX*unit))*.002)));
    const rect=view.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    const left=(view.scrollLeft+x)*next/zoom-x,top=(view.scrollTop+y)*next/zoom-y;
    zoom=next;img.style.width=zoom*100+'%';
    view.scrollTo(left,top);
   },{passive:false});
  }
 }
 async function preview(row,record){
  const img=row.querySelector('[data-annex-preview]'),caption=row.querySelector('[data-annex-preview-caption]');
  const n=pages.get(record.id)??1;
  caption.textContent=record.pages?'Page '+n+' / '+record.pages:'';
  for(const button of row.querySelectorAll('[data-annex-page]')){
   const next=n+Number(button.dataset.annexPage);
   button.disabled=next<1||next>record.pages;
  }
  try{
   let src;
   if(isPDF(record.file)){
    const {pdf,close}=await openPDF(record.file);
    try{({src}=await pdfPage(pdf,n,960,1.6,'display'));}finally{await close();}
   }else src=await dataURL(record.file);
   if(row.isConnected&&(pages.get(record.id)??1)===n)img.src=src;
  }catch{
   if(row.isConnected&&(pages.get(record.id)??1)===n)caption.textContent='Aperçu indisponible. Ouvre l’original.';
  }
 }
 async function add(files){
  if(busy)return;
  busy=true;message('Lecture des annexes…');
  try{
   const batch=await addAnnexFiles(project,id,files);
   records.push(...batch);
   if(host.isConnected){render();message('Annexes enregistrées.');}
  }catch(error){if(host.isConnected){render();message('Import interrompu. '+error.message);}}
  finally{busy=false;}
 }
 if(paste)host.addEventListener('paste',event=>{
  if(!event.target.closest('[data-annex-paste]'))return;
  event.preventDefault();
  if(busy)return;
  const files=[...(event.clipboardData?.files??[])];
  if(files.length)add(files);
  else message('Copie une image ou un PDF dans le presse-papiers, puis colle-le ici.');
 });
 host.onchange=async event=>{
  const input=event.target;
  if(input.matches('[data-annex-import]')){if(input.files.length)await add([...input.files]);return;}
  const key=input.dataset.annexField;
  if(!key)return;
  const record=records.find(r=>r.id===input.closest('[data-annex-id]').dataset.annexId);
  if(!record)return;
  record[key]=input.value;
  try{await storage('readwrite',store=>store.put(record));message('Commentaire et annotation enregistrés.');}
  catch(error){message('Enregistrement impossible. '+error.message);}
 };
 host.onclick=async event=>{
  const button=event.target.closest('button[data-annex-open],button[data-annex-remove],button[data-annex-page]');
  if(!button||busy)return;
  const row=button.closest('[data-annex-id]');
  const record=records.find(r=>r.id===row.dataset.annexId);
  if(!record)return;
  if(button.hasAttribute('data-annex-page')){
   const next=(pages.get(record.id)??1)+Number(button.dataset.annexPage);
   if(next>=1&&next<=record.pages){pages.set(record.id,next);await preview(row,record);}
   return;
  }
  if(button.hasAttribute('data-annex-open')){
   const url=URL.createObjectURL(record.file),link=document.createElement('a');
   link.href=url;link.target='_blank';link.rel='noopener';link.click();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   return;
  }
  try{await storage('readwrite',store=>store.delete(record.id));records=records.filter(r=>r!==record);render();}
  catch(error){message('Impossible de retirer cette annexe. '+error.message);}
 };
 render();
}
