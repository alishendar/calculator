import {esc,fmt,table,reportSection} from './facade-report.mjs';
import {connectionSnapshot,screwDemand,placementQuality,proposeFasteners,screwCatalogue,connectionReferenceTables} from './ventile-connections-model.mjs';

const eta='https://www.ejot.co.uk/medias/sys_master/UK-product-data-sheets/UK-product-data-sheets/h7a/h83/9360147644446/ETA-10-0200-1-.pdf';
const defaults={count:2,diameter:4.8,edge:10,pitch:20,slotLength:12,gamma:1.33,grade1:'',grade2:'',
 rm1:'',rm2:'',slotHeadRd:'',slotHeadReference:'',manualName:'',manualReference:'',manualN:'',manualV:''};
const settingsFor=(config,joint)=>({...defaults,...config[joint.id]});
const number=(key,label,value,attrs='')=>'<label class="field">'+esc(label)+'<input type="number" step="'+(key==='count'?1:'any')+'" data-connection-setting="'+key+'" value="'+esc(value)+'" '+attrs+'></label>';
const field=(key,label,value)=>'<label class="field">'+esc(label)+'<input data-connection-setting="'+key+'" value="'+esc(value)+'"></label>';
const coords=points=>points.map((point,index)=>['Vis '+(index+1),fmt(point.z,3),fmt(point.y,3)]);
const loadsText=joint=>joint.slotted?'Point dilatant · X seul · oblong vertical dans la filière extérieure F2':'Point porteur · X et Y · trou rond';

