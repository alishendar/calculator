import {section as verifySection,torsionConstant as sectionTorsion,memberNeedsTorsion} from './facade-analysis.mjs';
import {facadeJunctionReleases} from './facade-model.mjs';
import {reportLoad} from './report-opening.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';
import {windTable,combinationGrid} from './charge-tables.mjs';
import {plausibilityMarkup,validationFor,savePlausibility,facadeValidationContext,calculationDependencies} from './plausibility.mjs';
import {restraintSymbol,locksFromIndices} from './restraint-symbol.mjs';
import {staticScheme} from './static-scheme.mjs';
import {profileAtMemberLength} from './profile-dxf/studio-record.mjs';
import {modes,validModes,factorFor} from './sia260-factors.mjs';
import {aluminiumSectionResistance,elasticSteelResistance} from './sections/resistance.mjs';
import {facadeLoads,analyseFacade,torsionConstant} from './facade-analysis.mjs';
import {esc,fmt,table,geometryView,geometryReport,printReport,label,length,unit} from './facade-report.mjs';

const tabs=['Élément à contrôler','Actions SIA','Cas de charges ELU / ELS','Répartition des charges','ELU · Résultats statiques 3D','ELU · Contrôle des profilés','ELS · Résultats statiques 3D','Contrôle de plausibilité','Plans et annexes'];
const effortNames=['N','Vy','Vz','Mt','My','Mz'];
const globalEffortNames=['FX','FY','FZ','MX','MY','MZ'];
const zones=['Rx','Ry','Rz','Mx','My','Mz'];
const maxAbs=values=>Math.max(0,...values.map(Math.abs));
const num=(value,attr)=>'<input type="number" step="any" '+attr+' value="'+esc(value??'')+'">';
const option=(value,text,selected)=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(text)+'</option>';
const button=(text,attr)=>'<button type="button" '+attr+'>'+text+'</button>';
const section=(title,html)=>'<h2>'+title+'</h2>'+html;

const diagramLegend='<p class="muted">X, Y, Z en noir · repère global. x, y, z en rouge · repères locaux. x suit la barre, y et z tournent avec le profilé.</p>';
function facadeProjection(angle,tilt,scale,center,screen){
 const yaw=angle*Math.PI/180,pitch=tilt*Math.PI/180;
 const c=Math.cos(yaw),s=Math.sin(yaw),up=Math.cos(pitch),depth=Math.sin(pitch);
 return values=>{
  const [x,y,z]=values.map((v,i)=>v-center[i]);
  return [screen[0]+scale*(y*c+x*s),screen[1]+scale*(depth*(y*s-x*c)-up*z)];
 };
}
function diagram(result,kind,view,project,{global=true,local=true,amplification=null,effortFrame='local',showLegend=true,tilt=30}={}){
 const {nodes,pieces,reactions}=result;
 const size=Math.max(...nodes.map(p=>p[1]),...nodes.map(p=>p[2]),.01);
 const peak=maxAbs(pieces.flatMap(p=>p.displacements.flat()));
 const point=facadeProjection(view,tilt,170/size,[0,size/2,size/2],[260,230]);
 const path=(points,color,width,dash='')=>'<polyline points="'+points.map(p=>point(p).join(',')).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" '+dash+'/>';
 const scale=amplification??(peak?size*.2/peak:0);
 const original=pieces.map(p=>path(p.ends.map(i=>nodes[i]),'#83959a',1.6)).join('');
 const deformed=kind==='ELS'?pieces.map(p=>{
  const [a,b]=p.ends.map(i=>nodes[i]);
  return path(p.displacements.map((d,i)=>a.map((v,j)=>v+(b[j]-v)*i/(p.displacements.length-1)+d[j]*scale)),'#bc1327',2.7);
 }).join(''):'';
 const globalEfforts=effortFrame==='global';
 const names=globalEfforts?globalEffortNames:effortNames;
 const component=Number(kind), effortUnit=component<3?' kN':' kN·m';
 let critical=null;
 if(kind!=='ELS')for(const piece of pieces){
  const values=globalEfforts?piece.globalEfforts:piece.efforts;
  const stations=globalEfforts?piece.globalEffortStations:piece.effortStations;
  values.forEach((effort,i)=>{
   const value=effort[component];
   if(Number.isFinite(value)&&(!critical||Math.abs(value)>Math.abs(critical.value)))
    critical={piece,value,station:stations[i]};
  });
 }
 const largest=Math.abs(critical?.value??0);
 let maximum='',maximumLocation='';
 if(largest>1e-9&&Number.isFinite(critical.station)){
  const {piece,value,station}=critical;
  const [a,b]=piece.ends.map(i=>nodes[i]);
  const member=result.members?.find(item=>item.id===piece.member);
  const base=a.map((v,i)=>v+(b[i]-v)*station/piece.L);
  const tip=[value/largest*size*.24,base[1],base[2]];
  const [x,y]=point(tip),[footX,footY]=point(base);
  const localStation=piece.start+station-(member?.start??piece.start);
  maximumLocation=' · '+esc(member?.name??piece.member)+' · x = '+length(project,localStation)+' '+unit(project);
  maximum='<g><title>'+esc(names[component]+' = '+fmt(value)+effortUnit)+'</title>'+
   path([base,tip],'#a71930',1.4)+
   '<circle cx="'+footX+'" cy="'+footY+'" r="2.6" fill="#a71930"/>'+
   '<circle cx="'+x+'" cy="'+y+'" r="4.3" fill="#a71930" stroke="white" stroke-width="1.4"/></g>';
 }
 const efforts=kind!=='ELS'?pieces.map(p=>{
  const [a,b]=p.ends.map(i=>nodes[i]);
  const curve=(globalEfforts?p.globalEffortCurve:p.effortCurve).map((e,i)=>[largest?e[Number(kind)]/largest*size*.24:0,a[1]+(b[1]-a[1])*i/16,a[2]+(b[2]-a[2])*i/16]);
  return path([a,...curve,b],'#007f84',2)+curve.filter((_,i)=>i%2===0).map(v=>path([[0,v[1],v[2]],v],'#53919a',.65)).join('');
 }).join(''):'';
 const anchors=reactions.map(a=>{
  const [x,y]=point(nodes[a.n]);
  return restraintSymbol(x,y,locksFromIndices(a.blocked),{scale:.75,label:a.name});
 }).join('');
 const triad=(origin,vectors,names,color,projectAxis,axisLength,font,weight)=>vectors.map((d,i)=>{
  const end=origin.map((v,j)=>v+d[j]*axisLength),[x,y]=projectAxis(end),[ox,oy]=projectAxis(origin);
  return '<line x1="'+ox+'" y1="'+oy+'" x2="'+x+'" y2="'+y+'" stroke="'+color+'" stroke-width="'+weight+'"/>'+
   '<text x="'+(x+3)+'" y="'+(y+3)+'" fill="'+color+'" font-size="'+font+'">'+names[i]+'</text>';
 }).join('');
 const corner=facadeProjection(view,tilt,25,[0,0,0],[375,340]);
 const axes=global?'<g><rect x="339" y="306" width="72" height="70" rx="4" fill="#f6f9fa" stroke="#cbd6d8"/>'+
  triad([0,0,0],[[1,0,0],[0,1,0],[0,0,1]],['X','Y','Z'],'#18272c',corner,1,10,1.7)+'</g>':'';
 const localAxes=local?[...new Set(pieces.map(p=>p.member))].map(id=>{
  const spans=pieces.filter(p=>p.member===id),p=spans[Math.floor(spans.length/2)];
  const [a,b]=p.ends.map(i=>nodes[i]);
  return triad(a.map((v,i)=>(v+b[i])/2),p.T.slice(0,3).map(r=>r.slice(0,3)),['x','y','z'],'#bc1327',point,size*.065,8,.9);
 }).join(''):'';
 return '<svg class="facade-3d" viewBox="100 100 320 285" role="img" aria-label="Ossature et résultats en trois dimensions">'+original+deformed+efforts+anchors+localAxes+maximum+axes+'</svg><p class="muted">'+(kind==='ELS'?'Déformée amplifiée × '+fmt(scale,1)+' · déplacement maximal par composante '+length(project,peak)+' '+unit(project):'Diagramme '+names[Number(kind)]+' déporté suivant X · maximum absolu '+fmt(largest)+effortUnit+maximumLocation+(globalEfforts?' · repère global':' · repère local des barres'))+'</p>'+(showLegend?diagramLegend:'');
}

