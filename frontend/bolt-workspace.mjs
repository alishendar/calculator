import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup,studyNoteTitle} from './personal-notes.mjs';
import {bindCalculationVersions} from './calculation-versions.mjs';
import {etaPresets,etaSuggestions,etaReferenceTables} from './eta-fasteners.mjs?v=diametres-eta';
import {reportLoad} from './report-opening.mjs';
import {prepareCoverImage} from './project-cover.mjs';
import {windTable,combinationGrid,newLoadCase} from './charge-tables.mjs?v=elu-els';
import {factorFor,validModes} from './sia260-factors.mjs';
import {plausibilityMarkup,savePlausibility,validationFor,fingerprint,calculationDependencies,changedProjectActions} from './plausibility.mjs';
import {esc,fmt,table,printReport,reportButtons} from './facade-report.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';
import {materialFromAssembly,mountMaterialCompatibility} from './material-compatibility.mjs?v=diagnostic';
import {slotMotionMarkup} from './bolt-slot-motion.mjs';

const areas={3:5.03,'3.5':6.78,4:8.78,5:14.2,6:20.1,7:28.9,8:36.6,10:58,12:84.3,14:115,16:157,18:192,20:245,22:303,24:353,27:459,30:561};
const grades={'4.6':400,'5.6':500,'8.8':800,'10.9':1000,'A2-50':500,'A2-70':700,'A2-80':800,'A4-50':500,'A4-70':700,'A4-80':800};
const diameters=Object.keys(areas).filter(d=>d!=='7').sort((a,b)=>Number(a)-Number(b));
const stainless=grade=>grade.startsWith('A');
const sampleCase={name:'ELU 1',vx:12,vy:0,n:0,x:80,y:110,m:0,t:0};
const noLoad={x:75,y:75,vx:0,vy:0,n:0,m:0,t:0};
const dimensions=[['width','Largeur X (mm)'],['height','Longueur Y (mm)'],['originX','Bord gauche X (mm)'],['originY','Bord bas Y (mm)']];
const etaSources={
 'assemblages-rives':['GESIPA · ETA-13/0255 · 22.07.2022','https://www.dibt.de/pdf_storage/2022/ETA-13%210255%288.06.02-495%2116%29e.pdf'],
 'vis-tole':['EJOT · ETA-10/0200 · 23.03.2018','https://www.dibt.de/pdf_storage/2018/ETA-10%210200%288.06.02-23%2115%29e.pdf']
};
const etaGrades={
 Acier:['S235','S275','S355','S280GD','S320GD','S350GD','S450GD','HX300LAD','HX340LAD','HX380LAD','HX420LAD','HX460LAD'],
 Inox:['1.4301','1.4404','1.4541'],
 Aluminium:['EN AW-3003','EN AW-3105','EN AW-5005','EN AW-5052','EN AW-5754','EN AW-6060','EN AW-6063','EN AW-6082','Rm ≥ 165 MPa','Rm ≥ 215 MPa']
};
const variants={
 'assemblages-rives':{title:'Assemblages rivés',singular:'Rivet',plural:'rivets'},
 'vis-tole':{title:'Vis autoforeuses et vis à tôle',singular:'Vis',plural:'vis'}
};
export function plateGeometry(data,i){
 const p=data.plates?.[i]??{};
 return {width:p.width??data.width,height:p.height??data.height,originX:p.originX??0,originY:p.originY??0};
}
const localPoints=(points,p)=>points.map(([x,y])=>[x-p.originX,y-p.originY]);
const oblong=(data,plate,i)=>{
 if(data.plateHoles)return data.plateHoles[plate]?.[i]??null;
 const type=data.holeTypes?.[i];
 return plate===1&&(type==='x'||type==='y')?{angle:type==='x'?0:90,length:data.slotLengths?.[i]}:null;
};
const angleRadians=angle=>(((angle%180)+180)%180)*Math.PI/180;
const boreOf=data=>Number(data.hole)>0?Number(data.hole):Number(data.diameter);
const plateBounds=(data,points,diameter)=>{
 const width=boreOf(data);
 for(let i=0;i<Number(data.stack??2);i++){
  const p=plateGeometry(data,i);
  if(![p.width,p.height].every(v=>Number.isFinite(v)&&v>0)||![p.originX,p.originY].every(Number.isFinite))
   throw Error('Vérifie les dimensions et la position de la plaque '+(i+1)+'.');
  for(const [j,[x,y]] of localPoints(points,p).entries()){
   const slot=oblong(data,i,j);
   if(slot&&(!(width>=diameter)||!Number.isFinite(slot.length)||slot.length<width||!Number.isFinite(slot.angle)))
    throw Error('Plaque '+(i+1)+' · fixation '+(j+1)+' : vérifie le diamètre du trou, l’angle et la longueur totale de l’oblong.');
   const radius=(slot?slot.length-width:0)/2, a=angleRadians(slot?.angle??0);
   const dx=width/2+radius*Math.abs(Math.cos(a)),dy=width/2+radius*Math.abs(Math.sin(a));
   if(!(x>dx&&x<p.width-dx&&y>dy&&y<p.height-dy))
    throw Error('La fixation '+(j+1)+' ou son perçage touche ou dépasse le bord de la plaque '+(i+1)+'.');
  }
 }
};
const loads=[['x','Application X (mm)'],['y','Application Y (mm)'],['vx','Vx · dans le plan (kN)'],['vy','Vy · dans le plan (kN)'],['n','N · traction hors plan (kN)'],['m','Mz additionnel (kN·m)'],['t','Traction additionnelle par vis (kN)']];
const assumptions='<p>Assemblage acier–acier, vis non précontraintes à tête non fraisée, un plan pour deux tôles ou deux plans à partage égal pour un sandwich symétrique. Répartition élastique du cisaillement dans le plan, avec vis de même raideur. Vx et Vy agissent dans le plan de la platine. N agit hors plan et se répartit uniformément entre les vis. Résistances selon EN 1993-1-8:2005 pour l’acier carbone. Pour l’inox ISO 3506-1, calcul avec α = 0,5 sur filet et 0,6 sur tige selon EN 1993-1-4 (approche 2006). Vérifie le domaine d’application et la fiche du produit, en particulier pour les petits diamètres. Vérifier séparément le poinçonnement, l’effet de levier et les autres chemins de rupture.</p>';

const hasSlots=d=>d.plateHoles?d.plateHoles.some(plate=>plate.some(Boolean)):Boolean(d.holeTypes?.some(type=>type==='x'||type==='y'));
const slotAssumption='Avant contact en bout, un oblong transmet le cisaillement perpendiculairement à sa lumière. Les frottements, le contact et la résistance locale des plaques et des lumières restent à justifier.';

function directionalShear(arms,data,fx,fy,moment){
 const radius=Math.max(1,...arms.map(([x,y])=>Math.hypot(x,y)));
 const unit=angle=>[-Math.sin(angleRadians(angle)),Math.cos(angleRadians(angle))];
 const parallel=(a,b)=>Math.abs(a[0]*b[1]-a[1]*b[0])<1e-9;
 const allowed=(i,first,second)=>{
  const a=oblong(data,first,i),b=oblong(data,second,i);
  if(a&&b&&!parallel(unit(a.angle),unit(b.angle)))return [];
  return a||b?[unit((a??b).angle)]:[[1,0],[0,1]];
 };
 const vectors=arms.map((_,i)=>{
  const first=allowed(i,0,1);
  if(data.stack==='3'){
   const second=allowed(i,1,2);
   if(first.length!==second.length||(first.length===1&&!parallel(first[0],second[0])))
    throw Error('Les deux plans de cisaillement ont des directions d’appui différentes à la fixation '+(i+1)+'. Le partage égal des efforts ne s’applique pas.');
  }
  return first;
 });
 const components=vectors.flatMap((axes,i)=>axes.map(([dx,dy])=>{
  const [x,y]=arms[i];
  return {i,dx,dy,eq:[dx,dy,(x*dy-y*dx)/radius]};
 }));
 const directions=components.map(item=>item.eq);
 const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
 const basis=[];
 const result=directions.map(()=>0);
 const targets=[fx,fy,moment/radius];
 for(const [axis,target] of targets.entries()){
  const constraint=directions.map(v=>v[axis]);
  const residual=constraint.slice();
  for(const vector of basis){
   const projection=dot(residual,vector);
   vector.forEach((v,i)=>{residual[i]-=projection*v;});
  }
  const norm=Math.hypot(...residual),missing=target-dot(constraint,result);
  if(norm<1e-10){
   if(Math.abs(missing)>1e-9*Math.max(1,...targets.map(Math.abs))){
    throw Error('Les directions de passage des efforts ne permettent pas d’équilibrer ce cas de charge avant contact en bout de lumière.');
   }
   continue;
  }
  const vector=residual.map(v=>v/norm);
  vector.forEach((v,i)=>{result[i]+=v*missing/norm;});
  basis.push(vector);
 }
 const shear=arms.map(()=>[0,0]);
 components.forEach(({i,dx,dy},j)=>{shear[i][0]+=result[j]*dx;shear[i][1]+=result[j]*dy;});
 return shear;
}

