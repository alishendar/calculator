import {revisionSlot,bindRecordRevisions} from './calculation-versions.mjs';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor} from './plausibility.mjs';
import {esc,printReport,reportButtons,table} from './facade-report.mjs';
import {previewAnnexPDF} from './plan-annexes.mjs';
import {distance,validContour,scaleFor,placement,sequence,liftPosition} from './montage-model.mjs';

const kinds={pose:'Pose des éléments',operation:'Opération intermédiaire'};
const deviceTypes={crane:'Grue',lift:'Nacelle',pickup:'Aire de prise'};
const number=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
const fmt=value=>number.format(value);
const attrs=(type,label,name,value='',extra='')=>'<label class="field">'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+extra+'></label>';
const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
const select=(label,name,items,current)=>'<label class="field">'+label+'<select name="'+name+'">'+items.map(([id,text])=>option(id,text,current)).join('')+'</select></label>';
const control=markup=>'<div class="montage-controls">'+markup+'</div>';
const input=(label,key,value,min='0',max='')=>attrs('number',label,key,value,'required step="any" min="'+min+'" '+(max?'max="'+max+'"':''));
const elementLabel=item=>[item.number,item.name,item.elementName].filter(Boolean).join(' · ')||'Élément';
const pointString=points=>points.map(({x,y})=>x+','+y).join(' ');
const fresh=(id,name)=>({id,name,scale:0,plan:null,floors:[],devices:[],phases:[]});
const dayText=day=>'Jour '+day;
const modeLabels={scale:'Clique sur deux points dont tu connais la distance. Le cercle indique un angle détecté. Alt + clic pour placer le point librement.',floor:'Clique les sommets du contour, puis valide le niveau.',
 device:'Clique l’emplacement de l’engin ou de l’aire sur le plan.'};
const safeRaster=src=>/^data:image\/(?:jpeg|png);base64,/.test(src??'')?src:'';

async function rasterize(file){
 const pdf=/\.pdf$/i.test(file.name)||file.type==='application/pdf';
 let src;
 if(pdf)src=(await previewAnnexPDF(file,{detailed:true})).src;
 else{
  if(!/^image\/(?:png|jpeg|webp)$/.test(file.type))throw Error('Formats acceptés : PDF, PNG, JPEG ou WebP.');
  src=URL.createObjectURL(file);
 }
 try{
  const image=new Image();
  image.src=src;
  await image.decode();
  const factor=Math.min(1,3000/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*factor));
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return {name:file.name,src:canvas.toDataURL('image/jpeg',.91),width:canvas.width,height:canvas.height};
 }finally{if(!pdf)URL.revokeObjectURL(src);}
}

