import {facadeModel,defaultFacade} from './facade-model.mjs';
import {cornerFace} from './corner-model.mjs';
import {geometry as canopyGeometry} from './canopy-frame.mjs';

const round=value=>Math.round(value*1000)/1000;
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
const quantity=value=>value==null||value===''?1:Number(value);

function sectionGroup(profile){
 if(profile.category==='sottas-50')return 'sottas';
 if(profile.kind==='À rupture thermique'||profile.category?.startsWith('isolants-'))return 'insulated';
 return 'merchant';
}
const insulationName=name=>/isolant|isolat|dämm|laine|flumroc|rockwool|swisspor|cellulose|liège|polystyr|polyuréth|\b(?:pir|pur|eps|xps)\b/i.test(name??'');

function legacyFacade(element){
 const grid=element.grid;
 if(!grid?.posts?.length||!grid?.rails?.length)return null;
 const width=Number(element.width)/1000,height=Number(element.height)/1000;
 const base=defaultFacade();
 const posts=grid.posts.map((post,i)=>({...base.posts[0],id:i===0?'left':i===grid.posts.length-1?'right':'m'+i,
  name:i===0?'Montant gauche':i===grid.posts.length-1?'Montant droit':'Montant '+(i+1),ref:post.ref,x:Number(post.at)/1000}));
 const beams=grid.rails.map((rail,i)=>({...base.beams[0],id:i===0?'bottom':i===grid.rails.length-1?'top':'t'+i,
  name:i===0?'Traverse inférieure':i===grid.rails.length-1?'Traverse supérieure':'Traverse '+(i+1),ref:rail.ref,y:Number(rail.at)/1000}));
 const facade={...base,width,height,posts,beams};
 const cells=facadeModel(facade).cells,columns=[...new Set(cells.map(cell=>cell.x))];
 for(const cell of cells){
  const row=cells.filter(item=>item.x===cell.x).indexOf(cell);
  const ref=grid.fills?.[columns.indexOf(cell.x)+':'+row]??element.fill;
  if(ref)facade.fills[cell.id]={ref};
 }
 return facade;
}

