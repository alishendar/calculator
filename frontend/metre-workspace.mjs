import {bindCalculationVersions,calculationVersionNumber,revisionSlot,bindRecordRevisions} from './calculation-versions.mjs';
import {inkSnap,zoomWheelRatio} from './metre-calage.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let pdfModule,template;
const templateDoc=()=>template??=fetch(new URL('./controle-metre.html',import.meta.url)).then(async response=>{
 if(!response.ok)throw Error('Documents du métré indisponibles.');
 return new DOMParser().parseFromString(await response.text(),'text/html');
}).catch(error=>{template=null;throw error;});
export async function mountProjectMetre(container,project){
 const root=container.attachShadow({mode:'open'}),doc=await templateDoc();
 if(!container.isConnected)return;
 container.dispatchEvent(new Event('sottas-editor-mounted',{bubbles:true}));
 const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./controle-metre.css',import.meta.url);
 const editor=document.createElement('div');root.append(doc.querySelector('style').cloneNode(true),link,editor);
 await mountMetre(editor,'etages:'+project,true);
}
async function bundledURL(id){
 const bytes=Uint8Array.from(atob((document.getElementById(id)||(await templateDoc()).getElementById(id)).textContent.trim()),char=>char.charCodeAt(0));
 return URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));
}
async function openPDF(file){
 pdfModule??=(async()=>{
  const url=await bundledURL('pdf-core');
  try{
   const lib=await import(url);
   lib.GlobalWorkerOptions.workerSrc=await bundledURL('pdf-worker');
   return lib;
  }finally{URL.revokeObjectURL(url);}
 })();
 const lib=await pdfModule;
 const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableWorkerRendering:true,useWasm:false,useSystemFonts:true});
 try{return {pdf:await task.promise,close:()=>task.destroy()};}
 catch(error){await task.destroy();throw error;}
}

function segmentPlan(rgba,width,height,threshold,gap,barriers=[]){
 const size=width*height, ink=new Uint8Array(size);
 const gray=new Uint8Array(size);
 for(let p=0;p<size;p++)gray[p]=rgba[4*p+3]>127?lightAt(rgba,p):255;
 for(let p=0;p<size;p++){
  const v=gray[p],x=p%width;
  const lightest=Math.max(x?gray[p-1]:v,x+1<width?gray[p+1]:v,gray[p-width]??v,gray[p+width]??v);
  ink[p]=v<48||(lightest-v>=Math.max(3,(255-threshold)/6));
 }
 const walls=ink.slice();
 // Bridge aligned ends of broken strokes. Read the original ink on both passes.
 function bridge(start,length,stride){
  let last=-gap-2;
   const aligned=(position,direction)=>{
    for(let k=1;k<=4;k++){
     const next=position+k*direction;
     if(next<0||next>=length||!ink[start+next*stride])return false;
    }
    return true;
   };
   const across=stride===1?width:1;
   const crossbar=next=>{
    const x=next%width,y=Math.floor(next/width);
    if(stride===1?(y<2||y>=height-2):(x<2||x>=width-2))return false;
    return ink[next-2*across]&&ink[next+2*across];
   };
  for(let n=0;n<length;n++){
   if(!ink[start+n*stride])continue;
   const missing=n-last-1;
   // A long straight stroke on either side may be interrupted at a mullion or transom junction.
   const index=start+n*stride;
   const repaired=last>=0&&missing>gap&&missing<=Math.min(36,gap*3)&&
    ((aligned(last,-1)&&(aligned(n,1)||crossbar(index)))||
     (aligned(n,1)&&crossbar(start+last*stride)));
   if(missing<=gap||repaired)for(let k=last+1;k<n;k++)walls[start+k*stride]=1;
   last=n;
  }
 }
 if(gap){
  for(let y=0;y<height;y++)bridge(y*width,width,1);
  for(let x=0;x<width;x++)bridge(x,height,width);
 }
 for(const [[x0,y0],[x1,y1]] of barriers){
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))));
  for(let i=0;i<=steps;i++){
   const x=Math.floor(x0+(x1-x0)*i/steps),y=Math.floor(y0+(y1-y0)*i/steps);
   if(x>=0&&x<width&&y>=0&&y<height)walls[y*width+x]=1;
  }
 }
 const labels=new Int32Array(size), queue=new Int32Array(size), regions=[null];
 for(let start=0;start<size;start++){
  if(walls[start]||labels[start])continue;
  const id=regions.length;
  let count=0,left=width,right=0,top=height,bottom=0;
  const visit=p=>{
   if(walls[p]||labels[p])return;
   labels[p]=id;queue[count++]=p;
  };
  visit(start);
  for(let i=0;i<count;i++){
   const p=queue[i],x=p%width,y=Math.floor(p/width);
   left=Math.min(left,x);right=Math.max(right,x+1);
   top=Math.min(top,y);bottom=Math.max(bottom,y+1);
   if(x>0)visit(p-1);
   if(x+1<width)visit(p+1);
   if(y>0)visit(p-width);
   if(y+1<height)visit(p+width);
  }
  const closed=left>0&&top>0&&right<width&&bottom<height&&count>=4;
  regions.push(closed?{id,left,right,top,bottom,width:right-left,height:bottom-top,pixels:count}:null);
 }
 return {labels,regions,width,height};
}

function lightAt(rgba,p){
 return .2126*rgba[4*p]+.7152*rgba[4*p+1]+.0722*rgba[4*p+2];
}

function outline(plan,region){
 if(!region)return null;
 const {id,left,right,top,bottom,width,height,pixels}=region;
 const rows=[];
 for(let y=top;y<bottom;y++){
  for(let x=left;x<right;x++){
   if(plan.labels[y*plan.width+x]!==id)continue;
   const start=x;
   while(x+1<right&&plan.labels[y*plan.width+x+1]===id)x++;
   rows.push([y,start,x+1]);
  }
 }
 return {rows,width,height,pixels};
}

function descriptor(shape,rgba,width){
 let left=Infinity;
 for(const [,x] of shape.rows)left=Math.min(left,x);
 const top=shape.rows[0][0], size=8, cells=size**2;
 const mask=new Float32Array(cells), tone=new Float32Array(cells);
 for(const [y,start,end] of shape.rows){
  const cellY=Math.min(size-1,Math.floor((y-top)*size/shape.height));
  for(let cellX=0;cellX<size;cellX++){
   const from=Math.max(start,left+Math.ceil(cellX*shape.width/size));
   const to=Math.min(end,left+Math.ceil((cellX+1)*shape.width/size));
   if(to>from)mask[cellY*size+cellX]+=to-from;
  }
 }
 for(let cy=0;cy<size;cy++)for(let cx=0;cx<size;cx++){
  const xl=Math.ceil(cx*shape.width/size),xr=Math.ceil((cx+1)*shape.width/size);
  const yl=Math.ceil(cy*shape.height/size),yr=Math.ceil((cy+1)*shape.height/size);
  const cell=cy*size+cx;
  mask[cell]/=Math.max(1,(xr-xl)*(yr-yl));
  // Sample throughout each cell so that internal marks and holes affect appearance.
  for(let sy=0;sy<3;sy++)for(let sx=0;sx<3;sx++){
   const x=left+Math.min(shape.width-1,Math.floor((cx+(sx+.5)/3)*shape.width/size));
   const y=top+Math.min(shape.height-1,Math.floor((cy+(sy+.5)/3)*shape.height/size));
   tone[cell]+=lightAt(rgba,y*width+x)/(9*255);
  }
 }
 return {mask,tone};
}