export function mountMontage(host,project,save,uid){
 let concepts=project.montageConcepts??[];
 let study=concepts.find(item=>encodeURIComponent(item.id)===location.hash.split('/')[1]);
 const elements=(project.elements??[]).filter(item=>Number(item.width)>0&&Number(item.height)>0);
 let catalogue=[];
 let activeDay=0,dayProgress=0,frame=0,mode='',draft=[],message='',phaseKind='pose',deviceType='crane',floorId='',editingPhase='';
 let zoom=1,angle=-Math.PI/4,elevation=Math.asin(.55),sceneZoom=1,sceneDrag,editingDevice='';
 let origin={x:0,y:0},drag=null,ignoreClick=false;
 const drafts={};
 const craneModel=name=>catalogue.find(item=>item.name===name);
 const craneFields=[['radius','Rayon de travail'],['hookHeight','Hauteur sous crochet'],['supportLength','Entraxe longitudinal des stabilisateurs'],
  ['supportWidth','Entraxe transversal des stabilisateurs'],['chassisWidth','Largeur du porteur'],['padSize','Côté des plaques d’appui']];
 const dimensions=device=>{
  const nominal=craneModel(device.model)?.geometry??{};
  return Object.fromEntries(craneFields.map(([key])=>[key,Number(device[key]??nominal[key])||0]));
 };
 const craneInputs=()=>{
  const saved=drafts.device??{},values=dimensions(saved);
  return craneFields.map(([key,label])=>input(label+' (m)',key,values[key]||'','0')).join('')+
   input('Orientation du porteur (°)','heading',saved.heading??0,'-360')+
   input('Orientation de la flèche (°)','boomHeading',saved.boomHeading??0,'-360');
 };
 const labelElement=id=>elements.find(item=>item.id===id);
 const floorFor=id=>study.floors.find(item=>item.id===id);
 const deviceFor=id=>study.devices.find(item=>item.id===id);
 const supports=type=>study.devices.filter(device=>device.kind===type).map(device=>[device.id,device.name]);
 const plans=()=>sequence(study.phases);
 const currentFloor=()=>floorFor(floorId)??study.floors[0];
 const activeTasks=()=>{
  const days=plans();
  const day=days[activeDay];
  if(!day)return {completed:[],active:null,t:0};
  const completed=days.slice(0,activeDay).flatMap(item=>item.tasks);
  const count=Math.min(day.tasks.length,Math.floor(dayProgress));
  completed.push(...day.tasks.slice(0,count));
  return {completed,active:day.tasks[count],t:dayProgress-count};
 };
 function commit(changes){
  const next={...study,...changes};
  const items=concepts.map(item=>item.id===study.id?next:item);
  if(!save(items)){notice('Enregistrement impossible. Vérifie l’espace disponible dans le navigateur.');return false;}
  concepts=items;study=next;return true;
 }
 function notice(text){
  message=text;
  const node=host.querySelector('[data-message]');
  if(node)node.textContent=message;
  const phase=host.querySelector('[data-phase-message]');
  if(phase)phase.textContent=message;
 }
 function stop(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;
  const button=host.querySelector('[data-play]');
  if(button)button.textContent='Lire la séquence';
 }
 function create(){
  const item=fresh(uid(),'Concept de montage '+(concepts.length+1));
  if(save([...concepts,item]))location.hash='#concept-montage/'+encodeURIComponent(item.id);
  else notice('Impossible de créer le concept.');
 }
 const elementOptions=()=>[['','Choisir un élément'],...elements.map(item=>[item.id,elementLabel(item)+' · '+item.width+' × '+item.height+' mm'])];
 const edgeOptions=floor=>floor?floor.points.map((p,i)=>[i,'Façade '+(i+1)+' · '+fmt(distance(p,floor.points[(i+1)%floor.points.length])*study.scale)+' m']):[];
 function phaseForm(){
  const old=study.phases.find(item=>item.id===editingPhase)??{};
  const values={...old,...drafts.phase};
  const floor=floorFor(values.floor)??currentFloor();
  return '<form data-phase class="montage-phase"><h3>'+(editingPhase?'Modifier une phase':'Ajouter une phase')+'</h3>'+
   control(select('Type de phase','kind',Object.entries(kinds),phaseKind)+attrs('text','Intitulé','title',values.title)+
   input('Jour de début','day',values.day??1,'1','3650')+
   (phaseKind==='pose'?select('Élément du projet','element',elementOptions(),values.element)+
    select('Niveau','floor',study.floors.map(item=>[item.id,item.name]),floor?.id)+select('Façade','edge',edgeOptions(floor),values.edge??0)+
    select('Sens de pose','reverse',[[0,'Suivre le tracé de la façade'],[1,'Inverser le sens']],Number(values.reverse)||0)+
    input('Nombre à poser','quantity',values.quantity??1,'1','250')+input('Nombre par jour','rate',values.rate??1,'1','250')+
    input('Retrait depuis le départ (m)','offset',values.offset??0)+input('Joint entre éléments (m)','gap',values.gap??0)+
    input('Hauteur de pose au-dessus du niveau (m)','bottom',values.bottom??0)+
    select('Grue','crane',[['','Choisir une grue'],...supports('crane')],values.crane)+
    select('Point de prise','pickup',[['','Au pied de la grue'],...supports('pickup')],values.pickup):
    select('Niveau concerné','floor',[['','Sans niveau'],...study.floors.map(item=>[item.id,item.name])],values.floor))+
   select('Nacelle','lift',[['','Sans nacelle'],...supports('lift')],values.lift))+
   '<label class="field">Mode opératoire / observations<textarea name="notes" rows="2">'+esc(values.notes)+'</textarea></label>'+
   '<div class="row"><button class="primary">'+(editingPhase?'Enregistrer les modifications':'Ajouter au programme')+'</button>'+
   (editingPhase?'<button type="button" data-cancel-phase>Annuler la modification</button>':'')+'</div></form>';
 }
 function render(){
  stop();
  host.className='montage';
  if(!study){
   host.innerHTML='<section class="panel"><div class="row between"><h2>Concepts du projet</h2><button class="primary" data-new-concept>Nouveau concept</button></div>'+
    (concepts.length?'<ul class="list">'+concepts.map(item=>'<li class="row between"><div><strong>'+esc([item.zoneNumber,item.name].filter(Boolean).join(' · '))+'</strong>'+
     '<span class="muted">'+esc([item.plan?.name,(item.floors?.length??0)+' niveau(x)',(item.devices?.length??0)+' engin(s) ou aire(s)'].filter(Boolean).join(' · '))+'</span></div>'+
     '<a class="compact" href="#concept-montage/'+encodeURIComponent(item.id)+'" aria-label="Modifier '+esc(item.name)+'">Modifier</a>'+revisionSlot(item.id)+'</li>').join('')+'</ul>':'<p>Aucun concept enregistré.</p>')+
    '<p data-message role="status">'+esc(message)+'</p></section>';
   bindRecordRevisions(host,()=>concepts,save,()=>window.dispatchEvent(new Event('hashchange')));
   return;
  }
  const plan=study.plan,floor=currentFloor();
  const days=plans();
  if(activeDay>=days.length)activeDay=Math.max(0,days.length-1);
  host.innerHTML='<section class="panel">'+
   control(attrs('text','Numéro de la zone','zoneNumber',study.zoneNumber)+attrs('text','Nom de la zone','concept',study.name)+
    '<label class="field">Plan de base (PDF, PNG, JPEG, WebP)<input type="file" data-plan accept=".pdf,.png,.jpg,.jpeg,.webp"></label>')+
   '<p class="montage-hint">'+(plan?esc(plan.name)+' · '+(study.scale?'Échelle calibrée':'Échelle à calibrer'):'Importer un plan pour commencer. Pour un PDF, la première page est utilisée.')+'</p>'+
   (plan?'<div class="row montage-tabs"><button data-mode-button="scale" aria-pressed="'+(mode==='scale')+'">Calibrer avec deux points</button>'+
    '<button data-mode-button="floor" aria-pressed="'+(mode==='floor')+'" '+(!study.scale?'disabled':'')+'>Tracer le contour du bâtiment</button>'+
    '<button data-mode-button="device" aria-pressed="'+(mode==='device')+'" '+(!study.scale?'disabled':'')+'>Placer un engin ou une aire</button>'+
    (mode?'<button data-undo>Retirer le dernier point</button><button data-cancel-mode>Annuler</button>':'')+'</div>':'')+
   (study.devices.length?'<ul class="montage-list">'+study.devices.map(device=>'<li>'+esc(deviceTypes[device.kind])+' · '+esc(device.name)+
    (device.radius?' · '+fmt(device.radius)+' m':'')+' <button type="button" data-move-device="'+esc(device.id)+'">Modifier l’implantation</button></li>').join('')+'</ul>':'')+
   '<p data-message class="montage-status" role="status">'+esc(message||modeLabels[mode]||'')+'</p>'+
   (mode==='scale'?'<form data-scale>'+control(input('Distance réelle entre les deux points (m)','metres',drafts.scale?.metres??'','0.001'))+
    '<button class="primary">Appliquer l’échelle</button></form>':'')+
   (mode==='floor'?'<form data-floor>'+control(attrs('text','Nom du niveau','name',drafts.floor?.name??(!study.floors.length?'Rez-de-chaussée':'Niveau '+study.floors.length),'required')+
    input('Altitude de départ (m)','z',drafts.floor?.z??Math.max(0,...study.floors.map(item=>item.z+item.height)),'-1000')+
    input('Hauteur du bâtiment ou du niveau (m)','height',drafts.floor?.height??3,'0.01'))+'<button class="primary">Fermer le contour et créer le niveau</button></form>':'')+
   (mode==='device'?'<form data-device>'+control((editingDevice?'':select('Type','type',Object.entries(deviceTypes),deviceType))+
    (deviceType==='crane'?select('Modèle de levage','model',[['','Grue générique'],...catalogue.map(item=>[item.name,item.name])],drafts.device?.model):'')+
    attrs('text','Nom sur le plan','name',drafts.device?.name??'')+
    (deviceType==='crane'?craneInputs():''))+
    (deviceType==='crane'?'<p class="montage-hint">La vue est schématique. Indique les dimensions de la configuration retenue pour afficher les stabilisateurs à l’échelle.</p>':'')+
    '<button class="primary">Enregistrer l’emplacement</button></form>':'')+'</section>'+
   '<div class="montage-views"><section class="panel"><div class="row between"><h2>Plan 2D</h2>'+
   (floor?select('Niveau affiché','viewFloor',study.floors.map(item=>[item.id,item.name]),floor.id):'')+'</div>'+
   (plan?'<label class="field">Zoom du plan<input type="range" min="1" max="8" step="any" data-zoom value="'+zoom+'"></label>':'')+
   '<svg role="img" aria-label="Plan de montage interactif" data-plan-view><g data-bg></g><g data-drawing></g><circle data-plan-snap fill="#fff" stroke="#ba152c" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none" visibility="hidden"/></svg></section>'+
   '<section class="panel"><div class="row between"><h2>Vue 3D</h2><button type="button" data-add-upper'+(floor?'':' hidden')+'>Ajouter un étage au-dessus</button></div>'+
   (floor&&mode!=='floor'?'<form data-floor-height>'+control(input('Hauteur du niveau affiché (m)','height',floor.height,'0.01'))+
    '<button type="submit" class="primary">Appliquer la hauteur</button><p role="status" data-height-status></p></form>':'')+
   '<p class="montage-hint">Glisser pour tourner et incliner la scène. Molette pour zoomer.</p><p data-caption class="montage-hint"></p><svg style="touch-action:none;cursor:grab" role="img" aria-label="Volumes du bâtiment et séquence de montage" data-spatial-view><g data-bg></g><g data-drawing></g></svg></section></div>'+
   '<section class="panel"><h2>Programme de montage</h2>'+
   (days.length?'<div class="montage-timeline" aria-label="Jours du programme">'+days.map((day,i)=>
    '<button data-day="'+i+'" aria-pressed="'+(activeDay===i)+'">'+dayText(day.day)+' · '+day.tasks.filter(t=>t.index!==null).length+' pose(s)</button>').join('')+'</div>'+
    '<div class="row"><button data-play>Lire la séquence</button><button data-next-step>Étape suivante</button><p data-clock aria-live="polite"></p></div>':'')+
   (study.phases.length?'<ol class="montage-list">'+study.phases.map((phase,index)=>'<li><strong>'+esc(phase.title)+'</strong> · '+dayText(phase.day)+
    (phase.kind==='pose'?' · '+phase.quantity+' élément(s), '+phase.rate+' / jour · '+esc(floorFor(phase.floor)?.name):' · Opération intermédiaire')+
    (phase.notes?' · '+esc(phase.notes):'')+' <button data-edit-phase="'+esc(phase.id)+'">Modifier</button> '+
    '<button title="Avancer cette phase dans la journée" data-phase-order="-1" data-phase-index="'+index+'" '+(!index?'disabled':'')+'>Monter</button> '+
    '<button title="Reculer cette phase dans la journée" data-phase-order="1" data-phase-index="'+index+'" '+(index===study.phases.length-1?'disabled':'')+'>Descendre</button> '+
    '<button data-remove-phase="'+esc(phase.id)+'">Retirer</button></li>').join('')+'</ol>':'')+
   phaseForm()+'<p data-phase-message role="status">'+esc(message)+'</p></section>'+
   '<section class="panel">'+plausibilityMarkup(review())+(validationFor(review())?reportButtons('data-print-montage'):'')+'</section>';
  draw();
 }
 function drawPlanViewport(svg,w=study.plan.width,h=study.plan.height){
  origin.x=Math.max(0,Math.min(w-w/zoom,origin.x));
  origin.y=Math.max(0,Math.min(h-h/zoom,origin.y));
  svg.setAttribute('viewBox',[origin.x,origin.y,w/zoom,h/zoom].join(' '));
 }
 function zoomPlan(svg,next,anchor){
  if(!svg||!study.plan||next===zoom)return;
  const {width,height}=study.plan;
  const focus=anchor??{x:origin.x+width/(2*zoom),y:origin.y+height/(2*zoom)};
  origin={x:focus.x-(focus.x-origin.x)*zoom/next,y:focus.y-(focus.y-origin.y)*zoom/next};
  zoom=next;
  drawPlanViewport(svg);
  host.querySelector('[data-zoom]').value=zoom;
 }
 const planPoint=(svg,event)=>new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
 let rasterSource,rasterContext;
 function snapOnPlan(svg,point){
  const plan=study?.plan;
  if(!plan)return null;
  if(rasterSource!==plan.src){
   rasterSource=plan.src;
   rasterContext=null;
   const image=new Image();
   image.src=plan.src;
   image.decode().then(()=>{
    if(rasterSource!==plan.src)return;
    const canvas=document.createElement('canvas');
    canvas.width=plan.width;canvas.height=plan.height;
    rasterContext=canvas.getContext('2d',{willReadFrequently:true});
    rasterContext.drawImage(image,0,0,canvas.width,canvas.height);
   }).catch(()=>{});
  }
  if(!rasterContext)return null;
  const radius=Math.max(3,Math.min(28,Math.ceil(12/Math.abs(svg.getScreenCTM().a))));
  const left=Math.max(0,Math.floor(point.x)-radius-3),top=Math.max(0,Math.floor(point.y)-radius-3);
  const width=Math.min(plan.width-left,2*radius+7),height=Math.min(plan.height-top,2*radius+7);
  if(width<7||height<7)return null;
  const rgba=rasterContext.getImageData(left,top,width,height).data;
  const gray=new Float32Array(width*height);
  for(let i=0;i<gray.length;i++)gray[i]=.299*rgba[4*i]+.587*rgba[4*i+1]+.114*rgba[4*i+2];
  let best=null,score=2500;
  for(let y=3;y<height-3;y++)for(let x=3;x<width-3;x++){
   const distance=Math.hypot(left+x-point.x,top+y-point.y);
   if(distance>radius)continue;
   let xx=0,xy=0,yy=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const i=(y+dy)*width+x+dx,gx=(gray[i+1]-gray[i-1])/2,gy=(gray[i+width]-gray[i-width])/2;
    xx+=gx*gx;xy+=gx*gy;yy+=gy*gy;
   }
   const strength=(xx+yy-Math.hypot(xx-yy,2*xy))/2/(1+distance*distance*.12);
   if(strength>score){score=strength;best={x:left+x+.5,y:top+y+.5};}
  }
  return best;
 }
 host.onwheel=event=>{
  const scene=event.target.closest('[data-spatial-view]');
  if(scene&&study){
   event.preventDefault();
   sceneZoom=Math.min(8,Math.max(.7,sceneZoom*Math.exp(-event.deltaY*.0015)));
   draw();return;
  }
  const svg=event.target.closest('[data-plan-view]');
  if(!svg||!study?.plan)return;
  const unit=event.deltaMode===1?16:event.deltaMode===2?window.innerHeight:1;
  if(Math.abs(event.deltaX)>Math.abs(event.deltaY)){
   event.preventDefault();
   const delta=Math.max(-240,Math.min(240,event.deltaX*unit));
   zoomPlan(svg,Math.max(1,Math.min(8,zoom*Math.exp(-delta*.0018))),planPoint(svg,event));
  }else if(zoom>1&&event.deltaY){
   const before=origin.y;
   origin.y+=event.deltaY*unit/Math.abs(svg.getScreenCTM().d);
   drawPlanViewport(svg);
   if(origin.y!==before)event.preventDefault();
  }
  svg.querySelector('[data-plan-snap]').setAttribute('visibility','hidden');
 };
 host.onpointerdown=event=>{
  const scene=event.target.closest('[data-spatial-view]');
  if(scene&&study&&event.button===0){
   scene.setPointerCapture(event.pointerId);
   sceneDrag={id:event.pointerId,x:event.clientX,y:event.clientY};return;
  }

  const svg=event.target.closest('[data-plan-view]');
  ignoreClick=false;
  if(!svg||!study?.plan||zoom===1||event.button!==0)return;
  drag={svg,id:event.pointerId,x:event.clientX,y:event.clientY,start:{...origin},matrix:svg.getScreenCTM().inverse()};
 };
 host.onpointermove=event=>{
  if(sceneDrag?.id===event.pointerId){
   angle+=(event.clientX-sceneDrag.x)*.009;
   elevation=Math.min(1.48,Math.max(.12,elevation+(event.clientY-sceneDrag.y)*.007));
   sceneDrag={id:event.pointerId,x:event.clientX,y:event.clientY};draw();return;
  }

  const svg=event.target.closest('[data-plan-view]');
  if(svg&&mode==='scale'&&!ignoreClick){
   const dot=svg.querySelector('[data-plan-snap]'),point=snapOnPlan(svg,planPoint(svg,event));
   dot.setAttribute('visibility',point?'visible':'hidden');
   if(point){
    dot.setAttribute('cx',point.x);dot.setAttribute('cy',point.y);
    dot.setAttribute('r',6/Math.abs(svg.getScreenCTM().a));
   }
  }
  if(!drag||event.pointerId!==drag.id)return;
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
  if(!ignoreClick&&Math.hypot(dx,dy)<4)return;
  if(!ignoreClick){ignoreClick=true;drag.svg.setPointerCapture(drag.id);}
  origin={x:drag.start.x-dx*drag.matrix.a-dy*drag.matrix.c,y:drag.start.y-dx*drag.matrix.b-dy*drag.matrix.d};
  drawPlanViewport(drag.svg);
 };
 host.onpointerup=host.onpointercancel=host.onlostpointercapture=()=>{drag=null;sceneDrag=null;};
 function draw(){
  const plan=study.plan;
  const top=host.querySelector('[data-plan-view]'),iso=host.querySelector('[data-spatial-view]');
  if(!top||!iso)return;
  const w=plan?.width??900,h=plan?.height??560;
  drawPlanViewport(top,w,h);
  if(mode)top.setAttribute('data-mode',mode);
  const background=safeRaster(plan?.src);
  for(const svg of [top,iso]){
   const bg=svg.querySelector('[data-bg]');
   if(background&&!bg.firstElementChild)bg.innerHTML='<image href="'+background+'" width="'+w+'" height="'+h+'"/>';
  }
  const floor=currentFloor();
  const size=Math.max(w,h)/100;
  const points=draft.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+size*.52+'" fill="#bb162d"/>').join('');
  const line=(a,b,style)=>'<line x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" '+style+'/>';
  const text=(p,label)=>'<text x="'+p.x+'" y="'+p.y+'">'+esc(label)+'</text>';
  const polygon=(points,fill,stroke='#315c6b')=>'<polygon points="'+pointString(points)+'" fill="'+fill+'" stroke="'+stroke+'" vector-effect="non-scaling-stroke"/>';
  const planned=editingPhase?study.phases.find(item=>item.id===editingPhase):null;
  const {completed,active,t}=activeTasks();
  const clock=host.querySelector('[data-clock]');
  if(clock){
   const day=plans()[activeDay];
   const label=dayText(day.day)+' · '+(active?active.phase.title+(active.index===null?'':' · élément '+(active.index+1)):'Journée terminée');
   if(clock.textContent!==label)clock.textContent=label;
   const caption=host.querySelector('[data-caption]');
   if(caption.textContent!==label)caption.textContent=label;
  }
  const activePhase=active?.phase??planned;
  const craneLayout=device=>{
   const spec=dimensions(device),metres=study.scale;
   if(!metres)return null;
   const theta=(Number(device.heading)||0)*Math.PI/180;
   const boomAngle=(Number(device.boomHeading)||0)*Math.PI/180;
   const at=(x,y,z=0)=>({x:device.x+(x*Math.cos(theta)-y*Math.sin(theta))/metres,
    y:device.y+(x*Math.sin(theta)+y*Math.cos(theta))/metres,z});
   const {supportLength:L,supportWidth:W,chassisWidth,padSize}=spec;
   const rectangle=(x,y,length,width,z=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>at(x+a*length/2,y+b*width/2,z));
   const legs=L&&W?[-1,1].flatMap(a=>[-1,1].map(b=>({
    start:at(a*L/2,0),end:at(a*L/2,b*W/2),pad:padSize?rectangle(a*L/2,b*W/2,padSize,padSize):[]
   }))):[];
   return {spec,at,legs,chassis:L&&chassisWidth?rectangle(0,0,L,chassisWidth):[],
    tip:{x:device.x+spec.radius*Math.cos(boomAngle)/metres,y:device.y+spec.radius*Math.sin(boomAngle)/metres,z:spec.hookHeight}};
  };
  const devices=study.devices.filter(device=>device.id!==editingDevice);
  const currentDeviceForm=host.querySelector('[data-device]');
  if(mode==='device'&&draft.length===1&&currentDeviceForm){
   devices.push({...Object.fromEntries(new FormData(currentDeviceForm)),...draft[0],kind:deviceType,id:editingDevice||'draft',name:currentDeviceForm.elements.name.value||'Implantation'});
  }
  const footprints=new Map(devices.filter(device=>device.kind==='crane').map(device=>[device.id,craneLayout(device)]));
  const gear=devices.map(device=>{
   const model=footprints.get(device.id),radius=(model?.spec.radius??0)/study.scale;
   const color=device.kind==='crane'?'#a24b12':device.kind==='lift'?'#7845a1':'#117969';
   const footprint=model?'<g data-crane-footprint>'+
    (model.chassis.length?polygon(model.chassis,'#c8a481',color):'')+
    (model.legs.length?polygon([0,2,3,1].map(index=>model.legs[index].end),'none',color):'')+
    model.legs.map(leg=>line(leg.start,leg.end,'stroke="'+color+'" stroke-width="3" vector-effect="non-scaling-stroke"')+
     (leg.pad.length?polygon(leg.pad,'#fff2d4',color):'')).join('')+'</g>':'';
   return (radius>0?'<circle cx="'+device.x+'" cy="'+device.y+'" r="'+radius+'" fill="none" stroke="'+color+'" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>':'')+
    footprint+'<circle cx="'+device.x+'" cy="'+device.y+'" r="'+(size*.26)+'" fill="'+color+'"/>'+text({x:device.x+size,y:device.y-size},device.name);
  }).join('');
  const loads=new Map();
  const loadFor=task=>{
   if(task.index===null)return null;
   const phase=task.phase;
   if(!loads.has(phase.id))loads.set(phase.id,placement(phase,floorFor(phase.floor),labelElement(phase.element),study.scale));
   return loads.get(phase.id)?.[task.index];
  };
  const installed=completed.map(loadFor).filter(Boolean);
  const target=active&&loadFor(active);
  const pickup=activePhase&&deviceFor(activePhase.pickup||activePhase.crane);
  const motion=target&&pickup?liftPosition(target,pickup,t):null;
  const crane=activePhase&&deviceFor(activePhase.crane);
  const lift=activePhase&&deviceFor(activePhase.lift);
  const form=host.querySelector('[data-phase]');
  const intendedFloor=floorFor(form?.elements.namedItem('floor')?.value);
  const intendedIndex=form?.elements.namedItem('edge')?.value;
  const intendedEdge=intendedFloor&&intendedIndex!==undefined&&intendedIndex!==''?Number(intendedIndex):-1;
  const guide=intendedEdge>=0?line(intendedFloor.points[intendedEdge],intendedFloor.points[(intendedEdge+1)%intendedFloor.points.length],
   'stroke="#a13117" stroke-width="4" stroke-dasharray="8 4" vector-effect="non-scaling-stroke"'):'';
  top.querySelector('[data-drawing]').innerHTML=(floor?polygon(floor.points,'#d4445b21','#b21532')+floor.points.map((a,i)=>{
   const b=floor.points[(i+1)%floor.points.length];
   return text({x:(a.x+b.x)/2,y:(a.y+b.y)/2},'F'+(i+1));
  }).join(''):'')+gear+guide+
   installed.map(load=>line(load.a,load.b,'stroke="#176f78" stroke-width="4" vector-effect="non-scaling-stroke"')).join('')+
   (motion?'<polyline points="'+pointString(motion.path)+'" fill="none" stroke="#c6631c" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>'+text(motion.position,'◆'):'')+
   '<polyline points="'+pointString(draft)+'" fill="none" stroke="#bb162d" stroke-width="2"/>'+points;

  const cos=Math.cos(angle),sin=Math.sin(angle),vertical=Math.cos(elevation)/(study.scale||1),ground=Math.sin(elevation);
  const project=p=>({x:p.x*cos-p.y*sin,y:(p.x*sin+p.y*cos)*ground-(p.z??0)*vertical});
  const projectLevel=(p,z)=>project({...p,z});
  const plot=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}].map(project);
  const wallFaces=[];
  const floorDraft=host.querySelector('[data-floor]');
  const draftHeight=floorDraft?.elements.height.valueAsNumber;
  const draftZ=floorDraft?.elements.z.valueAsNumber;
  const volumeDraft=mode==='floor'&&study.scale&&validContour(draft)&&draftHeight>0&&Number.isFinite(draftZ)?
   [{points:draft,z:draftZ,height:draftHeight}]:[];
  for(const item of [...study.floors,...volumeDraft]){
   const bottom=item.points.map(p=>projectLevel(p,item.z));
   const roof=item.points.map(p=>projectLevel(p,item.z+item.height));
   bottom.forEach((p,i)=>{
    const j=(i+1)%bottom.length;
    wallFaces.push({pts:[p,bottom[j],roof[j],roof[i]],fill:'#8eb1bf',order:(p.y+bottom[j].y)/2});
   });
   wallFaces.push({pts:roof,fill:'#d1e5ed',order:Math.max(...bottom.map(p=>p.y))+.001});
  }
  wallFaces.sort((a,b)=>a.order-b.order);
  const moving=target&&motion?(()=>{
   const middle={x:(target.a.x+target.b.x)/2,y:(target.a.y+target.b.y)/2};
   const apply=p=>({x:p.x-middle.x+motion.position.x,y:p.y-middle.y+motion.position.y,z:motion.position.z});
   return {...target,a:apply(target.a),b:apply(target.b)};
  })():null;
  const panels=[...installed,...(moving?[moving]:[])];
  const screenPanel=panel=>[project(panel.a),project(panel.b),projectLevel(panel.b,panel.b.z+panel.height),projectLevel(panel.a,panel.a.z+panel.height)];
  const cranes=devices.filter(device=>device.kind==='crane').map(device=>{
   const model=footprints.get(device.id);
   if(!model)return {markup:'',vertices:[]};
   const {spec,legs,chassis,tip}=model,base=project(device),head=projectLevel(device,spec.hookHeight);
   const vertices=[base,head,...legs.flatMap(leg=>[project(leg.end),...leg.pad.map(project)]),...chassis.map(project)];
   const stroke='stroke="#a24b12" stroke-width="3" vector-effect="non-scaling-stroke"';
   const support=legs.map(leg=>line(projectLevel(leg.start,.65),projectLevel(leg.end,.65),stroke)+line(projectLevel(leg.end,.65),project(leg.end),stroke)+
    (leg.pad.length?polygon(leg.pad.map(project),'#fff2d4','#a24b12'):'')).join('');
   const body=chassis.map(point=>projectLevel(point,1.15));
   const carrier=body.length?chassis.map((point,i)=>{
    const next=(i+1)%chassis.length;
    return polygon([project(point),project(chassis[next]),body[next],body[i]],'#926d4d','#62452d');
   }).join('')+polygon(body,'#c8a481','#62452d'):'';
   let jib='';
   if(spec.hookHeight>0){
    const tower=/à tour/.test(craneModel(device.model)?.cat??'');
    const end=project(tip);
    if(spec.radius>0){
     vertices.push(end);
     jib=tower?line(base,head,stroke)+line(head,end,stroke):line(base,end,stroke);
     jib+=line(end,projectLevel(tip,Math.max(0,spec.hookHeight-2)),'stroke="#4b392b" vector-effect="non-scaling-stroke"');
    }else jib=line(base,head,stroke);
   }
   return {vertices,markup:'<g data-crane-3d>'+support+carrier+jib+
    text({x:base.x+size*.4,y:base.y-size*.3},device.name)+'</g>'};
  });
  const boom=crane&&projectLevel(crane,dimensions(crane).hookHeight||Math.max(4,(target?.a.z??0)+(target?.height??0)+3));
  const hook=moving&&projectLevel(motion.position,moving.a.z+moving.height+.5);
  const traced=mode==='floor'?draft.map(p=>projectLevel(p,Number.isFinite(draftZ)?draftZ:0)):[];
  const vertices=[...plot,...traced,...wallFaces.flatMap(face=>face.pts),...panels.flatMap(screenPanel),...study.devices.map(project),
   ...cranes.flatMap(crane=>crane.vertices),...(boom?[boom]:[]),...(hook?[hook]:[])];
  const xs=vertices.map(p=>p.x),ys=vertices.map(p=>p.y),padding=size*4;
  const width=(Math.max(...xs)-Math.min(...xs)+padding*2)/sceneZoom,height=(Math.max(...ys)-Math.min(...ys)+padding*2)/sceneZoom;
  iso.setAttribute('viewBox',[(Math.min(...xs)+Math.max(...xs)-width)/2,(Math.min(...ys)+Math.max(...ys)-height)/2,width,height].join(' '));
  const raster=iso.querySelector('[data-bg] image');
  if(raster)raster.setAttribute('transform','matrix('+[cos,sin*ground,-sin,cos*ground,0,0].join(' ')+')');
  iso.querySelector('[data-drawing]').innerHTML=(background?'':polygon(plot,'#eaf1f3'))+
   wallFaces.map(face=>polygon(face.pts,face.fill,'#1b5266')).join('') +
   (traced.length?'<polyline data-contour-preview points="'+pointString(traced)+'" fill="none" stroke="#bc162e" stroke-width="3" vector-effect="non-scaling-stroke"/>'+
    traced.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+size*.32+'" fill="#bc162e"/>').join(''):'')+
   panels.map(panel=>polygon(screenPanel(panel),panel===moving?'#f19143':'#2c9fa5')).join('')+
   devices.filter(device=>device.kind!=='crane').map(device=>text(project(device),device.name)).join('')+cranes.map(crane=>crane.markup).join('')+
   (lift?polygon([project(lift),projectLevel(lift,2),projectLevel({...lift,x:lift.x+size},2),project({...lift,x:lift.x+size})],'#8658a9','#50316b'):'')+
   (hook?(boom?line(boom,hook,'stroke="#b85a20" stroke-width="2" vector-effect="non-scaling-stroke"'):'')+
    line(hook,projectLevel(motion.position,moving.a.z+moving.height),'stroke="#402f22" vector-effect="non-scaling-stroke"'):'');
 }
 function setMode(next){
  mode=next;draft=[];message='';render();
 }
 const review=()=>study?.scale&&study.floors.length&&plans().some(day=>day.tasks.length)?{
  project:project.id,id:study.id,tool:'Concept de montage',label:study.name,
  href:'#concept-montage/'+encodeURIComponent(study.id),signature:fingerprint([study,elements])
 }:null;
 function print(button){
  const context=review(),validation=validationFor(context);
  if(!validation)return;
  const days=plans();
  const methodology=days.map(day=>{
   const byPhase=new Map();
   for(const {phase} of day.tasks)byPhase.set(phase,(byPhase.get(phase)??0)+1);
   return '<h3>'+dayText(day.day)+'</h3>'+table(['Phase','Niveau','Éléments','Grue / nacelle','Méthode'],[...byPhase].map(([phase,count])=>[
    phase.title,floorFor(phase.floor)?.name,phase.kind==='pose'?count+' × '+elementLabel(labelElement(phase.element)??{}):'—',
    [deviceFor(phase.crane)?.name,deviceFor(phase.lift)?.name].filter(Boolean).join(' / '),phase.notes
   ]));
  }).join('');
  const views=[...host.querySelectorAll('[data-plan-view],[data-spatial-view]')].map(svg=>svg.outerHTML).join('');
  printReport(project,'Méthode de montage · '+study.name,'<h2>Implantation et vue du scénario</h2>'+views+
   '<h2>Niveaux</h2>'+table(['Niveau','Altitude (m)','Hauteur (m)'],study.floors.map(item=>[item.name,fmt(item.z),fmt(item.height)]))+
   '<h2>Évolution jour par jour</h2>'+methodology+'<p>Vue de planification. Capacités, obstacles, appuis et conditions de levage à contrôler dans le plan de levage.</p>',{archive:button.hasAttribute('data-archive-report')?{button,context,validation}:null});
 }
 host.onclick=event=>{
  const button=event.target.closest('button');
  if(button?.hasAttribute('data-new-concept'))return create();
  if(!study)return;
  if(button?.dataset.modeButton){editingDevice='';delete drafts.device;return setMode(button.dataset.modeButton);}
  if(button?.dataset.moveDevice){
   const device=deviceFor(button.dataset.moveDevice);
   editingDevice=device.id;deviceType=device.kind;
   drafts.device={...device};mode='device';draft=[{x:device.x,y:device.y}];message='';render();
   return;
  }
  if(button?.hasAttribute('data-add-upper')){
   const floor=currentFloor();
   if(!floor)return;
   const name='Étage '+study.floors.length;
   drafts.floor={name,z:Number(floor.z)+Number(floor.height),height:floor.height};
   mode='floor';draft=floor.points.map(point=>({...point}));message='Contour repris du niveau inférieur. Vérifie l’altitude et la hauteur, puis crée le niveau.';
   render();host.querySelector('[data-floor] input').focus();
   return;
  }
  if(button?.hasAttribute('data-undo')){draft.pop();draw();return;}
  if(button?.hasAttribute('data-cancel-mode')){editingDevice='';return setMode('');}
  if(button?.hasAttribute('data-print-montage'))return print(button);
  if(button?.dataset.day!==undefined){stop();activeDay=Number(button.dataset.day);dayProgress=0;render();return;}
  if(button?.hasAttribute('data-next-step')){
   stop();
   const day=plans()[activeDay];
   if(dayProgress>=day.tasks.length&&activeDay+1<plans().length){activeDay++;dayProgress=0;render();return;}
   dayProgress=Math.min(day.tasks.length,Math.floor(dayProgress)+1);draw();return;
  }
  if(button?.hasAttribute('data-play')){
   if(frame){stop();return;}
   const days=plans();
   if(dayProgress>=days[activeDay].tasks.length)dayProgress=0;
   let start=performance.now(),initial=dayProgress;
   button.textContent='Pause';
   const animate=now=>{
    if(!host.isConnected){frame=0;return;}
    const end=days[activeDay].tasks.length;
    dayProgress=Math.min(end,initial+(now-start)/1250);draw();
    if(dayProgress>=end&&activeDay===days.length-1){stop();return;}
    if(dayProgress>=end&&now>=start+(end-initial)*1250+650){
     activeDay++;
     dayProgress=0;
     start=now;initial=0;
     for(const day of host.querySelectorAll('[data-day]'))day.setAttribute('aria-pressed',String(Number(day.dataset.day)===activeDay));
    }
    frame=requestAnimationFrame(animate);
   };
   frame=requestAnimationFrame(animate);return;
  }
  if(button?.dataset.phaseOrder){
   const index=Number(button.dataset.phaseIndex),target=index+Number(button.dataset.phaseOrder);
   const phases=[...study.phases];
   if(target<0||target>=phases.length)return;
   [phases[index],phases[target]]=[phases[target],phases[index]];
   if(commit({phases})){dayProgress=0;render();}
   return;
  }
  if(button?.dataset.editPhase){
   editingPhase=button.dataset.editPhase;delete drafts.phase;
   phaseKind=study.phases.find(item=>item.id===editingPhase).kind;render();
   host.querySelector('[data-phase]').scrollIntoView({block:'nearest'});
   return;
  }
  if(button?.hasAttribute('data-cancel-phase')){editingPhase='';delete drafts.phase;render();return;}
  if(button?.dataset.removePhase&&confirm('Retirer cette phase du programme ?')){
   if(commit({phases:study.phases.filter(item=>item.id!==button.dataset.removePhase)})){dayProgress=0;render();}
   return;
  }
  const svg=event.target.closest('[data-plan-view]');
  if(svg&&ignoreClick){ignoreClick=false;return;}
  if(svg&&mode&&study.plan){
   const coords=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
   const {width,height}=study.plan;
   if(coords.x<0||coords.y<0||coords.x>width||coords.y>height)return;
   if(mode==='floor'&&draft.length>=3){
   const first=new DOMPoint(draft[0].x,draft[0].y).matrixTransform(svg.getScreenCTM());
   if(Math.hypot(first.x-event.clientX,first.y-event.clientY)<10){
    host.querySelector('[data-floor]').requestSubmit();
    return;
   }
  }
  const p=(mode==='scale'&&!event.altKey?snapOnPlan(svg,coords):null)??{x:coords.x,y:coords.y};
   if(mode==='device')draft=[p];
   else if(mode==='scale'&&draft.length===2)draft=[p];
   else draft.push(p);
   draw();
  }
 };
 host.oninput=event=>{
  const field=event.target;
  if(field.hasAttribute('data-zoom'))zoomPlan(host.querySelector('[data-plan-view]'),Number(field.value));
  if(field.name==='zoneNumber')commit({zoneNumber:field.value});
  if(field.name==='concept'&&field.value.trim())commit({name:field.value.trim()});
  const which=field.form&&['scale','floor','device','phase'].find(key=>field.form.hasAttribute('data-'+key));
  if(which)drafts[which]=Object.fromEntries(new FormData(field.form));
  if(which==='device'||which==='floor'||which==='phase'&&field.name==='edge')draw();
 };
 host.onchange=async event=>{
  const field=event.target;
  if(field.hasAttribute('data-plan')&&field.files[0]){
   if(study.plan&&(study.floors.length||study.devices.length||study.scale)){
    notice('Crée un nouveau concept pour changer de plan après calibration ou implantation.');return;
   }
   stop();field.disabled=true;notice('Import du plan en cours…');
   try{
    const plan=await rasterize(field.files[0]);
    if(host.isConnected&&commit({plan})){zoom=1;origin={x:0,y:0};setMode('scale');}
   }catch(error){notice('Impossible d’importer le plan. '+error.message);}
   finally{field.disabled=false;}
   return;
  }
  if(field.name==='viewFloor'){floorId=field.value;draw();}
  if(field.name==='model'&&field.form?.hasAttribute('data-device')){
   const previous=Object.fromEntries(new FormData(field.form));
   drafts.device={...previous,...(craneModel(field.value)?.geometry??{}),model:field.value};render();return;
  }
  if(field.name==='type'&&field.form?.hasAttribute('data-device')){deviceType=field.value;render();}
  if(field.form?.hasAttribute('data-phase')&&['kind','floor'].includes(field.name)){
   drafts.phase=Object.fromEntries(new FormData(field.form));
   phaseKind=drafts.phase.kind;
   if(field.name==='floor'){
    drafts.phase.edge='0';
    if(floorFor(field.value))floorId=field.value;
   }
   render();
  }
 };
 host.onsubmit=event=>{
  if(event.target.matches('[data-plausibility]')){
   event.preventDefault();
   const error=savePlausibility(review(),event.target);
   if(error)event.target.querySelector('[role=status]').textContent=error;
   else render();
   return;
  }
  event.preventDefault();
  const form=event.target;
  const data=new FormData(form);
  const n=key=>Number(data.get(key));
  if(form.hasAttribute('data-scale')){
   const scale=scaleFor(draft,n('metres'));
   if(!scale||!Number.isFinite(scale))return notice('Indique deux points distincts et leur distance réelle.');
   const resized={...study,scale};
   if(resized.phases.some(item=>item.kind==='pose'&&!placement(item,floorFor(item.floor),labelElement(item.element),scale)))
    return notice('Cette échelle rend au moins une implantation existante incompatible.');
   if(commit({scale})){delete drafts.scale;setMode('');}
  }
  if(form.hasAttribute('data-floor-height')){
   const floor=currentFloor(),height=n('height');
   if(!floor||!Number.isFinite(height)||height<=0)return;
   const updated={...floor,height};
   const status=form.querySelector('[data-height-status]');
   if(study.phases.some(phase=>phase.kind==='pose'&&phase.floor===floor.id&&!placement(phase,updated,labelElement(phase.element),study.scale))){
    status.textContent='Cette hauteur est trop faible pour une phase de pose existante.';
    return;
   }
   if(commit({floors:study.floors.map(item=>item.id===floor.id?updated:item)})){
    status.textContent='Hauteur enregistrée.';
    const printButton=host.querySelector('[data-print-montage]');
    if(printButton)printButton.hidden=true;
    draw();
   }else status.textContent='Enregistrement impossible.';
   return;
  }
  if(form.hasAttribute('data-floor')){
   if(!validContour(draft))return notice('Trace au moins trois sommets distincts, sans croiser les bords.');
   const item={id:uid(),name:data.get('name').trim(),z:n('z'),height:n('height'),points:draft};
   if(!item.name||!Number.isFinite(item.z)||!(item.height>0&&Number.isFinite(item.height)))return notice('Renseigne le nom, l’altitude et la hauteur.');
   if(commit({floors:[...study.floors,item]})){floorId=item.id;delete drafts.floor;setMode('');}
  }
  if(form.hasAttribute('data-device')){
   if(draft.length!==1)return notice('Clique sur le plan pour placer cet engin.');
   const model=data.get('model')||'';
   const item={id:editingDevice||uid(),kind:deviceType,model,name:data.get('name').trim()||model||deviceTypes[deviceType],
    ...(deviceType==='crane'?{...Object.fromEntries(craneFields.map(([key])=>[key,n(key)])),heading:n('heading'),boomHeading:n('boomHeading')}:{}),...draft[0]};
   const devices=editingDevice?study.devices.map(device=>device.id===editingDevice?item:device):[...study.devices,item];
   if(commit({devices})){editingDevice='';delete drafts.device;setMode('');}
  }
  if(form.hasAttribute('data-phase')){
   const kind=phaseKind,element=data.get('element'),day=n('day');
   if(!Number.isInteger(day)||day<1||day>3650)return notice('Saisis un numéro de jour entier.');
   const phase={id:editingPhase||uid(),kind,day,title:data.get('title').trim()||kinds[kind],notes:data.get('notes').trim(),
    element,floor:data.get('floor'),edge:n('edge'),offset:n('offset'),gap:n('gap'),bottom:n('bottom'),
    reverse:data.get('reverse')==='1',quantity:n('quantity'),rate:n('rate'),crane:data.get('crane'),pickup:data.get('pickup'),lift:data.get('lift')};
   if(kind==='pose'){
    if(!study.scale||!deviceFor(phase.crane)||!floorFor(phase.floor)||!labelElement(element))
     return notice('Calibre le plan puis sélectionne un niveau, un élément dimensionné et une grue implantée.');
    if(![phase.quantity,phase.rate].every(value=>Number.isInteger(value)&&value>=1&&value<=250))
     return notice('Saisis des nombres entiers de 1 à 250 pour la quantité et la cadence.');
    const supportsPlacement=placement(phase,floorFor(phase.floor),labelElement(element),study.scale);
    if(!supportsPlacement)return notice('Les éléments, leurs joints ou la hauteur de pose dépassent les dimensions disponibles de la façade.');
    if(day+Math.ceil(phase.quantity/phase.rate)-1>3650)return notice('La fin de cette phase dépasse le jour 3650.');
   }
   const phases=editingPhase?study.phases.map(item=>item.id===editingPhase?phase:item):[...study.phases,phase];
   if(commit({phases})){editingPhase='';delete drafts.phase;dayProgress=0;message='Phase enregistrée.';render();}
  }
 };
 render();
 fetch(new URL('./montage-cranes.json',import.meta.url)).then(response=>response.ok?response.json():[]).then(items=>{
  catalogue=items;
  if(host.isConnected&&mode==='device')render();
  else if(host.isConnected&&study)draw();
 }).catch(()=>{});
}
