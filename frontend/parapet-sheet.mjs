import {mountToolNotes,toolNotesMarkup} from './personal-notes.mjs';
import {storedSheetResult} from './sheet-result-store.mjs';
import {reactionDiagram,bindReactionDiagram} from './parapet-reactions.mjs';
import {bindCalculationVersions} from './calculation-versions.mjs';
import {materialForms,materialReference} from './sections/materials.mjs';
import {materialGrade} from './profile-studio/material-grades.js';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,attestationText} from './plausibility.mjs';
import {esc,table,reportButtons,printReport,reportSection} from './facade-report.mjs';
import {factorFor,validModes} from './sia260-factors.mjs';
import {bindCassetteField,cassetteFieldMarkup} from './cassette-results.mjs?v=inspection-pic';
import {parapetMeshes,parapetContactBands} from './parapet-solver.mjs?v=solveur-disque';
import {windTable,combinationGrid,newLoadCase} from './charge-tables.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const defaults={
 width:903.5,left:100,right:125.4,slope:5,leftAngle:85,rightAngle:95,
 lip:0,lipAngle:30,radius:2,length:1000,thickness:2,material:'EN AW-5005',
 top:'100; 651,5',front:'95,4',rear:'',rows:3,start:50,end:50,distribution:'',wind:'',dripLength:15,dripAngle:45,dripRadius:3,dripAnchor:false,screwDiameter:'',washerDiameter:'',strengthForms:{},strengthCertificates:{}
};
const labels={
 width:'Dessus · longueur en pente (mm)',left:'Retour arrière (mm)',right:'Retour avant (mm)',
 slope:'Pente descendante du dessus (°)',leftAngle:'Angle arrière (°)',rightAngle:'Angle avant (°)',
 lip:'Petit retour droit (mm)',lipAngle:'Angle du petit retour (°)',radius:'Rayon intérieur des plis (mm)',
 dripLength:'Retour de la goutte pendante (mm)',dripAngle:'Angle de la goutte pendante (°)',dripRadius:'Rayon intérieur de la goutte pendante (mm)',
 dripSupportLength:'Longueur de chaque appui dans la profondeur (mm)',
 length:'Longueur de la tôle (mm)',thickness:'Épaisseur (mm)',top:'Axes des vis sur le dessus depuis le pli arrière (mm)',
 front:'Axes des vis sur le retour avant depuis le pli (mm)',rear:'Axes des vis sur le retour arrière depuis le pli (mm)',
 screwDiameter:'Diamètre nominal de la vis (mm)',washerDiameter:'Diamètre extérieur de la rondelle (mm)',
 rows:'Nombre de rangées',start:'Retrait au premier axe (mm)',end:'Retrait au dernier axe (mm)',
 distribution:'Axes de rangée personnalisés (mm)',wind:'Succion caractéristique (kN/m²)'
};
const list=value=>String(value??'').split(';').map(item=>item.trim()).filter(Boolean).map(item=>Number(item.replace(',','.')));
const fmt=value=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2}).format(value);
const displacementFormat=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
const force=value=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3}).format(Math.abs(value)<.5?0:value/1000);
const diameterText=value=>value>0?fmt(value)+' mm':'à renseigner';
const rad=value=>value*Math.PI/180;
const supportLabel=d=>!d.dripAnchor?'Sans appui dans le pli':d.dripSupportMode==='local'?
 (Number(d.dripSupportLength)>0?'Appuis ponctuels de '+fmt(d.dripSupportLength)+' mm centrés sur les rangées de vis':'Appuis ponctuels centrés sur les rangées de vis · longueur à renseigner'):'Appui continu sur toute la profondeur';
const move=([x,y],distance,angle)=>[x+distance*Math.cos(rad(angle)),y+distance*Math.sin(rad(angle))];

function freeAxis(length,positions){
 const stops=[0,...positions.filter(x=>x>0&&x<length).sort((a,b)=>a-b),length];
 let start=0,end=0;
 for(let i=1;i<stops.length;i++){
  if(stops[i]-stops[i-1]>end-start)[start,end]=[stops[i-1],stops[i]];
 }
 return (start+end)/2;
}

function geometry(d){
 const a=[0,0],b=move(a,d.width,d.slope),rearAngle=d.slope+d.leftAngle,frontAngle=d.slope+180-d.rightAngle;
 const rear=move(a,d.left,rearAngle),front=move(b,d.right,frontAngle);
 const path=[rear,a,b,front];
 const lipTip=d.lip>0?move(front,d.lip,frontAngle-180+d.lipAngle):null;
 const faces=[
  ['Dessus',a,d.width,+d.slope,list(d.top)],
  ['Avant',b,d.right,frontAngle,list(d.front)],
  ['Arrière',a,d.left,rearAngle,list(d.rear)]
 ];
 const custom=list(d.distribution);
 const validRows=Number.isInteger(Number(d.rows))&&d.rows>=0&&d.rows<=200&&d.start>=0&&d.end>=0;
 const rows=custom.length?custom:!validRows?[]:Array.from({length:d.rows},(_,i)=>
  d.rows===1?Number(d.start):Number(d.start)+i*(d.length-d.start-d.end)/(d.rows-1));
 const issues=[];
 for(const [face,,length,,axes] of faces){
  const field={Dessus:'top',Avant:'front','Arrière':'rear'}[face];
  const seen=new Set();
  axes.forEach((x,i)=>{
   const prefix=face+' · vis '+(i+1)+' — ';
   if(!Number.isFinite(x))issues.push({field,i,message:prefix+'la position doit être un nombre en mm.'});
   else if(x<0||x>length)issues.push({field,i,message:prefix+fmt(x)+' mm est hors de la face. Position possible de 0 à '+fmt(length)+' mm.'});
   else if(seen.has(x))issues.push({field,i,message:prefix+'deux vis occupent le même axe à '+fmt(x)+' mm.'});
   seen.add(x);
  });
 }
 const rowInSheet=x=>Number.isFinite(x)&&x>=0&&x<=d.length;
 const rowsOrdered=rows.every((x,i)=>rowInSheet(x)&&(i===0||x>rows[i-1]));
 if(!validRows||!rowsOrdered)issues.push({field:custom.length?'distribution':!validRows?'rows':(d.start>d.length||d.start<0?'start':'end'),message:'Rangées de vis — vérifier le nombre, les retraits et les axes. Les positions doivent être distinctes, croissantes et comprises entre 0 et '+fmt(d.length)+' mm.'});
 const radius=Math.max(0.1,d.dripRadius)+d.thickness/2;
 const turn=180-Math.min(175,Math.max(5,d.dripAngle));
 const center=move(rear,radius,rearAngle-90);
 const arc=Array.from({length:25},(_,i)=>move(center,radius,rearAngle+90-turn*i/24));
 const tip=move(arc.at(-1),Math.max(0,d.dripLength),rearAngle-turn);
 const contact=move(center,Math.max(0,d.dripRadius),rearAngle+90-turn/2);
 const insert=[move(contact,Math.max(8,Math.min(35,d.left)),rearAngle+180),contact];
 const drip=[...arc,tip];
 const segments=[
  ...drip.slice(1).map((point,i)=>({a:point,b:drip[i],axes:[]})).reverse(),
  {a:rear,b:a,axes:faces[2][4].map(x=>d.left-x),face:'Arrière',reverse:true},
  {a,b,axes:faces[0][4],face:'Dessus'},
  {a:b,b:front,axes:faces[1][4],face:'Avant'},
  ...(lipTip?[{a:front,b:lipTip,axes:[]}]:[])
 ];
 const anchor=d.dripAnchor?{point:arc[12],normal:[Math.cos(rad(rearAngle+90-turn/2)),0,-Math.sin(rad(rearAngle+90-turn/2))],
  mode:d.dripSupportMode??'continuous',length:d.dripSupportLength}:null;
 let contactBands=[];
 if(rowsOrdered){
  try{contactBands=parapetContactBands(anchor,rows,Number(d.length));}
  catch(error){issues.push({field:rows.length?'dripSupportLength':'rows',message:error.message});}
 }
 const validFastener=(d.screwDiameter===""||d.screwDiameter>0)&&(d.washerDiameter===""||d.washerDiameter>0)&&
  (!d.screwDiameter||!d.washerDiameter||d.washerDiameter>=d.screwDiameter);
 const drawableSection=d.width>0&&d.left>=0&&d.right>=0&&
  [...path,...drip,...insert,...(lipTip?[lipTip]:[])].every(p=>p.every(Number.isFinite));
 const drawable=drawableSection&&d.length>0&&Number.isFinite(Number(d.length));
 if(!drawable){
  for(const key of ['width','length','left','right','slope','rightAngle','leftAngle','dripAngle','dripRadius','dripLength','thickness']){
   if(!Number.isFinite(Number(d[key]))||(['width','length'].includes(key)&&d[key]<=0)||(['left','right'].includes(key)&&d[key]<0))
    issues.push({field:key,message:labels[key]+' — valeur à corriger pour afficher la géométrie.'});
  }
 }
 if(!(d.dripLength>=0&&d.dripAngle>=5&&d.dripAngle<=175&&d.dripRadius>0&&d.thickness>0))
  issues.push({message:'Pour le calcul, vérifier l’épaisseur, le rayon et la longueur de la goutte pendante ainsi que son angle (5 à 175°).'});
 return {path,faces,rows,valid:!issues.length,issues,drawableSection,drawable,rowsOrdered,validFastener,drip,insert,segments,anchor,contactBands,lipTip};
}

