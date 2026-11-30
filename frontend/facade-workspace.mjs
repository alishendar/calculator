import {sectionEffort,ordinateDirection,localEffortDirection,effortDiagramLegend} from './effort-diagram.mjs';
import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup} from './personal-notes.mjs';
import {supportReactions} from './support-reactions.mjs';
import {addLoadCaseButtons,newLoadCase} from './charge-tables.mjs?v=elu-els';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';
import {plausibilityMarkup,validationFor,savePlausibility,facadeValidationContext,calculationDependencies} from './plausibility.mjs';
import {junctionFrame} from './facade-junction-frame.mjs';
import {restraintSymbol,locksFromIndices} from './restraint-symbol.mjs';
import {staticScheme} from './static-scheme.mjs';
import {profileAtMemberLength} from './profile-dxf/studio-record.mjs';
import {categories,partialFactors,modes,validModes,factorFor} from './sia260-factors.mjs';
import {aluminiumSectionResistance,elasticSteelResistance} from './sections/resistance.mjs?v=cisaillement-dxf';
import {facadeLoads,analyseFacade,torsionConstant} from './facade-analysis.mjs?v=rotules-sans-torsion';
import {esc,fmt,table,geometryView,geometryReport,printReport,reportButtons,label,length,unit} from './facade-report.mjs?v=junction-2';

