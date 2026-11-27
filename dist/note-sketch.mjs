import {formatToolbar,formatSelection,rememberFontSize} from './note-format.mjs';
import {esc} from './facade-report.mjs';
import {cleanNoteHtml,labelHtml,noteTextStyles} from './note-content.mjs';
import {prepareCoverImage} from './project-cover.mjs';
import {eraserHits,lassoHits,lassoContains} from './note-sketch-geometry.mjs';

const W=900,textWidth=246,svgNS='http://www.w3.org/2000/svg';
const sketchHeight=sketch=>sketch.paper==='a4'?Math.round(W*297/210):420;
const clamp=(value,low,high)=>Math.min(Math.max(value,low),high);
const lineWidth=stroke=>Number(stroke.width)||3;
const pointsAttribute=points=>points.map(point=>point.join(',')).join(' ');
const toolNames={pen:'Stylo',eraser:'Gomme',lasso:'Lasso',text:'Texte'};
const tools=Object.entries(toolNames).map(([tool,name])=>'<button type="button" data-sketch-tool="'+tool+'" aria-pressed="'+(tool==='pen')+'">'+name+'</button>').join('');
const hints={pen:'Dessine à la souris, au doigt ou au stylet.',eraser:'Passe la gomme sur les traits à effacer.',lasso:'Entoure des traits et du texte, puis fais glisser la sélection.',text:'Clique à l’endroit où tu veux écrire.'};

