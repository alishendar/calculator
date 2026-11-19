import {chassisCatalogue} from './chassis-catalog.mjs';
import {esc,geometryView} from './facade-report.mjs';
import {facadeModel} from './facade-model.mjs';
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
function drawing(view,settings,kind,variableDimensions,translate,layout){
 const isSchematic=kind.startsWith('schematic-');
 if(isSchematic)kind=kind.slice('schematic-'.length);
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
 if(!isSchematic&&positive(length)){
  const yDim=y+height+gap;
  lines.push('<path d="M'+x+' '+(y+height)+'v'+(gap+tip)+'M'+(x+width)+' '+(y+height)+'v'+(gap+tip)+
   'M'+x+' '+yDim+'h'+width+'" stroke="#1b7789" fill="none" stroke-width="1.2" vector-effect="non-scaling-stroke"/>'+
   '<path d="M'+x+' '+yDim+'l'+tip+' '+(-tip*.4)+'v'+(tip*.8)+'ZM'+(x+width)+' '+yDim+'l'+(-tip)+' '+(-tip*.4)+'v'+(tip*.8)+'Z" fill="#1b7789"/>'+
   '<text x="'+(x+width/2)+'" y="'+(yDim-tip)+'" text-anchor="middle">'+quantity(kind==='side'?'Profondeur':'Longueur',length)+'</text>');
 }
 if(!isSchematic&&positive(heightValue)){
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
   '" role="slider" tabindex="0" aria-label="'+esc(translate(horizontal?'Cote horizontale':'Cote verticale'))+
   '" aria-valuemin="'+(item.positions?.[0]??1)+'" aria-valuemax="'+(item.positions?.at(-1)??Math.max(value,99999))+'" aria-valuenow="'+value+
   '" transform="translate('+xGrip+' '+yGrip+')"><rect x="'+(-head*2)+'" y="'+(-head*2)+'" width="'+(font*9)+'" height="'+(font*2.5)+
   '" fill="transparent"/><path d="'+arrow+'" fill="none" stroke="#a45c18" stroke-width="2" vector-effect="non-scaling-stroke"/>'+
   '<text x="'+(font*2.5)+'" y="'+font+'">'+dimensions.format(value)+' mm</text></g>';
 }).join('');
 const scale=width/shape.width;
 const datums=shape.placementDatums;
 const datumZ=datums?.supportHeight;
 const referenceLines=[];
 if(layout&&datumZ!=null&&kind!=='top'){
  const level=y+height-datumZ*scale;
  referenceLines.push('M'+x+' '+level+'h'+width);
 }
 if(layout&&kind==='side'&&datums?.faces){
  for(const offset of datums.faces)referenceLines.push('M'+(x+offset*scale)+' '+y+'v'+height);
 }
 const supports=referenceLines.length?'<path d="'+referenceLines.join('')+'" fill="none" stroke="#207148" stroke-width="1.1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>':'';
 const projections=(layout?.boxes??[]).flatMap(box=>{
  const bottom=y+height-(box.z-layout.supportHeight+(datumZ??layout.supportHeight))*scale;
  if(kind==='front')return [[x+box.x*scale,bottom-box.h*scale,box.l*scale,box.h*scale,box.side]];
  if(kind==='side')return [[x+box.y*scale,bottom-box.h*scale,box.d*scale,box.h*scale,box.side]];
  if(kind==='top')return [[x+box.x*scale,y+box.y*scale,box.l*scale,box.d*scale,box.side]];
  return [];
 });
 const left=Math.min(x-gap*2,...projections.map(([px])=>px-gap));
 const top=Math.min(y-gap,...projections.map(([,py])=>py-gap));
 const right=Math.max(x+width+gutter,...projections.map(([px,,w])=>px+w+gap));
 const bottom=Math.max(y+height+gap*2,...projections.map(([,py,,h])=>py+h+gap));
 const shims=kind!=='top'&&layout?.packing?projections.map(([px,py,w,h])=>{
  const shimHeight=layout.packing*scale;
  const supportWidth=kind==='front'?w*.12:w;
  const positions=kind==='front'?[px+w*.15,px+w*.73]:[px];
  return positions.map(sx=>'<rect x="'+sx+'" y="'+(py+h)+'" width="'+supportWidth+'" height="'+shimHeight+
   '" fill="#19844988" stroke="#146039" vector-effect="non-scaling-stroke"/>').join('');
 }).join(''):'';
 const panels=projections.map(([px,py,w,h,side])=>'<rect x="'+px+'" y="'+py+'" width="'+w+'" height="'+h+
  '" fill="'+(side<0?'#ad145733':'#125b9833')+'" stroke="'+(side<0?'#ad1457':'#125b98')+'" stroke-width="1.5" vector-effect="non-scaling-stroke"/>').join('');
 return '<svg viewBox="'+[left,top,right-left,bottom-top].join(' ')+'" role="img" aria-label="Tracé du DXF">'+
  '<path d="'+shape.path+'" fill="none" stroke="#263c48" stroke-width="1" '+(isSchematic?'stroke-dasharray="5 4" ':'')+'vector-effect="non-scaling-stroke"/>'+
  panels+shims+guides+supports+'<g fill="#334955" font-size="'+font+'">'+lines.join('')+'</g><g fill="#683916" font-size="'+font+'">'+grips+'</g></svg>';
}

