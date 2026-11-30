import {revisionSlot,bindRecordRevisions} from './calculation-versions.mjs';
import {logisticsTabs} from './logistics-tabs.mjs';
import {chassisCatalogue} from './chassis-catalog.mjs';
import {esc,geometryView,printReport,table} from './facade-report.mjs';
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

function cutTransform(cut,delta){
 const axis=cut.axis==='x'?0:1;
 const at=cut.at+cut.direction*(cut.scale??0);
 const moving=point=>(point[axis]-at)*cut.direction>1e-7&&inScope(point,cut);
 const shift=point=>point.map((v,i)=>v+(i===axis?cut.direction*delta:0));
 return {axis,at,moving,shift};
}

export function stretchAtCut(paths,cut,delta){
 const {axis,at,moving,shift}=cutTransform(cut,delta);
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
 if(view.movingBlock){
  const block=view.movingBlock;
  const value=Number(settings['variable-'+block.id]??block.reference);
  const delta=Number.isFinite(value)&&value>0?(value-block.reference)*block.scale:0;
  if(!delta)return {...view,path:view.path+block.path};
  const paths=readPaths(block.path).map(path=>path.map(([x,y])=>[x,y-delta]));
  const top=Math.min(view.viewBox[1]+(view.height-view.fixedHeight)*block.scale,...paths.flatMap(path=>path.map(([,y])=>y)));
  const [x,y,width,height]=view.viewBox;
  return {...view,height:(y+height-top)/block.scale,viewBox:[x,top,width,y+height-top],
   path:view.path+paths.map(path=>'M'+path.map(point=>point.map(value=>value.toFixed(3)).join(' ')).join('L')).join('')};
 }
 if(!changes.length)return view;
 let paths=readPaths(view.path);
 for(const {cut,delta} of changes)paths=stretchAtCut(paths,cut,delta);
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const path of paths)for(const [x,y] of path){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
 const scale=view.viewBox[2]/view.width;
 const [originX,originY,,originalHeight]=view.viewBox;
 const storageZones=view.storageZones?.map(zone=>{
  if(zone?.depth==null)return zone;
  let point=[originX+zone.depth*scale,originY+originalHeight-zone.height*scale];
  for(const {cut,delta} of changes){
   const {moving,shift}=cutTransform(cut,delta);
   if(moving(point))point=shift(point);
  }
  return {...zone,depth:(point[0]-left)/scale,height:(bottom-point[1])/scale};
 });
 const centerline=view.centerline==null?undefined:view.centerline+(right-left-view.viewBox[2])/(2*scale);
 return {...view,centerline,...(storageZones?{storageZones}:{}),width:(right-left)/scale,height:(bottom-top)/scale,viewBox:[left,top,right-left,bottom-top],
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
   '" fill="transparent"/><path class="chassis-grip-hit" d="'+arrow+'" fill="none" stroke="transparent" stroke-width="30" stroke-linecap="round" vector-effect="non-scaling-stroke"/>'+
   '<path class="chassis-grip-arrow" d="'+arrow+'" fill="none" stroke="#a45c18" stroke-width="3" vector-effect="non-scaling-stroke"/>'+
   '<circle class="chassis-grip-knob" cx="0" cy="'+(horizontal?0:length)+'" r="'+(font*.48)+'" fill="#853f12" stroke="white" stroke-width="2" vector-effect="non-scaling-stroke"/>'+
   '<text x="'+(font*2.5)+'" y="'+font+'">'+dimensions.format(value)+' mm</text></g>';
 }).join('');
 const scale=width/shape.width;
 const datums=shape.placementDatums;
 const datumZ=datums?.supportHeight;
 const longitudinalOffset=shape.centerline!=null&&layout?.centerline!=null?shape.centerline-layout.centerline:0;
 const referenceLines=[];
 if(layout&&shape.centerline!=null&&(kind==='front'||kind==='top'))
  referenceLines.push('M'+(x+shape.centerline*scale)+' '+y+'v'+height);
 if(layout&&datumZ!=null&&kind!=='top'){
  const level=y+height-datumZ*scale;
  referenceLines.push('M'+x+' '+level+'h'+width);
 }
 if(layout&&kind==='side'&&datums?.faces){
  for(const offset of datums.faces)referenceLines.push('M'+(x+offset*scale)+' '+y+'v'+height);
 }
 if(layout&&kind==='side'){
  shape.storageZones?.forEach((zone,i)=>{
   if(zone?.depth==null)return;
   const anchor=x+zone.depth*scale,level=y+height-zone.height*scale;
   const vertices=storageSection(anchor,0,100*scale,100*scale,i?1:-1,zone.inclination??0);
   const [origin,outer,,upper]=vertices;
   referenceLines.push('M'+outer[0]+' '+(level-outer[1])+'L'+origin[0]+' '+level+'L'+upper[0]+' '+(level-upper[1]));
  });
 }
 const supports=referenceLines.length?'<path d="'+referenceLines.join('')+'" fill="none" stroke="#207148" stroke-width="1.1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>':'';
 const projectSection=section=>section.map(([depth,z])=>[x+depth*scale,y+height-(z-layout.supportHeight+(datumZ??layout.supportHeight))*scale].join(',')).join(' ');
 const boxes=layout?.boxes??[];
 const visibleBoxes=kind==='top'&&layout?.flat?boxes.filter((box,i)=>i===0||boxes[i-1].side!==box.side):boxes;
 const projections=visibleBoxes.flatMap(box=>{
  const bottom=y+height-(box.z-layout.supportHeight+(datumZ??layout.supportHeight))*scale;
  if(kind==='front')return [[x+(box.x+longitudinalOffset)*scale,bottom-box.h*scale,box.l*scale,box.h*scale,box.side]];
  if(kind==='side')return [[x+box.y*scale,bottom-box.h*scale,box.d*scale,box.h*scale,box.side,box.section,box.shim]];
  if(kind==='top'){
   const depth=shape.depthReversed?shape.height-box.y-box.d:box.y;
   return [[x+(box.x+longitudinalOffset)*scale,y+depth*scale,box.l*scale,box.d*scale,box.side]];
  }
  return [];
 });
 const left=Math.min(x-gap*2,...projections.map(([px])=>px-gap));
 const top=Math.min(y-gap,...projections.map(([,py])=>py-gap));
 const right=Math.max(x+width+gutter,...projections.map(([px,,w])=>px+w+gap));
 const bottom=Math.max(y+height+gap*2,...projections.map(([,py,,h])=>py+h+gap));
 const bearingProjections=kind==='front'&&projections.length?
  [projections.reduce((lowest,projection)=>projection[1]+projection[3]>lowest[1]+lowest[3]?projection:lowest)]:projections;
 const shims=kind!=='top'&&layout?.packing&&!layout.flat?bearingProjections.map(([px,py,w,h,,section,shim])=>{
  if(section)return shim?'<polygon points="'+projectSection(shim)+'" fill="#19844988" stroke="#146039" vector-effect="non-scaling-stroke"/>':'';
  const shimHeight=layout.packing*scale;
  if(!shimHeight)return '';
  const supportWidth=kind==='front'?w*.12:w;
  const positions=kind==='front'?[px+w*.15,px+w*.73]:[px];
  return positions.map(sx=>'<rect x="'+sx+'" y="'+(py+h)+'" width="'+supportWidth+'" height="'+shimHeight+
   '" fill="#19844988" stroke="#146039" vector-effect="non-scaling-stroke"/>').join('');
 }).join(''):'';
 const panels=projections.map(([px,py,w,h,side,section])=>{
  const outline=section?'<polygon points="'+projectSection(section)+'"':'<rect x="'+px+'" y="'+py+'" width="'+w+'" height="'+h+'"';
  return outline+' fill="'+(side<0?'#ad145733':'#125b9833')+'" stroke="'+(side<0?'#ad1457':'#125b98')+'" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
 }).join('');
 const rotationMarks=kind==='top'&&layout?.flat?projections.map(([x,y,w,h])=>{
  const radius=Math.min(w,h)*.28;
  return '<text x="'+(x+w/2)+'" y="'+(y+h/2)+'" font-size="'+Math.max(font*.68,radius*.35)+
   '" text-anchor="middle" dominant-baseline="middle" fill="#243746">'+(shape.depthReversed?['→','↑','←','↓']:['→','↓','←','↑'])[layout.angle/90]+'</text>';
 }).join(''):'';
 const spacers=layout?.spacers??[];
 const visibleSpacers=kind==='front'?spacers.filter(block=>block.underStack).sort((a,b)=>a.z-b.z).slice(0,2):spacers;
 const spacerMarks=visibleSpacers.map(block=>{
  const cross=block.section??[[block.y,block.z],[block.y+block.d,block.z],[block.y+block.d,block.z+block.h],[block.y,block.z+block.h]];
  const sx=x+block.x*scale,w=block.l*scale;
  const depths=cross.map(point=>point[0]),heights=cross.map(point=>point[1]);
  let outline;
  if(kind==='side')outline='<polygon points="'+projectSection(cross)+'"';
  if(kind==='front'){
   const zMax=Math.max(...heights),sy=y+height-(zMax-layout.supportHeight+(datumZ??layout.supportHeight))*scale;
   outline='<rect x="'+sx+'" y="'+sy+'" width="'+w+'" height="'+((zMax-Math.min(...heights))*scale)+'"';
  }
  if(kind==='top'){
   const dMin=Math.min(...depths),dMax=Math.max(...depths);
   outline='<rect x="'+sx+'" y="'+(y+(shape.depthReversed?shape.height-dMax:dMin)*scale)+'" width="'+w+'" height="'+((dMax-dMin)*scale)+'"';
  }
  return outline?outline+' fill="#198449aa" stroke="#146039" vector-effect="non-scaling-stroke"/>':'';
 }).join('');
 return '<svg viewBox="'+[left,top,right-left,bottom-top].join(' ')+'" role="img" aria-label="Tracé du DXF">'+
  '<path d="'+shape.path+'" fill="none" stroke="#263c48" stroke-width="1" '+(isSchematic?'stroke-dasharray="5 4" ':'')+'vector-effect="non-scaling-stroke"/>'+
  panels+shims+guides+supports+rotationMarks+spacerMarks+'<g fill="#334955" font-size="'+font+'">'+lines.join('')+'</g><g fill="#683916" font-size="'+font+'">'+grips+'</g></svg>';
}