function strokesMarkup(strokes){
 return strokes.map(s=>'<polyline fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+lineWidth(s)+'" stroke="'+esc(s.color)+'" points="'+esc(pointsAttribute(s.points))+'"/>').join('');
}
function imagesMarkup(images){
 return (images??[]).filter(image=>/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(image.src))
  .map(image=>'<image href="'+esc(image.src)+'" x="'+image.x+'" y="'+image.y+'" width="'+image.width+'" height="'+image.height+'"/>').join('');
}
const imageCorners=({x,y,width,height})=>[[x,y],[x+width,y],[x+width,y+height],[x,y+height]];
function drawing(sketch,index,interactive){
 const id='grid-'+index,H=sketchHeight(sketch);
 const labels=(sketch.labels??[]).filter(l=>labelHtml(l).trim());
 const annotations=labels.map(l=>'<foreignObject x="'+l.x+'" y="'+l.y+'" width="'+(l.width||textWidth)+'" height="'+(H-l.y)+'"><div class="sketch-label" xmlns="http://www.w3.org/1999/xhtml" style="font:19px/1.25 system-ui;white-space:pre-wrap;overflow-wrap:anywhere;color:#203c50"><style>'+noteTextStyles+'</style>'+labelHtml(l)+'</div></foreignObject>').join('');
 return '<svg class="note-pad" data-pad="'+index+'" aria-label="Croquis" '+(interactive?'tabindex="0"':'')+' viewBox="0 0 '+W+' '+H+'"><defs><pattern id="'+id+'" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#bdd1de"/></pattern></defs><rect data-paper width="'+W+'" height="'+H+'" fill="'+(sketch.grid?'url(#'+id+')':'white')+'"/><g data-images>'+imagesMarkup(sketch.images)+'</g><g data-ink>'+strokesMarkup(sketch.strokes)+'</g>'+
  (interactive?'<rect data-selection class="sketch-selection" visibility="hidden"/><polygon data-lasso class="sketch-selection"/>':annotations)+'</svg>';
}
export const createSketch=(paper='sketch')=>({type:'sketch',paper,strokes:[],labels:[],grid:false});
export const printSketch=(sketch,index)=>drawing(sketch,index,false);
export function sketchEditor(sketch,index,{below=true}={}){
 return '<section data-sketch="'+index+'"><div class="note-tools">'+tools+
  '<label>Couleur <input type="color" data-ink-color value="'+esc(sketch.penColor||'#203c50')+'"></label>'+
  '<label>Épaisseur <input type="number" aria-label="Épaisseur du stylo" min="1" max="30" step="1" data-ink-width value="'+(Number(sketch.penWidth)||3)+'"></label>'+
  '<label><input type="checkbox" data-grid '+(sketch.grid?'checked':'')+'> Quadrillage</label>'+
  '<button type="button" data-sketch-undo disabled>Annuler</button><button type="button" data-sketch-delete disabled>Supprimer la sélection</button></div>'+
  '<div class="note-tools"><button type="button" data-paste-sketch>Coller une image</button><label>Importer une image <input type="file" accept="image/png,image/jpeg,image/webp" multiple data-sketch-files></label><span data-sketch-message role="status"></span></div>'+
  '<div class="note-tools"><button type="button" data-note-format="bullets">Liste à puces</button><button type="button" data-note-format="numbers">Liste numérotée</button><label>Lignes <input type="number" min="1" max="50" value="3" data-table-rows required></label><label>Colonnes <input type="number" min="1" max="20" value="3" data-table-columns required></label><button type="button" data-note-format="table">Insérer un tableau</button><button type="button" data-note-format="check">Ajouter une case à cocher</button></div>'+
  formatToolbar()+
  '<p class="sketch-hint" data-sketch-hint>'+hints.pen+'</p><div class="sketch-board '+(sketch.paper==='a4'?'sketch-a4':'')+'" data-tool="pen">'+drawing(sketch,index,true)+'<div data-labels class="sketch-labels"></div></div>'+
  (below?'<button type="button" data-text-below="'+index+'">Écrire sous le croquis</button>':'')+'</section>';
}

export function bindSketch(section,sketch,save,history){
 sketch.labels??=[];
 sketch.images??=[];
 const H=sketchHeight(sketch);
 const board=section.querySelector('.sketch-board'),svg=board.querySelector('svg'),layer=svg.querySelector('[data-ink]');
 const imagesLayer=svg.querySelector('[data-images]');
 const labels=section.querySelector('[data-labels]'),outline=svg.querySelector('[data-selection]'),lasso=svg.querySelector('[data-lasso]');
 const undo=section.querySelector('[data-sketch-undo]'),remove=section.querySelector('[data-sketch-delete]');
 const textBoxes=()=>labels.querySelectorAll('.sketch-label');
 const fontSizes=new WeakMap();
 let tool='pen',gesture,importing=false,caret,pendingFormat,selected={lines:[],labels:[],images:[]};

 const snapshot=()=>structuredClone({strokes:sketch.strokes,labels:sketch.labels,images:sketch.images});
 function commit(before){
  history.push(before);
  if(history.length>25)history.shift();
  undo.disabled=false;
  save();
 }
 function fitLabel(box,label){
  box.style.height='0';
  const height=Math.min(board.clientHeight,Math.max(box.scrollHeight,parseFloat(getComputedStyle(box).lineHeight)||16));
  box.style.height=height+'px';
  if(board.clientHeight>0){
   label.y=clamp(label.y,0,H-height*H/board.clientHeight);
   box.style.top=label.y/H*100+'%';
  }
 }
 function layoutLabels(rebuild=false){
  if(rebuild){caret=null;labels.replaceChildren(...sketch.labels.map(label=>{
   const box=document.createElement('div');
   box.className='sketch-label';box.setAttribute('aria-label','Texte du croquis');
   box.setAttribute('role','textbox');box.setAttribute('aria-multiline','true');
   box.innerHTML=labelHtml(label)||'<br>';
   function updateText(){
    rememberFontSize(box,fontSizes.get(box));
    label.html=cleanNoteHtml(box.innerHTML);delete label.text;
    fitLabel(box,label);save();
   }
   box.oninput=event=>{if(!event.target.matches('input[type="checkbox"]'))updateText();};
   box.onchange=event=>{
    if(!event.target.matches('input[type="checkbox"]'))return;
    event.target.toggleAttribute('checked',event.target.checked);
    updateText();
   };
   box.onpaste=event=>{
    if([...event.clipboardData.files].some(file=>file.type.startsWith('image/')))return;
    event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));
   };
   return box;
  }));}
  for(const [i,box] of textBoxes().entries()){
   const label=sketch.labels[i],{x,y}=label;box.style.left=x/W*100+'%';box.style.top=y/H*100+'%';
   box.style.width=(label.width||textWidth)/W*100+'%';
   box.contentEditable=tool==='text'?'true':'false';box.tabIndex=tool==='text'?0:-1;
   if(rebuild)fitLabel(box,label);
  }
 }
 function labelCorners(label){
  const box=textBoxes()[sketch.labels.indexOf(label)];
  const height=Math.min(H-label.y,Math.max(26,box.scrollHeight*H/board.clientHeight));
  const {x,y}=label,width=label.width||textWidth;
  return [[x,y],[x+width,y],[x+width,y+height],[x,y+height]];
 }
 function bounds(){
  let box=null;
  function include([x,y]){
   if(!box)box=[x,y,x,y];
   else{box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);}
  }
  for(const line of selected.lines)line.points.forEach(include);
  for(const label of selected.labels)labelCorners(label).forEach(include);
  for(const image of selected.images)imageCorners(image).forEach(include);
  return box;
 }
 function showSelection(){
  const box=bounds();remove.disabled=!box;
  outline.setAttribute('visibility',box?'visible':'hidden');
  if(!box)return;
  const [x,y,right,bottom]=box;
  outline.setAttribute('x',x-5);outline.setAttribute('y',y-5);
  outline.setAttribute('width',right-x+10);outline.setAttribute('height',bottom-y+10);
 }
 function clearSelection(){selected={lines:[],labels:[],images:[]};showSelection();}
 function redraw(){layer.innerHTML=strokesMarkup(sketch.strokes);imagesLayer.innerHTML=imagesMarkup(sketch.images);}
 function setTool(next){
  pendingFormat=null;tool=next;board.dataset.tool=tool;clearSelection();layoutLabels();
  section.querySelector('[data-sketch-hint]').textContent=hints[tool];
  for(const button of section.querySelectorAll('[data-sketch-tool]'))button.setAttribute('aria-pressed',button.dataset.sketchTool===tool);
 }
 for(const button of section.querySelectorAll('[data-sketch-tool]'))button.onclick=()=>setTool(button.dataset.sketchTool);

 function rememberCaret(){
  const selection=getSelection(),box=(selection.anchorNode?.parentElement?.closest('.sketch-label')??selection.anchorNode?.closest?.('.sketch-label'));
  if(selection.rangeCount&&box&&labels.contains(box)&&box.contains(selection.focusNode))caret={box,range:selection.getRangeAt(0).cloneRange()};
 }
 for(const event of ['keyup','pointerup','focusout'])labels.addEventListener(event,rememberCaret);
 function applyFormat(box,format,range){
  const label=sketch.labels[[...textBoxes()].indexOf(box)];
  if(format.type==='table'){
   label.width=clamp(Math.max(label.width||textWidth,format.columns*56),textWidth,W-30);
   label.x=Math.min(label.x,W-label.width-6);layoutLabels();
  }
  box.focus();
  const selection=getSelection();
  if(!range){range=document.createRange();range.selectNodeContents(box);range.collapse(box.innerHTML==='<br>');}
  selection.removeAllRanges();selection.addRange(range);
  if(format.type==='table'){
   const row='<tr>'+'<td><br></td>'.repeat(format.columns)+'</tr>';
   document.execCommand('insertHTML',false,'<table><tbody>'+row.repeat(format.rows)+'</tbody></table><div><br></div>');
   const cell=box.querySelector('td');
   if(cell){range.selectNodeContents(cell);range.collapse(true);selection.removeAllRanges();selection.addRange(range);}
  }else if(format.type==='check')document.execCommand('insertHTML',false,'<input type="checkbox"> ');
  else if(format.type==='bullets'||format.type==='numbers')document.execCommand(format.type==='bullets'?'insertUnorderedList':'insertOrderedList');
  else{
   if(format.type==='fontSize')fontSizes.set(box,format.value);
   formatSelection(format);
  }
  box.oninput({target:box});rememberCaret();
 }
 function requestFormat(format){
  setTool('text');
  if(caret?.box.isConnected)applyFormat(caret.box,format,caret.range);
  else{pendingFormat=format;section.querySelector('[data-sketch-hint]').textContent='Clique sur la page pour placer le texte.';svg.focus();}
 }
 for(const button of section.querySelectorAll('[data-note-format]'))button.onclick=()=>{
  const type=button.dataset.noteFormat,rows=section.querySelector('[data-table-rows]'),columns=section.querySelector('[data-table-columns]');
  if(type==='table'&&(!rows.reportValidity()||!columns.reportValidity()))return;
  requestFormat({type,rows:Number(rows.value),columns:Number(columns.value)});
 };
 for(const field of section.querySelectorAll('[data-note-command]'))field.onchange=()=>{
  if(!field.value)return;
  requestFormat({type:field.dataset.noteCommand,value:field.value});
 };
 section.querySelector('[data-ink-width]').onchange=e=>{
  sketch.penWidth=clamp(Math.round(e.target.valueAsNumber||3),1,30);e.target.value=sketch.penWidth;save();
 };
 section.querySelector('[data-ink-color]').oninput=e=>{sketch.penColor=e.target.value;save();};
 section.querySelector('[data-grid]').onchange=e=>{
  sketch.grid=e.target.checked;
  svg.querySelector('[data-paper]').setAttribute('fill',sketch.grid?'url(#grid-'+svg.dataset.pad+')':'white');save();
 };
 undo.disabled=!history.length;
 undo.onclick=()=>{
  const last=history.pop();if(!last)return;
  Object.assign(sketch,last);clearSelection();redraw();layoutLabels(true);
  undo.disabled=!history.length;save();
 };
 remove.onclick=()=>{
  const before=snapshot();
  sketch.strokes=sketch.strokes.filter(line=>!selected.lines.includes(line));
  sketch.labels=sketch.labels.filter(label=>!selected.labels.includes(label));
  sketch.images=sketch.images.filter(image=>!selected.images.includes(image));
  clearSelection();redraw();layoutLabels(true);commit(before);
 };


 const message=section.querySelector('[data-sketch-message]');
 async function importImages(files){
  if(importing||gesture||!files.length)return;
  importing=true;message.textContent='Préparation de l’image…';
  try{
   const batch=[];
   for(const file of files){
    const src=await prepareCoverImage(file);
    const image=new Image();image.src=src;await image.decode();
    const scale=Math.min(760/image.naturalWidth,(sketch.paper==='a4'?H-100:350)/image.naturalHeight);
    const width=Math.round(image.naturalWidth*scale),height=Math.round(image.naturalHeight*scale);
    const offset=12*((sketch.images.length+batch.length)%4);
    batch.push({src,x:Math.round((W-width)/2)+offset,y:Math.round((H-height)/2)-offset,width,height});
   }
   if(!section.isConnected)return;
   const before=snapshot();
   sketch.images.push(...batch);redraw();setTool('pen');commit(before);
   message.textContent=batch.length===1?'Image ajoutée.':'Images ajoutées.';
  }catch(error){message.textContent=error.message||'Lecture de l’image impossible.';}
  finally{importing=false;}
 }
 section.onpaste=event=>{
  const files=[...event.clipboardData.files].filter(file=>file.type.startsWith('image/'));
  if(!files.length)return;
  event.preventDefault();event.stopPropagation();svg.focus();importImages(files);
 };
 section.querySelector('[data-sketch-files]').onchange=event=>{
  const input=event.target;importImages([...input.files]);input.value='';
 };
 section.querySelector('[data-paste-sketch]').onclick=async()=>{
  svg.focus();
  message.textContent='Colle l’image dans le croquis (Ctrl+V / ⌘V).';
  if(!navigator.clipboard?.read)return;
  try{
   const clipboard=await navigator.clipboard.read(),files=[];
   for(const item of clipboard){
    const type=item.types.find(type=>['image/png','image/jpeg','image/webp'].includes(type));
    if(type)files.push(await item.getType(type));
   }
   await importImages(files);
  }catch{}
 };
 function local(e){
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [clamp(Math.round(p.x),0,W),clamp(Math.round(p.y),0,H)];
 }
 function erase(a,b){
  const kept=sketch.strokes.filter(s=>!eraserHits(s.points,a,b,12+lineWidth(s)/2));
  if(kept.length===sketch.strokes.length)return;
  sketch.strokes=kept;gesture.changed=true;redraw();
 }
 svg.onpointerdown=e=>{
  if(gesture||importing||e.button!==0)return;
  svg.focus({preventScroll:true});
  e.preventDefault();
  const p=local(e);
  if(tool==='text'){
   const format=pendingFormat;pendingFormat=null;
   const label={x:Math.min(p[0],W-textWidth-5),y:Math.min(p[1],H-34),html:''};
   const before=snapshot();
   sketch.labels.push(label);layoutLabels(true);commit(before);
   const box=[...textBoxes()].at(-1);
   section.querySelector('[data-sketch-hint]').textContent=hints.text;
   if(format)applyFormat(box,format);
   else box.focus();
   return;
  }
  const box=bounds();
  const moving=tool==='lasso'&&box&&p[0]>=box[0]-5&&p[0]<=box[2]+5&&p[1]>=box[1]-5&&p[1]<=box[3]+5;
  svg.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,mode:moving?'move':tool,start:p,prev:p};
  if(moving){
   gesture.box=box;gesture.before=snapshot();
   gesture.lines=selected.lines.map(s=>[s,s.points]);
   gesture.labels=[...selected.labels,...selected.images].map(l=>[l,l.x,l.y]);
  }else if(tool==='lasso'){
   clearSelection();gesture.points=[p];lasso.setAttribute('points',pointsAttribute(gesture.points));
  }else if(tool==='eraser'){
   gesture.before=snapshot();erase(p,p);
  }else{
   gesture.before=snapshot();
   const line={color:sketch.penColor||'#203c50',width:sketch.penWidth||3,points:[p,[p[0]+.01,p[1]]]};
   const element=document.createElementNS(svgNS,'polyline');
   for(const [key,value] of Object.entries({fill:'none',stroke:line.color,'stroke-width':line.width,'stroke-linecap':'round','stroke-linejoin':'round',points:pointsAttribute(line.points)}))element.setAttribute(key,value);
   sketch.strokes.push(line);layer.append(element);
   gesture.line=line;gesture.element=element;gesture.changed=true;
  }
 };
 svg.onpointermove=e=>{
  if(gesture?.id!==e.pointerId)return;
  const p=local(e),{mode}=gesture;
  if(mode==='move'){
   const [left,top,right,bottom]=gesture.box;
   const dx=clamp(p[0]-gesture.start[0],-left,W-right),dy=clamp(p[1]-gesture.start[1],-top,H-bottom);
   for(const [s,points] of gesture.lines)s.points=points.map(([x,y])=>[x+dx,y+dy]);
   for(const [label,x,y] of gesture.labels){label.x=x+dx;label.y=y+dy;}
   gesture.changed=Boolean(dx||dy);redraw();layoutLabels();showSelection();
  }else if(mode==='lasso'){
   gesture.points.push(p);lasso.setAttribute('points',pointsAttribute(gesture.points));
  }else if(mode==='eraser'){
   erase(gesture.prev,p);
  }else{
   const pt=svg.createSVGPoint();[pt.x,pt.y]=p;
   gesture.line.points.push(p);gesture.element.points.appendItem(pt);
  }
  gesture.prev=p;
 };
 svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=e=>{
  if(gesture?.id!==e.pointerId)return;
  const finished=gesture;gesture=null;
  if(finished.mode==='lasso'){
   lasso.removeAttribute('points');
   if(e.type==='pointerup'){
    selected.lines=sketch.strokes.filter(s=>lassoHits(s.points,finished.points));
    selected.labels=sketch.labels.filter(l=>lassoHits(labelCorners(l),finished.points,true));
    selected.images=sketch.images.filter(image=>lassoContains(imageCorners(image),finished.points));
    showSelection();
   }
  }else if(finished.changed)commit(finished.before);
 };
 const observer=new ResizeObserver(()=>{
  if(!section.isConnected){observer.disconnect();return;}
  for(const [i,box] of textBoxes().entries())fitLabel(box,sketch.labels[i]);
  showSelection();
 });
 observer.observe(board);
 layoutLabels(true);
}

