import {bindCalculationVersions} from './calculation-versions.mjs';
import {materialForms,materialReference} from './sections/materials.mjs';
import {materialGrade} from './profile-studio/material-grades.js';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,attestationText} from './plausibility.mjs';
import {esc,table,reportButtons,printReport} from './facade-report.mjs';
import {factorFor,validModes} from './sia260-factors.mjs';
import {bindCassetteField,cassetteFieldMarkup} from './cassette-results.mjs?v=signets';
import {parapetMeshes} from './parapet-solver.mjs?v=charges-3d';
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
 length:'Longueur de la tôle (mm)',thickness:'Épaisseur (mm)',top:'Axes des vis sur le dessus depuis le pli arrière (mm)',
 front:'Axes des vis sur le retour avant depuis le pli (mm)',rear:'Axes des vis sur le retour arrière depuis le pli (mm)',
 screwDiameter:'Diamètre nominal de la vis (mm)',washerDiameter:'Diamètre extérieur de la rondelle (mm)',
 rows:'Nombre de rangées',start:'Retrait au premier axe (mm)',end:'Retrait au dernier axe (mm)',
 distribution:'Axes de rangée personnalisés (mm)',wind:'Succion caractéristique (kN/m²)'
};
const list=value=>String(value??'').split(';').map(item=>item.trim()).filter(Boolean).map(item=>Number(item.replace(',','.')));
const fmt=value=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2}).format(value);
const displacementFormat=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
const force=value=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3}).format(value/1000);
const diameterText=value=>value>0?fmt(value)+' mm':'à renseigner';
const rad=value=>value*Math.PI/180;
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
 const valid=d.dripLength>=0&&d.dripAngle>=5&&d.dripAngle<=175&&d.dripRadius>0&&validRows&&d.width>0&&d.left>=0&&d.right>=0&&d.length>0&&d.thickness>0&&
  faces.every(([, ,length,,axes])=>axes.every(x=>Number.isFinite(x)&&x>=0&&x<=length)&&new Set(axes).size===axes.length)&&
  rows.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=d.length&&(i===0||x>rows[i-1]));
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
 const anchor=d.dripAnchor?{point:arc[12],normal:[Math.cos(rad(rearAngle+90-turn/2)),0,-Math.sin(rad(rearAngle+90-turn/2))]}:null;
 const validFastener=(d.screwDiameter===""||d.screwDiameter>0)&&(d.washerDiameter===""||d.washerDiameter>0)&&
  (!d.screwDiameter||!d.washerDiameter||d.washerDiameter>=d.screwDiameter);
 return {path,faces,rows,valid,validFastener,drip,insert,segments,anchor,lipTip};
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
 const lip=d.lip>0?value('lip',front[0]-55,front[1]+24):'';
 return '<svg role="group" aria-label="Coupe et cotes modifiables" style="display:block;width:100%;background:#f0f5f6" viewBox="0 0 840 445">'+
  '<polyline points="'+points+'" fill="none" stroke="#173942" stroke-width="2" stroke-linejoin="round"/>'+
  dripLines(d,g,project)+overall+returnDimension('left',a,rear,-1)+returnDimension('right',b,front,1)+marks+lip+value('leftAngle',a[0]+43,a[1]+30,'°')+value('rightAngle',b[0]-44,b[1]+30,'°')+
  '<g transform="translate(115 310) scale(.82)">'+dripDetail(d,g)+'</g></svg>';
}

