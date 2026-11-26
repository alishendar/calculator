import {cameraProjection,hidesPoint} from './shell-projection.mjs';
import {solveNotch} from './cassette-notch-solver.mjs?v=pas-local-05';
import {bayonet,bayonetAxes} from './cassette-drawing.mjs';

const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
const colors=['#2447a8','#1875c2','#1cb5ba','#54c66d','#d9d73d','#f5a326','#ec5a29','#b72137'];
const polygon=(points,fill)=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" stroke="'+fill+'" stroke-width=".6"/>';
const path=(points,stroke,extra='')=>'<polyline points="'+points.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+stroke+'" '+extra+'/>';
const figure=(title,body)=>'<svg viewBox="0 0 510 340" role="img" aria-label="'+title+'" style="display:block;width:100%;max-width:36rem;background:#f2f5f7;font:12px system-ui">'+body+'</svg>';

let figureId=0;
function notchOutline(axisDepth,axisHeight,height,retention){
 const {radius,axis,entry}=bayonet;
 const seat=axisHeight-(radius-axis/2),ledge=seat-height,base=ledge-entry;
 const edge=axisDepth+radius+retention;
 const arc=Array.from({length:33},(_,i)=>{
  const angle=Math.PI*(1-i/32);
  return [axisDepth+radius*Math.cos(angle),seat+radius*Math.sin(angle)];
 });
 return [[edge+.1,base],[axisDepth-radius,base],...arc,[axisDepth+radius,ledge],[edge+.1,ledge]];
}
const outlinePath=points=>'M'+points.map(p=>p.slice(0,2).map(v=>v.toFixed(4)).join(',')).join('L')+'Z';

function peakMarker(x,y,value,label,occluded){
 const text=label+' · '+fmt.format(value);
 const width=Math.max(16+text.length*7,occluded?88:0),height=occluded?30:18;
 const left=x+22+width>380,boxX=left?-22-width:22,boxY=y<48?14:-14-height;
 const leader='M0 0L'+(left?-14:14)+' '+(boxY+9)+'H'+(left?-22:22);
 return '<g data-shell-peak data-x="'+x+'" data-y="'+y+'" transform="translate('+x+' '+y+')"><title>'+text+'</title><g data-shell-peak-label>'+
  '<path d="'+leader+'" fill="none" stroke="white" stroke-width="3.5"/><path d="'+leader+'" fill="none" stroke="#193342" stroke-width="1.4"'+(occluded?' stroke-dasharray="3 2"':'')+'/>'+
  '<circle r="3.5" fill="none" stroke="white" stroke-width="2.4"/><circle r="3.5" fill="none" stroke="#a6182b" stroke-width="1.1"/>'+
  '<rect x="'+boxX+'" y="'+boxY+'" width="'+width+'" height="'+height+'" rx="3" fill="white" stroke="#193342"/>'+
  '<text x="'+(boxX+5)+'" y="'+(boxY+13)+'" fill="#193342" font-weight="650">'+text+'</text>'+
  (occluded?'<text x="'+(boxX+5)+'" y="'+(boxY+25)+'" font-size="10">Face masquée</text>':'')+'</g></g>';
}

function plottedShellStress(shell,element,i){
 if(Object.hasOwn(element,'displayStress'))return element.displayStress;
 const field=shell.shellFields[i];
 return shell.reactions.some(r=>Math.hypot(field.x-(r.side==='left'?0:shell.width),field.y-r.y,field.z-r.z)<shell.excludeRadius)?null:field.equivalent;
}

const edgeCache=new WeakMap();
function sheetBorders(shell){
 if(edgeCache.has(shell))return edgeCache.get(shell);
 const mask=new Uint8Array(shell.surfaceElements.length),edges=new Map();
 shell.surfaceElements.forEach((el,i)=>el.nodes.forEach((n,k)=>{
  const m=el.nodes[(k+1)%el.nodes.length],key=Math.min(n,m)+':'+Math.max(n,m);
  const other=edges.get(key);
  if(!other){edges.set(key,{i,k});mask[i]|=1<<k;}
  else if(shell.surfaceElements[other.i].name===el.name)mask[other.i]&=~(1<<other.k);
  else mask[i]|=1<<k;
 }));
 edgeCache.set(shell,mask);
 return mask;
}

function bearingSide(shell,reaction){
 if(!reaction.contact)return '—';
 const peak=reaction.contact.reduce((max,c)=>Math.max(max,c.force),0);
 const sides=new Set();
 for(const c of reaction.contact){
  if(c.force<Math.max(1e-5,peak*1e-4))continue;
  const offset=shell.surfaceNodes[c.node].y-reaction.y;
  sides.add(Math.abs(offset)<1e-5?'sommet':offset<0?'côté pli':'côté bord libre');
 }
 return [...sides].join(' et ')||'déchargée';
}