function tributaryDiagram(model){
 const colors=['#a4c4d4','#c0d5c4','#efd3ad','#d2c4de'];
 const width=model.posts.at(-1).x, height=model.area/width;
 const polygon=(points,color)=>'<polygon points="'+points.map(([x,y])=>x+','+(-y)).join(' ')+'" fill="'+color+'" stroke="#fff" stroke-width="'+(Math.max(width,height)*.002)+'"/>';
 const bays=model.cells.map(({x,y,width:w,height:h,index})=>{
  const n=Math.min(w,h)/2;
  const p=[[0,0],[w,0],[w,h],[0,h],[n,n],[w-n,n],[w-n,h-n],[n,h-n]];
  return '<g transform="translate('+x+' '+(-y)+')"><title>Baie R'+index+'</title>'+
   [[0,3,7,4],[1,2,6,5],[0,1,5,4],[3,2,6,7]].map((ids,i)=>polygon(ids.map(j=>p[j]),colors[i])).join('')+'</g>';
 }).join('');
 return '<svg class="facade-tributary" viewBox="0 '+(-height)+' '+width+' '+height+'" role="img" aria-label="Surfaces tributaires à 45 degrés par baie">'+bays+'</svg>';
}

function actionPreview(f,p,value){
 const size=Math.max(f.width,f.height);
 if(!(size>0))return '';
 const at=([x,y,z])=>[100+(y*.8+x*.6)*245/size,310+(-z+(y*.28-x*.38))*245/size];
 const segment=(a,b,color,weight=1.5)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+weight+'"/>';
 const point=(y,z)=>at([0,y,z]);
 const posts=new Map(f.posts.map(m=>[m.id,m.id==='left'?0:m.id==='right'?f.width:m.x]));
 const beams=new Map(f.beams.map(m=>[m.id,m.id==='bottom'?0:m.id==='top'?f.height:m.y]));
 const frame=f.posts.map(m=>segment(point(posts.get(m.id),m.spanMode==='between'?beams.get(m.startBeam??'bottom'):0),point(posts.get(m.id),m.spanMode==='between'?beams.get(m.endBeam??'top'):f.height),'#53656c',2)).join('')+
  f.beams.map(m=>segment(point(posts.get(m.start),beams.get(m.id)),point(posts.get(m.end),beams.get(m.id)),'#53656c',2)).join('');
 const arrow=(a,b,color)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1;
  const corners=[-1,1].map(k=>[b[0]-(8*dx+k*4*dy)/n,b[1]-(8*dy-k*4*dx)/n]);
  return segment(a,b,color,2)+'<polygon points="'+[b,...corners].map(point=>point.join(',')).join(' ')+'" fill="'+color+'"/>';
 };
 const triad=['X','Y','Z'].map((label,i)=>{
  const end=at([0,1,2].map(j=>i===j?size*.2:0));
  return arrow(at([0,0,0]),end,'#18272c')+'<text x="'+(end[0]+5)+'" y="'+(end[1]+4)+'">'+label+'</text>';
 }).join('');
 let force='';
 if(p.fullWidth&&Number.isFinite(p.height)&&p.height>=0&&p.height<=f.height){
  force=segment(point(0,p.height),point(f.width,p.height),'#bc1327',3);
  const dx=size*.18*p.sign*Math.sign(value||1);
  for(const fraction of [.15,.5,.85]){
   const y=f.width*fraction;
   force+=arrow(at([-dx,y,p.height]),point(y,p.height),'#bc1327');
  }
 }else if([p.y,p.z].every(Number.isFinite)&&p.y>=0&&p.y<=f.width&&p.z>=0&&p.z<=f.height){
  const start=[0,p.y,p.z],a=at(start);
  force='<circle cx="'+a[0]+'" cy="'+a[1]+'" r="5" fill="#bc1327"/>';
  if([0,1,2].includes(p.axis)&&p.sign){
   const b=at(start.map((v,i)=>i===p.axis?v+size*.22*p.sign*Math.sign(value||1):v));
   force+=arrow(a,b,'#bc1327')+'<text x="'+(b[0]+6)+'" y="'+(b[1]-6)+'" fill="#bc1327">'+fmt(Math.abs(value))+' kN</text>';
  }
 }
 return '<svg class="facade-load-diagram" viewBox="35 0 355 410" role="img" aria-label="'+(p.fullWidth?'Vue 3D de la charge de garde-corps':'Vue 3D du point sismique')+' et du repère global">'+frame+triad+force+'</svg>';
}

const loadStyles={
 profiles:{label:'Poids propre · profilés',color:'#a21936'},
 fills:{label:'Poids propre · remplissages',color:'#935018'},
 wind:{label:'Vent',color:'#006c83'},
 railing:{label:'Garde-corps',color:'#663493'},
 seismic:{label:'Séisme',color:'#296338'}
};
function facadeLoadStyle(load){
 return loadStyles[load.weightGroup]??(load.fullWidth?loadStyles.railing:load.style??{label:load.source,color:'#44545c'});
}
function loadLegend(styles){
 const items=new Map(styles.map(({label,color})=>[label,color]));
 return '<ul class="facade-load-legend">'+[...items].map(([label,color])=>'<li><span style="background:'+color+'" aria-hidden="true"></span>'+esc(label)+'</li>').join('')+'</ul>';
}