export function measuredEnvelope(plan,settings){
 if(!plan)return {};
 const {front,side,top}=plan.views;
 const measure=view=>view?adjustedChassisView(view,settings):null;
 const f=measure(front),s=measure(side),t=measure(top);
 return {length:t?.width??f?.width,depth:(side?.storageZones?.some(zone=>zone?.depth!=null)?s?.width:undefined)??t?.height??s?.width,height:f?.height??s?.height};
}

export function placementDatums(plan,settings={}){
 const sideView=plan?.views.side;
 const axisView=plan?.views.top?.centerline!=null?plan.views.top:plan?.views.front;
 const side=sideView?.placementDatums;
 const front=plan?.views.front?.placementDatums;
 return {centerline:axisView?.centerline==null?undefined:adjustedChassisView(axisView,settings).centerline,supportHeight:side?.supportHeight??front?.supportHeight,faces:side?.faces,zones:sideView?.storageZones?adjustedChassisView(sideView,settings).storageZones:undefined};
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
const maxElementsPerSide=10;
const count=value=>Math.min(maxElementsPerSide,Math.floor(nonnegative(value)));
const sideCounts=({frontCount=1,backCount=0,symmetry,zones})=>
 [frontCount,symmetry==='mirror'&&(!zones||zones.every(Boolean))?frontCount:backCount]
  .map((value,i)=>!zones||zones[i]?count(value):0);
const hasMass=value=>value!=null&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0;
export function requiredChassis(total,capacity){
 const n=Number(total);
 return Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(capacity)&&capacity>0?Math.ceil(n/capacity):null;
}
export function storageMass({tare,bareMass,included={},includeFrame=true,quantity},fills){
 const selected=fills.filter(fill=>included[fill.id]!==false);
 const unit=(!includeFrame||hasMass(bareMass))&&selected.every(fill=>hasMass(fill.mass))?
  (includeFrame?Number(bareMass):0)+selected.reduce((sum,fill)=>sum+Number(fill.mass),0):null;
 return {unit,total:hasMass(tare)&&(quantity===0||unit!=null)?Number(tare)+quantity*(unit??0):null};
}

function storageSection(y,z,d,h,side,inclination){
 const a=inclination*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const outward=[side*c,s],up=[-side*s,c];
 return [[0,0],[d,0],[d,h],[0,h]].map(([u,v])=>
  [y+u*outward[0]+v*up[0],z+u*outward[1]+v*up[1]]);
}

function interfaceSpacers(box,gap,{flat,underStack,section,side,angle=0,height}={}){
 if(!(gap>0))return [];
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 return [.22,.78].map(fraction=>{
  const x=box.x+box.l*(fraction-.06),l=box.l*.12;
  if(flat)return {x,l,y:box.y+box.d*(fraction-.06),z:box.z-gap,d:box.d*.12,h:gap,underStack};
  const [innerY,innerZ]=section?.[0]??[side<0?box.y+box.d:box.y,box.z];
  const start=height*(fraction-.06);
  const cross=storageSection(innerY-side*(gap*c+start*s),innerZ-gap*s+start*c,gap,height*.12,side,angle);
  return {x,l,section:cross};
 });
}

export function adjustedElementDimensions(settings,element){
 const offset=settings.elementOffsets??{};
 const adjusted=(base,delta)=>{
  const value=Number(base)+Number(delta??0);
  return positive(base)&&positive(value)?value:null;
 };
 return {
  length:adjusted(element?.width,offset.length),
  height:adjusted(element?.height,offset.height),
  depth:adjusted(settings.thickness,offset.depth)
 };
}

export function storageLayout(settings,element){
 const {length,depth,height,orientation,bearing,clearance,packing,spacing,
  rackWidth,supportHeight,faces,zones,margin,centerline}=settings;
 const size=adjustedElementDimensions(settings,element);
 if(!Object.values(size).every(positive))return null;
 const flat=orientation==='flat';
 const angle=flat&&[90,180,270].includes(settings.flatRotation)?settings.flatRotation:0;
 const [baseL,baseD,h]=placementDimensions(size.length,size.height,size.depth,orientation,orientation==='flat'?undefined:bearing);
 const [l,d]=angle%180===90?[baseD,baseL]:[baseL,baseD];
 const nn=nonnegative;
 const M=nn(margin), support=nn(supportHeight),z=support+nn(packing),halfRack=nn(rackWidth)/2;
 const quantities=sideCounts(settings);
 const stacks=quantities.map(n=>n?halfRack+(flat?d:nn(clearance)+n*d+(n-1)*nn(spacing)):0);
 const envelopeKnown=[length,depth,height].every(positive);
 const L=positive(length)?Number(length):l+2*M;
 const D=positive(depth)?Number(depth):2*(Math.max(...stacks)+M)||2*d;
 const x=(centerline??L/2)-l/2;
 const boxes=[],spacers=[];
 for(const [side,quantity] of quantities.map((quantity,i)=>[i?1:-1,quantity])){
  const zone=zones?.[side<0?0:1],longitudinal=zone?.length!=null;
  const reference=zone?.depth??faces?.[side<0?0:1]??(D/2+side*halfRack);
  for(let i=0;i<quantity;i++){
   const gap=flat?0:nn(clearance)+i*((longitudinal?l:d)+nn(spacing));
   if(flat){
    const box={x:longitudinal?zone.length-(side<0?l:0):x,
     y:longitudinal?(D-d)/2:reference-(side<0?d:0),
     z:(zone?.height??support)+nn(clearance)+i*(h+nn(packing)),l,d,h,side};
    boxes.push(box);
    spacers.push(...interfaceSpacers(box,i?nn(packing):nn(clearance),{flat:true,underStack:i===0}));
    continue;
   }
   if(zone?.inclination&&orientation!=='flat'&&!longitudinal){
    const a=zone.inclination*Math.PI/180,c=Math.cos(a),s=Math.sin(a),pack=nn(packing);
    const baseY=reference+side*(gap*c-pack*s),baseZ=zone.height+gap*s+pack*c;
    const section=storageSection(baseY,baseZ,d,h,side,zone.inclination);
    const limits=k=>section.map(point=>point[k]);
    const y=Math.min(...limits(0)),z=Math.min(...limits(1));
    const box={x,y,z,l,d:Math.max(...limits(0))-y,h:Math.max(...limits(1))-z,side,section,
     shim:pack?storageSection(baseY+side*pack*s,baseZ-pack*c,d,pack,side,zone.inclination):null};
    boxes.push(box);
    spacers.push(...interfaceSpacers(box,i?nn(spacing):nn(clearance),{side,section,height:h,angle:zone.inclination}));
    continue;
   }
   const box={x:longitudinal?zone.length+side*gap-(side<0?l:0):x,
    y:longitudinal?(D-d)/2:reference+side*gap-(side<0?d:0),
    z:zone?zone.height+nn(packing):z,l,d,h,side};
   boxes.push(box);
   const thickness=i?nn(spacing):nn(clearance);
   if(longitudinal&&thickness>0){
    for(const fraction of [.22,.78])spacers.push({x:side<0?box.x+l:box.x-thickness,l:thickness,
     y:box.y+d*(fraction-.06),d:d*.12,z:box.z+h*(fraction-.06),h:h*.12});
   }else if(!longitudinal)spacers.push(...interfaceSpacers(box,thickness,{side,height:h}));

  }
 }
 const H=positive(height)?Number(height):Math.max(z+h,...boxes.map(box=>box.z+box.h))+M;
 const fits=boxes.every(b=>b.x>=M&&b.y>=M&&b.x+b.l+M<=L&&b.y+b.d+M<=D&&b.z+b.h+M<=H);
 return {boxes,spacers,fits,envelopeKnown,centerline,angle,flat,supportHeight:support,length:L,depth:D,height:H,packing:nn(packing),clearance:nn(clearance),spacing:nn(spacing)};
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
 const wire=({x,y,z,l,d,h,section},stroke,fill)=>{
  const cross=section??[[y,z],[y+d,z],[y+d,z+h],[y,z+h]];
  const base=cross.map(([y,z])=>point([x,y,z]));
  const top=cross.map(([y,z])=>point([x+l,y,z]));
  const polygon=points=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'"/>';
  return '<g stroke="'+stroke+'" fill="'+fill+'">'+polygon(base)+polygon(top)+base.map((p,i)=>
   '<path d="M'+p.join(' ')+'L'+top[i].join(' ')+'"/>').join('')+'</g>';
 };
 return '<svg viewBox="0 0 420 340" aria-hidden="true">'+wire({x:0,y:0,z:0,l:length,d:depth,h:height},'#526c7c','none')+
  boxes.map(box=>wire(box,box.side<0?'#ad1457':'#125b98',box.side<0?'#ad145722':'#125b9822')).join('')+
  layout.spacers.map(block=>wire(block,'#146039','#19844988')).join('')+'</svg>';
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
  '<p>'+[[layout.clearance,layout.flat?'Jeu sous la pile (mm)':'Espace élément–châssis (mm)'],
   [layout.packing,layout.flat?'Calage entre éléments (mm)':'Calage inférieur (mm)'],
   ...(layout.flat?[]:[[layout.spacing,'Espace entre éléments (mm)']])].map(([value,label])=>tr(label)+' '+dimensions.format(value)).join(' · ')+'</p>'+
  ((placementDatums(plan).supportHeight!=null)?'<p>'+tr('Traits verts · ligne d’appui et faces repérées dans le DXF.')+'</p>':'')+
  '<p role="status">'+tr(status)+'</p>';
}

export async function storageDrawing(project,record){
 const settings=record.settings;
 const rack=chassisCatalogue.find(item=>item.id===settings?.chassis)??chassisCatalogue[0];
 const cfg=settings?.configurations?.[rack.id]??{};
 const element=project.elements?.find(item=>item.id===cfg.element);
 const plan=rack.plan?await fetch(new URL('./chassis-plans/'+rack.plan,import.meta.url)).then(response=>{
  if(!response.ok)throw Error('Plan DXF indisponible.');
  return response.json();
 }):null;
 const measured=measuredEnvelope(plan,cfg), datums=placementDatums(plan,cfg);
 let thickness=element?elementProfileDepth(project,element)??cfg.thickness:null;
 if(element&&!positive(thickness)){
  const facade=geometryView(project,element).read.snapshot().facade;
  thickness=elementProfileDepth(project,element,facade);
 }
 const layout=storageLayout({...measured,...cfg,...datums,thickness},element);
 if(!layout?.boxes.length)return null;
 return {layout,plan,settings:cfg,views:plan?Object.fromEntries(Object.entries(plan.views).map(([key,view])=>{
  const adjusted=adjustedChassisView(view,cfg);
  const [x,y,w,h]=adjusted.viewBox,scale=w/adjusted.width;
  return [key,readPaths(adjusted.path).map(path=>path.map(([px,py])=>[(px-x)/scale,(py-y)/scale]))];
 })):{}};
}

export function storageRecords(project){
 const legacy=project?.chassisStorage;
 return project?.chassisStorageRecords??(legacy&&Object.keys(legacy).length?
  [{id:'stockage-initial',number:'1',name:'Stockage 1',settings:legacy}]:[]);
}

export function mountStorageList(host,project,save,translate){
 if(!project)return mountChassis(host,project,()=>{},translate);
 let records=storageRecords(project);
 const id=location.hash.split('/')[1];
 const record=records.find(item=>encodeURIComponent(item.id)===id);
 const label=item=>esc([item.number,item.name].filter(Boolean).join(' · '));
 if(!record){
  host.innerHTML='<section class="panel"><div class="row between"><h2>Stockages du projet</h2>'+
   '<button class="primary" type="button">Nouveau stockage</button></div>'+
   (records.length?'<ul class="list">'+records.map(item=>'<li class="row between"><strong>'+label(item)+
    '</strong><a href="#stockage/'+encodeURIComponent(item.id)+'">Ouvrir</a>'+revisionSlot(item.id)+'</li>').join('')+'</ul>':
    '<p>Aucun stockage enregistré.</p>')+'<p role="status"></p></section>';
  bindRecordRevisions(host,()=>records,save,()=>window.dispatchEvent(new Event('hashchange')));
  host.querySelector('button').onclick=()=>{
   let number=1;
   while(records.some(item=>String(item.number)===String(number)))number++;
   const item={id:crypto.randomUUID(),number:String(number),name:'Stockage '+number,settings:{}};
   if(save([...records,item]))location.hash='#stockage/'+item.id;
   else host.querySelector('[role=status]').textContent='Impossible d’enregistrer le stockage.';
  };
  return;
 }
 let active=record;
 function update(changes){
  const next={...active,...changes};
  const updated=records.map(item=>item.id===next.id?next:item);
  if(!save(updated))return false;
  records=updated;
  active=next;
  return true;
 }
 const tabs=logisticsTabs(host,'#stockage','Tous les stockages','Châssis et stockage',0,step=>{
  tabs.content.querySelectorAll('[data-storage-pane]').forEach((pane,i)=>pane.hidden=step!==i);
  if(step===2)refreshReview();
 });
 tabs.content.innerHTML='<section class="panel" data-storage-pane><h2>Informations générales</h2>'+
  '<div class="form-grid"><label class="field">Numéro<input name="number" value="'+esc(record.number)+'"></label>'+
  '<label class="field">Nom<input name="name" value="'+esc(record.name)+'"></label>'+
  '<label class="field">Site de stockage<select name="site"><option value="">Sélectionner</option>'+
  ['Bulle','Denges'].map(site=>'<option'+(record.site===site?' selected':'')+'>'+site+'</option>').join('')+'</select></label>'+
  '<label class="field">Lieu exact du stockage<input name="location" value="'+esc(record.location)+'"></label></div>'+
  '<p role="status"></p></section><div data-storage-pane data-storage-workspace></div>'+
  '<section class="panel" data-storage-pane><h2>Contrôle de plausibilité</h2>'+
  '<p data-review-status></p><label class="row"><input type="checkbox" data-reviewed style="width:auto"> J’ai vérifié le châssis, le placement, les dimensions et les masses.</label>'+
  '<button type="button" data-print-storage hidden>Imprimer le rapport technique</button></section>';
 const check=host.querySelector('[data-reviewed]'),print=host.querySelector('[data-print-storage]');
 check.dataset.doubleContext=JSON.stringify([project.id,"stockage",record.id]);
 function refreshReview(){
  const summary=active.summary;
  const complete=Boolean(summary&&['mass','length','width','height'].every(key=>Number.isFinite(summary[key])&&summary[key]>0));
  check.disabled=!complete;check.checked=complete&&Boolean(active.reviewed);
  print.hidden=!check.checked;
  host.querySelector('[data-review-status]').textContent=complete?'':'Complète le placement et les masses du châssis avant de valider.';
 }
 check.onchange=()=>{persist({reviewed:check.checked});refreshReview();};
 print.onclick=async()=>{
  if(!active.reviewed||!active.summary)return;
  const snapshot=active,summary=snapshot.summary;
  const drawing=await storageDrawing(project,snapshot).catch(()=>null);
  if(active!==snapshot||!print.isConnected)return;
  printReport(project,'Rapport de stockage · '+snapshot.name,table(['Donnée','Valeur'],[
   ['Numéro',snapshot.number],['Site de stockage',snapshot.site],['Lieu exact',snapshot.location],['Châssis',summary.rack],
   ['Élément',summary.element],['Quantité par châssis',summary.quantity],['Châssis nécessaires',summary.requiredChassis],
   ['Masse chargée (kg)',dimensions.format(summary.mass)],['Longueur × largeur × hauteur (mm)',[summary.length,summary.width,summary.height].map(n=>dimensions.format(n)).join(' × ')]
  ])+(drawing?'<h2>Placement schématique</h2><div class="chassis-report-layout">'+
   '<div>'+placementMarkup(drawing.layout,drawing.plan,drawing.settings,translate??(s=>s))+'</div>'+
   '<aside>'+host.querySelector('[data-chassis-placement-mass]').innerHTML+'</aside></div>':
   '<p>Les vues du châssis sont indisponibles pour cette fiche.</p>'));
 };
 function persist(changes){
  const ok=update(changes);
  host.querySelector('[role=status]').textContent=ok?'':'Impossible d’enregistrer le stockage.';
  return ok;
 }
 host.querySelector('.form-grid').oninput=event=>persist({[event.target.name]:event.target.value,reviewed:false});
 mountChassis(host.querySelector('[data-storage-workspace]'),{...project,chassisStorage:record.settings},
  settings=>persist({settings,reviewed:false}),translate,summary=>{
   if(JSON.stringify(summary)!==JSON.stringify(active.summary??null))persist({summary,reviewed:false});
  });
 tabs.start();
}

export function mountChassis(host,project,save,translate=s=>s,onSummary){
 const tr=s=>esc(translate(s));
 let settings=structuredClone(project?.chassisStorage??{});
 settings.configurations??={};
 let view='plate',azimuth=35,elevation=28,request=0,drag=null,currentPlan=null,profileDepth=null,fills=[],estimatedBareMass=null,planUnavailable=false;
 const catalogue=new Map(chassisCatalogue.map(record=>[record.id,record]));
 const option=(id,label,active)=>'<option value="'+esc(id)+'"'+(id===active?' selected':'')+'>'+esc(label)+'</option>';
 const input=(key,label,value,number='')=>'<label class="field"><span>'+tr(label)+number+'</span><input data-chassis-field="'+esc(key)+'" type="number" min="0" step="any" value="'+esc(value??'')+'"></label>';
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
  const kg=value=>hasMass(value)?dimensions.format(Number(value))+' kg':'–';
  const {unit:fullMass}=storageMass({bareMass:bare},fills);
  if(updateFields&&inputs){
   const row=(label,mass,attribute)=>'<tr><th scope="row">'+esc(label)+'</th><td>'+kg(mass)+
    '</td><td><input type="checkbox" '+attribute+' aria-label="'+esc(label)+'"></td></tr>';
   inputs.innerHTML=element()?'<div class="report-table"><table class="chassis-mass-table"><thead><tr><th>'+tr('Composant')+
    '</th><th>'+tr('Poids (kg)')+'</th><th>'+tr('Inclus')+'</th></tr></thead><tbody>'+
    row(translate('Cadre et remplissages'),fullMass,'data-chassis-fill-all')+
    row(translate('Cadre'),bare,'data-chassis-frame')+
    fills.map(fill=>row(translate('Remplissage')+' '+fill.tag+' · '+fill.name,fill.mass,'data-chassis-fill="'+esc(fill.id)+'"')).join('')+
    '</tbody><tfoot><tr><th scope="row">'+tr('Poids de l’élément transporté')+
    '</th><td colspan="2" data-chassis-element-mass aria-live="polite"></td></tr></tfoot></table></div>':'';
  }
  const frameIncluded=record.includeFrame!==false;
  if(inputs){
   const frame=inputs.querySelector('[data-chassis-frame]');
   if(frame)frame.checked=frameIncluded;
   const selected=Array.from(inputs.querySelectorAll('[data-chassis-fill]'),field=>{
    field.checked=record.included?.[field.dataset.chassisFill]!==false;
    return field.checked;
   });
   const all=inputs.querySelector('[data-chassis-fill-all]');
   if(all){
    const states=[frameIncluded,...selected];
    all.checked=states.every(Boolean);
    all.indeterminate=!all.checked&&states.some(Boolean);
   }
  }
  const output=host.querySelector('[data-chassis-mass-summary]');
  const placementMass=host.querySelector('[data-chassis-placement-mass]');
  const quantity=element()?sideCounts(placementSettings()).reduce((sum,value)=>sum+value,0):0;
  const {unit,total}=storageMass({tare:cfg.tare,bareMass:bare,included:record.included,includeFrame:frameIncluded,quantity},fills);
  const elementMass=inputs?.querySelector('[data-chassis-element-mass]');
  if(elementMass)elementMass.textContent=kg(unit);
  if(output)output.innerHTML=tr('Masse par élément transporté')+' '+kg(unit)+' · '+tr('Quantité transportée')+' '+quantity+
   ' · <strong>'+tr('Masse totale du châssis chargé')+' '+kg(total)+'</strong>'+
   (total==null?'<br>'+tr('Renseigner les masses manquantes pour obtenir le total.'):'');
  if(onSummary&&(currentPlan||!profile().plan||planUnavailable)){
   const layout=storageLayout(placementSettings(),element());
   const extents=layout?.envelopeKnown&&layout.boxes.length?[
    ['x','l','length'],['y','d','depth'],['z','h','height']
   ].map(([axis,size,key])=>Math.max(layout[key],...layout.boxes.map(box=>box[axis]+box[size]))-
    Math.min(0,...layout.boxes.map(box=>box[axis]))):[];
   onSummary(quantity?{rack:profile().name??profile().label??profile().id,
    element:[element()?.number,element()?.name].filter(Boolean).join(' · '),
    elementId:element()?.id,quantity,siteQuantity:element()?Number(element().quantity??1):null,
    requiredChassis:requiredChassis(element()?Number(element().quantity??1):null,quantity),mass:total,length:extents[0]??null,width:extents[1]??null,height:extents[2]??null,
    drawing:extents.length?{plan:profile().plan, rack:[layout.length,layout.depth,layout.height],
     origin:['x','y','z'].map(axis=>Math.min(0,...layout.boxes.map(box=>box[axis]))),
     boxes:layout.boxes}:undefined}:null);
  }
  if(placementMass){
   const elementQuantity=element()?Number(element().quantity??1):null;
   const rackCount=requiredChassis(elementQuantity,quantity);
   const integer=value=>value==null?'–':dimensions.format(value);
   const counts=[['Éléments à transporter',Number.isSafeInteger(elementQuantity)&&elementQuantity>0?elementQuantity:null],
    ['Éléments par châssis',quantity],['Châssis nécessaires',rackCount]];
   const loaded=quantity===0?0:unit==null?null:unit*quantity;
   const rows=[['Masse par élément transporté',unit],['Masse du châssis à vide (kg)',hasMass(cfg.tare)?Number(cfg.tare):null],['Masse des éléments posés (kg)',loaded]];
   placementMass.innerHTML='<h3>'+tr('Masse totale du châssis chargé')+'</h3><p class="chassis-total-value">'+kg(total)+'</p>'+
    '<dl>'+rows.map(([label,value])=>'<div><dt>'+tr(label)+'</dt><dd>'+kg(value)+'</dd></div>').join('')+'</dl>'+
    (total==null?'<p>'+tr('Renseigner les masses manquantes pour obtenir le total.')+'</p>':'')+
    '<section class="chassis-transport-count"><h3>'+tr('Quantités à transporter')+'</h3><dl>'+
    counts.map(([label,value],index)=>'<div'+(index===2?' class="chassis-required-count"':'')+'><dt>'+tr(label)+'</dt><dd>'+integer(value)+'</dd></div>').join('')+'</dl>'+
    (rackCount&&elementQuantity%quantity?'<p>'+tr('Éléments sur le dernier châssis')+' · '+integer(elementQuantity%quantity)+'</p>':'')+
    (rackCount==null?'<p>'+tr('Renseigner le nombre d’éléments et le chargement par châssis.')+'</p>':'')+'</section>';
  }
 }
 const status=()=>host.querySelector('[data-chassis-status]');
 const placementSettings=()=>{
  const cfg=configuration(),measured=measuredEnvelope(currentPlan,cfg);
  const datums=placementDatums(currentPlan,cfg),isSGS=profile().id==='*U212';
  const rackWidth=datums.faces?datums.faces[1]-datums.faces[0]:cfg.rackWidth??(isSGS?100:0);
  return {...cfg,rackWidth,supportHeight:datums.supportHeight??cfg.supportHeight??(isSGS?120:0),faces:datums.faces,zones:datums.zones,centerline:datums.centerline,thickness:profileDepth??cfg.thickness,...Object.fromEntries(['length','depth','height'].map(key=>[key,cfg[key]??measured[key]]))};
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
  refreshPlacementControls();
  const info=host.querySelector('[data-chassis-link-note]');
  if(info)info.textContent=record.dimensions.some(item=>!views.some(([,projection])=>projection.stretches?.some(group=>group.id===item.id))&&!currentPlan.plate.stretches?.some(group=>group.id===item.id))?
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
 function refreshPlacementControls(){
  const cfg=configuration(),zones=placementDatums(currentPlan).zones;
  const flat=cfg.orientation==='flat';
  for(const [key,label] of [
   ['clearance',flat?'Jeu sous la pile (mm)':'Espace élément–châssis (mm)'],
   ['packing',flat?'Calage entre éléments (mm)':'Calage inférieur (mm)']
  ]){
   const caption=host.querySelector('[data-chassis-field="'+key+'"]')?.closest('label')?.querySelector('span');
   if(caption)caption.textContent=translate(label);
  }
  const spacing=host.querySelector('[data-chassis-field="spacing"]');
  if(spacing){const label=spacing.closest('label');label.classList.add('chassis-rotation-field');label.hidden=flat;spacing.disabled=flat;}
  const rotation=host.querySelector('[data-chassis-flat-rotation]');
  if(rotation){rotation.closest('label').hidden=!flat;rotation.disabled=!flat;}
  const bearing=host.querySelector('[data-chassis-bearing]');
  if(bearing){bearing.closest('label').hidden=flat;bearing.disabled=flat;}
  const mirror=(!zones||zones.every(Boolean))&&cfg.symmetry==='mirror';
  const symmetry=host.querySelector('[data-chassis-choice="symmetry"]');
  if(symmetry){symmetry.disabled=!!zones&&!zones.every(Boolean);symmetry.value=mirror?'mirror':'independent';}
  for(const [i,key] of ['frontCount','backCount'].entries()){
   const field=host.querySelector('[data-chassis-choice="'+key+'"]');
   if(field){field.disabled=!!zones&&!zones[i]||i===1&&mirror;field.value=sideCounts({...cfg,zones})[i];}
  }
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
  const cfg=configuration();
  const size=adjustedElementDimensions({...cfg,thickness:profileDepth??cfg.thickness},selected);
  for(const key of ['length','height','depth']){
   const offset=host.querySelector('[data-chassis-offset="'+key+'"]');
   const final=host.querySelector('[data-effective-size="'+key+'"]');
   if(offset){
    offset.disabled=!selected;
    offset.value=cfg.elementOffsets?.[key]??0;
   }
   if(final)final.textContent=size[key]==null?'—':dimensions.format(size[key])+' mm';
  }
  if(bearing){
   const choices=[['width','Longueur',size.length],['height','Hauteur',size.height],['thickness','Profondeur',size.depth]];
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
  const sizes=[['Longueur (mm)',size.length],['Hauteur (mm)',size.height],['Profondeur (mm)',size.depth]];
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
  }catch{if(stamp===request&&target.isConnected){planUnavailable=true;target.textContent=translate('Plan indisponible.');refreshPlacement();}}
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
    '<div class="chassis-element-dimension-fields">'+[['length','Longueur (mm)'],['height','Hauteur (mm)'],['depth','Profondeur (mm)']].map(([key,label])=>
     '<div class="chassis-element-dimension-row">'+(key==='depth'?input('thickness',label,profileDepth??cfg.thickness):
      '<label class="field">'+tr(label)+'<input type="number" readonly data-element-dimension="'+key+'"></label>')+
     '<label class="field">'+tr('Ajustement ± (mm)')+'<input type="number" step="any" data-chassis-offset="'+key+'" value="0"></label>'+
     '<div><span>'+tr('Dimension de placement')+'</span><br><strong data-effective-size="'+key+'">—</strong></div></div>').join('')+
    '<p class="muted">'+tr('Saisir par exemple 500 pour ajouter 500 mm, ou −100 pour retirer 100 mm. Les dimensions de la fiche projet servent de base.')+'</p></div>'+
    '<label class="field">'+tr('Orientation de pose')+'<select data-chassis-orientation>'+
    [['vertical','Vertical'],['edge','Sur la tranche'],['flat','À plat']].map(([key,label])=>option(key,translate(label),cfg.orientation??'vertical')).join('')+'</select></label>'+
    '<label class="field chassis-rotation-field">'+tr('Rotation à plat')+'<select data-chassis-flat-rotation>'+
    [0,90,180,270].map(angle=>option(angle,angle+'°',cfg.flatRotation??0)).join('')+'</select></label>'+
    '<label class="field chassis-rotation-field">'+tr('Côté en appui')+'<select data-chassis-bearing></select></label>'+
    '<div class="form-grid">'+[['clearance','Espace élément–châssis (mm)'],['packing','Calage inférieur (mm)'],
     ['spacing','Espace entre éléments (mm)']]
     .map(([key,label])=>input(key,label,placementSettings()[key]??0)).join('')+
    '<label class="field">'+tr('Répartition')+'<select data-chassis-choice="symmetry">'+option('independent',translate('Par côté'),cfg.symmetry??'independent')+
    option('mirror',translate('Symétrique'),cfg.symmetry)+'</select></label>'+
    ['frontCount','backCount'].map((key,i)=>'<label class="field">'+tr(i?'Côté 2':'Côté 1')+
      '<select data-chassis-choice="'+key+'"'+(i&&cfg.symmetry==='mirror'?' disabled':'')+'>'+
      Array.from({length:maxElementsPerSide+1},(_,n)=>option(n,String(n),i&&cfg.symmetry==='mirror'?cfg.frontCount??1:cfg[key]??(i?0:1))).join('')+'</select></label>').join('')+
    '</div><div data-chassis-fill-masses></div></div></div><p data-chassis-status role="status"></p></section>'+
    '<section class="panel"><h2>'+tr('Placement schématique')+'</h2><div class="chassis-placement-layout"><div class="chassis-placement-views"><div data-chassis-placement></div>'+
    
    '<details><summary>'+tr('Vue 3D')+'</summary><div class="row"><label class="field">'+tr('Rotation horizontale')+
    '<input type="range" data-chassis-angle min="-180" max="180" value="'+azimuth+'"></label>'+
    '<label class="field">'+tr('Inclinaison verticale')+'<input type="range" data-chassis-tilt min="-80" max="80" value="'+elevation+
    '"></label></div><div class="chassis-placement" data-chassis-perspective></div></details></div><aside class="chassis-placement-mass" data-chassis-placement-mass aria-live="polite"></aside></div></section>':'');
  refreshElement();
  refreshPlacementControls();
  refreshPlacement();
  renderPlan(record);
 }
 host.onclick=event=>{const button=event.target.closest('[data-view]');if(button){view=button.dataset.view;renderPlan(profile());}};
 host.onchange=event=>{
  const input=event.target;
  if(input.hasAttribute('data-chassis')){
   const selected=configuration();
   planUnavailable=false;settings.chassis=input.value;
   const next=configuration();
   if(next.element==null&&selected.element){
    next.element=selected.element;
    next.thickness=selected.thickness;
    if(selected.elementOffsets)next.elementOffsets={...selected.elementOffsets};
   }
   view='plate';persist();render();return;
  }
  if(input.hasAttribute('data-chassis-element')){
   configuration().element=input.value;
   delete configuration().thickness;delete configuration().bearing;delete configuration().elementOffsets;
   refreshElement();
  }
  else if(input.dataset.chassisOffset){
   const cfg=configuration(),key=input.dataset.chassisOffset;
   const offset={...cfg.elementOffsets,[key]:input.value===''?0:input.valueAsNumber};
   const base=adjustedElementDimensions({thickness:profileDepth??cfg.thickness},element());
   if(!Number.isFinite(offset[key])||base[key]!=null&&!(base[key]+offset[key]>0)){
    input.value=cfg.elementOffsets?.[key]??0;
    if(status())status().textContent=translate('La dimension ajustée doit rester positive.');
    return;
   }
   cfg.elementOffsets=offset;
   if(status())status().textContent='';
   refreshElement();
  }
  else if(input.hasAttribute('data-chassis-orientation'))configuration().orientation=input.value;
  else if(input.hasAttribute('data-chassis-flat-rotation'))configuration().flatRotation=Number(input.value);
  else if(input.hasAttribute('data-chassis-bearing'))configuration().bearing=input.value;
  else if(input.dataset.chassisChoice){
   const key=input.dataset.chassisChoice;
   configuration()[key]=key==='symmetry'?input.value:Number(input.value);

  }
  else if(input.hasAttribute('data-chassis-fill-all')){
   const record=massSettings();
   record.includeFrame=input.checked;
   for(const fill of fills)(record.included??={})[fill.id]=input.checked;
  }
  else if(input.hasAttribute('data-chassis-frame'))massSettings().includeFrame=input.checked;
  else if(input.dataset.chassisFill){
   const record=massSettings();
   (record.included??={})[input.dataset.chassisFill]=input.checked;
  }
  else if(input.dataset.chassisField)configuration()[input.dataset.chassisField]=input.value===''?null:Number(input.value);
  else return;
  if(input.dataset.chassisField==='thickness')refreshElement();
  refreshPlacementControls();
  persist();
  if(input.dataset.chassisField?.startsWith('variable-'))drawPlan();
  refreshPlacement();
 };
 host.onpointerdown=event=>{
  const grip=event.target.closest('[data-chassis-grip]');
  if(!grip||event.button!==0)return;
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