function scheme(joint,points,settings){
 const colors=[{fill:'#df9147',edge:'#8c4715'},{fill:'#53acc8',edge:'#16627e'}];
 // Vue depuis +X (extérieur), +Y vers le haut, avec un léger biais pour lire l’épaisseur.
 const project=([x,y,z])=>[x*.36-z*.94,-y+x*.17+z*.065];
 const depth=([x,y,z])=>x+y*.195+z*.383;
 const xy=point=>project(point).map(n=>n.toFixed(3)).join(',');
 const path=vertices=>'M'+vertices.map(xy).join('L')+'Z';
 const padPoints=joint.pads.flatMap(p=>[[0,p.y0,p.z0],[0,p.y1,p.z1]]);
 const reach=Math.max(45,...padPoints.flat().map(Math.abs),...joint.geometry.flatMap(g=>g.section.map(p=>Math.abs(p[1]))))*2.15;
 const faces=[];
 for(const [index,{limits,section,horizontal}] of joint.geometry.entries()){
  const point=([x,b],s)=>horizontal?[x,b,s]:[x,s,b];
  const ends=[Math.max(-reach,limits[0]),Math.min(reach,limits[1])];
  const [a,b]=ends.map(s=>section.map(p=>point(p,s)));
  const push=(vertices,kind)=>faces.push({vertices,index,kind,d:vertices.reduce((sum,p)=>sum+depth(p),0)/vertices.length});
  push(a,'cap');push(b,'cap');
  a.forEach((p,i)=>{const j=(i+1)%a.length;push([p,a[j],b[j],b[i]],'side');});
 }
 const frame=faces.flatMap(face=>face.vertices.map(project));
 const xs=frame.map(p=>p[0]),ys=frame.map(p=>p[1]);
 const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
 const margin=span*.13;
 const view=[Math.min(...xs)-margin,Math.min(...ys)-margin,Math.max(...xs)-Math.min(...xs)+2*margin,Math.max(...ys)-Math.min(...ys)+2*margin];
 const usable=points.map((point,i)=>({...point,i})).filter(({y,z})=>Number.isFinite(y)&&Number.isFinite(z)&&Math.abs(y)<=reach&&Math.abs(z)<=reach);
 function hole({y,z},slotted){
  const r=settings.diameter/2,extension=slotted?Math.max(0,settings.slotLength/2-r):0;
  return Array.from({length:32},(_,i)=>{
   const angle=(i%16)*Math.PI/15+(i<16?0:Math.PI);
   return [0,y+r*Math.sin(angle)+(i<16?extension:-extension),z+r*Math.cos(angle)];
  });
 }
 const surfaces=faces.sort((a,b)=>a.d-b.d).map(({vertices,index,kind})=>{
  const color=colors[index];
  return '<path data-rail-face="F'+(index+1)+'" d="'+path(vertices)+'" fill="'+color.fill+'" fill-opacity="'+(kind==='cap'?'.62':'.40')+'" stroke="'+color.edge+'" stroke-opacity=".65"/>';
 }).join('');
 const stops=usable.map(p=>{
  const holeOutline=path(hole(p,joint.slotted));
  const end=project([span*.032,p.y,p.z]),start=project([span*.18,p.y,p.z]);
  const arrowhead=[end,[end[0]+span*.015,end[1]+span*.001],[end[0]+span*.009,end[1]+span*.012]];
  return '<path d="'+holeOutline+'" fill="none" stroke="white" stroke-width="'+span/145+'"/>'+
   '<path d="'+holeOutline+'" fill="none" stroke="'+colors[1].edge+'"'+(joint.slotted?' data-slot-outline':'')+'/>'+
   (joint.slotted?'<path d="'+path(hole(p,false))+'" fill="none" stroke="'+colors[0].edge+'" stroke-dasharray="'+span/220+' '+span/240+'"/>':'')+
   '<path d="M'+start.join(',')+'L'+end.join(',')+'" stroke="#243949" fill="none" data-screw-insertion/>'+
   '<polygon points="'+arrowhead.map(point=>point.join(',')).join(' ')+'" fill="#243949"/>'+
   '<text x="'+(start[0]+span*.008)+'" y="'+(start[1]+span*.015)+'" fill="#243949" stroke="#f2f5f6" stroke-width="'+span/110+'" paint-order="stroke">'+(p.i+1)+'</text>';
 }).join('');
 const axesOrigin=[view[0]+margin*.67,view[1]+view[3]-margin*.62],axisLength=span*.072;
 const axes=[[axisLength,0,0],[0,axisLength,0],[0,0,axisLength]].map((p,i)=>{
  const end=project(p).map((c,j)=>c+axesOrigin[j]),label=['X','Y','Z'][i];
  return '<path d="M'+axesOrigin.join(',')+'L'+end.join(',')+'" stroke="#344d5b"/><text x="'+(end[0]+span*.008)+'" y="'+(end[1]-span*.006)+'" fill="#344d5b">'+label+'</text>';
 }).join('');
 return '<figure style="margin:0"><svg viewBox="'+view.join(' ')+'" role="img" aria-label="Vue 3D du croisement depuis l’extérieur de la façade" style="display:block;width:100%;max-height:430px;background:#f2f5f6" data-joint-3d>'+
  '<g stroke-width="'+span/660+'" stroke-linejoin="round">'+surfaces+'</g><g stroke-width="'+span/325+'" font-size="'+span/29+'">'+stops+axes+'</g></svg>'+
  '<figcaption style="display:flex;gap:10px 20px;flex-wrap:wrap;margin:8px 0 16px"><span>Vue extérieure · flèches de pose des vis</span>'+colors.map((color,i)=>
   '<span><span aria-hidden="true" style="color:'+color.edge+'">■</span> <strong>'+['F1 · côté support','F2 · côté extérieur'][i]+'</strong> · '+(i===1&&joint.slotted?'Oblong vertical suivant Y':'Trou rond')+'</span>').join('')+'</figcaption></figure>';
}