function assemblyViews(data,points,fastener,{plan=true,perspective=true}={}){
 const plates=data.plates.slice(0,Number(data.stack)).map((plate,i)=>({...plate,...plateGeometry(data,i)}));
 const x0=Math.min(...plates.map(p=>p.originX)),y0=Math.min(...plates.map(p=>p.originY));
 const width=Math.max(...plates.map(p=>p.originX+p.width))-x0,height=Math.max(...plates.map(p=>p.originY+p.height))-y0;
 const scale=Math.min(400/(width+.52*height),190/height);
 if(!(Number.isFinite(scale)&&scale>0)||!points.length)return '';
 const bore=boreOf(data);
 const colors=['#9bbdd1','#dcad77','#a9c5a3'];
 const coords=points.map(([x,y],i)=>fastener+' '+(i+1)+' · X '+fmt(x,2)+' / Y '+fmt(y,2)+' mm');
 const text=(x,y,label,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="#233e4e" stroke="white" stroke-width="2.5" paint-order="stroke">'+esc(label)+'</text>';
 const path=(points,stroke='#527487')=>'<polyline points="'+points.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+stroke+'"/>';
 const corners=p=>[[p.originX,p.originY],[p.originX+p.width,p.originY],[p.originX+p.width,p.originY+p.height],[p.originX,p.originY+p.height]];
 const svg=(label,body,height=276)=>'<svg viewBox="0 0 560 '+height+'" role="img" aria-label="'+esc(label)+'" style="width:100%;height:auto;display:block;background:#f4f7f8;font:11px system-ui">'+body+'</svg>';
 const plans=plan?plates.map((p,plate)=>{
  const plot=(x,y)=>[116+(x-x0)*scale,230-(y-y0)*scale];
  const polygon=corners(p).map(pt=>plot(...pt));
  const [a,b,c,d]=polygon, top=d[1]-24,right=b[0]+27;
  const outline='<polygon points="'+polygon.map(pt=>pt.join(',')).join(' ')+'" fill="'+colors[plate]+'" fill-opacity=".55" stroke="#365d72"/>';
  const dimensions=path([d,[d[0],top],[c[0],top],c])+text((d[0]+c[0])/2,top-5,fmt(p.width,2)+' mm')+
   path([b,[right,b[1]],[right,c[1]],c])+text(right+7,(b[1]+c[1])/2,fmt(p.height,2)+' mm','start');
  const holes=points.map(([x,y],i)=>{
   const [a,b]=plot(x,y),slot=oblong(data,plate,i),d=bore*scale,l=(slot?.length??bore)*scale;
   return '<rect x="'+(a-l/2)+'" y="'+(b-d/2)+'" width="'+l+'" height="'+d+'" rx="'+d/2+'" fill="#fff" stroke="#8b2642" transform="rotate('+(-(slot?.angle??0))+' '+a+' '+b+')"><title>'+esc(coords[i])+'</title></rect>'+
    text(a+5,b-5,String(i+1),'start');
  }).join('');
  const label='Plaque '+(plate+1)+' · e '+(p.thickness>0?fmt(p.thickness,2)+' mm':'à renseigner');
  return '<figure style="margin:0 0 8px;break-inside:avoid">'+svg(label,text(16,19,label,'start')+outline+dimensions+holes)+'</figure>';
 }).join(''):'';
 const elevation=perspective?(()=>{
  const project=(x,y,z)=>[75+((x-x0)+.52*(y-y0))*scale,206+(.25*(x-x0)-.46*(y-y0))*scale-z];
  const shape=(points,fill)=>'<polygon points="'+points.map(pt=>pt.join(',')).join(' ')+'" fill="'+fill+'" fill-opacity=".64" stroke="#365d72"/>';
  const projected=plates.map((p,i)=>{
   const z=(plates.length-1-i)*36+18,depth=Math.min(21,Math.max(2,(p.thickness??1)*scale));
   const top=corners(p).map(pt=>project(...pt,z)),bottom=top.map(([x,y])=>[x,y+depth]);
   const label='P'+(i+1)+' · e '+(p.thickness>0?fmt(p.thickness,2)+' mm':'—');
   return shape([top[0],top[1],bottom[1],bottom[0]],colors[i])+shape([top[0],top[3],bottom[3],bottom[0]],colors[i])+
    shape(top,colors[i])+text(top[0][0]-5,top[0][1]+6,label,'end');
  }).reverse().join('');
  const top=(plates.length-1)*36+18;
  const fixings=points.map(([x,y],i)=>{
   const a=project(x,y,top),b=project(x,y,18);
   return path([a,b],'#792841')+'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="3.5" fill="#792841"><title>'+esc(coords[i])+'</title></circle>'+
    text(a[0]+6,a[1]-6,points.length<=12?String(i+1)+' · '+fmt(x,2)+' / '+fmt(y,2):String(i+1),'start');
  }).join('');
  return '<figure style="margin:0;break-inside:avoid">'+svg('Situation 3D cotée des plaques et fixations',projected+fixings,280)+
   '<figcaption>Perspective éclatée · X / Y en mm · écartement des plaques amplifié.</figcaption></figure>';
 })():'';
 return (plan?'<h3>Vues en plan cotées par plaque</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:8px">'+plans+'</div>':'')+
  (perspective?'<h3>Situation 3D cotée</h3>'+elevation:'');
}

export function calculate(d,points,c){
 const diameter=Number(d.diameter),area=areas[diameter],fu=grades[d.grade],gamma=d.gamma;
 if(!(Number.isFinite(diameter)&&diameter>0))throw Error('Renseigne un diamètre nominal positif.');
 if(!d.etaTool&&(!area||!fu||!Number.isFinite(gamma)||gamma<=0))throw Error('Vérifie le diamètre, la classe et γM2.');
 plateBounds(d,points,diameter);
 return fastenerForces(d,points,c);
}

function fastenerForces(d,points,c){
 const diameter=Number(d.diameter),area=areas[diameter],fu=grades[d.grade],gamma=d.gamma;
 if(!points.length||!points.every(p=>p.every(Number.isFinite))||
  new Set(points.map(p=>p.join(','))).size!==points.length)throw Error('Vérifie les coordonnées des fixations.');
 if(!loads.every(([k])=>Number.isFinite(c[k]))||c.t<0||c.n<0)throw Error('Renseigne les efforts et le point d’application.');
 const totalX=c.vx;
 const n=points.length,mean=k=>points.reduce((sum,p)=>sum+p[k],0)/n,cx=mean(0),cy=mean(1);
 const arms=points.map(([x,y])=>[x-cx,y-cy]);
 const polar=arms.reduce((sum,[x,y])=>sum+x*x+y*y,0);
 const moment=c.m*1000+(c.x-cx)*c.vy-(c.y-cy)*totalX;
 if(!polar&&moment)throw Error('Le moment exige plusieurs vis dans ce modèle.');
 const alpha=d.thread&&(stainless(d.grade)||d.grade==='10.9')?.5:.6;
 const shearArea=d.thread?area:Math.PI*diameter**2/4;
 const planes=d.stack==='3'?2:1;
 const vr=d.etaTool?null:planes*fu*alpha*shearArea/gamma/1000,tr=d.etaTool?null:.9*fu*area/gamma/1000;
 const tension=c.t+c.n/n;
 const shear=hasSlots(d)?directionalShear(arms,d,totalX,c.vy,moment):null;
 const rows=arms.map(([x,y],i)=>{
  const [vx,vy]=shear?.[i]??[totalX/n-(polar?moment*y/polar:0),c.vy/n+(polar?moment*x/polar:0)],v=Math.hypot(vx,vy);
  return {i,x,y,vx,vy,v,mx:vx-totalX/n,my:vy-c.vy/n,ratio:d.etaTool?null:Math.max(v/vr,tension/tr,v/vr+tension/(1.4*tr))};
 });
 return {rows,vr,tr,tension,force:Math.hypot(totalX,c.vy),moment:moment/1000,forceX:totalX,forceY:c.vy,points};
}

const gridFields=[['columns','Colonnes'],['rows','Rangées'],['startX','Origine X (mm)'],['startY','Origine Y (mm)'],['pitchX','Entraxe X (mm)'],['pitchY','Entraxe Y (mm)']];
const plateFields=[['thickness','Épaisseur (mm)'],['fy','fy / f₀ (MPa)'],['fu','fu (MPa)'],['gm1','γ du terme de cisaillement'],['gm2','γM2']];
const blankPlate=()=>({material:'Acier',grade:'Personnalisé',hole:null,thickness:null,fy:null,fu:null,gm1:null,gm2:null,lt:null,lv:null,bearing:null});
const plateCatalog={
 'S235':{material:'Acier',gm1:1,bands:[[40,235,360],[80,215,360]]},
 'S275':{material:'Acier',gm1:1,bands:[[40,275,390],[80,245,370]]},
 'S355':{material:'Acier',gm1:1,bands:[[40,355,490],[80,325,470]]},
 '1.4301 · laminé à froid':{material:'Inox',gm1:1.1,bands:[[6,230,540]]},
 '1.4404 · laminé à froid':{material:'Inox',gm1:1.1,bands:[[6,240,530]]},
 'EN AW-6082 T6 · laminé':{material:'Aluminium',gm1:1.1,bands:[[6,260,310],[12.5,255,300],[100,240,295]]}
};
export function plateProperties(plate){
 const grade=plateCatalog[plate.grade];
 if(!grade)return plate;
 const band=grade.bands.find(([max])=>plate.thickness>0&&plate.thickness<=max);
 return {...plate,material:grade.material,fy:band?.[1],fu:band?.[2],gm1:grade.gm1,gm2:1.25};
}

export function blockPaths(points,width,height,hole,axis){
 const stations=[...new Set(points.map(p=>p[axis]))].sort((a,b)=>a-b);
 const lines=[...new Set(points.map(p=>p[1-axis]))].sort((a,b)=>a-b);
 if(stations.length*lines.length!==points.length)return [];
 const bounds=axis?[height,width]:[width,height];
 const spaced=values=>values.every((v,i)=>i===0||v-values[i-1]>hole);
 if(!spaced(stations)||!spaced(lines)||[stations,lines].some((v,i)=>v[0]<=hole/2||v.at(-1)>=bounds[i]-hole/2))return [];
 const paths=[];
 for(const end of [0,1]){
  const longitudinal=end?[...stations].reverse():stations;
  for(const [i,last] of longitudinal.entries()){
   const shear=Math.abs(end*bounds[0]-last)-(i+.5)*hole;
   for(let j=0;j<lines.length;j++){
    for(let k=j;k<lines.length;k++){
     const number=k-j+1,bolts=(i+1)*number;
     if(k>j)paths.push({axis,end,first:j,last:k,depth:i+1,type:'Deux branches',lt:lines[k]-lines[j]-(number-1)*hole,lv:2*shear,bolts});
     if(j===0)paths.push({axis,end,first:j,last:k,depth:i+1,type:'Coin −',lt:lines[k]-(number-.5)*hole,lv:shear,bolts});
     if(k===lines.length-1)paths.push({axis,end,first:j,last:k,depth:i+1,type:'Coin +',lt:bounds[1]-lines[j]-(number-.5)*hole,lv:shear,bolts});
    }
   }
  }
 }
 return paths.filter(p=>p.lt>0&&p.lv>0);
}

export function plateRows(data,result){
 if(hasSlots(data))return [];
 return data.plates.slice(0,Number(data.stack)).map((input,i)=>{
  const p={...plateProperties({...input,hole:data.hole}),...plateGeometry(data,i)},points=localPoints(result.points,p),share=data.stack==='3'&&i!==1?.5:1,force=result.force*share;
  const properties=['thickness','fy','fu','gm1','gm2'].every(k=>Number.isFinite(p[k])&&p[k]>0);
  const centered=Math.abs(result.moment)<1e-9&&(Math.abs(result.forceX)<1e-9||Math.abs(result.forceY)<1e-9);
  const candidates=properties&&p.hole>Number(data.diameter)?[0,1].flatMap(axis=>{
   const stations=[...new Set(points.map(pt=>pt[axis]))].sort((a,b)=>a-b);
   const lines=[...new Set(points.map(pt=>pt[1-axis]))].sort((a,b)=>a-b);
   const component=axis?'vy':'vx';
   return blockPaths(points,p.width,p.height,p.hole,axis).map(path=>{
    const boundary=stations[path.end?stations.length-path.depth:path.depth-1];
    const rd=p.thickness*(.5*p.fu*path.lt/p.gm2+p.fy*path.lv/(Math.sqrt(3)*p.gm1))/1000;
    const demand=result.rows.reduce((sum,row)=>{
     const pt=points[row.i];
     const along=pt[axis],across=pt[1-axis];
     const included=(path.end?along>=boundary:along<=boundary)&&across>=lines[path.first]&&across<=lines[path.last];
     return sum+(included?Math.abs(row[component]):0);
    },0)*share;
    return {...path,tractionArea:path.lt*p.thickness,shearArea:path.lv*p.thickness,rd,demand,ratio:demand/rd,partial:!centered};
   });
  }).sort((a,b)=>b.ratio-a.ratio||a.rd-b.rd):[];
  const worst=candidates[0];
  const block=worst?fmt(100*worst.ratio,1)+' %'+(worst.partial?' · projection':''):'À vérifier';
  return {row:[i+1,p.material,fmt(p.thickness),fmt(force),fmt(worst?.rd),block],candidates};
 });
}

export function mountBolts(host,project,availableActions=[],route='assemblages-visses',storageKey){
 const variant=variants[route],tool=variant?.title??'Assemblages vissés',fastener=variant?.singular??'Vis',plural=variant?.plural??'vis';
 const storage=storageKey??((variant?'sottas-'+route+':':'sottas-assemblages:')+(project?.id??'local'));
 const heading='Géométrie et fixations';
 const eta=etaSources[route];
 const etaNotice='Vérifie dans l’annexe le produit, l’ordre des pièces, les épaisseurs, les matériaux, le perçage, les exigences de pose et les entraxes.';
 const data=JSON.parse(localStorage.getItem(storage)??'null')??{name:'Assemblage 1',width:150,height:150,
  diameter:variant?null:12,grade:'8.8',gamma:1.25,thread:true,points:'40 40\n110 40\n40 110\n110 110',cases:[{...sampleCase,...(variant?noLoad:{})}]};
 data.stack??='2';
 if(route==='vis-tole')data.screwType??='Autoforeuse';
 data.plates??=Array.from({length:3},blankPlate);
 data.grid??={columns:2,rows:2,startX:40,startY:40,pitchX:70,pitchY:70};
 data.layout??=data.points==='40 40\n110 40\n40 110\n110 110'?'Trame':'Coordonnées';
 for(const c of data.cases){if(Number.isFinite(c.nx)&&Number.isFinite(c.vx)){c.vx+=c.nx;delete c.nx;}c.n??=0;}
 if(!Object.hasOwn(data,'hole')){
  const holes=[...new Set(data.plates.slice(0,Number(data.stack)).map(p=>p.hole).filter(v=>v>0))];
  data.hole=holes.length===1?holes[0]:null;
 }
 data.actions??=[];
 const available=[...new Map([{id:'G',name:'Poids propre',family:'Permanente'},...availableActions,...data.actions].map(a=>[a.id,a])).values()];
 for(const c of data.cases){
  c.id??=crypto.randomUUID();c.state??='ELU';c.siaMode??='manual';c.terms??={};
 }
 const situationFigure=()=>/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(data.situationImage??'')
  ?'<figure class="bolt-situation-figure"><img src="'+esc(data.situationImage)+'" alt="Situation de l’assemblage" style="display:block;max-width:100%;max-height:105mm;object-fit:contain"><figcaption>'+
   esc(data.situationCaption?.trim()||'Situation de l’assemblage')+'</figcaption></figure>':'';
 let readingSituationImage=false;
 const tabs=['Situation générale','Actions SIA','Cas de charge ELU / ELS',heading,'Contrôle de plausibilité','Plans et annexes','Compatibilité des matériaux','Notes'];
 const nav=()=>'<nav aria-label="Étapes de l’assemblage" class="bolt-nav">'+[0,1,2,3,6,7,5,4].map(i=>'<button type="button" data-bolt-tab="'+i+'"'+(i===tab?' aria-current="step"':'')+'>'+tabs[i]+'</button>').join('')+'</nav>';
 const shell=content=>'<div class="technical-workspace bolt-shell">'+nav()+'<div class="bolt-content"><h1>'+tool+'</h1>'+(storageKey?'':'<div data-calculation-versions></div>')+content+'</div></div>';
 function actionPane(){
  const groups=['Poids propre','Vent','Neige','Exploitation','Température','Séisme','Garde-corps','Valeurs du projet'];
  const groupOf=a=>a.id==='G'?'Poids propre':groups.includes(a.group??a.family)?a.group??a.family:'Valeurs du projet';
  const selected=data.actions.map(a=>a.id);
  return '<h2>Actions SIA</h2><p>Les actions sélectionnées apparaissent dans les cas ELU et ELS.</p><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   groups.map(group=>{
    const rows=available.filter(a=>groupOf(a)===group);
    if(!rows.length)return '';
    const choices=group==='Vent'?windTable(rows,selected):rows.map(a=>'<label class="facade-action"><input type="checkbox" data-sia-action="'+esc(a.id)+'" '+(selected.includes(a.id)?'checked':'')+'><span><strong>'+esc(a.name)+'</strong><small>'+esc([a.value,a.unit,a.source].filter(x=>x!=null&&x!=='').join(' · '))+'</small></span></label>').join('');
    return '<section class="facade-action-group"><h2>'+group+'</h2>'+choices+'</section>';
   }).join('');
 }
 const originalKey=(variant?'sottas-'+route+':':'sottas-assemblages:')+(project?.id??'local');
 const annexId=storage===originalKey?route:storage;
 const printRequested=location.hash.split('/').includes('imprimer');
 let tab=printRequested?4:0,active=0,viewPlate=0,viewCut=null,showForces=true;
 const save=()=>localStorage.setItem(storage,JSON.stringify(data));
 const attestation=()=>{
  if(variant&&!etaReady()){
   try{if(!hasSlots(modelFor(points())))return null;}catch{return null;}
  }
  return {project:project?.id??'local',id:annexId,tool,label:data.name,
   href:location.hash||'#'+route,dependencies:project?calculationDependencies(project,null,data.actions):[],signature:fingerprint(data)};
 };
 const pendingActions=()=>project?changedProjectActions(project,data.actions,availableActions):[];
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  try{
   if(pendingActions().length)throw Error('Dans Actions SIA, retire puis sélectionne à nouveau les actions modifiées avant de valider.');
   const p=points();
   data.cases.forEach(c=>calculate(modelFor(p),p,c));
   save();
   const error=savePlausibility(attestation(),event.target);
   if(error)throw Error(error);
   render();
  }catch(error){event.target.querySelector('[role=status]').textContent=error.message;}
 };
 const field=(key,label,value,type='number')=>'<label class="field">'+label+'<input data-key="'+key+'" type="'+type+'" step="any" value="'+esc(value)+'"></label>';
 const select=(key,label,list)=>'<label class="field">'+label+'<select data-key="'+key+'">'+list.map(v=>'<option'+(String(data[key])===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>';
 const points=()=>{
  if(data.layout==='Coordonnées'){
   return data.points.trim().split(/\n/).filter(line=>line.trim()).map(line=>{
    const xy=line.trim().split(/\s+/).map(v=>Number(v.replace(',','.')));
    if(xy.length!==2||!xy.every(Number.isFinite))throw Error('Renseigne toutes les coordonnées.');
    return xy;
   });
  }
  const {columns,rows,startX,startY,pitchX,pitchY}=data.grid;
  if(![columns,rows].every(v=>Number.isInteger(v)&&v>0&&v<=20)||
   ![startX,startY,pitchX,pitchY].every(Number.isFinite)||columns>1&&pitchX<=0||rows>1&&pitchY<=0)
   throw Error('Vérifie les rangées, les colonnes et les entraxes.');
  return Array.from({length:rows},(_,y)=>Array.from({length:columns},(_,x)=>[startX+x*pitchX,startY+y*pitchY])).flat();
 };
 const holeKey=(i)=>data.layout==='Trame'?['grid',Math.floor(i/data.grid.columns),i%data.grid.columns].join(':'):'point:'+i;
 const slot=(plate,i)=>{
  const key=holeKey(i),perPlate=data.holeByPlate?.[key];
  if(perPlate)return perPlate[plate]??null;
  const legacy=data.holes?.[key];
  return plate===1&&(legacy==='x'||legacy==='y')?{angle:legacy==='x'?0:90,length:data.slotLengths?.[key]}:null;
 };
 const holeLabel=(i,plate)=>{const value=slot(plate,i);return value?'Oblong '+fmt(value.angle,2)+'° · '+fmt(value.length,2)+' mm':'Rond';};
 const holeSummary=i=>data.plates.slice(0,Number(data.stack)).map((_,plate)=>'P'+(plate+1)+' '+holeLabel(i,plate)).join(' · ');
 const etaBasis=()=>JSON.stringify([data.product,data.etaReference,data.screwType,data.stack,data.diameter,data.hole,
  data.plates.slice(0,Number(data.stack)).map((plate,i)=>[plateGeometry(data,i),plate.material,plate.etaGrade,plate.thickness]),
  data.layout,data.layout==='Trame'?data.grid:data.points,points().map(()=>'round'),data.etaShear,data.etaTension,data.etaGamma]);
 const suggestions=()=>{
  if(!variant)return [];
  try{if(hasSlots(modelFor(points())))return [];return etaSuggestions(route,data,points(),data.plates.slice(0,2).map((_,i)=>plateGeometry(data,i)));}
  catch{return [];}
 };
 const etaCanConfirm=()=>Number.isFinite(data.etaGamma)&&data.etaGamma>=1;
 const recommendedGamma=route==='assemblages-rives'?1.25:1.33;
 let etaManualOpen=false;
 let previewAnnex=null;
 const etaReferenceText=item=>'Annexe '+item.annex+' · p. '+item.page+
  ' · tI '+fmt(item.t1)+' / tII '+fmt(item.t2)+' mm';
 const etaMatrix=(reference,key,label,row,col,confirmed)=>{
  const active=(y,x)=>y===row&&x===col;
  const axisClass=match=>match?' class="eta-axis"':'';
  return '<div class="eta-matrix-scroll" tabindex="0" aria-label="'+label+'"><table class="eta-matrix">'+
   '<caption>'+label+' (kN par fixation)</caption><thead><tr><th scope="col">tI ↓ / tII → (mm)</th>'+
   reference.axisII.map((value,x)=>'<th scope="col"'+axisClass(x===col)+'>'+fmt(value,2)+'</th>').join('')+
   '</tr></thead><tbody>'+reference.axisI.map((value,y)=>'<tr><th scope="row"'+axisClass(y===row)+'>'+fmt(value,2)+'</th>'+
    reference.axisII.map((_,x)=>{
     const number=reference[key][y][x];
     const text=number==null?'—':fmt(number,2);
     return active(y,x)?'<td class="eta-cell '+(confirmed?'eta-used':'eta-proposed')+'"><strong>'+text+
      '</strong><span class="eta-sr">'+(confirmed?' valeur utilisée':' valeur proposée')+'</span></td>':
      '<td'+(y===row||x===col?' class="eta-guide"':'')+'>'+text+'</td>';
    }).join('')+'</tr>').join('')+'</tbody></table></div>';
 };
 const etaChoices=()=>{
  if(route==='vis-tole'&&(data.screwType!=='Autoforeuse'||Number(data.diameter)!==4.8)){
   return '<p>Renseigne la référence et les résistances de la vis à partir de son annexe.</p>'+
    '<p><a href="'+eta[1]+'" target="_blank" rel="noopener">Consulter l’ETA-10/0200</a></p>';
  }
  const rows=suggestions();
  const confirmed=etaReady()?rows.find(item=>item.product===data.product&&etaReferenceText(item)===data.etaReference&&
   item.v===data.etaShear&&item.n===data.etaTension):null;
  const references=etaReferenceTables(route,data.diameter);
  const reference=references.find(item=>item.annex===previewAnnex)??
   references.find(item=>item.annex===(confirmed??rows[0])?.annex)??references[0];
  const activeRow=confirmed?.annex===reference.annex?confirmed:rows.find(item=>item.annex===reference.annex);
  const isUsed=Boolean(confirmed&&activeRow===confirmed);
  const row=reference.axisI.indexOf(activeRow?.t1),col=reference.axisII.indexOf(activeRow?.t2);
  const cells=isUsed?'<strong>Valeurs utilisées</strong> · V<sub>Rd</sub> '+fmt(data.etaShear/data.etaGamma,3)+
   ' kN · N<sub>Rd</sub> '+fmt(data.etaTension/data.etaGamma,3)+' kN · γ<sub>M</sub> '+fmt(data.etaGamma,3):
   activeRow?'<strong>Valeurs proposées</strong> · à retenir pour les utiliser dans le calcul.':
    '<strong>Tableau de référence</strong> · sélectionner un montage compatible pour repérer ses cellules.';
  return '<div class="eta-layout"><div class="eta-proposals"><h4>Lignes ETA proposées</h4>'+
   (rows.length?rows.map((item,i)=>'<article class="bolt-eta-option'+(item===confirmed?' eta-confirmed':'')+'">'+
    '<strong>'+esc(item.product)+'</strong><p>'+esc(etaReferenceText(item))+'</p>'+
    '<p class="eta-resistances">V<sub>Rk</sub> '+fmt(item.v,3)+' kN · N<sub>Rk</sub> '+fmt(item.n,3)+' kN</p>'+
    '<p>'+esc(item.note)+'</p><div class="row"><button type="button" data-eta-preview="'+item.annex+
    '" aria-pressed="'+(reference.annex===item.annex)+'">Voir le tableau</button>'+
    '<button type="button" class="primary" data-select-eta="'+i+'">'+(item===confirmed?'Ligne retenue':'Retenir et confirmer')+
    '</button></div></article>').join(''):
    '<p>Aucune ligne automatique pour ce montage. Vérifier les épaisseurs, les nuances, le perçage et la géométrie dans le PDF.</p>')+
   '</div><section class="eta-reference"><div class="row between"><h4>Tableaux ETA</h4>'+
   '<a href="'+eta[1]+'#page='+reference.page+'" target="_blank" rel="noopener">PDF officiel · p. '+reference.page+'</a></div>'+
   (references.length>1?'<div class="row" aria-label="Annexes ETA">'+references.map(item=>
    '<button type="button" data-eta-preview="'+item.annex+'" aria-pressed="'+(item===reference)+'">Annexe '+item.annex+'</button>').join('')+'</div>':'')+
   '<p><strong>Annexe '+reference.annex+'</strong> · '+reference.products.map(esc).join(' / ')+'</p>'+
   '<p class="eta-legend">'+cells+'</p>'+
   etaMatrix(reference,'v','Cisaillement V_Rk',row,col,isUsed)+
   etaMatrix(reference,'n','Traction N_Rk',row,col,isUsed)+
   '<p class="muted">— indique une cellule non intégrée au calcul automatique. Consulter le PDF pour les renvois et conditions de l’annexe.</p>'+
   '</section></div>';
 };
 const etaReady=()=>{try{return Boolean(variant&&data.etaBasis===etaBasis()&&data.stack==='2'&&!hasSlots(modelFor(points())));}catch{return false;}};
 const etaRatios=(r,state)=>{
  if(hasSlots(modelFor(points())))return '<p>Montage avec oblongs · efforts avant contact. Résistances des trous oblongs à justifier séparément.</p>';
 if(state!=='ELU'||!etaReady())return '<p>Vérification ELU en attente d’une ligne ETA et de la confirmation du montage.</p>';
  const vr=data.etaShear/data.etaGamma,tr=data.etaTension/data.etaGamma;
  return '<p>Résistances de calcul par fixation · cisaillement '+fmt(vr,3)+' kN · traction '+fmt(tr,3)+' kN.</p>'+
   table([fastener,'VEd / VRd','NEd / NRd'],r.rows.map(row=>[row.i+1,fmt(100*row.v/vr,1)+' %',fmt(100*r.tension/tr,1)+' %']),
    row=>r.rows[row[0]-1].v>vr||r.tension>tr)+
   (r.tension>0&&r.rows.some(row=>row.v>0)?'<p><strong>Interaction traction–cisaillement à vérifier selon l’ETA.</strong> Les taux ci-dessus sont calculés séparément.</p>':'');
 };
 const modelFor=p=>({...data,etaTool:Boolean(variant),plateHoles:data.plates.slice(0,Number(data.stack)).map((_,plate)=>p.map((_,i)=>slot(plate,i)))});
 const plateResults=r=>{
  if(hasSlots(modelFor(r.points)))return '<h3>Contrôle des plaques</h3><p>'+slotAssumption+'</p>';
  const checks=plateRows(data,r);
  return '<h3>Contrôle des plaques</h3><p>Les chemins de déchirement en bloc sont calculés pour une trame orthogonale complète. Ed est la somme des composantes absolues, suivant l’axe du chemin, des efforts des vis comprises dans le bloc. Avec moment ou efforts biaxiaux, le taux par projection est indicatif et ne vérifie pas l’interaction. Les chemins droits sont évalués depuis les deux bords, avec déduction des trous. Résistance selon EN 1993-1-8 §3.10.2 pour l’acier et l’inox, ou EN 1999-1-1 §8.2.2 pour l’aluminium.</p>'+
   table(['Plaque','Matériau','t (mm)','Effort global (kN)','Bloc Rd (kN)','Déchirure'],checks.map(c=>c.row),row=>[row[5]].some(v=>parseFloat(v.replace(',','.'))>100))+
   checks.map(({row,candidates})=>candidates.length?'<details><summary>Plaque '+row[0]+' · '+candidates.length+' chemins calculés</summary>'+
    table(['Bord','Chemin','Rangées transversales','Profondeur (rangs)','A nette traction (mm²)','A nette cisaillement (mm²)','Ed / Rd (kN)','Utilisation'],candidates.map(p=>[
     (p.axis?'Y':'X')+(p.end?' max':' min'),p.type,(p.first+1)+' à '+(p.last+1),p.depth,fmt(p.tractionArea),fmt(p.shearArea),fmt(p.demand,2)+' / '+fmt(p.rd,2),fmt(p.ratio*100,1)+' %'+(p.partial?' · projection':'')
    ]))+'</details>':'').join('');
 };
 const forceResults=(c,r)=>'<h3>'+esc(c.name)+'</h3><p>Moment au centre du groupe '+fmt(r.moment,3)+' kN·m · V<sub>Rd</sub> '+fmt(r.vr,2)+' kN · T<sub>Rd</sub> '+fmt(r.tr,2)+' kN</p>'+
  (hasSlots(modelFor(r.points))?'<p>'+slotAssumption+'</p>':'')+
  table(['Vis','Trou','X / Y depuis G (mm)',...(hasSlots(modelFor(r.points))?[]:['Vx,M / Vy,M (kN)']),'Vx / Vy (kN)','V résultante (kN)','N (kN)','Utilisation'],r.rows.map(v=>[v.i+1,holeSummary(v.i),fmt(v.x,2)+' / '+fmt(v.y,2),...(hasSlots(modelFor(r.points))?[]:[fmt(v.mx,2)+' / '+fmt(v.my,2)]),fmt(v.vx,2)+' / '+fmt(v.vy,2),fmt(v.v,2),fmt(r.tension,2),fmt(v.ratio*100,1)+' %']),row=>r.rows[row[0]-1].ratio>1);
 const results=(c,r)=>forceResults(c,r)+plateResults(r);
 const blockCutId=(plate,path)=>'P'+(plate+1)+'-B'+(path.axis?'Y':'X')+(path.end?'+':'−')+'-'+path.depth+'-'+(path.first+1)+':'+(path.last+1)+' '+path.type;
 function cutViews(r){
  viewPlate=Math.min(viewPlate,Number(data.stack)-1);
  const plate={...plateProperties(data.plates[viewPlate]),...plateGeometry(data,viewPlate)},hole=data.hole;
  const points=localPoints(r.points,plate);
  if(hasSlots(modelFor(r.points)))return [];
  if(!(variant?hole>0:hole>Number(data.diameter))||!(plate.thickness>0))return [];
  const key=p=>[p.axis,p.end,p.first,p.last,p.depth,p.type].join('|');
  const checks=new Map(variant?[]:plateRows(data,r)[viewPlate].candidates.map(c=>[key(c),c]));
  return [0,1].flatMap(axis=>{
   const stations=[...new Set(points.map(p=>p[axis]))].sort((a,b)=>a-b);
   const lines=[...new Set(points.map(p=>p[1-axis]))].sort((a,b)=>a-b);
   const size=axis?[plate.height,plate.width]:[plate.width,plate.height],xy=(a,b)=>axis?[b,a]:[a,b];
   const absolute=([x,y])=>[x+plate.originX,y+plate.originY];
   const letter=axis?'Y':'X',prefix='P'+(viewPlate+1)+'-';
   const nets=stations.flatMap((station,i)=>{
    const holes=points.filter(p=>p[axis]===station).map(p=>p[1-axis]).sort((a,b)=>a-b);
    if(station<=hole/2||station>=size[0]-hole/2||holes.some((v,j)=>v<=hole/2||v>=size[1]-hole/2||j>0&&v-holes[j-1]<=hole))return [];
    const area=(size[1]-holes.length*hole)*plate.thickness;
    const rd=!variant&&plate.material==='Acier'&&[plate.fu,plate.gm2].every(v=>Number.isFinite(v)&&v>0)
     ?.9*plate.fu*area/plate.gm2/1000:null;
    return [{id:prefix+'N'+letter+(i+1),name:'Section nette',area,rd,points:[xy(station,0),xy(station,size[1])].map(absolute)}];
   });
   const blocks=blockPaths(points,plate.width,plate.height,hole,axis).map(path=>{
    const {end,first,last,depth,type}=path,a=stations[end?stations.length-depth:depth-1],from=end*size[0];
    const low=lines[first],high=lines[last];
    const outline=type==='Deux branches'?[[from,low],[a,low],[a,high],[from,high]]:
     type==='Coin −'?[[from,high],[a,high],[a,0]]:[[from,low],[a,low],[a,size[1]]];
    const check=checks.get(key(path));
    return {id:blockCutId(viewPlate,path),name:'Déchirement en bloc',
     area:path.lt*plate.thickness,shear:path.lv*plate.thickness,points:outline.map(([x,y])=>absolute(xy(x,y))),check};
   });
   return [...nets,...blocks];
  });
 }
 const step=(n,title)=>'<div class="bolt-step"><span>'+n+'</span><h2>'+title+'</h2></div>';
 const option=(value,label,chosen)=>'<option value="'+esc(value)+'"'+(chosen?' selected':'')+'>'+esc(label)+'</option>';
 function cutPanel(cuts){
  return '<section class="panel bolt-card">'+step('04','Sections nettes & déchirement en bloc')+
   (variant?'<p>Aires nettes géométriques selon les dimensions et le perçage saisis. Sélectionne une coupe pour afficher son contour.</p>':'<p>Choisis une coupe dans le tableau pour afficher son contour. Pour l’acier, la résistance de rupture en traction de la section nette est indiquée. La sollicitation réelle de la coupe reste à justifier.</p>')+
   (cuts.length?'<p>Plaque '+(viewPlate+1)+' · '+cuts.length+' coupes et contours</p><div class="bolt-sections"><table><thead><tr><th>Coupe</th><th>Aires nettes (mm²)</th><th>Ed / Rd (kN)</th><th>η / couverture</th></tr></thead><tbody>'+
    cuts.map(c=>'<tr class="'+(c.id===viewCut?'selected':'')+'"><td><button type="button" data-cut-id="'+esc(c.id)+'" aria-pressed="'+(c.id===viewCut)+'">'+esc(c.id)+'<small>'+c.name+'</small></button></td><td>'+fmt(c.area,1)+(c.shear?' / '+fmt(c.shear,1):'')+'</td><td>'+
     (c.check?fmt(c.check.demand,2)+' / '+fmt(c.check.rd,2):c.rd!=null?'— / '+fmt(c.rd,2):'—')+'</td><td>'+(c.check?fmt(c.check.ratio*100,1)+' %'+(c.check.partial?' · projection':''):c.rd!=null?'Résistance seule':'À vérifier')+'</td></tr>').join('')+
    '</tbody></table></div>':'<p>Renseigne l’épaisseur de la plaque et le diamètre du trou pour afficher les coupes.</p>')+'</section>';
 }
 const casePicker=()=>'<label class="field">Cas de charge analysé<select data-result-case>'+data.cases.map((c,i)=>option(i,c.name+' · '+c.state,i===active)).join('')+'</select></label>';
 function refresh(){
  const out=host.querySelector('[data-out]'),output=host.querySelector('[data-bolt-results]');
  if(!out||!output)return;
  const etaStatus=host.querySelector('[data-eta-status]');
  const selectedHost=host.querySelector('[data-eta-selection]');
  if(selectedHost)selectedHost.innerHTML=etaReady()?'<h4>Ligne ETA retenue</h4><p class="user-content">'+esc(data.product)+' · '+esc(data.etaReference)+'</p>'+
   '<p>VRk '+fmt(data.etaShear,3)+' kN · NRk '+fmt(data.etaTension,3)+' kN · γM '+fmt(data.etaGamma,2)+'</p>':'';
  const etaChoicesHost=host.querySelector('[data-eta-choices]');
  if(etaChoicesHost)etaChoicesHost.innerHTML=etaChoices();
  if(etaStatus)etaStatus.textContent=etaReady()?'Ligne ETA confirmée.':'Ligne ETA à confirmer.';
  try{
   const p=points(),c=data.cases[active],model=modelFor(p);
   let r,errorMessage,forcesAvailable=true;
   try{r=calculate(model,p,c);}catch(error){
    if(variant){
     const bounds=data.plates.slice(0,Number(data.stack)).map((_,i)=>plateGeometry(data,i));
     if(!p.length||!bounds.every(g=>g.width>0&&g.height>0&&[g.width,g.height,g.originX,g.originY].every(Number.isFinite)))throw error;
     try{
      plateBounds(model,p,Math.max(0,Number(model.diameter)||0));
      r=fastenerForces(model,p,c);
     }catch{
      forcesAvailable=false;
      const cx=p.reduce((sum,pt)=>sum+pt[0],0)/p.length,cy=p.reduce((sum,pt)=>sum+pt[1],0)/p.length;
      r={points:p,rows:p.map(([x,y],i)=>({i,x:x-cx,y:y-cy,v:0}))};
     }
    }else{
     if(!hasSlots(model))throw error;
     forcesAvailable=false;
     r=calculate(model,p,{...c,vx:0,vy:0,m:0,n:0,t:0});
    }
    errorMessage=error.message;
   }
   const worst=r.rows.reduce((a,b)=>variant?(a.v>=b.v?a:b):(a.ratio>=b.ratio?a:b));
   const cuts=errorMessage&&variant?[]:cutViews(r);
   if(viewCut!==''&&!cuts.some(c=>c.id===viewCut))viewCut=cuts[0]?.id??'';
   const cut=cuts.find(c=>c.id===viewCut);
   const plates=data.plates.slice(0,Number(data.stack)).map((_,i)=>plateGeometry(data,i)),plate=plates[viewPlate];
   const loadX=Number.isFinite(c.x)?c.x:0,loadY=Number.isFinite(c.y)?c.y:0;
   const minX=Math.min(0,loadX,...p.map(pt=>pt[0]),...plates.map(p=>p.originX)),maxX=Math.max(loadX,...p.map(pt=>pt[0]),...plates.map(p=>p.originX+p.width));
   const minY=Math.min(0,loadY,...p.map(pt=>pt[1]),...plates.map(p=>p.originY)),maxY=Math.max(loadY,...p.map(pt=>pt[1]),...plates.map(p=>p.originY+p.height));
   const scale=Math.min(380/(maxX-minX),280/(maxY-minY)),w=(maxX-minX)*scale,h=(maxY-minY)*scale;
   const plot=([x,y])=>[82+(x-minX)*scale,70+(maxY-y)*scale];
   const [lx,ly]=plot([loadX,loadY]),[left,top]=plot([plate.originX,plate.originY+plate.height]);
   const marker='<defs><marker id="bolt-load-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#9a4329"/></marker></defs>';
   const arrow=(dx,dy,label,value)=>value===0?'':'<line x1="'+lx+'" y1="'+ly+'" x2="'+(lx+dx)+'" y2="'+(ly+dy)+'" stroke="#9a4329" stroke-width="2.4" marker-end="url(#bolt-load-arrow)"/><text x="'+(lx+dx+Math.sign(dx)*4)+'" y="'+(ly+dy+(dy>0?13:-6))+'" text-anchor="'+(dx<0?'end':dx>0?'start':'middle')+'" font-size="11" fill="#74331e">'+label+' '+fmt(value,2)+'</text>';
   const loadArrows=arrow(Math.sign(c.vx)*42,0,'Vx',c.vx)+arrow(0,-Math.sign(c.vy)*40,'Vy',c.vy)+
    (c.n?'<circle cx="'+lx+'" cy="'+ly+'" r="9" fill="white" stroke="#9a4329" stroke-width="2"/><circle cx="'+lx+'" cy="'+ly+'" r="3" fill="#9a4329"/><text x="'+(lx+12)+'" y="'+(ly+22)+'" fill="#74331e" font-size="11">N '+fmt(c.n,2)+'</text>':'<circle cx="'+lx+'" cy="'+ly+'" r="3" fill="#9a4329"/>');
   const outline=cut?'<polyline points="'+cut.points.map(plot).map(pt=>pt.join(',')).join(' ')+'" fill="none" stroke="'+(cut.shear?'#c48119':'#c5344b')+'" stroke-width="2.5" stroke-dasharray="5 4"/>':'';
   const maxForce=Math.max(.001,...r.rows.map(v=>v.v));
   const pointForces=showForces&&forcesAvailable?r.rows.map(v=>{
    const [x,y]=plot(p[v.i]),tx=x+v.vx/maxForce*32,ty=y-v.vy/maxForce*32;
    if(v.v<=1e-9&&!(r.tension>0))return '';
    const axial=r.tension>0?'<circle cx="'+x+'" cy="'+y+'" r="10" fill="none" stroke="#176f75" stroke-width="1.5"/>':'';
    const shear=v.v>1e-9?'<line x1="'+x+'" y1="'+y+'" x2="'+tx+'" y2="'+ty+'" stroke="#a71930" marker-end="url(#bolt-load-arrow)"/>':'';
    const detail='Vx '+fmt(v.vx,2)+' kN · Vy '+fmt(v.vy,2)+' kN · N '+fmt(r.tension,2)+' kN';
    const values=variant?[v.v>1e-9?'V '+fmt(v.v,2):'',r.tension>0?'N '+fmt(r.tension,2):''].filter(Boolean).join(' / ')+' kN':'';
    return '<g><title>'+esc(fastener+' '+(v.i+1)+' · '+detail)+'</title>'+axial+shear+(values?
     '<text x="'+(tx+5)+'" y="'+(ty-8)+'" font-size="10" fill="#74331e" stroke="#fff" stroke-width="2" paint-order="stroke">'+esc(values)+'</text>':'')+'</g>';
   }).join(''):'';
   const controls='<div class="bolt-view-controls"><label>Plaque <select data-view-plate>'+
    data.plates.slice(0,Number(data.stack)).map((p,i)=>option(i,'P'+(i+1)+' · '+(p.grade==='Personnalisé'?p.material:p.grade??p.material),i===viewPlate)).join('')+
    '</select></label><label>Coupe <select data-view-cut>'+option('','Choisir',!viewCut)+cuts.map(c=>option(c.id,c.id,c.id===viewCut)).join('')+
    '</select></label><label><input type="checkbox" data-view-forces '+(showForces?'checked':'')+'> Efforts par fixation</label></div>';
   const [gx,gy]=plot([p[0][0]-r.rows[0].x,p[0][1]-r.rows[0].y]);
   const centre='<path d="M'+(gx-5)+' '+gy+'h10 M'+gx+' '+(gy-5)+'v10" stroke="#54404b"/><text x="'+(gx+6)+'" y="'+(gy-6)+'" font-size="10" fill="#54404b">G</text>';
   const axes='<g transform="translate(30 '+(h+106)+')" stroke="#176f75" stroke-width="2" fill="none"><path d="M0 -29V0H29 M-4 -24L0 -29L4 -24 M24 -4L29 0L24 4"/><g fill="#176f75" stroke="none" font-size="11" font-weight="bold"><text x="33" y="4">+X</text><text x="-8" y="-34">+Y</text></g></g>';
   const right=left+plate.width*scale,bottom=top+plate.height*scale;
   const box=(x,y,key,label,value)=>'<foreignObject x="'+(x-29)+'" y="'+(y-12)+'" width="58" height="24"><input xmlns="http://www.w3.org/1999/xhtml" type="number" step="any" aria-label="'+label+'" title="'+label+'" data-plan-dim="'+key+'" value="'+esc(value)+'" style="box-sizing:border-box;width:100%;height:23px;padding:1px 3px;border:1px solid #678898;background:#fff;color:#163748;font:11px system-ui;text-align:center;border-radius:2px"/></foreignObject>';
   const line=(x1,y1,x2,y2)=>'<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="#31586c" fill="none"/>';
   const horizontalDim=(a,b,y,extension,key,label,value)=>line(a,y,b,y)+line(a,extension,a,y+5)+line(b,extension,b,y+5)+
    line(a-4,y+4,a+4,y-4)+line(b-4,y+4,b+4,y-4)+box((a+b)/2,y,key,label,value);
   const verticalDim=(a,b,x,extension,key,label,value)=>line(x,a,x,b)+line(extension,a,x+5,a)+line(extension,b,x+5,b)+
    line(x-4,a+4,x+4,a-4)+line(x-4,b+4,x+4,b-4)+box(x,(a+b)/2,key,label,value);
   let dimensionsMarkup=horizontalDim(left,right,top-53,top,'width','Largeur X de la plaque (mm)',plate.width)+
    verticalDim(top,bottom,right+53,right,'height','Hauteur Y de la plaque (mm)',plate.height);
   if(data.layout==='Trame'){
    const [firstX,firstY]=plot(p[0]), [lastX,lastY]=plot(p.at(-1));
    dimensionsMarkup+=horizontalDim(left,firstX,top-25,top,'edgeX','Rive gauche au premier axe (mm)',data.grid.startX-plate.originX)+
     verticalDim(firstY,bottom,left-43,left,'edgeY','Rive basse au premier axe (mm)',data.grid.startY-plate.originY);
    if(data.grid.columns>1)dimensionsMarkup+=horizontalDim(firstX,lastX,top-25,top,'spanX','Distance entre axes extrêmes X (mm)',data.grid.pitchX*(data.grid.columns-1));
    if(data.grid.rows>1)dimensionsMarkup+=verticalDim(lastY,firstY,left-43,left,'spanY','Distance entre axes extrêmes Y (mm)',data.grid.pitchY*(data.grid.rows-1));
    dimensionsMarkup+=horizontalDim(lastX,right,top-25,top,'rightEdge','Rive droite au dernier axe (mm)',plate.originX+plate.width-p.at(-1)[0])+
     verticalDim(top,lastY,left-43,left,'topEdge','Rive haute au dernier axe (mm)',plate.originY+plate.height-p.at(-1)[1]);
   }
   const drawing='<svg viewBox="0 0 '+(w+184)+' '+(h+140)+'" aria-label="Plan de la platine et efforts appliqués">'+marker+
    '<defs><pattern id="bolt-plan-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#e8dfe0"/></pattern></defs><rect width="100%" height="100%" fill="url(#bolt-plan-grid)"/>'+
    plates.map((shape,i)=>{
     const [x,y]=plot([shape.originX,shape.originY+shape.height]);
     return '<rect x="'+x+'" y="'+y+'" width="'+shape.width*scale+'" height="'+shape.height*scale+'" fill="'+(i===viewPlate?'#f0e2e5':'none')+'" fill-opacity=".68" stroke="'+(i===viewPlate?'#a71930':'#697782')+'" stroke-dasharray="'+(i===viewPlate?'none':'5 3')+'"><title>Plaque '+(i+1)+'</title></rect>';
    }).join('')+
    outline+
    p.map((pt,i)=>{
     const [x,y]=plot(pt),value=slot(viewPlate,i);
     const width=boreOf(data)>0?boreOf(data)*scale:14;
     const length=value?Math.max(width,value.length>0?value.length*scale:width*1.8):width;
     const angle=value?.angle??0;
     return '<rect x="'+(x-length/2)+'" y="'+(y-width/2)+'" width="'+length+'" height="'+width+'" rx="'+width/2+
      '" transform="rotate('+(-angle)+' '+x+' '+y+')" fill="'+(!errorMessage&&i===worst.i?'#a71930':'white')+'" stroke="#a71930"><title>'+
      fastener+' '+(i+1)+' · '+holeLabel(i,viewPlate)+' · '+pt.join(' / ')+' mm</title></rect>';}).join('')+
    axes+centre+pointForces+loadArrows+dimensionsMarkup+'</svg>';
   const checkRows=(variant?[]:plateRows(model,r)).flatMap(({row,candidates})=>{
    const governing=candidates[0];
    if(!governing)return [];
    const plate=row[0]-1;
    return [{label:'Plaque '+(plate+1)+(data.stack==='3'&&plate===1?' (centrale)':'')+' · Déchirement en bloc',
     ratio:governing.ratio,plate,cut:blockCutId(plate,governing),check:governing}];
   });
   const utilization=[{label:'Vis '+(worst.i+1)+' · Fixation',ratio:worst.ratio},...checkRows].sort((a,b)=>b.ratio-a.ratio);
   out.innerHTML='<section class="panel bolt-card bolt-drawing"><div class="bolt-drawing-head"><div><small>VUE EN PLAN</small><h2>Votre assemblage</h2></div><span>'+data.stack+' plaques / '+(Number(data.stack)-1)+' plan(s)</span></div>'+
    controls+drawing+'<p class="bolt-legend">Cotes en mm · Clique dans une case pour modifier la géométrie.</p><p class="bolt-legend">● '+(variant?'Cisaillement maximal':'Fixation déterminante')+' · ┄ Coupe nette · ┄ Bloc L/U · ⊙ Traction hors plan</p></section>'+
    (variant&&Number(data.diameter)>0?'<section class="panel bolt-card">'+assemblyViews(model,p,fastener,{plan:false})+'</section>':'')+
    (p.length&&model.plateHoles.length===2&&model.plateHoles[0].every(value=>!value)&&model.plateHoles[1].every(value=>value&&[0,90].includes(value.angle))
     ?slotMotionMarkup({...model,holeTypes:model.plateHoles[1].map(value=>value.angle===0?'x':'y'),
      slotLengths:model.plateHoles[1].map(value=>value.length)},c,p,plates,data.plates.slice(0,2).map(plate=>plate.thickness)):'');
   if(errorMessage){output.innerHTML=casePicker()+'<p role="alert">'+esc(errorMessage)+'</p>';return;}
   if(variant){
    output.innerHTML='<section class="panel bolt-card">'+step('02','Efforts par fixation')+casePicker()+'<p>'+etaNotice+'</p>'+
     table([fastener,'Vx (kN)','Vy (kN)','V (kN)','N (kN)'],r.rows.map(v=>[v.i+1,fmt(v.vx),fmt(v.vy),fmt(v.v),fmt(r.tension)]))+etaRatios(r,c.state)+'</section>'+cutPanel(cuts);
    return;
   }
   output.innerHTML=
    '<section class="panel bolt-card">'+step('02','Répartition des efforts par vis')+casePicker()+forceResults(c,r)+'</section>'+
    '<section class="panel bolt-card">'+step('03','Résultats du pré-dimensionnement')+'<div class="bolt-summary"><div><small>TAUX D’UTILISATION MAXIMAL CALCULÉ</small><strong>'+fmt(utilization[0].ratio*100,1)+' %</strong><p>'+utilization[0].label+'</p></div><span>Contrôles à compléter</span></div>'+
    utilization.map(({label,ratio,plate,cut,check})=>'<div class="bolt-ratio"><div>'+label+'<strong>'+fmt(ratio*100,1)+' %</strong></div>'+
     (check?'<p class="bolt-governing-detail">Ed '+fmt(check.demand,2)+' kN / Rd '+fmt(check.rd,2)+' kN'+(check.partial?' · Taux par projection, interaction à vérifier.':'')+
      ' <button type="button" class="compact" data-governing-plate="'+plate+'" data-governing-cut="'+esc(cut)+'">Voir le contour sur le plan</button></p>':'')+
     '<progress max="100" value="'+Math.min(100,ratio*100)+'"></progress></div>').join('')+'</section>'+
    (hasSlots(model)?'':cutPanel(cuts))+'<details class="panel bolt-card"><summary>Contrôle des plaques · détail par plaque</summary>'+plateResults(r)+'</details>'+
    '<details><summary>Comparer les diamètres et classes sur tous les cas</summary>'+table(['Diamètre M','Classe','Utilisation maximale'],diameters.flatMap(diameter=>Object.keys(grades).flatMap(grade=>{
     try{return [[diameter,grade,fmt(Math.max(...data.cases.flatMap(load=>calculate({...model,diameter,grade},p,load).rows.map(v=>v.ratio)))*100,1)+' %']];}catch{return [];}
    })))+'</details>';
  }catch(error){out.textContent=error.message;output.innerHTML=casePicker();}
 }
 const holeSelect=(i,plate)=>{
  const value=slot(plate,i),label='P'+(plate+1)+' · '+fastener+' '+(i+1);
  return '<div class="bolt-hole-fields" data-hole-editor="'+i+'" data-hole-plate="'+plate+'"><select aria-label="Type de trou · '+label+'" data-hole-property="type">'+
   option('round','Rond',!value)+option('slot','Oblong',Boolean(value))+'</select><div data-slot-field'+(value?'':' hidden')+'>'+
   '<label class="field">Longueur totale (mm)<input type="number" min="0" step="any" data-hole-property="length" value="'+esc(value?.length??'')+'"></label>'+
   '<label class="field">Angle depuis +X (°)<input type="number" step="any" data-hole-property="angle" value="'+esc(value?.angle??0)+'"></label></div></div>';
 };
 const holeColumns=()=>data.plates.slice(0,Number(data.stack));
 function positionRows(editable){
  let positions;
  try{positions=editable?data.points.split(/\n/).filter(line=>line.trim()).map(line=>line.trim().split(/\s+/)):points();}
  catch{return '';}
  return '<div class="report-table bolt-position-table"><table><thead><tr><th>'+fastener+'</th><th>X (mm)</th><th>Y (mm)</th>'+holeColumns().map((_,i)=>'<th>Plaque '+(i+1)+' · trou</th>').join('')+'</tr></thead><tbody>'+
   positions.map((position,i)=>'<tr><th scope="row">'+(i+1)+'</th>'+[0,1].map((j)=>'<td>'+
    (editable?'<input type="number" step="any" aria-label="'+(j?'Y':'X')+' · '+fastener+' '+(i+1)+'" value="'+esc(String(position[j]??'').replace(',','.'))+'">':fmt(position[j],2))+
    '</td>').join('')+holeColumns().map((_,plate)=>'<td>'+holeSelect(i,plate)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 function bindVersions(){
  bindCalculationVersions(host,{read:()=>data,refresh:render,write:next=>{
   const previous=data;data=next;
   try{save();return true;}catch(error){data=previous;throw error;}
  }});
 }
 function render(){
  const c=data.cases[active];
  const presets=etaPresets(route,data.screwType,data.diameter);
  const presetField=(key,label,value,values,id)=>values.length?
   field(key,label,value).replace(' step=', ' list="'+id+'" step=')+
   '<datalist id="'+id+'">'+values.map(v=>'<option value="'+v+'"></option>').join('')+'</datalist>':
   field(key,label,value);
  const diameterSelect=()=>{
   const current=Number(data.diameter);
   const legacy=current>0&&!presets.diameters.includes(current)?option(current,fmt(current)+' · valeur enregistrée',true):'';
   return '<label class="field">Diamètre nominal (mm)<select data-key="diameter">'+
    option('','Sélectionner',!current)+legacy+presets.diameters.map(value=>
     option(value,fmt(value)+(route==='vis-tole'&&value===4.8?' · annexe 8 (JT2-3)':''),value===current)).join('')+'</select></label>';
  };
  const holeField=route==='vis-tole'
   ?field('hole',data.screwType==='Autoforeuse'?'Diamètre de perçage (mm) · si applicable':'Diamètre de préperçage (mm) · selon la vis',data.hole)
   :presetField('hole','Diamètre de perçage (mm)',data.hole,presets.holes,'eta-holes');
  const plateInput=(input,i)=>{
   if(variant)return '<fieldset class="bolt-plate" data-plate="'+i+'"><legend>Plaque '+(i+1)+(i===0?' · côté tête':'')+'</legend><div class="bolt-fields bolt-plate-fields">'+
    dimensions.map(([k,label])=>field(k,label,plateGeometry(data,i)[k])).join('')+
    presetField('thickness','Épaisseur du métal hors revêtement (mm)',input.thickness,presets.thickness[i]??[],'eta-thickness-'+i)+
    '<label class="field">Matériau<select data-key="material">'+Object.keys(etaGrades).map(m=>option(m,m,input.material===m)).join('')+'</select></label>'+
    '<label class="field">Nuance / classe ETA<input data-key="etaGrade" list="eta-grades-'+i+'" value="'+esc(input.etaGrade)+'"><datalist id="eta-grades-'+i+'">'+
    (etaGrades[input.material]??[]).map(g=>option(g,g,false)).join('')+'</datalist></label></div></fieldset>';
   const plate=plateProperties(input),preset=Boolean(plateCatalog[input.grade]);
   const properties=plateFields.filter(([key])=>key!=='thickness');
   const summary=preset?'<p class="bolt-plate-properties">'+esc(plate.material)+' · '+(plate.fy!=null?'f<sub>y</sub> '+fmt(plate.fy)+' / f<sub>u</sub> '+fmt(plate.fu)+' MPa':plate.thickness==null?'Renseigne l’épaisseur':plate.thickness<=0?'Épaisseur positive requise':'Épaisseur hors plage')+' · γ '+fmt(plate.gm1)+' / '+fmt(plate.gm2)+'</p>':'';
   return '<fieldset class="bolt-plate" data-plate="'+i+'"><legend>Plaque '+(i+1)+(data.stack==='3'&&i===1?' · centrale':'')+'</legend><div class="bolt-fields bolt-plate-fields">'+
    dimensions.map(([k,label])=>field(k,label,plateGeometry(data,i)[k])).join('')+
    '<label class="field">Nuance<select data-key="grade">'+['Personnalisé',...Object.keys(plateCatalog)].map(g=>option(g,g,(input.grade??'Personnalisé')===g)).join('')+'</select></label>'+
    field('thickness','Épaisseur (mm)',plate.thickness)+
    (preset?'':'<label class="field">Matériau<select data-key="material">'+['Acier','Inox','Aluminium'].map(m=>option(m,m,plate.material===m)).join('')+'</select></label>'+
     properties.map(([k,label])=>field(k,label,plate[k])).join(''))+'</div>'+summary+'</fieldset>';

  };
  if(tab===6){
   host.innerHTML=shell('<section class="panel" data-material-compatibility></section>');
   const plates=data.plates.slice(0,Number(data.stack)).map((input,i)=>{
    const plate=variant?input:plateProperties(input);
    const grade=variant?plate.etaGrade:plate.grade;
    return {label:'Plaque '+(i+1),material:materialFromAssembly(plate.material,grade),thickness:plate.thickness,
     description:[plate.material,grade==='Personnalisé'?'':grade,plate.thickness>0?plate.thickness+' mm':''].filter(Boolean).join(' · ')};
   });
   let quantity;
   try{quantity=points().length;}catch{}
   const type=route==='assemblages-rives'?'rivet':variant?'sheet':'metric';
   const size=data.diameter>0?(variant?'Ø '+data.diameter+' mm':'M'+data.diameter):'';
   const description=[variant?(data.screwType??fastener):'Vis métrique',size,
    variant?(etaReady()?data.product:''):data.grade,quantity?quantity+' '+plural:''].filter(Boolean).join(' · ');
   mountMaterialCompatibility(host.querySelector('[data-material-compatibility]'),{
    storage:storage+':compatibilite',
    assembly:{plates,fastener:{type,description,diameter:data.diameter,quantity,
     grip:plates.every(p=>p.thickness>0)?plates.reduce((total,p)=>total+Number(p.thickness),0):null,
     material:variant?'':materialFromAssembly('',data.grade)}}
   });
   return;
  }
  if([0,1,2,4,5,7].includes(tab)){
   const panes={
    0:()=>'<h2>Situation générale</h2>'+field('name','Référence / nom',data.name,'text')+'<label class="field">Description et situation sur le projet<textarea data-key="situation">'+esc(data.situation)+'</textarea></label>'+
     '<label class="field">Image de la situation<input type="file" data-situation-image accept="image/png,image/jpeg,image/webp"></label>'+
     (data.situationImage?field('situationCaption','Légende de l’image',data.situationCaption,'text')+situationFigure()+
      '<button type="button" data-clear-situation-image>Retirer l’image</button>':''),
    1:actionPane,
    2:()=>'<h2>Cas de charge ELU / ELS</h2>'+combinationGrid(data.actions,data.cases)+'<p>Saisis les efforts de calcul déterminants de chaque cas dans Géométrie et fixations. La grille documente la combinaison, puis les efforts saisis sont utilisés directement.</p>',
    4:()=>(variant?'<p>'+etaNotice+'</p>':'')+plausibilityMarkup(attestation())+(validationFor(attestation())?reportButtons('data-print',{archive:Boolean(project?.id)}):''),
    7:()=>'<h2>Notes</h2><div data-tool-notes></div>',
    5:()=>project?'<div data-annex></div>':'<p>Sélectionne un projet pour joindre des annexes.</p>'
   };
   host.innerHTML=shell('<section class="panel">'+panes[tab]()+'<p role="status"></p></section>');
   bindVersions();
   mountToolNotes(host.querySelector('[data-tool-notes]'),project,annexId,tool,studyNoteTitle(data.number,data.name));
   const annex=host.querySelector('[data-annex]');
   if(annex)mountAnnexes(annex,project.id,annexId).catch(error=>{if(annex.isConnected)annex.textContent=error.message;});
   return;
  }
  host.innerHTML=shell('<div class="facade-editor bolt-workspace-grid"><section class="panel bolt-input"><h2>'+heading+'</h2>'+
   '<section class="bolt-input-group"><h3>Montage</h3><p>Les coordonnées des fixations et des bords de chaque plaque se mesurent dans le même repère X/Y.</p><div class="bolt-fields">'+
   '<label class="field">Plans de cisaillement<select data-key="stack">'+
   [['2','1 plan · 2 plaques'],['3','2 plans · 3 plaques']].map(([value,label])=>option(value,label,data.stack===value)).join('')+'</select></label></div></section>'+
   (variant?'<section class="bolt-input-group"><h3>Fixation et référence ETA</h3><div class="bolt-fields">'+
   (route==='vis-tole'?select('screwType','Type de vis',['Autoforeuse','Vis à tôle']):'')+
   diameterSelect()+holeField+'</div></section>':
   '<section class="bolt-input-group"><h3>Vis et perçage</h3><div class="bolt-fields bolt-fastener-fields">'+
   '<div class="bolt-diameter-field"><label class="field">Diamètre de la vis<select data-key="diameter">'+(String(data.diameter)==='7'?[...diameters,'7']:diameters).map(d=>option(d,'M'+d,String(data.diameter)===d)).join('')+'</select></label>'+
   '<label class="check bolt-thread"><input type="checkbox" data-key="thread" '+(data.thread?'checked':'')+'> <span>Filetage dans le plan de cisaillement</span></label></div>'+
   field('hole','Diamètre des trous (mm)',data.hole)+select('grade','Classe acier / inox',Object.keys(grades))+field('gamma','γM2',data.gamma)+'</div></section>')+
   '<section class="bolt-input-group"><h3>Plaques</h3>'+data.plates.slice(0,Number(data.stack)).map(plateInput).join('')+'</section>'+
   '<section class="bolt-input-group"><h3>Disposition des '+plural+'</h3>'+select('layout','Type de disposition',['Trame','Coordonnées'])+
   (data.layout==='Trame'?'<div class="bolt-fields" data-grid>'+gridFields.map(([k,label])=>field(k,label,data.grid[k])).join('')+
    '</div><div data-grid-fixings>'+positionRows(false)+'</div>':
    '<div data-points>'+positionRows(true)+'<button data-point-add>Ajouter une fixation</button><button data-point-remove>Retirer la dernière fixation</button></div>')+
   '</section><section class="bolt-input-group"><h3>Efforts déterminants</h3>'+casePicker()+'<div data-load><div class="bolt-fields">'+loads.map(([k,label])=>field(k,label,c[k])).join('')+
   '</div></div></section>'+
   '<p role="status"></p></section><section class="bolt-reference bolt-sticky-plan"><div data-out></div></section></div>'+
   (variant?'<section class="panel eta-panel"><div data-eta-choices></div><div data-eta-selection></div>'+
    '<p><a href="'+eta[1]+'" target="_blank" rel="noopener">'+eta[0]+'</a></p>'+
    '<details'+(etaManualOpen?' open':'')+'><summary>Saisie manuelle ou coefficient national</summary><div class="bolt-fields">'+
   field('product','Produit / référence fabricant',data.product,'text')+field('etaReference','Annexe / ligne du tableau',data.etaReference,'text')+
   field('etaShear','V Rk du montage (kN / fixation)',data.etaShear)+field('etaTension','N Rk du montage (kN / fixation)',data.etaTension)+
   field('etaGamma','Coefficient partiel γM applicable',data.etaGamma)+'</div><p>'+etaNotice+'</p>'+
    '<button type="button" data-confirm-eta>Confirmer la ligne ETA pour ce montage</button></details>'+
    '<p role="status" data-eta-status></p></section>':'')+
   '<div class="bolt-reference" data-bolt-results></div><details class="panel bolt-card"><summary>Hypothèses de calcul</summary>'+(variant?'<p>'+etaNotice+' La répartition suppose des fixations de même raideur et une traction directe uniforme.</p>':assumptions)+'</details>');
  bindVersions();
  refresh();
 }
 host.oninput=event=>{
  if(!event.target.matches('[data-slot-progress]'))return;
  const panel=event.target.closest('[data-slot-simulation]');
  const fraction=event.target.valueAsNumber/100;
  panel.querySelector('[data-slot-moving]').setAttribute('transform','translate('+panel.dataset.dx*fraction+' '+panel.dataset.dy*fraction+')');
  const detail=panel.querySelector('[data-slot-detail]');
  detail.setAttribute('cx',165-detail.dataset.shift*fraction);
  panel.querySelectorAll('[data-slot-contact]').forEach(mark=>mark.setAttribute('visibility',fraction===1?'visible':'hidden'));
  panel.querySelector('[data-slot-position]').textContent=fmt(panel.dataset.travel*fraction,2)+' mm · '+(fraction===1?'Premier contact en bout d’oblong':fraction===0?'Position centrée':'Avant le contact');
 };
 host.onkeydown=event=>{
  if(event.key==='Enter'&&event.target.matches('[data-plan-dim]')){
   event.preventDefault();
   event.target.blur();
  }
 };
 host.onchange=async event=>{
  const input=event.target;
  if(input.dataset.planDim){
   const value=input.valueAsNumber,key=input.dataset.planDim,plate=plateGeometry(data,viewPlate);
   if(!Number.isFinite(value)||value<=0){refresh();return;}
   if(key==='width'||key==='height')data.plates[viewPlate][key]=value;
   if(key==='edgeX')data.grid.startX=plate.originX+value;
   if(key==='edgeY')data.grid.startY=plate.originY+value;
   if(key==='spanX')data.grid.pitchX=value/(data.grid.columns-1);
   if(key==='spanY')data.grid.pitchY=value/(data.grid.rows-1);
   if(key==='rightEdge')data.plates[viewPlate].width=points().at(-1)[0]-plate.originX+value;
   if(key==='topEdge')data.plates[viewPlate].height=points().at(-1)[1]-plate.originY+value;
   save();render();return;
  }
  if(input.hasAttribute('data-situation-image')){
   const file=input.files?.[0];
   if(!file||readingSituationImage)return;
   const previous=data.situationImage;
   readingSituationImage=true;
   try{
    data.situationImage=await prepareCoverImage(file);
    save();
    if(tab===0&&host.isConnected)render();
   }catch(error){
    data.situationImage=previous;
    const status=host.querySelector('[role=status]');
    if(status)status.textContent=error.message||'Impossible d’enregistrer l’image.';
   }finally{readingSituationImage=false;input.value='';}
   return;
  }
  if(input.matches('[data-view-plate],[data-view-cut],[data-view-forces]')){
   if(input.matches('[data-view-plate]')){viewPlate=Number(input.value);viewCut=null;}
   if(input.matches('[data-view-cut]'))viewCut=input.value;
   if(input.matches('[data-view-forces]'))showForces=input.checked;
   const selector='[data-view-'+(input.matches('[data-view-plate]')?'plate':input.matches('[data-view-cut]')?'cut':'forces')+']';
   refresh();
   host.querySelector(selector)?.focus();
   return;
  }
  if(input.matches('[data-result-case]')){active=Number(input.value);render();return;}
  if(input.dataset.siaAction){
   const action=available.find(a=>a.id===input.dataset.siaAction);
   if(input.checked)data.actions.push(action);
   else{
    data.actions=data.actions.filter(a=>a.id!==action.id);
    for(const c of data.cases){delete c.terms[action.id];if(c.leading===action.id)c.leading='';}
   }
   save();return;
  }
  const caseRow=input.closest('tr[data-case]');
  if(caseRow){
   const c=data.cases.find(c=>c.id===caseRow.dataset.case);
   if(input.hasAttribute('data-case-name'))c.name=input.value.trim()||'Cas de charge';
   if(input.hasAttribute('data-case-state')){c.state=input.value;if(!validModes(c.state).includes(c.siaMode))c.siaMode='manual';}
   if(input.hasAttribute('data-sia-mode'))c.siaMode=input.value;
   if(input.hasAttribute('data-case-leading'))c.leading=input.value;
   if(input.hasAttribute('data-sia-favourable'))c.favourable=input.checked;
   if(input.hasAttribute('data-factor'))c.terms[input.dataset.factor]=input.value;
   save();render();return;
  }
  if(input.name==='review')return;
  if(input.dataset.holeProperty){
   const editor=input.closest('[data-hole-editor]');
   const i=Number(editor.dataset.holeEditor),plate=Number(editor.dataset.holePlate),key=holeKey(i);
   const value=slot(plate,i);
   const values=(data.holeByPlate??={})[key]??=data.plates.map((_,index)=>slot(index,i));
   if(input.dataset.holeProperty==='type'){
    values[plate]=input.value==='round'?null:value??{angle:0,length:null};
    const fields=editor.querySelector('[data-slot-field]');
    fields.hidden=!values[plate];
    fields.querySelector('[data-hole-property="angle"]').value=values[plate]?.angle??0;
    fields.querySelector('[data-hole-property="length"]').value=values[plate]?.length??'';
   }else if(value)values[plate]={...value,[input.dataset.holeProperty]:Number.isFinite(input.valueAsNumber)?input.valueAsNumber:null};
   save();refresh();return;
  }
  const key=input.dataset.key;
  if(input.closest('[data-points]')){
   const fields=[...host.querySelectorAll('[data-points] tbody tr')];
   data.points=fields.map(row=>[...row.querySelectorAll('td:nth-child(2) input,td:nth-child(3) input')].map(i=>i.value||'?').join(' ')).join('\n');
   save();refresh();return;
  }
  if(!key)return;
  const plate=input.closest('[data-plate]');
  const target=plate?data.plates[Number(plate.dataset.plate)]:input.closest('[data-grid]')?data.grid:input.closest('[data-load]')?data.cases[active]:data;
  if(variant&&key==='material'&&target.material!==input.value)delete target.etaGrade;
  if(route==='vis-tole'&&key==='screwType'&&data.screwType!==input.value){
   if(!etaPresets(route,input.value).diameters.includes(Number(data.diameter)))data.diameter=null;
   data.hole=null;
  }
  target[key]=input.type==='checkbox'?input.checked:input.type==='number'?(input.value===''?null:input.valueAsNumber):variant&&key==='diameter'?(Number(input.value)||null):input.value;


  host.querySelector('[role=status]:not([data-eta-status])').textContent='';
  save();
  if(input.closest('[data-grid]'))host.querySelector('[data-grid-fixings]').innerHTML=positionRows(false);
  if(variant&&['material','diameter','screwType'].includes(key)||key==='stack'||key==='layout'||plate&&(key==='grade'||key==='thickness'&&plateCatalog[target.grade])){render();return;}
  refresh();
 };
 host.onclick=async event=>{
  const b=event.target.closest('button');
  if(b?.hasAttribute('data-eta-preview')){
   previewAnnex=Number(b.dataset.etaPreview);
   const choices=host.querySelector('[data-eta-choices]');
   choices.innerHTML=etaChoices();
   choices.querySelector('[data-eta-preview="'+previewAnnex+'"]')?.focus({preventScroll:true});
   return;
  }
  if(b?.hasAttribute('data-select-eta')){
   const selected=suggestions()[Number(b.dataset.selectEta)];
   if(!selected)return;
   previewAnnex=selected.annex;
   Object.assign(data,{product:selected.product,etaReference:etaReferenceText(selected),etaShear:selected.v,etaTension:selected.n,etaGamma:etaCanConfirm()?data.etaGamma:recommendedGamma});
   delete data.etaBasis;
   if(etaCanConfirm()){
    try{const p=points();calculate(modelFor(p),p,data.cases[active]);data.etaBasis=etaBasis();}
    catch{/* Le plan affiche le diagnostic et les valeurs restent à confirmer. */}
   }
   save();render();
   host.querySelector('[data-select-eta="'+b.dataset.selectEta+'"]')?.focus({preventScroll:true});
   return;
  }
  if(b?.hasAttribute('data-confirm-eta')){
   etaManualOpen=true;
   const status=host.querySelector('[data-eta-status]');
   try{
    if(data.stack!=='2')throw Error('La vérification ETA intégrée couvre les montages à deux plaques. Les efforts et aires restent disponibles pour trois plaques.');
    const p=points(),model=modelFor(p);
    if(hasSlots(model))throw Error('Les résistances ETA pour les trous oblongs restent à vérifier séparément.');
    calculate(model,p,data.cases[active]);
    if(!data.plates.slice(0,2).every(plate=>plate.thickness>0&&plate.etaGrade?.trim()))
     throw Error('Renseigne l’épaisseur et la nuance des deux plaques.');
    if(!data.product?.trim()||!data.etaReference?.trim()||
     ![data.etaShear,data.etaTension,data.etaGamma].every(v=>Number.isFinite(v)&&v>0)||data.etaGamma<1)
     throw Error('Renseigne le produit, l’annexe, les deux résistances caractéristiques et le coefficient partiel.');
    data.etaBasis=etaBasis();save();render();
   }catch(error){status.textContent=error.message;}
   return;
  }
  if(b?.hasAttribute('data-clear-situation-image')){
   const previous=data.situationImage,caption=data.situationCaption;
   delete data.situationImage;delete data.situationCaption;
   try{save();render();}
   catch(error){
    data.situationImage=previous;data.situationCaption=caption;
    host.querySelector('[role=status]').textContent=error.message;
   }
   return;
  }
  if(b?.dataset.wind){
   const key=b.dataset.wind,action=available.find(a=>a.id===key);
   if(!action)return;
   if(data.actions.some(a=>a.id===key)){
    data.actions=data.actions.filter(a=>a.id!==key);
    for(const c of data.cases){delete c.terms[key];if(c.leading===key)c.leading='';}
   }else data.actions.push(action);
   save();render();return;
  }
  if(b?.hasAttribute('data-governing-plate')){
   viewPlate=Number(b.dataset.governingPlate);
   viewCut=b.dataset.governingCut;
   refresh();
   host.querySelector('[data-out]')?.scrollIntoView({block:'center',behavior:'smooth'});
   host.querySelector('[data-view-cut]')?.focus({preventScroll:true});
   return;
  }
  if(b?.dataset.cutId){
   const scroller=b.closest('.bolt-sections'),offset=scroller.scrollTop;
   viewCut=b.dataset.cutId;refresh();
   const list=host.querySelector('.bolt-sections');
   list.scrollTop=offset;
   list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
   return;
  }
  if(b?.hasAttribute('data-bolt-tab')){tab=Number(b.dataset.boltTab);render();return;}
  if(b?.matches('[data-add-case],[data-delete-case],[data-factor-preset]')){
   if(b.hasAttribute('data-add-case')){
    data.cases.push({...sampleCase,...(variant?noLoad:{}),...newLoadCase(data.cases,b.dataset.addCase,crypto.randomUUID())});
   }else if(b.hasAttribute('data-delete-case')){
    if(data.cases.length===1){host.querySelector('[role=status]').textContent='Conserve au moins un cas.';return;}
    data.cases=data.cases.filter(c=>c.id!==b.dataset.deleteCase);active=Math.min(active,data.cases.length-1);
   }else{
    const c=data.cases.find(c=>c.id===b.closest('[data-case]').dataset.case);
    const action=data.actions.find(a=>a.id===b.dataset.factorPreset),factor=factorFor(action,c);
    if(factor!=null)c.terms[action.id]=factor;
   }
   save();render();return;
  }
  if(!b?.matches('[data-print],[data-point-add],[data-point-remove]'))return;
  const status=host.querySelector('[role=status]');
  try{
   if(b.matches('[data-point-add],[data-point-remove]')){
    const lines=data.points.split(/\n/).filter(line=>line.trim());
    if(b.matches('[data-point-add]'))lines.push('0 0');
    else if(lines.length>1){lines.pop();const key=holeKey(lines.length);if(data.holes)delete data.holes[key];if(data.holeByPlate)delete data.holeByPlate[key];if(data.slotLengths)delete data.slotLengths[key];}
    data.points=lines.join('\n');save();render();return;
   }
   if(readingSituationImage)throw Error('Attends la fin du chargement de l’image.');
   const p=points();
   if(pendingActions().length||!validationFor(attestation()))throw Error('Valide le contrôle de plausibilité avant l’impression.');
   const model=modelFor(p),slotCase=hasSlots(model);
   const all=data.cases.map(c=>{
    const r=calculate(model,p,c);
    return variant?'<h3>'+esc(c.name)+'</h3>'+table([fastener,'Vx (kN)','Vy (kN)','V (kN)','N (kN)'],
     r.rows.map(v=>[v.i+1,fmt(v.vx),fmt(v.vy),fmt(v.v),fmt(r.tension)]))+etaRatios(r,c.state):results(c,r);
   }).join('');
   const geometry=table(['Paramètre','Valeur'],[
    [fastener,variant?[(data.screwType??fastener),fmt(data.diameter,2)+' mm',data.product,data.etaReference].filter(Boolean).join(' · '):'M'+data.diameter+' · '+data.grade],
    ['Plans de cisaillement',Number(data.stack)-1],
    ['Diamètre de perçage (mm)',data.hole??'—'],
    ...(variant?[]:[['γM2',data.gamma],['Filetage dans le plan',data.thread?'Oui':'Non']])
   ]);
   const plates=table(['Plaque','Largeur X (mm)','Longueur Y (mm)','Origine X / Y (mm)','Matériau','Nuance','Épaisseur (mm)'],
    holeColumns().map((plate,i)=>{const g=plateGeometry(data,i),properties=plateProperties(plate);
     return [i+1,g.width,g.height,g.originX+' / '+g.originY,properties.material??plate.material,
      (variant?plate.etaGrade:properties.grade)||'—',plate.thickness??'—'];
    }));
   const coords=table([fastener,'X (mm)','Y (mm)',...holeColumns().map((_,i)=>'Trou · P'+(i+1))],
    p.map(([x,y],i)=>[i+1,x,y,...holeColumns().map((_,plate)=>holeLabel(i,plate))]));
   const cases=table(['Cas','État',...loads.map(([,label])=>label)],data.cases.map(c=>[c.name,c.state,
    ...loads.map(([k])=>['vx','vy','n','m','t'].includes(k)?reportLoad(c[k]):c[k])]));
   const actions=data.actions.length?table(['Action','Valeur de référence','Source'],data.actions.map(a=>[a.name,reportLoad(a.value,a.unit),a.source??'—'])):
    '<p>Charges saisies directement dans les cas de charge.</p>';
   const combinations=data.actions.length?table(['Cas','État',...data.actions.map(a=>a.name)],data.cases.map(c=>[c.name,c.state,...data.actions.map(a=>c.terms[a.id]??'—')])):'';
   const notes=project?await toolNotesMarkup(project,annexId,tool,studyNoteTitle(data.number,data.name)):'';
   const annexes=project?await annexMarkup(project.id,annexId):'';
   printReport(project??{},data.name||tool,reportSection(tabs[0],'<p>'+esc(data.situation)+'</p>'+situationFigure())+
    reportSection(tabs[1],actions)+reportSection(tabs[2],combinations+cases)+
    reportSection(tabs[3],geometry+plates+assemblyViews(model,p,fastener)+coords+'<h3>Résultats par cas de charge</h3>'+
     (variant?'<p>'+etaNotice+'</p>':assumptions)+(slotCase?'<p>'+slotAssumption+'</p>':'')+all)+
    notes+annexes+reportSection(tabs[4],'<p>Attestation enregistrée.</p>'),
    {record:data,archive:b.hasAttribute('data-archive-report')?{button:b,context:attestation(),validation:validationFor(attestation())}:null});

  }catch(error){status.textContent=error.message;}
 };
 render();
 if(printRequested){
  history.replaceState(history.state,'','#'+route);
  host.querySelector('[data-print]')?.click();
 }
}