export function measuredEnvelope(plan,settings){
 if(!plan)return {};
 const {front,side,top}=plan.views;
 const measure=view=>view?adjustedChassisView(view,settings):null;
 const f=measure(front),s=measure(side),t=measure(top);
 return {length:t?.width??f?.width,depth:t?.height??s?.width,height:f?.height??s?.height};
}

export function placementDatums(plan){
 const side=plan?.views.side?.placementDatums;
 const front=plan?.views.front?.placementDatums;
 return {supportHeight:side?.supportHeight??front?.supportHeight,faces:side?.faces};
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

const nonnegative=value=>Math.max(0,Number(value)||0);
const count=value=>Math.min(3,Math.floor(nonnegative(value)));
const sideCounts=({frontCount=1,backCount=0,symmetry})=>[count(frontCount),count(symmetry==='mirror'?frontCount:backCount)];
const hasMass=value=>value!=null&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0;
export function storageMass({tare,bareMass,included={},quantity},fills){
 const selected=fills.filter(fill=>included[fill.id]!==false);
 const unit=hasMass(bareMass)&&selected.every(fill=>hasMass(fill.mass))?
  Number(bareMass)+selected.reduce((sum,fill)=>sum+Number(fill.mass),0):null;
 return {unit,total:hasMass(tare)&&(quantity===0||unit!=null)?Number(tare)+quantity*(unit??0):null};
}

export function storageLayout(settings,element){
 const {length,depth,height,thickness,orientation,bearing,clearance,packing,spacing,
  rackWidth,supportHeight,faces,margin}=settings;
 if(![element?.width,element?.height,thickness].every(positive))return null;
 const [l,d,h]=placementDimensions(Number(element.width),Number(element.height),Number(thickness),orientation,bearing);
 const nn=nonnegative;
 const M=nn(margin), support=nn(supportHeight),z=support+nn(packing),halfRack=nn(rackWidth)/2;
 const quantities=sideCounts(settings);
 const stacks=quantities.map(n=>n?halfRack+nn(clearance)+n*d+(n-1)*nn(spacing):0);
 const envelopeKnown=[length,depth,height].every(positive);
 const L=positive(length)?Number(length):l+2*M;
 const D=positive(depth)?Number(depth):2*(Math.max(...stacks)+M)||2*d;
 const H=positive(height)?Number(height):z+h+M;
 const x=(L-l)/2;
 const boxes=[];
 for(const [side,quantity] of quantities.map((quantity,i)=>[i?1:-1,quantity])){
  for(let i=0;i<quantity;i++){
   const offset=halfRack+nn(clearance)+i*(d+nn(spacing));
   const reference=faces?.[side<0?0:1]??(D/2+side*halfRack);
   const gap=offset-halfRack;
   boxes.push({x,y:reference+side*gap-(side<0?d:0),z,l,d,h,side});
  }
 }
 const fits=boxes.every(b=>b.x>=M&&b.y>=M&&b.x+b.l+M<=L&&b.y+b.d+M<=D&&b.z+b.h+M<=H);
 return {boxes,fits,envelopeKnown,supportHeight:support,length:L,depth:D,height:H,packing:nn(packing),clearance:nn(clearance),spacing:nn(spacing)};
}

function storagePerspective(layout,azimuth,elevation){
 if(!layout?.boxes.length)return '';
 const {boxes,length,depth,height}=layout;
 const a=azimuth*Math.PI/180,b=elevation*Math.PI/180;
 const scale=260/Math.hypot(Math.max(length,...boxes.map(box=>box.l)),
  Math.max(depth,...boxes.map(box=>2*Math.abs(box.y-depth/2)+2*box.d)),Math.max(height,...boxes.map(box=>box.z+box.h)));
 const point=([x,y,z])=>{
  x-=length/2;y-=depth/2;z-=height/2;
  return [210+scale*(x*Math.cos(a)+y*Math.sin(a)),170+scale*((x*Math.sin(a)-y*Math.cos(a))*Math.sin(b)-z*Math.cos(b))];
 };
 const wire=({x,y,z,l,d,h},stroke,fill)=>{
  const base=[[x,y,z],[x+l,y,z],[x+l,y+d,z],[x,y+d,z]].map(point);
  const top=[[x,y,z+h],[x+l,y,z+h],[x+l,y+d,z+h],[x,y+d,z+h]].map(point);
  const polygon=points=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'"/>';
  return '<g stroke="'+stroke+'" fill="'+fill+'">'+polygon(base)+polygon(top)+base.map((p,i)=>
   '<path d="M'+p.join(' ')+'L'+top[i].join(' ')+'"/>').join('')+'</g>';
 };
 return '<svg viewBox="0 0 420 340" aria-hidden="true">'+wire({x:0,y:0,z:0,l:length,d:depth,h:height},'#526c7c','none')+
  boxes.map(box=>wire(box,box.side<0?'#ad1457':'#125b98',box.side<0?'#ad145722':'#125b9822')).join('')+'</svg>';
}

function placementMarkup(layout,plan,settings,translate){
 const tr=value=>esc(translate(value));
 if(!layout)return '<p>'+tr('Sélectionner un élément et renseigner sa profondeur ainsi que les dimensions utiles du châssis.')+'</p>';
 if(!layout.boxes.length)return '<p>'+tr('Choisir au moins un élément sur un côté du châssis.')+'</p>';
 const defaults={top:[layout.length,layout.depth],side:[layout.depth,layout.height],front:[layout.length,layout.height]};
 const figures=Object.entries(defaults).map(([key,[width,height]])=>{
  const view=plan?.views[key];
  const fallback={width,height,viewBox:[0,0,width,height],path:'M0 0H'+width+'V'+height+'H0Z'};
  const schematic=tr('Vue schématique');
  return '<figure><figcaption>'+tr(labels[key])+(view?'':' · '+schematic)+'</figcaption>'+
   drawing(view??fallback,settings,view?key:'schematic-'+key,[],translate,layout)+'</figure>';
 }).join('');
 const status=!layout.envelopeKnown?'Renseigner les dimensions manquantes du châssis pour contrôler le placement.':
  layout.fits?'Les éléments tiennent dans l’enveloppe saisie.':'Les éléments dépassent l’enveloppe saisie.';
 return '<div class="chassis-coted-sheet">'+figures+'</div>'+
  '<p><span style="color:#ad1457">'+tr('Côté 1')+'</span> · <span style="color:#125b98">'+tr('Côté 2')+'</span></p>'+
  '<p>'+[[layout.clearance,'Espace élément–châssis (mm)'],[layout.packing,'Calage inférieur (mm)'],
   [layout.spacing,'Espace entre éléments (mm)']].map(([value,label])=>tr(label)+' '+dimensions.format(value)).join(' · ')+'</p>'+
  ((placementDatums(plan).supportHeight!=null)?'<p>'+tr('Traits verts · ligne d’appui et faces repérées dans le DXF.')+'</p>':'')+
  '<p role="status">'+tr(status)+'</p>';
}

export function mountChassis(host,project,save,translate=s=>s){
 const tr=s=>esc(translate(s));
 let settings=structuredClone(project?.chassisStorage??{});
 settings.configurations??={};
 let view='plate',azimuth=35,elevation=28,request=0,drag=null,currentPlan=null,profileDepth=null,fills=[],estimatedBareMass=null;
 const catalogue=new Map(chassisCatalogue.map(record=>[record.id,record]));
 const option=(id,label,active)=>'<option value="'+esc(id)+'"'+(id===active?' selected':'')+'>'+esc(label)+'</option>';
 const input=(key,label,value,number='')=>'<label class="field">'+tr(label)+number+'<input data-chassis-field="'+esc(key)+'" type="number" min="0" step="any" value="'+esc(value??'')+'"></label>';
 const profile=()=>catalogue.get(settings.chassis)??chassisCatalogue[0];
 const configuration=()=>{
  const id=profile().id;
  return Object.hasOwn(settings.configurations,id)?settings.configurations[id]:(settings.configurations[id]={});
 };
 const element=()=>project?.elements.find(item=>item.id===configuration().element);
 const massSettings=()=>{
  const cfg=configuration(),id=element()?.id;
  if(!id)return {};
  cfg.elementMass??={};
  return Object.hasOwn(cfg.elementMass,id)?cfg.elementMass[id]:(cfg.elementMass[id]={included:{}});
 };
 function refreshMass(updateFields=false){
  const cfg=configuration(),record=massSettings(),bare=element()?estimatedBareMass:null;
  const inputs=host.querySelector('[data-chassis-fill-masses]');
  if(updateFields){
   if(inputs)inputs.innerHTML=fills.length?'<fieldset><legend>'+tr('Remplissages transportés')+'</legend>'+
    fills.map(fill=>'<label><input type="checkbox" data-chassis-fill="'+esc(fill.id)+'"'+
     (record.included?.[fill.id]===false?'':' checked')+'> '+tr('Remplissage')+' '+esc(fill.tag)+' · '+esc(fill.name)+
     ' · '+(hasMass(fill.mass)?dimensions.format(fill.mass)+' kg':tr('Masse inconnue'))+'</label><br>').join('')+'</fieldset>':'';
  }
  const output=host.querySelector('[data-chassis-mass-summary]');
  const placementMass=host.querySelector('[data-chassis-placement-mass]');
  if(!output&&!placementMass)return;
  const quantity=element()?sideCounts(cfg).reduce((sum,value)=>sum+value,0):0;
  const {unit,total}=storageMass({tare:cfg.tare,bareMass:bare,included:record.included,quantity},fills);
  const kg=value=>value==null?'—':dimensions.format(value)+' kg';
  if(output)output.innerHTML=tr('Masse par élément transporté')+' '+kg(unit)+' · '+tr('Quantité transportée')+' '+quantity+
   ' · <strong>'+tr('Masse totale du châssis chargé')+' '+kg(total)+'</strong>'+
   (total==null?'<br>'+tr('Renseigner les masses manquantes pour obtenir le total.'):'');
  if(placementMass){
   const loaded=quantity===0?0:unit==null?null:unit*quantity;
   const rows=[['Masse du châssis à vide (kg)',hasMass(cfg.tare)?Number(cfg.tare):null],['Masse des éléments posés (kg)',loaded]];
   placementMass.innerHTML='<h3>'+tr('Masse totale du châssis chargé')+'</h3><p class="chassis-total-value">'+kg(total)+'</p>'+
    '<dl>'+rows.map(([label,value])=>'<div><dt>'+tr(label)+'</dt><dd>'+kg(value)+'</dd></div>').join('')+'</dl>'+
    (total==null?'<p>'+tr('Renseigner les masses manquantes pour obtenir le total.')+'</p>':'');
  }
 }
 const status=()=>host.querySelector('[data-chassis-status]');
 const placementSettings=()=>{
  const cfg=configuration(),measured=measuredEnvelope(currentPlan,cfg);
  const datums=placementDatums(currentPlan),isSGS=profile().id==='*U212';
  const rackWidth=datums.faces?datums.faces[1]-datums.faces[0]:cfg.rackWidth??(isSGS?100:0);
  return {...cfg,rackWidth,supportHeight:datums.supportHeight??cfg.supportHeight??(isSGS?120:0),faces:datums.faces,thickness:profileDepth??cfg.thickness,...Object.fromEntries(['length','depth','height'].map(key=>[key,cfg[key]??measured[key]]))};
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
  const datums=placementDatums(currentPlan),placement=placementSettings();
  for(const [key,known] of [['supportHeight',datums.supportHeight!=null],['rackWidth',!!datums.faces]]){
   const field=host.querySelector('[data-chassis-field="'+key+'"]');
   if(field){field.readOnly=known;field.value=placement[key];}
  }
  const info=host.querySelector('[data-chassis-link-note]');
  if(info)info.textContent=record.dimensions.some(item=>!currentPlan.plate.stretches?.some(group=>group.id===item.id))?
   translate('Pour certaines cotes, la poignée ajuste la valeur. Le tracé attend une ligne de rallongement associée.'):'';
  refreshPlacement();
 }
 function changeDimension(key,value){
  const dimension=profile().dimensions.find(item=>'variable-'+item.id===key);
  const positions=dimension?.positions;
  configuration()[key]=positions?.reduce((best,position)=>Math.abs(position-value)<Math.abs(best-value)?position:best)
   ??Math.max(1,Math.round(value));
  const input=host.querySelector('[data-chassis-field="'+key+'"]');
  if(input)input.value=configuration()[key];
  drawPlan();
 }
 function refreshElement(){
  const preview=host.querySelector('[data-chassis-element-preview]'),selected=element();
  const bearing=host.querySelector('[data-chassis-bearing]'),field=host.querySelector('[data-chassis-field="thickness"]');
  profileDepth=null;fills=[];estimatedBareMass=null;
  if(preview)preview.replaceChildren();
  if(selected&&preview){
   try{
    const model=geometryView(project,selected);
    const markup=model.form.querySelector('.facade-editor svg');
    if(markup)preview.append(markup.cloneNode(true));
    const facade=model.read.snapshot().facade;
    profileDepth=elementProfileDepth(project,selected,facade);
    const calculated=facadeModel(facade);
    fills=calculated.cells.flatMap((cell,index)=>{
     const ref=project.fills?.find(fill=>fill.id===cell.fill?.ref);
     if(!cell.fill?.ref)return [];
     const rate=[ref?.mass,ref?.glassMass].find(hasMass);
     return [{id:cell.id,tag:index+1,name:ref?.name??'',mass:rate!=null&&Number.isFinite(cell.area)?Number(rate)*cell.area:null}];
    });
    const profiles=[...facade.posts,...facade.beams];
    const known=profiles.every(member=>member.massMode&&member.massMode!=='project'||
     hasMass(project.profiles?.find(profile=>profile.id===member.ref)?.mass));
    const base=calculated.components.filter(component=>component.type==='Montant'||component.type==='Traverse');
    if(known&&base.length&&base.every(component=>hasMass(component.mass)))
     estimatedBareMass=base.reduce((sum,component)=>sum+component.mass,0)*(1+(Number(facade.extraPercent)||0)/100);
   }catch{profileDepth=elementProfileDepth(project,selected);}
  }
  refreshMass(true);
  if(field){
   field.readOnly=positive(profileDepth);
   field.disabled=!selected;
   field.value=profileDepth??configuration().thickness??'';
  }
  for(const [key,value] of [['length',selected?.width],['height',selected?.height]]){
   const field=host.querySelector('[data-element-dimension="'+key+'"]');
   if(field)field.value=positive(value)?value:'';
  }
  if(bearing){
   const cfg=configuration(),depth=profileDepth??cfg.thickness;
   const choices=[['width','Longueur',selected?.width],['height','Hauteur',selected?.height],['thickness','Profondeur',depth]];
   bearing.innerHTML=option('',translate('Selon l’orientation'),cfg.bearing??'')+
    choices.filter(([, ,value])=>positive(value)).map(([key,label,value])=>option(key,
     translate(label)+' — '+dimensions.format(Number(value))+' mm',cfg.bearing)).join('');
  }
  if(!preview)return;
  if(!selected){preview.textContent=translate('Sélectionner un élément du projet.');return;}
  if(!preview.firstChild&&positive(selected.width)&&positive(selected.height)){
   const ratio=Math.min(260/selected.width,180/selected.height);
   preview.innerHTML='<svg viewBox="0 0 300 220" role="img" aria-label="Encombrement de l’élément"><rect x="20" y="20" width="'+
    selected.width*ratio+'" height="'+selected.height*ratio+'" fill="#dbe7ec" stroke="#526c7c"/></svg>';
  }
  const sizes=[['Longueur (mm)',selected.width],['Hauteur (mm)',selected.height],
   ['Profondeur (mm)',profileDepth??configuration().thickness]];
  preview.insertAdjacentHTML('beforeend','<dl class="chassis-element-sizes">'+sizes.map(([label,value])=>
   '<div><dt>'+tr(label)+'</dt><dd>'+(positive(value)?dimensions.format(value):'–')+'</dd></div>').join('')+'</dl>');
 }
 function persist(){
  if(project&&!save(settings)&&status())status().textContent=translate('Impossible d’enregistrer la configuration.');
 }
 async function renderPlan(record){
  const stamp=++request,target=host.querySelector('[data-chassis-plan]');
  currentPlan=null;
  if(!record.plan){const envelope=host.querySelector('[data-chassis-envelope]');if(envelope)envelope.open=true;refreshPlacement();target.textContent=translate('Mention d’archive. Aucun tracé associé identifié.');return;}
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
   const envelope=host.querySelector('[data-chassis-envelope]');
   const dimensions=placementSettings();
   if(envelope&&['length','depth','height'].some(key=>!positive(dimensions[key])))envelope.open=true;
   target.innerHTML='<div class="row">'+Object.keys(labels).filter(key=>key==='plate'||key==='source'||plan.views[key]).map(key=>
    '<button type="button" data-view="'+key+'" aria-pressed="'+(key===view)+'">'+tr(labels[key])+'</button>').join('')+'</div><div data-chassis-drawing></div><p data-chassis-link-note></p>';
   drawPlan();
  }catch{if(stamp===request&&target.isConnected){target.textContent=translate('Plan indisponible.');refreshPlacement();}}
 }
 function refreshPlacement(){
  const node=host.querySelector('[data-chassis-placement]');
  if(node)node.innerHTML=placementMarkup(storageLayout(placementSettings(),element()),currentPlan,configuration(),translate);
  refreshPerspective();
  refreshMass();
 }
 function refreshPerspective(){
  const node=host.querySelector('[data-chassis-perspective]');
  if(node)node.innerHTML=storagePerspective(storageLayout(placementSettings(),element()),azimuth,elevation);
 }
 function render(){
  const record=profile(),cfg=configuration();
  const list=project?.elements??[];
  for(const [key,oldKey,reference] of [['tvcom-height','280AA',1065],['tvcom-width','280F1',810]]){
   const dimension=record.dimensions.find(item=>item.id===key);
   const former=cfg['variable-'+oldKey];
   if(dimension&&positive(former)&&cfg['variable-'+key]==null){
    const value=dimension.reference+Number(former)-reference;
    cfg['variable-'+key]=dimension.positions.reduce((a,b)=>Math.abs(b-value)<Math.abs(a-value)?b:a);
   }
  }
  const variables=record.dimensions.map((dimension,i)=>{
   const key='variable-'+dimension.id,value=cfg[key]??dimension.reference;
   const label=dimension.axis==='vertical'?'Cote verticale':'Cote horizontale';
   const number=' '+(i+1)+' (mm)';
   const control=dimension.positions?'<label class="field">'+tr(label)+number+'<select data-chassis-field="'+key+'">'+
    dimension.positions.map(position=>option(position,dimensions.format(position),value)).join('')+'</select></label>':
    input(key,label,value,number);
   return '<div>'+control+'<small>'+tr(dimension.positions?'Crans du bloc dynamique DXF':'Référence DXF')+
    ' · '+dimensions.format(dimension.reference)+' mm</small></div>';
  }).join('');
  const envelope=project?'<details data-chassis-envelope><summary>'+tr('Enveloppe utile du châssis')+'</summary><p>'+
   tr('Les dimensions tirées du DXF sont des encombrements extérieurs. Ajustez-les à l’espace utile mesuré avant de comparer l’implantation.')+
   '</p><div class="form-grid">'+[['length','Longueur (mm)'],['depth','Profondeur (mm)'],['height','Hauteur (mm)'],
    ['margin','Marge latérale et haute (mm)']].map(([key,label])=>input(key,label,cfg[key])).join('')+'</div></details>':'';
  host.innerHTML='<section class="panel"><h2>'+tr('Catalogue des châssis internes')+'</h2>'+
   '<div class="form-grid"><label class="field">'+tr('Châssis')+'<select data-chassis>'+chassisCatalogue.map(item=>option(item.id,item.name,record.id)).join('')+'</select></label>'+
   (project?input('tare','Masse du châssis à vide (kg)',cfg.tare):'')+
   '</div>'+(project?'<p data-chassis-mass-summary aria-live="polite"></p>':'')+
   '<div class="chassis-plan" data-chassis-plan></div>'+
   (variables?'<h3>'+tr('Cotes variables')+'</h3><p>'+tr('Les cotes du DXF correspondent à la position dessinée. Les plages de réglage ne sont pas cotées.')+'</p><div class="form-grid">'+variables+'</div>':'')+envelope+'</section>'+
   (project?'<section class="panel"><h2>'+tr('Données de l’élément')+'</h2>'+
    '<div class="chassis-element-layout"><div class="chassis-element-preview" data-chassis-element-preview></div><div>'+
    '<label class="field">'+tr('Élément du projet')+'<select data-chassis-element>'+option('','—',cfg.element??'')+
    list.map(item=>option(item.id,[item.name,item.elementName].filter(Boolean).join(' · '),cfg.element)).join('')+'</select></label>'+
    '<div class="form-grid">'+[['length','Longueur (mm)'],['height','Hauteur (mm)']].map(([key,label])=>
     '<label class="field">'+tr(label)+'<input type="number" readonly data-element-dimension="'+key+'"></label>').join('')+
     input('thickness','Profondeur de l’élément (mm)',profileDepth??cfg.thickness)+'</div>'+
    '<label class="field">'+tr('Orientation de pose')+'<select data-chassis-orientation>'+
    [['vertical','Vertical'],['edge','Sur la tranche'],['flat','À plat']].map(([key,label])=>option(key,translate(label),cfg.orientation??'vertical')).join('')+'</select></label>'+
    '<label class="field">'+tr('Côté en appui')+'<select data-chassis-bearing></select></label>'+
    '<div class="form-grid">'+[['clearance','Espace élément–châssis (mm)'],['packing','Calage inférieur (mm)'],
     ['spacing','Espace entre éléments (mm)'],['rackWidth','Épaisseur du cadre central (mm)'],['supportHeight','Hauteur de la ligne d’appui (mm)']]
     .map(([key,label])=>input(key,label,placementSettings()[key]??0)).join('')+
    '<label class="field">'+tr('Répartition')+'<select data-chassis-choice="symmetry">'+option('independent',translate('Par côté'),cfg.symmetry??'independent')+
    option('mirror',translate('Symétrique'),cfg.symmetry)+'</select></label>'+
    ['frontCount','backCount'].map((key,i)=>'<label class="field">'+tr(i?'Côté 2':'Côté 1')+
      '<select data-chassis-choice="'+key+'"'+(i&&cfg.symmetry==='mirror'?' disabled':'')+'>'+
      [0,1,2,3].map(n=>option(n,String(n),i&&cfg.symmetry==='mirror'?cfg.frontCount??1:cfg[key]??(i?0:1))).join('')+'</select></label>').join('')+
    '</div><div data-chassis-fill-masses></div></div></div><p data-chassis-status role="status"></p></section>'+
    '<section class="panel"><h2>'+tr('Placement schématique')+'</h2><div class="chassis-placement-layout"><div data-chassis-placement></div>'+
    '<aside class="chassis-placement-mass" data-chassis-placement-mass aria-live="polite"></aside></div>'+
    '<details><summary>'+tr('Vue 3D')+'</summary><div class="row"><label class="field">'+tr('Rotation horizontale')+
    '<input type="range" data-chassis-angle min="-180" max="180" value="'+azimuth+'"></label>'+
    '<label class="field">'+tr('Inclinaison verticale')+'<input type="range" data-chassis-tilt min="-80" max="80" value="'+elevation+
    '"></label></div><div class="chassis-placement" data-chassis-perspective></div></details></section>':'');
  refreshElement();
  refreshPlacement();
  renderPlan(record);
 }
 host.onclick=event=>{const button=event.target.closest('[data-view]');if(button){view=button.dataset.view;renderPlan(profile());}};
 host.onchange=event=>{
  const input=event.target;
  if(input.hasAttribute('data-chassis')){
   const selected=configuration();
   settings.chassis=input.value;
   const next=configuration();
   if(next.element==null&&selected.element){
    next.element=selected.element;
    next.thickness=selected.thickness;
   }
   view='plate';persist();render();return;
  }
  if(input.hasAttribute('data-chassis-element')){
   configuration().element=input.value;
   delete configuration().thickness;delete configuration().bearing;
   refreshElement();
  }
  else if(input.hasAttribute('data-chassis-orientation'))configuration().orientation=input.value;
  else if(input.hasAttribute('data-chassis-bearing'))configuration().bearing=input.value;
  else if(input.dataset.chassisChoice){
   const key=input.dataset.chassisChoice;
   configuration()[key]=key==='symmetry'?input.value:Number(input.value);
   const second=host.querySelector('[data-chassis-choice="backCount"]');
   second.disabled=configuration().symmetry==='mirror';
   second.value=second.disabled?configuration().frontCount??1:configuration().backCount??0;
  }
  else if(input.dataset.chassisFill){
   const record=massSettings();
   (record.included??={})[input.dataset.chassisFill]=input.checked;
  }
  else if(input.dataset.chassisField)configuration()[input.dataset.chassisField]=input.value===''?null:Number(input.value);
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
  const current=Number(grip.getAttribute('aria-valuenow'));
  const positions=profile().dimensions.find(item=>'variable-'+item.id===key)?.positions;
  const next=positions?(delta>0?positions.find(value=>value>current):positions.findLast(value=>value<current)):current+delta*(event.shiftKey?100:10);
  if(next==null)return;
  changeDimension(key,next);
  host.querySelector('[data-chassis-grip="'+key+'"]')?.focus();
  persist();
 };
 host.oninput=event=>{
  if(event.target.hasAttribute('data-chassis-angle'))azimuth=event.target.valueAsNumber;
  else if(event.target.hasAttribute('data-chassis-tilt'))elevation=event.target.valueAsNumber;
  else return;
  refreshPerspective();
 };
 render();
}