function check(snapshot,joint,s){
 const points=Array.isArray(s.points)?s.points:proposeFasteners(joint,s);
 const shapeIssue=joint.slotted&&Math.abs(joint.Vy)>1e-7?'Le modèle transmet un cisaillement à ce point déclaré dilatant. Vérifie le modèle avant le contrôle en traction seule.':
  joint.splice?'Croisement à un raccord de filière. Il faut préciser le détail de la liaison avant de vérifier les vis.':
  !joint.pads.length?'Le croisement ne présente aucun recouvrement des plats en contact.':
  !points.length?'Aucun placement automatique aligné en millimètres entiers pour ces distances et ce nombre de fixations.':placementQuality(joint,points,s);
 const loads=shapeIssue?null:screwDemand(joint,points);
 const catalogue=screwCatalogue(snapshot,joint,s);
 const gamma=Number(s.gamma);
 const reduction=snapshot.rails[0].asymmetric&&snapshot.rails[0].t<5?.7:1;
 const reference=catalogue
  .filter(()=>Number.isFinite(gamma)&&gamma>=1)
  .map(row=>({...row,gamma,reduction,nRd:row.n/gamma*reduction,vRd:row.v==null?null:row.v/gamma}))
  .sort((a,b)=>{
   if(!loads)return b.nRd-a.nRd;
   const score=capacity=>Math.max(...loads.map(load=>load.N/capacity.nRd+(load.V?load.V/capacity.vRd:0)));
   return score(a)-score(b);
  })[0];
 const manual=s.manualName.trim()&&s.manualReference.trim()&&Number(s.manualN)>0&&(joint.slotted||Number(s.manualV)>0)?
  {product:s.manualName,nRd:Number(s.manualN),vRd:Number(s.manualV),manual:s.manualReference}:null;
 const slotHead=s.slotHeadReference.trim()&&Number(s.slotHeadRd)>0?Number(s.slotHeadRd):null;
 const capacity=manual??(joint.slotted?
  (reference&&slotHead?{...reference,nRd:Math.min(reference.nRd,slotHead),vRd:null}:null):reference);
 const results=loads?.map(row=>({...row,tension:capacity?row.N/capacity.nRd:null,
  shear:capacity?(row.V?row.V/capacity.vRd:0):null,utilization:capacity?row.N/capacity.nRd+(row.V?row.V/capacity.vRd:0):null}));
 return {points,shapeIssue,capacity,reference,slotHead,results};
}

function description(snapshot,joint,s,result,{print=false}={}){
 const area=joint.pads.reduce((sum,p)=>sum+(p.y1-p.y0)*(p.z1-p.z0),0);
 const row=table(['Croisement','Y (mm)','Z (mm)','Contact (mm²)','Nₓ,Ed (kN)','Vᵧ,Ed (kN)','Mᶻ,Ed (kN·m)'],[
  [joint.label,fmt(joint.y*1000,2),fmt(joint.z*1000,2),fmt(area,2),fmt(joint.Nx),fmt(joint.Vy),fmt(joint.MzLocal)]]);
 const plates=table(['Filière','Nuance du modèle','Épaisseur de contact (mm)','Perçage'],snapshot.rails.map((rail,i)=>[
  rail.label+(i===1?' · extérieure':' · côté support'),rail.grade,fmt(rail.t,2),joint.slotted&&i===1?'Oblong selon Y · '+fmt(s.slotLength,2)+' mm':'Rond']));
 const view=joint.pads.length?scheme(joint,result.points,s):'';
 const intro='<p><strong>'+loadsText(joint)+'</strong></p>';
 return print?intro+view+row+plates:intro+row+plates+view;
}

