import {revisionSlot,bindCalculationVersions} from './calculation-versions.mjs';
import {logisticsTabs} from './logistics-tabs.mjs?v=camion';
import {esc} from './facade-report.mjs';

import {storageRecords,storageDrawing} from './chassis-workspace.mjs';

export function mountImplementation(host,project,page,save){
 const transport=page==='transport';
 const noun=transport?'transport':'levage';
 const url='#'+page;
 let records=project.implementation?.[page]??[];
 const id=location.hash.split('/')[1];
 const selected=records.find(record=>encodeURIComponent(record.id)===id);
 const creating=id==='nouveau';
 const field=(key,label,value='')=>'<label class="field">'+label+'<input name="'+key+'" value="'+esc(value)+'"'+(key==='name'?' required':'')+'></label>';
 if(!selected&&!creating){
  host.innerHTML='<section class="panel"><div class="row between"><h2>'+ (transport?'Transports':'Levages')+' du projet</h2>'+
   '<button type="button" class="primary" data-implementation-new>Nouveau '+noun+'</button></div>'+
   (records.length?'<ul class="list">'+records.map(r=>'<li class="row between"><strong>'+esc([r.number,r.name].filter(Boolean).join(' · '))+
    '</strong><a href="'+url+'/'+encodeURIComponent(r.id)+'">Ouvrir</a>'+revisionSlot(r.id)+'</li>').join('')+'</ul>':
    '<p>Aucun '+noun+' enregistré.</p>')+'<p role="status"></p></section>';
  for(const container of host.querySelectorAll('[data-record-revisions]')){
   const record=records.find(r=>r.id===container.dataset.recordRevisions);
   const suffix=':'+JSON.stringify([project.id,record.id]);
   const keys=['sottas-implementation-inputs',...(transport?['grue-transport-adresses-v1']:[])].map(key=>key+suffix);
   const snapshot={...record,localSettings:keys.map(key=>localStorage.getItem(key))};
   bindCalculationVersions(host,{container,read:()=>snapshot,refresh:()=>window.dispatchEvent(new Event('hashchange')),write:next=>{
    const {localSettings,...updated}=next;
    const writeSettings=values=>keys.forEach((key,i)=>values[i]==null?localStorage.removeItem(key):localStorage.setItem(key,values[i]));
    try{
     writeSettings(localSettings);
     if(!save(records.map(r=>r.id===record.id?updated:r)))throw Error('Impossible d’enregistrer la version.');
    }catch(error){writeSettings(snapshot.localSettings);throw error;}
   }});
  }
  host.querySelector('[data-implementation-new]').onclick=()=>{location.hash=url+'/nouveau';};
  return;
 }
 const title=transport?'Transport':'Levage';
 let nextNumber=1;
 while(records.some(record=>record.name===title+' '+nextNumber))nextNumber++;
 const record=selected??{name:title+' '+nextNumber};
 const recordId=selected?.id??crypto.randomUUID();
 let step=1,cargoAvailable=true;
 const reviewStep=2;
 const tabs=transport?transportSheet(host,url):logisticsTabs(host,url,'Tous les levages','Châssis et levage',1,i=>{
   step=i;
   tabs.content.querySelector('[data-general]').hidden=i!==0;
   tabs.content.querySelector('[data-storage-source]').hidden=i!==1;
   refreshFrame();
   syncFrame();
  });
 tabs.content.innerHTML='<section class="panel" data-general>'+
  '<h2>Données générales</h2><form id="implementation-general-form"><div class="form-grid">'+
  field('number','Numéro',record.number)+field('name','Nom',record.name)+field('location','Chantier / emplacement',record.location)+
  '<label class="field">Commentaires<textarea name="notes">'+esc(record.notes)+'</textarea></label></div>'+
  '<p role="status"></p></form></section><section class="panel" data-storage-source></section>'+
  (transport?'<button type="button" data-transport-review>Plausibilité et rapport</button>':'')+
  '<p data-logistics-review-status hidden>Complète le chargement avant de valider le rapport.</p>';
 const form=host.querySelector('form');
 if(transport){
  const source=host.querySelector('[data-storage-source]'),details=document.createElement('details');
  details.className='panel';details.innerHTML='<summary>Châssis et chargement</summary>';
  source.before(details);details.append(source);source.classList.remove('panel');
 }
 const linked=mountStorageSource(host.querySelector('[data-storage-source]'),project,transport,record,persistForm,
  ()=>host.querySelector('iframe'),valid=>{cargoAvailable=valid;refreshFrame();});
 linked.update();
 function persistForm(){
  const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
  const status=form.querySelector('[role=status]');
  if(!values.name){status.textContent='Renseigne le nom de la fiche.';return false;}
  const next={...record,...values,...linked.values(),id:recordId};
  const updated=records.some(r=>r.id===recordId)?records.map(r=>r.id===next.id?next:r):[...records,next];
  if(!save(updated)){status.textContent='Impossible d’enregistrer la fiche.';return false;}
  records=updated;
  syncFrame();
  status.textContent='Enregistrement automatique effectué.';
  if(creating&&location.hash===url+'/nouveau')history.replaceState(history.state,'',url+'/'+encodeURIComponent(recordId));
  return true;
 }
 form.onsubmit=event=>{event.preventDefault();persistForm();};
 form.oninput=persistForm;
 if(transport){
  const review=tabs.content.querySelector('[data-transport-review]');
  review.onclick=()=>{step=step===reviewStep?1:reviewStep;review.textContent=step===reviewStep?'Revenir au transport':'Plausibilité et rapport';refreshFrame();syncFrame();};
 }
 if(creating)persistForm();
 mountModule(recordId);
 tabs.start();
 function refreshFrame(){
  tabs.content.querySelector('[data-logistics-review-status]').hidden=step!==reviewStep||cargoAvailable;

  const frame=host.querySelector('iframe');
  if(!frame)return;
  frame.parentElement.hidden=transport?step===reviewStep&&!cargoAvailable:step===0||!cargoAvailable;
  if(!transport)frame.style.height=step===reviewStep?'240px':'';
 }
 function syncFrame(){
  const frame=host.querySelector('iframe');
  const current=records.find(item=>item.id===recordId);
  frame?.contentWindow?.postMessage({type:'sottas-logistics-pane',step:step===reviewStep?2:1,departure:current?.departure,destination:current?.destination},location.origin);
 }
 function mountModule(id){
  const params=new URLSearchParams({module:transport?'transport':'grue',project:project.id,record:id});
  tabs.content.insertAdjacentHTML('beforeend','<div class="atelier-embed implementation-embed"><iframe '+
   (transport?'id="sottas-transport-frame" scrolling="no" ':'')+'title="'+esc(noun)+'" src="./transport-levage/index.html?v=camion-hauteur-intrinseque&'+esc(params.toString())+
   (transport?'#transport':'#levage')+'"></iframe></div>');
  if(transport)tabs.content.append(tabs.content.querySelector('[data-transport-review]'));
  host.querySelector('iframe').addEventListener('load',()=>{linked.update();syncFrame();});
  linked.update();
 }
}