function similarRegions(plan,rgba,reference,tolerancePercent,expected=descriptor(reference,rgba,plan.width),samePlan=true){
 const tolerance=tolerancePercent/100;
 const delta=(a,b)=>a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0)/a.length;
 const dimension=(a,b,t)=>Math.abs(a-b)<=Math.max(1,b*t);
 const candidates=[], confirmed=[];
 for(const region of plan.regions){
  if(!region||!dimension(region.width,reference.width,Math.max(tolerance,.07))||
   !dimension(region.height,reference.height,Math.max(tolerance,.07))||
   Math.abs(region.pixels-reference.pixels)>reference.pixels*Math.max(.16,2*tolerance))continue;
  const shape=outline(plan,region);
  const actual=descriptor(shape,rgba,plan.width);
  const mask=delta(expected.mask,actual.mask),tone=delta(expected.tone,actual.tone);
  if(mask>.12||tone>.16)continue;
  const entry={shape,x:(region.left+region.right)/2,y:(region.top+region.bottom)/2};
  if(samePlan&&overlaps(reference.rows,shape.rows)){
   if(shape.pixels===reference.pixels&&mask===0)confirmed.push(entry);
   continue;
  }
  entry.strict=dimension(region.width,reference.width,tolerance)&&dimension(region.height,reference.height,tolerance)&&
   Math.abs(region.pixels-reference.pixels)<=reference.pixels*Math.max(.12,2*tolerance)&&tone<=.09;
  candidates.push(entry);
  if(entry.strict)confirmed.push(entry);
 }
 const columnWidth=Math.max(2,reference.width*.08);
 const rowOffset=Math.max(2,reference.height*.06);
 const inferred=candidates.filter(candidate=>{
  if(candidate.strict)return false;
  const column=confirmed.filter(entry=>Math.abs(candidate.x-entry.x)<=columnWidth)
   .map(entry=>entry.y).sort((a,b)=>a-b);
  const afterIndex=column.findIndex(y=>y>candidate.y);
  if(afterIndex<1)return false;
  const above=column[afterIndex-1],below=column[afterIndex],pitch=(below-above)/2;
  if(pitch<reference.height*.9||Math.abs(candidate.y-(above+below)/2)>rowOffset)return false;
  return (afterIndex>=2&&Math.abs(above-column[afterIndex-2]-pitch)<=rowOffset)||
   (afterIndex+1<column.length&&Math.abs(column[afterIndex+1]-below-pitch)<=rowOffset);
 });
 // Require corroboration in another column before filling a skipped row.
 const recovered=inferred.filter(entry=>inferred.some(other=>
  Math.abs(entry.x-other.x)>=reference.width*.8&&Math.abs(entry.y-other.y)<=rowOffset));
 return [...candidates.filter(entry=>entry.strict),...recovered].map(entry=>entry.shape);
}

function corner(shape){
 return [shape.rows.reduce((left,row)=>Math.min(left,row[1]),Infinity),shape.rows[0][0]];
}
export function assembleParts(parts){
 if(parts.length===1)return parts[0];
 const rows=parts.flatMap(part=>part.rows).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const [left,top]=corner({rows});
 return {parts,rows,width:rows.reduce((r,row)=>Math.max(r,row[2]),0)-left,height:rows.at(-1)[0]-top+1,pixels:parts.reduce((sum,p)=>sum+p.pixels,0)};
}
export function completeGroups(parts,lists,ratio,tolerance){
 const origins=parts.map(corner),used=new Set(),groups=[];
 const locations=lists.map(list=>list.map(shape=>({shape,xy:corner(shape),key:shape.rows[0].join(':')})));
 for(const anchor of locations[0]){
  if(used.has(anchor.key))continue;
  const found=[anchor];
  for(let i=1;i<parts.length;i++){
   const target=origins[i].map((v,k)=>anchor.xy[k]+(v-origins[0][k])*ratio);
   const limit=Math.max(2,Math.min(parts[i].width,parts[i].height)*ratio*tolerance/100);
   let nearest,dist=Infinity;
   for(const hit of locations[i]){
    if(used.has(hit.key)||found.some(f=>f.key===hit.key))continue;
    const d=Math.hypot(hit.xy[0]-target[0],hit.xy[1]-target[1]);
    if(d<=limit&&d<dist){nearest=hit;dist=d;}
   }
   if(!nearest)break;
   found.push(nearest);
  }
  if(found.length!==parts.length)continue;
  found.forEach(hit=>used.add(hit.key));
  groups.push(assembleParts(found.map(hit=>hit.shape)));
 }
 return groups;
}

function shapeFromMask(width,height,contains) {
 const rows=[];
 let pixels=0,left=width,right=0,top=height,bottom=0;
 for(let y=0;y<height;y++){
  for(let x=0;x<width;x++){
   if(!contains(y*width+x))continue;
   const start=x;
   while(x+1<width&&contains(y*width+x+1))x++;
   rows.push([y,start,x+1]);
   pixels+=x+1-start;
   left=Math.min(left,start);right=Math.max(right,x+1);
   top=Math.min(top,y);bottom=y+1;
  }
 }
 return pixels ? {rows,pixels,width:right-left,height:bottom-top} : null;
}

function shapePath(rows) {
 const active=new Map(), paths=[];
 let lastY=-1;
 const finish=(key,rect)=>{
  const [x,right,top,bottom]=rect;
  paths.push(`M${x} ${top}H${right}V${bottom}H${x}Z`);
  active.delete(key);
 };
 for(const [y,left,right] of rows){
  if(y!==lastY){
   for(const [key,rect] of active)if(rect[3]<y)finish(key,rect);
   lastY=y;
  }
  const key=left+':'+right;
  const rect=active.get(key);
  if(rect)rect[3]=y+1;
  else active.set(key,[left,right,y,y+1]);
 }
 for(const [key,rect] of active)finish(key,rect);
 return paths.join('');
}

// Only draw edges exposed to the background, including the edges of holes.
function selectedSurface(shape){
 const rows=new Map(),edges=[];
 for(const [y,left,right] of shape.rows){
  if(!rows.has(y))rows.set(y,[]);
  rows.get(y).push(left,right);
  edges.push('M'+left+' '+y+'v1M'+right+' '+y+'v1');
 }
 for(const y of new Set([...rows.keys(),...Array.from(rows.keys(),n=>n+1)])){
  const cuts=[...(rows.get(y)||[]),...(rows.get(y-1)||[])].sort((a,b)=>a-b);
  for(let i=0;i<cuts.length;i+=2)if(cuts[i+1]>cuts[i])edges.push('M'+cuts[i]+' '+y+'H'+cuts[i+1]);
 }
 return '<g pointer-events="none"><path fill="#147bca" fill-opacity=".3" d="'+shapePath(shape.rows)+'"/><path fill="none" stroke="#005d97" stroke-width="1.25" vector-effect="non-scaling-stroke" d="'+edges.join('')+'"/></g>';
}

function overlaps(a,b) {
 let i=0,j=0;
 while(i<a.length&&j<b.length){
  const [ay,al,ar]=a[i],[by,bl,br]=b[j];
  if(ay===by&&al<br&&bl<ar)return true;
  if(ay<by||(ay===by&&ar<=bl))i++;
  else j++;
 }
 return false;
}