function fieldFigure(result,kind,{rotation=-27,tilt=15,amplification=1,component='total',showLoads=false}={}){
 const shell=result.shell,displacement=kind==='displacement';
 const a=rotation*Math.PI/180,b=tilt*Math.PI/180;
 const scale=result.plainShell?270/shell.extent:Math.min(270/shell.height,320/shell.width);
 const view=cameraProjection(rotation,tilt);
 const project=node=>{
  const factor=displacement?amplification:0;
  const x=node.x-shell.width/2+factor*node.ux,y=node.y+factor*node.w,z=node.z-shell.height/2+factor*node.uz;
  const [px,py,depth]=view(x,y,z);
  return [190+scale*px,172+scale*py,depth];
 };
 const points=shell.surfaceNodes.map(project);
 const componentIndex=['X','Y','Z'].indexOf(component);
 const signed=displacement&&result.plainShell&&componentIndex>=0;
 const range=signed?result.ranges[componentIndex]:null;
 const nodalValue=node=>signed?node[['ux','w','uz'][componentIndex]]:result.plainShell?Math.hypot(node.ux,node.w,node.uz):node.w;
 const extremum=displacement?shell.surfaceNodes.reduce((best,node)=>
  !best||Math.abs(nodalValue(node))>Math.abs(nodalValue(best))?node:best,null):null;
 let critical=extremum?{point:project(extremum),value:nodalValue(extremum)}:null;
 const peak=range?Math.max(-range.min,range.max):extremum?Math.abs(critical.value):shell.sigma;
 const palette=signed?['#2447a8','#337bb9','#71acd0','#b3d0e0','#edf0ed','#ead8a1','#f5a326','#ec5a29','#b72137']:colors;
 const id='cassette-view-'+(++figureId);
 const masks=(result.plainShell||shell.notched?[]:['left','right']).map(side=>{
  const x=side==='left'?0:shell.width;
  const cutouts=shell.reactions.filter(r=>r.side===side).map(r=>outlinePath(notchOutline(r.y,r.z,result.notchHeight,result.retention)
   .map(([y,z])=>project({x,y,z,ux:0,w:0,uz:0})))).join('');
  return '<clipPath id="'+id+'-'+side+'"><path clip-rule="evenodd" d="M-100000,-100000H100000V100000H-100000Z'+cutouts+'"/></clipPath>';
 }).join('');
 const borders=result.plainShell?null:sheetBorders(shell);
 const patches=shell.surfaceElements.map((element,i)=>{
  const field=shell.shellFields[i],vertices=element.nodes.map(id=>points[id]);
  const stress=result.plainShell||displacement?field.equivalent:plottedShellStress(shell,element,i);
  const near=!displacement&&stress==null;
  const value=signed?field.components[componentIndex]:Math.abs(displacement?(field.displacement??field.w):stress);
  if(!displacement&&!near&&Number.isFinite(value)&&(!critical||value>critical.value)){
   critical={point:[0,1,2].map(k=>vertices.reduce((sum,p)=>sum+p[k]/vertices.length,0)),value};
  }
  const ratio=peak?(signed?(value/peak+1)/2:value/peak):(signed ? .5 : 0);
  const index=Math.max(0,Math.min(palette.length-1,Math.floor(ratio*palette.length)));
  const clip=!shell.notched&&(element.name==='left'||element.name==='right')?' clip-path="url(#'+id+'-'+element.name+')"':'';
  const screen=vertices.map(p=>p.slice(0,2).map(value=>value.toFixed(3)));
  const mask=element.edges??borders?.[i];
  const edges=mask?screen.map((p,k)=>mask&(1<<k)?'M'+p.join(',')+'L'+screen[(k+1)%4].join(','):'').join(''):'';
  // Draw outlines with their own surface, so nearer faces can cover hidden edges.
  const outline=edges?'<g data-sheet-edge fill="none" stroke-linecap="round"><path d="'+edges+'" stroke="#f3f7fa" stroke-width="2.6" vector-effect="non-scaling-stroke"/><path d="'+edges+'" stroke="#223c51" stroke-width="1.35" vector-effect="non-scaling-stroke"/></g>':'';
  return {vertices,depth:vertices.reduce((sum,p)=>sum+p[2]/vertices.length,0),markup:polygon(screen,near?'#aeb7be':palette[index]).replace('stroke-width=".6"','stroke-width=".12" vector-effect="non-scaling-stroke"'+clip)+outline};
 });
 const height=192/palette.length;
 const legend=palette.map((_,i)=>'<rect x="392" y="'+(64+height*i)+'" width="18" height="'+height+'" fill="'+palette[palette.length-1-i]+'"/>').join('');
 const ticks=Array.from({length:5},(_,i)=>'<text x="417" y="'+(68+48*i)+'">'+fmt.format(peak*(1-i/(signed?2:4)))+'</text>').join('');
 const triad=result.plainShell?'<g aria-label="Repère global X Y Z">'+
  [[Math.cos(a),-Math.sin(a)*Math.sin(b),'X','#bc283d'],[-Math.sin(a),-Math.cos(a)*Math.sin(b),'Y','#248451'],[0,-Math.cos(b),'Z','#185d9b']].map(([x,y,label,color])=>{
   const px=42+x*27,py=297+y*27;
   return '<path d="M42 297L'+px+' '+py+'" stroke="'+color+'" stroke-width="2"/><circle cx="'+px+'" cy="'+py+'" r="2" fill="'+color+'"/>'+
    '<text x="'+(px+x*9+2)+'" y="'+(py+y*9-4)+'" fill="'+color+'" font-weight="650">'+label+'</text>';
  }).join('')+'<circle cx="42" cy="297" r="2" fill="#173942"/></g>':'';
 const tolerance=(shell.extent||Math.max(shell.height,shell.width))*1e-6;
 const hidden=p=>patches.some(f=>f.vertices&&hidesPoint(f.vertices,p,tolerance));
 const supports=shell.reactions.map((r,i)=>{
  const point=r.axisPoint?project(r.axisPoint):points[r.node];
  const [x,y]=point;
  return '<circle visibility="'+(hidden(point)?'hidden':'visible')+'" data-shell-axis="'+i+'" cx="'+x+'" cy="'+y+'" r="'+(result.plainShell?2.2:.38)+'" fill="'+(result.plainShell?'none':'#fff')+'" stroke="'+(result.plainShell?'white':'#193f55')+'" '+(result.plainShell?'stroke-width="1.6" vector-effect="non-scaling-stroke"':'stroke-width=".12"')+'><title>'+ (result.plainShell?r.label:'Axe à '+fmt.format(r.z)+' mm')+'</title></circle>';
 }).join('');
 const contacts=shell.notched?shell.reactions.flatMap(r=>(r.contact??[]).filter(c=>c.force>1e-5).map(c=>{
  const p=points[c.node];
  return hidden(p)?'':'<circle data-bearing-point cx="'+p[0]+'" cy="'+p[1]+'" r=".85" stroke="#072f35" stroke-width=".8" vector-effect="non-scaling-stroke" fill="#fff"><title>Contact en compression · '+fmt.format(c.force)+' N</title></circle>';
 })).join(''):'';
 const ribLayout=result.reinforcementLayout;
 if(ribLayout)ribLayout.levels.forEach((level,i)=>{
  const at=(x,[z,y])=>project({x,y:y+(result.adhesiveThickness||0),z:level+z,ux:0,w:0,uz:0});
  const profile=ribLayout.boundary;
  const add=vertices=>patches.push({vertices,depth:vertices.reduce((sum,p)=>sum+p[2]/vertices.length,0),
   markup:'<path data-result-rib="'+(i+1)+'" d="'+outlinePath(vertices)+'" fill="#ae77a6" stroke="#782774" stroke-width=".8" vector-effect="non-scaling-stroke"/>'});
  for(const x of [0,shell.width])add(profile.map(point=>at(x,point)));
  profile.forEach((point,k)=>{
   const next=profile[(k+1)%profile.length];
   add([at(0,point),at(shell.width,point),at(shell.width,next),at(0,next)]);
  });
 });
 if(!displacement&&shell.stressPeak){
  const sample=shell.stressPeak;
  critical={point:project({...sample,ux:0,w:0,uz:0}),value:sample.equivalent};
 }
 const pin=critical&&(!displacement||!hidden(critical.point))?peakMarker(critical.point[0],critical.point[1],critical.value,displacement?'Pic '+(signed?component+' ':'')+'(mm)':'Pic (MPa)',!displacement&&hidden(critical.point)):'';
 const arrows=showLoads?(result.surfaceLoads??[]).map(({point,direction,kind})=>{
  const length=shell.extent*.11;
  const from=project(point),to=project({...point,x:point.x+direction[0]*length,y:point.y+direction[1]*length,z:point.z+direction[2]*length});
  const dx=to[0]-from[0],dy=to[1]-from[1],size=Math.hypot(dx,dy);
  if(size<2)return '';
  const x=dx/size,y=dy/size;
  const head=[[to[0]-x*6-y*3,to[1]-y*6+x*3],[to[0]-x*6+y*3,to[1]-y*6-x*3]];
  const color=kind==='wind'?'#a12815':'#68379a';
  return '<g data-shell-load="'+kind+'"><path d="M'+from.slice(0,2).join(' ')+'L'+to.slice(0,2).join(' ')+
   '" stroke="white" stroke-width="4"/><path d="M'+from.slice(0,2).join(' ')+'L'+to.slice(0,2).join(' ')+
   '" stroke="'+color+'" stroke-width="2"/>'+polygon([to.slice(0,2),...head],color)+'</g>';
 }).join(''):'';
 return figure(displacement?'Déplacement en mm':'Contrainte équivalente en MPa',
  '<defs>'+masks+'</defs><g data-shell-model>'+patches.sort((a,b)=>b.depth-a.depth).map(p=>p.markup).join('')+supports+contacts+arrows+pin+'</g>'+triad+'<g data-shell-legend><rect x="383" y="49" width="115" height="218" fill="#f2f5f7" fill-opacity=".94"/>'+legend+ticks+'</g>');
}