const tabs=['Élément à contrôler','Actions SIA','Cas de charges ELU / ELS','Répartition des charges','ELU · Résultats statiques 3D','ELU · Contrôle des profilés','ELS · Résultats statiques 3D','Plans et annexes','Contrôle de plausibilité','ELU · Réactions d’appui','Notes'];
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
 let displacementPeak=null;
 const deformed=kind==='ELS'?pieces.map(p=>{
  const [a,b]=p.ends.map(i=>nodes[i]);
  const curve=p.displacements.map((d,i)=>{
   const position=a.map((v,j)=>v+(b[j]-v)*i/Math.max(1,p.displacements.length-1)+d[j]*scale);
   const value=Math.hypot(...d);
   if(Number.isFinite(value)&&(!displacementPeak||value>displacementPeak.value))displacementPeak={position,value};
   return position;
  });
  return path(curve,'#bc1327',2.7);
 }).join(''):'';
 const displacementPin=displacementPeak?(()=>{
  const [x,y]=point(displacementPeak.position);
  const label='Pic · '+length(project,displacementPeak.value)+' '+unit(project);
  return '<g data-facade-displacement-peak><title>'+esc(label)+'</title>'+
   '<path d="M'+x+' '+y+'l12 -16h6" fill="none" stroke="#193342" stroke-width="1.2"/>'+
   '<circle cx="'+x+'" cy="'+y+'" r="4" fill="#193342" stroke="white" stroke-width="1.5"/>'+
   '<text x="'+(x+20)+'" y="'+(y-14)+'" font-size="9" fill="#193342" stroke="white" stroke-width="3" paint-order="stroke">'+esc(label)+'</text></g>';
 })():'';
 const globalEfforts=effortFrame==='global';
 const names=globalEfforts?globalEffortNames:effortNames;
 const component=Number(kind), effortUnit=component<3?' kN':' kN·m';
 const effortValue=e=>globalEfforts?e[component]:sectionEffort(names[component],e[component]);
 const offset=(p,base,value,peak)=>{
  const direction=globalEfforts?[1,0,0]:localEffortDirection(p.T,names[component]);
  return base.map((v,i)=>v+(peak?direction[i]*value/peak*size*.24:0));
 };
 let critical=null;
 if(kind!=='ELS')for(const piece of pieces){
  const values=globalEfforts?piece.globalEfforts:piece.efforts;
  const stations=globalEfforts?piece.globalEffortStations:piece.effortStations;
  values.forEach((effort,i)=>{
   const value=effortValue(effort);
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
  const tip=offset(piece,base,value,largest);
  const [x,y]=point(tip),[footX,footY]=point(base);
  const localStation=piece.start+station-(member?.start??piece.start);
  maximumLocation=' · '+esc(member?.name??piece.member)+' · x = '+length(project,localStation)+' '+unit(project);
  maximum='<g><title>'+esc(names[component]+' = '+fmt(value)+effortUnit)+'</title>'+
   path([base,tip],'#a71930',1.4)+
   '<circle cx="'+footX+'" cy="'+footY+'" r="2.6" fill="#a71930"/>'+
   '<circle cx="'+x+'" cy="'+y+'" r="4.3" fill="#a71930" stroke="white" stroke-width="1.4"/></g>';
 }
 const effortBounds=[];
 const efforts=kind!=='ELS'?pieces.map(p=>{
  const [a,b]=p.ends.map(i=>nodes[i]);
  const samples=globalEfforts?p.globalEffortCurve:p.effortCurve;
  const bases=samples.map((_,i)=>a.map((v,j)=>v+(b[j]-v)*i/Math.max(1,samples.length-1)));
  const curve=samples.map((e,i)=>offset(p,bases[i],effortValue(e),largest));
  for(const v of curve)effortBounds.push(point(v));
  return path([a,...curve,b],'#007f84',2)+curve.map((v,i)=>i%2===0?path([bases[i],v],'#53919a',.65):'').join('');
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
 const left=Math.min(100,...effortBounds.map(p=>p[0]-10)),top=Math.min(100,...effortBounds.map(p=>p[1]-10));
 const right=Math.max(420,...effortBounds.map(p=>p[0]+10)),bottom=Math.max(385,...effortBounds.map(p=>p[1]+10));
 return '<svg class="facade-3d" viewBox="'+[left,top,right-left,bottom-top].join(' ')+'" role="img" aria-label="Ossature et résultats en trois dimensions">'+original+deformed+efforts+anchors+localAxes+maximum+displacementPin+axes+'</svg><p class="muted">'+(kind==='ELS'?'Déformée amplifiée × '+fmt(scale,1)+' · déplacement maximal par composante '+length(project,peak)+' '+unit(project):'Diagramme '+names[Number(kind)]+(globalEfforts?' déporté suivant X':' dans le repère de la barre')+' · maximum absolu '+fmt(largest)+effortUnit+maximumLocation+(globalEfforts?' · repère global':' · repère local des barres'))+'</p>'+(showLegend?diagramLegend:'');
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
 const beams=new Map(f.beams.map(m=>[m.id,m.id==='bottom'?(m.edgeLevel??0):m.id==='top'?(m.edgeLevel??f.height):m.y]));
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

function loadDiagram(basis,lines,fullWidthLoads=[],seismicPoints=[]){
 const {members,model}=basis,width=model.posts.at(-1).x,height=model.area/width;
 const scale=330/Math.max(width,height);
 const at=(m,p)=>m.post?[100+m.at*scale,405-p*scale]:[100+p*scale,405-m.at*scale];
 const palette=['#006c83','#945118','#a21936'];
 const vector=[[.66,-.75],[1,0],[0,-1]];
 const segment=(a,b,color,weight)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+weight+'"/>';
 const frame=members.map(m=>segment(at(m,m.start),at(m,m.end),'#809398',2)).join('');
 const railingLines=fullWidthLoads.map(l=>{
  const y=405-l.height*scale;
  return segment([100,y],[100+l.width*scale,y],palette[0],3);
 }).join('');
 const markers=seismicPoints.map(p=>'<circle cx="'+(100+p.y*scale)+'" cy="'+(405-p.z*scale)+'" r="5" fill="#bc1327"><title>Point sismique</title></circle>').join('');
 const labelBoxes=[];
 const arrows=lines.map(l=>{
  const color=l.weightGroup==='fills'?'#935018':palette[l.axis];
  const intensity=fmt(Math.abs(l.value))+(l.point?' kN':' kN/m');
  const m=members.find(m=>m.id===l.member);
  const d=vector[l.axis].map(v=>v*Math.sign(l.value));
  const count=l.point?1:Math.min(9,Math.max(2,Math.ceil((l.end-l.start)*scale/35)));
  return '<g><title>'+esc(m.name+' · '+(l.value>0?'+':'−')+['X','Y','Z'][l.axis]+' · '+fmt(Math.abs(l.value))+(l.point?' kN':' kN/m'))+'</title>'+
   Array.from({length:count},(_,i)=>{
    const p=at(m,l.start+(l.end-l.start)*(i+.5)/count);
    const a=p.map((v,i)=>v-d[i]*27),b=p;
    const head=[-1,1].map(sign=>[b[0]-7*d[0]+sign*3*d[1],b[1]-7*d[1]-sign*3*d[0]]);
    let label='';
    if(l.point||i===Math.floor(count/2)){
     const width=intensity.length*4.3;
     const x=Math.max(50,Math.min(453-width,a[0]+5));
     let y=Math.max(42,Math.min(429,a[1]));
     for(let j=0;j<12&&labelBoxes.some(box=>Math.abs(box.y-y)<10&&x<box.x+box.width+3&&x+width+3>box.x);j++)y=y<410?y+10:y-120;
     labelBoxes.push({x,y,width});
     label='<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="8.5" stroke="#f6f9fa" stroke-width="2" paint-order="stroke">'+esc(intensity)+'</text>';
    }
    return segment(a,b,color,1.5)+'<polygon points="'+[b,...head].map(p=>p.join(',')).join(' ')+'" fill="'+color+'"/>'+label;
   }).join('')+'</g>';
 }).join('');
 return '<svg class="facade-load-diagram" viewBox="45 30 415 410" role="img" aria-label="Charges appliquées à l’ossature">'+frame+railingLines+arrows+markers+'</svg>'+
  '<p>Repère global · X normal à la façade, représenté en biais · Y vers la droite · Z vers le haut. Les flèches indiquent le sens.</p>';
}

const checkColor={passed:'#19723e',failed:'#bc1327',pending:'#687b83'};
export function memberSituation(member,members,project,status){
 const width=Math.max(...members.map(m=>m.post?m.at:m.end),1e-9);
 const height=Math.max(...members.map(m=>m.post?m.end:m.at),1e-9);
 const scale=Math.min(240/width,105/height);
 const coordinate=(m,s)=>m.post?[30+m.at*scale,120-s*scale]:[30+s*scale,120-m.at*scale];
 const line=(m,highlight=false)=>{
  const [x1,y1]=coordinate(m,m.start),[x2,y2]=coordinate(m,m.end);
  const style=highlight?'data-check="'+status+'" style="stroke:'+checkColor[status]+'" stroke-width="4" stroke-linecap="round"':'stroke="#83959a" stroke-width="1.3"';
  return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+style+'/>';
 };
 const frame=members.filter(m=>m.id!==member.id).map(m=>line(m)).join('')+line(member,true);
 return '<svg class="facade-member-position" viewBox="0 0 290 145" role="img" aria-label="Position de '+esc(member.name)+' dans l’élévation">'+frame+'<text x="30" y="139" font-size="10">Y → · Z ↑</text></svg>'+
  '<p>'+ (member.post?'Y':'Z')+' = '+length(project,member.at)+' '+unit(project)+' · '+(member.post?'Z':'Y')+' de '+length(project,member.start)+' à '+length(project,member.end)+' '+unit(project)+'</p>';
}

function memberStaticScheme(member,{basis,f},result,terms,project,status){
 const L=member.end-member.start,tolerance=1e-7,inside=position=>position>=member.start-tolerance&&position<=member.end+tolerance;
 const stations=result.reactions.flatMap(reaction=>{
  const [,y,z]=result.nodes[reaction.n],at=member.post?y:z,pos=member.post?z:y;
  return Math.abs(at-member.at)<tolerance&&inside(pos)?[{label:'Attache '+reaction.name,position:pos-member.start,kind:'support',locks:locksFromIndices(reaction.blocked),details:'Rotations libres aux attaches : '+['θX','θY','θZ'].filter((_,i)=>!reaction.blocked.includes(i+3)).join(', ')}]:[];
 });
 for(const other of basis.members){
  if(other.post===member.post||!inside(other.at)||member.at<other.start-tolerance||member.at>other.end+tolerance)continue;
  const key=member.post?member.id+'|'+other.id:other.id+'|'+member.id;
  const frame=junctionFrame(f,key);
  const rotations=(f.junctions?.[key]??[]).filter(dof=>['rx','ry','rz'].includes(dof)).map(dof=>'θ'+(frame==='global'?dof[1].toUpperCase():dof[1]));
  const repere={global:'global',post:'local montant',rail:'local traverse'}[frame];
  stations.push({label:rotations.length?'Rotule · '+rotations.join(', ')+' · '+repere:'Jonction · '+other.name,
   position:other.at-member.start,kind:rotations.length?'hinge':'junction',
   locks:['ux','uy','uz','rx','ry','rz'].filter(dof=>!(f.junctions?.[key]??[]).includes(dof)),details:other.name+' · Repère '+repere});
 }
 const loads=basis.lines.filter(line=>line.member===member.id&&terms[line.id]).map(line=>{
  const value=line.value*terms[line.id];
  return {position:line.start-member.start,end:line.point?null:line.end-member.start,sign:Math.sign(value),axis:line.axis,
   label:(value<0?'−':'+')+['X','Y','Z'][line.axis]+' · '+fmt(Math.abs(value))+(line.point?' kN':' kN/m')};
 });
 return staticScheme({length:L,stations,loads,memberColor:checkColor[status],loadsOnMember:true,formatLength:value=>length(project,value)+' '+unit(project)});
}
function memberPlots(member,result,project){
 const spans=result.pieces.filter(p=>p.member===member.id).sort((a,b)=>a.start-b.start);
 const L=member.end-member.start;
 if(!spans.length||!(L>0))return '';
 const draw=(component)=>{
  const peak=maxAbs(spans.flatMap(p=>p.effortCurve.map(v=>v[component])));
  const x=s=>40+510*(s-member.start)/L,name=effortNames[component],direction=ordinateDirection(name),y=v=>62+direction*(peak?sectionEffort(name,v)/peak*36:0);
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
  return '<svg class="facade-profile-plot" viewBox="0 0 600 123" role="img" aria-label="'+effortNames[component]+' en fonction de x local, positif vers le '+(direction===1?'bas':'haut')+'"><path d="M40 62H550" stroke="#98a5a9"/>'+
   '<path d="'+path+'" fill="none" stroke="#007f84" stroke-width="2"/>'+
   '<text x="40" y="20">'+effortNames[component]+' · |max| '+fmt(peak)+(component<3?' kN':' kN·m')+'</text><text x="40" y="117">0</text><text x="550" y="117" text-anchor="end">'+length(project,L)+' '+unit(project)+' → x local</text></svg>';
 };
 const directions=spans[0].T.slice(0,3).map(r=>r.slice(0,3).map(v=>fmt(v,3)).join(', '));
 return '<p>Axes locaux exprimés dans le repère global (X, Y, Z) · '+directions.map((v,i)=>['x','y','z'][i]+' = ('+v+')').join(' · ')+'</p><div class="facade-profile-plots">'+[0,1,2,3,4,5].map(draw).join('')+'</div>';
}

export function mountCalculation(host,project,availableActions,save){
 const facades=project.elements.filter(e=>e.kind==='Panneau de façade'&&!e.geometryDraft);
 const data=structuredClone(project.facadeStudies??{});
 let id=facades.find(e=>e.id===project.lastFacadeStudy)?.id??facades[0].id;
 const selectedCases={ELU:'',ELS:''};
 let visibleActions=null;
 let step=0,angle=35,message='';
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
 const routeElement=facades.find(e=>encodeURIComponent(e.id)===location.hash.split('/')[1]);
 if(routeElement)id=routeElement.id;
 const element=()=>facades.find(e=>e.id===id);
 let geometry, displayedResult;
 const viewOptions={global:true,local:true,amplification:null,effortFrame:'local',tilt:30};
 const changeElement=()=>{geometry=geometryView(project,element());selectedCases.ELU=selectedCases.ELS='';visibleActions=null;};
 changeElement();
 const actionRows=()=>candidates.filter(a=>study().actions.includes(a.id));
 function results(){
  const f=geometry.read().facade;
  const included=actionRows();
  if(study().actions.some(id=>!included.some(a=>a.id===id)))throw Error('Une action sélectionnée a disparu des Actions SIA. Vérifier la sélection et les coefficients.');
  const basis=facadeLoads(f,included.filter(a=>supported(a)||assigned(a)).map(a=>assigned(a)?{...a,placement:railing(a)?railingPlacement(a):seismic(a)?seismicPlacement(a):placements()[a.id]}:a));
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
 function windTable(rows){
  const net=rows.filter(a=>a.zone);
  const selected=study().actions;
  const cell=a=>a?'<button type="button" class="facade-wind-value" data-wind="'+esc(a.id)+'" aria-pressed="'+selected.includes(a.id)+'"><strong>'+fmt(a.value,3)+'</strong><small>φ = '+fmt(a.angle)+'° · '+esc(a.context)+'</small>'+(!supported(a)?'<small>Application à définir</small>':'')+'</button>':'—';
  const groups=new Map();
  for(const a of net){
   const key=[a.zone,Boolean(a.exteriorOnly)].join(':');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(a);
  }
  const displayed=new Set();
  return (net.length?'<div class="report-table facade-wind-table"><table><thead><tr><th>Surface</th><th>Pression max. (kN/m²)</th><th>Succion min. (kN/m²)</th><th>Cas le plus fort en valeur absolue</th></tr></thead><tbody>'+
   [...groups.values()].map(list=>{
    const sorted=list.slice().sort((a,b)=>b.value-a.value);
    const first=list[0],high=sorted[0],low=sorted.at(-1),worst=Math.abs(high.value)>=Math.abs(low.value)?high:low;
    for(const a of [high.value>0?high:null,low.value<0?low:null,worst])if(a)displayed.add(a.id);
    return '<tr><th scope="row">'+esc(first.zone)+'<small>'+(first.exteriorOnly?'Extérieur seul':'Pression nette')+(first.local?' · local':'')+'</small></th><td>'+cell(high.value>0?high:null)+'</td><td>'+cell(low.value<0?low:null)+'</td><td>'+cell(worst)+'</td></tr>';
   }).join('')+'</tbody></table></div><p>Les valeurs sélectionnées sont des cas de vent alternatifs. Utilise un seul cas de vent calculé par combinaison.</p>':'')+
   rows.filter(a=>!a.zone).map(a=>'<p><button type="button" class="facade-wind-value" data-wind="'+esc(a.id)+'" aria-pressed="'+selected.includes(a.id)+'">'+esc(a.name)+' · '+fmt(Number(a.value))+' '+esc(a.unit)+'</button></p>').join('')+
   net.filter(a=>selected.includes(a.id)&&!displayed.has(a.id)).map(a=>'<span class="facade-wind-selection">'+cell(a)+'</span>').join('');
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
  const row=a=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(a.id)+'" '+(study().actions.includes(a.id)?'checked':'')+'><span><strong>'+esc(a.name)+'</strong><small>'+esc(a.id==='G'?'Calculé à partir des masses':(hasValue(a)?fmt(Number(a.value))+' '+a.unit:'Valeur à renseigner')+' · '+a.source)+
   '</small>'+(supported(a)||assigned(a)?'':'<small>Application sur la façade à définir</small>')+'</span></label>'+placement(a);
  return '<p>Les actions sélectionnées apparaissent dans les cas ELU et ELS. Le vent agit suivant X. Une pression positive agit vers +X et une pression négative vers −X.</p><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   groups.map(group=>{
    const rows=candidates.filter(a=>(a.group??a.family)===group);
    return '<section class="facade-action-group"><h2>'+esc(group)+'</h2>'+(rows.length?(group==='Vent'?windTable(rows):rows.map(row).join('')):'<p class="muted">Aucune valeur disponible dans Actions SIA.</p>')+'</section>';
   }).join('')+missing.map(id=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(id)+'" checked>Action devenue indisponible · décocher pour la retirer</label>').join('');
 }
 function factorReference(){
  const number=v=>fmt(v,4);
  return '<section class="facade-sia-reference" aria-labelledby="facade-sia-heading"><h2 id="facade-sia-heading">Tableaux de référence · SIA 260:2013</h2><div class="facade-sia-tables"><div>'+
   '<h3>Tableau 1 · Facteurs partiels pour les actions courantes</h3>'+
   table(['Effet ou action','Type 1','Type 2','Type 3'],['G défavorable','G favorable','Q variable dominante'].map((n,i)=>[n,...Object.values(partialFactors).map(v=>number(v[i]))]))+
   '<p>Types 1 à 3 · équilibre, résistance de la structure, résistance du terrain. Pour l’ELU durable ou transitoire, les actions variables concomitantes utilisent ψ₀ selon la relation (16).</p>'+
   '</div><div><h3>Tableau 2 · Bâtiments · coefficients de réduction</h3>'+
   table(['Action ou catégorie','ψ₀','ψ₁','ψ₂'],[...Object.entries(categories).map(([n,v])=>[n,...v.map(number)]),['Neige · h₀ en m','1 − 60/h₀','1 − 250/h₀','1 − 1000/h₀']])+
   '</div><div><h3>Combinaisons ELS · § 4.4.4.4</h3>'+table(['Cas','G','Variable dominante','Variables concomitantes'],[['Rare','1','1','ψ₀'],['Fréquent','1','ψ₁','ψ₂'],['Quasi permanent','1','ψ₂','ψ₂']])+
   '</div></div><h3>Autres tableaux de l’annexe A</h3><p>Le tableau 3 concerne les flèches, le tableau 4 les déplacements horizontaux et le tableau 5 les fréquences propres. Ces critères ELS ne sont pas des coefficients de combinaison.</p>'+
   '<p>Les situations accidentelles, sismiques et de fatigue nécessitent des coefficients définis pour l’étude.</p>'+
   '<p><a href="https://shop.sia.ch/collection%20des%20normes/architecte/260_2013_f/F/Product" target="_blank" rel="noopener">Consulter la référence SIA 260:2013</a></p></section>';
 }
 function cases(){
  const rows=actionRows();
  const families=['Poids propre','Vent','Garde-corps','Ponctuelles','Température','Séisme','Neige','Exploitation','Autres'];
  const family=a=>a.id==='G'?'Poids propre':families.includes(a.family)?a.family:
   /température/i.test(a.name)?'Température':a.unit==='kN'?'Ponctuelles':'Autres';
  const columns=families.flatMap(name=>{
   const actions=rows.filter(a=>family(a)===name);
   return actions.length?actions.map(action=>({name,action})):[{name}];
  });
  return '<p>Coefficients signés appliqués aux actions caractéristiques. Sélectionne les actions dans Actions SIA pour activer leurs coefficients.</p>'+
   addLoadCaseButtons()+
   '<div class="report-table facade-case-grid" tabindex="0" aria-label="Grille des cas de charge"><table><thead><tr><th scope="col">Nom</th><th scope="col">État</th><th scope="col">Action dominante</th>'+
   columns.map(({name,action})=>'<th scope="col">'+esc(name)+(action&&action.id!=='G'?'<small>'+esc(action.name)+'</small>':'')+'</th>').join('')+'<th scope="col"></th></tr></thead><tbody>'+
   study().cases.map(c=>'<tr data-case="'+esc(c.id)+'"><td><input aria-label="Nom du cas" data-case-name value="'+esc(c.name)+'"></td>'+
   '<td><div class="facade-case-state"><select aria-label="État limite" data-case-state>'+['ELU','ELS'].map(k=>option(k,k,c.state)).join('')+'</select><select aria-label="Situation SIA 260" data-sia-mode>'+validModes(c.state).map(k=>option(k,modes[k],c.siaMode??'manual')).join('')+'</select>'+(c.siaMode?.startsWith('elu')?'<label class="facade-favourable"><input type="checkbox" data-sia-favourable '+(c.favourable?'checked':'')+'> G favorable</label>':'')+'</div></td>'+
   '<td><select aria-label="Action dominante" data-case-leading>'+option('','Non renseignée',c.leading??'')+rows.filter(a=>a.id!=='G').map(a=>option(a.id,a.name,c.leading)).join('')+'</select></td>'+
   columns.map(({name,action})=>'<td>'+(action?num(c.terms[action.id],'data-factor="'+esc(action.id)+'" placeholder="0" aria-label="Coefficient '+esc(action.name)+'"')+(factorFor(action,c)==null?'':button('Utiliser '+fmt(factorFor(action,c),4),'class="facade-factor-preset" data-factor-preset="'+esc(action.id)+'"')):'<input type="number" value="0" disabled aria-label="'+esc(name)+' · aucune action sélectionnée">')+'</td>').join('')+
   '<td>'+button('×','data-delete-case="'+esc(c.id)+'" aria-label="Supprimer '+esc(c.name)+'" title="Supprimer le cas"')+'</td></tr>').join('')+'</tbody></table></div>'+factorReference();
 }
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
   const summary=(omitted.length?'<p>Application à définir · '+esc(omitted.map(a=>a.name).join(', '))+'</p>':'')+
    (lines.length?loadDiagram(basis,lines,fullWidth,(basis.seismicPoints??[]).filter(p=>shown(p.id)&&(!c||c.terms[p.id]))):'<p>Aucune charge appliquée pour cette sélection.</p>')+
    fullWidth.map(l=>'<p>Garde-corps · z = '+length(project,l.height)+' '+unit(project)+' · '+fmt(Math.abs(l.value))+' kN/m sur toute la largeur suivant '+(l.value<0?'−X':'+X')+' · résultante '+fmt(l.value*l.width)+' kN.</p>').join('');
   return summary;
  }
  return picker+'<details><summary>Surfaces tributaires à 45°</summary>'+tributaryDiagram(basis.model)+'</details>'+
   (printing&&cases.length?cases.map(c=>'<h3>'+esc(c.state+' · '+c.name)+'</h3>'+view(c)).join(''):view());
 }
 function torsionNotice(result){
  return result?.torsion===false?'<p class="notice"><strong>Modèle sans torsion.</strong> Efforts appliqués aux axes des profilés. J manque pour '+esc(result.missingTorsion.join(', '))+'. La torsion n’est pas évaluée pour cette ossature.</p>':'';
 }
 function resultDiagrams(value,els,printing=false){
  if(els)return diagram(value,'ELS',angle,project,viewOptions);
  const names=viewOptions.effortFrame==='global'?globalEffortNames:effortNames;
  const cards=names.map((name,i)=>'<div class="facade-effort-card"><h4>'+name+'</h4>'+
   diagram(value,String(i),angle,project,{...viewOptions,showLegend:false})+'</div>');
  return diagramLegend+'<p class="muted">'+(viewOptions.effortFrame==='global'?'Composantes vectorielles globales.':effortDiagramLegend)+'</p>'+(printing?[0,2,4].map(i=>'<div class="report-effort-row">'+cards[i]+cards[i+1]+'</div>').join(''):
   '<div class="facade-effort-grid">'+cards.join('')+'</div>');
 }
 function reactionsView({nodes,pieces,reactions}){
  return supportReactions(pieces.map(p=>p.ends.map(i=>nodes[i])),reactions.map(a=>({point:nodes[a.n],name:a.name,values:a.values})));
 }
 function resultView(c,r,basis,printing=false){
  if(!r?.value)return '<p class="muted">'+esc(r?.error??'Créer une combinaison ELU ou ELS.')+'</p>';
  if(step===9&&!printing)return reactionsView(r.value);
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
  return torsionNotice(value)+(printing?'':'<div class="row"><label class="field">Rotation horizontale<input type="range" min="-180" max="180" value="'+angle+'" data-angle></label><label class="field">Inclinaison verticale<input type="range" min="-80" max="80" value="'+viewOptions.tilt+'" data-tilt></label><label><input type="checkbox" data-axis="global" '+(viewOptions.global?'checked':'')+'> Repère global</label><label><input type="checkbox" data-axis="local" '+(viewOptions.local?'checked':'')+'> Repères locaux</label>'+(els?'<label class="field">Amplification ELS'+num(viewOptions.amplification,'data-amplification min="0" placeholder="Auto"')+'</label>':
   '<label class="field">Repère des efforts<select data-effort-frame>'+option('local','Local des barres',viewOptions.effortFrame)+option('global','Global X, Y, Z',viewOptions.effortFrame)+'</select></label>')+'</div>')+
   figures+
   '<h3>Maxima absolus par profilé</h3>'+table(['Profilé',...(els?['L ('+u+')','uX ('+u+')','Rapport X','uY ('+u+')','Rapport Y','uZ ('+u+')','Rapport Z']:names.map((n,i)=>n+(i<3?' (kN)':' (kN·m)')))],rows)+
   (els?'<p class="muted">L est la longueur de calcul du profilé. Chaque rapport L/n utilise le déplacement maximal absolu dans la direction indiquée, avec n arrondi à l’entier. Un tiret indique un déplacement nul ou négligeable.</p>':
    printing?'':'<h3>Réactions aux attaches</h3>'+table(['Attache',...zones.map((n,i)=>n+',d'+(i<3?' (kN)':' (kN·m)'))],value.reactions.map(r=>[r.name,...r.values.map(v=>fmt(v))])));
 }
 function profileForBar(member){
  const profile=project.profiles.find(p=>p.id===member.ref);
  try{return {profile:profileAtMemberLength(profile,(member.end-member.start)*1000)};}
  catch(error){return {profile,error:error.message};}
 }
 function checks(basis,printing=false){
  if(!study().cases.some(c=>c.state==='ELU'))return '<p>Créer une combinaison ELU dans Cas de charges.</p>';
  const cases=study().cases.filter(c=>c.state==='ELU').map(c=>[c,run(c,basis)]);
  const broken=cases.filter(([,r])=>r.error);
  const reduced=cases.find(([,r])=>r.value?.torsion===false)?.[1].value;
  const resistanceNames=['Nt','Nc','Vy','Vz','Mt','My','Mz'];
  const units=['kN','kN','kN','kN','kN·m','kN·m','kN·m'];
  const members=basis.basis.members;
  return '<p><strong>SIA 263 · construction en acier.</strong> Comparaison élastique à partir du profilé affecté. La traction et la compression se rapportent à la section brute. Les interactions, le voilement, le flambement, le déversement et les assemblages restent à vérifier.</p>'+
   torsionNotice(reduced)+broken.map(([c,r])=>'<p>'+esc(c.name+' · '+r.error)+'</p>').join('')+
   '<div class="facade-member-recaps">'+members.map(m=>{
    const {profile:p,error}=profileForBar(m);
    const connection=p?.calculatedConnection;
    const rigidity=error?'<p>'+esc(error)+'</p>':connection?'<p>'+esc(connection.method)+' · L = '+fmt(connection.lengthMm,1)+' mm · Iy = '+fmt(p.iy,0)+' mm⁴ · Iz = '+fmt(p.iz,0)+' mm⁴</p>'+connection.warnings.map(w=>'<p>'+esc(w)+'</p>').join(''):'';
    const title=(status,reservations=[])=>{
     const caption={passed:reservations.length?'✓ Sous les limites calculées':'✓ OK',failed:'✕ Non conforme',pending:'! Contrôle incomplet'}[status];
     const notes=reservations.length?'<p class="facade-check-reservation"><strong>Réserves du contrôle</strong></p><ul>'+
      reservations.map(text=>'<li>'+esc(text)+'</li>').join('')+'</ul>':'';
     return '<article class="facade-member-recap"><h3>'+esc(m.name)+' <span class="facade-check-status '+status+'">'+
      caption+'</span></h3>'+notes+'<h4>Situation de la barre</h4>'+
     memberSituation(m,members,project,status)+
     table(['Section','Nuance','Longueur ('+unit(project)+')','Rotation'],[[p?.name??'Profilé à définir',p?.material,length(project,m.end-m.start),fmt(Number(m.rotation)||0)+'°']])+
     rigidity;
    };

    const profilePlots=status=>cases.filter(([,r])=>r.value).map(([c,r])=>'<h4>'+esc(c.name)+'</h4>'+'<h4>Schéma statique et charges ELU</h4><p>Abscisses depuis le début de la barre. Sens des charges dans le repère global.</p>'+memberStaticScheme(m,basis,r.value,c.terms,project,status)+'<h4>Diagrammes des efforts</h4><p>'+effortDiagramLegend+'</p>'+memberPlots(m,r.value,project)).join('');
    const steel=elasticSteelResistance(p),aluminium=aluminiumSectionResistance(p);
    const capacity=steel??aluminium;
    const available=cases.flatMap(([c,r])=>(r.value?.pieces??[]).filter(p=>p.member===m.id).flatMap(p=>p.efforts.map(e=>({c,e}))));
    if(!capacity)return title('pending')+profilePlots('pending')+'<h4>Contrôle statique</h4><p>Résistances automatiques disponibles pour les profilés acier S235 et S355 dont la limite d’élasticité est renseignée. Matériau déclaré '+esc(p?.material||'non renseigné')+'.</p></article>';
    const rows=resistanceNames.map((n,i)=>{
     const demands=available.map(({c,e})=>({c,d:i===0?Math.max(0,e[0]):i===1?Math.max(0,-e[0]):Math.abs(e[i-1])}));
     const critical=demands.reduce((a,v)=>!a||v.d>a.d?v:a,null);
     if(n==='Mt'&&reduced){
      const zero=Number.isFinite(critical?.d)&&critical.d<=1e-9;
      return ['Mt (kN·m)',fmt(critical?.d),critical?.c.name??'—','—','—',zero?'Non sollicité dans le modèle':'À vérifier séparément'];
     }
     const rd=capacity[n];
     const ratio=critical&&rd>0?critical.d/rd:null;
     const indicative=critical?.d>1e-9&&(capacity.dxfShearAxes?.includes(n)?'Indicatif · parois DXF':
      capacity.grossShearAxes?.includes(n)?'Indicatif · aire totale':'');
     return [n+' ('+units[i]+')',fmt(critical?.d),critical?.c.name??'—',rd>0?fmt(rd):'—',ratio==null?'—':fmt(100*ratio,1)+' %',ratio==null?(critical&&critical.d<=1e-9?'Non sollicité':'À vérifier séparément'):ratio>1?'Dépassé':indicative?indicative:broken.length?'Partiel':'Dans la limite ✓'];
    });
    const reservations=[];
    if(aluminium?.conditional)reservations.push('Renseigne les données matière dans la fiche du profilé. Les résistances affichées supposent un profilé filé non soudé avec une paroi de 25 mm au plus.');
    if(broken.length)reservations.push('Cas ELU sans résultat : '+broken.map(([c])=>c.name).join(', ')+'.');
    if(!available.length)reservations.push('Aucun effort ELU disponible pour cette barre.');
    const unchecked=rows.filter(row=>row[5]==='À vérifier séparément').map(row=>row[0].split(' ')[0]);
    if(available.length&&unchecked.length)reservations.push('Résistance à vérifier séparément : '+unchecked.join(', ')+'.');
    const indicative=rows.filter(row=>row[5].startsWith('Indicatif')).map(row=>row[0].split(' ')[0]);
    if(indicative.length)reservations.push('Aires de cisaillement indicatives : '+indicative.join(', ')+'.');
    if(aluminium&&connection?.warnings?.some(warning=>warning.includes('Iyz ≠ 0'))&&available.some(({e})=>Math.abs(e[4])>1e-9||Math.abs(e[5])>1e-9)){
     reservations.push('La résistance en flexion est comparée axe par axe. La section non symétrique demande aussi une vérification de l’interaction des moments.');
    }
    const failed=rows.some(row=>row[5]==='Dépassé');
    const checked=rows.some(row=>row[4]!=='—');
    const status=failed?'failed':checked?'passed':'pending';
    return title(status,reservations)+profilePlots(status)+'<h4>Contrôle statique</h4><p>Section et nuance issues de la fiche profilé · fyd = '+fmt(capacity.fd)+' MPa · γM1 = '+fmt(capacity.gammaM1??capacity.gammaM)+'.</p>'+
     '<p>Efforts à l’axe neutre. W<sub>y</sub> = I<sub>y</sub> / c<sub>z</sub> et W<sub>z</sub> = I<sub>z</sub> / c<sub>y</sub>, avec c mesuré du centre de gravité à la fibre extérieure.</p>' +
     table(['Axe','Inertie (mm⁴)','Distance équivalente I/W (mm)','Module utilisé (mm³)'],['y','z'].map(axis=>{
      const inertia=Number(p?.['i'+axis]),modulus=Number(p?.['w'+axis]);
      return [axis,fmt(inertia),fmt(inertia>0&&modulus>0?inertia/modulus:NaN),fmt(modulus)];
     }))+
     (capacity.validatedShearAreas?'<p>Aires DXF validées utilisées · A<sub>v,y</sub> = '+fmt(capacity.validatedShearAreas.Avy)+' mm² · A<sub>v,z</sub> = '+fmt(capacity.validatedShearAreas.Avz)+' mm².</p>':'')+
     (aluminium?.dxfShearAxes.length?'<p>Les aires de cisaillement DXF sont estimées d’après les parois parallèles à chaque axe.</p>':'')+
     (aluminium?.grossShearAxes.length?'<p>Cisaillement indicatif sur aire totale en l’absence de l’aire de cisaillement dans la direction concernée.</p>':'')+table(['Effort','Ed','Cas ELU','Rd','Ed / Rd','Comparaison'],rows,row=>row[5]==='Dépassé').replaceAll('<td>Dans la limite ✓</td>','<td><span class="facade-check-status passed">✓ Dans la limite</span></td>')+'</article>';
   }).join('')+'</div>';
 }
 const resultState=()=>step===6?'ELS':'ELU';
 const resultCases=kind=>study().cases.filter(c=>c.state===kind);
 const activeCase=kind=>resultCases(kind).find(c=>c.id===selectedCases[kind])??resultCases(kind)[0];
 function runSection(kind){
  let current;
  try{current=results()}catch(error){return '<p>'+esc(error.message)+'</p>';}
  const c=activeCase(kind);
  displayedResult=c?run(c,current):null;
  return (c?'<label class="field">Combinaison<select data-result-case>'+resultCases(kind).map(r=>option(r.id,r.name,c.id)).join('')+'</select></label>'+resultView(c,displayedResult,current.basis):'<p>Créer une combinaison '+kind+' dans Cas de charges.</p>');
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
 async function report(button){
  const context=plausibility(),validation=validationFor(context);
  if(!validation)throw Error('Attestation de plausibilité requise.');
  let out=reportSection(tabs[0],geometryReport(project,element(),geometry).replace('<h2>Géométrie de l’élément</h2>',''));
  out+=section(tabs[1],table(['Action','Valeur caractéristique','Provenance'],actionRows().map(a=>[a.name,a.id==='G'?'Selon le bilan des masses':fmt(Number(a.value))+' '+a.unit,a.source])));
  out+=section(tabs[2],table(['Cas','État limite','Situation SIA 260','Action dominante','Coefficients utilisés'],study().cases.map(c=>[c.name,c.state,modes[c.siaMode??'manual'],actionRows().find(a=>a.id===c.leading)?.name,actionRows().filter(a=>c.terms[a.id]).map(a=>a.name+' × '+fmt(c.terms[a.id])).join(' · ')])));
  try{
   const current=results();
   out+=section(tabs[3],distribution(current.basis,true));
   const model='<h3>Modèle de calcul 3D</h3><p>Ossature élastique 3D, jonctions selon les degrés de liberté définis, sans excentricités. Axe X normal, Y horizontal et Z vertical. Les efforts sont exprimés dans les axes locaux. Les déplacements et réactions sont exprimés dans les axes globaux.</p>'+
    table(['Profilé','E (MPa)','A (mm²)','Iy / Iz (mm⁴)','J (mm⁴)','Méthode de rigidité'],current.basis.members.map(m=>{
     const {profile:p,error}=profileForBar(m),c=p?.calculatedConnection;
     return [m.name,p?.E,p?.area,[p?.iy,p?.iz].join(' / '),torsionConstant(p),error??(c?c.method+' · L = '+fmt(c.lengthMm,1)+' mm':'')];
    }));
   const resultReport=kind=>resultCases(kind).map(c=>'<h3>'+esc(c.name)+'</h3>'+resultView(c,run(c,current),current.basis,true)).join('')||'<p>Aucune combinaison '+kind+' définie.</p>';
   out+=section(tabs[4],model+resultReport('ELU'));
   out+=section(tabs[5],checks(current,true));
   out+=section(tabs[9],resultCases('ELU').map(c=>{
    const r=run(c,current);
    return '<h3>'+esc(c.name)+'</h3>'+(r.value?reactionsView(r.value):'<p>'+esc(r.error)+'</p>');
   }).join(''));
   out+=section(tabs[6],resultReport('ELS'));
  }catch(error){out+='<h2>Calcul incomplet</h2><p>'+esc(error.message)+'</p>';}
  out+=await toolNotesMarkup(project,id,'Calcul des éléments de façade',label(element()));
  out+=await annexMarkup(project.id,id);
  out+=reportSection(tabs[8],'<p>Attestation enregistrée.</p>');
  printReport(project,'Rapport de calcul · '+label(element()),out,{record:study().calculationVersion?study():element(),archive:button?.hasAttribute('data-archive-report')?{button,context,validation}:null});
 }
 function render(){
  const content=()=>{
   switch(step){
    case 0:return '<div class="row between"><label class="field">Élément de façade<select data-facade>'+facades.map(e=>option(e.id,label(e),id)).join('')+'</select></label><a href="#geometrie">Modifier la géométrie</a></div>';
    case 1:return actions();
    case 2:return cases();
    case 3:try{return distribution(results().basis)}catch(error){return '<p>'+esc(error.message)+'</p>'}
    case 9:case 4:case 6:return runSection(resultState());
    case 5:try{return checks(results())}catch(error){return '<p>'+esc(error.message)+'</p>'}
    case 10:return '<div data-tool-notes></div>';
    case 7:return '<div data-facade-annexes></div>';
    case 8:return plausibilityMarkup(plausibility())+(validationFor(plausibility())?reportButtons('data-print-calculation'):'');
   }
  };
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a href="#calcul-facade" class="facade-sidebar-title">Calcul statique<span>Éléments de façade</span></a><nav aria-label="Étapes du calcul">'+[0,1,2,3,4,5,9,6,10,7,8].map(i=>button(tabs[i],'data-step="'+i+'"'+(step===i?' aria-current="step"':''))).join('')+'</nav></aside>'+
   '<div class="facade-content"><div class="facade-toolbar"><span>'+esc(project.name)+'</span></div>'+
   '<h1>'+tabs[step]+'<span aria-hidden="true">.</span></h1><section class="panel"><p role="status">'+esc(message)+'</p>'+content()+'</section></div></div>';

  if(step===0)host.querySelector('.panel').append(geometry.form);
  mountToolNotes(host.querySelector('[data-tool-notes]'),project,id,'Calcul des éléments de façade',label(element()));
  const annexHost=host.querySelector('[data-facade-annexes]');
  if(annexHost)mountAnnexes(annexHost,project.id,id,{paste:true}).catch(error=>{if(annexHost.isConnected)annexHost.textContent=error.message;});
  const tabsNav=host.querySelector('nav');
  tabsNav.onclick=e=>{const t=e.target.closest('[data-step]');if(t){step=Number(t.dataset.step);render();host.querySelector('[data-step="'+step+'"]').focus();}};
 }
 function persist(){
  message=save(data,id)?'':'Impossible d’enregistrer l’étude dans le projet.';
 }
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const error=savePlausibility(plausibility(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else render();
 };
 host.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-print-calculation'))report(b).catch(error=>{host.querySelector('[role=status]').textContent=error.message;});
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
   study().cases.push(newLoadCase(study().cases,kind,crypto.randomUUID()));
   persist();render();
  }
  if(b.dataset.deleteCase){
   study().cases=study().cases.filter(c=>c.id!==b.dataset.deleteCase);
   persist();render();
  }
 };
 host.onchange=e=>{
  const t=e.target,s=study();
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
   if(t.hasAttribute('data-result-case'))selectedCases[resultState()]=t.value;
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
  const figures=host.querySelector('[data-facade-3d]');
  if(figures&&displayedResult?.value)figures.innerHTML=resultDiagrams(displayedResult.value,resultState()==='ELS');
 };
 render();
}