function measures(shape,scale){
 return scale>0 ? {width:shape.width*scale,height:shape.height*scale,area:shape.pixels*scale**2} : null;
}
function coveredBy(rows,shapes){
 const intervalsByRow=new Map();
 for(const shape of shapes)for(const [y,left,right] of shape.rows){
  if(!intervalsByRow.has(y))intervalsByRow.set(y,[]);
  intervalsByRow.get(y).push([left,right]);
 }
 for(const intervals of intervalsByRow.values())intervals.sort((a,b)=>a[0]-b[0]);
 return rows.every(([y,left,right])=>{
  let edge=left;
  for(const [start,end] of intervalsByRow.get(y)??[]){
   if(start>edge)return false;
   edge=Math.max(edge,end);
   if(edge>=right)return true;
  }
  return false;
 });
}


const colors=['#1686db','#e77c17','#0e9d75','#975bc4','#cc5268','#797310','#327f87'];
const number=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
const fmt=value=>value==null?'—':number.format(value);
const options=(values,selected)=>values.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
const defaults=['Bardage','Vitrage','Menuiserie','Porte','Panneau','Ouverture','Autre'];
const maxSide=3200;

async function storage(mode,callback){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('sottas-metre-autonome',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('views',{keyPath:'id'}).createIndex('project','project');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('views',mode), req=callback(tx.objectStore('views'));
   tx.oncomplete=()=>resolve(req.result);
   tx.onabort=()=>reject(tx.error??req.error);
  });
 }finally{db.close();}
}

async function raster(file,pageNumber,opened){
 const canvas=document.createElement('canvas');
 const context=canvas.getContext('2d',{alpha:false});
 let name=file.name,pdfPixelsPerPoint;
 if(file.type==='application/pdf'||/\.pdf$/i.test(name)){
  const {pdf,close}=opened??await openPDF(file);
  try{
   if(pageNumber>pdf.numPages)throw Error('Le PDF contient '+pdf.numPages+' page(s).');
   const page=await pdf.getPage(pageNumber), base=page.getViewport({scale:1});
   // Preserve fine frame members while bounding the memory used for region labels.
   const scale=Math.min(4800/Math.max(base.width,base.height),Math.sqrt(12000000/(base.width*base.height)));
   const viewport=page.getViewport({scale});
   pdfPixelsPerPoint=viewport.scale;
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   await page.render({canvas,canvasContext:context,viewport,background:'#fff'}).promise;
   if(pdf.numPages>1)name+=' · p. '+pageNumber;
  }finally{if(!opened)await close();}
 }else{
  if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('Choisis un PDF, PNG, JPEG ou WebP.');
  const image=await createImageBitmap(file);
  try{
   const scale=Math.min(1,maxSide/Math.max(image.width,image.height));
   canvas.width=Math.max(1,Math.round(image.width*scale));
   canvas.height=Math.max(1,Math.round(image.height*scale));
   context.fillStyle='#fff';
   context.fillRect(0,0,canvas.width,canvas.height);
   context.drawImage(image,0,0,canvas.width,canvas.height);
  }finally{image.close();}
 }
 return {name,pdfPixelsPerPoint,width:canvas.width,height:canvas.height,blob:await new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Impossible de convertir le plan.')),'image/png');
 })};
}

function included(shape,view){
 return !shape.subtract||coveredBy(shape.rows,view.shapes.filter(s=>!s.subtract));
}

function summaries(views){
 const groups=new Map();
 const pending=new Set();
 let gross=0,deduction=0,missing=0;
 for(const view of views)for(const shape of view.shapes){
  const row=groups.get(shape.category)??{added:0,removed:0,gross:0,deduction:0,missing:0};
  groups.set(shape.category,row);
  row[shape.subtract?'removed':'added']++;
  const m=measures(shape,view.scale);
  if(!included(shape,view))pending.add(shape.id);
  if(!m){missing++;row.missing++;continue;}
  if(pending.has(shape.id))continue;
  if(shape.subtract){row.deduction+=m.area;deduction+=m.area;}
  else{row.gross+=m.area;gross+=m.area;}
 }
 return {groups,gross,deduction,missing,pending};
}