function loadDiagram(basis,lines,fullWidthLoads,seismicPoints,angle,tilt){
 const {members,model}=basis,width=model.posts.at(-1).x,height=model.area/width;
 const scale=330/Math.max(width,height);
 const project=facadeProjection(angle,tilt,scale,[0,width/2,height/2],[250,230]);
 const at=(m,p)=>project(m.post?[0,m.at,p]:[0,p,m.at]);
 const origin=project([0,0,0]);
 const vector=[0,1,2].map(axis=>project([0,1,2].map(i=>i===axis?1:0)).map((v,i)=>v-origin[i]));
 const segment=(a,b,color,weight)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+weight+'"/>';
 const frame=members.map(m=>segment(at(m,m.start),at(m,m.end),'#809398',2)).join('');
 const railingLines=fullWidthLoads.map(l=>segment(project([0,0,l.height]),project([0,l.width,l.height]),loadStyles.railing.color,3)).join('');
 const markers=seismicPoints.map(p=>{
  const [x,y]=project([0,p.y,p.z]);
  return '<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+loadStyles.seismic.color+'"><title>Point sismique</title></circle>';
 }).join('');
 const arrows=lines.map(l=>{
  const {color,label}=facadeLoadStyle(l);
  const m=members.find(m=>m.id===l.member);
  const vectorLength=Math.hypot(...vector[l.axis]);
  if(vectorLength<1e-8)return '';
  const d=vector[l.axis].map(v=>v*Math.sign(l.value)/vectorLength);
  const count=l.point?1:Math.min(9,Math.max(2,Math.ceil((l.end-l.start)*scale/35)));
  return '<g><title>'+esc(label+' · '+m.name)+'</title>'+
   Array.from({length:count},(_,i)=>{
    const b=at(m,l.start+(l.end-l.start)*(i+.5)/count);
    const a=b.map((v,i)=>v-d[i]*27);
    const head=[-1,1].map(sign=>[b[0]-7*d[0]+sign*3*d[1],b[1]-7*d[1]-sign*3*d[0]]);
    return segment(a,b,color,1.5)+'<polygon points="'+[b,...head].map(p=>p.join(',')).join(' ')+'" fill="'+color+'"/>';
   }).join('')+'</g>';
 }).join('');
 return '<svg class="facade-load-diagram" viewBox="45 30 415 410" role="img" aria-label="Charges appliquées à l’ossature">'+frame+railingLines+arrows+markers+'</svg>'+
  loadLegend([...lines.map(facadeLoadStyle),...fullWidthLoads.map(()=>loadStyles.railing),...seismicPoints.map(()=>loadStyles.seismic)]);
}

function memberSituation(member,members,project){
 const width=Math.max(...members.map(m=>m.post?m.at:m.end),1e-9);
 const height=Math.max(...members.map(m=>m.post?m.end:m.at),1e-9);
 const scale=Math.min(240/width,105/height);
 const coordinate=(m,s)=>m.post?[30+m.at*scale,120-s*scale]:[30+s*scale,120-m.at*scale];
 const frame=members.map(m=>{
  const [x1,y1]=coordinate(m,m.start),[x2,y2]=coordinate(m,m.end);
  const highlight=m.id===member.id;
  return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+(highlight?'#bc1327':'#83959a')+'" stroke-width="'+(highlight?3:1.3)+'"/>';
 }).join('');
 return '<svg class="facade-member-position" viewBox="0 0 290 145" role="img" aria-label="Position de '+esc(member.name)+' dans l’élévation">'+frame+'<text x="30" y="139" font-size="10">Y → · Z ↑</text></svg>'+
  '<p>'+ (member.post?'Y':'Z')+' = '+length(project,member.at)+' '+unit(project)+' · '+(member.post?'Z':'Y')+' de '+length(project,member.start)+' à '+length(project,member.end)+' '+unit(project)+'</p>';
}

function memberStaticScheme(member,{basis,f},result,terms,project){
 const L=member.end-member.start,tolerance=1e-7,inside=position=>position>=member.start-tolerance&&position<=member.end+tolerance;
 const stations=result.reactions.flatMap(reaction=>{
  const [,y,z]=result.nodes[reaction.n],at=member.post?y:z,pos=member.post?z:y;
  return Math.abs(at-member.at)<tolerance&&inside(pos)?[{label:'Attache '+reaction.name,position:pos-member.start,kind:'support',locks:locksFromIndices(reaction.blocked),details:'Rotations libres aux attaches : '+['θX','θY','θZ'].filter((_,i)=>!reaction.blocked.includes(i+3)).join(', ')}]:[];
 });
 for(const other of basis.members){
  if(other.post===member.post||!inside(other.at)||member.at<other.start-tolerance||member.at>other.end+tolerance)continue;
  const key=member.post?member.id+'|'+other.id:other.id+'|'+member.id;
  const frame=f.junctionFrames?.[key]??'global';
  const rotations=facadeJunctionReleases(f,key).filter(dof=>['rx','ry','rz'].includes(dof)).map(dof=>'θ'+(frame==='global'?dof[1].toUpperCase():dof[1]));
  const repere={global:'global',post:'local montant',rail:'local traverse'}[frame];
  stations.push({label:rotations.length?'Rotule · '+rotations.join(', ')+' · '+repere:'Jonction · '+other.name,
   position:other.at-member.start,kind:rotations.length?'hinge':'junction',
   locks:['ux','uy','uz','rx','ry','rz'].filter(dof=>!facadeJunctionReleases(f,key).includes(dof)),details:other.name+' · Repère '+repere});
 }
 const loads=basis.lines.filter(line=>line.member===member.id&&terms[line.id]).map(line=>{
  const style=facadeLoadStyle(line);
  const value=line.value*terms[line.id];
  return {position:line.start-member.start,end:line.point?null:line.end-member.start,sign:Math.sign(value),axis:line.axis,
   ...style};
 });
 return staticScheme({length:L,stations,loads,loadsOnMember:true,memberPost:member.post,compactLoads:true,formatLength:value=>length(project,value)+' '+unit(project)})+
  loadLegend(loads);
}
function memberPlots(member,result,project){
 const spans=result.pieces.filter(p=>p.member===member.id).sort((a,b)=>a.start-b.start);
 const L=member.end-member.start;
 if(!spans.length||!(L>0))return '';
 const draw=(component)=>{
  const peak=maxAbs(spans.flatMap(p=>p.effortCurve.map(v=>v[component])));
  const x=s=>40+510*(s-member.start)/L,y=v=>62-(peak?v/peak*36:0);
  let path='',previousEnd;
  for(const {start,L:length,effortCurve} of spans){
   if(!effortCurve.length)continue;
   const contiguous=previousEnd!==undefined&&Math.abs(start-previousEnd)<1e-7;
   const last=effortCurve.length-1;
   effortCurve.forEach((v,i)=>{
    const position=i===0&&contiguous?previousEnd:start+length*(last?i/last:0);
    path+=(i||contiguous?'L':'M')+x(position)+' '+y(v[component]);
   });
   previousEnd=start+length;
  }
  return '<svg class="facade-profile-plot" viewBox="0 0 600 123" role="img" aria-label="'+effortNames[component]+' en fonction de x local"><path d="M40 62H550" stroke="#98a5a9"/>'+
   '<path d="'+path+'" fill="none" stroke="#007f84" stroke-width="2"/>'+
   '<text x="40" y="20">'+effortNames[component]+' · |max| '+fmt(peak)+(component<3?' kN':' kN·m')+'</text><text x="40" y="117">0</text><text x="550" y="117" text-anchor="end">'+length(project,L)+' '+unit(project)+' → x local</text></svg>';
 };
 const directions=spans[0].T.slice(0,3).map(r=>r.slice(0,3).map(v=>fmt(v,3)).join(', '));
 return '<p>Axes locaux exprimés dans le repère global (X, Y, Z) · '+directions.map((v,i)=>['x','y','z'][i]+' = ('+v+')').join(' · ')+'</p><div class="facade-profile-plots">'+[0,1,2,3,4,5].map(draw).join('')+'</div>';
}