function dripLines(d,g,project){
 const points=path=>path.map(p=>project(p).join(',')).join(' ');
 const [cx,cy]=project(g.insert[1]);
 return '<polyline points="'+points(g.drip)+'" fill="none" stroke="#173942" stroke-width="2.5" stroke-linejoin="round"/>'+
  (d.dripAnchor?'<polyline points="'+points(g.insert)+'" fill="none" stroke="#a9730e" stroke-width="3"/>'+
   '<circle cx="'+cx+'" cy="'+cy+'" r="4" fill="#a9730e"><title>Appui linéaire dans le rayon du pli</title></circle>':'');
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
 const insert=d.dripAnchor?'<polygon data-parapet-engaged-sheet points="'+
  [point(g.insert[0],0),point(g.insert[1],0),point(g.insert[1],d.length),point(g.insert[0],d.length)].join(' ')+
  '" fill="#f5cf78" fill-opacity=".8" stroke="#a9730e" stroke-width="1.6"><title>Tôle engagée dans le pli</title></polygon>':'';
 const marks=g.faces.flatMap(([,start,,angle,axes])=>axes.flatMap(axis=>g.rows.map(row=>{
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
 const mid=(a,b,offset)=>{const [x,y]=project(front,(a+b)/2);return [x,y+offset];};
 const standard=g.rows.length?[between(...mid(0,g.rows[0],28),'start',fmt(d.start)+' mm')]:[];
 if(g.rows.length>1){
  for(let i=1;i<g.rows.length;i++){
   const [x,y]=mid(g.rows[i-1],g.rows[i],28);
   standard.push('<text x="'+x+'" y="'+(y-5)+'" text-anchor="middle" fill="#173942" font-size="14">'+fmt(g.rows[i]-g.rows[i-1])+'</text>');
  }
  standard.push(between(...mid(g.rows.at(-1),d.length,28),'end',fmt(d.end)+' mm'));
 }
 const rows=custom?g.rows.map((r,i)=>{
  const [x,y]=project(front,r);
  return between(x,y+28+(i%2)*25,'distribution',fmt(r)+' mm',i);
 }).join(''):standard.join('');
 const [wx,wy]=project([(start[0]+end[0])/2,(start[1]+end[1])/2],d.length);
 const [ax,ay]=project(start,d.length),[bx,by]=project(end,d.length);
 const axisLabels=g.faces[0][4].map((axis,index)=>{
  const [x,y]=project(move(start,axis,d.slope),d.length);
  const dy=48+25*(index%2);
  return '<path d="M'+x+' '+y+'v-'+dy+'" fill="none" stroke="#537680"/>'+
   dimension('top',x,y-dy,fmt(axis)+' mm',labels.top,index);
 }).join('');
 return '<svg role="group" aria-label="Vue 3D cotée de la tôle et des vis" style="display:block;width:100%;background:#f0f5f6" viewBox="0 0 840 470">'+
  polygons+insert+marks+'<path d="M'+ax+' '+ay+'v-25 L'+bx+' '+(by-25)+'v25" fill="none" stroke="#537680"/>'+
  dimension('width',wx,wy-25,fmt(d.width)+' mm',labels.width)+axisLabels+
  chain(front,[0,...new Set(g.rows.filter(x=>x>0&&x<d.length)),d.length],28)+rows+
  chain(front,[0,d.length],87)+between(...mid(0,d.length,87),'length',fmt(d.length)+' mm')+'</svg>';
}

export function mountParapetSheet(host,project,actions=[],embedded=null){
 const winds=actions.filter(a=>a.family==='Vent'&&a.unit==='kN/m²'&&!a.exteriorOnly&&a.value!=null&&a.value!==''&&Number.isFinite(Number(a.value)));
 const key='sottas-tole-acrotere:'+(project?.id??'local');
 let d={...defaults};
 if(embedded)d={...d,...structuredClone(embedded.sheet??{})};
 else try{d={...d,...JSON.parse(localStorage.getItem(key))};}catch{}
 const steps=['Élément à contrôler','Actions SIA','Cas de charge ELU / ELS','ELU · Résultats','ELS · Résultats','Plans et annexes','Contrôle de plausibilité'];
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
 const reviewSignature=item=>{
  const {cases,caseReviews,calculationVersion,factors,windIds,wind,...model}=d;
  return fingerprint(['parapet-shell-v1',embedded?.revision??calculationVersion?.previous?.length??0,model,item,chosen().filter(a=>Number(item.terms[a.id]||0)!==0).map(a=>[a.id,a.name,a.value])]);
 };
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
  return controls+activeCases.filter(c=>results.has(c.id)).map(c=>caseMarkup(c,results.get(c.id))).join('');
 }
 const dateLabel=date=>esc(new Date(date).toLocaleString('fr-CH',{timeZone:'Europe/Zurich'}));
 function caseMarkup(c,r,report=false){
   return '<h3>'+esc(c.name)+'</h3>'+(r.error?'<p role="alert">'+esc(r.error)+'</p>':
    (report?'<p>Plausibilité du cas confirmée le '+dateLabel(approval(c).date)+'.</p>':
     '<label class="attestation-check" data-parapet-review-card style="border-left:4px solid #17646b;margin:1rem 0 1.25rem;cursor:pointer">'+
     '<input type="checkbox" data-parapet-case-review="'+esc(c.id)+'"'+(approval(c)?' checked':'')+'>'+
     '<span><span><strong>Valider la plausibilité des résultats</strong></span><span data-parapet-review-status role="status">'+
     (approval(c)?'Cas retenu pour le rapport.':'À confirmer pour inclure ce cas dans le rapport.')+'</span></span></label>')+
    (report?'<div>':'<div data-parapet-result="'+esc(c.id)+'">')+cassetteFieldMarkup(viewed(r),{interactive:!report,kind:c.state==='ELU'?'stress':'displacement'})+'</div>'+
    '<p>Masse '+fmt(r.mass)+' kg · '+r.elementCount+' éléments · déplacement maximal '+fmt(r.delta)+' mm · contrainte équivalente maximale échantillonnée '+fmt(r.stress)+' MPa.</p>'+
    (c.state==='ELS'?table(['Déplacement','Min. (mm)','Max. (mm)'],[...['X','Y','Z'].map((axis,i)=>[axis,displacementFormat.format(r.ranges[i].min),displacementFormat.format(r.ranges[i].max)]),['Total', '—',fmt(r.delta)]]):'')+
    '<p>Écart d’équilibre des forces '+fmt(Math.hypot(...r.balance))+' N'+(d.dripAnchor?' · Réaction dans le rayon '+fmt(Math.hypot(...r.support)/1000)+' kN':'')+'.</p>'+
    (report?'':'<details data-parapet-reactions><summary>Efforts par vis · '+r.reactions.length+' fixations</summary>'+
    table(['Face','Rangée','Axe (mm)','Traction (kN)','Cisaillement (kN)','Résultante (kN)'],r.reactions.map(s=>[
     s.face,s.row,fmt(s.axis),force(-s.axial),force(s.shear),force(s.magnitude)]))+'</details>')+
    '<p>Calcul élastique linéaire sur coques. Les vis sont des appuis ponctuels dans les trois directions. Les contraintes voisines d’un appui ponctuel dépendent du maillage. Les plis principaux sont idéalisés par des arêtes. Le contact dans le rayon est modélisé par un appui linéaire bilatéral normal. La résistance des fixations et l’engagement de l’appui sont à contrôler.</p>');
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
   const annexes=project?await annexMarkup(project.id,'tole-acrotere'):'';
   if(!button.isConnected||validationFor(reviewContext())?.date!==validation.date)return;
   const strength='<h2>Matière et géométrie</h2>'+table(['Paramètre','Valeur'],[
    ['Nuance',d.material],['Épaisseur (mm)',d.thickness],['Dessus (mm)',d.width],['Profondeur (mm)',d.length],
    ['Retour gauche (mm)',d.left],['Retour droit (mm)',d.right],['Appui dans le rayon',d.dripAnchor?'Oui':'Non'],
    ['Maillage',(parapetMeshes[d.meshPreset]??parapetMeshes.standard).label]])+strengthReadout();
   const loads='<h2>Actions et coefficients</h2>'+table(['Cas','État','Poids propre γG','Vent','Vent caractéristique (kN/m²)','Coefficient du vent'],
    items.map(c=>{
     const action=chosen().find(a=>Number(c.terms[a.id]||0)!==0);
     return [c.name,c.state,c.terms.G??0,action?.name??'—',action?fmt(action.value):'—',action?c.terms[action.id]:'—'];
    }));
   const output='<h2>Résultats dont la plausibilité a été confirmée</h2>'+items.map(c=>caseMarkup(c,results.get(c.id),true)).join('');
   printReport(project??{},'Rapport technique · Tôle d’acrotère',strength+loads+output+
    '<h2>Attestation de plausibilité</h2><p>'+esc(attestationText)+'</p><p>Attestation du '+dateLabel(validation.date)+'</p>'+annexes,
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
  if(!g.validFastener){results.set(key,{error:'Vérifie les diamètres de vis et de rondelle.'});render();return;}
  if(!g.valid||!Number.isFinite(gravity)||gravity<0||!Number.isFinite(wind)||terms.length>1||(!gravity&&!wind)){
   results.set(key,{error:terms.length>1?'Utilise un seul vent par cas de charge.':'Vérifie les cotes et les coefficients. Le cas doit appliquer au moins une charge.'});render();return;
  }
  running=true;
  const overlay=document.createElement('div');
  overlay.setAttribute('role','status');
  overlay.style.cssText='position:fixed;inset:0;z-index:2000;display:grid;place-items:center;background:#17263040';
  overlay.innerHTML='<div style="display:grid;justify-items:center;gap:12px;background:white;border-radius:10px;padding:24px 36px"><progress aria-label="Calcul en cours"></progress><strong>Calcul de la tôle en cours…</strong></div>';
  host.append(overlay);
  let worker;
  const finish=data=>{
   worker?.terminate();running=false;overlay.remove();results.set(key,data.result??data);
   if(host.isConnected)render();
  };
  try{
   worker=new Worker(new URL('./parapet-worker.mjs?v=charges-3d',import.meta.url),{type:'module'});
   worker.onmessage=event=>finish(event.data);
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
 function preview(){
  const g=geometry(d);
  const strength=host.querySelector('[data-parapet-strength]');
  if(strength)strength.innerHTML=strengthMarkup();
  const screwButtons='<div class="row" aria-label="Modifier les vis">'+
   [['top','dessus',d.width],['front','droite',d.right],['rear','gauche',d.left]].map(([key,label,length])=>
    '<div style="display:grid;gap:.25rem"><button type="button" class="compact" data-parapet-add-screw="'+key+'"'+(length>0?'':' disabled')+'>+ Vis '+label+'</button>'+
    '<button type="button" class="compact" data-parapet-remove="'+key+'"'+(list(d[key]).length?'':' disabled')+'>− Vis '+label+'</button></div>').join('')+'</div>';
  host.querySelector('[data-parapet-preview]').innerHTML=screwButtons+
   '<label class="row"><input type="checkbox" style="width:auto" data-parapet-field="dripAnchor"'+(d.dripAnchor?' checked':'')+'> Tôle engagée dans le pli · considérer le rayon comme un appui</label>'+
   draw(d,g)+(d.dripAnchor?'<p>Appui linéaire au contact dans le rayon, enregistré pour le calcul.</p>':'')+(g.valid?'<h3>Vue 3D · profondeur et rangées de vis</h3><div class="row"><button type="button" class="compact" data-parapet-add-row'+(g.rows.length>=200?' disabled':'')+'>+ Ajouter une rangée de vis</button><button type="button" class="compact" data-parapet-remove="rows"'+(g.rows.length?'':' disabled')+'>− Retirer une rangée</button></div>'+drawRows(d,g):'')+
   (!g.validFastener?'<p role="alert">Vérifie les diamètres. La rondelle doit avoir un diamètre au moins égal à celui de la vis.</p>':'')+
   (g.valid?table(['Rangée','Axe depuis le bord (mm)','Nombre de vis'],g.rows.map((x,i)=>[i+1,fmt(x),g.faces.reduce((n,f)=>n+f[4].length,0)])):
    '<p role="alert">Vérifie les cotes, les axes hors tôle et les rangées superposées.</p>');
 }
 function render(){
  const panel=[
   '<h3>Matière de la tôle</h3><div class="form-grid">'+
   '<label class="field">Matériau<select data-parapet-field="material">'+['EN AW-5005','EN AW-5754','EN AW-6082','S235','S355','Inox 1.4301','Inox 1.4404'].map(x=>'<option'+(x===d.material?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('thickness')+'<label class="field">Finesse du maillage<select data-parapet-field="meshPreset">'+
   Object.entries(parapetMeshes).map(([key,mesh])=>'<option value="'+key+'"'+((d.meshPreset??'standard')===key?' selected':'')+'>'+mesh.label+' · pas global max. '+mesh.step+' mm</option>').join('')+
   '</select></label></div><p>Raffinement local à 0,5 mm près des axes de vis.</p><div data-parapet-strength></div>'+
   '<h3>Fixations</h3><div class="form-grid">'+field('screwDiameter')+field('washerDiameter')+'</div>'+
   '<p>Diamètres communs à la fiche. Les réactions sont calculées aux axes des vis.</p>'+
   '<p>Clique sur une cote du dessin pour la modifier.</p><div data-parapet-preview></div>'+
   '<h3>Géométrie de la coupe</h3><div class="form-grid">'+['width','left','right','slope','leftAngle','rightAngle','lip','lipAngle','radius','length'].map(k=>field(k)).join('')+'</div>'+
   '<h3>Implantation des vis</h3><p>Sépare les positions par un point-virgule. Un champ vide indique une face sans vis. La coupe indique les axes et les plis théoriques.</p><div class="form-grid">'+
   ['top','front','rear'].map(k=>field(k,'text')).join('')+['rows','start','end'].map(k=>field(k)).join('')+field('distribution','text')+
   '</div>',
   '<p><a href="#actions">Ouvrir Actions SIA du projet</a></p>'+(winds.length?windTable(winds,selectedWinds()):'<p>Aucun cas de vent net prédéfini pour ce projet.</p>'),
   combinationGrid(actionRows(),cases),
   resultMarkup('ELU'),resultMarkup('ELS'),'<div data-parapet-annex></div>',reviewMarkup()
  ][tab];
  const printStyle='<style>@media print{[data-parapet-reactions],[data-parapet-review-card]{display:none!important}}</style>';
  if(embedded){
   host.innerHTML=printStyle+(embedded.tab===3?'<div class="row">'+[3,4].map(index=>
    '<button type="button" data-parapet-tab="'+index+'"'+(tab===index?' aria-current="step"':'')+'>'+steps[index]+'</button>').join('')+'</div>':'')+
    '<h3>'+steps[tab]+'</h3>'+panel+'<p role="status"></p>';
  }else host.innerHTML=printStyle+'<p><a href="#acroteres">Retour aux acrotères</a></p><div class="facade-workspace"><aside class="facade-sidebar"><nav aria-label="Étapes de la tôle d’acrotère">'+
   steps.map((name,i)=>'<button type="button" data-parapet-tab="'+i+'"'+(i===tab?' aria-current="step"':'')+'>'+name+'</button>').join('')+
   '</nav></aside><section class="panel"><div data-calculation-versions></div><h2>'+steps[tab]+'</h2>'+panel+'<p role="status"></p></section></div>';
  if(!embedded)bindCalculationVersions(host,{read:()=>d,busy:()=>running,refresh:render,write:next=>{
   next.caseReviews={};
   try{localStorage.setItem(key,JSON.stringify(next));}catch{return false;}
   d=next;cases=d.cases;results.clear();return true;
  }});
  if(tab===0)preview();
  for(const output of host.querySelectorAll('[data-parapet-result]'))bindCassetteField(output.querySelector('[data-shell-field]'),viewed(results.get(output.dataset.parapetResult)));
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
    const fields=key==='rows'?['rows','start','end','distribution']:[key];
    if(key==='rows'){
     d.rows=remaining.length;
     if(remaining.length){
      d.start=remaining[0];
      d.end=d.length-remaining.at(-1);
     }
     const gap=remaining.length>1?(remaining.at(-1)-remaining[0])/(remaining.length-1):0;
     d.distribution=remaining.some((x,i)=>Math.abs(x-d.start-i*gap)>1e-6)?remaining.join('; '):'';
    }else d[key]=remaining.join('; ');
    for(const field of fields)host.querySelector('[data-parapet-field="'+field+'"]').value=d[field];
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
 host.onclick=event=>{
  if(embedded)event.stopPropagation();
  const report=event.target.closest('[data-parapet-report]');
  if(report){void createReport(report);return;}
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
   for(const field of key?[key]:['rows','start','end','distribution']){
    host.querySelector('[data-parapet-field="'+field+'"]').value=d[field];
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
 host.onchange=event=>{
  if(embedded)event.stopPropagation();
  const target=event.target;
  if(target.hasAttribute('data-parapet-case-review')){
   const item=cases.find(c=>c.id===target.dataset.parapetCaseReview);
   if(!item||!resultAvailable(item))return;
   const reviews=d.caseReviews??={};
   if(target.checked)reviews[item.id]={signature:reviewSignature(item),date:new Date().toISOString()};
   else delete reviews[item.id];
   save();
   embedded?.review(item,target.checked?caseMarkup(item,results.get(item.id),true):'');
   const text=target.closest('[data-parapet-review-card]').querySelector('[data-parapet-review-status]');
   text.textContent=approval(item)?'Cas retenu pour le rapport.':'À confirmer pour inclure ce cas dans le rapport.';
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
   if((field==='screwDiameter'||field==='washerDiameter')&&target.value===''){
    d[field]='';results.clear();save();preview();
   }
   return;
  }
  d[field]=event.target.type==='checkbox'?event.target.checked:event.target.type==='number'?event.target.valueAsNumber:event.target.value;
  results.clear();save();
  if(tab===0){
   preview();
   if(field==='dripAnchor')host.querySelector('[data-parapet-field=dripAnchor]')?.focus({preventScroll:true});
  }
 };
 render();
}