// Inspect the undeformed tangent plane of the governing element, even on a hidden return.
function peakDetail(result,kind,component,windowFactor){
 const shell=result.shell,nodes=shell.surfaceNodes,elements=shell.surfaceElements;
 const stress=kind==='stress',axis=['X','Y','Z'].indexOf(component);
 const coord=p=>[p.x,p.y,p.z],sub=(a,b)=>a.map((v,k)=>v-b[k]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const unit=v=>v.map(n=>n/Math.hypot(...v));
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const signed=!stress&&result.plainShell&&axis>=0,units=stress?'MPa':'mm';
 const componentAt=n=>signed?n[['ux','w','uz'][axis]]:result.plainShell?Math.hypot(n.ux,n.w,n.uz):n.w;
 const at=i=>stress?(result.plainShell?shell.shellFields[i].equivalent:plottedShellStress(shell,elements[i],i)):
  (signed?shell.shellFields[i].components[axis]:shell.shellFields[i].displacement??Math.abs(shell.shellFields[i].w));
 let index=0,point,value;
 if(stress){
  index=shell.stressPeak?.elementIndex??elements.reduce((best,el,i)=>at(i)>at(best)?i:best,0);
  const el=elements[index];
  point=shell.stressPeak?coord(shell.stressPeak):[0,1,2].map(k=>el.nodes.reduce((sum,n)=>sum+coord(nodes[n])[k]/4,0));
  value=at(index);
 }else{
  const n=nodes.reduce((best,p,i)=>Math.abs(componentAt(p))>Math.abs(componentAt(nodes[best]))?i:best,0);
  index=elements.findIndex(el=>el.nodes.includes(n));point=coord(nodes[n]);value=componentAt(nodes[n]);
 }
 const el=elements[index],vertices=el.nodes.map(n=>coord(nodes[n]));
 const u=unit(sub(vertices[1],vertices[0])),normal=unit(cross(u,sub(vertices[3],vertices[0]))),v=cross(normal,u);
 const tol=(shell.extent||Math.max(shell.width,shell.height))*1e-7;
 const span=Math.max(1,...vertices.map(p=>Math.hypot(...sub(p,point))))*windowFactor;
 const scale=104/span,maximum=stress?shell.sigma:Math.abs(value);
 const signedColors=['#2447a8','#337bb9','#71acd0','#b3d0e0','#edf0ed','#ead8a1','#f5a326','#ec5a29','#b72137'],palette=signed?signedColors:colors;
 const patches=[];
 elements.forEach((other,i)=>{
  if(other.name!==el.name)return;
  const offsets=other.nodes.map(n=>sub(coord(nodes[n]),point));
  if(offsets.some(p=>Math.abs(dot(p,normal))>tol))return;
  const local=offsets.map(p=>[dot(p,u),dot(p,v)]);
  if([0,1].some(k=>local.every(p=>p[k]>span)||local.every(p=>p[k]<-span)))return;
  const amount=at(i),ratio=signed?(amount/(maximum||1)+1)/2:Math.abs(amount)/(maximum||1);
  const color=amount==null?'#aeb7be':palette[Math.max(0,Math.min(palette.length-1,Math.floor(ratio*palette.length)))];
  const path=outlinePath(local.map(([a,b])=>[120+scale*a,120-scale*b]));
  patches.push('<path data-peak-cell="'+i+'" data-reading="'+(amount==null?'Valeur exclue':fmt.format(amount)+' '+units)+'" d="'+path+'" fill="'+color+'" stroke="#293e55" stroke-opacity=".45" stroke-width=".45"><title>Élément '+(i+1)+' · '+(amount==null?'Valeur exclue':fmt.format(amount)+' '+units)+'</title></path>');
 });
 const id='peak-window-'+(++figureId);
 const labelPoint=[...point];
 if(result.plainShell)labelPoint[1]-=nodes.reduce((minimum,n)=>Math.min(minimum,n.y),Infinity);
 return '<p><strong>Pic '+(signed?component+' ':'')+fmt.format(value)+' '+units+'</strong> · '+['X','Y','Z'].map((c,i)=>c+' '+fmt.format(labelPoint[i])).join(' · ')+' mm (repère du modèle).</p>'+
  '<svg viewBox="0 0 325 240" role="img" aria-label="Détail des éléments autour du pic" style="display:block;width:100%;max-width:40rem;background:#f2f5f7;font:10px system-ui">'+
  '<defs><clipPath id="'+id+'"><rect x="16" y="16" width="208" height="208"/></clipPath></defs><g clip-path="url(#'+id+')">'+patches.join('')+'</g>'+
  '<path d="M110 120h7m6 0h7M120 110v7m0 6v7" stroke="white" stroke-width="2.7" fill="none" pointer-events="none"/><path d="M110 120h7m6 0h7M120 110v7m0 6v7" stroke="#253647" stroke-width=".9" pointer-events="none"/>'+
  palette.map((col,i)=>'<rect x="239" y="'+(40+(palette.length-1-i)*144/palette.length)+'" width="12" height="'+144/palette.length+'" fill="'+col+'"/>').join('')+
  '<text x="237" y="32">'+units+'</text><text x="257" y="47">'+fmt.format(maximum)+'</text><text x="257" y="183">'+fmt.format(signed?-maximum:0)+'</text><text x="16" y="237">Largeur du détail · '+fmt.format(span*2)+' mm</text></svg>'+
  '<p data-peak-reading aria-live="polite">Sélectionne une maille pour lire sa valeur.</p>';
}

export function bindCassetteField(panel,result){
 const viewport=panel.querySelector('[data-shell-plot]');
 const loads=panel.querySelector('[data-shell-loads]');
 const component=panel.querySelector('[data-shell-component]');
 const detail=panel.querySelector('[data-shell-peak-detail]');
 const detailSize=detail.querySelector('select'),detailPlot=detail.querySelector('[data-peak-plot]');
 const paintDetail=()=>{if(detail.open)detailPlot.innerHTML=peakDetail(result,panel.dataset.shellField,component?.value??'total',Number(detailSize.value));};
 detail.ontoggle=paintDetail;
 detailSize.onchange=paintDetail;
 component?.addEventListener('change',paintDetail);
 detailPlot.onclick=event=>{
  const cell=event.target.closest('[data-peak-cell]');
  if(cell)detailPlot.querySelector('[data-peak-reading]').textContent='Élément '+(Number(cell.dataset.peakCell)+1)+' · '+cell.dataset.reading;
 };
 const controls=Object.fromEntries([...panel.querySelectorAll('[data-shell-camera]')].map(input=>[input.dataset.shellCamera,input]));
 let panX=0,panY=0,zoom=1,drag,frame,project=false,focusAxis=null,focusPeak=false;
 const viewportPoint=event=>{
  const svg=viewport.querySelector('svg');
  return new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
 };
 function paint(reproject=false){
  project ||= reproject;
  if(frame)return;
  frame=requestAnimationFrame(()=>{
   frame=null;
   if(!panel.isConnected)return;
   if(project){
    const camera=Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,Number(input.value)]));
    viewport.innerHTML=fieldFigure(result,panel.dataset.shellField,{...camera,component:component?.value,showLoads:loads?.checked}).replace('max-width:36rem','height:clamp(390px,72vh,850px)');
    project=false;
   }
   if(focusPeak){
    const marker=viewport.querySelector('[data-shell-peak]');
    if(marker){panX=190-zoom*Number(marker.dataset.x);panY=172-zoom*Number(marker.dataset.y);}
    focusPeak=false;
   }
   if(focusAxis!==null){
    const pin=viewport.querySelector('[data-shell-axis="'+focusAxis+'"]');
    panX=190-zoom*Number(pin.getAttribute('cx'));
    panY=172-zoom*Number(pin.getAttribute('cy'));
    focusAxis=null;
   }
   viewport.querySelector('[data-shell-model]').setAttribute('transform','translate('+panX+' '+panY+') scale('+zoom+')');
   for(const contact of viewport.querySelectorAll('[data-bearing-point]'))contact.setAttribute('r',1.45/zoom);
   if(result.plainShell)for(const axis of viewport.querySelectorAll('[data-shell-axis]'))axis.setAttribute('r',2.2/zoom);
   viewport.querySelector('[data-shell-peak-label]')?.setAttribute('transform','scale('+1/zoom+')');
   Object.values(controls).forEach(input=>input.nextElementSibling.textContent=input.value);
  });
 }
 function zoomAt(next,x=190,y=172){
  next=Math.min(25,Math.max(.5,next));
  const ratio=next/zoom;
  panX=x-(x-panX)*ratio;
  panY=y-(y-panY)*ratio;
  zoom=next;
  controls.zoom.value=Math.round(next*100);
  paint();
 }
 viewport.addEventListener('wheel',event=>{
  event.preventDefault();
  const {x,y}=viewportPoint(event);
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?240:1);
  zoomAt(zoom*Math.exp(-Math.max(-240,Math.min(240,delta))*.0025),x,y);
 },{passive:false});
 viewport.addEventListener('contextmenu',event=>event.preventDefault());
 viewport.addEventListener('pointerdown',event=>{
  if(drag||![0,2].includes(event.button))return;
  viewport.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,point:viewportPoint(event),pan:event.button===2||event.shiftKey};
 });
 viewport.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId)return;
  const point=viewportPoint(event),dx=point.x-drag.point.x,dy=point.y-drag.point.y;
  drag.point=point;
  if(drag.pan){panX+=dx;panY+=dy;paint();return;}
  controls.rotation.value=Math.round(((Number(controls.rotation.value)+dx*1.5+180)%360+360)%360-180);
  controls.tilt.value=Math.round(Math.max(-89,Math.min(89,Number(controls.tilt.value)+dy)));
  paint(true);
 });
 viewport.addEventListener('lostpointercapture',()=>{drag=null;});
 panel.addEventListener('input',event=>{
  if(event.target===controls.zoom)zoomAt(Number(controls.zoom.value)/100);
  else if(event.target===component||event.target===loads||event.target.matches('[data-shell-camera]'))paint(true);
 });
 panel.querySelector('[data-shell-focus]').onchange=event=>{
  if(event.target.value==='')return;
  const index=Number(event.target.value),reaction=result.shell.reactions[index];
  if(!result.plainShell){
   controls.rotation.value=reaction.side==='left'?135:-135;
   controls.tilt.value=0;
  }
  zoom=result.plainShell?4:25;
  controls.zoom.value=zoom*100;
  focusAxis=index;
  paint(true);
 };
 panel.querySelector('[data-focus-peak]')?.addEventListener('click',()=>{
  const orientation=({left:[90,0],right:[-90,0],face:[0,0],top:[0,89],bottom:[0,-89]})[result.shell.stressPeak.name];
  if(orientation){controls.rotation.value=orientation[0];controls.tilt.value=orientation[1];}
  panel.querySelector('[data-shell-focus]').value='';
  focusAxis=null;focusPeak=true;zoom=4;controls.zoom.value=400;paint(true);
 });
 panel.querySelector('[data-shell-reset]').onclick=()=>{
  focusAxis=null;focusPeak=false;
  for(const input of Object.values(controls))input.value=input.defaultValue;
  panX=0;panY=0;zoom=1;
  panel.querySelector('[data-shell-focus]').value='';
  paint(true);
 };
}