function transportSheet(host,url){
 host.innerHTML='<div data-transport-sheet></div>';
 return {content:host.querySelector('[data-transport-sheet]'),start(){}};
}

const positions=[1,2,3,4,5,6];
const describe=r=>[r.number,r.name,r.summary?.rack,r.summary?.element].filter(Boolean).join(' · ');
const valid=s=>s&&['length','width','height','mass'].every(k=>Number.isFinite(s[k])&&s[k]>0);

export function transportLoad(slots,storages,stackable,gaps={}){
 const rows=new Map(),lanes=new Map(),stacks=new Map();
 const gap=axis=>Math.max(0,Number(gaps[axis])||0);
 const placements=[];
 let mass=0,height=0;
 for(const [index,{storage,row,lane,level,rotation}] of slots.entries()){
  const s=storages.find(r=>r.id===storage)?.summary;
  if(!valid(s))return {error:'Sélectionner un stockage complet pour chaque châssis.'};
  if(level>1&&!stackable)return {error:'Confirmer que ces châssis chargés sont empilables.'};
  const [length,width]=rotation%180?[s.width,s.length]:[s.length,s.width];
  const key=row+':'+lane;
  if(!stacks.has(key))stacks.set(key,new Map());
  const stack=stacks.get(key);
  if(stack.has(level))return {error:'Deux châssis occupent le même emplacement au même niveau.'};
  stack.set(level,{length,width,height:s.height,row,lane,rotation,storage,index});
  rows.set(row,Math.max(rows.get(row)??0,length));
  lanes.set(lane,Math.max(lanes.get(lane)??0,width));
  mass+=s.mass;
 }
 for(const stack of stacks.values()){
  let total=0,below;
  for(let level=1;level<=stack.size;level++){
   const item=stack.get(level);
   if(!item)return {error:'Numéroter les niveaux de chaque pile à partir de 1, sans saut.'};
   if(below&&(item.length>below.length||item.width>below.width))return {error:'Un châssis dépasse de celui placé dessous.'};
   if(level>1)total+=gap('height');
   placements.push({...item,z:total});
   total+=item.height;
   below=item;
  }
  height=Math.max(height,total);
 }
 function offsets(values,axis){
  const result=new Map();
  let end=0;
  for(const key of [...values.keys()].sort((a,b)=>a-b)){
   if(result.size)end+=gap(axis);
   result.set(key,end);
   end+=values.get(key);
  }
  return [result,end];
 }
 const [x,length]=offsets(rows,'length'),[y,width]=offsets(lanes,'width');
 return {length,width,height,mass,placements:placements.map(slot=>({...slot,
  x:x.get(slot.row)+(rows.get(slot.row)-slot.length)/2,y:y.get(slot.lane)+(lanes.get(slot.lane)-slot.width)/2}))};
}