export function collectCutDemand(project){
 const barGroups=new Map(),glass=[],panels=[],issues=[];
 const profiles=new Map((project.profiles??[]).map(item=>[item.id,item]));
 const fills=new Map((project.fills??[]).map(item=>[item.id,item]));
 function bars(ref,length,source,mark,count,cut){
  const profile=profiles.get(ref);
  if(!profile||!positive(length)){
   issues.push({source,detail:mark+' · '+(!profile?'profilé à affecter':'longueur à renseigner')});
   return;
  }
  if(!barGroups.has(ref))barGroups.set(ref,{id:ref,profile,category:sectionGroup(profile),pieces:[]});
  barGroups.get(ref).pieces.push({length:round(length),source,mark,count,cut});
 }
 function filling(ref,width,height,source,mark,count){
  const fill=fills.get(ref);
  if(!fill||!positive(width)||!positive(height)){
   issues.push({source,detail:mark+' · '+(!fill?'remplissage à affecter':'dimensions de fabrication à renseigner')});
   return;
  }
  const item={id:source.id+':'+mark,fill,source,mark,width:round(width),height:round(height),count};
  if(fill.category==='vitre'||fill.glazing||fill.kind?.startsWith('Vitrage'))glass.push(item);
  else if(fill.category==='tole'||fill.kind==='Bardage'||fill.layers?.length){
   const layers=(fill.layers??[]).filter(layer=>insulationName(layer.name));
   panels.push({...item,layers});
   if(!layers.length)issues.push({source,detail:mark+' · préciser la composition isolante avant commande'});
  }else issues.push({source,detail:mark+' · type de remplissage à préciser'});
 }
 function face(facade,source,count,prefix='',shared=null){
  const model=facadeModel(facade);
  const geometryIssue=model.issues.find(message=>!/poids|masse|feuillure/i.test(message));
  if(geometryIssue){issues.push({source,detail:prefix+geometryIssue});return;}
  if(model.issues.some(message=>/feuillure/i.test(message)))issues.push({source,detail:prefix+'Feuillures à vérifier'});
  for(const issue of model.fabrication.issues){
   const name=issue.key?[model.postMap[issue.post]?.name,model.beamMap[issue.beam]?.name].join(' / '):issue.part.owner;
   issues.push({source,detail:prefix+name+' · '+issue.reason});
  }
  for(const part of model.fabrication.parts){
   const member=(part.kind==='post'?model.postMap:model.beamMap)[part.owner];
   const segments=model.beamSegments[member.id]??[];
   const mark=prefix+member.name+(segments.length>1?' · tronçon '+(segments.findIndex(segment=>segment.x===part.x)+1):'');
   const cut={kind:part.kind,ends:part.ends,edges:part.edgeLengths.map(length=>round(length*1000))};
   if(shared&&part.owner==='left'){shared.push({member,part,cut});continue;}
   if(!part.unconfirmed)bars(member.ref,part.length*1000,source,mark,count,cut);
  }
  for(const cell of model.cells){
   const invalidRebate=model.issues.some(message=>message.endsWith(' R'+cell.index+'.')&&/feuillure/i.test(message));
   if(!invalidRebate)filling(cell.fill.ref,cell.fabricationWidth*1000,cell.fabricationHeight*1000,source,prefix+'R'+cell.index,count);
  }
 }
 for(const element of project.elements??[]){
  if(element.kind==='Façade ventilée')continue;
  const route=element.corner?'calcul-angle':'geometrie';
  const source={id:element.id,label:[element.name,element.elementName].filter(Boolean).join(' · ')||element.kind||'Élément',
   href:'#'+route+(element.corner?'/'+encodeURIComponent(element.id):'')};
  const count=quantity(element.quantity);
  if(!Number.isSafeInteger(count)||count<=0){issues.push({source,detail:'Nombre d’éléments à renseigner'});continue;}
  if(element.geometryDraft){issues.push({source,detail:'Géométrie en brouillon'});continue;}
  try{
   if(element.corner){
    const shared=[];
    face(cornerFace(element.corner,'A'),source,count,'Face A · ',shared);
    face(cornerFace(element.corner,'B'),source,count,'Face B · ',shared);
    if(shared.length===2&&shared.every(item=>!item.part.unconfirmed)){
     const [a,b]=shared;
     const sameSection=a.member.ref===b.member.ref;
     const sameCut=[a,b].every(item=>item.part.ends.every(angle=>angle===90))&&
      Math.abs(a.part.points[0][1]-b.part.points[0][1])<1e-8&&Math.abs(a.part.length-b.part.length)<1e-8;
     if(sameSection&&sameCut)bars(a.member.ref,a.part.length*1000,source,'Montant d’angle',count,a.cut);
     else issues.push({source,detail:'Montant commun aux deux faces · confirmer le profilé et le détail de coupe avant débitage.'});
    }
   }else if(element.facade||['Panneau de façade','Verrière'].includes(element.kind)){
    const facade=element.facade??legacyFacade(element);
    if(facade)face({...facade,fills:facade.fills??{}},source,count);
    else issues.push({source,detail:'Géométrie de l’élément à compléter'});
   }else if(element.kind==='Poutre')bars(element.profile,Number(element.height),source,'Poutre',count);
   else if(element.profile||element.fill)issues.push({source,detail:'Type d’élément non repris dans le débitage'});
  }catch(error){issues.push({source,detail:error.message});}
 }
 for(const study of project.metalStudies?.marquises??[]){
  const source={id:study.id,label:study.title||'Marquise',href:'#marquises/'+encodeURIComponent(study.id)};
  const count=quantity(study.quantity);
  if(!Number.isSafeInteger(count)||count<=0){issues.push({source,detail:'Nombre de marquises à renseigner'});continue;}
  if(!study.frame){
   bars(study.profile,Number(study.length),source,'Profilé principal',count);
   if(study.support==='column'||study.support==='tie')issues.push({source,detail:'Profilé de l’appui à définir dans la géométrie 3D'});
   continue;
  }
  const geometryIssues=[],members=canopyGeometry(study.frame,geometryIssues);
  if(!study.frame.rows.length)issues.push({source,detail:'Aucune barre dans la géométrie de la marquise'});
  for(const detail of geometryIssues)issues.push({source,detail});
  for(const member of members)bars(member.profile,Math.hypot(...member.end.map((value,i)=>value-member.start[i])),source,member.id,count);
 }
 return {barGroups:[...barGroups.values()],glass,panels,issues};
}

const tolerance=1e-7;
export const maxPlanPieces=12000;

export function planBars(pieces,length,kerf){
 if(!positive(length)||!Number.isFinite(kerf)||kerf<0)return {error:'Renseigne une longueur de barre positive et un trait de scie positif ou nul.'};
 if(pieces.reduce((sum,item)=>sum+item.count,0)>maxPlanPieces)return {error:'Trop de pièces pour un seul plan de débitage. Réduis la sélection.'};
 const sorted=pieces.slice().sort((a,b)=>b.length-a.length),bars=[],unplaced=[];
 for(const item of sorted){
  if(item.length>length+tolerance){unplaced.push(item);continue;}
  for(let count=0;count<item.count;count++){
   let chosen;
   for(const bar of bars){
    if(bar.free+tolerance>=item.length+kerf&&(!chosen||bar.free<chosen.free))chosen=bar;
   }
   if(!chosen){chosen={free:length+kerf,used:0,cuts:[]};bars.push(chosen);}
   chosen.cuts.push(item);
   chosen.used+=item.length;
   chosen.free-=item.length+kerf;
  }
 }
 const used=bars.reduce((sum,bar)=>sum+bar.used,0),purchased=bars.length*length;
 return {bars,unplaced,used,purchased,waste:purchased-used,loss:purchased?100*(purchased-used)/purchased:0,
  kerf:bars.reduce((sum,bar)=>sum+Math.min(length-bar.used,bar.cuts.length*kerf),0)};
}