export function cassetteFieldMarkup(result,{interactive,reinforcementCount,kind}){
 const slider=(key,label,min,max,value)=>'<label>'+label+' <input type="range" data-shell-camera="'+key+'" min="'+min+'" max="'+max+'" value="'+value+'"> <output>'+value+'</output></label>';
 const panel=(kind,title)=>'<figure data-shell-field="'+kind+'" style="margin:.6rem 0"><figcaption><strong>'+title+'</strong></figcaption>'+
  (interactive?'<details data-shell-peak-detail><summary class="compact" style="cursor:pointer;font-weight:bold">Examiner le pic</summary><label>Champ autour du pic<select><option value="1">Très rapproché</option><option selected value="3">Mailles voisines</option><option value="10">Vue élargie</option></select></label><div data-peak-plot></div></details>':'')+
  (interactive&&kind==='stress'&&result.shell.stressPeak?'<button type="button" class="compact" data-focus-peak>Centrer sur la contrainte maximale</button>':'')+
  (interactive&&result.surfaceLoads?.length?'<label class="row"><input type="checkbox" style="width:auto" data-shell-loads> Afficher les charges</label><p>'+
   [...new Map(result.surfaceLoads.map(load=>[load.kind,load.value])).entries()].map(([kind,value])=>
    '<span style="color:'+(kind==='wind'?'#a12815':'#68379a')+'">'+(kind==='wind'?'Vent':'Poids propre')+' '+fmt.format(value)+' kN/m²</span>').join(' · ')+'</p>':'')+
  '<div data-shell-plot'+(interactive?' style="width:100%;touch-action:none;cursor:grab;background:#f2f5f7;overflow:hidden"':'')+'>'+(interactive?fieldFigure(result,kind).replace('max-width:36rem','height:clamp(390px,72vh,850px)'):fieldFigure(result,kind))+'</div>'+
  (interactive&&result.plainShell&&kind==='displacement'?'<label class="field">Déplacement affiché<select data-shell-component>'+
   '<option value="total">Total · norme (mm)</option><option value="X">X · largeur (mm)</option><option value="Y">Y · profondeur (mm)</option><option value="Z">Z · vertical (mm)</option></select></label>':'')+
  (interactive?'<label class="field">'+(result.plainShell?'Zoom sur une fixation':'Zoom sur une entaille')+'<select data-shell-focus><option value="">Choisir un axe</option>'+
   result.shell.reactions.map((r,i)=>'<option value="'+i+'">'+(r.label??((r.side==='left'?'Gauche':'Droite')+' · '+fmt.format(r.z)+' mm'))+'</option>').join('')+
   '</select></label><div class="form-grid">'+slider('rotation','Rotation (°)',-180,180,-27)+slider('tilt','Inclinaison (°)',-89,89,15)+
   slider('zoom','Zoom (%)',50,2500,100)+(kind==='displacement'?slider('amplification','Amplification (×)',0,30,1):'')+'</div><button type="button" class="compact" data-shell-reset>Recentrer la vue</button><p>Glisser pour pivoter. Maj + glisser ou clic droit maintenu pour déplacer. Molette pour zoomer.</p>':'')+'</figure>';
 const title=kind==='displacement'?(result.plainShell?'Déplacement total (mm)':'Déplacement transversal (mm)'):'Contrainte équivalente (MPa)';
 return '<section><h3>Vue 3D</h3>'+panel(kind,title)+
  (result.plainShell?'<p>Repère global. X va de gauche à droite dans la coupe, Y suit la profondeur depuis le premier bord et Z pointe vers le haut. Les traits contrastés suivent les bords et les plis de la tôle. Les cercles blancs repèrent les fixations.</p>':'<p>Coque élastique linéaire. Les découpes sont représentées à partir des cotes saisies. Les traits contrastés repèrent les plis. Les cercles repèrent les axes des douilles. Les petits points sur le contour des entailles indiquent où la douille pousse sur la tôle.'+
  (kind==='stress'?' Chaque élément coloré montre la contrainte maximale échantillonnée sur ses deux peaux.':'')+
  (reinforcementCount>0?' Les traits violets montrent les renforts dans leur position initiale. Le contrôle du collage est disponible dans son onglet.':'')+'</p>')+'</section>';
}