function downloadCSV(views,extra=[]){
 const quote=value=>{
  let cell=String(value??'');
  if(typeof value==='string'&&/^\s*[=+@-]/.test(cell))cell="'"+cell;
  return '"'+cell.replaceAll('"','""')+'"';
 };
 const rows=[['Bâtiment','Orientation','Élévation','Repère','Famille','Opération','Largeur hors tout (m)','Hauteur hors tout (m)','Surface signée (m²)','Relevé','Prise en compte']];
 const decimal=value=>value==null?'':Number(value.toFixed(4));
 for(const view of views)for(const shape of view.shapes){
  const m=measures(shape,view.scale);
  rows.push([building(view),orientation(view),view.name,shape.label,shape.category,shape.subtract?'Déduction':'Ajout',
   decimal(m?.width),decimal(m?.height),m?decimal(m.area*(shape.subtract?-1:1)):'',shape.method==='auto'?'Détection':'Contour manuel',included(shape,view)?(m?'Incluse':'Sans échelle'):'Déduction hors surface brute']);
 }
 const {groups,gross,deduction,missing}=summaries(views);
 rows.push([],['Famille','Ajouts (pces)','Déductions (pces)','Brut (m²)','Déduit (m²)','Net (m²)','Sans échelle']);
 for(const [category,r] of groups)rows.push([category,r.added,r.removed,decimal(r.gross),decimal(r.deduction),decimal(r.gross-r.deduction),r.missing]);
 rows.push(['Total','','',decimal(gross),decimal(deduction),decimal(gross-deduction),missing]);
 rows.push([],['Bâtiment','Orientation','Plans','Brut (m²)','Déduit (m²)','Net (m²)','Sans échelle'],
  ...buildingRows(views).map(row=>row.map((value,i)=>i>=3&&i<=5?decimal(value):value)));
 rows.push(...extra);
 const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');
 a.href=url;a.download='SOTTAS_Controle_Metre.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const zoomSteps=['1','1.5','2','3','4','6','8'];
function updateZoomControl(control,zoom){
 const key=String(zoom);
 control.querySelector('[data-custom-zoom]')?.remove();
 if(!zoomSteps.includes(key)){
  const option=new Option(Math.round(zoom*100)+' %',key);
  option.dataset.customZoom='';
  control.add(option);
 }
 control.value=key;
}

function zoomAtPointer(board,svg,zoom,x,y){
 const before=svg.getBoundingClientRect();
 const pointX=(x-before.left)/before.width;
 const pointY=(y-before.top)/before.height;
 svg.style.width=(zoom*100)+'%';
 const after=svg.getBoundingClientRect();
 board.scrollLeft+=after.left+pointX*after.width-x;
 board.scrollTop+=after.top+pointY*after.height-y;
}

const directions=[['','À préciser'],['N','Nord'],['NE','Nord-est'],['E','Est'],['SE','Sud-est'],['S','Sud'],['SO','Sud-ouest'],['O','Ouest'],['NO','Nord-ouest']];
const building=view=>view.building?.trim()||'Bâtiment principal';
const orientation=view=>directions.find(([id])=>id===view.orientation)?.[1]??'À préciser';
function groupPlans(views,key){
 const groups=new Map();
 for(const view of views){
  const label=key(view);
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(view);
 }
 return [...groups];
}
function buildingRows(views){
 return groupPlans(views,building).flatMap(([name,items])=>[[name,'Toutes',items],...groupPlans(items,orientation).map(([direction,plans])=>[name,direction,plans])])
  .map(([name,direction,plans])=>{const {gross,deduction,missing}=summaries(plans);return [name,direction,plans.length,gross,deduction,gross-deduction,missing];});
}
// Version records have no project index entry, so they never appear among drawing sheets.
export async function metreRecord(project){
 const id='metre-record:'+project;
 return await storage('readonly',store=>store.get(id))??{id,scope:project};
}

export async function mountMetreList(host,project){
 const legacy=await storage('readonly',store=>store.index('project').count('elevations'));
 const scopes=[project];
 if(project!=='elevations'&&(legacy||await storage('readonly',store=>store.get('metre-record:elevations'))))scopes.push('elevations');
 host.replaceChildren();
 for(const scope of scopes){
  let current=await metreRecord(scope);
  const row=document.createElement('li');
  row.className='row between';
  row.innerHTML='<strong>'+((scope==='elevations'&&scope!==project)?'Plans et relevés antérieurs':'Plans et relevés')+'</strong><div data-calculation-versions></div><a class="button" href="#controle-metre/releves'+(scope==='elevations'?'/anterieurs':'')+'">Ouvrir</a><span role="status"></span>';
  host.append(row);
  const render=()=>bindCalculationVersions(row,{read:()=>current,refresh:render,write:async record=>{
   const newScope='metre-version:'+crypto.randomUUID();
   const base=record.scope;
   record.scope=newScope;
   await storage('readwrite',store=>{
    const check=store.get(current.id);
    check.onsuccess=()=>{
     if(calculationVersionNumber(check.result)!==calculationVersionNumber(current)){store.transaction.abort();return;}
     const sheets=store.index('project').getAll(base);
     sheets.onsuccess=()=>{
      for(const sheet of sheets.result)store.add({...sheet,id:crypto.randomUUID(),project:newScope});
      store.put(record);
     };
    };
    return check;
   });
   current=record;
  }});
  render();
 }
}

export async function mountMetre(host,project,floorsMode=false){
 let floors;
 let views=await storage('readonly',store=>store.index('project').getAll(project));
 if(!host.isConnected)return;
 views.sort((a,b)=>a.created-b.created);
 let active=views[0]?.id, selected='', mode='auto', draft=[], threshold=185, zoom=1, distance='', category=defaults[0], subtract=false;
 let gap=4, tolerance=3, preview=null, matches=[];
 let importBuilding='',importOrientation='',pdfPage='1';
 let parts=[], search=null, allScales=false;
 const snap=inkSnap();
 const thumbnails=new Map();
 function thumbnail(plan){
  if(!thumbnails.has(plan.id))thumbnails.set(plan.id,URL.createObjectURL(plan.blob));
  return '<img loading="lazy" alt="" style="width:100%;max-height:8rem;object-fit:contain" src="'+thumbnails.get(plan.id)+'">';
 }
 let cached, imageURL, imageBlob, busy=false, status='';
 const view=()=>views.find(item=>item.id===active);
 const setStatus=text=>{status=text;host.querySelector('[role=status]').textContent=text;};
 const families=()=>[...new Set([...defaults,...views.flatMap(v=>v.shapes.map(s=>s.category))])];
 async function save(next){
  await storage('readwrite',store=>store.put(next));
  views=views.some(v=>v.id===next.id)?views.map(v=>v.id===next.id?next:v):[...views,next];
 }
 function render(){
  const current=view();
  const {groups,gross,deduction,missing,pending}=summaries(views);
  if(current?.blob!==imageBlob){
   if(imageURL)URL.revokeObjectURL(imageURL);
   imageBlob=current?.blob;imageURL=imageBlob?URL.createObjectURL(imageBlob):'';
   cached=null;
  }
  const board=host.querySelector('.metre-board');
  const scroll=[board?.scrollLeft??0,board?.scrollTop??0];
  const categories=families();
  const reference=(parts.length?assembleParts(parts):preview)??current?.shapes.find(s=>s.id===selected);
  const proposals=search?.byPlan.get(active)??matches;
  const nextPaths=proposals.map((s,i)=>'<path data-match="'+i+'" d="'+shapePath(s.rows)+'" fill="'+(s.excluded?'#84929a':'#d88b08')+'" fill-opacity="'+(s.excluded?'.12':'.55')+'"/>').join('');
  const path=shape=>'<path data-region="'+shape.id+'" d="'+shapePath(shape.rows)+'" fill="'+(shape.subtract?'#d34447':colors[categories.indexOf(shape.category)%colors.length])+'" fill-opacity="'+(shape.id===selected?'.78':'.48')+'"/>';
  const control=(action,text,extra='')=>'<button type="button" data-act="'+action+'" '+extra+'>'+text+'</button>';
  const buildings=groupPlans(views,building);
  host.innerHTML='<div class="metre-shell"><aside class="metre-sidebar"><h2>Plans et façades</h2>'+
   (floorsMode?buildings:[['Documents importés',views]]).map(([name,plans])=>'<section><h3>'+esc(name)+'</h3>'+plans.map(plan=>
    '<button type="button" data-act="open-view" data-view-id="'+esc(plan.id)+'"'+(plan.id===active?' aria-current="true"':'')+
    '>'+(floorsMode?'':thumbnail(plan))+'<strong>'+esc([plan.facadeType,orientation(plan)].filter(Boolean).join(' · '))+'</strong><small>'+esc(plan.name)+'</small></button>').join('')+'</section>').join('')+
   '<h3>Ajouter des plans</h3><label>Bâtiment<input data-import-building list="metre-buildings" value="'+esc(importBuilding)+'" placeholder="Bâtiment principal"></label>'+
   '<datalist id="metre-buildings">'+buildings.map(([name])=>'<option value="'+esc(name)+'">').join('')+'</datalist>'+
   '<label>Orientation à l’import<select data-import-orientation>'+options(directions,importOrientation)+'</select></label>'+
   (floorsMode?'<label>Page à lire par PDF<input data-page type="number" value="'+esc(pdfPage)+'" min="1" step="1"></label>':'')+
   '<label>Fichiers PDF ou images<input type="file" multiple data-import accept=".pdf,.jpg,.jpeg,.png,.webp"></label></aside><div class="metre-main">'+
   (current?'<section class="metre-card"><h2>'+esc(current.name)+'</h2>'+(floorsMode?revisionSlot(current.id):'')+'<div class="metre-controls"><label>Bâtiment du plan<input data-view-building list="metre-buildings" value="'+esc(building(current))+'"></label>'+
   (!floorsMode?'<label>Type de façade<input data-facade-type value="'+esc(current.facadeType)+'" list="metre-facades"></label><datalist id="metre-facades">'+[...new Set(views.map(v=>v.facadeType).filter(Boolean))].map(t=>'<option value="'+esc(t)+'">').join('')+'</datalist>':'')+
   '<label>Orientation de la façade<select data-view-orientation>'+options(directions,current.orientation??'')+'</select></label>'+
   control('remove-view','Retirer cette vue')+'</div></section>':'')+
   '<p class="metre-status" role="status" aria-live="polite">'+esc(status)+'</p>'+
   (current?'<div class="metre-controls">'+
    '<label>Outil<select data-mode>'+options([['auto','Clique sur une surface fermée'],...(floorsMode?[]:[['compound','Élément composé']]),['manual','Trace un contour'],['barrier','Trace une ligne de séparation'],['scale','Calibre la vue'],['dimension','Coter le plan']],mode)+'</select></label>'+
    '<label>Zoom<select data-zoom>'+options([...new Set([...zoomSteps,String(zoom)])].sort((a,b)=>a-b).map(value=>[value,value==='1'?'Ajusté':Math.round(value*100)+' %']),String(zoom))+'</select></label>'+
    (mode==='scale'?'<label>Distance réelle (m)<input data-distance type="number" min="0" step="any" value="'+esc(distance)+'"></label>'+control('commit','Appliquer l’échelle')+'<label><input type="checkbox" data-all-scales '+(allScales?'checked':'')+'>Appliquer à tous les plans</label>':
     mode==='dimension'?(current.dimensions?.length?control('undo-dimension','Retirer la dernière cote'):''):
     '<label>Famille<input data-category list="metre-categories" value="'+esc(category)+'"><datalist id="metre-categories">'+categories.map(c=>'<option value="'+esc(c)+'">').join('')+'</datalist></label>'+
     '<label>Opération<select data-subtract>'+options([['add','Ajouter'],['subtract','Déduire']],subtract?'subtract':'add')+'</select></label>'+
     (mode==='manual'?control('commit','Fermer le contour'):'<label>Seuil des traits<input data-threshold type="number" min="40" max="250" value="'+threshold+'"></label>'))+
    (['auto','compound'].includes(mode)?'<label>Fermeture des petites coupures<select data-gap>'+options([0,2,4,8,16,24].map(n=>[String(n),n?n+' px':'Désactivée']),String(gap))+'</select></label>':control('clear','Effacer les points'))+
    (mode==='barrier'?control('commit','Ajouter la ligne')+(current.barriers?.length?control('remove-barrier','Retirer la dernière ligne'):''):'')+'</div>'+
    (['auto','compound'].includes(mode)&&reference?'<div class="metre-controls">'+
     (parts.length?control('accept','Ajouter cet élément')+control('cancel','Effacer la sélection'):preview?control('accept','Ajouter la surface')+control('cancel','Annuler la sélection'):'')+
     '<label>Tolérance des dimensions<select data-tolerance>'+options([['3','3 %'],['7','7 %'],['12','12 %']],String(tolerance))+'</select></label>'+
     (floorsMode?control('similar','Sélectionner les similaires'):control('search-all','Rechercher sur tous les plans'))+(matches.length?control('accept-matches','Ajouter '+matches.filter(s=>!s.excluded).length+' similaire(s)',matches.every(s=>s.excluded)?'disabled':'')+control('cancel-matches','Effacer les similaires'):'')+'</div>':'')+
    (mode==='compound'?'<p>Clique sur une surface ou encadre plusieurs surfaces en tirant un rectangle. Un second clic la retire. Surfaces sélectionnées : '+parts.length+'</p>':'')+
    (search?'<section class="metre-card"><h3>Éléments complets</h3><p>'+[...search.byPlan.values()].flat().filter(s=>!s.excluded).length+' · '+esc(search.family)+'</p><div class="metre-result-list">'+views.map(v=>{
     const count=search.byPlan.get(v.id)?.filter(s=>!s.excluded).length??0;
     return control('review-plan','<span><strong>'+esc(v.name)+'</strong><small>'+esc(v.facadeType||orientation(v))+'</small></span><b>'+count+'</b>','data-plan="'+esc(v.id)+'" aria-current="'+(v.id===active)+'"');
    }).join('')+'</div>'+
    '<p>Clique sur un élément orange pour l’écarter ou le réinclure.</p>'+control('save-all','Ajouter les éléments au métré')+control('dismiss','Fermer les résultats')+'</section>':'')+
    '<p>'+(current.scale?'Échelle calibrée · '+number.format(1/current.scale)+' px/m':'Échelle à calibrer avec deux points d’une cote connue.')+
    (mode==='dimension'?' Clique les deux extrémités à coter.':mode==='manual'?' Clique les sommets dans l’ordre.':mode==='scale'?' Clique les deux extrémités de la cote.':mode==='barrier'?' Clique les deux extrémités de la séparation en rejoignant les traits de part et d’autre.':' Clique à l’intérieur d’une surface et vérifie le contour proposé. Si plusieurs éléments restent reliés, augmente la fermeture des coupures ou trace une ligne de séparation.')+'</p>'+
    '<div class="metre-board" aria-label="Plan interactif. Utilise la molette latérale pour zoomer."><svg role="img" aria-label="Élévation annotée" viewBox="0 0 '+current.width+' '+current.height+'" style="width:'+(zoom*100)+'%">'+
    '<image href="'+imageURL+'" width="'+current.width+'" height="'+current.height+'"/>'+current.shapes.map(path).join('')+
    (current.barriers??[]).map(([[x0,y0],[x1,y1]])=>'<line x1="'+x0+'" y1="'+y0+'" x2="'+x1+'" y2="'+y1+'" pointer-events="none" stroke="#98287a" stroke-dasharray="5 3" vector-effect="non-scaling-stroke" stroke-width="2"/>').join('')+
    (parts.length?parts.map(selectedSurface).join(''):preview?selectedSurface(preview):'')+nextPaths+
    (draft.length?'<polyline points="'+draft.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="#00539e" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>'+
     draft.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="'+Math.max(2,current.width/350)+'" fill="#00539e" pointer-events="none"/>').join(''):'')+
    (current.dimensions??[]).map(([a,b])=>{
     const length=Math.hypot(a[0]-b[0],a[1]-b[1])*current.scale;
     return '<g stroke="#095a97" pointer-events="none"><line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke-width="2" vector-effect="non-scaling-stroke"/>'+[a,b].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2" fill="white"/>').join('')+'<text x="'+((a[0]+b[0])/2)+'" y="'+((a[1]+b[1])/2-3)+'" text-anchor="middle" font-size="'+Math.max(4,current.width/140/zoom)+'" fill="#095a97" stroke="white" stroke-width="2" paint-order="stroke">'+number.format(length)+' m</text></g>';
    }).join('')+
    '</svg></div>'+
    '<h2>Surfaces de la vue</h2>'+surfaceTable(current,categories,pending):'<p>Importe une élévation PDF ou une image du plan.</p>')+
   (views.length?'<section class="metre-card"><h2>Récapitulatif des bâtiments</h2><div class="metre-table"><table><thead><tr><th>Bâtiment</th><th>Orientation</th><th>Plans</th><th>Brut (m²)</th><th>Déduit (m²)</th><th>Net (m²)</th><th>Sans échelle</th></tr></thead><tbody>'+
    buildingRows(views).map((row)=>'<tr'+(row[1]==='Toutes'?' class="metre-building-total"':'')+'>'+row.map((value,i)=>'<td>'+esc(i>=3&&i<=5?fmt(value):value)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></div><h3>Total général par famille</h3>'+
    '<p><strong>Brut '+fmt(gross)+' m² · Déduit '+fmt(deduction)+' m² · Net '+fmt(gross-deduction)+' m²</strong>'+
    (missing?' · '+missing+' surface(s) à calibrer':'')+'</p>'+
    (pending.size?'<p>'+pending.size+' déduction(s) exclue(s) du calcul car elles ne sont pas entièrement comprises dans une surface brute de la même vue.</p>':'')+
    '<div class="metre-table"><table><thead><tr><th>Famille</th><th>Ajouts (pces)</th><th>Déductions (pces)</th><th>Brut (m²)</th><th>Déduit (m²)</th><th>Net (m²)</th><th>Sans échelle</th></tr></thead><tbody>'+
    [...groups].map(([label,r])=>'<tr><td>'+esc(label)+'</td><td>'+r.added+'</td><td>'+r.removed+'</td><td>'+fmt(r.gross)+'</td><td>'+fmt(r.deduction)+'</td><td>'+fmt(r.gross-r.deduction)+'</td><td>'+r.missing+'</td></tr>').join('')+
    '</tbody></table></div>'+control('export','Exporter le métré (CSV)')+'</section>':'')+'</div></div>';
  bindRecordRevisions(host,()=>views,async records=>{await save(records.find(v=>v.id===active));cached=null;parts=[];preview=null;draft=[];search=null;matches=[];selected='';},render);
  const nextBoard=host.querySelector('.metre-board');
  if(nextBoard){
   nextBoard.scrollLeft=scroll[0];nextBoard.scrollTop=scroll[1];
   updateZoomControl(host.querySelector('[data-zoom]'),zoom);
  }
 }
 function surfaceTable(current,categories,pending){
  if(!current.shapes.length)return '<p>Aucune surface relevée.</p>';
  return '<div class="metre-table"><table><thead><tr><th>Repère</th><th>Famille</th><th>Opération</th><th>Largeur hors tout (m)</th><th>Hauteur hors tout (m)</th><th>Surface (m²)</th><th>Actions</th></tr></thead><tbody>'+
   current.shapes.map(s=>{
    const m=measures(s,current.scale);
    return '<tr data-id="'+s.id+'"><td><input aria-label="Repère" data-field="label" value="'+esc(s.label)+'"></td>'+
     '<td><span class="metre-swatch" style="background:'+(s.subtract?'#d34447':colors[categories.indexOf(s.category)%colors.length])+'"></span><input aria-label="Famille" data-field="category" list="metre-categories" value="'+esc(s.category)+'"></td>'+
     '<td><select aria-label="Opération" data-field="subtract">'+options([['add','Ajout'],['subtract','Déduction']],s.subtract?'subtract':'add')+'</select></td>'+
     '<td>'+fmt(m?.width)+'</td><td>'+fmt(m?.height)+'</td><td>'+fmt(m?m.area*(s.subtract?-1:1):null)+'</td>'+
     '<td>'+(pending.has(s.id)?'<span>Hors surface brute</span> ':'')+'<button type="button" data-act="highlight" aria-pressed="'+(s.id===selected)+'">Repérer</button> <button type="button" data-act="remove">Retirer</button></td></tr>';
   }).join('')+'</tbody></table></div>';
 }
 async function source(current){
  if(cached?.id===current.id)return cached.data;
  const bitmap=await createImageBitmap(current.blob);
  try{
   const canvas=document.createElement('canvas');
   canvas.width=current.width;canvas.height=current.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(bitmap,0,0);
   const data=ctx.getImageData(0,0,current.width,current.height).data;
   cached={id:current.id,data};
   return data;
  }finally{bitmap.close();}
 }
 async function add(shape){
  const current=view();
  if(!shape)return setStatus('La sélection ne forme pas une surface mesurable. Clique à l’intérieur des traits, ajuste le seuil ou trace le contour.');
  if(current.shapes.some(s=>s.subtract===subtract&&overlaps(s.rows,shape.rows)))
   return setStatus('Cette surface recouvre un relevé de même opération. Sélectionne une zone distincte.');
  parts=[];search=null;
  const id=crypto.randomUUID();
  const sequence=(current.sequence??0)+1;
  await save({...current,sequence,shapes:[...current.shapes,{...shape,id,label:'E'+sequence,category:category.trim()||'Autre',subtract,method:mode}]});
  selected=id;draft=[];preview=null;matches=[];status=subtract?'Déduction relevée.':'Surface ajoutée.';render();
 }
 async function planFor(current){
  const data=await source(current);
  const key=JSON.stringify([threshold,gap,current.barriers??[]]);
  if(cached.key!==key){
   cached.plan=null;
   cached.plan=segmentPlan(data,current.width,current.height,threshold,gap,current.barriers);
   cached.key=key;
  }
  return cached.plan;
 }
 async function findSimilar(current){
  const reference=preview??current.shapes.find(s=>s.id===selected);
  if(!reference)return;
  setStatus('Recherche des éléments similaires sur cette élévation…');
  await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
  const plan=await planFor(current);
  const operation=reference.subtract??subtract;
  matches=similarRegions(plan,cached.data,reference,tolerance).filter(shape=>
   !current.shapes.some(s=>s.subtract===operation&&overlaps(s.rows,shape.rows)));
  status=matches.length?matches.length+' similaire(s) en orange. Clique sur une proposition pour l’écarter ou la réinclure.':'Aucun autre contour suffisamment similaire trouvé.';
  render();
 }
 async function searchPlans(current){
  const model=(parts.length?assembleParts(parts):preview)??current.shapes.find(s=>s.id===selected);
  if(!model)return;
  const template=model.parts??[model], data=await source(current);
  const signatures=template.map(s=>descriptor(s,data,current.width));
  const byPlan=new Map(),operation=model.subtract??subtract,family=model.category??(category.trim()||'Autre');
  for(const target of views){
   setStatus('Recherche · '+target.name);
   await new Promise(resolve=>setTimeout(resolve,0));
   const plan=await planFor(target);
   const ratio=current.scale&&target.scale?current.scale/target.scale:
    target.pdfPixelsPerPoint&&current.pdfPixelsPerPoint?target.pdfPixelsPerPoint/current.pdfPixelsPerPoint:1;
   const lists=template.map((s,i)=>similarRegions(plan,cached.data,{width:s.width*ratio,height:s.height*ratio,pixels:s.pixels*ratio**2},tolerance,signatures[i],false));
   const groups=completeGroups(template,lists,ratio,tolerance);
   byPlan.set(target.id,groups.filter(g=>!target.shapes.some(s=>s.subtract===operation&&overlaps(s.rows,g.rows))));
  }
  search={byPlan,operation,family};
  status='Résultats par plan · nouveaux éléments complets.';render();
 }
 async function acceptSearch(){
  if(!search)return;
  const changed=[];
  for(const v of views){
   let sequence=v.sequence??0;
   const shapes=[...v.shapes];
   for(const proposal of search.byPlan.get(v.id)??[]){
    if(proposal.excluded||shapes.some(s=>s.subtract===search.operation&&overlaps(s.rows,proposal.rows)))continue;
    const {excluded,...geometry}=proposal;
    shapes.push({...geometry,id:crypto.randomUUID(),label:'E'+(++sequence),category:search.family,subtract:search.operation,method:'auto'});
   }
   if(shapes.length>v.shapes.length)changed.push({...v,sequence,shapes});
  }
  if(changed.length){
   await storage('readwrite',store=>changed.map(v=>store.put(v)).at(-1));
   views=views.map(v=>changed.find(newView=>newView.id===v.id)??v);
  }
  search=null;parts=[];preview=null;selected='';status='Recherche terminée.';render();
 }
 async function saveMatches(current){
  const reference=preview??current.shapes.find(s=>s.id===selected);
  if(!reference)return;
  const operation=reference.subtract??subtract;
  const family=reference.category??(category.trim()||'Autre');
  const shapes=[...current.shapes];
  let sequence=current.sequence??0, count=0;
  for(const shape of [...(preview?[preview]:[]),...matches.filter(s=>!s.excluded)]){
   if(shapes.some(s=>s.subtract===operation&&overlaps(s.rows,shape.rows)))continue;
   const {excluded,...geometry}=shape;
   shapes.push({...geometry,id:crypto.randomUUID(),label:'E'+(++sequence),category:family,subtract:operation,method:'auto'});
   count++;
  }
  if(!count)return setStatus('Aucune nouvelle surface à ajouter.');
  await save({...current,sequence,shapes});
  selected=preview?shapes[current.shapes.length].id:reference.id;
  preview=null;matches=[];status=count+' surface(s) ajoutée(s) au métré.';render();
 }
 async function run(task){
  if(busy)return;
  busy=true;
  try{await task();}
  catch(error){if(host.isConnected)setStatus(error.message||'Opération impossible.');}
  finally{busy=false;}
 }
 host.addEventListener('wheel',event=>{
  const board=event.target.closest('.metre-board');
  const svg=board?.querySelector('svg');
  if(!svg)return;
  const ratio=zoomWheelRatio(event,board.clientWidth);
  event.preventDefault();
  if(ratio===1){
   const unit=event.deltaMode===1?16:event.deltaMode===2?board.clientHeight:1;
   board.scrollTop+=event.deltaY*unit;
   return;
  }
  const next=Math.min(24,Math.max(1,zoom*ratio));
  if(next===zoom)return;
  zoomAtPointer(board,svg,next,event.clientX,event.clientY);
  zoom=next;
  updateZoomControl(host.querySelector('[data-zoom]'),zoom);
 },{passive:false});
 host.addEventListener('input',event=>{
  const el=event.target;
  if(el.matches('[data-all-scales]'))allScales=el.checked;
  if(el.matches('[data-distance]'))distance=el.value;
  if(el.matches('[data-category]'))category=el.value;

 });
 host.addEventListener('change',event=>run(async()=>{
  const el=event.target,current=view();
  if(!el.matches('[data-zoom]'))search=null;
  if(el.matches('[data-import-building],[data-import-orientation],[data-page]')){
   importBuilding=host.querySelector('[data-import-building]').value.trim();
   importOrientation=host.querySelector('[data-import-orientation]').value;
   pdfPage=host.querySelector('[data-page]')?.value??'1';
   return;
  }
  if(el.matches('[data-import]')){
   const files=[...el.files],page=Number(pdfPage);
   if(!files.length)return;
   el.value='';
   if(!Number.isInteger(page)||page<1)throw Error('Indique un numéro de page PDF valide.');
   const failures=[];
   let imported=0,last;
   for(const file of files){
    try{
     setStatus('Import du plan '+file.name+'.');
     const opened=!floorsMode&&(file.type==='application/pdf'||/\.pdf$/i.test(file.name))?await openPDF(file):null;
     try{for(let n=opened?1:page;n<=(opened?.pdf.numPages??page);n++){
     const result=await raster(file,n,opened);
     const next={...result,id:crypto.randomUUID(),project,created:Math.max(Date.now(),(views.at(-1)?.created??0)+1),scale:0,shapes:[],building:importBuilding,orientation:importOrientation};
     await save(next);
     imported++;last??=next;
     }}finally{await opened?.close();}
    }catch(error){failures.push(file.name+' : '+error.message);}
   }
   if(last){parts=[];active=last.id;mode='scale';preview=null;matches=[];selected='';draft=[];distance='';zoom=1;}
   status=imported+' plan(s) importé(s). '+failures.join(' ');
   render();
  }else if(current&&el.matches('[data-facade-type]')){
   await save({...current,facadeType:el.value.trim()});render();
  }else if(current&&el.matches('[data-view-building],[data-view-orientation]')){
   await save({...current,...(el.matches('[data-view-building]')?{building:el.value.trim()}:{orientation:el.value})});
   render();
  }else if(el.matches('[data-mode]')){
   parts=[];preview=null;matches=[];mode=el.value;draft=[];status='';render();
  }else if(el.matches('[data-gap],[data-threshold],[data-tolerance]')){
   if(el.matches('[data-gap]'))gap=Number(el.value);
   if(el.matches('[data-threshold]'))threshold=Math.max(40,Math.min(250,Number(el.value)||185));
   if(el.matches('[data-tolerance]'))tolerance=Number(el.value);
   else {preview=null;parts=[];}
   matches=[];status='';render();
  }else if(el.matches('[data-zoom]')){
   zoom=Number(el.value);render();
  }else if(el.matches('[data-subtract]')){
   subtract=el.value==='subtract';
  }else if(el.matches('[data-field]')){
   const id=el.closest('[data-id]').dataset.id;
   const field=el.dataset.field,s=current.shapes.find(shape=>shape.id===id);
   const value=field==='subtract'?el.value==='subtract':el.value.trim();
   if(!value&&field!=='subtract'){render();return setStatus('Renseigne un repère ou une famille.');}
   if(field==='subtract'&&current.shapes.some(other=>other.id!==id&&other.subtract===value&&overlaps(other.rows,s.rows))){
    render();return setStatus('Ce changement ferait compter deux fois une partie de la surface.');
   }
   await save({...current,shapes:current.shapes.map(shape=>shape.id===id?{...shape,[field]:value}:shape)});
   render();
  }
 }));
 let queuedClicks=Promise.resolve();
 let drag=null,ignoreClick=false;
 const localPoint=(svg,e)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 host.addEventListener('pointerdown',e=>{
  ignoreClick=false;
  const svg=e.target.closest('.metre-board svg');
  if(!svg||e.button||search||!['auto','compound'].includes(mode))return;
  drag={svg,id:e.pointerId,start:localPoint(svg,e),x:e.clientX,y:e.clientY};
 });
 host.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||!e.buttons)return;
  const {svg,start}=drag;
  if(!drag.rect){
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
   svg.setPointerCapture(e.pointerId);
   drag.rect=document.createElementNS(svg.namespaceURI,'rect');
   drag.rect.style.cssText='fill:#147bca33;stroke:#147bca;pointer-events:none;vector-effect:non-scaling-stroke';
   svg.append(drag.rect);
  }
  const end=localPoint(svg,e);
  for(const [key,v] of Object.entries({x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),width:Math.abs(start.x-end.x),height:Math.abs(start.y-end.y)}))drag.rect.setAttribute(key,v);
 });
 host.addEventListener('pointercancel',()=>{drag?.rect?.remove();drag=null;});
 host.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {svg,start,rect}=drag;drag=null;
  if(!rect)return;
  rect.remove();ignoreClick=true;
  const end=localPoint(svg,e),current=view();
  queuedClicks=queuedClicks.then(()=>run(async()=>{
   const plan=await planFor(current);
   const inside=plan.regions.filter(r=>r&&r.left>=Math.min(start.x,end.x)&&r.top>=Math.min(start.y,end.y)&&r.right<=Math.max(start.x,end.x)&&r.bottom<=Math.max(start.y,end.y));
   if(!inside.length)return setStatus('Encadre entièrement une ou plusieurs surfaces fermées.');
   const shapes=inside.map(r=>outline(plan,r));
   if(mode==='compound')parts.push(...shapes.filter(shape=>!parts.some(p=>overlaps(p.rows,shape.rows))));
   else preview=assembleParts(shapes);
   matches=[];selected='';status='';render();
  }));
 });
 host.addEventListener('click',event=>{
  if(ignoreClick&&event.target.closest('.metre-board')){ignoreClick=false;return;}
  const boardSvg=event.target.closest('.metre-board svg');
  if(mode==='compound'&&!search&&boardSvg){
   const origin=active,point=new DOMPoint(event.clientX,event.clientY).matrixTransform(boardSvg.getScreenCTM().inverse());
   const x=Math.floor(point.x),y=Math.floor(point.y);
   queuedClicks=queuedClicks.then(()=>run(async()=>{
    const current=view();
    if(!current||active!==origin||mode!=='compound'||search||x<0||y<0||x>=current.width||y>=current.height)return;
   const plan=await planFor(current),shape=outline(plan,plan.regions[plan.labels[y*current.width+x]]);
   if(!shape)return setStatus('Clique à l’intérieur d’une surface fermée.');
   const index=parts.findIndex(p=>overlaps(p.rows,shape.rows));
   if(index<0)parts.push(shape);else parts.splice(index,1);
   preview=null;selected='';matches=[];status='';render();return;
   }));
   return;
  }
  queuedClicks=queuedClicks.then(()=>run(async()=>{
  const button=event.target.closest('[data-act]'), current=view();
  if(button){
   const id=button.closest('[data-id]')?.dataset.id;
   if(!['review-plan','save-all','export'].includes(button.dataset.act))search=null;
   if(['open-view','highlight','remove','remove-view','cancel'].includes(button.dataset.act))parts=[];
   switch(button.dataset.act){
    case 'search-all':return searchPlans(current);
    case 'save-all':return acceptSearch();
    case 'dismiss':render();return;
    case 'review-plan':active=button.dataset.plan;selected='';parts=[];preview=null;draft=[];mode='auto';zoom=1;render();return;
    case 'open-view':
     active=button.dataset.viewId;preview=null;matches=[];selected='';draft=[];distance='';zoom=1;status='';mode=view().scale?'auto':'scale';render();return;
    case 'export':downloadCSV(views,floors?.csvRows());return;
    case 'highlight':preview=null;matches=[];mode='auto';draft=[];selected=id;render();return;
    case 'similar':return findSimilar(current);
    case 'accept':return add(parts.length?assembleParts(parts):preview);
    case 'accept-matches':return saveMatches(current);
    case 'cancel':preview=null;matches=[];status='';render();return;
    case 'cancel-matches':matches=[];status='';render();return;
    case 'remove-barrier':
     await save({...current,barriers:current.barriers.slice(0,-1)});
     preview=null;matches=[];status='Dernière ligne retirée.';render();return;
    case 'remove':
     await save({...current,shapes:current.shapes.filter(s=>s.id!==id)});
     preview=null;matches=[];selected='';render();return;
    case 'remove-view':
     if(floorsMode&&views.some(v=>v.facades?.length&&(v.id===active||v.facades.some(f=>f.elevation===active)))){setStatus('Retire ou réassocie les façades liées à ce document dans Situation du bâtiment.');return;}
     if(floorsMode&&views.some(v=>v.zones?.some(z=>v.id===active||z.section===active||z.elevation===active))){setStatus('Retire d’abord les tronçons associés à ce document.');return;}
     if(!window.confirm('Retirer cette élévation et ses surfaces du métré ?'))return;
     await storage('readwrite',store=>store.delete(active));
     if(thumbnails.has(active)){URL.revokeObjectURL(thumbnails.get(active));thumbnails.delete(active);}
     views=views.filter(v=>v.id!==active);active=views[0]?.id;
     preview=null;matches=[];mode=view()?.scale?'auto':'scale';draft=[];distance='';selected='';zoom=1;status='';render();return;
    case 'undo-dimension':await save({...current,dimensions:current.dimensions.slice(0,-1)});render();return;
    case 'clear':draft=[];status='';render();return;
    case 'commit':
     if(mode==='barrier'){
      if(draft.length!==2||Math.hypot(draft[0][0]-draft[1][0],draft[0][1]-draft[1][1])<2)return setStatus('Clique deux points distincts.');
      await save({...current,barriers:[...(current.barriers??[]),draft]});
      draft=[];mode='auto';status='Ligne de séparation ajoutée. Clique de nouveau dans l’élément.';render();return;
     }
     if(mode==='scale'){
      const span=draft.length===2?Math.hypot(draft[1][0]-draft[0][0],draft[1][1]-draft[0][1]):0;
      const scale=Number(distance)/span;
      if(!Number.isFinite(scale)||scale<=0||span<2)return setStatus('Choisis deux points distincts et indique leur distance réelle en mètres.');
      if(allScales){
       const next=views.map(v=>({...v,scale:scale*(current.pdfPixelsPerPoint&&v.pdfPixelsPerPoint?current.pdfPixelsPerPoint/v.pdfPixelsPerPoint:1)}));
       await storage('readwrite',store=>next.map(v=>store.put(v)).at(-1));views=next;
      }else await save({...current,scale});
      draft=[];mode='auto';status='Échelle enregistrée.';render();return;
     }
     if(draft.length<3)return setStatus('Clique au moins trois sommets.');
     const canvas=document.createElement('canvas');
     canvas.width=current.width;canvas.height=current.height;
     const ctx=canvas.getContext('2d');
     ctx.beginPath();ctx.moveTo(...draft[0]);
     for(const point of draft.slice(1))ctx.lineTo(...point);
     ctx.closePath();ctx.fill('evenodd');
     const data=ctx.getImageData(0,0,current.width,current.height).data;
     return add(shapeFromMask(current.width,current.height,index=>data[index*4+3]>=128));
   }
  }
  const svg=event.target.closest('.metre-board svg');
  if(!svg||!current)return;
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const x=Math.floor(point.x),y=Math.floor(point.y);
  if(x<0||y<0||x>=current.width||y>=current.height)return;
  if(search){
   const index=event.target.closest('[data-match]')?.dataset.match;
   if(index!=null){const item=search.byPlan.get(active)[index];item.excluded=!item.excluded;render();}
   return;
  }
  if(mode!=='auto'){
   if((mode==='scale'||mode==='barrier')&&draft.length===2)draft=[];
   if(mode==='dimension'&&!current.scale)return setStatus('Étalonne le plan avant de poser une cote.');
   const pt=['dimension','scale'].includes(mode)?await snap(current,point.x,point.y,10/svg.getScreenCTM().a):null;
   draft.push(pt||[point.x,point.y]);
   if(mode==='dimension'&&draft.length===2){
    if(Math.hypot(draft[0][0]-draft[1][0],draft[0][1]-draft[1][1])>0)await save({...current,dimensions:[...(current.dimensions??[]),draft]});
    draft=[];
   }status='';render();return;
  }
  const match=event.target.closest('[data-match]')?.dataset.match;
  if(match!=null){matches[match].excluded=!matches[match].excluded;render();return;}
  const hit=event.target.closest('[data-region]')?.dataset.region;
  if(hit&&current.shapes.find(item=>item.id===hit).subtract===subtract){
   preview=null;matches=[];selected=hit;status='Surface de référence sélectionnée.';render();return;
  }
  const plan=await planFor(current);
  preview=outline(plan,plan.regions[plan.labels[y*current.width+x]]);
  matches=[];selected='';
  status=preview?'Vérifie la surface en bleu. Tu peux l’ajouter ou rechercher les éléments similaires.':
   'Aucun contour fermé à cet endroit. Ajuste la fermeture des coupures ou trace une ligne de séparation.';
  render();
  }));
 });
 render();
 if(floorsMode){
  const {mountFloors}=await import('./metre-etages.mjs');
  floors=mountFloors(host,{views:()=>views,save,esc,fmt,downloadCSV,refresh:render,
   forPages:async(file,visit)=>{
    const opened=/\.pdf$/i.test(file.name)||file.type==='application/pdf'?await openPDF(file):null;
    try{const total=opened?.pdf.numPages||1;for(let n=1;n<=total;n++)await visit(n,total,opened);}
    finally{await opened?.close();}
   },
   importPage:async(file,page,extra,opened)=>{
    const image=await raster(file,page,opened);
    const item={...image,id:crypto.randomUUID(),project,created:Date.now(),scale:0,shapes:[],...extra};
    await save(item);if(!active)active=item.id;return item;
   }});
 }
 const cleanup=new MutationObserver(()=>{
  if(host.isConnected)return;
  cleanup.disconnect();
  for(const url of thumbnails.values())URL.revokeObjectURL(url);
  if(imageURL)URL.revokeObjectURL(imageURL);
 });
 cleanup.observe(document.body,{childList:true,subtree:true});
}

