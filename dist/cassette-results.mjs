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

function peakMarker(x,y,value,label){
 const text=label+' · '+fmt.format(value);
 const width=12+text.length*6.55;
 return '<g data-shell-peak transform="translate('+x+' '+y+')"><title>'+text+'</title><g data-shell-peak-label>'+
  '<path d="M0 0L15 -22H25" fill="none" stroke="white" stroke-width="4"/><path d="M0 0L15 -22H25" fill="none" stroke="#193342" stroke-width="1.5"/>'+
  '<circle r="5" fill="#193342" stroke="white" stroke-width="2"/>'+
  '<rect x="22" y="-31" width="'+width+'" height="18" rx="4" fill="white" stroke="#193342"/>'+
  '<text x="27" y="-18" fill="#193342" font-weight="650">'+text+'</text></g></g>';
}

function fieldFigure(result,kind,{rotation=-27,tilt=15,amplification=1,component='total',showLoads=false}={}){
 const shell=result.shell,displacement=kind==='displacement';
 const a=rotation*Math.PI/180,b=tilt*Math.PI/180;
 const scale=result.plainShell?270/shell.extent:Math.min(270/shell.height,320/shell.width);
 const project=node=>{
  const factor=displacement?amplification:0;
  const x=node.x-shell.width/2+factor*node.ux,y=node.y+factor*node.w,z=node.z-shell.height/2+factor*node.uz;
  const depth=x*Math.sin(a)+y*Math.cos(a);
  return [190+scale*(x*Math.cos(a)-y*Math.sin(a)),172-scale*(z*Math.cos(b)-depth*Math.sin(b)),depth*Math.cos(b)+z*Math.sin(b)];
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
 const masks=(result.plainShell?[]:['left','right']).map(side=>{
  const x=side==='left'?0:shell.width;
  const cutouts=shell.reactions.filter(r=>r.side===side).map(r=>outlinePath(notchOutline(r.y,r.z,result.notchHeight,result.retention)
   .map(([y,z])=>project({x,y,z,ux:0,w:0,uz:0})))).join('');
  return '<clipPath id="'+id+'-'+side+'"><path clip-rule="evenodd" d="M-100000,-100000H100000V100000H-100000Z'+cutouts+'"/></clipPath>';
 }).join('');
 const patches=shell.surfaceElements.map((element,i)=>{
  const field=shell.shellFields[i],vertices=element.nodes.map(id=>points[id]);
  const value=signed?field.components[componentIndex]:Math.abs(displacement?(field.displacement??field.w):field.equivalent);
  const near=!result.plainShell&&!displacement&&shell.reactions.some(r=>Math.hypot(field.x-(r.side==='left'?0:shell.width),field.y-r.y,field.z-r.z)<shell.excludeRadius);
  if(!displacement&&!near&&Number.isFinite(value)&&(!critical||value>critical.value)){
   critical={point:[0,1].map(k=>vertices.reduce((sum,p)=>sum+p[k]/vertices.length,0)),value};
  }
  const ratio=peak?(signed?(value/peak+1)/2:value/peak):(signed ? .5 : 0);
  const index=Math.max(0,Math.min(palette.length-1,Math.floor(ratio*palette.length)));
  const clip=element.name==='left'||element.name==='right'?' clip-path="url(#'+id+'-'+element.name+')"':'';
  return {depth:vertices.reduce((sum,p)=>sum+p[2],0),markup:polygon(vertices.map(p=>p.slice(0,2).map(value=>value.toFixed(3))),near?'#aeb7be':palette[index]).replace('stroke-width=".6"','stroke-width=".12"'+clip)};
 });
 const height=192/palette.length;
 const legend=palette.map((_,i)=>'<rect x="392" y="'+(64+height*i)+'" width="18" height="'+height+'" fill="'+palette[palette.length-1-i]+'"/>').join('');
 const ticks=Array.from({length:5},(_,i)=>'<text x="417" y="'+(68+48*i)+'">'+fmt.format(peak*(1-i/(signed?2:4)))+'</text>').join('');
 const triad=result.plainShell?'<g aria-label="Repère global X Y Z">'+
  [[Math.cos(a),Math.sin(a)*Math.sin(b),'X','#bc283d'],[-Math.sin(a),Math.cos(a)*Math.sin(b),'Y','#248451'],[0,-Math.cos(b),'Z','#185d9b']].map(([x,y,label,color])=>{
   const px=42+x*27,py=297+y*27;
   return '<path d="M42 297L'+px+' '+py+'" stroke="'+color+'" stroke-width="2"/><circle cx="'+px+'" cy="'+py+'" r="2" fill="'+color+'"/>'+
    '<text x="'+(px+x*9+2)+'" y="'+(py+y*9-4)+'" fill="'+color+'" font-weight="650">'+label+'</text>';
  }).join('')+'<circle cx="42" cy="297" r="2" fill="#173942"/></g>':'';
 const supports=shell.reactions.map((r,i)=>{
  const [x,y]=points[r.node];
  return '<circle data-shell-axis="'+i+'" cx="'+x+'" cy="'+y+'" r="'+(result.plainShell?2.2:.38)+'" fill="#fff" stroke="#193f55" stroke-width=".12"><title>Axe à '+fmt.format(r.z)+' mm</title></circle>';
 }).join('');
 const foldEdges=(result.plainShell?[]:[
  [node=>node.x===0,'z'],[node=>node.x===shell.width,'z'],
  [node=>node.z===0,'x'],[node=>node.z===shell.height,'x']
 ]).map(([edge,axis])=>{
  const line=shell.surfaceNodes.map((node,i)=>({node,i})).filter(({node})=>node.y===0&&edge(node)).sort((a,b)=>a.node[axis]-b.node[axis]);
  const screen=line.map(({i})=>points[i].slice(0,2));
  return path(screen,'#183647','stroke-width="2.2" vector-effect="non-scaling-stroke"')+
   path(screen,'#fff','stroke-width=".75" vector-effect="non-scaling-stroke" stroke-dasharray="4 3"');
 }).join('');
 const ribLayout=result.reinforcementLayout;
 const ribs=ribLayout?ribLayout.levels.map((level,i)=>{
  const at=(x,[z,y])=>project({x,y:y+(result.adhesiveThickness||0),z:level+z,ux:0,w:0,uz:0}).slice(0,2);
  const profile=ribLayout.boundary;
  const sides=[0,shell.width].map(x=>'<path d="'+outlinePath(profile.map(point=>at(x,point)))+
   '" fill="#9d4a97" fill-opacity=".22" stroke="#782774" stroke-width="1.4" vector-effect="non-scaling-stroke"/>').join('');
  const outer=[
   profile.reduce((a,b)=>a[0]<b[0]?a:b),
   profile.reduce((a,b)=>a[0]>b[0]?a:b),
   profile.reduce((a,b)=>a[1]>b[1]?a:b)
  ];
  return '<g data-result-rib="'+(i+1)+'"><title>Renfort '+(i+1)+' · Axe à '+fmt.format(level)+' mm</title>'+sides+
   outer.map(point=>path([at(0,point),at(shell.width,point)],'#782774','stroke-width="1.5" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"')).join('')+'</g>';
 }).join(''):'';
 if(!displacement&&shell.stressPeak){
  const sample=shell.stressPeak;
  critical={point:project({...sample,ux:0,w:0,uz:0}),value:sample.equivalent};
 }
 const pin=critical?peakMarker(critical.point[0],critical.point[1],critical.value,displacement?'Pic '+(signed?component+' ':'')+'(mm)':'Pic (MPa)'):'';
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
  '<defs>'+masks+'</defs><g data-shell-model>'+patches.sort((a,b)=>b.depth-a.depth).map(p=>p.markup).join('')+foldEdges+ribs+supports+arrows+pin+'</g>'+triad+'<g data-shell-legend><rect x="383" y="49" width="115" height="218" fill="#f2f5f7" fill-opacity=".94"/>'+legend+ticks+'</g>');
}

