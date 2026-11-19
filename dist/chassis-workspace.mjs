import {chassisCatalogue} from './chassis-catalog.mjs';
import {esc,geometryView} from './facade-report.mjs';
import {sectionFaceWidth} from './sections/sketch.mjs';

const dimensions=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:1});
const planCache=new Map();
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
const labels={plate:'Planche cotée',source:'Planche DXF',top:'Vue de dessus',side:'Vue de côté',front:'Élévation'};

const readPaths=path=>path.split('M').slice(1).map(segment=>
 [...segment.matchAll(/(?:^|L)(-?[\d.]+) (-?[\d.]+)/g)].map(([,x,y])=>[Number(x),Number(y)]));
const inScope=([x,y],cut)=>x>=(cut.xMin??-Infinity)&&x<=(cut.xMax??Infinity)&&
 y>=(cut.yMin??-Infinity)&&y<=(cut.yMax??Infinity);

export function stretchAtCut(paths,cut,delta){
 const axis=cut.axis==='x'?0:1;
 const at=cut.at+cut.direction*(cut.scale??0);
 const moving=point=>(point[axis]-at)*cut.direction>1e-7&&inScope(point,cut);
 const shift=point=>point.map((v,i)=>v+(i===axis?cut.direction*delta:0));
 return paths.flatMap(path=>{
  const result=[];let line=[];
  for(const [i,point] of path.entries()){
   const previous=path[i-1],changed=previous&&moving(previous)!==moving(point);
   const span=changed?point[axis]-previous[axis]:0;
   const ratio=span?(at-previous[axis])/span:-1;
   if(ratio>=0&&ratio<=1){
    const joint=previous.map((v,j)=>v+(point[j]-v)*ratio);
    const ends=moving(previous)?[shift(joint),joint]:[joint,shift(joint)];
    line.push(ends[0]);
    // Bridge only members running across the cut in the stretch direction.
    if(Math.abs(point[1-axis]-previous[1-axis])>.08){
     if(line.length>1)result.push(line);
     line=[];
    }
    line.push(ends[1]);
   }
   line.push(moving(point)?shift(point):point);
  }
  if(line.length>1)result.push(line);
  return result;
 });
}