function etaTables(){
 const show=value=>value==null?'—':typeof value==='number'?fmt(value,2):value;
 const matrix=(ref,values)=>table(['F2 · tI (mm) / F1 · tII (mm)',...ref.axisII.map(show)],
  ref.axisI.map((thickness,i)=>[show(thickness),...values[i].map(show)]));
 return '<details class="connection-eta-tables"><summary>Tableaux ETA-10/0200 · vis Ø 4,8 mm</summary>'+connectionReferenceTables().map(ref=>
  '<h4>Annexe '+ref.annex+' · '+esc(ref.products.join(' / '))+'</h4>'+
  (ref.pullOut?
   '<p>Aluminium EN 573, Rm ≥ 165 MPa pour les deux filières. Valeurs de base. Les suffixes a et ac désignent des configurations détaillées dans l’ETA.</p>'+
   table(['F1 · tII (mm)',...ref.axisII.map(show)],[['Arrachement Nᵣ,II,k (kN)',...ref.pullOut.map(show)]]) :
   '<p>Acier. Les cases avec des conditions particulières dans l’ETA sont exclues des valeurs utilisables ici.</p>'+
   '<h5>Traction caractéristique Nᵣ,k (kN)</h5>'+matrix(ref,ref.n))+
  '<h5>Cisaillement caractéristique Vᵣ,k (kN)</h5>'+matrix(ref,ref.v)+
  '<p><a href="'+eta+'#page='+ref.page+'">Annexe '+ref.annex+' · page '+ref.page+' de l’ETA</a></p>').join('')+'</details>';
}

function verdict(joint,result){
 const {capacity,reference,slotHead,results,shapeIssue}=result;
 const proposed=reference?'<p>Vis du catalogue · <strong>'+esc(reference.product)+'</strong> · ETA-10/0200, annexe '+reference.annex+', p. '+reference.page+
  ' · tI '+fmt(reference.t1,2)+' mm / tII '+fmt(reference.t2,2)+' mm.</p>'+
  table(['Vérification','Résistance caractéristique (kN)','γM','Facteur','Résistance de calcul (kN)'],[
   [reference.pullOutOnly?'Arrachement dans F1':joint.slotted?'Traction · valeur de référence du tableau':'Traction',
    fmt(reference.n,3),fmt(reference.gamma,2),fmt(reference.reduction,2),fmt(reference.nRd,3)],
   ...(joint.slotted?[['Passage de tête au droit de l’oblong','—','—','—',slotHead?fmt(slotHead,3):'À documenter']]:
     [['Cisaillement',fmt(reference.v,3),fmt(reference.gamma,2),'1',fmt(reference.vRd,3)]])]):'';
 if(shapeIssue)return proposed+'<p class="cut-warning">'+esc(shapeIssue)+'</p>';
 if(!results)return proposed+'<p class="cut-warning">Bras de levier insuffisant pour reprendre le moment.</p>';
 const head=capacity?
  '<p><strong>'+esc(capacity.product)+'</strong> · N<sub>Rd</sub> '+fmt(capacity.nRd,3)+' kN'+
   (capacity.vRd?' · V<sub>Rd</sub> '+fmt(capacity.vRd,3)+' kN':'')+
   (capacity.manual?' · '+esc(capacity.manual):joint.slotted?' · Valeur minimale des résistances de calcul':' · Interaction linéaire selon l’ETA, annexe 2')+'</p>':
  '<p class="cut-warning">'+(joint.slotted?(reference?'Renseigne la résistance de calcul au passage de tête, documentée pour la vis et l’oblong de F2.':
   'Aucune résistance ETA correspondante pour ces données. Renseigne les caractéristiques certifiées ou la résistance documentée du montage.'):
   'Aucune vis du tableau intégré ne correspond à cette paire de nuances, épaisseurs et diamètre. Renseigne les résistances documentées d’une autre vis.')+'</p>';
 const rows=results.map((v,i)=>[i+1,fmt(v.N,3),fmt(v.V,3),v.utilization==null?'—':fmt(v.utilization*100,1)+' %',
  v.utilization==null?'Résistance à compléter':v.utilization>1?'Dépassé':'Sous les limites saisies']);
 return proposed+head+table(['Vis','Nₑd (kN)','Vₑd (kN)',joint.slotted?'Nₑd / Nᵣd':'Nₑd / Nᵣd + Vₑd / Vᵣd','Comparaison'],rows,row=>row[4]==='Dépassé')+
  '<p>'+(joint.slotted?'L’oblong libère le déplacement suivant Y. Le contrôle porte sur la traction.':'Le cisaillement est réparti entre les vis.')+
  ' La traction combine l’effort normal et le moment repris avec une compression au bord du contact.</p>';
}

