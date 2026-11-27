import {formatToolbar,formatSelection,rememberFontSize} from './note-format.mjs';
import {esc} from './facade-report.mjs';
import {cleanNoteHtml,hasNoteContent,labelHtml,noteTextStyles} from './note-content.mjs';
import {prepareCoverImage} from './project-cover.mjs';
import {eraserHits,lassoHits,lassoContains,transformSketchPoint} from './note-sketch-geometry.mjs';

const W=900,textWidth=246,svgNS='http://www.w3.org/2000/svg';
const sketchHeight=sketch=>sketch.paper==='a4'?Math.round(W*297/210):420;
const clamp=(value,low,high)=>Math.min(Math.max(value,low),high);
const lineWidth=stroke=>Number(stroke.width)||3;
const pointsAttribute=points=>points.map(point=>point.join(',')).join(' ');
const toolNames={pen:'Stylo',eraser:'Gomme',lasso:'Lasso',text:'Texte'};
const tools=Object.entries(toolNames).map(([tool,name])=>'<button type="button" data-sketch-tool="'+tool+'" aria-pressed="'+(tool==='pen')+'">'+name+'</button>').join('');
const hints={pen:'Dessine à la souris, au doigt ou au stylet.',eraser:'Passe la gomme sur les traits à effacer.',lasso:'Entoure ou clique un élément. Tire les poignées pour agrandir ou pivoter.',text:'Clique à l’endroit où tu veux écrire.'};