export function cassetteAxleForces({height,count,bottomAxis,topAxis,seatHeight,width,pressure}){
 const layout=bayonetAxes(height,count,bottomAxis,topAxis,seatHeight);
 if(!layout)return null;
 return Array.from({length:count},(_,i)=>{
  const y=layout.first+i*layout.pitch;
  const from=i===0?0:y-layout.pitch/2,to=i===count-1?height:y+layout.pitch/2;
  return {y,tributary:to-from,wind:pressure*width*(to-from)/2e6};
 });
}

function localStressMap(result,reaction,geometry,compact=false){
 const {shell,E,nu}=result;
 const {seatHeight,retention,thickness,sideFolds}=geometry;
 const depth=sideFolds[reaction.side==='left'?0:1];
 const neighbors=shell.reactions.filter(r=>r.side===reaction.side&&r!==reaction);
 const lower=-Math.min(65,reaction.z,...neighbors.filter(r=>r.z<reaction.z).map(r=>(reaction.z-r.z)/2));
 const upper=Math.min(65,shell.height-reaction.z,...neighbors.filter(r=>r.z>reaction.z).map(r=>(r.z-reaction.z)/2));
 if(shell.notched){
  const scale=Math.min(175/(upper-lower),135/depth),id='coupe-entaille-'+(++figureId);
  const project=p=>[24+p.y*scale,26+(upper+reaction.z-p.z)*scale];
  let maximum=0;
  const cells=[];
  shell.surfaceElements.forEach((el,i)=>{
   if(el.name!==reaction.side)return;
   const vertices=el.nodes.map(n=>shell.surfaceNodes[n]);
   if(vertices.every(p=>p.z<reaction.z+lower)||vertices.every(p=>p.z>reaction.z+upper))return;
   const value=plottedShellStress(shell,el,i);
   maximum=Math.max(maximum,value);
   const color=colors[Math.min(colors.length-1,Math.floor(value/(shell.sigma||1)*colors.length))];
   cells.push('<path d="'+outlinePath(vertices.map(project))+'" fill="'+color+'" stroke="'+color+'" stroke-width=".15"/>');
  });
  const engaged=(reaction.contact??[]).filter(c=>c.force>1e-5);
  const marks=engaged.map(c=>{
   const [cx,cy]=project(shell.surfaceNodes[c.node]);
   return '<circle data-sleeve-contact cx="'+cx+'" cy="'+cy+'" r="1.9" fill="white" stroke="#172d3c" stroke-width=".8"><title>Contact · '+fmt.format(c.force)+' N</title></circle>';
  }).join('');
  const bar=colors.map((col,i)=>'<rect x="189" y="'+(32+17*(7-i))+'" width="12" height="17" fill="'+col+'"/>').join('');
  return '<figure data-notch-local style="margin:0"><figcaption><strong>Von Mises dans le retour découpé</strong></figcaption><svg viewBox="0 0 280 215" style="width:100%;max-width:30rem;background:#f2f5f7;font:11px system-ui" role="img" aria-label="Détail de la même coque au voisinage de la douille">'+
   '<defs><clipPath id="'+id+'"><rect x="24" y="26" width="'+depth*scale+'" height="'+(upper-lower)*scale+'"/></clipPath></defs>'+
   '<g clip-path="url(#'+id+')">'+cells.join('')+marks+'</g><text x="24" y="20">Pli</text>'+bar+'<text x="205" y="41">'+fmt.format(shell.sigma)+' MPa</text><text x="205" y="167">0</text></svg>'+
   '<p>Maximum des éléments dans cette fenêtre · '+fmt.format(maximum)+' MPa. Zone en appui · '+bearingSide(shell,reaction)+'. Même échelle que la vue 3D. '+(engaged.length?'Les points blancs indiquent les contacts en compression.':'Cette douille est déchargée.')+'</p></figure>';
 }
 let local;
 try{
  local=solveNotch({depth,axisDepth:reaction.y,height:seatHeight,thickness,E,nu,lower,upper,fx:-reaction.force,fz:-reaction.fz});
 }catch(error){
  return '<p>Calcul local indisponible pour cette entaille. Vérifie la géométrie du pli.</p>';
 }
 if(!local)return '<p>Calcul local indisponible. Le contour atteint le bord du sous-modèle.</p>';
 const maximum=local.cells.reduce((peak,cell)=>Math.max(peak,cell.tension),0);
 const equivalent=local.cells.reduce((peak,cell)=>Math.max(peak,cell.equivalent),0);
 const scale=Math.min(175/(upper-lower),135/depth),project=(y,z)=>[24+y*scale,26+(upper-z)*scale];
 const cut=outlinePath(notchOutline(reaction.y,0,seatHeight,retention).map(([y,z])=>project(y,z)));
 const [x,y]=project(reaction.y,0);
 const limit=Math.max(shell.sigma,equivalent);
 const colorIndex=(v,max)=>max?Math.max(0,Math.min(colors.length-1,Math.floor(v/max*colors.length))):0;
 function map(title,patches,max,extra=''){
  const legend=colors.map((c,i)=>'<rect x="184" y="'+(42+(colors.length-1-i)*16)+'" width="13" height="16" fill="'+c+'"/>').join('');
  const ticks=Array.from({length:5},(_,i)=>'<text x="203" y="'+(46+32*i)+'">'+fmt.format(max*(1-i/4))+'</text>').join('');
  return '<figure style="margin:0"><figcaption><strong>'+title+'</strong></figcaption><svg viewBox="0 0 285 214" role="img" aria-label="'+title+'" style="display:block;width:100%;max-width:30rem;background:#f2f5f7;font:11px system-ui">'+
   patches+'<path d="'+cut+'" fill="none" stroke="#233e50" stroke-width=".65"/><circle cx="'+x+'" cy="'+y+'" r="2" fill="white" stroke="#294d62"/>'+
   extra+'<text x="184" y="29">MPa</text>'+legend+ticks+'</svg></figure>';
 }
 function localMap(key,max){
  const bins=colors.map(()=>[]);
  for(const cell of local.cells)bins[colorIndex(cell[key],max)].push(outlinePath(cell.points.map(([y,z])=>project(y,z))));
  return bins.map((commands,i)=>'<path d="'+commands.join('')+'" fill="'+colors[i]+'" stroke="'+colors[i]+'" stroke-width=".15"/>').join('');
 }
 const fold='<path d="M24 26V'+project(0,lower)[1]+'" stroke="#253b49" stroke-width="1" stroke-dasharray="3 2"/><text x="24" y="20">Pli</text>';
 // Same side, window and mesh values as the global 3D plot. The cut is a locating outline here.
 const global=[];let returnPeak=null;
 shell.surfaceElements.forEach((el,i)=>{
  if(el.name!==reaction.side)return;
  const vertices=el.nodes.map(n=>shell.surfaceNodes[n]);
  const lo=Math.max(lower,Math.min(...vertices.map(p=>p.z))-reaction.z);
  const hi=Math.min(upper,Math.max(...vertices.map(p=>p.z))-reaction.z);
  if(hi<=lo)return;
  const a=Math.min(...vertices.map(p=>p.y)),b=Math.max(...vertices.map(p=>p.y));
  const value=plottedShellStress(shell,el,i),color=value==null?'#aeb7be':colors[colorIndex(value,limit)];
  if(value!=null)returnPeak=Math.max(returnPeak??0,value);
  global.push('<path d="'+outlinePath([[a,lo],[b,lo],[b,hi],[a,hi]].map(([y,z])=>project(y,z)))+'" fill="'+color+'" stroke="'+color+'" stroke-width=".15"/>');
 });
 return '<div data-notch-local><div class="form-grid">'+
  map('Retour de la coque globale · von Mises',global.join(''),limit,fold)+
  map('Entaille sous la réaction de douille · von Mises',localMap('equivalent',limit),limit,fold)+'</div>'+
  '<p>Même rive, même hauteur et même échelle de couleurs. Le trait « Pli » situe la jonction avec la face principale. Dans la coque globale, le contour de l’entaille est un repère et le gris indique la zone exclue près de l’axe.</p>'+
  '<p>Maximum affiché sur cette portion du retour · '+(returnPeak==null?'zone exclue':fmt.format(returnPeak)+' MPa')+'. Le bleu couvre la plage de 0 à '+fmt.format(limit/colors.length)+' MPa.</p>'+
  '<p>La coque inclut la flexion. Le calcul local représente le retour découpé en contraintes planes sous la réaction de la douille, avec le pli et les extrémités maintenus. Un faible niveau sur cette carte locale ne valide pas la flexion au pli.</p>'+
  (shell.stressPeak?'<p>Pic de la coque entière · '+fmt.format(shell.sigma)+' MPa · '+({face:'face principale',left:'retour gauche',right:'retour droit',top:'retour haut',bottom:'retour bas'}[shell.stressPeak.name]??'tôle')+' · X '+fmt.format(shell.stressPeak.x)+', Y '+fmt.format(shell.stressPeak.y)+', Z '+fmt.format(shell.stressPeak.z)+' mm.</p>':'')+
  '<p>Traction principale maximale '+fmt.format(maximum)+' MPa · von Mises local maximal '+fmt.format(equivalent)+' MPa.</p>'+
  (compact?'':'<details><summary>Traction principale σ₁ dans l’entaille</summary>'+map('Traction principale positive σ₁',localMap('tension',maximum),maximum,fold)+
   '<p>Pas cible '+fmt.format(local.step)+' mm près de l’entaille · '+local.cells.length+' triangles. La charge est répartie sur le siège arrondi.</p></details>')+'</div>';
}