export function transportTrips(slots,storages,project){
 const groups=new Map();
 for(const {storage} of slots){
  const record=storages.find(item=>item.id===storage);
  const settings=record?.settings;
  const elementId=record?.summary?.elementId??settings?.configurations?.[settings.chassis??'*U212']?.element;
  const element=project.elements?.find(item=>item.id===elementId);
  const capacity=Number(record?.summary?.quantity);
  const quantity=element?Number(element.quantity??1):null;
  if(!Number.isSafeInteger(quantity)||quantity<1||!Number.isSafeInteger(capacity)||capacity<1)return null;
  const group=groups.get(elementId)??{quantity,capacity:0,racks:0,capacities:new Set()};
  group.capacity+=capacity;
  group.racks++;
  group.capacities.add(capacity);
  groups.set(elementId,group);
 }
 const values=[...groups.values()];
 if(!values.length)return null;
 return {
  trips:Math.max(...values.map(group=>Math.ceil(group.quantity/group.capacity))),
  racks:values.every(group=>group.capacities.size===1)?
   values.reduce((sum,group)=>sum+Math.ceil(group.quantity/(group.capacity/group.racks)),0):null
 };
}

function mountStorageSource(target,project,transport,record,persist,getFrame,setAvailable){
 const storages=storageRecords(project);
 const slots=structuredClone(record.cargo?.slots??[]);
 let stackable=record.cargo?.stackable??false;
 const gaps={...record.cargo?.gaps};
 const drawings=new Map();
 let previewLoad=null;
 let storageSource=record.storageSource??'';
 const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
 const choices=(current,empty)=>option('',empty,current)+storages.map(r=>option(r.id,
  describe(r)+(valid(r.summary)?'':' · données à compléter'),current)).join('');
 const numeric=(values,current,unit='')=>values.map(n=>option(n,n+unit,current)).join('');
 target.innerHTML=transport?
  '<h3>Répartition des châssis</h3><div data-layout></div>'+
   '<button type="button" class="primary" data-add-rack>+ Ajouter un châssis</button>':
  '<h3>Charge à lever</h3><label class="field">Stockage préparé<select data-source>'+
   choices(storageSource,'Saisie manuelle')+'</select></label>';
 target.insertAdjacentHTML('beforeend','<p data-result aria-live="polite"></p>'+(transport?'<p data-trips></p><section data-preview-section hidden><h3>Aperçu 3D du chargement</h3>'+
  '<label class="field" style="max-width:22rem">Orientation de la vue<input type="range" min="0" max="359" value="35" data-orbit></label>'+
  '<div data-preview></div></section>':''));
 const layout=target.querySelector('[data-layout]');
 const addRack=target.querySelector('[data-add-rack]');
 const orbit=target.querySelector('[data-orbit]');
 const preview=target.querySelector('[data-preview]');
 const showPreview=async()=>{
  const load=previewLoad;
  const markup=await renderTransportPreview(preview,load,storages,project,drawings,Number(orbit.value));
  if(markup==null&&load)return;
  getFrame()?.contentWindow?.postMessage({type:'sottas-transport-preview',markup:markup??''},location.origin);
 };
 orbit?.addEventListener('input',showPreview);
 function render(){
  if(!layout)return;
  addRack.disabled=slots.length>=positions.length;
  layout.innerHTML=slots.length?'<label class="row"><input style="width:auto" type="checkbox" data-stack'+
   (stackable?' checked':'')+'> Empilage autorisé pour ces châssis chargés</label>'+
   '<div class="form-grid">'+[['length','Jeu longitudinal'],['width','Jeu latéral'],['height','Jeu entre niveaux']].map(([key,label])=>
    '<label class="field">'+label+' (mm)<input type="number" min="0" step="any" data-gap="'+key+
    '" value="'+esc(gaps[key]??0)+'"></label>').join('')+'</div>'+
   '<div class="report-table"><table><thead><tr><th>Châssis</th><th>Stockage préparé</th><th>Rangée longitudinale</th>'+
   '<th>Position côte à côte</th><th>Niveau</th><th>Rotation</th><th></th></tr></thead><tbody>'+
   slots.map((slot,i)=>'<tr data-slot="'+i+'"><th scope="row">'+(i+1)+'</th><td><select data-key="storage" aria-label="Stockage '+(i+1)+'">'+
    choices(slot.storage,'Sélectionner')+'</select></td>'+
    [['row','Rangée longitudinale'],['lane','Position transversale'],['level','Niveau'],['rotation','Rotation']].map(([k,label])=>
     '<td><select data-key="'+k+'" aria-label="'+label+' '+(i+1)+'">'+
     (k==='rotation'?numeric([0,90,180,270],slot[k],'°'):numeric(positions,slot[k]))+'</select></td>').join('')+
    '<td><button type="button" data-remove-rack="'+i+'" aria-label="Retirer le châssis '+(i+1)+'">Retirer</button></td>'+
    '</tr>').join('')+'</tbody></table></div>':'<p>Aucun châssis dans la répartition. Saisie manuelle active.</p>';
 }
 function update(){
  const linked=transport?slots.length>0:!!storageSource;
  const load=transport?transportLoad(slots,storages,stackable,gaps):storages.find(r=>r.id===storageSource)?.summary;
  const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
  target.querySelector('[data-result]').textContent=linked?(valid(load)?
   (transport?'Chargement':'Châssis chargé')+' · '+
   [load.length,load.width,load.height].map(n=>fmt.format(n/1000)).join(' × ')+' m · '+fmt.format(load.mass)+' kg':
   load?.error??'Compléter la masse et les dimensions dans la fiche de stockage.'):'';
  if(transport){
   previewLoad=linked&&valid(load)?load:null;
   target.querySelector('[data-preview-section]').hidden=!previewLoad;
   const demand=previewLoad?transportTrips(slots,storages,project):null;
   const tripInfo=target.querySelector('[data-trips]');
   tripInfo.textContent=!previewLoad?'':demand?
    'Transports nécessaires · '+demand.trips+' · '+slots.length+' châssis par camion'+
    (demand.racks==null?'':' · '+demand.racks+' châssis à transporter'):
    'Renseigner le nombre d’éléments dans chaque fiche élément pour calculer les transports nécessaires.';
   showPreview();
  }
  const frame=getFrame();
  if(frame){
   setAvailable(!linked||valid(load));
   frame.contentWindow?.postMessage({type:'sottas-storage-load',linked,load:valid(load)?{...load,label:transport?'':describe(storages.find(r=>r.id===storageSource))}:null},location.origin);
  }
 }
 function afterRackChange(){
  render();
  persist();
  update();
 }
 if(addRack)addRack.onclick=()=>{
  if(slots.length>=positions.length)return;
  const row=positions.find(value=>!slots.some(slot=>slot.row===value));
  slots.push({storage:slots.at(-1)?.storage??'',row,lane:1,level:1,rotation:0});
  afterRackChange();
  layout.querySelector('tr:last-child select')?.focus();
 };
 if(layout)layout.onclick=event=>{
  const button=event.target.closest('[data-remove-rack]');
  if(!button)return;
  const index=Number(button.dataset.removeRack);
  slots.splice(index,1);
  afterRackChange();
  (layout.querySelectorAll('[data-remove-rack]')[Math.min(index,slots.length-1)]??addRack).focus();
 };
 target.onchange=({target:field})=>{
  if(field===orbit)return;
  if(field.hasAttribute('data-stack'))stackable=field.checked;
  if(field.hasAttribute('data-source'))storageSource=field.value;
  if(field.dataset.gap)gaps[field.dataset.gap]=Math.max(0,Number(field.value)||0);
  if(field.dataset.key)slots[Number(field.closest('tr').dataset.slot)][field.dataset.key]=
   field.dataset.key==='storage'?field.value:Number(field.value);
  persist();
  update();
 };
 render();
 return {update,values:()=>transport?{cargo:{slots:structuredClone(slots),stackable,gaps:{...gaps}}}:{storageSource}};
}