export function insulationGroups(panels){
 const groups=new Map();
 for(const panel of panels){
  for(const [index,layer] of (panel.layers.length?panel.layers:[null]).entries()){
   const id=layer?JSON.stringify([layer.materialId??layer.name,layer.mm]):JSON.stringify(['fill',panel.fill.id]);
   if(!groups.has(id))groups.set(id,{id,name:layer?.name??'Isolant à préciser · '+panel.fill.name,thickness:layer?.mm,provisional:!layer,panels:[]});
   groups.get(id).panels.push({...panel,id:panel.id+':'+index});
  }
 }
 return [...groups.values()];
}

function axisPieces(length,maximum){
 const count=Math.ceil((length-tolerance)/maximum);
 return Array.from({length:count},(_,i)=>({offset:i*maximum,size:Math.min(maximum,length-i*maximum)}));
}
function panelTiles(panel,w,h){
 const xs=axisPieces(panel.width,w),ys=axisPieces(panel.height,h);
 return ys.flatMap(y=>xs.map(x=>({x:x.offset,y:y.offset,w:x.size,h:y.size})));
}
function fits(piece,free){return piece.w<=free.w+tolerance&&piece.h<=free.h+tolerance;}
function packSheets(pieces,w,h,order,split){
 const sheets=[];
 for(const piece of pieces.slice().sort(order)){
  let best;
  for(const sheet of sheets)for(const [index,free] of sheet.free.entries()){
   for(const rotated of [false,true]){
    if(rotated&&piece.w===piece.h)continue;
    const part=rotated?{w:piece.h,h:piece.w}:piece;
    if(!fits(part,free))continue;
    const slack=free.w*free.h-part.w*part.h;
    if(!best||slack<best.slack)best={sheet,index,free,part,rotated,slack};
   }
  }
  if(!best){
   const free={x:0,y:0,w,h},sheet={cuts:[],free:[free]};
   sheets.push(sheet);
   const rotated=!fits(piece,free);
   best={sheet,index:0,free,part:rotated?{w:piece.h,h:piece.w}:piece,rotated};
  }
  const {sheet,index,free,part,rotated}=best,{x,y}=free;
  sheet.cuts.push({...piece,sheetX:x,sheetY:y,sheetW:part.w,sheetH:part.h,rotated});
  const right=free.w-part.w,down=free.h-part.h;
  const keepWidth=split===0?right*free.h<down*free.w:split===1;
  sheet.free.splice(index,1,...[
   {x:x+part.w,y,w:right,h:keepWidth?part.h:free.h},
   {x,y:y+part.h,w:keepWidth?free.w:part.w,h:down}
  ].filter(rect=>rect.w>tolerance&&rect.h>tolerance));
 }
 return sheets;
}
export function planInsulation(panels,width,height){
 if(!positive(width)||!positive(height))return {error:'Renseigne des dimensions de plaque positives.'};
 if(panels.reduce((sum,panel)=>sum+panel.count,0)>maxPlanPieces)return {error:'Trop de panneaux. Réduis la sélection.'};
 const modes=[(a)=>a[0],(a)=>a[1],(a)=>a[0].length<=a[1].length?a[0]:a[1]];
 const limits=panels.map(panel=>{
  const count=(w,h)=>Math.ceil((panel.width-tolerance)/w)*Math.ceil((panel.height-tolerance)/h);
  return Math.max(count(width,height),count(height,width))*panel.count;
 });
 const maximumCuts=limits.reduce((sum,count)=>sum+count,0);
 if(maximumCuts>3000)return {error:'Trop de découpes. Réduis la sélection ou vérifie le format des plaques.'};
 let best;
 for(const choose of modes){
  const layouts=panels.map(panel=>({panel,tiles:choose([panelTiles(panel,width,height),panelTiles(panel,height,width)])}));
  const pieces=[];
  for(const {panel,tiles} of layouts)for(let copy=1;copy<=panel.count;copy++)
   tiles.forEach((tile,index)=>pieces.push({...tile,panel,copy,index:index+1}));
  const orders=[(a,b)=>b.w*b.h-a.w*a.h];
  if(maximumCuts<=500)orders.push((a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h));
  for(const order of orders)for(const split of (maximumCuts<=500?[0,1,2]:[0])){
   const sheets=packSheets(pieces,width,height,order,split);
   if(!best||sheets.length<best.sheets.length||sheets.length===best.sheets.length&&pieces.length<best.pieces)
    best={sheets,layouts,pieces:pieces.length};
  }
 }
 const used=panels.reduce((sum,panel)=>sum+panel.width*panel.height*panel.count,0),purchased=best.sheets.length*width*height;
 return {...best,used,purchased,waste:purchased-used,loss:purchased?100*(purchased-used)/purchased:0};
}