function dimension(key, x, y, text, title, index){
 const width=Math.max(48,text.length*8+16);
 return '<g role="button" tabindex="0" aria-label="'+esc(title+', '+text)+'" data-parapet-dimension="'+key+'"'+
  (index==null?'':' data-axis-index="'+index+'"')+' transform="translate('+x+' '+y+')" style="cursor:text">'+
  '<title>'+esc(title)+'</title><rect x="'+(-width/2)+'" y="-13" width="'+width+'" height="26" rx="3" fill="white" opacity=".94"/>'+
  '<text text-anchor="middle" dominant-baseline="central" fill="#125980" font-size="15" font-weight="650">'+esc(text)+'</text></g>';
}

function draw(d,g){
 const outline=[...g.path,...g.drip,...(g.lipTip?[g.lipTip]:[])];
 const xs=outline.map(([x])=>x),ys=outline.map(([,y])=>y);
 const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(1,Math.max(...xs)-x0),h=Math.max(1,Math.max(...ys)-y0);
 const scale=Math.min(620/w,175/h);
 const project=([x,y])=>[420+(x-x0-w/2)*scale,122+(y-y0)*scale];
 const points=[...g.path,...(g.lipTip?[g.lipTip]:[])].map(p=>project(p).join(',')).join(' ');
 const [rear,a,b,front]=g.path.slice(-4).map(project);
 const line=(x1,y1,x2,y2)=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="#77939a"/>';
 const value=(key,x,y,unit='mm')=>dimension(key,x,y,fmt(d[key])+' '+unit,labels[key]);
 const overallY=42;
 const overall= line(a[0],a[1],a[0],overallY)+line(b[0],b[1],b[0],overallY)+line(a[0],overallY,b[0],overallY)+
  value('width',(a[0]+b[0])/2,overallY);
 const returnDimension=(key,from,to,side)=>{
  const x=(side<0?Math.min(from[0],to[0]):Math.max(from[0],to[0]))+45*side;
  return line(from[0],from[1],x,from[1])+line(to[0],to[1],x,to[1])+line(x,from[1],x,to[1])+
   value(key,x,(from[1]+to[1])/2);
 };
 const marks=g.faces.flatMap(([label,start,length,angle,axes],face)=>axes.map((x,index)=>{
  if(!Number.isFinite(x)||x<0||x>length)return '';
  const [cx,cy]=project(move(start,x,angle));
  const labelX=face===0?cx:cx+(face===1?-55:55);
  const labelY=face===0?80+(index%2)*25:cy;
  return line(cx,cy,labelX,labelY)+'<circle cx="'+cx+'" cy="'+cy+'" r="5" fill="#b80e2a"/>'+
   dimension(['top','front','rear'][face],labelX,labelY,fmt(x)+' mm',label+' · vis '+(index+1),index);
 })).join('');
 const detail=(key,name,x,y,unit)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="#365662" font-size="13">'+name+'</text>'+value(key,x,y+20,unit);
 const foldDetails=detail('slope','Pente du dessus',500,332,'°')+detail('radius','Rayon des plis',685,332,'mm')+
  detail('lip','Petit retour droit',500,392,'mm')+detail('lipAngle','Angle du petit retour',685,392,'°');
 return '<svg role="group" aria-label="Coupe et cotes modifiables" style="display:block;width:100%;background:#f0f5f6" viewBox="0 0 840 445">'+
  '<polyline points="'+points+'" fill="none" stroke="#173942" stroke-width="2" stroke-linejoin="round"/>'+
  dripLines(d,g,project)+overall+returnDimension('left',a,rear,-1)+returnDimension('right',b,front,1)+marks+foldDetails+value('leftAngle',a[0]+43,a[1]+30,'°')+value('rightAngle',b[0]-44,b[1]+30,'°')+
  '<g transform="translate(115 310) scale(.82)">'+dripDetail(d,g)+'</g></svg>';
}

function dripLines(d,g,project){
 const points=path=>path.map(p=>project(p).join(',')).join(' ');
 const [cx,cy]=project(g.insert[1]);
 return '<polyline points="'+points(g.drip)+'" fill="none" stroke="#173942" stroke-width="2.5" stroke-linejoin="round"/>'+
  (d.dripAnchor?'<polyline points="'+points(g.insert)+'" fill="none" stroke="#a9730e" stroke-width="3"/>'+
   '<circle cx="'+cx+'" cy="'+cy+'" r="4" fill="#a9730e"><title>'+esc(supportLabel(d))+'</title></circle>':'');
}

function dripDetail(d,g){
 const outline=[...g.drip,...g.insert];
 const xs=outline.map(([x])=>x),ys=outline.map(([,y])=>y);
 const minX=Math.min(...xs),minY=Math.min(...ys);
 const scale=Math.min(100/Math.max(1,Math.max(...xs)-minX),85/Math.max(1,Math.max(...ys)-minY));
 const project=([x,y])=>[52+(x-minX)*scale,28+(y-minY)*scale];
 const [x,y]=project(g.drip[0]);
 const [tx,ty]=project(g.drip.at(-1));
 return '<g aria-label="Détail de la goutte pendante"><rect width="330" height="155" rx="5" fill="#e4edef"/><text x="12" y="19" fill="#173942" font-size="14">Goutte pendante</text>'+
  '<path d="M'+project(move(g.drip[0],8,Number(d.slope)+d.leftAngle+180)).join(' ')+' L'+x+' '+y+'" fill="none" stroke="#173942" stroke-width="2.5"/>'+
  dripLines(d,g,project)+'<path d="M'+tx+' '+ty+'H198" fill="none" stroke="#77939a"/>'+
  dimension('dripLength',250,38,fmt(d.dripLength)+' mm',labels.dripLength)+
  dimension('dripAngle',250,77,fmt(d.dripAngle)+' °',labels.dripAngle)+
  dimension('dripRadius',250,116,'R '+fmt(d.dripRadius)+' mm',labels.dripRadius)+'</g>';
}