export function adjustedChassisView(view,settings){
 const changes=(view.stretches??[]).flatMap(group=>{
  const value=Number(settings['variable-'+group.id]??group.reference);
  return Number.isFinite(value)&&value>0&&value!==group.reference?
   group.cuts.map(cut=>({cut,delta:(value-group.reference)*cut.scale})):[];
 });
 if(!changes.length)return view;
 let paths=readPaths(view.path);
 for(const {cut,delta} of changes)paths=stretchAtCut(paths,cut,delta);
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const path of paths)for(const [x,y] of path){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
 const scale=view.viewBox[2]/view.width;
 return {...view,width:(right-left)/scale,height:(bottom-top)/scale,viewBox:[left,top,right-left,bottom-top],
  path:paths.map(path=>'M'+path.map(point=>point.map(value=>value.toFixed(2)).join(' ')).join('L')).join('')};
}
function drawing(view,settings,kind,variableDimensions,translate){
 const shape=adjustedChassisView(view,settings);
 const [x,y,width,height]=shape.viewBox;
 const font=Math.max(width,height)*.027;
 const gap=font*1.8;
 const gutter=variableDimensions.length?font*12:gap;
 const length=kind==='front'||kind==='top'?shape.width:kind==='side'?shape.width:null;
 const heightValue=kind==='top'?shape.height:kind==='front'||kind==='side'?shape.height:null;
 const quantity=(label,value)=>esc(translate(label))+' '+dimensions.format(value)+' mm';
 const lines=[];
 const tip=font*.35;
 if(positive(length)){
  const yDim=y+height+gap;
  lines.push('<path d="M'+x+' '+(y+height)+'v'+(gap+tip)+'M'+(x+width)+' '+(y+height)+'v'+(gap+tip)+
   'M'+x+' '+yDim+'h'+width+'" stroke="#1b7789" fill="none" stroke-width="1.2" vector-effect="non-scaling-stroke"/>'+
   '<path d="M'+x+' '+yDim+'l'+tip+' '+(-tip*.4)+'v'+(tip*.8)+'ZM'+(x+width)+' '+yDim+'l'+(-tip)+' '+(-tip*.4)+'v'+(tip*.8)+'Z" fill="#1b7789"/>'+
   '<text x="'+(x+width/2)+'" y="'+(yDim-tip)+'" text-anchor="middle">'+quantity(kind==='side'?'Profondeur':'Longueur',length)+'</text>');
 }
 if(positive(heightValue)){
  const xDim=x-gap;
  lines.push('<path d="M'+(xDim-tip)+' '+y+'H'+x+'M'+(xDim-tip)+' '+(y+height)+'H'+x+
   'M'+xDim+' '+y+'v'+height+'" stroke="#1b7789" fill="none" stroke-width="1.2" vector-effect="non-scaling-stroke"/>'+
   '<path d="M'+xDim+' '+y+'l'+(-tip*.4)+' '+tip+'h'+(tip*.8)+'ZM'+xDim+' '+(y+height)+'l'+(-tip*.4)+' '+(-tip)+'h'+(tip*.8)+'Z" fill="#1b7789"/>'+
   '<text transform="translate('+(xDim-tip)+' '+(y+height/2)+') rotate(-90)" text-anchor="middle">'+
   quantity(kind==='top'?'Profondeur':'Hauteur',heightValue)+'</text>');
 }
 const guides=(kind==='source'?[]:view.stretches??[]).flatMap(group=>group.cuts).map(cut=>{
  if(cut.axis==='y')return '<path d="M'+x+' '+cut.at+'h'+width+'" stroke="#a45c18" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>';
  return '<path d="M'+cut.at+' '+Math.max(y,cut.yMin??y)+'V'+Math.min(y+height,cut.yMax??y+height)+'" stroke="#a45c18" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>';
 }).join('');
 const grips=variableDimensions.map((item,i)=>{
  const key='variable-'+item.id,value=Number(settings[key]??item.reference)||item.reference;
  const cut=view.stretches?.find(group=>group.id===item.id)?.cuts[0];
  const xGrip=x+width+font*2,yGrip=cut?.axis==='y'?cut.at:y+font*(2+i*2.7);
  const horizontal=item.axis==='horizontal';
  const scale=cut?.scale??view.viewBox[2]/view.width;
  const length=font*2,head=font*.38;
  const arrow=horizontal?'M0 0h'+length+'m-'+head+' -'+head+'l'+head+' '+head+' -'+head+' '+head:
   'M0 '+length+'V0m-'+head+' '+head+'l'+head+' -'+head+' '+head+' '+head;
  return '<g class="chassis-dimension" data-chassis-grip="'+esc(key)+'" data-axis="'+(horizontal?'x':'y')+'" data-scale="'+scale+
   '" role="slider" tabindex="0" aria-label="'+esc(translate(horizontal?'Cote horizontale':'Cote verticale'))+'" aria-valuemin="1" aria-valuenow="'+value+
   '" transform="translate('+xGrip+' '+yGrip+')"><rect x="'+(-head*2)+'" y="'+(-head*2)+'" width="'+(font*9)+'" height="'+(font*2.5)+
   '" fill="transparent"/><path d="'+arrow+'" fill="none" stroke="#a45c18" stroke-width="2" vector-effect="non-scaling-stroke"/>'+
   '<text x="'+(font*2.5)+'" y="'+font+'">'+dimensions.format(value)+' mm</text></g>';
 }).join('');
 return '<svg viewBox="'+[x-gap*2,y-gap,width+gap*2+gutter,height+gap*3].join(' ')+'" role="img" aria-label="Tracé du DXF">'+
  '<path d="'+shape.path+'" fill="none" stroke="#263c48" stroke-width="1" vector-effect="non-scaling-stroke"/>'+
  guides+'<g fill="#334955" font-size="'+font+'">'+lines.join('')+'</g><g fill="#683916" font-size="'+font+'">'+grips+'</g></svg>';
}

function measuredEnvelope(plan,settings){
 if(!plan)return {};
 const {front,side,top}=plan.views;
 const measure=view=>view?adjustedChassisView(view,settings):null;
 const f=measure(front),s=measure(side),t=measure(top);
 return {length:t?.width??f?.width,depth:t?.height??s?.width,height:f?.height??s?.height};
}

