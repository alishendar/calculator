import {drawingWheel,inkSnap,compass,northAt,azimuth} from './metre-calage.mjs';
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const bearing=(a,b)=>Math.atan2(b[0]-a[0],a[1]-b[1])*180/Math.PI;
const normalize=d=>(d%360+360)%360;
const directions=['N','NE','E','SE','S','SO','O','NO'];

export function mountSituation(host,{views,save,esc,fmt,importPage,forPages,startZone}){
 const find=id=>views().find(v=>v.id===id);
 const plans=()=>views().filter(v=>v.groundPlan);
 let planId='',selected='',mode='',points=[],message='',page=1,distance='',angle=0,tilt=57,magnification=1;
 const urls=new Map();
 const elevationCrop=drawingWheel(host,'[data-pick="elevation"]');
 const src=v=>{
  if(!urls.has(v.id))urls.set(v.id,URL.createObjectURL(v.blob));
  return urls.get(v.id);
 };
 const plan=()=>find(planId)||plans()[0];
 const faces=()=>plan()?.facades||[];
 const face=()=>faces().find(f=>f.id===selected);
 const button=(action,label)=>'<button type="button" data-action="'+action+'">'+label+'</button>';
 const inputFile=(key,label)=>'<label>'+label+'<input type="file" data-file="'+key+'" accept=".pdf,.png,.jpg,.jpeg,.webp"></label>';
 const docLabel=v=>[v.building,v.groundPlan?v.floorLabel:v.facadeLabel,v.name].filter(Boolean).join(' · ');
 function catalogue(){
  const groups=new Map();
  for(const v of views()){
   if(!v.groundPlan&&!v.situationKind&&!plans().some(p=>p.facades?.some(f=>f.elevation===v.id)))continue;
   const group=v.building||'Documents à classer';
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push(v);
  }
  const batch=(kind,label)=>'<label>'+label+'<input type="file" multiple data-file="'+kind+'" accept=".pdf,.png,.jpg,.jpeg,.webp"></label>';
  return '<section class="metre-card"><h2>Documents de base</h2><div class="metre-controls">'+batch('plan','Importer les plans d’étage')+batch('batch-elevation','Importer les élévations')+'</div><p>Sélectionne plusieurs fichiers à la fois. Chaque page de PDF peut être classée séparément.</p>'+
   [...groups].map(([group,items])=>'<h3>'+esc(group)+'</h3>'+items.map(v=>{
    const label=(v.groundPlan?v.floorLabel:v.facadeLabel)||'';
    return '<details data-doc="'+esc(v.id)+'"><summary>'+esc([v.groundPlan?'Plan':'Élévation',label,v.name].filter(Boolean).join(' · '))+'</summary>'+
     '<div class="metre-controls"><label>Bâtiment / bloc<input data-block value="'+esc(v.building||'')+'"></label><label>'+(v.groundPlan?'Étage':'Façade')+'<input data-label value="'+esc(label)+'"></label><label>Détails / repère<input data-note value="'+esc(v.docNote||'')+'"></label></div>'+
     (!v.groundPlan&&plans().length?'<fieldset><legend>Plans d’étage associés</legend>'+plans().map(p=>'<label><input type="checkbox" data-related value="'+esc(p.id)+'" '+(v.relatedPlans?.includes(p.id)?'checked':'')+'> '+esc(docLabel(p))+'</label>').join(' ')+'</fieldset>':'')+
     button('classify','Enregistrer le classement')+'<details><summary>Aperçu du document</summary><img loading="lazy" alt="'+esc(v.name)+'" style="display:block;max-width:100%;max-height:45vh" src="'+src(v)+'"></details></details>';
   }).join('')).join('')+'</section>';
 }
 function faceName(f){
  const normal=normalize(bearing(...f.ends)+90-bearing(...plan().north));
  return (f.name||'Façade')+' · '+directions[Math.round(normal/45)%8]+' '+fmt(normal)+'°';
 }
 async function patchPlan(change){await save({...plan(),...change});}
 async function patchFace(change){await patchPlan({facades:faces().map(f=>f.id===selected?{...f,...change}:f)});}
 function reset(action=''){mode=action;points=[];message='';}
 let zoom=1,cx=.5,cy=.5,snap=true,northAngle=0,skipClick=false;
 const nearest=inkSnap();
 const coord=(svg,x,y)=>new DOMPoint(x,y).matrixTransform(svg.getScreenCTM().inverse());
 function viewport(v){
  const w=v.width/zoom,h=v.height/zoom;
  cx=Math.max(.5/zoom,Math.min(1-.5/zoom,cx));cy=Math.max(.5/zoom,Math.min(1-.5/zoom,cy));
  return [v.width*cx-w/2,v.height*cy-h/2,w,h].join(' ');
 }
 function zoomAt(svg,ratio,x,y){
  const v=plan(),a=x==null?{x:cx*v.width,y:cy*v.height}:coord(svg,x,y),old=zoom;
  zoom=Math.min(24,Math.max(1,zoom*ratio));
  cx+=(a.x/v.width-cx)*(1-old/zoom);cy+=(a.y/v.height-cy)*(1-old/zoom);
  svg.setAttribute('viewBox',viewport(v));host.querySelector('[data-percent]').textContent=Math.round(100*zoom)+' %';
 }
 host.addEventListener('wheel',event=>{
  const svg=event.target.closest('[data-pick="plan"]');if(!svg||Math.abs(event.deltaX)<=Math.abs(event.deltaY))return;
  event.preventDefault();zoomAt(svg,Math.exp(-Math.max(-240,Math.min(240,event.deltaX*(event.deltaMode===1?16:1)))*.002),event.clientX,event.clientY);
 },{passive:false});
 let drag;
 host.onpointerdown=e=>{
  const svg=e.target.closest('[data-pick="plan"]');
  if(svg&&zoom>1){drag={svg,x:e.clientX,y:e.clientY,cx,cy};skipClick=false;}
 };
 host.onpointermove=e=>{
  if(!drag||!e.buttons)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!skipClick&&Math.hypot(dx,dy)<5)return;
  skipClick=true;drag.svg.setPointerCapture(e.pointerId);
  const k=drag.svg.getScreenCTM().a;
  cx=drag.cx-dx/k/plan().width;cy=drag.cy-dy/k/plan().height;
  drag.svg.setAttribute('viewBox',viewport(plan()));
 };
 host.onpointerup=host.onpointercancel=()=>{drag=null;};
 function controls(p){
  const ref=find(p.calibrationRef),a=p.axisPoints,b=ref?.axisPoints;
  let comparison='';
  if(ref&&ref.id!==p.id){
   comparison='Référence · '+esc(docLabel(ref))+' · ';
   if(a&&b&&p.scale&&ref.scale&&p.north&&ref.north){
    const ratio=length(...a)*p.scale/(length(...b)*ref.scale);
    const delta=normalize(azimuth(a)-azimuth(p.north)-azimuth(b)+azimuth(ref.north)+180)-180;
    comparison+='Écart de longueur '+fmt((ratio-1)*100)+' % · écart de direction '+fmt(delta)+'°';
   }else comparison+='contrôle en attente des deux intersections homologues.';
  }
  return '<div class="metre-controls">'+button('zoom-out','−')+'<output data-percent>'+Math.round(zoom*100)+' %</output>'+button('zoom-in','+')+
   '<label><input type="checkbox" data-snap '+(snap?'checked':'')+'> Accrocher traits et angles</label>'+
   (p.scale?button('measure','Prendre une cote')+button('axes','Repérer deux intersections d’axes'):'')+
   (p.scale&&p.north&&plans().length>1?button('copy','Appliquer ce calage à tous les plans'):'')+'</div><p>Molette verticale pour parcourir la page, molette latérale pour zoomer. Après zoom, glisse le plan pour le déplacer.</p>'+
   (mode==='north'?'<div class="metre-controls"><svg data-dial viewBox="-50 -50 100 100" style="width:100px;touch-action:none;cursor:grab">'+compass(northAngle)+'</svg><label>Rotation du nord (°)<input data-degrees type="number" step="0.1" value="'+northAngle+'"></label>'+button('keep-north','Enregistrer le nord')+'</div>':'')+
   (comparison?'<p>'+comparison+'</p>':'');
 }
 function rotateDial(value){
  if(!Number.isFinite(value))return;
  northAngle=Math.round(normalize(value)*10)/10;
  for(const el of host.querySelectorAll('[data-rose-turn]'))el.setAttribute('transform','rotate('+northAngle+')');
 }
 host.addEventListener('pointerdown',e=>{const dial=e.target.closest('[data-dial]');if(dial){dial.setPointerCapture(e.pointerId);updateDial(dial,e);}});
 host.addEventListener('pointermove',e=>{const dial=e.target.closest('[data-dial]');if(dial&&dial.hasPointerCapture(e.pointerId))updateDial(dial,e);});
 function updateDial(dial,e){const pt=coord(dial,e.clientX,e.clientY);rotateDial(bearing([0,0],[pt.x,pt.y]));host.querySelector('[data-degrees]').value=northAngle;}
 function svg(v,side){
  const size=v.width/65;
  const circle=([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="'+size/(3*(side==='plan'?zoom:1))+'" fill="#bc1327"/>';
  const line=(a,b,color)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="4" vector-effect="non-scaling-stroke"/>';
  let marks='';
  if(side==='plan'){
   if(v.north||mode==='north'){const origin=points[0]&&mode==='north'?points[0]:v.north?.[0]||[v.width/2,v.height/2];marks+='<g pointer-events="none" transform="translate('+origin.join(' ')+') scale('+v.width/900/zoom+')">'+compass(mode==='north'?northAngle:azimuth(v.north))+'</g>';}
   for(const [pair,color] of [[v.checkDimension,'#ba1837'],[v.axisPoints,'#185481']])if(pair){
    marks+=line(...pair,color)+circle(pair[0])+circle(pair[1]);
    if(v.scale)marks+='<text x="'+pair[1][0]+'" y="'+pair[1][1]+'" font-size="'+size/zoom+'" fill="'+color+'" stroke="white" stroke-width="'+size/zoom*.16+'" paint-order="stroke">'+fmt(length(...pair)*v.scale)+' m</text>';
   }
   marks+=faces().map((f,i)=>{const [a,b]=f.ends;return '<g data-face="'+esc(f.id)+'" style="cursor:pointer">'+line(a,b,f.id===selected?'#bc1327':'#16847f')+'<text x="'+((a[0]+b[0])/2)+'" y="'+((a[1]+b[1])/2)+'" font-size="'+size*1.7+'" fill="#151c25" stroke="white" stroke-width="'+size*.22+'" paint-order="stroke">'+(i+1)+'</text></g>';}).join('');
  }else if(face()?.registration){const [a,b,t]=face().registration;marks+=line(a,[b[0],a[1]],'#16847f')+line([a[0],t[1]],[b[0],t[1]],'#16847f');}
  if((side==='elevation')===(mode==='register'))marks+=points.map(circle).join('');
  return '<svg data-pick="'+side+'" data-crop="'+esc(v.id)+'" viewBox="'+(side==='plan'?viewport(v):elevationCrop(v,v.id))+'" style="display:block;width:100%;max-height:64vh;background:#eee;cursor:crosshair"><image href="'+src(v)+'" width="'+v.width+'" height="'+v.height+'"/>'+marks+'</svg>';
 }
 function render(){
  const p=plan(),f=face(),e=find(f?.elevation);
  const prompts={north:'Pivote la rose des vents. Tu peux cliquer sur le plan pour y placer son centre.',measure:'Clique les deux extrémités de la cote de contrôle.',axes:'Clique les mêmes deux intersections d’axes sur chaque étage, dans le même ordre.',scale:'Indique la distance réelle puis clique les deux extrémités de cette cote.',facade:'Clique les deux extrémités de la façade, de gauche à droite comme tu la vois depuis l’extérieur.',register:'Sur l’élévation, clique le pied gauche au niveau de référence du plan, puis le pied droit, puis la limite supérieure à afficher.'};
  const refs=views().filter(v=>!v.groundPlan&&(!v.relatedPlans?.length||v.relatedPlans.includes(p?.id)||v.id===e?.id));
  host.innerHTML=catalogue()+'<section class="metre-card"><h2>Repérage sur le plan d’étage</h2><div class="metre-controls">'+(plans().length>1?'<label>Plan de situation<select data-plan>'+plans().map(v=>'<option value="'+esc(v.id)+'" '+(v.id===p.id?'selected':'')+'>'+esc(docLabel(v))+'</option>').join('')+'</select></label>':'')+'</div>'+
   (p?'<h3>'+esc(p.name)+'</h3><div class="metre-controls">'+button('north',p.north?'Modifier le nord':'Définir le nord')+button('scale',p.scale?'Modifier l’échelle':'Étalonner le plan')+(p.north&&p.scale?button('facade','Ajouter une façade'):'')+(mode==='scale'?'<label>Distance réelle (m)<input data-distance type="number" min="0" step="any" value="'+esc(distance)+'"></label>':'')+'</div>':'')+
   '<p role="status">'+esc(message||prompts[mode]||'')+'</p>'+(p?controls(p)+svg(p,'plan'):'')+'</section>'+
   (p&&faces().length?'<section class="metre-card"><h2>Élévations des façades</h2><div class="metre-controls">'+faces().map((v,i)=>'<button data-face="'+esc(v.id)+'" aria-pressed="'+(v.id===selected)+'">'+(i+1)+' · '+esc(faceName(v))+'</button>').join('')+'</div>'+
    (f?'<div class="metre-controls"><label>Nom de la façade<input data-name value="'+esc(f.name)+'"></label>'+button('flip','Inverser le sens')+button('remove','Retirer cette façade')+'</div><p>Longueur sur plan · '+fmt(length(...f.ends)*p.scale)+' m</p><div class="metre-controls">'+inputFile('elevation','Importer son élévation')+'<label>Page du PDF<input data-page type="number" min="1" step="1" value="'+page+'"></label><label>Ou utiliser un document importé<select data-elevation><option value="">Choisir</option>'+refs.map(v=>'<option value="'+esc(v.id)+'" '+(e?.id===v.id?'selected':'')+'>'+esc(docLabel(v))+'</option>').join('')+'</select></label></div>'+
    (e?'<h3>'+esc(e.name)+'</h3>'+button('register','Repérer le pied et le haut de la façade')+button('zone','Métrer cette façade')+(mode==='register'?'<p>'+prompts.register+'</p>':'')+svg(e,'elevation'):''):'')+'</section>':'')+
    (faces().some(f=>f.registration&&find(f.elevation))?'<section class="metre-card"><h2>Assemblage 3D des documents</h2><div class="metre-controls"><label>Rotation <input type="range" data-camera="angle" min="-180" max="180" value="'+angle+'"></label><label>Inclinaison <input type="range" data-camera="tilt" min="0" max="85" value="'+tilt+'"></label><label>Zoom <input type="range" data-camera="zoom" min=".4" max="4" step=".05" value="'+magnification+'"></label></div><div data-model style="position:relative;height:55vh;min-height:300px;overflow:hidden;background:#edf1f2"></div></section>':'');
  drawModel();
 }
 function drawModel(){
  const view=host.querySelector('[data-model]');if(!view)return;
  const p=plan(),walls=[];let tallest=0;
  for(const f of faces()){
   const e=find(f.elevation);if(!e||!f.registration)continue;
   const [a,b]=f.ends,[left,right,top]=f.registration;
   const pixels=right[0]-left[0],k=length(a,b)/pixels,h=left[1]-top[1];
   const dx=(b[0]-a[0])/pixels,dy=(b[1]-a[1])/pixels;
   tallest=Math.max(tallest,k*h);
   walls.push('<div style="position:absolute;overflow:hidden;transform-origin:0 0;width:'+pixels+'px;height:'+h+'px;transform:matrix3d('+[dx,dy,0,0,0,0,-k,0,-dy,dx,0,0,a[0]-p.width/2,a[1]-p.height/2,k*h,1].join(',')+')"><img alt="'+esc(faceName(f))+'" src="'+src(e)+'" style="position:absolute;max-width:none;width:'+e.width+'px;height:'+e.height+'px;left:'+(-left[0])+'px;top:'+(-top[1])+'px"></div>');
  }
  const k=magnification*Math.min(view.clientWidth,view.clientHeight)/Math.max(1,Math.hypot(p.width,p.height)+tallest);
  view.innerHTML='<div style="position:absolute;left:50%;top:55%;transform-origin:0 0;transform-style:preserve-3d;transform:scale('+k+') rotateX('+tilt+'deg) rotateZ('+angle+'deg)"><img alt="Plan du RDC" src="'+src(p)+'" style="position:absolute;max-width:none;width:'+p.width+'px;height:'+p.height+'px;left:'+(-p.width/2)+'px;top:'+(-p.height/2)+'px">'+walls.join('')+'</div>';
 }
 host.oninput=e=>{
  const el=e.target;
  if(el.hasAttribute('data-snap'))snap=el.checked;
  if(el.hasAttribute('data-degrees'))rotateDial(el.valueAsNumber);
  if(el.hasAttribute('data-distance'))distance=el.value;
  if(el.dataset.camera){const v=Number(el.value);if(el.dataset.camera==='angle')angle=v;else if(el.dataset.camera==='tilt')tilt=v;else magnification=v;drawModel();}
 };
 async function perform(fn){
  host.inert=true;
  try{await fn();}catch(error){message=error.message;}finally{host.inert=false;render();}
 }
 host.onchange=e=>{
  const el=e.target;
  if(!el.matches('[data-page],[data-plan],[data-name],[data-elevation],[data-file]'))return;
  return perform(async()=>{
  if(el.hasAttribute('data-page')){page=Number(el.value);if(!Number.isInteger(page)||page<1){page=1;throw Error('La page doit être un entier positif.');}}
  if(el.hasAttribute('data-plan')){planId=el.value;selected='';zoom=1;cx=cy=.5;reset();}
  if(el.hasAttribute('data-name'))await patchFace({name:el.value.trim()||'Façade'});
  if(el.hasAttribute('data-elevation')){await patchFace({elevation:el.value,registration:null});reset(el.value?'register':'');}
  if(el.dataset.file&&el.files.length){
   const ground=el.dataset.file==='plan';
   if(el.dataset.file==='elevation'){
    const v=await importPage(el.files[0],page,{situationKind:'elevation',relatedPlans:[plan().id]});page=1;
    await patchFace({elevation:v.id,registration:null});reset('register');
   }else{
    let count=0;const failures=[];
    for(const file of el.files){
     try{
      await forPages(file,async(n,total,opened)=>{
       host.querySelector('[role=status]').textContent='Import de '+file.name+' · page '+n+' / '+total;
       const v=await importPage(file,n,ground?{groundPlan:true,facades:[]}:{situationKind:'elevation'},opened);
       if(ground&&!planId)planId=v.id;
       count++;
      });
     }catch(error){failures.push(file.name+' · '+error.message);}
    }
    reset();message=count+' page(s) importée(s). '+failures.join(' ');
   }
  }
  });
 };
 host.onclick=e=>{
  if(skipClick){skipClick=false;return;}
  const el=e.target.closest('[data-action],[data-face],[data-pick]');if(!el)return;
  perform(async()=>{
   const action=el.dataset.action;
   if(action){
    if(action.startsWith('zoom-')){zoomAt(host.querySelector('[data-pick="plan"]'),action==='zoom-in'?1.5:1/1.5);return;}
    if(action==='north'){northAngle=plan().north?azimuth(plan().north):0;reset('north');return;}
    if(action==='keep-north'){await patchPlan({north:northAt(plan(),northAngle,points[0])});reset(plan().scale?'':'scale');return;}
    if(action==='copy'){
     if(!confirm('Reprendre le nord et l’échelle de ce plan sur tous les autres plans d’étage du projet ?'))return;
     const ref=plan();
     for(const v of plans())if(v.id!==ref.id){
      const scale=ref.scale*(ref.pdfPixelsPerPoint&&v.pdfPixelsPerPoint?ref.pdfPixelsPerPoint/v.pdfPixelsPerPoint:1);
      await save({...v,scale,north:northAt(v,azimuth(ref.north)),calibrationRef:ref.id});
     }
     await patchPlan({calibrationRef:null});reset();message='Calage repris. Contrôle les mêmes intersections d’axes sur les étages.';return;
    }
    if(action==='classify'){
     const row=el.closest('[data-doc]'),v=find(row.dataset.doc);
     await save({...v,building:row.querySelector('[data-block]').value.trim(),
      [v.groundPlan?'floorLabel':'facadeLabel']:row.querySelector('[data-label]').value.trim(),
      docNote:row.querySelector('[data-note]').value.trim(),
      relatedPlans:Array.from(row.querySelectorAll('[data-related]:checked'),box=>box.value)});
     message='Classement enregistré.';return;
    }
    if(action==='zone'){startZone(plan(),face());return;}
    if(action==='flip'){await patchFace({ends:[...face().ends].reverse()});reset();}
    else if(action==='remove'){if(confirm('Retirer cette façade du plan ?')){await patchPlan({facades:faces().filter(f=>f.id!==selected)});selected='';reset();}}
    else reset(action);
    return;
   }
   if(el.dataset.face&&!mode){selected=el.dataset.face;reset();return;}
   const svg=el.closest('[data-pick]');if(!svg||!mode||(svg.dataset.pick==='elevation')!==(mode==='register'))return;
   const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
   const v=mode==='register'?find(face().elevation):plan();
   if(pos.x<0||pos.y<0||pos.x>v.width||pos.y>v.height)return;
   if(mode==='scale'&&!(Number(distance)>0))throw Error('Saisis la distance réelle en mètres.');
   const raw=[pos.x,pos.y];
   const hit=snap&&mode!=='north'?await nearest(v,...raw,9/svg.getScreenCTM().a):null;
   const picked=hit||raw;
   if(mode==='north'){points=[picked];return;}
   const next=[...points,picked];
   if(next.length===2&&length(...next)<1)throw Error('Écarte les deux repères.');
   if(mode==='register'&&next.length===2&&pos.x<=next[0][0]+1)throw Error('Choisis le pied droit, à droite du premier point.');
   if(mode==='register'&&next.length===3&&pos.y>=next[0][1]-1)throw Error('Choisis un point au-dessus du niveau de référence.');
   if(next.length<(mode==='register'?3:2)){points=next;message='';return;}
   if(mode==='measure'||mode==='axes'){const measuring=mode==='measure';await patchPlan({[measuring?'checkDimension':'axisPoints']:next});reset();message=(measuring?'Cote de contrôle · ':'Distance entre intersections · ')+fmt(length(...next)*plan().scale)+' m';}
   else if(mode==='scale'){await patchPlan({scale:Number(distance)/length(...next)});reset(plan().north?'facade':'north');}
   else if(mode==='facade'){
    const f={id:crypto.randomUUID(),name:'Façade '+(faces().length+1),ends:next};
    await patchPlan({facades:[...faces(),f]});selected=f.id;reset();message='Façade repérée. Associe son élévation ci-dessous.';
   }else{await patchFace({registration:next});reset();message='Élévation assemblée au plan.';}
  });
 };
 return ()=>{if(!face())selected=faces()[0]?.id||'';render();};
}
