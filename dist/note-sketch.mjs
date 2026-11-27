import {esc} from './facade-report.mjs';
import {eraserHits,lassoHits} from './note-sketch-geometry.mjs';

const W=900,H=420,textWidth=246,svgNS='http://www.w3.org/2000/svg';
const clamp=(value,low,high)=>Math.min(Math.max(value,low),high);
const lineWidth=stroke=>Number(stroke.width)||3;
const pointsAttribute=points=>points.map(point=>point.join(',')).join(' ');
const toolNames={pen:'Stylo',eraser:'Gomme',lasso:'Lasso',text:'Texte'};
const tools=Object.entries(toolNames).map(([tool,name])=>'<button type="button" data-sketch-tool="'+tool+'" aria-pressed="'+(tool==='pen')+'">'+name+'</button>').join('');
const hints={pen:'Dessine à la souris, au doigt ou au stylet.',eraser:'Passe la gomme sur les traits à effacer.',lasso:'Entoure des traits et du texte, puis fais glisser la sélection.',text:'Clique à l’endroit où tu veux écrire.'};

function strokesMarkup(strokes){
 return strokes.map(s=>'<polyline fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+lineWidth(s)+'" stroke="'+esc(s.color)+'" points="'+esc(pointsAttribute(s.points))+'"/>').join('');
}
function drawing(sketch,index,interactive){
 const id='grid-'+index;
 const labels=(sketch.labels??[]).filter(l=>l.text.trim());
 const annotations=labels.map(l=>'<foreignObject x="'+l.x+'" y="'+l.y+'" width="'+textWidth+'" height="'+(H-l.y)+'"><div xmlns="http://www.w3.org/1999/xhtml" style="font:19px/1.25 system-ui;white-space:pre-wrap;overflow-wrap:anywhere;color:#203c50">'+esc(l.text)+'</div></foreignObject>').join('');
 return '<svg class="note-pad" data-pad="'+index+'" aria-label="Croquis" viewBox="0 0 '+W+' '+H+'"><defs><pattern id="'+id+'" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#bdd1de"/></pattern></defs><rect data-paper width="'+W+'" height="'+H+'" fill="'+(sketch.grid?'url(#'+id+')':'white')+'"/><g data-ink>'+strokesMarkup(sketch.strokes)+'</g>'+
  (interactive?'<rect data-selection class="sketch-selection" visibility="hidden"/><polygon data-lasso class="sketch-selection"/>':annotations)+'</svg>';
}
export const printSketch=(sketch,index)=>drawing(sketch,index,false);
export function sketchEditor(sketch,index){
 return '<section data-sketch="'+index+'"><div class="note-tools">'+tools+
  '<label>Couleur <input type="color" data-ink-color value="'+esc(sketch.penColor||'#203c50')+'"></label>'+
  '<label>Épaisseur <input type="number" aria-label="Épaisseur du stylo" min="1" max="30" step="1" data-ink-width value="'+(Number(sketch.penWidth)||3)+'"></label>'+
  '<label><input type="checkbox" data-grid '+(sketch.grid?'checked':'')+'> Quadrillage</label>'+
  '<button type="button" data-sketch-undo disabled>Annuler</button><button type="button" data-sketch-delete disabled>Supprimer la sélection</button></div>'+
  '<p class="sketch-hint" data-sketch-hint>'+hints.pen+'</p><div class="sketch-board" data-tool="pen">'+drawing(sketch,index,true)+'<div data-labels class="sketch-labels"></div></div>'+
  '<button type="button" data-text-below="'+index+'">Écrire sous le croquis</button></section>';
}

export function bindSketch(section,sketch,save,history){
 sketch.labels??=[];
 const board=section.querySelector('.sketch-board'),svg=board.querySelector('svg'),layer=svg.querySelector('[data-ink]');
 const labels=section.querySelector('[data-labels]'),outline=svg.querySelector('[data-selection]'),lasso=svg.querySelector('[data-lasso]');
 const undo=section.querySelector('[data-sketch-undo]'),remove=section.querySelector('[data-sketch-delete]');
 const textareas=()=>labels.querySelectorAll('.sketch-label');
 let tool='pen',gesture,selected={lines:[],labels:[]};

 const snapshot=()=>structuredClone({strokes:sketch.strokes,labels:sketch.labels});
 function commit(before){
  history.push(before);
  if(history.length>25)history.shift();
  undo.disabled=false;
  save();
 }
 function fitLabel(box,label){
  box.style.height='0';
  const height=Math.min(board.clientHeight,box.scrollHeight);
  box.style.height=height+'px';
  if(board.clientHeight>0){
   label.y=clamp(label.y,0,H-height*H/board.clientHeight);
   box.style.top=label.y/H*100+'%';
  }
 }
 function layoutLabels(rebuild=false){
  if(rebuild)labels.replaceChildren(...sketch.labels.map(label=>{
   const box=document.createElement('textarea');
   box.className='sketch-label';box.setAttribute('aria-label','Texte du croquis');
   box.placeholder='Écrire ici…';box.rows=1;box.value=label.text;
   box.oninput=()=>{label.text=box.value;fitLabel(box,label);save();};
   return box;
  }));
  for(const [i,box] of textareas().entries()){
   const label=sketch.labels[i],{x,y}=label;box.style.left=x/W*100+'%';box.style.top=y/H*100+'%';
   box.readOnly=tool!=='text';box.tabIndex=tool==='text'?0:-1;
   if(rebuild)fitLabel(box,label);
  }
 }
 function labelCorners(label){
  const box=textareas()[sketch.labels.indexOf(label)];
  const height=Math.min(H-label.y,Math.max(26,box.scrollHeight*H/board.clientHeight));
  const {x,y}=label;
  return [[x,y],[x+textWidth,y],[x+textWidth,y+height],[x,y+height]];
 }
 function bounds(){
  let box=null;
  function include([x,y]){
   if(!box)box=[x,y,x,y];
   else{box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);}
  }
  for(const line of selected.lines)line.points.forEach(include);
  for(const label of selected.labels)labelCorners(label).forEach(include);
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
 function clearSelection(){selected={lines:[],labels:[]};showSelection();}
 function redraw(){layer.innerHTML=strokesMarkup(sketch.strokes);}
 function setTool(next){
  tool=next;board.dataset.tool=tool;clearSelection();layoutLabels();
  section.querySelector('[data-sketch-hint]').textContent=hints[tool];
  for(const button of section.querySelectorAll('[data-sketch-tool]'))button.setAttribute('aria-pressed',button.dataset.sketchTool===tool);
 }
 for(const button of section.querySelectorAll('[data-sketch-tool]'))button.onclick=()=>setTool(button.dataset.sketchTool);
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
  clearSelection();redraw();layoutLabels(true);commit(before);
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
  if(gesture||e.button!==0)return;
  e.preventDefault();
  const p=local(e);
  if(tool==='text'){
   const label={x:Math.min(p[0],W-textWidth-5),y:Math.min(p[1],H-34),text:''};
   const before=snapshot();
   sketch.labels.push(label);layoutLabels(true);commit(before);labels.querySelector('.sketch-label:last-of-type').focus();return;
  }
  const box=bounds();
  const moving=tool==='lasso'&&box&&p[0]>=box[0]-5&&p[0]<=box[2]+5&&p[1]>=box[1]-5&&p[1]<=box[3]+5;
  svg.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,mode:moving?'move':tool,start:p,prev:p};
  if(moving){
   gesture.box=box;gesture.before=snapshot();
   gesture.lines=selected.lines.map(s=>[s,s.points]);
   gesture.labels=selected.labels.map(l=>[l,l.x,l.y]);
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
    showSelection();
   }
  }else if(finished.changed)commit(finished.before);
 };
 const observer=new ResizeObserver(()=>{
  if(!section.isConnected){observer.disconnect();return;}
  for(const [i,box] of textareas().entries())fitLabel(box,sketch.labels[i]);
  showSelection();
 });
 observer.observe(board);
 layoutLabels(true);
}