export function cassetteAxleDetail(wind,thickness,notchHeight,retention,nearby,stressMap,compact=false,forces={vertical:0,axial:0,resultant:Math.abs(wind)}){
 const stress=Math.abs(wind)*1000/(12*thickness);
 const scale=4.8,start=[160,94],edge=start[0]+(bayonet.radius+retention)*scale;
 const cut=notchOutline(0,0,notchHeight,retention).reverse().map(([y,z])=>[Math.min(edge,start[0]+y*scale),start[1]-z*scale]);
 const base=cut.at(-1)[1];
 const length=Math.hypot(wind,forces.vertical);
 const dy=length?wind/length:0,dz=length?-forces.vertical/length:0;
 const end=[start[0]+dy*54,start[1]+dz*54];
 const shape='M'+edge+' 46L'+cut.map(p=>p.join(',')).join('L')+'v18H77V46Z';
 const arrow=length?path([start,end],'#af2743','stroke-width="3"')+
  polygon([end,[end[0]-dy*9-dz*4,end[1]-dz*9+dy*4],[end[0]-dy*9+dz*4,end[1]-dz*9-dy*4]],'#af2743'):'';
 const drawing='<svg viewBox="68 25 '+(Math.max(edge,224)-68+22)+' '+(Math.max(base,155)+30-25)+'" role="img" aria-label="Effort transmis à la douille dans le plan Y–Z" style="display:block;width:100%;max-width:20rem;max-height:17rem">'+
  '<path d="'+shape+'" fill="#d9e8ee" stroke="#294d62" stroke-width="2"/>'+
  '<circle cx="'+start[0]+'" cy="'+start[1]+'" r="28.8" fill="#fff2cb" stroke="#8d6216" stroke-width="2"/>'+arrow+'</svg>';
 const values='<p><strong>Résultante · '+fmt.format(forces.resultant)+' kN</strong><br>Y · '+fmt.format(wind)+' kN · Z · '+fmt.format(forces.vertical)+' kN'+
  (forces.axial?' · X · '+fmt.format(forces.axial)+' kN':'')+'<br>Ø 12 mm · Pression transversale moyenne · '+fmt.format(stress)+' MPa</p>';
 if(compact)return drawing+stressMap+values;
 return '<figure style="margin:.7rem 0">'+
  '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:.4rem;align-items:start"><div><strong>Schéma de principe</strong>'+drawing+'</div>'+(stressMap??'')+'</div>'+values+
  (nearby?.length?'<div class="report-table"><table><thead><tr><th>Distance à l’axe (mm)</th><th>Contrainte équivalente dans le pli (MPa)</th></tr></thead><tbody>'+
   nearby.map(point=>'<tr><td>'+fmt.format(point.distance)+'</td><td>'+fmt.format(point.equivalent)+'</td></tr>').join('')+'</tbody></table></div>':'')+
  '<p>Estimation sur la surface projetée Ø 12 × épaisseur, sous l’effort transversal seul. La flèche indique le sens de l’effort. La pression locale au rayon, dans la retenue ou sur les épaulements peut différer, et le poids propre par axe dépend des appuis réellement porteurs.</p></figure>';
}