export function bindCassetteField(panel,result){
 const viewport=panel.querySelector('[data-shell-plot]');
 const loads=panel.querySelector('[data-shell-loads]');
 const component=panel.querySelector('[data-shell-component]');
 const controls=Object.fromEntries([...panel.querySelectorAll('[data-shell-camera]')].map(input=>[input.dataset.shellCamera,input]));
 let panX=0,panY=0,zoom=1,drag,frame,project=false,focusAxis=null;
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
   if(focusAxis!==null){
    const pin=viewport.querySelector('[data-shell-axis="'+focusAxis+'"]');
    panX=190-zoom*Number(pin.getAttribute('cx'));
    panY=172-zoom*Number(pin.getAttribute('cy'));
    focusAxis=null;
   }
   viewport.querySelector('[data-shell-model]').setAttribute('transform','translate('+panX+' '+panY+') scale('+zoom+')');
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
  controls.rotation.value=reaction.side==='left'?135:-135;
  controls.tilt.value=0;
  controls.zoom.value=2500;
  zoom=25;
  focusAxis=index;
  paint(true);
 };
 panel.querySelector('[data-shell-reset]').onclick=()=>{
  for(const input of Object.values(controls))input.value=input.defaultValue;
  panX=0;panY=0;zoom=1;
  panel.querySelector('[data-shell-focus]').value='';
  paint(true);
 };
}