export function ventileConnectionsReport(model,config={},selected=''){
 const snapshot=connectionSnapshot(model);
 if(!snapshot?.joints.length)return '';
 const worst=snapshot.joints[0],other=snapshot.joints.find(joint=>String(joint.id)===selected&&joint!==worst);
 const styles='<style>.ventile-joint-report h3,.ventile-joint-report h4{break-after:avoid}.ventile-joint-drawing{break-inside:avoid}.ventile-joint-report svg[data-joint-3d]{max-height:82mm!important}</style>';
 return reportSection('Connexions des filières',styles+[worst,other].filter(Boolean).map(joint=>{
  const s=settingsFor(config,joint),result=check(snapshot,joint,s);
  return '<div class="ventile-joint-report"><div class="ventile-joint-drawing"><h3>'+esc(joint.label)+(joint===worst?' · Liaison la plus sollicitée':'')+'</h3>'+
   description(snapshot,joint,s,result,{print:true})+'</div><h4>Positions des fixations</h4><p>Origine au croisement des axes des deux filières.</p>'+
   table(['Fixation','Z (mm)','Y (mm)'],coords(result.points))+'<h4>Contrôle à l’ELU</h4>'+verdict(joint,result)+'</div>';
 }).join('')+etaTables());
}

function coordinateTable(s,points){
 return '<div style="overflow:auto"><table><thead><tr><th>Fixation</th><th>Z (mm)</th><th>Y (mm)</th></tr></thead><tbody>'+
  Array.from({length:s.count},(_,i)=>'<tr><th scope="row">Vis '+(i+1)+'</th>'+['z','y'].map(axis=>
   '<td><input type="number" step="any" aria-label="'+axis.toUpperCase()+' de la vis '+(i+1)+' (mm)" data-screw-index="'+i+'" data-screw-axis="'+axis+'" value="'+
   esc(Number.isFinite(points[i]?.[axis])?Number(points[i][axis].toFixed(4)):'')+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}

export function mountVentileConnections(host,model,config={},selected='',save){
 const snapshot=connectionSnapshot(model);
 if(!snapshot?.joints.length){host.innerHTML='<p>Un modèle valide à deux filières croisées est nécessaire pour calculer les connexions.</p>';return;}
 const worst=snapshot.joints[0],getJoint=()=>snapshot.joints.find(j=>String(j.id)===selected)??worst;
 function render(){
  const joint=getJoint(),s=settingsFor(config,joint),result=check(snapshot,joint,s);
  host.innerHTML='<div class="form-grid"><label class="field">Connexion à contrôler<select data-connection-selection>'+
   '<option value="">La plus sollicitée · '+esc(worst.label)+'</option>'+snapshot.joints.map(j=>'<option value="'+j.id+'"'+(String(j.id)===selected?' selected':'')+'>'+esc(j.label)+' · Y '+fmt(j.y*1000,0)+' / Z '+fmt(j.z*1000,0)+' mm</option>').join('')+'</select></label>'+
   number('count','Nombre de fixations',s.count,'min="1" max="16"')+'</div>'+
   '<p>Sélection du cas ELU actif selon l’effort normal en traction, le cisaillement et le moment rapporté à la hauteur de contact.</p>'+
   '<div data-connection-description>'+description(snapshot,joint,s,result)+'</div>'+
   '<div class="form-grid">'+number('diameter','Diamètre nominal de la vis (mm)',s.diameter,'min="1" max="40"')+
   number('edge','Distance minimale au bord (mm)',s.edge,'min="0"')+number('pitch','Entraxe minimal (mm)',s.pitch,'min="0"')+
    (joint.slotted?number('slotLength','Longueur de l’oblong (mm)',s.slotLength,'min="1"'):'')+'</div>'+
   '<button type="button" data-auto-connection>Reproposer le placement</button>'+
   '<p>Placement automatique aligné et centré sur les plats de contact. Les coordonnées proposées sont en millimètres entiers.</p>'+
   '<div data-connection-coordinates>'+coordinateTable(s,result.points)+'</div>'+
   '<details data-connection-material'+(s.manualReference||s.slotHeadReference?' open':'')+'><summary>Caractéristiques certifiées et résistances du montage</summary><div class="form-grid">'+
   field('grade2','Nuance certifiée F2 / composant I',s.grade2)+field('grade1','Nuance certifiée F1 / composant II',s.grade1)+
   number('gamma','Coefficient γM de l’ETA',s.gamma,'min="1"')+
   (joint.slotted?number('rm1','Rm minimal certifié de F1 (MPa)',s.rm1,'min="1"')+number('rm2','Rm minimal certifié de F2 (MPa)',s.rm2,'min="1"')+
    number('slotHeadRd','Résistance de calcul au passage de tête dans l’oblong (kN par vis)',s.slotHeadRd,'min="0.001"')+
    field('slotHeadReference','Justificatif de l’oblong et de la vis du catalogue',s.slotHeadReference):'')+
   field('manualName','Référence de la vis',s.manualName)+field('manualReference','Document justifiant les résistances du montage',s.manualReference)+
   number('manualN','Résistance N Rd (kN par vis)',s.manualN,'min="0.001"')+
   (joint.slotted?'':number('manualV','Résistance V Rd (kN par vis)',s.manualV,'min="0.001"'))+'</div></details>'+
   '<h3>Contrôle des vis à l’ELU</h3><div data-connection-verdict>'+verdict(joint,result)+'</div>'+etaTables()+'<p role="status" data-connection-status></p>';
 }
 function commit(next,nextSelection=selected,updateCoordinates=true){
  if(!save(next,nextSelection)){host.querySelector('[data-connection-status]').textContent='Enregistrement impossible.';return false;}
  const selectionChanged=nextSelection!==selected;
  config=next;selected=nextSelection;
  if(selectionChanged){render();return true;}
  const joint=getJoint(),s=settingsFor(config,joint),result=check(snapshot,joint,s);
  host.querySelector('[data-connection-description]').innerHTML=description(snapshot,joint,s,result);
  host.querySelector('[data-connection-verdict]').innerHTML=verdict(joint,result);
  if(updateCoordinates)host.querySelector('[data-connection-coordinates]').innerHTML=coordinateTable(s,result.points);
  host.querySelector('[data-connection-status]').textContent='';
  return true;
 }
 host.onchange=event=>{
  const input=event.target;
  if(input.hasAttribute('data-connection-selection')){if(commit(config,input.value))host.querySelector('[data-connection-selection]').focus();return;}
  const joint=getJoint(),settings=settingsFor(config,joint);
  const key=input.dataset.connectionSetting;
  if(key){
   if(!input.checkValidity()){input.reportValidity();return;}
   if(input.type==='number'&&!input.value&&!['manualN','manualV','rm1','rm2','slotHeadRd'].includes(key))return;
   const next={...config[joint.id],[key]:input.type==='number'?(input.value?input.valueAsNumber:''):input.value.trim()};
   const replan=['count','diameter','edge','pitch','slotLength'].includes(key);
   if(replan)delete next.points;
   commit({...config,[joint.id]:next},selected,replan);
  }else if(input.dataset.screwAxis){
   const i=Number(input.dataset.screwIndex),axis=input.dataset.screwAxis;
   const existing=settings.points??proposeFasteners(joint,settings);
   const points=Array.from({length:settings.count},(_,index)=>({...existing[index]}));
   points[i][axis]=input.value?input.valueAsNumber:null;
   commit({...config,[joint.id]:{...config[joint.id],points}},selected,false);
  }
 };
 host.onclick=event=>{
  if(!event.target.closest('[data-auto-connection]'))return;
  const joint=getJoint(),next={...config[joint.id]};delete next.points;
  commit({...config,[joint.id]:next});
 };
 render();
}