function strokesMarkup(strokes){
 return strokes.map(s=>'<polyline fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+lineWidth(s)+'" stroke="'+esc(s.color)+'" points="'+esc(pointsAttribute(s.points))+'"/>').join('');
}
const rectCorners=(x,y,width,height)=>[[x,y],[x+width,y],[x+width,y+height],[x,y+height]];
const imageCenter=({x,y,width,height})=>[x+width/2,y+height/2];
const imageCorners=image=>rectCorners(image.x,image.y,image.width,image.height)
 .map(point=>transformSketchPoint(point,imageCenter(image),1,image.angle||0));
function printableImages(images){
 return (images??[]).filter(image=>/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(image.src));
}
function imagesMarkup(images){
 return printableImages(images)
  .map(image=>'<image href="'+esc(image.src)+'" x="'+image.x+'" y="'+image.y+'" width="'+image.width+'" height="'+image.height+
   '" transform="rotate('+(image.angle||0)+' '+imageCenter(image).join(' ')+')"/>').join('');
}
function drawing(sketch,index,interactive){
 const id='grid-'+index,H=sketchHeight(sketch);
 const labels=(sketch.labels??[]).filter(l=>hasNoteContent(labelHtml(l)));
 const annotations=labels.map(l=>'<g transform="translate('+l.x+' '+l.y+') rotate('+(l.angle||0)+') scale('+(l.scale||1)+')">'+
  '<foreignObject width="'+(l.width||textWidth)+'" height="'+H+'"><div class="sketch-label" xmlns="http://www.w3.org/1999/xhtml" style="font:19px/1.25 system-ui;white-space:pre-wrap;overflow-wrap:anywhere;color:#203c50"><style>'+noteTextStyles+'</style>'+labelHtml(l)+'</div></foreignObject></g>').join('');

 return '<svg class="note-pad" data-pad="'+index+'" aria-label="Croquis" '+(interactive?'tabindex="0"':'')+' viewBox="0 0 '+W+' '+H+'"><defs><pattern id="'+id+'" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#bdd1de"/></pattern></defs><rect data-paper width="'+W+'" height="'+H+'" fill="'+(sketch.grid?'url(#'+id+')':'white')+'"/><g data-images>'+imagesMarkup(sketch.images)+'</g><g data-ink>'+strokesMarkup(sketch.strokes)+'</g>'+
  (interactive?'<g data-selection-group visibility="hidden"><rect data-selection class="sketch-selection"/><line data-turn-line class="sketch-selection"/><circle r="10" data-transform="rotate"/><rect width="18" height="18" rx="2" data-transform="resize"/></g><polygon data-lasso class="sketch-selection"/>':annotations)+'</svg>';
}
export const createSketch=(paper='sketch')=>({type:'sketch',paper,strokes:[],labels:[],grid:false});
export const printSketch=(sketch,index)=>drawing(sketch,index,false);
export function printCroppedSketch(sketch,index){
 const H=sketchHeight(sketch);
 const template=document.createElement('template');
 template.innerHTML=printSketch(sketch,index);
 const svg=template.content.firstElementChild;
 let left=W,top=H,right=0,bottom=0;
 function include(x0,y0,x1=x0,y1=y0){
  if(![x0,y0,x1,y1].every(Number.isFinite))return;
  left=Math.min(left,x0);top=Math.min(top,y0);right=Math.max(right,x1);bottom=Math.max(bottom,y1);
 }
 for(const stroke of sketch.strokes){
  const radius=lineWidth(stroke)/2;
  for(const [x,y] of stroke.points)include(x-radius,y-radius,x+radius,y+radius);
 }
 for(const image of printableImages(sketch.images))for(const [x,y] of imageCorners(image))include(x,y);
 if(svg.querySelector('foreignObject')){
  const measure=document.createElement('div');
  Object.assign(measure.style,{position:'fixed',left:'-10000px',top:'0',visibility:'hidden',pointerEvents:'none'});
  measure.setAttribute('aria-hidden','true');
  measure.attachShadow({mode:'open'}).append(svg);
  svg.style.cssText='display:block;width:'+W+'px;height:'+H+'px';
  document.body.append(measure);
  try{
   const page=svg.getBoundingClientRect();
   const range=document.createRange();
   for(const label of svg.querySelectorAll('foreignObject .sketch-label')){
    range.selectNodeContents(label);
    const boxes=[range.getBoundingClientRect(),...Array.from(label.querySelectorAll('table,input'),el=>el.getBoundingClientRect())];
    for(const box of boxes)if(box.width&&box.height)
     include((box.left-page.left)*W/page.width,(box.top-page.top)*H/page.height,
      (box.right-page.left)*W/page.width,(box.bottom-page.top)*H/page.height);
   }
  }finally{measure.remove();}
 }
 if(left>=right||top>=bottom)return '';
 const margin=14;
 const x=clamp(Math.floor(left-margin),0,W),y=clamp(Math.floor(top-margin),0,H);
 const width=clamp(Math.ceil(right+margin),0,W)-x,height=clamp(Math.ceil(bottom+margin),0,H)-y;
 if(width<=0||height<=0)return '';
 svg.setAttribute('viewBox',[x,y,width,height].join(' '));
 svg.style.cssText='width:'+(width/W*100)+'%;height:auto';
 return svg.outerHTML;
}
export function sketchEditor(sketch,index,{below=true}={}){
 return '<section data-sketch="'+index+'"><div data-sketch-toolbar><div class="note-tools">'+tools+
  '<label>Couleur <input type="color" data-ink-color value="'+esc(sketch.penColor||'#203c50')+'"></label>'+
  '<label>Épaisseur <input type="number" aria-label="Épaisseur du stylo" min="1" max="30" step="1" data-ink-width value="'+(Number(sketch.penWidth)||3)+'"></label>'+
  '<label><input type="checkbox" data-grid '+(sketch.grid?'checked':'')+'> Quadrillage</label>'+
  '<button type="button" data-sketch-undo disabled>Annuler</button><button type="button" data-sketch-delete disabled>Supprimer la sélection</button></div>'+
  '<div class="note-tools"><button type="button" data-paste-sketch>Coller une image</button><label>Importer une image <input type="file" accept="image/png,image/jpeg,image/webp" multiple data-sketch-files></label><span data-sketch-message role="status"></span></div>'+
  '<div class="note-tools"><button type="button" data-note-format="bullets">Liste à puces</button><button type="button" data-note-format="numbers">Liste numérotée</button><label>Lignes <input type="number" min="1" max="50" value="3" data-table-rows required></label><label>Colonnes <input type="number" min="1" max="20" value="3" data-table-columns required></label><button type="button" data-note-format="table">Insérer un tableau</button><button type="button" data-note-format="check">Ajouter une case à cocher</button></div>'+
  formatToolbar()+
  '<div class="note-tools"><button type="button" data-select-all>Tout sélectionner</button><button type="button" data-step-scale="0.9" disabled>Réduire</button><button type="button" data-step-scale="1.1" disabled>Agrandir</button><button type="button" data-step-angle="-15" disabled>Pivoter à gauche</button><button type="button" data-step-angle="15" disabled>Pivoter à droite</button></div>'+
  '<p class="sketch-hint" data-sketch-hint>'+hints.pen+'</p></div><div class="sketch-board '+(sketch.paper==='a4'?'sketch-a4':'')+'" data-tool="pen">'+drawing(sketch,index,true)+'<div data-labels class="sketch-labels"></div></div>'+
  (below?'<button type="button" data-text-below="'+index+'">Écrire sous le croquis</button>':'')+'</section>';
}

export function bindSketch(section,sketch,save,history){
 sketch.labels=(sketch.labels??[]).filter(label=>hasNoteContent(labelHtml(label)));
 sketch.images??=[];
 const H=sketchHeight(sketch);
 const toolbar=section.querySelector('[data-sketch-toolbar]');
 const board=section.querySelector('.sketch-board'),svg=board.querySelector('svg'),layer=svg.querySelector('[data-ink]');
 const imagesLayer=svg.querySelector('[data-images]');
 const labels=section.querySelector('[data-labels]'),outline=svg.querySelector('[data-selection]'),lasso=svg.querySelector('[data-lasso]');
 const selectionGroup=svg.querySelector('[data-selection-group]'),turnLine=svg.querySelector('[data-turn-line]');
 const turnHandle=svg.querySelector('[data-transform="rotate"]'),resizeHandle=svg.querySelector('[data-transform="resize"]');
 const undo=toolbar.querySelector('[data-sketch-undo]'),remove=toolbar.querySelector('[data-sketch-delete]');
 const adjustments=toolbar.querySelectorAll('[data-step-angle],[data-step-scale]');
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
  if(board.clientHeight>0&&!label.angle&&!label.scale){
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
   box.style.transform='rotate('+(label.angle||0)+'deg) scale('+(label.scale||1)+')';
   box.contentEditable=tool==='text'?'true':'false';box.tabIndex=tool==='text'?0:-1;
   if(rebuild)fitLabel(box,label);
  }
 }
 function labelCorners(label){
  const box=textBoxes()[sketch.labels.indexOf(label)];
  const height=clamp(box.scrollHeight*H/Math.max(1,board.clientHeight),26,H);
  const {x,y}=label,width=label.width||textWidth;
  return rectCorners(x,y,width,height).map(point=>transformSketchPoint(point,[x,y],label.scale||1,label.angle||0));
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
  for(const button of adjustments)button.disabled=!box;
  selectionGroup.setAttribute('visibility',box?'visible':'hidden');
  if(!box)return;
  const [x,y,right,bottom]=box,middle=(x+right)/2,turnY=y<35?bottom+24:y-24;
  const attrs=(element,values)=>Object.entries(values).forEach(([key,value])=>element.setAttribute(key,value));
  attrs(outline,{x:x-5,y:y-5,width:right-x+10,height:bottom-y+10});
  attrs(turnLine,{x1:middle,y1:y<35?bottom:y,x2:middle,y2:turnY});
  attrs(turnHandle,{cx:middle,cy:turnY});
  attrs(resizeHandle,{x:right-4,y:bottom-4});
 }
 function clearSelection(){selected={lines:[],labels:[],images:[]};showSelection();}
 function redraw(){layer.innerHTML=strokesMarkup(sketch.strokes);imagesLayer.innerHTML=imagesMarkup(sketch.images);}
 function selectionBasis(box){
  const [left,top,right,bottom]=box;
  return {
   center:[(left+right)/2,(top+bottom)/2],
   maximumScale:Math.min(5,W/Math.max(1,right-left),H/Math.max(1,bottom-top)),
   lines:selected.lines.map(ref=>({ref,points:ref.points,width:lineWidth(ref)})),
   labels:selected.labels.map(ref=>({ref,x:ref.x,y:ref.y,angle:ref.angle||0,scale:ref.scale||1})),
   images:selected.images.map(ref=>({ref,center:imageCenter(ref),width:ref.width,height:ref.height,angle:ref.angle||0}))
  };
 }
 function translateSelection(dx,dy){
  for(const line of selected.lines)line.points=line.points.map(([x,y])=>[x+dx,y+dy]);
  for(const item of [...selected.labels,...selected.images]){item.x+=dx;item.y+=dy;}
 }
 function transformSelection(basis,factor,angle){
  factor=clamp(factor,.15,basis.maximumScale);
  const apply=point=>transformSketchPoint(point,basis.center,factor,angle);
  const rotation=value=>((value+angle)%360+360)%360;
  for(const line of basis.lines){
   line.ref.points=line.points.map(apply);line.ref.width=line.width*factor;
  }
  for(const label of basis.labels){
   [label.ref.x,label.ref.y]=apply([label.x,label.y]);
   label.ref.angle=rotation(label.angle);label.ref.scale=label.scale*factor;
  }
  for(const image of basis.images){
   const [x,y]=apply(image.center),width=image.width*factor,height=image.height*factor;
   Object.assign(image.ref,{x:x-width/2,y:y-height/2,width,height,angle:rotation(image.angle)});
  }
  const [left,top,right,bottom]=bounds();
  const offset=(min,max,limit)=>max-min>limit?(limit-min-max)/2:min<0?-min:max>limit?limit-max:0;
  translateSelection(offset(left,right,W),offset(top,bottom,H));
  redraw();layoutLabels();showSelection();
 }
 function hitSelection(point){
  const around=rectCorners(point[0]-8,point[1]-8,16,16);
  const label=sketch.labels.findLast(item=>lassoHits(labelCorners(item),around,true));
  const line=sketch.strokes.findLast(item=>eraserHits(item.points,point,point,12+lineWidth(item)/2));
  const image=sketch.images.findLast(item=>lassoHits(imageCorners(item),around,true));
  if(label)selected.labels=[label];
  else if(line)selected.lines=[line];
  else if(image)selected.images=[image];
 }
 function discardEmpty(){
  const boxes=[...textBoxes()];
  let changed=false;
  sketch.labels=sketch.labels.filter((label,index)=>{
   if(hasNoteContent(labelHtml(label)))return true;
   const box=boxes[index];
   if(caret?.box===box)caret=null;
   box?.remove();changed=true;return false;
  });
  if(changed)save();
 }
 labels.addEventListener('focusout',event=>{
  const next=event.relatedTarget;
  if(next&&(labels.contains(next)||toolbar.contains(next)))return;
  queueMicrotask(()=>{
   if(section.isConnected&&!labels.contains(document.activeElement)&&!toolbar.contains(document.activeElement))discardEmpty();
  });
 });
 function setTool(next){
  if(next!=='text')discardEmpty();
  pendingFormat=null;tool=next;board.dataset.tool=tool;clearSelection();layoutLabels();
  toolbar.querySelector('[data-sketch-hint]').textContent=hints[tool];
  for(const button of toolbar.querySelectorAll('[data-sketch-tool]'))button.setAttribute('aria-pressed',button.dataset.sketchTool===tool);
 }
 for(const button of toolbar.querySelectorAll('[data-sketch-tool]'))button.onclick=()=>setTool(button.dataset.sketchTool);
 toolbar.querySelector('[data-select-all]').onclick=()=>{
  setTool('lasso');
  selected={lines:[...sketch.strokes],images:[...sketch.images],labels:[...sketch.labels]};
  showSelection();
 };
 for(const button of adjustments)button.onclick=()=>{
  const box=bounds();if(!box||gesture)return;
  const before=snapshot();
  transformSelection(selectionBasis(box),Number(button.dataset.stepScale)||1,Number(button.dataset.stepAngle)||0);
  commit(before);
 };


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
  else{pendingFormat=format;toolbar.querySelector('[data-sketch-hint]').textContent='Clique sur la page pour placer le texte.';svg.focus();}
 }
 for(const button of toolbar.querySelectorAll('[data-note-format]'))button.onclick=()=>{
  const type=button.dataset.noteFormat,rows=toolbar.querySelector('[data-table-rows]'),columns=toolbar.querySelector('[data-table-columns]');
  if(type==='table'&&(!rows.reportValidity()||!columns.reportValidity()))return;
  requestFormat({type,rows:Number(rows.value),columns:Number(columns.value)});
 };
 for(const field of toolbar.querySelectorAll('[data-note-command]'))field.onchange=()=>{
  if(!field.value)return;
  requestFormat({type:field.dataset.noteCommand,value:field.value});
 };
 toolbar.querySelector('[data-ink-width]').onchange=e=>{
  sketch.penWidth=clamp(Math.round(e.target.valueAsNumber||3),1,30);e.target.value=sketch.penWidth;save();
 };
 toolbar.querySelector('[data-ink-color]').oninput=e=>{sketch.penColor=e.target.value;save();};
 toolbar.querySelector('[data-grid]').onchange=e=>{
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


 const message=toolbar.querySelector('[data-sketch-message]');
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
 toolbar.querySelector('[data-sketch-files]').onchange=event=>{
  const input=event.target;importImages([...input.files]);input.value='';
 };
 toolbar.querySelector('[data-paste-sketch]').onclick=async()=>{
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
   const format=pendingFormat;pendingFormat=null;discardEmpty();
   const label={x:Math.min(p[0],W-textWidth-5),y:Math.min(p[1],H-34),html:''};
   const before=snapshot();
   sketch.labels.push(label);layoutLabels(true);
   history.push(before);if(history.length>25)history.shift();undo.disabled=false;
   const box=[...textBoxes()].at(-1);
   toolbar.querySelector('[data-sketch-hint]').textContent=hints.text;
   if(format)applyFormat(box,format);
   else box.focus();
   return;
  }
  const box=bounds();
  const adjusting=e.target.closest('[data-transform]')?.dataset.transform;
  const moving=tool==='lasso'&&box&&p[0]>=box[0]-5&&p[0]<=box[2]+5&&p[1]>=box[1]-5&&p[1]<=box[3]+5;
  svg.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,mode:adjusting|| (moving?'move':tool),start:p,prev:p};
  if(adjusting){
   gesture.before=snapshot();gesture.basis=selectionBasis(box);
  }else if(moving){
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
  }else if(mode==='rotate'||mode==='resize'){
   const [cx,cy]=gesture.basis.center;
   const delta=point=>[point[0]-cx,point[1]-cy];
   const heading=point=>Math.atan2(point[1]-cy,point[0]-cx);
   const factor=mode==='resize'?Math.hypot(...delta(p))/Math.max(1,Math.hypot(...delta(gesture.start))):1;
   const angle=mode==='rotate'?(heading(p)-heading(gesture.start))*180/Math.PI:0;
   gesture.changed=Boolean(angle||factor!==1);transformSelection(gesture.basis,factor,angle);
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
    if(finished.points.every(p=>Math.hypot(p[0]-finished.start[0],p[1]-finished.start[1])<8))hitSelection(finished.start);
    else{
     selected.lines=sketch.strokes.filter(s=>lassoHits(s.points,finished.points));
     selected.labels=sketch.labels.filter(l=>lassoHits(labelCorners(l),finished.points,true));
     selected.images=sketch.images.filter(image=>lassoContains(imageCorners(image),finished.points));
    }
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
 return {toolbar,board,preferences:()=>({tool,penColor:sketch.penColor,penWidth:sketch.penWidth,grid:sketch.grid}),setTool};
}