export function cassetteFieldMarkup(result,{interactive,reinforcementCount,kind}){
 const slider=(key,label,min,max,value)=>'<label>'+label+' <input type="range" data-shell-camera="'+key+'" min="'+min+'" max="'+max+'" value="'+value+'"> <output>'+value+'</output></label>';
 const panel=(kind,title)=>'<figure data-shell-field="'+kind+'" style="margin:.6rem 0"><figcaption><strong>'+title+'</strong></figcaption>'+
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
  (result.plainShell?'<p>Repère global. X va de gauche à droite dans la coupe, Y suit la profondeur depuis le premier bord et Z pointe vers le haut. Les points blancs repèrent les fixations.</p>':'<p>Coque élastique linéaire. Les découpes sont représentées à partir des cotes saisies. Les traits contrastés repèrent les plis. Les points blancs repèrent les axes.'+
  (kind==='stress'?' La zone grise du modèle global est traitée séparément dans le détail de l’entaille.':'')+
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
 const bins=colors.map(()=>[]);
 for(const cell of local.cells){
  const index=maximum?Math.min(colors.length-1,Math.floor(Math.max(0,cell.tension)/maximum*colors.length)):0;
  bins[index].push(outlinePath(cell.points.map(([y,z])=>project(y,z))));
 }
 const patches=bins.map((commands,i)=>'<path d="'+commands.join('')+'" fill="'+colors[i]+'" stroke="'+colors[i]+'" stroke-width=".15"/>').join('');
 const [x,y]=project(reaction.y,0);
 const cut=outlinePath(notchOutline(reaction.y,0,seatHeight,retention).map(([y,z])=>project(y,z)));
 const legend=colors.map((color,i)=>'<rect x="184" y="'+(42+(colors.length-1-i)*16)+'" width="13" height="16" fill="'+color+'"/>').join('');
 const ticks=Array.from({length:5},(_,i)=>'<text x="203" y="'+(46+32*i)+'">'+fmt.format(maximum*(1-i/4))+'</text>').join('');
 return '<div data-notch-local><strong>Traction principale σ₁ dans l’entaille</strong>'+
  '<svg viewBox="0 0 285 214" role="img" aria-label="Carte locale de traction autour de l’entaille en MPa" style="display:block;width:100%;max-width:30rem;background:#f2f5f7;font:11px system-ui">'+
  patches+'<path d="'+cut+'" fill="none" stroke="#233e50" stroke-width=".55"/>'+
  '<circle cx="'+x+'" cy="'+y+'" r="2.2" fill="white" stroke="#294d62"><title>Axe Ø 12 mm</title></circle>'+
  '<text x="184" y="29">MPa</text>'+legend+ticks+'</svg>'+
  '<p>Traction max. : '+fmt.format(maximum)+' MPa · Von Mises max. : '+fmt.format(equivalent)+' MPa</p>'+
  (compact?'':'<p>Modèle local élastique en contraintes planes, '+fmt.format(local.step)+' mm de pas cible près de l’entaille ('+local.cells.length+' triangles). Effort de la douille réparti sur le siège arrondi. La ligne de pli et les extrémités du sous-modèle sont maintenues. Le frottement, le jeu et le contact réel restent à justifier.</p>')+'</div>';
}

export function cassetteAxleDetail(wind,thickness,notchHeight,retention,nearby,stressMap,compact=false){
 const stress=Math.abs(wind)*1000/(12*thickness);
 const scale=4.8,start=[160,94],edge=start[0]+(bayonet.radius+retention)*scale;
 const cut=notchOutline(0,0,notchHeight,retention).reverse().map(([y,z])=>[Math.min(edge,start[0]+y*scale),start[1]-z*scale]);
 const base=cut.at(-1)[1];
 const direction=Math.sign(wind),end=[start[0]+direction*67,start[1]];
 const shape='M'+edge+' 46L'+cut.map(p=>p.join(',')).join('L')+'v18H77V46Z';
 const arrow=direction?path([start,end],'#af2743','stroke-width="3"')+
  polygon([end,[end[0]-direction*9,end[1]-4],[end[0]-direction*9,end[1]+4]],'#af2743'):'';
 if(compact)return '<svg viewBox="68 38 '+(edge-68+22)+' '+(base+30-38)+'" role="img" aria-label="Schéma de l’entaille et de son axe">'+
  '<path d="'+shape+'" fill="#d9e8ee" stroke="#294d62" stroke-width="2"/>'+
  '<circle cx="'+start[0]+'" cy="'+start[1]+'" r="28.8" fill="#fff2cb" stroke="#8d6216" stroke-width="2"/>'+arrow+'</svg>'+
  '<p>Axe Ø 12 mm · '+fmt.format(wind)+' kN<br>Pression moyenne · '+fmt.format(stress)+' MPa</p>'+stressMap;
 return '<figure style="margin:.7rem 0"><figcaption><strong>Détail de l’entaille sélectionnée</strong></figcaption>'+
  '<div class="form-grid"><div><strong>Schéma de principe</strong><svg viewBox="30 20 '+Math.max(400,edge+85)+' '+(base+25)+'" role="img" aria-label="Entaille et effort transversal à l’axe" style="width:100%;max-width:32rem;font:13px system-ui">'+
  '<path d="'+shape+'" fill="#d9e8ee" stroke="#294d62" stroke-width="2"/>'+
  '<circle cx="'+start[0]+'" cy="'+start[1]+'" r="28.8" fill="#fff2cb" stroke="#8d6216" stroke-width="2"/>'+arrow+
  '<text x="238" y="61">Ø 12 mm</text><text x="238" y="83">Effort : '+fmt.format(wind)+' kN</text>'+
  '<text x="238" y="109">Pression moyenne : '+fmt.format(stress)+' MPa</text></svg></div>'+(stressMap??'')+'</div>'+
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
  return {reaction:r,y:r.z,wind:r.force/1000,vertical:r.fz/1000,side:r.side,nearby,index:shell.reactions.slice(0,i+1).filter(item=>item.side===r.side).length};
 });
 const heading='<h3>Réactions dans les douilles · axes Ø 12 mm</h3>';
 if(!rows.length)return heading+'<p>Renseigne une implantation valide des axes extrêmes dans Géométrie.</p>';
 if(!(geometry.retention>0)||geometry.sideFolds.some(fold=>fold<bayonet.opening+geometry.retention||!Number.isFinite(fold)))
  return heading+'<p>Vérifie que les deux plis latéraux peuvent recevoir les entailles avant d’évaluer les efforts aux axes.</p>';
 const detail=row=>cassetteAxleDetail(row.wind,geometry.thickness,geometry.seatHeight,geometry.retention,row.nearby,localStressMap(result,row.reaction,geometry));
 const effort=row=>Math.hypot(row.reaction.fx,row.reaction.force,row.reaction.fz);
 const ranked=interactive?[...rows].sort((a,b)=>effort(b)-effort(a)):[];
 if(interactive)geometry.details=index=>ranked[index]?detail(ranked[index]):'';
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
  '<p>Les flèches vertes convergent vers les axes. Y est l’effort transversal et Z l’effort vertical induit par la pression ou la succion. Les valeurs indiquent les efforts transmis par la tôle aux douilles.</p>'+
  '<div class="report-table"><table><thead><tr><th>Rive / axe</th><th>Niveau (mm)</th><th>Effort transversal par axe (kN)</th><th>Effort vertical dû à la pression (kN)</th><th>Pression moyenne indicative (MPa)</th></tr></thead><tbody>'+
  rows.map((r,i)=>'<tr><th scope="row">'+(r.side==='left'?'Gauche':'Droite')+' · '+r.index+'</th><td>'+fmt.format(r.y)+'</td><td>'+fmt.format(r.wind)+'</td><td>'+fmt.format(r.vertical)+
   '</td><td>'+fmt.format(Math.abs(r.wind)*1000/(12*geometry.thickness))+'</td></tr>').join('')+
  '</tbody></table></div>'+
  (interactive?'<label class="field">Entaille à examiner<select data-cassette-axle>'+
   ranked.map((row,i)=>'<option value="'+i+'">'+(i===0?'La plus sollicitée · ':'')+(row.side==='left'?'Gauche':'Droite')+
    ' · Axe '+row.index+' · '+fmt.format(row.y)+' mm · '+fmt.format(effort(row))+' kN</option>').join('')+
   '</select></label><p>Classement par effort résultant transmis à la douille sous la pression du cas ELU.</p><div data-cassette-axle-detail>'+detail(ranked[0])+'</div>':
   '<h4>Détails des entailles</h4><div class="cassette-notch-grid">'+rows.map(row=>'<article class="cassette-notch-card"><h5>'+
    (row.side==='left'?'Gauche':'Droite')+' · Axe '+row.index+'</h5>'+
    cassetteAxleDetail(row.wind,geometry.thickness,geometry.seatHeight,geometry.retention,null,localStressMap(result,row.reaction,geometry,true),true)+'</article>').join('')+
   '</div><p>Les couleurs indiquent la traction principale du modèle local, sur l’échelle propre à chaque entaille. Le modèle élastique plan répartit l’effort sur le siège arrondi et maintient la ligne de pli et les extrémités du sous-modèle. La pression moyenne est estimée sur la surface projetée Ø 12 × épaisseur.</p>')+
  '<p>Effort vertical de la tôle sur l’ensemble des appuis : '+(result.verticalLoad==null?'non repris dans ce cas':fmt.format(result.verticalLoad)+' kN')+
  '. Sa répartition par axe dépend des fixations réellement porteuses. Les résistances de la douille, de l’axe et de la retenue restent à vérifier.</p>';
}