export function cassetteAnchorMarkup(result,geometry,interactive=false){
 if(geometry.count>60)return '<p>La vue des axes est limitée à 60 fixations par rive.</p>';
 const shell=result.shell;
 const rows=shell.reactions.map((r,i)=>{
  const nearby=shell.shellFields.filter(field=>field.name===r.side).map(field=>({
   distance:Math.hypot(field.y-r.y,field.z-r.z),equivalent:field.equivalent
  })).filter(point=>point.distance>=shell.excludeRadius).sort((a,b)=>a.distance-b.distance).slice(0,4);
  const wind=r.force/1000,vertical=r.fz/1000,axial=r.fx/1000;
  return {reaction:r,y:r.z,wind,vertical,axial,resultant:Math.hypot(axial,wind,vertical),side:r.side,nearby,index:shell.reactions.slice(0,i+1).filter(item=>item.side===r.side).length};
 });
 const heading='<h3>Réactions dans les douilles · axes Ø 12 mm</h3>';
 if(!rows.length)return heading+'<p>Renseigne une implantation valide des axes extrêmes dans Géométrie.</p>';
 if(!(geometry.retention>0)||geometry.sideFolds.some(fold=>fold<bayonet.opening+geometry.retention||!Number.isFinite(fold)))
  return heading+'<p>Vérifie que les deux plis latéraux peuvent recevoir les entailles avant d’évaluer les efforts aux axes.</p>';
 const detail=row=>cassetteAxleDetail(row.wind,geometry.thickness,geometry.seatHeight,geometry.retention,row.nearby,localStressMap(result,row.reaction,geometry),false,row);
 const levels=new Map();
 for(const row of rows){
  if(!levels.has(row.y))levels.set(row.y,{});
  levels.get(row.y)[row.side]=row;
 }
 const notchTable='<h4>Détails des entailles</h4><div class="report-table"><table style="width:100%;table-layout:fixed"><thead><tr><th>Rive gauche</th><th>Rive droite</th></tr></thead><tbody>'+
  [...levels].sort(([a],[b])=>b-a).map(([height,pair])=>'<tr>'+['left','right'].map(side=>{
   const row=pair[side];
   return '<td style="vertical-align:top">'+(row?'<strong>Axe '+row.index+' · '+fmt.format(height)+' mm</strong>'+detail(row):'—')+'</td>';
  }).join('')+'</tr>').join('')+'</tbody></table></div>';
 const green='#17643a';
 const span=Math.max(220,geometry.count*24),top=36,bottom=top+span;
 const contour=polygon([[125,top],[355,top+20],[355,bottom+20],[125,bottom]],'#dbe9ef')+
  path([[125,top],[355,top+20],[355,bottom+20],[125,bottom],[125,top]],'#34546a','stroke-width="2"');
 const max=Math.max(...rows.flatMap(row=>[Math.abs(row.wind),Math.abs(row.vertical)]));
 const reactionArrow=(x,y,dx,dy)=>{
  const length=Math.hypot(dx,dy);
  if(length<1)return '';
  const ux=dx/length,uy=dy/length;
  return path([[x-dx,y-dy],[x,y]],green,'stroke-width="2.3"')+
   polygon([[x,y],[x-7*ux+3*uy,y-7*uy-3*ux],[x-7*ux-3*uy,y-7*uy+3*ux]],green);
 };
 const arrowSize=value=>max&&Math.abs(value)>=.0005?Math.sign(value)*(10+Math.abs(value)/max*27):0;
 const arrows=['left','right'].map(edge=>{
  const right=edge==='right',x=right?355:125,base=bottom+(right?20:0);
  const byHeight=rows.filter(row=>row.side===edge).sort((a,b)=>b.y-a.y);
  let previous=top-18;
  return byHeight.map(({y,wind,vertical,index},i)=>{
   const z=base-y/geometry.height*span;
   const labelY=Math.max(previous+18,Math.min(z,base+15-(byHeight.length-1-i)*18));
   previous=labelY;
   const diagonal=arrowSize(wind),rise=arrowSize(vertical);
   const labelX=right?419:65;
   return path([[right?labelX-7:labelX+7,labelY],[x,z]],'#719786','stroke-width=".8"')+
    reactionArrow(x,z,-diagonal,diagonal*.75)+reactionArrow(x,z,0,-rise)+
    '<circle cx="'+x+'" cy="'+z+'" r="2.5" fill="#fff" stroke="'+green+'"><title>Axe '+index+'</title></circle>'+
    '<text x="'+labelX+'" y="'+(labelY+4)+'" fill="'+green+'" text-anchor="'+(right?'start':'end')+'" font-weight="600">'+
    'Y '+fmt.format(wind)+(Math.abs(vertical)>=.0005?' · Z '+fmt.format(vertical):'')+'</text>';
  }).join('');
 }).join('');
 return heading+'<svg viewBox="-55 0 620 '+(bottom+59)+'" role="img" aria-label="Réactions dans les douilles en kN" style="display:block;width:100%;max-width:38rem;background:#f2f5f7;font:12px system-ui">'+
  contour+arrows+'<text x="22" y="23" fill="'+green+'">kN</text><text x="125" y="'+(bottom+49)+'" text-anchor="middle">Rive gauche</text><text x="355" y="'+(bottom+49)+'" text-anchor="middle">Rive droite</text></svg>'+
  '<p>Les flèches vertes convergent vers les axes. Y est l’effort transversal et Z l’effort vertical pour la combinaison de vent et de poids propre du cas. Les valeurs indiquent les efforts transmis par la tôle aux douilles.</p>'+
  '<div class="report-table"><table><thead><tr><th>Rive / axe</th><th>Niveau (mm)</th><th>Zone en appui</th><th>Effort transversal par axe (kN)</th><th>Effort vertical par axe (kN)</th><th>Résultante (kN)</th><th>Pression transversale moyenne indicative (MPa)</th></tr></thead><tbody>'+
  rows.map((r,i)=>'<tr><th scope="row">'+(r.side==='left'?'Gauche':'Droite')+' · '+r.index+'</th><td>'+fmt.format(r.y)+'</td><td>'+bearingSide(shell,r.reaction)+'</td><td>'+fmt.format(r.wind)+'</td><td>'+fmt.format(r.vertical)+'</td><td>'+fmt.format(r.resultant)+
   '</td><td>'+fmt.format(Math.abs(r.wind)*1000/(12*geometry.thickness))+'</td></tr>').join('')+
  '</tbody></table></div>'+
  notchTable+
  '<p>Effort vertical de la tôle sur l’ensemble des appuis : '+(result.verticalLoad==null?'non repris dans ce cas':fmt.format(result.verticalLoad)+' kN')+
  '. La composante Z par axe figure dans le tableau de ce cas. Les résistances de la douille, de l’axe et de la retenue restent à vérifier.</p>';
}