export function placementDimensions(width,height,thickness,orientation,bearing){
 const sizes={width,height,thickness};
 const order=orientation==='flat'?['width','height','thickness']:orientation==='edge'?['height','thickness','width']:['width','thickness','height'];
 if(Object.hasOwn(sizes,bearing)){
  const i=order.indexOf(bearing);
  [order[0],order[i]]=[order[i],order[0]];
 }
 return order.map(key=>sizes[key]);
}

export function elementProfileDepth(project,element,facade){
 const explicit=[element?.depth,element?.thickness].find(positive);
 if(explicit!=null)return Number(explicit);
 const members=facade?[...(facade.posts??[]),...(facade.beams??[])]:
  [element?.profile,element?.secondary].filter(Boolean).map(ref=>({ref,rotation:0}));
 const assigned=members.filter(member=>member.ref);
 if(!assigned.length)return null;
 const depths=assigned.map(member=>{
  const record=project.profiles?.find(profile=>profile.id===member.ref);
  return record?sectionFaceWidth(record,90+(Number(member.rotation)||0)):null;
 });
 return depths.every(positive)?Math.round(Math.max(...depths)*100)/100:null;
}

function placementMarkup({length,depth,height,x,y,margin,thickness,orientation,bearing},element,azimuth,elevation,translate){
 const w=Number(element?.width),h=Number(element?.height);
 if(![length,depth,height,w,h].every(positive))return '';
 const thicknessValue=positive(thickness)?Number(thickness):0;
 const [l,d,z]=placementDimensions(w,h,thicknessValue,orientation,bearing);
 const L=Number(length),D=Number(depth),H=Number(height),M=Math.max(0,Number(margin)||0),X=x==null?M:Number(x),Y=y==null?M:Number(y);
 const a=azimuth*Math.PI/180,b=elevation*Math.PI/180;
 const extent=[Math.max(L,X+l+M),Math.max(D,Y+d+M),Math.max(H,z+M)];
 const scale=260/Math.hypot(...extent);
 const point=([x,y,z])=>{
  x-=extent[0]/2;y-=extent[1]/2;z-=extent[2]/2;
  return [210+scale*(x*Math.cos(a)+y*Math.sin(a)),170+scale*((x*Math.sin(a)-y*Math.cos(a))*Math.sin(b)-z*Math.cos(b))];
 };
 const polygon=(points,fill,stroke,dash='')=>'<polygon points="'+points.map(p=>point(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.8" '+dash+'/>';
 const box=(x,y,l,d,h,color,fill,dash='')=>{
  const base=[[x,y,0],[x+l,y,0],[x+l,y+d,0],[x,y+d,0]],top=base.map(([x,y])=>[x,y,h]);
  return polygon(base,fill,color,dash)+polygon(top,fill,color,dash)+
   base.map((p,i)=>'<line x1="'+point(p)[0]+'" y1="'+point(p)[1]+'" x2="'+point(top[i])[0]+'" y2="'+point(top[i])[1]+'" stroke="'+color+'" '+dash+'/>').join('');
 };
 const fits=X>=M&&Y>=M&&X+l+M<=L&&Y+d+M<=D&&z+M<=H;
 const color=fits?'#075e71':'#a71930';
 const status=fits?(thicknessValue?'L’élément tient dans l’enveloppe saisie.':'Encombrement apparent compatible. Renseigner l’épaisseur de l’élément.'):'L’élément dépasse l’enveloppe saisie.';
 return '<svg viewBox="0 0 420 340" role="img" aria-label="Implantation géométrique schématique">'+
  box(0,0,L,D,H,'#526c7c','none')+box(X,Y,l,d,z,color,color+'33')+
  (M?box(X-M,Y-M,l+2*M,d+2*M,z+M,'#a45c18','none','stroke-dasharray="4 3"'):'')+'</svg>'+
  '<p role="status">'+esc(translate(status))+'</p>';
}

export function mountChassis(host,project,save,translate=s=>s){
 const tr=s=>esc(translate(s));
 let settings=structuredClone(project?.chassisStorage??{});
 settings.configurations??={};
 let view='plate',azimuth=35,elevation=28,request=0,drag=null,currentPlan=null,profileDepth=null;
 const catalogue=new Map(chassisCatalogue.map(record=>[record.id,record]));
 const option=(id,label,active)=>'<option value="'+esc(id)+'"'+(id===active?' selected':'')+'>'+esc(label)+'</option>';
 const input=(key,label,value,number='')=>'<label class="field">'+tr(label)+number+'<input data-chassis-field="'+esc(key)+'" type="number" min="0" step="any" value="'+esc(value??'')+'"></label>';
 const profile=()=>catalogue.get(settings.chassis)??chassisCatalogue[0];
 const configuration=()=>{
  const id=profile().id;
  return Object.hasOwn(settings.configurations,id)?settings.configurations[id]:(settings.configurations[id]={});
 };
 const element=()=>project?.elements.find(item=>item.id===configuration().element);
 const status=()=>host.querySelector('[data-chassis-status]');
 const placementSettings=()=>{
  const cfg=configuration(),measured=measuredEnvelope(currentPlan,cfg);
  return {...cfg,thickness:cfg.thickness??profileDepth,...Object.fromEntries(['length','depth','height'].map(key=>[key,cfg[key]??measured[key]]))};
 };
 function drawPlan(){
  const target=host.querySelector('[data-chassis-drawing]');
  if(!target||!currentPlan)return;
  const record=profile(),cfg=configuration();
  const shown=currentPlan.views[view]??currentPlan.plate;
  const views=Object.entries(currentPlan.views);
  target.innerHTML=view==='plate'&&views.length?
   '<div class="chassis-coted-sheet">'+views.map(([key,item])=>'<figure><figcaption>'+tr(labels[key])+'</figcaption>'+
    drawing(item,cfg,key,record.dimensions.filter(dim=>item.stretches?.some(group=>group.id===dim.id)),translate)+'</figure>').join('')+'</div>'+
   (record.dimensions.some(dim=>!views.some(([,item])=>item.stretches?.some(group=>group.id===dim.id)))?drawing(shown,cfg,view,record.dimensions,translate):''):
   drawing(shown,view==='source'?{}:cfg,view,view==='source'?[]:record.dimensions,translate);
  for(const key of ['length','depth','height']){
   const field=host.querySelector('[data-chassis-field="'+key+'"]'),value=placementSettings()[key];
   if(field&&cfg[key]==null&&document.activeElement!==field)field.value=positive(value)?Number(value).toFixed(1):'';
  }
  const info=host.querySelector('[data-chassis-link-note]');
  if(info)info.textContent=record.dimensions.some(item=>!currentPlan.plate.stretches?.some(group=>group.id===item.id))?
   translate('Pour certaines cotes, la poignée ajuste la valeur. Le tracé attend une ligne de rallongement associée.'):'';
  refreshPlacement();
 }
 function changeDimension(key,value){
  configuration()[key]=Math.max(1,Math.round(value));
  const input=host.querySelector('[data-chassis-field="'+key+'"]');
  if(input)input.value=configuration()[key];
  drawPlan();
 }
 function refreshElement(){
  const preview=host.querySelector('[data-chassis-element-preview]'),selected=element();
  const bearing=host.querySelector('[data-chassis-bearing]'),field=host.querySelector('[data-chassis-field="thickness"]');
  profileDepth=null;
  if(preview)preview.replaceChildren();
  if(selected&&preview){
   try{
    const model=geometryView(project,selected);
    const markup=model.form.querySelector('.facade-editor svg');
    if(markup)preview.append(markup.cloneNode(true));
    profileDepth=elementProfileDepth(project,selected,model.read.snapshot().facade);
   }catch{profileDepth=elementProfileDepth(project,selected);}
  }
  if(field&&configuration().thickness==null)field.value=profileDepth??'';
  if(bearing){
   const cfg=configuration(),depth=cfg.thickness??profileDepth;
   const choices=[['width','Longueur',selected?.width],['height','Hauteur',selected?.height],['thickness','Profondeur',depth]];
   bearing.innerHTML=option('',translate('Selon l’orientation'),cfg.bearing??'')+
    choices.filter(([, ,value])=>positive(value)).map(([key,label,value])=>option(key,
     translate(label)+' — '+dimensions.format(Number(value))+' mm',cfg.bearing)).join('');
  }
  if(!selected||!preview)return;
  if(!preview.firstChild&&positive(selected.width)&&positive(selected.height)){
   const ratio=Math.min(260/selected.width,180/selected.height);
   preview.innerHTML='<svg viewBox="0 0 300 220" role="img" aria-label="Encombrement de l’élément"><rect x="20" y="20" width="'+
    selected.width*ratio+'" height="'+selected.height*ratio+'" fill="#dbe7ec" stroke="#526c7c"/></svg>';
  }
  preview.insertAdjacentHTML('beforeend','<p>'+esc([selected.name,selected.elementName].filter(Boolean).join(' · '))+' · '+
   dimensions.format(Number(selected.width)||0)+' × '+dimensions.format(Number(selected.height)||0)+
   (positive(configuration().thickness??profileDepth)?' × '+dimensions.format(Number(configuration().thickness??profileDepth)):'')+' mm</p>');
 }
 function persist(){
  if(project&&!save(settings)&&status())status().textContent=translate('Impossible d’enregistrer la configuration.');
 }
 async function renderPlan(record){
  const stamp=++request,target=host.querySelector('[data-chassis-plan]');
  currentPlan=null;
  if(!record.plan){target.textContent=translate('Mention d’archive. Aucun tracé associé identifié.');return;}
  try{
   if(!planCache.has(record.plan)){
    const pending=fetch(new URL('./chassis-plans/'+record.plan,import.meta.url)).then(response=>{
     if(!response.ok)throw Error('Plan indisponible.');
     return response.json();
    }).catch(error=>{planCache.delete(record.plan);throw error;});
    planCache.set(record.plan,pending);
   }
   const plan=await planCache.get(record.plan);
   if(stamp!==request||!target.isConnected)return;
   currentPlan=plan;
   target.innerHTML='<div class="row">'+Object.keys(labels).filter(key=>key==='plate'||key==='source'||plan.views[key]).map(key=>
    '<button type="button" data-view="'+key+'" aria-pressed="'+(key===view)+'">'+tr(labels[key])+'</button>').join('')+'</div><div data-chassis-drawing></div><p data-chassis-link-note></p>';
   drawPlan();
  }catch{if(stamp===request&&target.isConnected)target.textContent=translate('Plan indisponible.');}
 }
 function refreshPlacement(){
  const node=host.querySelector('[data-chassis-placement]');
  if(node)node.innerHTML=placementMarkup(placementSettings(),element(),azimuth,elevation,translate);
 }
 function render(){
  const record=profile(),cfg=configuration();
  const list=project?.elements??[];
  const variables=record.dimensions.map((dimension,i)=>
   '<div>'+input('variable-'+dimension.id,dimension.axis==='vertical'?'Cote verticale':'Cote horizontale',cfg['variable-'+dimension.id]??dimension.reference,' '+(i+1)+' (mm)')+
   '<small>'+tr('Référence DXF')+' · '+dimensions.format(dimension.reference)+' mm</small></div>').join('');
  host.innerHTML='<section class="panel"><h2>'+tr('Catalogue des châssis internes')+'</h2>'+
   '<label class="field">'+tr('Châssis')+'<select data-chassis>'+chassisCatalogue.map(item=>option(item.id,item.name,record.id)).join('')+'</select></label>'+
   '<div class="chassis-plan" data-chassis-plan></div>'+
   (variables?'<h3>'+tr('Cotes variables')+'</h3><p>'+tr('Les cotes du DXF correspondent à la position dessinée. Les plages de réglage ne sont pas cotées.')+'</p><div class="form-grid">'+variables+'</div>':'')+'</section>'+
   (project?'<section class="panel"><h2>'+tr('Placement schématique d’un élément')+'</h2><p>'+tr('Les dimensions tirées du DXF sont des encombrements extérieurs. Ajustez-les à l’espace utile mesuré avant de comparer l’implantation.')+'</p>'+
    '<label class="field">'+tr('Élément du projet')+'<select data-chassis-element>'+option('','—',cfg.element??'')+
    list.map(item=>option(item.id,[item.name,item.elementName].filter(Boolean).join(' · '),cfg.element)).join('')+'</select></label>'+
    '<h3>'+tr('Enveloppe utile du châssis')+'</h3><div class="form-grid">'+[['length','Longueur (mm)'],['depth','Profondeur (mm)'],['height','Hauteur (mm)'],['margin','Marge latérale et haute (mm)'],['x','Position longitudinale (mm)'],['y','Position en profondeur (mm)']].map(([key,label])=>input(key,label,cfg[key]??(['x','y'].includes(key)?cfg.margin:undefined))).join('')+'</div>'+
    input('thickness','Profondeur de l’élément (mm)',cfg.thickness??profileDepth)+
    '<label class="field">'+tr('Orientation de pose')+'<select data-chassis-orientation>'+
    [['vertical','Vertical'],['edge','Sur la tranche'],['flat','À plat']].map(([key,label])=>option(key,translate(label),cfg.orientation??'vertical')).join('')+'</select></label>'+
    '<label class="field">'+tr('Côté en appui')+'<select data-chassis-bearing></select></label>'+
    '<div class="row"><label class="field">'+tr('Rotation horizontale')+'<input type="range" data-chassis-angle min="-180" max="180" value="'+azimuth+'"></label>'+
    '<label class="field">'+tr('Inclinaison verticale')+'<input type="range" data-chassis-tilt min="-80" max="80" value="'+elevation+'"></label></div>'+
    '<div class="chassis-placement-row"><div data-chassis-element-preview></div><div class="chassis-placement" data-chassis-placement></div></div><p data-chassis-status role="status"></p></section>':'');
  renderPlan(record);
  refreshElement();
  refreshPlacement();
 }
 host.onclick=event=>{const button=event.target.closest('[data-view]');if(button){view=button.dataset.view;renderPlan(profile());}};
 host.onchange=event=>{
  const input=event.target;
  if(input.hasAttribute('data-chassis')){settings.chassis=input.value;view='plate';persist();render();return;}
  if(input.hasAttribute('data-chassis-element')){
   configuration().element=input.value;
   delete configuration().thickness;delete configuration().bearing;
   refreshElement();
  }
  else if(input.hasAttribute('data-chassis-orientation'))configuration().orientation=input.value;
  else if(input.hasAttribute('data-chassis-bearing'))configuration().bearing=input.value;
  else if(input.dataset.chassisField)configuration()[input.dataset.chassisField]=input.value===''?null:input.valueAsNumber;
  else return;
  if(input.dataset.chassisField==='thickness')refreshElement();
  persist();
  if(input.dataset.chassisField?.startsWith('variable-'))drawPlan();
  refreshPlacement();
 };
 host.onpointerdown=event=>{
  const grip=event.target.closest('[data-chassis-grip]');
  if(!grip)return;
  const svg=grip.closest('svg'),matrix=svg?.getScreenCTM(),horizontal=grip.dataset.axis==='x';
  if(!matrix)return;
  event.preventDefault();
  drag={id:event.pointerId,key:grip.dataset.chassisGrip,horizontal,start:horizontal?event.clientX:event.clientY,
   value:Number(grip.getAttribute('aria-valuenow')),factor:Number(grip.dataset.scale)*(horizontal?matrix.a:matrix.d)};
  host.setPointerCapture(event.pointerId);
 };
 host.onpointermove=event=>{
  if(drag?.id!==event.pointerId||!(drag.factor>0))return;
  const delta=drag.horizontal?event.clientX-drag.start:drag.start-event.clientY;
  changeDimension(drag.key,drag.value+delta/drag.factor);
 };
 host.onpointerup=host.onpointercancel=event=>{
  if(drag?.id!==event.pointerId)return;
  drag=null;persist();
 };
 host.onkeydown=event=>{
  const grip=event.target.closest('[data-chassis-grip]');
  if(!grip||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  const key=grip.dataset.chassisGrip,delta=['ArrowUp','ArrowRight'].includes(event.key)?1:-1;
  changeDimension(key,Number(grip.getAttribute('aria-valuenow'))+delta*(event.shiftKey?100:10));
  host.querySelector('[data-chassis-grip="'+key+'"]')?.focus();
  persist();
 };
 host.oninput=event=>{
  if(event.target.hasAttribute('data-chassis-angle'))azimuth=event.target.valueAsNumber;
  else if(event.target.hasAttribute('data-chassis-tilt'))elevation=event.target.valueAsNumber;
  else return;
  refreshPlacement();
 };
 render();
}