export function mountCalculation(host,project,availableActions,save){
 const facades=project.elements.filter(e=>e.kind==='Panneau de façade');
 const data=structuredClone(project.facadeStudies??{});
 const requested=location.hash.split('/')[1];
 let id=facades.find(e=>encodeURIComponent(e.id)===requested)?.id??facades.find(e=>e.id===project.lastFacadeStudy)?.id??facades[0].id;
 const selectedCases={ELU:'',ELS:''};
 let visibleActions=null;
 const printRequested=location.hash.split('/')[2]==='imprimer';
 let step=printRequested?7:0,angle=35,message='';
 const groups=['Poids propre','Vent','Neige','Exploitation','Séisme','Garde-corps','Valeurs du projet'];
 const hasValue=a=>a.value!=null&&String(a.value).trim()!==''&&Number.isFinite(Number(a.value));
 const windPressure=a=>a.family==='Vent'&&a.unit==='kN/m²'&&hasValue(a);
 const supported=a=>a.id==='G'||(hasValue(a)&&a.unit==='kN/m²'&&(windPressure(a)&&!a.exteriorOnly||(a.normal??!['Neige','Exploitation','Permanente'].includes(a.family))));
 const placeable=a=>a.id!=='G'&&hasValue(a)&&['kN','kN/m'].includes(a.unit);
 const placements=()=>study().placements??={};
 const railing=a=>a.family==='Garde-corps'&&a.unit==='kN/m';
 const railingPlacement=a=>{
  const p=placements()[a.id];
  return {fullWidth:true,height:p?.fullWidth?p.height:1,sign:p?.sign===-1?-1:1};
 };
 const seismic=a=>a.family==='Séisme'&&a.unit==='kN';
 const seismicPlacement=a=>{
  const p=placements()[a.id];
  return p?.seismic?p:{seismic:true};
 };
 const assigned=a=>{
  if(railing(a))return hasValue(a);
  if(seismic(a)){const p=seismicPlacement(a);return hasValue(a)&&[p.y,p.z].every(Number.isFinite)&&[0,1,2].includes(p.axis)&&[-1,1].includes(p.sign);}
  const p=placements()[a.id];
  return placeable(a)&&p?.member&&[0,1,2].includes(p.axis)&&[-1,1].includes(p.sign)&&Number.isFinite(p.start)&&(a.unit==='kN'||Number.isFinite(p.end));
 };
 const scale=()=>({mm:1000,cm:100,m:1})[unit(project)];
 const candidates=[{id:'G',name:'Poids propre · géométrie',source:'Géométrie de l’élément',unit:'kN',group:'Poids propre'},...availableActions.filter(a=>a.id!=='G')];
 const study=()=>data[id]??={actions:['G'],cases:[]};
 const element=()=>facades.find(e=>e.id===id);
 let geometry, displayedResult;
 const viewOptions={global:true,local:true,amplification:null,effortFrame:'local',tilt:30};
 let drawLoads=null;
 const changeElement=()=>{geometry=geometryView(project,element());selectedCases.ELU=selectedCases.ELS='';visibleActions=null;};
 changeElement();
 const actionRows=()=>candidates.filter(a=>study().actions.includes(a.id));
 const count=(key)=>study().cases.filter(c=>c.state===key).length;
 function results(){
  const f=geometry.read().facade;
  const included=actionRows();
  if(study().actions.some(id=>!included.some(a=>a.id===id)))throw Error('Une action sélectionnée a disparu des Actions SIA. Vérifier la sélection et les coefficients.');
  const basis=facadeLoads(f,included.filter(a=>supported(a)||assigned(a)).map(a=>assigned(a)?{...a,placement:railing(a)?railingPlacement(a):seismic(a)?seismicPlacement(a):placements()[a.id]}:a));
  const actionsById=new Map(included.map(action=>[action.id,action]));
  for(const line of basis.lines){
   const action=actionsById.get(line.id);
   if(action)line.style=railing(action)?loadStyles.railing:seismic(action)?loadStyles.seismic:
    (action.group??action.family)==='Vent'||action.zone?loadStyles.wind:null;
  }
  return {f,basis};
 }
 function run(c,prepared){
  try{
   if(!Object.entries(c.terms).some(([id,v])=>v&&actionRows().some(a=>a.id===id)))throw Error('Renseigner au moins un coefficient non nul.');
   if(actionRows().filter(a=>a.zone&&c.terms[a.id]).length>1)throw Error('Choisir un seul cas de vent par combinaison.');
   const unassigned=actionRows().filter(a=>c.terms[a.id]&&!supported(a)&&!assigned(a));
   if(unassigned.length)throw Error('Application sur la façade à définir pour : '+unassigned.map(a=>a.name).join(', ')+'.');
   const {f,basis}=prepared??results();
   return {value:analyseFacade(f,basis,project.profiles,c.terms)};
  }catch(error){return {error:error.message}}
 }
 function actions(){
  const missing=study().actions.filter(id=>!candidates.some(a=>a.id===id));
  const members=geometry.read.snapshot().facade;
  const memberOptions=[...members.posts,...members.beams];
  const placement=a=>{
   if(!placeable(a)||!study().actions.includes(a.id))return '';
   if(seismic(a)){
    const p=seismicPlacement(a),pos=key=>num(p[key]==null?'':p[key]*scale(),'data-placement="'+key+'" min="0"');
    return '<div class="facade-case facade-placement" data-placement-action="'+esc(a.id)+'"><div class="facade-placement-fields"><div class="form-grid"><label class="field">Y depuis la gauche ('+unit(project)+')'+pos('y')+'</label><label class="field">Z depuis le bas ('+unit(project)+')'+pos('z')+'</label>'+
     '<label class="field">Sens global<select data-placement="direction">'+option('','Choisir',p.axis==null?'':p.axis+','+p.sign)+
     ['X','Y','Z'].flatMap((axis,i)=>[1,-1].map(sign=>option(i+','+sign,(sign>0?'+':'−')+axis,p.axis+','+p.sign))).join('')+'</select></label>'+
     '<label class="field">Transfert hors ossature<select data-placement="transfer">'+option('','Application directe sur l’ossature',p.transfer??'')+option('posts','Transfert aux deux montants voisins',p.transfer)+'</select></label></div>'+
     '<p>X = 0 au point d’application, dans le plan de l’élément. Pour un point dans une baie, le transfert aux deux montants suppose une liaison capable de transmettre l’effort.</p>'+
     '</div><div data-action-preview>'+actionPreview(members,p,Number(a.value))+'</div></div>';
   }
   if(railing(a)){
    const p=railingPlacement(a);
    return '<div class="facade-case facade-placement" data-placement-action="'+esc(a.id)+'"><div class="facade-placement-fields"><div class="form-grid"><label class="field">Hauteur depuis le bas ('+unit(project)+')'+
     num(p.height==null?'':p.height*scale(),'data-placement="height" min="0"')+'</label><label class="field">Sens perpendiculaire à la façade<select data-placement="direction">'+
     option('0,1','+X','0,'+p.sign)+option('0,-1','−X','0,'+p.sign)+'</select></label></div>'+
     '<p>Charge horizontale sur toute la largeur. Le modèle répartit la résultante sur les montants présents à cette hauteur, selon leurs largeurs tributaires. Le transfert réel doit correspondre au détail constructif.</p></div><div data-action-preview>'+actionPreview(members,p,Number(a.value))+'</div></div>';
   }
   const p=placements()[a.id]??{};
   const field=(key,name)=>'<label class="field">'+name+' ('+unit(project)+')'+num(p[key]==null?'':p[key]*scale(),'data-placement="'+key+'" min="0"')+'</label>';
   return '<div class="facade-case form-grid" data-placement-action="'+esc(a.id)+'"><label class="field">Profilé chargé<select data-placement="member">'+option('','Choisir',p.member??'')+
    memberOptions.map(m=>option(m.id,m.name,p.member)).join('')+'</select></label><label class="field">Sens global<select data-placement="direction">'+option('','Choisir',p.axis==null?'':String(p.axis)+','+p.sign)+
    ['X','Y','Z'].flatMap((axis,i)=>[1,-1].map(sign=>option(i+','+sign,(sign>0?'+':'−')+axis,String(p.axis)+','+p.sign))).join('')+'</select></label>'+
    field('start',a.unit==='kN'?'Position depuis le début du profilé':'Début de charge depuis le début du profilé')+
    (a.unit==='kN/m'?field('end','Fin depuis le début du profilé'):'')+'<small>Origine au bas du montant ou à gauche de la traverse.</small></div>';
  };
  const row=a=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(a.id)+'" '+(study().actions.includes(a.id)?'checked':'')+'><span><strong>'+esc(a.name)+'</strong><small>'+esc(a.id==='G'?'Calculé à partir des masses':(hasValue(a)?reportLoad(a.value,a.unit):'Valeur à renseigner')+' · '+a.source)+
   '</small>'+(supported(a)||assigned(a)?'':'<small>Application sur la façade à définir</small>')+'</span></label>'+placement(a);
  return '<p>Les actions sélectionnées apparaissent dans les cas ELU et ELS. Le vent agit suivant X. Une pression positive agit vers +X et une pression négative vers −X.</p><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   groups.map(group=>{
    const rows=candidates.filter(a=>(a.group??a.family)===group);
    return '<section class="facade-action-group"><h2>'+esc(group)+'</h2>'+(rows.length?(group==='Vent'?windTable(rows,study().actions,supported):rows.map(row).join('')):'<p class="muted">Aucune valeur disponible dans Actions SIA.</p>')+'</section>';
   }).join('')+missing.map(id=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(id)+'" checked>Action devenue indisponible · décocher pour la retirer</label>').join('');
 }
 function cases(){return combinationGrid(actionRows(),study().cases);}
 const weightDisplay=[{id:'G-profiles',name:'Poids propre · profilés'},{id:'G-fills',name:'Poids propre · remplissages'}];
 const displayActions=()=>actionRows().flatMap(a=>a.id==='G'?weightDisplay:[a]);
 function distribution(basis,printing=false){
  const cases=study().cases;
  const shown=id=>printing||!visibleActions||visibleActions.has(id);
  const picker=printing?'':'<fieldset class="facade-visible-actions"><legend>Charges à afficher</legend>'+displayActions().map(a=>'<label><input type="checkbox" data-show-action="'+esc(a.id)+'" '+(shown(a.id)?'checked':'')+'> '+esc(a.name)+'</label>').join('')+'</fieldset>';
  function view(c){
   const omitted=actionRows().filter(a=>shown(a.id)&&(!c||c.terms[a.id])&&!supported(a)&&!assigned(a));
   const lines=basis.lines.filter(l=>shown(l.weightGroup==='profiles'?'G-profiles':l.weightGroup==='fills'?'G-fills':l.id)).map(l=>({...l,value:l.value*(c?(c.terms[l.id]??0):1)})).filter(l=>l.value!==0);
   const fullWidth=(basis.fullWidthLoads??[]).filter(l=>shown(l.id)).map(l=>({...l,value:l.value*(c?(c.terms[l.id]??0):1)})).filter(l=>l.value!==0);
   const points=(basis.seismicPoints??[]).filter(p=>shown(p.id)&&(!c||c.terms[p.id]));
   const draw=()=>loadDiagram(basis,lines,fullWidth,points,angle,viewOptions.tilt);
   if(!printing)drawLoads=draw;
   const summary=(omitted.length?'<p>Application à définir · '+esc(omitted.map(a=>a.name).join(', '))+'</p>':'')+
    (lines.length||points.length?(printing?'':'<div class="row">'+rotationControls()+'</div>')+
     '<div data-load-3d>'+draw()+'</div>':'<p>Aucune charge appliquée pour cette sélection.</p>');
   return summary;
  }
  return picker+'<details><summary>Surfaces tributaires à 45°</summary>'+tributaryDiagram(basis.model)+'</details>'+
   (printing&&cases.length?cases.map(c=>'<h3>'+esc(c.state+' · '+c.name)+'</h3>'+view(c)).join(''):view());
 }
 function rotationControls(){
  return '<label class="field">Rotation horizontale<input type="range" min="-180" max="180" value="'+angle+'" data-angle></label>'+
   '<label class="field">Inclinaison verticale<input type="range" min="-80" max="80" value="'+viewOptions.tilt+'" data-tilt></label>';
 }
 function resultDiagrams(value,els,printing=false){
  if(els)return diagram(value,'ELS',angle,project,viewOptions);
  const names=viewOptions.effortFrame==='global'?globalEffortNames:effortNames;
  const cards=names.map((name,i)=>'<div class="facade-effort-card"><h4>'+name+'</h4>'+
   diagram(value,String(i),angle,project,{...viewOptions,showLegend:false})+'</div>');
  return diagramLegend+(printing?[0,2,4].map(i=>'<div class="report-effort-row">'+cards[i]+cards[i+1]+'</div>').join(''):
   '<div class="facade-effort-grid">'+cards.join('')+'</div>');
 }
 function resultView(c,r,basis,printing=false){
  if(!r?.value)return '<p class="muted">'+esc(r?.error??'Créer une combinaison ELU ou ELS.')+'</p>';
  const {value}=r,els=c.state==='ELS',u=unit(project);
  const globalEfforts=viewOptions.effortFrame==='global';
  const names=globalEfforts?globalEffortNames:effortNames;
  const rows=basis.members.map(m=>{
   const pieces=value.pieces.filter(p=>p.member===m.id);
   if(els){
    const span=m.end-m.start;
    const values=[0,1,2].map(i=>{
     const displacement=maxAbs(pieces.flatMap(p=>p.displacements.map(d=>d[i])));
     return [length(project,displacement),displacement>1e-12&&span>0?'L/'+fmt(span/displacement,0):'—'];
    });
    return [m.name,length(project,span),...values.flat()];
   }
   return [m.name,...names.map((_,i)=>fmt(maxAbs(pieces.flatMap(p=>(globalEfforts?p.globalEfforts:p.efforts).map(e=>e[i])))))];
  });
  const figures='<div data-facade-3d>'+resultDiagrams(value,els,printing)+'</div>';
  return (printing?'':'<div class="row">'+rotationControls()+'<label><input type="checkbox" data-axis="global" '+(viewOptions.global?'checked':'')+'> Repère global</label><label><input type="checkbox" data-axis="local" '+(viewOptions.local?'checked':'')+'> Repères locaux</label>'+(els?'<label class="field">Amplification ELS'+num(viewOptions.amplification,'data-amplification min="0" placeholder="Auto"')+'</label>':'')+
   (els?'':'<label class="field">Repère des efforts<select data-effort-frame>'+option('local','Local des barres',viewOptions.effortFrame)+option('global','Global X, Y, Z',viewOptions.effortFrame)+'</select></label>')+'</div>')+
   figures+
   '<h3>Maxima absolus par profilé</h3>'+table(['Profilé',...(els?['L ('+u+')','uX ('+u+')','Rapport X','uY ('+u+')','Rapport Y','uZ ('+u+')','Rapport Z']:names.map((n,i)=>n+(i<3?' (kN)':' (kN·m)')))],rows)+
   (els?'<p class="muted">L est la longueur de calcul du profilé. Chaque rapport L/n utilise le déplacement maximal absolu dans la direction indiquée, avec n arrondi à l’entier. Un tiret indique un déplacement nul ou négligeable.</p>':
    '<h3>Réactions aux attaches</h3>'+table(['Attache',...zones.map((n,i)=>n+',d'+(i<3?' (kN)':' (kN·m)'))],value.reactions.map(r=>[r.name,...r.values.map(v=>fmt(v))])));
 }
 function profileForBar(member){
  const profile=project.profiles.find(p=>p.id===member.ref);
  try{return {profile:profileAtMemberLength(profile,(member.end-member.start)*1000)};}
  catch(error){return {profile,error:error.message};}
 }
 function simpleBending(member,profile,steel,aluminium,available,printing){
  const {iy,wy,E}=profile??{};
  if(![iy,wy,E].every(value=>Number.isFinite(Number(value))&&Number(value)>0))return '';
  const signature=JSON.stringify([member.ref,member.start,member.end,member.rotation,profile.material,iy,wy,E]);
  const saved=study().simpleBending?.[member.id];
  const input=saved?.signature===signature?saved:{};
  const moments=available.filter(({e})=>Number.isFinite(e[4])).map(({c,e})=>({case:c.name,value:Math.abs(e[4])}));
  const critical=moments.reduce((a,b)=>!a||b.value>a.value?b:a,null);
  const moment=critical?.value??input.moment;
  const fd=steel?.fd??aluminium?.fd??input.fd;
  const resistance=fd>0?wy*fd/1e6:null;
  const stress=Number.isFinite(moment)?moment*1e6/wy:null;
  const ratio=stress!==null&&fd>0?stress/fd:null;
  const field=(key,label,value)=>'<label class="field">'+label+num(value,'min="'+(key==='fd'?'0.000001':'0')+'" data-simple-bending="'+key+'"')+'</label>';
  return '<section data-bending-member="'+esc(member.id)+'" data-bending-signature="'+esc(signature)+'"><h4>Flexion simple autour de y</h4>'+
   '<p>Charge centrée dans le plan de flexion retenu. Comparaison élastique de la contrainte My / Wy.</p>'+
   (printing?'':(critical?'':field('moment','Moment ELU saisi My (kN·m)',input.moment))+(steel||aluminium?'':field('fd','Résistance de calcul saisie (MPa)',input.fd)))+
   (aluminium?'<p>EN 1999-1-1 · f₀ = '+fmt(aluminium.fy)+' MPa · γM1 = '+fmt(aluminium.gammaM)+'</p>':'')+
   (aluminium?.conditional?'<p>Résultat indicatif pour un profilé filé non soudé, avec une épaisseur de paroi au plus égale à 25 mm. Confirmer les données dans la fiche du profilé.</p>':'')+
   table(['Iy (mm⁴)','Wy (mm³)','EIy (kN·m²)','My,Ed (kN·m)','Cas ELU','Contrainte (MPa)','Résistance de calcul (MPa)','My,Rd (kN·m)','Ed / Rd'],
    [[fmt(iy),fmt(wy),fmt(E*iy/1e9),fmt(moment),critical?esc(critical.case):input.moment!=null?'Saisie manuelle':'—',fmt(stress),fmt(fd),fmt(resistance),ratio===null?'—':fmt(100*ratio,1)+' %']],()=>ratio>1)+
   '</section>';
 }
 function checks(basis,printing=false){
  if(!count('ELU'))return '<p>Créer une combinaison ELU dans Cas de charges.</p>';
  const cases=study().cases.filter(c=>c.state==='ELU').map(c=>[c,run(c,basis)]);
  const broken=cases.filter(([,r])=>r.error);
  const resistanceNames=['Nt','Nc','Vy','Vz','Mt','My','Mz'];
  const units=['kN','kN','kN','kN','kN·m','kN·m','kN·m'];
  const members=basis.basis.members;
  return '<p><strong>SIA 263 · acier / EN 1999-1-1 · aluminium.</strong> Comparaison élastique à partir du profilé affecté. La traction et la compression se rapportent à la section brute. Les interactions, le voilement, le flambement, le déversement et les assemblages restent à vérifier.</p>'+
   broken.map(([c,r])=>'<p>'+esc(c.name+' · '+r.error)+'</p>').join('')+
   '<div class="facade-member-recaps">'+members.map(m=>{
    const {profile:p,error}=profileForBar(m);
    const connection=p?.calculatedConnection;
    const rigidity=error?'<p>'+esc(error)+'</p>':connection?'<p>'+esc(connection.method)+' · L = '+fmt(connection.lengthMm,1)+' mm · Iy = '+fmt(p.iy,0)+' mm⁴ · Iz = '+fmt(p.iz,0)+' mm⁴</p>'+connection.warnings.map(w=>'<p>'+esc(w)+'</p>').join(''):'';
    const title=status=>'<article class="facade-member-recap"><h3>'+esc(m.name)+' <span class="facade-check-status '+status+'">'+
     {passed:'✓ OK',failed:'✕ Non conforme',pending:'! À vérifier'}[status]+'</span></h3><h4>Situation de la barre</h4>'+
     memberSituation(m,members,project)+
     table(['Section','Nuance','Longueur ('+unit(project)+')','Rotation'],[[p?.name??'Profilé à définir',p?.material,length(project,m.end-m.start),fmt(Number(m.rotation)||0)+'°']])+
     rigidity;

    const profilePlots=cases.filter(([,r])=>r.value).map(([c,r])=>'<h4>'+esc(c.name)+'</h4>'+'<h4>Schéma statique et charges ELU</h4><p>Abscisses depuis le début de la barre. Sens des charges dans le repère global. '+(m.post?'+Z suit le montant vers le haut.':'+Y suit la traverse vers la droite.')+'</p>'+memberStaticScheme(m,basis,r.value,c.terms,project)+'<h4>Diagrammes des efforts</h4>'+memberPlots(m,r.value,project)).join('');
    const steel=elasticSteelResistance(p),aluminium=aluminiumSectionResistance(p);
    const capacity=steel??aluminium;
    const available=cases.flatMap(([c,r])=>(r.value?.pieces??[]).filter(p=>p.member===m.id).flatMap(p=>p.efforts.map(e=>({c,e}))));
    const bending=simpleBending(m,p,steel,aluminium,available,printing);
    if(!capacity)return title('pending')+profilePlots+bending+'<h4>Contrôle statique</h4><p>Résistances automatiques disponibles pour les profilés acier S235 et S355 dont la limite d’élasticité est renseignée. Matériau déclaré '+esc(p?.material||'non renseigné')+'.</p></article>';
    const rows=resistanceNames.map((n,i)=>{
     const demands=available.map(({c,e})=>({c,d:i===0?Math.max(0,e[0]):i===1?Math.max(0,-e[0]):Math.abs(e[i-1])}));
     const critical=demands.reduce((a,v)=>!a||v.d>a.d?v:a,null);
     const rd=capacity[n];
     const ratio=critical&&rd>0?critical.d/rd:null;
     return [n+' ('+units[i]+')',fmt(critical?.d),critical?.c.name??'—',rd>0?fmt(rd):'—',ratio==null?'—':fmt(100*ratio,1)+' %',ratio==null?(critical&&critical.d<=1e-9?'Non sollicité':'À vérifier séparément'):ratio>1?'Dépassé':broken.length?'Partiel':'Dans la limite'];
    });
    const status=rows.some(row=>row[5]==='Dépassé')?'failed':
     capacity.conditional||broken.length||!available.length||rows.some(row=>row[5]==='À vérifier séparément')?'pending':'passed';
    return title(status)+profilePlots+bending+'<h4>Contrôle statique</h4><p>Section et nuance issues de la fiche profilé · fyd = '+fmt(capacity.fd)+' MPa · γM1 = '+fmt(capacity.gammaM1??capacity.gammaM)+'.</p>'+
     (aluminium?'<p>Comparaison élastique par effort. Pour Vy et Vz, renseigner Avy et Avz dans la fiche du profilé.</p>':'')+table(['Effort','Ed','Cas ELU','Rd','Ed / Rd','Comparaison'],rows,row=>row[5]==='Dépassé')+'</article>';
   }).join('')+'</div>';
 }
 const resultState=()=>step===6?'ELS':'ELU';
 const resultCases=kind=>study().cases.filter(c=>c.state===kind);
 const activeCase=kind=>resultCases(kind).find(c=>c.id===selectedCases[kind])??resultCases(kind)[0];
 function sectionProperties(f,members){
  const property=value=>value==null||value===''||!Number.isFinite(Number(value))?'—':fmt(Number(value),2);
  return '<h3>Propriétés utilisées par barre</h3><p>Les charges sont appliquées sur les axes passant par les centres de gravité des profilés.</p><p>A est l’aire utilisée pour la rigidité axiale. Aeff indique l’aire efficace lorsqu’elle est déclarée séparément.</p>'+
   table(['Barre','Profilé / modèle','A utilisée (mm²)','Aeff (mm²)','Iy (mm⁴)','Iz (mm⁴)','Iyz (mm⁴)','Wy (mm³)','Wz (mm³)','E (N/mm²)','J (mm⁴)','Diagnostic'],members.map(member=>{
    const {profile,error}=profileForBar(member);
    const mode=profile?.calculatedConnection?.method??({rigid:'Rigide',rate:'Rigidité à choix'})[profile?.insulatedStudio?.sottasReportMode];
    let diagnosis=error??'';
    if(!diagnosis)try{verifySection(profile,{torsion:memberNeedsTorsion(f,member,members)});}catch(error){diagnosis=error.message;}
    return [member.name,[profile?.name,mode].filter(Boolean).join(' · '),
     ...[profile?.area,profile?.aeff??profile?.Aeff,profile?.iy,profile?.iz,profile?.iyz??(profile?0:null),profile?.wy,profile?.wz,profile?.E,sectionTorsion(profile)].map(property),
     [diagnosis,...(profile?.calculatedConnection?.warnings??[])].filter(Boolean).join(' ')];
   }));
 }
 function runSection(kind){
  let current;
  try{current=results()}catch(error){return '<p>'+esc(error.message)+'</p>';}
  const c=activeCase(kind);
  displayedResult=c?run(c,current):null;
  return (c?'<label class="field">Combinaison<select data-result-case>'+resultCases(kind).map(r=>option(r.id,r.name,c.id)).join('')+'</select></label>'+resultView(c,displayedResult,current.basis)+sectionProperties(current.f,current.basis.members):'<p>Créer une combinaison '+kind+' dans Cas de charges.</p>');
 }
 function plausibility(){
  try{
   const prepared=results(), cases=study().cases;
   const solved=cases.map(c=>[c,run(c,prepared).value]);
   if(!solved.length||solved.some(([,value])=>!value))return null;
   const {basis,f}=prepared;
   return {project:project.id,tool:'Façade',id,label:label(element()),
    href:'#calcul-facade/'+encodeURIComponent(id),context:facadeValidationContext(project,element(),study(),actionRows().filter(a=>a.id!=='G')),
    dependencies:calculationDependencies(project,element(),actionRows()),
    signature:JSON.stringify([f,study(),basis.members.map(m=>project.profiles.find(p=>p.id===m.ref)),basis.lines])};
  }catch{return null;}
 }
 async function report(){
  const validated=validationFor(plausibility());
  if(!validated){step=7;render();return;}
  let out=geometryReport(project,element(),geometry);
  out+=section(tabs[1],table(['Action','Valeur caractéristique','Provenance'],actionRows().map(a=>[a.name,a.id==='G'?'Selon le bilan des masses':reportLoad(a.value,a.unit),a.source])));
  out+=section(tabs[2],table(['Cas','État limite','Situation SIA 260','Action dominante','Coefficients utilisés'],study().cases.map(c=>[c.name,c.state,modes[c.siaMode??'manual'],actionRows().find(a=>a.id===c.leading)?.name,actionRows().filter(a=>c.terms[a.id]).map(a=>a.name+' × '+fmt(c.terms[a.id])).join(' · ')])));
  try{
   const current=results();
   out+=section(tabs[3],distribution(current.basis,true));
   out+=section('Modèle de calcul 3D','<p>Ossature élastique 3D, jonctions selon les degrés de liberté définis, sans excentricités. Axe X normal, Y horizontal et Z vertical. Les efforts sont exprimés dans les axes locaux. Les déplacements et réactions sont exprimés dans les axes globaux.</p>'+
    table(['Profilé','E (MPa)','A (mm²)','Iy / Iz (mm⁴)','J (mm⁴)','Méthode de rigidité'],current.basis.members.map(m=>{
     const {profile:p,error}=profileForBar(m),c=p?.calculatedConnection;
     return [m.name,p?.E,p?.area,[p?.iy,p?.iz].join(' / '),torsionConstant(p),error??(c?c.method+' · L = '+fmt(c.lengthMm,1)+' mm':'')];
    })));
   const resultReport=kind=>resultCases(kind).map(c=>'<h3>'+esc(c.name)+'</h3>'+resultView(c,run(c,current),current.basis,true)).join('')||'<p>Aucune combinaison '+kind+' définie.</p>';
   out+=section(tabs[4],resultReport('ELU'));
   out+=section(tabs[5],checks(current,true));
   out+=section(tabs[6],resultReport('ELS'));
  }catch(error){out+='<h2>Calcul incomplet</h2><p>'+esc(error.message)+'</p>';}
  const selected=element();
  printReport(project,'Rapport de calcul · '+label(selected),out+await annexMarkup(project.id,selected.id),{record:selected});
 }
 function render(){
  const content=()=>{
   switch(step){
    case 0:return '<div class="row between"><label class="field">Élément de façade<select data-facade>'+facades.map(e=>option(e.id,label(e),id)).join('')+'</select></label><a href="#geometrie">Modifier la géométrie</a></div>';
    case 1:return actions();
    case 2:return cases();
    case 3:try{return distribution(results().basis)}catch(error){return '<p>'+esc(error.message)+'</p>'}
    case 4:case 6:return runSection(resultState());
    case 5:try{return checks(results())}catch(error){return '<p>'+esc(error.message)+'</p>'}
    case 7:return plausibilityMarkup(plausibility())+(validationFor(plausibility())?button('Imprimer le rapport','class="attestation-print" data-print-calculation'):'');
    case 8:return '<div data-facade-annexes></div>';
   }
  };
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a href="#calcul-facade" class="facade-sidebar-title">Calcul statique<span>Éléments de façade</span></a><nav aria-label="Étapes du calcul">'+[0,1,2,3,4,5,6,8,7].map(i=>button(tabs[i],'data-step="'+i+'"'+(step===i?' aria-current="step"':''))).join('')+'</nav></aside>'+
   '<div class="facade-content"><div class="facade-toolbar"><span>'+esc(project.name)+'</span>'+'</div>'+
   '<h1>'+tabs[step]+'<span aria-hidden="true">.</span></h1><section class="panel"><p role="status">'+esc(message)+'</p>'+content()+'</section></div></div>';
  if(step===0)host.querySelector('.panel').append(geometry.form);
  const annexHost=host.querySelector('[data-facade-annexes]');
  if(annexHost)mountAnnexes(annexHost,project.id,id).catch(error=>{
   if(annexHost.isConnected)annexHost.textContent='Impossible de charger les annexes. '+error.message;
  });
  const tabsNav=host.querySelector('nav');
  tabsNav.onclick=e=>{const t=e.target.closest('[data-step]');if(t){step=Number(t.dataset.step);render();host.querySelector('[data-step="'+step+'"]').focus();}};
 }
 function persist(){
  message=save(data,id)?'':'Impossible d’enregistrer l’étude dans le projet.';
 }
 host.addEventListener('submit',event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const error=savePlausibility(plausibility(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else render();
 });
 host.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-print-calculation')){
   b.disabled=true;
   report().catch(error=>{message=error.message;render();}).finally(()=>{b.disabled=false;});
  }
  if(b.dataset.factorPreset){
   const c=study().cases.find(c=>c.id===b.closest('[data-case]').dataset.case);
   const a=actionRows().find(a=>a.id===b.dataset.factorPreset);
   const value=factorFor(a,c);
   if(value!=null){c.terms[a.id]=value;persist();render();}
  }
  if(b.dataset.wind){
   const id=b.dataset.wind,s=study();
   if(s.actions.includes(id)){s.actions=s.actions.filter(a=>a!==id);for(const c of s.cases){delete c.terms[id];if(c.leading===id)c.leading='';}}
   else s.actions.push(id);
   persist();render();
   [...host.querySelectorAll('[data-wind]')].find(el=>el.dataset.wind===id)?.focus();
  }
  if(b.dataset.addCase){
   const kind=b.dataset.addCase;
   study().cases.push({id:crypto.randomUUID(),name:kind+' '+(count(kind)+1),state:kind,terms:{}});
   persist();render();
  }
  if(b.dataset.deleteCase){
   study().cases=study().cases.filter(c=>c.id!==b.dataset.deleteCase);
   persist();render();
  }
 };
 host.onchange=e=>{
  const t=e.target,s=study();
  if(t.hasAttribute('data-simple-bending')){
   const {bendingMember,bendingSignature}=t.closest('[data-bending-member]').dataset;
   const entries=s.simpleBending??={};
   if(entries[bendingMember]?.signature!==bendingSignature)entries[bendingMember]={signature:bendingSignature};
   entries[bendingMember][t.dataset.simpleBending]=t.value!==''&&t.validity.valid?t.valueAsNumber:null;
   persist();render();return;
  }
  if(t.hasAttribute('data-facade')){
   id=t.value;changeElement();persist();render();return;
  }
  if(t.hasAttribute('data-effort-frame')){viewOptions.effortFrame=t.value;render();return;}
  if(t.dataset.axis||t.hasAttribute('data-amplification')){
   if(t.dataset.axis)viewOptions[t.dataset.axis]=t.checked;
   else viewOptions.amplification=t.valueAsNumber>=0?t.valueAsNumber:null;
   render();return;
  }
  if(t.hasAttribute('data-result-case')){
   selectedCases[resultState()]=t.value;
   render();return;
  }
  if(t.dataset.placement){
   const id=t.closest('[data-placement-action]').dataset.placementAction;
   const a=candidates.find(a=>a.id===id);
   const p=railing(a)?(placements()[id]=railingPlacement(a)):seismic(a)?(placements()[id]=seismicPlacement(a)):(placements()[id]??={});
   if(['member','transfer'].includes(t.dataset.placement))p[t.dataset.placement]=t.value;
   else if(t.dataset.placement==='direction'){
    const [axis,sign]=t.value.split(',').map(Number);p.axis=t.value?axis:null;p.sign=sign??null;
   }else p[t.dataset.placement]=Number.isFinite(t.valueAsNumber)?t.valueAsNumber/scale():null;
   persist();
   if(seismic(a)||railing(a))t.closest('[data-placement-action]').querySelector('[data-action-preview]').innerHTML=actionPreview(geometry.read.snapshot().facade,p,Number(a.value));
   return;
  }
  if(t.dataset.showAction){
   visibleActions??=new Set(displayActions().map(a=>a.id));
   if(t.checked)visibleActions.add(t.dataset.showAction);else visibleActions.delete(t.dataset.showAction);
   render();
   [...host.querySelectorAll('[data-show-action]')].find(el=>el.dataset.showAction===t.dataset.showAction)?.focus();
   return;
  }
  if(t.dataset.action){
   s.actions=t.checked?[...new Set([...s.actions,t.dataset.action])]:s.actions.filter(id=>id!==t.dataset.action);
   if(!t.checked)for(const c of s.cases)delete c.terms[t.dataset.action];
   persist();render();return;
  }else if(t.closest('[data-case]')){
   const c=s.cases.find(c=>c.id===t.closest('[data-case]').dataset.case);
   if(t.hasAttribute('data-case-name'))c.name=t.value;
   else if(t.hasAttribute('data-case-state')||t.hasAttribute('data-case-leading')||t.hasAttribute('data-sia-mode')||t.hasAttribute('data-sia-favourable')){
    if(t.hasAttribute('data-case-state')){c.state=t.value;c.siaMode='manual';}
    else if(t.hasAttribute('data-case-leading'))c.leading=t.value;
    else if(t.hasAttribute('data-sia-mode'))c.siaMode=t.value;
    else c.favourable=t.checked;
    persist();render();return;
   }
   else if(t.value!==''&&Number.isFinite(t.valueAsNumber))c.terms[t.dataset.factor]=t.valueAsNumber;
   else delete c.terms[t.dataset.factor];
  }else return;
  persist();
  host.querySelector('[role=status]').textContent=message;
 };
 host.oninput=e=>{
  if(e.target.hasAttribute('data-angle'))angle=e.target.valueAsNumber;
  else if(e.target.hasAttribute('data-tilt'))viewOptions.tilt=e.target.valueAsNumber;
  else return;
  const loads=host.querySelector('[data-load-3d]');
  if(loads&&drawLoads){loads.innerHTML=drawLoads();return;}
  const figures=host.querySelector('[data-facade-3d]');
  if(figures&&displayedResult?.value)figures.innerHTML=resultDiagrams(displayedResult.value,resultState()==='ELS');
 };
 render();
 if(printRequested){
  history.replaceState(history.state,'',location.hash.replace(/[/]imprimer$/,''));
  requestAnimationFrame(()=>host.querySelector('[data-print-calculation]')?.click());
 }
}