function drawRows(d,g){
 const profile=[...g.path,...g.drip,...(g.lipTip?[g.lipTip]:[])];
 const degrees=rad(28);
 const raw=([x,y],z)=>[x*Math.cos(degrees)+z*Math.cos(degrees),y+.37*x-.48*z];
 const corners=[...profile.flatMap(p=>[raw(p,0),raw(p,d.length)])];
 const minX=Math.min(...corners.map(p=>p[0])),maxX=Math.max(...corners.map(p=>p[0]));
 const minY=Math.min(...corners.map(p=>p[1])),maxY=Math.max(...corners.map(p=>p[1]));
 const scale=Math.min(620/(maxX-minX),275/(maxY-minY||1));
 const project=(p,z)=>{const [x,y]=raw(p,z);return [110+(x-minX)*scale,90+(y-minY)*scale];};
 const point=(p,z)=>project(p,z).join(',');
 const polygons=g.segments.slice().reverse().map(({a,b,face})=>'<polygon points="'+[point(a,0),point(b,0),point(b,d.length),point(a,d.length)].join(' ')+
  '" fill="'+(face==='Dessus'?'#c8e1e8':'#e4f0f2')+'" stroke="#426779" stroke-width="1"/>').join('');
 const insert=g.contactBands.map(([lo,hi])=>'<polygon data-parapet-engaged-sheet points="'+
  [point(g.insert[0],lo),point(g.insert[1],lo),point(g.insert[1],hi),point(g.insert[0],hi)].join(' ')+
  '" fill="#f5cf78" fill-opacity=".8" stroke="#a9730e" stroke-width="1.6"><title>Appui dans le pli · de '+fmt(lo)+' à '+fmt(hi)+' mm</title></polygon>').join('');
 const visibleRows=g.rows.filter(x=>Number.isFinite(x)&&x>=0&&x<=d.length);
 const marks=g.faces.flatMap(([,start,length,angle,axes])=>axes.filter(x=>Number.isFinite(x)&&x>=0&&x<=length).flatMap(axis=>visibleRows.map(row=>{
  const [x,y]=project(move(start,axis,angle),row);
  const washer=d.washerDiameter>0?'<circle cx="'+x+'" cy="'+y+'" r="'+(d.washerDiameter*scale/2)+'" fill="none" stroke="#a56b13"/>':'';
  return '<g><title>'+fmt(axis)+' mm · rangée à '+fmt(row)+' mm · vis Ø '+diameterText(d.screwDiameter)+' · rondelle Ø '+diameterText(d.washerDiameter)+'</title>'+
   washer+'<circle cx="'+x+'" cy="'+y+'" r="'+Math.max(2.5,(d.screwDiameter||0)*scale/2)+'" fill="#b80e2a"/></g>';
 }))).join('');
 const front=g.path.at(-1),start=g.path.at(-3),end=g.path.at(-2);
 const custom=list(d.distribution).length>0;
 function chain(base,values,offset){
  const at=z=>{const [x,y]=project(base,z);return [x,y+offset];};
  const line=(p,q)=>'<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+q[0]+'" y2="'+q[1]+'" stroke="#537680"/>';
  return line(at(values[0]),at(values.at(-1)))+values.map(v=>{
   const p=at(v);
   return line(project(base,v),p)+line([p[0]-4,p[1]+4],[p[0]+4,p[1]-4]);
  }).join('');
 }
 const between=(x,y,key,label,index)=>dimension(key,x,y,label,labels[key]??'Axe de rangée',index);
 let bearingDimension='';
 if(d.dripAnchor&&d.dripSupportMode==='local'&&g.contactBands.length){
  const center=g.rows[0],half=Number(d.dripSupportLength)/2;
  const [x,y]=project(g.insert[1],center);
  bearingDimension=chain(g.insert[1],[center-half,center+half],-25)+
   between(x,y-25,'dripSupportLength',fmt(d.dripSupportLength)+' mm');
 }
 const mid=(a,b,offset)=>{const [x,y]=project(front,(a+b)/2);return [x,y+offset];};
 const standard=!custom&&g.rowsOrdered&&g.rows.length?[between(...mid(0,g.rows[0],28),'start',fmt(d.start)+' mm')]:[];
 if(!custom&&g.rowsOrdered&&g.rows.length>1){
  for(let i=1;i<g.rows.length;i++){
   const [x,y]=mid(g.rows[i-1],g.rows[i],28);
   standard.push('<text x="'+x+'" y="'+(y-5)+'" text-anchor="middle" fill="#173942" font-size="14">'+fmt(g.rows[i]-g.rows[i-1])+'</text>');
  }
  standard.push(between(...mid(g.rows.at(-1),d.length,28),'end',fmt(d.end)+' mm'));
 }
 const rows=custom?g.rows.map((r,i)=>{
  if(!Number.isFinite(r)||r<0||r>d.length)return '';
  const [x,y]=project(front,r);
  return between(x,y+28+(i%2)*25,'distribution',fmt(r)+' mm',i);
 }).join(''):standard.join('');
 const [wx,wy]=project([(start[0]+end[0])/2,(start[1]+end[1])/2],d.length);
 const [ax,ay]=project(start,d.length),[bx,by]=project(end,d.length);
 const axisLabels=g.faces[0][4].map((axis,index)=>{
  if(!Number.isFinite(axis)||axis<0||axis>d.width)return '';
  const [x,y]=project(move(start,axis,d.slope),d.length);
  const dy=48+25*(index%2);
  return '<path d="M'+x+' '+y+'v-'+dy+'" fill="none" stroke="#537680"/>'+
   dimension('top',x,y-dy,fmt(axis)+' mm',labels.top,index);
 }).join('');
 return '<svg role="group" aria-label="Vue 3D cotée de la tôle et des vis" style="display:block;width:100%;background:#f0f5f6" viewBox="0 0 840 470">'+
  polygons+insert+marks+'<path d="M'+ax+' '+ay+'v-25 L'+bx+' '+(by-25)+'v25" fill="none" stroke="#537680"/>'+
  dimension('width',wx,wy-25,fmt(d.width)+' mm',labels.width)+axisLabels+
  chain(front,[0,...new Set(g.rows.filter(x=>x>0&&x<d.length)),d.length],28)+rows+
  chain(front,[0,d.length],87)+between(...mid(0,d.length,87),'length',fmt(d.length)+' mm')+bearingDimension+'</svg>';
}