async function renderTransportPreview(target,load,storages,project,drawings,angle=35){
 target.replaceChildren();
 if(!load)return;
 const caption=document.createElement('p');
 caption.textContent='Aperçu du chargement…';
 target.append(caption);
 const loaded=await Promise.all(load.placements.map(async slot=>{
  const record=storages.find(item=>item.id===slot.storage);
  if(!drawings.has(slot.storage))drawings.set(slot.storage,storageDrawing(project,record).catch(()=>null));
  const drawing=await drawings.get(slot.storage);
  return {slot,drawing,saved:record.summary.drawing};
 }));
 if(!caption.isConnected)return;
 const radians=angle*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
 const projectPoint=([x,y,z])=>[x*c-y*s,.58*(x*s+y*c)-z];
 const polygon=points=>points.map(projectPoint).map(point=>point.map(n=>n.toFixed(2)).join(',')).join(' ');
 const wire=(points,stroke,fill='none')=>'<polyline points="'+polygon(points)+'" stroke="'+stroke+
  '" fill="'+fill+'" stroke-width="1" vector-effect="non-scaling-stroke"/>';
 const outline=(x,y,z,l,d)=>[[x,y,z],[x+l,y,z],[x+l,y+d,z],[x,y+d,z],[x,y,z]];
 const {length,width,height}=load;
 const corners=[...outline(0,0,0,length,width),...outline(0,0,height,length,width)].map(projectPoint);
 const margin=Math.max(length,width,height)*.16;
 const left=Math.min(...corners.map(p=>p[0]))-margin,top=Math.min(...corners.map(p=>p[1]))-margin;
 const viewBox=[left,top,Math.max(...corners.map(p=>p[0]))-left+margin,Math.max(...corners.map(p=>p[1]))-top+margin];
 const shapes=[wire(outline(0,0,0,length,width),'#a0abb0','#edf1f3')];
 let missing=false;
 loaded.sort((a,b)=>a.slot.z-b.slot.z||a.slot.lane-b.slot.lane||a.slot.row-b.slot.row);
 for(const {slot,drawing,saved} of loaded){
  const {layout,views}=drawing??{};
  const boxes=saved?.boxes??layout?.boxes??[];
  const [l,d,h]=saved?.rack??(layout?[layout.length,layout.depth,layout.height]:[slot.length,slot.width,slot.height]);
  const [ox,oy,oz]=saved?.origin??['x','y','z'].map(axis=>Math.min(0,...boxes.map(b=>b[axis])));
  const rotate=([x,y,z])=>{
   x-=ox;y-=oy;z-=oz;
   const {rotation}=slot;
   const unrotatedLength=rotation%180?slot.width:slot.length;
   const unrotatedWidth=rotation%180?slot.length:slot.width;
   const [a,b]=rotation===90?[unrotatedWidth-y,x]:rotation===180?[unrotatedLength-x,unrotatedWidth-y]:
    rotation===270?[y,unrotatedLength-x]:[x,y];
   return [slot.x+a,slot.y+b,slot.z+z];
  };
  const line=(points,color,fill)=>wire(points.map(rotate),color,fill);
  const block=(x,y,z,length,section,stroke,fill)=>{
   const side=section.map(([a,b])=>[x,a,b]);
   const far=side.map(([,a,b])=>[x+length,a,b]);
   return line([...side,side[0]],stroke,fill)+line([...far,far[0]],stroke,fill)+
    side.map((p,i)=>line([p,far[i]],stroke)).join('')+
    line([side[1],side[2],far[2],far[1],side[1]],stroke,fill)+line([side[2],side[3],far[3],far[2],side[2]],stroke,fill);
  };
  if(views?.front&&views?.side){
   shapes.push(...views.front.map(path=>line(path.map(([x,y])=>[x,d/2,h-y]),'#344955')),
    ...views.side.map(path=>line(path.map(([x,y])=>[l/2,x,h-y]),'#344955')));
   if(views.top)shapes.push(...views.top.map(path=>line(path.map(([x,y])=>[x,y,0]),'#526573')));
  }else{
   shapes.push(block(0,0,0,l,[[0,0],[d,0],[d,h],[0,h]],'#526573','none'));
  }
  if(!boxes.length)missing=true;
  for(const box of boxes){
   const {x,y,z,l,d,h,section,side}=box;
   const color=side<0?['#ac1455','#db529455']:['#125b98','#4798cf55'];
   shapes.push(block(x,y,z,l,section??[[y,z],[y+d,z],[y+d,z+h],[y,z+h]],...color));
  }
  const [x,y]=projectPoint([slot.x+slot.length/2,slot.y+slot.width/2,slot.z+slot.height+margin*.08]);
  shapes.push('<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+margin*.85+
   '" fill="#263c48">'+(slot.index+1)+'</text>');
 }
 const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
 const font=Math.max(length,width,height)*.034;
 const center=projectPoint([length/2,width/2,height/2]);
 const dimension=(p,q,label,value)=>{
  const a=projectPoint(p),b=projectPoint(q);
  const dx=b[0]-a[0],dy=b[1]-a[1],span=Math.hypot(dx,dy);
  let normal=[-dy/span,dx/span];
  const middle=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  if(normal[0]*(middle[0]-center[0])+normal[1]*(middle[1]-center[1])<0)normal=normal.map(n=>-n);
  const offset=(point,n)=>point.map((v,i)=>v+normal[i]*font*n);
  const aa=offset(a,1.1),bb=offset(b,1.1),text=offset(middle,1.65);
  let angle=Math.atan2(dy,dx)*180/Math.PI;
  if(angle>90)angle-=180;
  if(angle<-90)angle+=180;
  const line=(start,end)=>'M'+start.join(' ')+'L'+end.join(' ');
  const tick=(point)=>line(offset(point,-.22),offset(point,.22));
  return '<path d="'+line(a,offset(a,1.4))+line(b,offset(b,1.4))+line(aa,bb)+tick(aa)+tick(bb)+
   '" stroke="#176478" stroke-width="1.25" vector-effect="non-scaling-stroke" fill="none"/>'+
   '<text transform="translate('+text.join(' ')+') rotate('+angle+')" text-anchor="middle" dominant-baseline="central" font-size="'+font+
   '" font-weight="600" fill="#17495a" stroke="#f3f6f7" stroke-width="3" vector-effect="non-scaling-stroke" paint-order="stroke">'+
   label+' '+fmt.format(value/1000)+' m</text>';
 };
 const nearY=s>=0?width:0,nearX=c>=0?length:0;
 const [hx,hy]=[[0,0],[length,0],[0,width],[length,width]].reduce((best,p)=>
  projectPoint([...p,0])[0]>projectPoint([...best,0])[0]?p:best);
 shapes.push(dimension([0,nearY,0],[length,nearY,0],'Longueur totale',length),
  dimension([nearX,0,0],[nearX,width,0],'Largeur totale',width),
  dimension([hx,hy,0],[hx,hy,height],'Hauteur totale',height));
 const figure='<svg role="img" aria-label="Répartition des châssis chargés" viewBox="'+viewBox.join(' ')+
  '" style="display:block;width:100%;height:auto;max-height:580px;background:#f3f6f7">'+shapes.join('')+'</svg>'+
  '<p><span style="color:#ac1455">Éléments côté 1</span> · <span style="color:#125b98">Éléments côté 2</span></p>'+
  (missing?'<p>Ouvrir les fiches de stockage concernées pour actualiser le dessin des éléments.</p>':'');
 const kg=value=>fmt.format(value)+' kg';
 const masses=load.placements.slice().sort((a,b)=>a.index-b.index).map(slot=>
  '<div>Châssis '+(slot.index+1)+' chargé · <strong>'+kg(storages.find(item=>item.id===slot.storage).summary.mass)+'</strong></div>').join('');
 const markup='<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(10rem,25%);gap:12px;align-items:start;break-inside:avoid"><div>'+
  figure+'</div><aside style="background:#f2f6f8;border:1px solid #c6d5df;border-radius:8px;padding:12px"><strong>Masse totale des châssis chargés</strong>'+
  '<p style="font-size:1.35em;font-weight:700;margin:.4em 0">'+kg(load.mass)+'</p>'+masses+'</aside></div>';
 target.innerHTML=markup;
 return markup;
}