const netWind=a=>a.family==='Vent'&&a.unit==='kN/m²'&&!a.exteriorOnly&&a.value!=null&&a.value!==''&&Number.isFinite(Number(a.value));
export function parapetCaseSignature(sheet,item,actions,revision){
 const {cases,caseReviews,calculationVersion,factors,windIds,wind,...model}={...defaults,...sheet};
 return fingerprint(['parapet-shell-v1',revision,model,item,actions.filter(a=>netWind(a)&&Number(item.terms[a.id]||0)!==0).map(a=>[a.id,a.name,a.value])]);
}
export function mountParapetSheet(host,project,actions=[],embedded=null){
 const winds=actions.filter(netWind);
 const key='sottas-tole-acrotere:'+(project?.id??'local');
 let d={...defaults};
 if(embedded)d={...d,...structuredClone(embedded.sheet??{})};
 else try{d={...d,...JSON.parse(localStorage.getItem(key))};}catch{}
 const steps=['Élément à contrôler','Actions SIA','Cas de charge ELU / ELS','ELU · Résultats','ELS · Résultats','Plans et annexes','Contrôle de plausibilité','Notes'];
 const results=embedded?.results??new Map();
 let running=false;
 const chosen=()=>winds.filter(a=>selectedWinds().includes(a.id));
 const selectedWinds=()=>embedded?winds.map(a=>a.id):Array.isArray(d.windIds)?d.windIds:[];
 const actionRows=()=>[{id:'G',name:'Poids propre de la tôle',family:'Permanente'},...chosen()];
 let cases=embedded?.cases??(d.cases??=chosen().flatMap(action=>['ELU','ELS'].map(state=>{
  const legacy=d.factors?.[state]?.[action.id];
  return {id:state+':'+action.id,state,name:state+' '+(chosen().indexOf(action)+1),siaMode:state==='ELU'?'elu2':'rare',
   leading:action.id,terms:{G:legacy?.G??(state==='ELU'?1.35:1),[action.id]:legacy?.W??(state==='ELU'?1.5:1)}};
 })));
 const reviewSignature=item=>parapetCaseSignature(d,item,chosen(),embedded?.revision??d.calculationVersion?.previous?.length??0);
 const resultKey=item=>JSON.stringify([key,embedded?.studyId??'standalone',item.id,reviewSignature(item)]);
 const loading=new Set(),restoreErrors=new Map(),savedResults=new Set(),missing=new Set();
 function restoreResults(){
  if(![3,4,6].includes(tab))return;
  for(const item of cases){
   if(tab!==6&&item.state!==(tab===3?'ELU':'ELS'))continue;
   const key=approval(item)?.storageKey??resultKey(item);
   if(results.has(item.id)||loading.has(key)||restoreErrors.has(key)||missing.has(key))continue;
   loading.add(key);
   storedSheetResult(key).then(result=>{
    if(!result){missing.add(key);if(approval(item))throw Error('missing');return;}
    if(resultKey(item)===key&&!results.has(item.id)&&embedded?.isCurrent?.(item,reviewSignature(item))!==false){
     results.set(item.id,result);savedResults.add(key);
    }
   }).catch(()=>restoreErrors.set(key,'Le résultat enregistré est indisponible dans ce navigateur.')).finally(()=>{
    loading.delete(key);
    if(host.isConnected&&(tab===6||host.querySelector('[data-parapet-run]')))render();
   });
  }
 }
 const approval=item=>{
  const saved=d.caseReviews?.[item.id];
  return saved?.signature===reviewSignature(item)?saved:null;
 };
 const includedCases=()=>cases.filter(item=>approval(item));
 const resultAvailable=item=>results.has(item.id)&&!results.get(item.id).error;
 function reviewContext(){
  const items=includedCases();
  if(!items.length)return null;
  return {project:project?.id??'local',tool:'Tôle d’acrotère',id:'tole-acrotere',label:'Tôle d’acrotère',
   href:'#tole-acrotere',signature:fingerprint(items.map(item=>[item.id,approval(item)]))};
 }
 const viewed=(r)=>({plainShell:true,shell:r.shell,deflection:r.delta,ranges:r.ranges,surfaceLoads:r.surfaceLoads});
 function resultMarkup(state){
  const activeCases=cases.filter(c=>c.state===state);
  if(!activeCases.length)return '<p>Ajoute un cas '+state+' dans Cas de charge ELU / ELS.</p>';
  const controls=activeCases.map(c=>'<button type="button" data-parapet-run="'+esc(c.id)+'">Calculer '+esc(c.name)+'</button>').join(' ');
  return controls+activeCases.map(c=>{
   if(results.has(c.id))return caseMarkup(c,results.get(c.id));
   const storageKey=approval(c)?.storageKey;
   if(storageKey&&!restoreErrors.has(storageKey))return '<p role="status">Ouverture du résultat enregistré…</p>';
   const snapshot=embedded?.savedReport?.(c.id);
   if(!snapshot)return storageKey?'<p role="alert">'+esc(restoreErrors.get(storageKey))+'</p>':'';
   const page='<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{font:15px/1.5 system-ui;color:#173942}svg{max-width:100%}</style>'+snapshot;
   return '<h4>'+esc(c.name)+' · résultat validé enregistré</h4><p>Relance le calcul pour manipuler la vue 3D.</p>'+
    '<iframe sandbox="" loading="lazy" title="'+esc('Résultat validé · '+c.name)+'" style="width:100%;height:32rem;border:1px solid #cad6d9" srcdoc="'+esc(page)+'"></iframe>';
  }).join('');
 }
 const dateLabel=date=>esc(new Date(date).toLocaleString('fr-CH',{timeZone:'Europe/Zurich'}));
 function caseMarkup(c,r,report=false){
   return '<h3>'+esc(c.name)+'</h3>'+(!report&&!r.error?'<button type="button" data-save-parapet="'+esc(c.id)+'">'+(savedResults.has(resultKey(c))||approval(c)?'Résultat enregistré':'Enregistrer ce résultat')+'</button>':'')+(r.error?'<p role="alert">'+esc(r.error)+'</p>':
    (report?'<p>Plausibilité du cas confirmée le '+dateLabel(approval(c).date)+'.</p>':
     '<label class="attestation-check" data-parapet-review-card style="border-left:4px solid #17646b;margin:1rem 0 1.25rem;cursor:pointer">'+
     '<input type="checkbox" data-parapet-case-review="'+esc(c.id)+'"'+(approval(c)?' checked':'')+'>'+
     '<span><span><strong>Valider la plausibilité des résultats</strong></span><span data-parapet-review-status role="status">'+
     (approval(c)?'Cas retenu pour le rapport.':'À confirmer pour inclure ce cas dans le rapport.')+'</span></span></label>')+
    (report?'<div>':'<div data-parapet-result="'+esc(c.id)+'">')+cassetteFieldMarkup(viewed(r),{interactive:!report,kind:c.state==='ELU'?'stress':'displacement'})+'</div>'+
    '<p>Masse '+fmt(r.mass)+' kg · '+r.elementCount+' éléments · déplacement maximal '+fmt(r.delta)+' mm · contrainte équivalente maximale échantillonnée '+fmt(r.stress)+' MPa.</p>'+
    (c.state==='ELS'?table(['Déplacement','Min. (mm)','Max. (mm)'],[...['X','Y','Z'].map((axis,i)=>[axis,displacementFormat.format(r.ranges[i].min),displacementFormat.format(r.ranges[i].max)]),['Total', '—',fmt(r.delta)]]):'')+
    '<p>Écart d’équilibre des forces '+fmt(Math.hypot(...r.balance))+' N'+(d.dripAnchor?' · Réaction dans le rayon '+fmt(Math.hypot(...r.support)/1000)+' kN':'')+'.</p>'+
    (c.state==='ELU'?'<div data-reactions-for="'+esc(c.id)+'">'+reactionDiagram(r,!report)+'</div>':'')+
    (report?'':'<details data-parapet-reactions><summary>Efforts par vis · '+r.reactions.length+' fixations</summary>'+
    table(['Face','Rangée','Axe (mm)','Traction (kN)','Cisaillement (kN)','Résultante (kN)'],r.reactions.map(s=>[
     s.face,s.row,fmt(s.axis),force(-s.axial),force(s.shear),force(s.magnitude)]))+'</details>')+
    '<p>Calcul élastique linéaire sur coques. Les vis sont des appuis ponctuels dans les trois directions. Les contraintes voisines d’un appui ponctuel dépendent du maillage. Les plis principaux sont idéalisés par des arêtes. '+esc(supportLabel(d))+'. '+(d.dripAnchor?'Le modèle retient le déplacement normal dans les deux sens sur la longueur de contact. ':'')+'La résistance des fixations et l’engagement de l’appui sont à contrôler.</p>');
 }
 function reviewMarkup(){
  const context=reviewContext(),items=includedCases();
  if(!context)return '<p>Coche « Valider la plausibilité des résultats » dans les cas ELU ou ELS à reprendre dans le rapport.</p>';
  return '<h3>Cas repris dans le rapport</h3>'+table(['Cas','État','Plausibilité confirmée'],items.map(c=>[c.name,c.state,new Date(approval(c).date).toLocaleDateString('fr-CH',{timeZone:'Europe/Zurich'})]))+
   plausibilityMarkup(context)+(validationFor(context)?(items.every(resultAvailable)?
    reportButtons('data-parapet-report',{archive:Boolean(project?.id)}):
    '<p>Relance les cas retenus pour restaurer les vues 3D avant de créer le rapport.</p>'):'');
 }
 async function createReport(button){
  const context=reviewContext(),validation=validationFor(context),items=includedCases();
  if(!validation||!items.every(resultAvailable))return;
  button.disabled=true;
  try{
   const [notes,annexes]=project?await Promise.all([
    toolNotesMarkup(project,'tole-acrotere','Tôle d’acrotère'),annexMarkup(project.id,'tole-acrotere')
   ]):['',''];
   if(!button.isConnected||validationFor(reviewContext())?.date!==validation.date)return;
   const strength=table(['Paramètre','Valeur'],[
    ['Nuance',d.material],['Épaisseur (mm)',d.thickness],['Dessus (mm)',d.width],['Profondeur (mm)',d.length],
    ['Retour gauche (mm)',d.left],['Retour droit (mm)',d.right],['Appui dans le rayon',supportLabel(d)],
    ['Maillage',(parapetMeshes[d.meshPreset]??parapetMeshes.standard).label]])+strengthReadout();
   const loads=table(['Cas','État','Poids propre γG','Vent','Vent caractéristique (kN/m²)','Coefficient du vent'],
    items.map(c=>{
     const action=chosen().find(a=>Number(c.terms[a.id]||0)!==0);
     return [c.name,c.state,c.terms.G??0,action?.name??'—',action?fmt(action.value):'—',action?c.terms[action.id]:'—'];
    }));
   const actions=table(['Action','Valeur (kN/m²)'],chosen().map(action=>[action.name,fmt(action.value)]));
   const output=state=>items.filter(c=>c.state===state).map(c=>caseMarkup(c,results.get(c.id),true)).join('');
   printReport(project??{},'Rapport technique · Tôle d’acrotère',reportSection(steps[0],strength)+reportSection(steps[1],actions)+reportSection(steps[2],loads)+
    reportSection(steps[3],output('ELU'))+reportSection(steps[4],output('ELS'))+notes+annexes+
    reportSection('Contrôle de plausibilité','<p>'+esc(attestationText)+'</p><p>Attestation du '+dateLabel(validation.date)+'</p>'),
    {record:d,archive:button.hasAttribute('data-archive-report')?{button,context,validation}:null});
  }catch(error){
   const status=host.querySelector('[data-approval-status]');
   if(status)status.textContent=error.message;
  }finally{button.disabled=false;}
 }
 function run(id){
  if(running)return;
  const item=cases.find(c=>c.id===id);
  if(!item)return;
  const g=geometry(d),key=id,gravity=Number(item.terms.G||0);
  const terms=chosen().filter(a=>Number(item.terms[a.id]||0)!==0);
  const wind=terms.reduce((sum,a)=>sum+Number(a.value)*Number(item.terms[a.id]),0);
  const supported=new Set(['G',...chosen().map(a=>a.id)]);
  if(Object.entries(item.terms).some(([id,factor])=>Number(factor)!==0&&!supported.has(id))){
   results.set(key,{error:'Ce cas contient une action que le solveur de tôle ne représente pas. Utilise un cas avec poids propre et vent net, ou documente le résultat externe dans Analyse et résultats.'});render();return;
  }
  if(!g.validFastener){results.set(key,{error:'Vérifie les diamètres de vis et de rondelle.'});render();return;}
  if(!g.valid){results.set(key,{error:g.issues.map(issue=>issue.message).join(' ')});render();return;}
  if(!Number.isFinite(gravity)||gravity<0||!Number.isFinite(wind)||terms.length>1||(!gravity&&!wind)){
   results.set(key,{error:terms.length>1?'Utilise un seul vent par cas de charge.':'Vérifie les cotes et les coefficients. Le cas doit appliquer au moins une charge.'});render();return;
  }
  running=true;
  const overlay=document.createElement('div');
  overlay.setAttribute('role','status');
  overlay.style.cssText='position:fixed;inset:0;z-index:2000;display:grid;place-items:center;background:#17263040';
  overlay.innerHTML='<div style="display:grid;justify-items:center;gap:12px;background:white;border-radius:10px;padding:24px 36px"><progress aria-label="Calcul en cours"></progress><strong>Calcul de la tôle en cours…</strong></div>';
  host.append(overlay);
  let worker;
  const signature=reviewSignature(item);
  const finish=data=>{
   worker?.terminate();running=false;overlay.remove();
   if(reviewSignature(item)!==signature||embedded?.isCurrent?.(item,signature)===false)return;
   results.set(key,data.result??data);
   if(data.result&&!data.result.error)embedded?.calculated?.(item,data.result,signature);
   if(host.isConnected)render();
  };
  try{
   worker=new Worker(new URL('./parapet-worker.mjs?v=solveur-disque',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(data.progress)overlay.querySelector('strong').textContent=data.progress;
    else finish(data);
   };
   worker.onerror=event=>finish({error:event.message||'Le calcul a échoué.'});
   worker.postMessage({segments:g.segments,rows:g.rows,length:d.length,thickness:d.thickness,material:d.material,
    gravity,wind,anchor:g.anchor,meshPreset:d.meshPreset});
  }catch(error){finish({error:error.message});}
 }
 let tab=embedded?.tab??0;
 const field=(k,type='number')=>'<label class="field">'+labels[k]+'<input data-parapet-field="'+k+'" type="'+type+'" step="any" value="'+esc(d[k])+'"></label>';
 function strengthReference(){
  const grade={'EN AW-5005':'5005','EN AW-6082':'6082T6','Inox 1.4301':'1.4301'}[d.material];
  const forms=materialForms[grade]?.filter(([key])=>key!=='long'&&!key.startsWith('CP'))??[];
  const form=d.strengthForms?.[d.material]??forms[0]?.[0];
  const reference=grade?materialReference(grade,{t:d.thickness},form):
   ['S235','S355'].includes(d.material)?materialGrade(d.material,{form:'rolled',thickness:d.thickness}):null;
  return {grade,forms,form,reference};
 }
 function strengthReadout(){
  const {grade,reference}=strengthReference();
  const certificate=d.strengthCertificates?.[d.material];
  const certified=!reference?.valid&&Number(certificate?.fy)>0&&Number(certificate?.fu)>=Number(certificate?.fy)&&certificate?.source?.trim();
  const values=certified?certificate:reference?.valid?reference:null;
  const limit=grade==='5005'||grade==='6082T6'?'f₀':d.material.startsWith('Inox')?'Rₚ₀,₂':'fᵧ';
  const value=key=>values?fmt(values[key])+' MPa':'—';
  return '<p><strong>Limite élastique '+limit+'</strong> '+value('fy')+
   ' &nbsp; <strong>Résistance à la traction fᵤ</strong> '+value('fu')+'</p>'+
   '<p class="muted">'+esc(certified?certificate.source:reference?.valid?(reference.label??reference.note??'Catalogue matière SOTTAS'):
     reference?.note??reference?.issues?.[0]??'Valeurs à renseigner depuis le certificat matière.')+'</p>';
 }
 function strengthMarkup(){
  const {forms,form,reference}=strengthReference(),certificate=d.strengthCertificates?.[d.material]??{};
  return '<fieldset style="margin:.75rem 0;padding:.65rem .9rem;width:fit-content;max-width:100%"><legend>Résistances de référence de la tôle</legend>'+
   (forms.length?'<label class="field">État / forme du produit<select data-strength-form>'+
    forms.map(([key,label])=>'<option value="'+key+'"'+(key===form?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>':'')+
   '<div data-strength-readout>'+strengthReadout()+'</div>'+
   (!reference?.valid?'<details><summary>Renseigner les valeurs du certificat</summary><div class="form-grid">'+
    [['fy','Limite élastique (MPa)'],['fu','Résistance à la traction (MPa)'],['source','Référence du certificat']].map(([key,label])=>
     '<label class="field">'+label+'<input type="'+(key==='source'?'text':'number')+'" step="any" data-strength-certificate="'+key+'" value="'+esc(certificate[key]??'')+'"></label>').join('')+'</div></details>':'')+'</fieldset>';
 }
 function preview(changedField){
  const g=geometry(d);
  const number=x=>Number.isFinite(Number(x))?Number(x).toLocaleString('fr-CH',{maximumFractionDigits:12}):'À corriger';
  const positions=xs=>xs.map(number).join(' · ')||'Aucune';
  const section=['width','left','right','slope','leftAngle','rightAngle','lip','lipAngle','radius','dripLength','dripAngle','dripRadius','length'];
  const summary=section.map(k=>[labels[k],number(d[k])]);
  for(const k of ['top','front','rear'])summary.push([labels[k],positions(list(d[k]))]);
  summary.push([labels.rows,g.rows.length],[labels.start,g.rows.length?number(g.rows[0]):'—'],
   [labels.end,g.rows.length?number(d.length-g.rows.at(-1)):'—'],['Axes des rangées depuis le premier bord (mm)',positions(g.rows)]);
  if(d.dripAnchor)summary.push(['Appui dans le pli',supportLabel(d)]);
  host.querySelector('[data-parapet-summary]').innerHTML='<h3>Récapitulatif des cotes</h3>'+table(['Cote','Valeur'],summary);
  const strength=host.querySelector('[data-parapet-strength]');
  if(strength)strength.innerHTML=strengthMarkup();
  const screwButtons='<div class="row" aria-label="Modifier les vis">'+
   [['top','dessus',d.width],['front','droite',d.right],['rear','gauche',d.left]].map(([key,label,length])=>
    '<div style="display:grid;gap:.25rem"><button type="button" class="compact" data-parapet-add-screw="'+key+'"'+(length>0?'':' disabled')+'>+ Vis '+label+'</button>'+
    '<button type="button" class="compact" data-parapet-remove="'+key+'"'+(list(d[key]).length?'':' disabled')+'>− Vis '+label+'</button></div>').join('')+'</div>';
  if(changedField!=='dripSupportLength')host.querySelector('[data-parapet-layout-controls]').innerHTML=screwButtons+
   '<label class="row"><input type="checkbox" style="width:auto" data-parapet-field="dripAnchor"'+(d.dripAnchor?' checked':'')+'> Tôle engagée dans le pli · considérer le rayon comme un appui</label>'+
   (d.dripAnchor?'<div class="form-grid"><label class="field">Type d’appui dans le pli<select data-parapet-field="dripSupportMode"><option value="continuous">Continu sur toute la profondeur</option><option value="local"'+
    (d.dripSupportMode==='local'?' selected':'')+'>Ponctuel à chaque rangée de vis</option></select></label>'+
    (d.dripSupportMode==='local'?'<label class="field">'+labels.dripSupportLength+'<input type="number" step="any" min="0" data-parapet-field="dripSupportLength" value="'+esc(d.dripSupportLength??'')+'"></label>':'')+'</div>':'');
  host.querySelector('[data-parapet-preview]').innerHTML=
   (g.drawableSection?draw(d,g):'')+(d.dripAnchor&&g.contactBands.length?'<p>'+esc(supportLabel(d))+'.</p>':'')+
   (g.issues.length?'<div role="alert"><strong>Implantation à corriger avant le calcul</strong><ul>'+g.issues.map(issue=>
    '<li>'+esc(issue.message)+(issue.field?' <button type="button" class="compact" data-parapet-correct="'+issue.field+'"'+
     (issue.i==null?'':' data-axis-index="'+issue.i+'"')+'>Corriger</button>':'')+'</li>').join('')+'</ul></div>':'')+
   (g.drawable?'<h3>Vue 3D · profondeur et rangées de vis</h3><div class="row"><button type="button" class="compact" data-parapet-add-row'+(g.rows.length>=200?' disabled':'')+'>+ Ajouter une rangée de vis</button><button type="button" class="compact" data-parapet-remove="rows"'+(g.rows.length?'':' disabled')+'>− Retirer une rangée</button>'+
    (g.rows.length&&g.rowsOrdered?'<button type="button" class="compact" data-parapet-row-mode>'+ (list(d.distribution).length?'Répartir régulièrement':'Personnaliser les axes des rangées')+'</button>':'')+'</div>'+drawRows(d,g):'')+
   (!g.validFastener?'<p role="alert">Vérifie les diamètres. La rondelle doit avoir un diamètre au moins égal à celui de la vis.</p>':'')+
   (g.valid?table(['Rangée','Axe depuis le bord (mm)','Nombre de vis'],g.rows.map((x,i)=>[i+1,fmt(x),g.faces.reduce((n,f)=>n+f[4].length,0)])):
    '');
 }
 function render(){
  const panel=[
   '<h3>Matière de la tôle</h3><div class="form-grid">'+
   '<label class="field">Matériau<select data-parapet-field="material">'+['EN AW-5005','EN AW-5754','EN AW-6082','S235','S355','Inox 1.4301','Inox 1.4404'].map(x=>'<option'+(x===d.material?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('thickness')+'<label class="field">Finesse du maillage<select data-parapet-field="meshPreset">'+
   Object.entries(parapetMeshes).map(([key,mesh])=>'<option value="'+key+'"'+((d.meshPreset??'standard')===key?' selected':'')+'>'+mesh.label+' · pas global max. '+mesh.step+' mm</option>').join('')+
   '</select></label></div><p>Raffinement local à 0,5 mm près des axes de vis.</p><div data-parapet-strength></div>'+
   '<h3>Fixations</h3><div class="form-grid">'+field('screwDiameter')+field('washerDiameter')+'</div>'+
   '<p>Diamètres communs à la fiche. Les réactions sont calculées aux axes des vis.</p>'+
   '<p>Clique sur une cote du dessin pour la modifier.</p><div data-parapet-layout-controls></div><div data-parapet-preview></div>'+
   '<div data-parapet-summary></div>',
   '<p><a href="#actions">Ouvrir Actions SIA du projet</a></p>'+(winds.length?windTable(winds,selectedWinds()):'<p>Aucun cas de vent net prédéfini pour ce projet.</p>'),
   combinationGrid(actionRows(),cases),
   resultMarkup('ELU'),resultMarkup('ELS'),'<div data-parapet-annex></div>',reviewMarkup(),'<div data-tool-notes></div>'
  ][tab];
  const printStyle='<style>@media print{[data-parapet-reactions],[data-parapet-review-card]{display:none!important}}</style>';
  if(embedded){
   host.innerHTML=printStyle+'<h3>'+steps[tab]+'</h3>'+panel+'<p role="status"></p>';
  }else host.innerHTML=printStyle+'<p><a href="#acroteres">Retour aux acrotères</a></p><div class="facade-workspace"><aside class="facade-sidebar"><nav aria-label="Étapes de la tôle d’acrotère">'+
   [0,1,2,3,4,7,5,6].map(i=>'<button type="button" data-parapet-tab="'+i+'"'+(i===tab?' aria-current="step"':'')+'>'+steps[i]+'</button>').join('')+
   '</nav></aside><section class="panel"><div data-calculation-versions></div><h2>'+steps[tab]+'</h2>'+panel+'<p role="status"></p></section></div>';
  if(!embedded)bindCalculationVersions(host,{read:()=>d,busy:()=>running,refresh:render,write:next=>{
   next.caseReviews={};
   try{localStorage.setItem(key,JSON.stringify(next));}catch{return false;}
   d=next;cases=d.cases;results.clear();return true;
  }});
  if(tab===0)preview();
  restoreResults();
  for(const output of host.querySelectorAll('[data-parapet-result]')){
   const result=results.get(output.dataset.parapetResult);
   bindCassetteField(output.querySelector('[data-shell-field]'),viewed(result));
   const diagram=host.querySelector('[data-reactions-for="'+CSS.escape(output.dataset.parapetResult)+'"] [data-parapet-reaction-diagram]');
   if(diagram)bindReactionDiagram(diagram,result);
  }
  if(tab===7)mountToolNotes(host.querySelector('[data-tool-notes]'),project,'tole-acrotere','Tôle d’acrotère');
  if(tab===5){
   const annex=host.querySelector('[data-parapet-annex]');
   if(project)mountAnnexes(annex,project.id,'tole-acrotere',{paste:true}).catch(e=>{annex.textContent=e.message;});
   else annex.textContent='Sélectionne un projet pour joindre des plans.';
  }
 }
 function editDimension(target){
  if(!target.isConnected||target.querySelector('foreignObject'))return;
  const {parapetDimension:field,axisIndex:index}=target.dataset;
  const original=index==null?d[field]:list(d[field])[index];
  const box=document.createElementNS('http://www.w3.org/2000/svg','foreignObject');
  for(const [key,value] of Object.entries({x:-42,y:-13,width:84,height:27}))box.setAttribute(key,value);
  const input=document.createElement('input');
  input.type='number';
  input.step='any';
  input.value=original;
  input.setAttribute('aria-label',target.getAttribute('aria-label'));
  input.style.cssText='width:100%;height:25px;box-sizing:border-box;padding:1px 3px;text-align:center;font:14px system-ui;border:1px solid #125980;border-radius:3px;background:white';
  box.append(input);
  target.replaceChildren(box);
  target.removeAttribute('role');
  target.removeAttribute('tabindex');
  let key;
  input.onkeydown=event=>{
   if(!['Enter','Escape'].includes(event.key))return;
   event.preventDefault();
   event.stopPropagation();
   key=event.key;
   input.blur();
  };
  input.onblur=()=>{
   if(!target.isConnected)return;
   const value=input.valueAsNumber;
   if(key!=='Escape'&&Number.isFinite(value)&&value!==Number(original)){
    if(index==null)d[field]=value;
    else{
     const axes=list(d[field]);
     axes[index]=value;
     d[field]=axes.join('; ');
    }
    const control=host.querySelector('[data-parapet-field="'+field+'"]');
    if(control)control.value=d[field];
    results.clear();save();
   }
   preview();
   if(key){
    const selector='[data-parapet-dimension="'+field+'"]'+(index==null?'':'[data-axis-index="'+index+'"]');
    host.querySelector(selector)?.focus();
   }
  };
  input.focus();
  input.select();
 }
 host.onkeydown=event=>{
  const target=event.target.closest('[data-parapet-dimension]');
  if(target&&['Enter',' '].includes(event.key)){event.preventDefault();editDimension(target);}
 };
 function chooseRemoval(key){
  const positions=key==='rows'?geometry(d).rows:list(d[key]);
  if(!positions.length)return;
  const dialog=document.createElement('dialog');
  const type=key==='rows'?'la rangée':key==='top'?'la vis du dessus':key==='front'?'la vis de droite':'la vis de gauche';
  dialog.innerHTML='<form method="dialog"><label class="field">Choisir '+type+'<select aria-label="Axe à retirer">'+
   positions.map((x,i)=>'<option value="'+i+'">'+(i+1)+' · '+fmt(x)+' mm</option>').join('')+
   '</select></label><div class="row"><button value="cancel">Annuler</button><button class="primary" value="remove">Retirer</button></div></form>';
  host.append(dialog);
  dialog.addEventListener('close',()=>{
   if(dialog.returnValue==='remove'){
    const index=Number(dialog.querySelector('select').value);
    const remaining=positions.filter((_,i)=>i!==index);
    if(key==='rows'){
     d.rows=remaining.length;
     if(remaining.length){
      d.start=remaining[0];
      d.end=d.length-remaining.at(-1);
     }
     const gap=remaining.length>1?(remaining.at(-1)-remaining[0])/(remaining.length-1):0;
     d.distribution=remaining.some((x,i)=>Math.abs(x-d.start-i*gap)>1e-6)?remaining.join('; '):'';
    }else d[key]=remaining.join('; ');
    results.clear();save();preview();
    host.querySelector('[data-parapet-remove="'+key+'"]:enabled')?.focus();
   }
   dialog.remove();
  },{once:true});
  dialog.showModal();
 }
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const error=savePlausibility(reviewContext(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else render();
 };
 host.onclick=async event=>{
  const saveButton=event.target.closest('[data-save-parapet]');
  if(saveButton){
   const item=cases.find(c=>c.id===saveButton.dataset.saveParapet);
   if(!item||!resultAvailable(item))return;
   const address=resultKey(item);
   saveButton.disabled=true;
   try{
    await storedSheetResult(address,results.get(item.id));savedResults.add(address);missing.delete(address);restoreErrors.delete(address);
    saveButton.textContent='Résultat enregistré';
   }catch{saveButton.disabled=false;saveButton.textContent='Enregistrement impossible · Réessayer';}
   return;
  }
  if(embedded)event.stopPropagation();
  const report=event.target.closest('[data-parapet-report]');
  if(report){void createReport(report);return;}
  const correct=event.target.closest('[data-parapet-correct]');
  if(correct){
   const field=correct.dataset.parapetCorrect;
   const control=host.querySelector('[data-parapet-field="'+field+'"]');
   if(control){control.focus();return;}
   const index=correct.dataset.axisIndex;
   const dialog=document.createElement('dialog');
   dialog.innerHTML='<form method="dialog"><label class="field">'+esc(labels[field])+
    '<input required '+(field==='distribution'?'type="text"':'type="number" step="any"')+'></label><div class="row"><button value="cancel" formnovalidate>Annuler</button><button value="save">Appliquer</button></div></form>';
   host.append(dialog);
   const input=dialog.querySelector('input');
   const original=index==null?d[field]:list(d[field])[Number(index)];
   input.value=Number.isNaN(original)?'':original;
   dialog.addEventListener('close',()=>{
    if(dialog.returnValue==='save'){
     if(index!=null){const axes=list(d[field]);axes[index]=input.valueAsNumber;d[field]=axes.join('; ');}
     else d[field]=input.type==='text'?input.value:input.valueAsNumber;
     results.clear();save();preview();
    }
    dialog.remove();
   },{once:true});
   dialog.showModal();input.focus();input.select();
   return;
  }
  if(event.target.closest('[data-parapet-row-mode]')){
   const rows=geometry(d).rows;
   if(list(d.distribution).length){
    d.distribution='';d.rows=rows.length;d.start=rows[0];d.end=d.length-rows.at(-1);
   }else d.distribution=rows.join('; ');
   results.clear();save();preview();return;
  }
  const remove=event.target.closest('[data-parapet-remove]');
  if(remove){chooseRemoval(remove.dataset.parapetRemove);return;}
  const add=event.target.closest('[data-parapet-add-screw],[data-parapet-add-row]');
  if(add){
   const key=add.dataset.parapetAddScrew;
   let newIndex;
   if(key){
    const size=d[{top:'width',front:'right',rear:'left'}[key]];
    if(!(size>0))return;
    const axes=list(d[key]);
    const axis=freeAxis(size,axes);
    axes.push(axis);
    d[key]=axes.join('; ');
    newIndex=axes.length-1;
   }else{
    const {rows}=geometry(d);
    if(rows.length>=200)return;
    if(list(d.distribution).length){
     const axis=freeAxis(d.length,rows);
     const updated=[...rows,axis].sort((a,b)=>a-b);
     d.distribution=updated.join('; ');
     d.rows=updated.length;
    }else{
     d.rows=rows.length+1;
     if(d.rows>1&&d.start+d.end>=d.length)d.start=d.end=d.length/4;
     if(d.rows===1&&d.start>d.length)d.start=d.length/2;
    }
   }
   results.clear();save();preview();
   if(key){
    const target=host.querySelector('[data-parapet-dimension="'+key+'"][data-axis-index="'+newIndex+'"]');
    if(target)editDimension(target);
   }else host.querySelector('[data-parapet-add-row]')?.focus();
   return;
  }
  const dimension=event.target.closest('[data-parapet-dimension]');
  if(dimension){editDimension(dimension);return;}
  const button=event.target.closest('[data-add-case],[data-delete-case],[data-factor-preset]');
  if(button&&tab===2){
   const {addCase,deleteCase,factorPreset}=button.dataset;
   if(addCase){
    const item=newLoadCase(cases,addCase,crypto.randomUUID());
    if(chosen().length===1)item.leading=chosen()[0].id;
    for(const action of actionRows()){
     const preset=factorFor(action,item);
     if(preset!=null)item.terms[action.id]=preset;
    }
    cases.push(item);
   }else if(deleteCase!=null)cases.splice(cases.findIndex(c=>c.id===deleteCase),1);
   else{
    const item=cases.find(c=>c.id===button.closest('[data-case]').dataset.case);
    const value=factorFor(actionRows().find(a=>a.id===factorPreset),item);
    if(value!=null)item.terms[factorPreset]=value;
   }
   results.clear();save();render();return;
  }
  const calculate=event.target.closest('[data-parapet-run]');
  if(calculate){run(calculate.dataset.parapetRun);return;}
  if(running)return;
  const wind=event.target.closest('[data-wind]');
  if(wind&&tab===1){
   const id=wind.dataset.wind;
   d.windIds=selectedWinds().includes(id)?selectedWinds().filter(key=>key!==id):[...selectedWinds(),id];
   results.clear();save();
   wind.setAttribute('aria-pressed',String(d.windIds.includes(id)));
   return;
  }
  const step=event.target.closest('[data-parapet-tab]');
  if(step){tab=Number(step.dataset.parapetTab);render();}
 };
 host.onchange=async event=>{
  if(embedded)event.stopPropagation();
  const target=event.target;
  if(target.hasAttribute('data-parapet-case-review')){
   const item=cases.find(c=>c.id===target.dataset.parapetCaseReview);
   if(!item||!resultAvailable(item))return;
   const reviews=d.caseReviews??={};
   const text=target.closest('[data-parapet-review-card]').querySelector('[data-parapet-review-status]');
   const checked=target.checked,signature=reviewSignature(item),result=results.get(item.id);
   if(checked){
    const storageKey=JSON.stringify([key,embedded?.studyId??'standalone',item.id,signature]);
    target.disabled=true;text.textContent='Enregistrement du résultat…';
    try{await storedSheetResult(storageKey,result);}
    catch{target.checked=false;target.disabled=false;text.textContent='Enregistrement impossible. Vérifie l’espace disponible et réessaie.';return;}
    if(reviewSignature(item)!==signature||embedded?.isCurrent?.(item,signature)===false)return;
    reviews[item.id]={signature,date:new Date().toISOString(),storageKey};
   }else delete reviews[item.id];
   if(embedded)embedded.review(item,checked?caseMarkup(item,result,true):'',d,signature);
   else save();
   target.disabled=false;
   text.textContent=checked?'Résultat enregistré · cas retenu pour le rapport.':'À confirmer pour inclure ce cas dans le rapport.';
   return;
  }
  if(target.hasAttribute('data-strength-form')){
   (d.strengthForms??={})[d.material]=target.value;
   save();host.querySelector('[data-parapet-strength]').innerHTML=strengthMarkup();return;
  }
  const item=cases.find(c=>c.id===target.closest('[data-case]')?.dataset.case);
  if(!item)return;
  if(target.hasAttribute('data-case-state')){
   item.state=target.value;
   if(!validModes(item.state).includes(item.siaMode))item.siaMode=item.state==='ELU'?'elu2':'rare';
  }else if(target.hasAttribute('data-sia-mode'))item.siaMode=target.value;
  else if(target.hasAttribute('data-case-leading'))item.leading=target.value;
  else if(target.hasAttribute('data-sia-favourable'))item.favourable=target.checked;
  else return;
  results.delete(item.id);save();render();
 };
 function save(){
  if(embedded){embedded.save(structuredClone(d));return;}
  try{localStorage.setItem(key,JSON.stringify(d));}catch{host.querySelector('[role=status]').textContent='Enregistrement impossible.';}
 }
 host.oninput=event=>{
  if(embedded)event.stopPropagation();
  const target=event.target,{parapetField:field,factor,caseName}=target.dataset;
  if(target.dataset.strengthCertificate){
   const certificates=d.strengthCertificates??={};
   const certificate=certificates[d.material]??={};
   certificate[target.dataset.strengthCertificate]=target.value;
   save();host.querySelector('[data-strength-readout]').innerHTML=strengthReadout();return;
  }
  const item=cases.find(c=>c.id===target.closest('[data-case]')?.dataset.case);
  if(item&&(factor!=null||caseName!=null)){
   if(factor!=null){
    item.terms[factor]=target.value;
    results.delete(item.id);
   }else item.name=target.value;
   save();return;
  }
  if(!field)return;
  if(target.type==='number'&&!Number.isFinite(target.valueAsNumber)){
   if(['screwDiameter','washerDiameter','dripSupportLength'].includes(field)&&target.value===''){
    d[field]='';results.clear();save();preview(field);
   }
   return;
  }
  d[field]=event.target.type==='checkbox'?event.target.checked:event.target.type==='number'?event.target.valueAsNumber:event.target.value;
  results.clear();save();
  if(tab===0){
   preview(field);
   if(['dripAnchor','dripSupportMode'].includes(field))host.querySelector('[data-parapet-field="'+field+'"]')?.focus({preventScroll:true});
  }
 };
 render();
}
