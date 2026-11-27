import {esc,fmt,table,reportSection} from './facade-report.mjs';
import {connectionSnapshot,screwDemand,placementQuality,proposeFasteners,screwCatalogue} from './ventile-connections-model.mjs';

const eta='https://www.ejot.com/medias/sys_master/ETA-Building-Fasteners/eta-bf/hdc/hb8/9038295171102/ETA-10-0200.pdf';
const defaults={count:2,diameter:4.8,edge:10,pitch:20,slotLength:12,gamma:1.33,grade1:'',grade2:'',manualName:'',manualReference:'',manualN:'',manualV:''};
const settingsFor=(config,joint)=>({...defaults,...config[joint.id]});
const number=(key,label,value,attrs='')=>'<label class="field">'+esc(label)+'<input type="number" step="'+(key==='count'?1:'any')+'" data-connection-setting="'+key+'" value="'+esc(value)+'" '+attrs+'></label>';
const field=(key,label,value)=>'<label class="field">'+esc(label)+'<input data-connection-setting="'+key+'" value="'+esc(value)+'"></label>';
const coords=points=>points.map((point,index)=>['Vis '+(index+1),fmt(point.z,3),fmt(point.y,3)]);
const loadsText=joint=>joint.slotted?'Point dilatant · X seul · oblong vertical dans F2':'Point porteur · X et Y · trou rond';

function scheme(joint,points,settings,rail){
 if(!joint.pads.length)return '';
 const z0=Math.min(0,...joint.pads.map(p=>p.z0)),z1=Math.max(0,...joint.pads.map(p=>p.z1));
 const y0=Math.min(0,...joint.pads.map(p=>p.y0)),y1=Math.max(0,...joint.pads.map(p=>p.y1));
 const span=Math.max(z1-z0,y1-y0,15),margin=span*.24;
 const outline=joint.pads.map(p=>'<rect x="'+p.z0+'" y="'+(-p.y1)+'" width="'+(p.z1-p.z0)+'" height="'+(p.y1-p.y0)+'" fill="'+(p.leg%2?'#bdd8dc':'#dfdee9')+'" stroke="#3e5765"/>').join('');
 const holes=points.map(({y,z},i)=>{
  if(!Number.isFinite(y)||!Number.isFinite(z)||z<z0-margin||z>z1+margin||y<y0-margin||y>y1+margin)return '';
  const d=settings.diameter;
  const hole=joint.slotted&&rail==='F2'?'<rect x="'+(z-d/2)+'" y="'+(-y-settings.slotLength/2)+'" width="'+d+'" height="'+settings.slotLength+'" rx="'+(d/2)+'"':
    '<circle cx="'+z+'" cy="'+(-y)+'" r="'+(d/2)+'"';
  return hole+' fill="#fff" stroke="#a3182b"/><text x="'+(z+d*.72)+'" y="'+(-y-d*.6)+'">'+(i+1)+'</text>';
 }).join('');
 return '<svg viewBox="'+[z0-margin,-y1-margin,z1-z0+2*margin,y1-y0+2*margin].join(' ')+'" role="img" aria-label="'+esc(rail+' · '+(joint.slotted&&rail==='F2'?'Trou oblong selon Y':'Trou rond'))+'" style="width:100%;max-height:290px;background:#f2f5f6">'+
  '<g stroke-width="'+span/200+'">'+outline+
  '<path d="M'+(z0-margin*.7)+' 0H'+(z1+margin*.7)+' M0 '+(-y1-margin*.7)+'V'+(-y0+margin*.7)+'" fill="none" stroke="#7b8e98" stroke-dasharray="'+span/27+'"/></g>'+
  '<g fill="#253c48" font-size="'+span/23+'" stroke-width="'+span/170+'">'+holes+
  '<text x="'+(z1+margin*.45)+'" y="'+(-span/24)+'">Z</text><text x="'+(span/24)+'" y="'+(-y1-margin*.48)+'">Y</text></g></svg>';
}

function check(snapshot,joint,s){
 const points=Array.isArray(s.points)?s.points:proposeFasteners(joint,s);
 const shapeIssue=joint.splice?'Croisement à un raccord de filière. Il faut préciser le détail de la liaison avant de vérifier les vis.':
  !joint.pads.length?'Le croisement ne présente aucun recouvrement des plats en contact.':
  !points.length?'Aucun placement trouvé pour ces distances et ce nombre de fixations.':placementQuality(joint,points,s);
 const loads=shapeIssue?null:screwDemand(joint,points);
 const catalogue=screwCatalogue(snapshot,joint,s);
 const gamma=Number(s.gamma);
 const reference=catalogue
  .filter(()=>Number.isFinite(gamma)&&gamma>=1)
  .map(row=>({...row,nRd:row.n/gamma*(snapshot.rails[0].asymmetric&&snapshot.rails[0].t<5?.7:1),vRd:row.v/gamma}))
  .sort((a,b)=>{
   if(!loads)return b.nRd-a.nRd;
   const score=capacity=>Math.max(...loads.map(load=>load.N/capacity.nRd+load.V/capacity.vRd));
   return score(a)-score(b);
  })[0];
 const manual=s.manualName.trim()&&s.manualReference.trim()&&Number(s.manualN)>0&&(joint.slotted||Number(s.manualV)>0)?
  {product:s.manualName,nRd:Number(s.manualN),vRd:Number(s.manualV),manual:s.manualReference}:null;
 const capacity=manual??reference;
 const results=loads?.map(row=>({...row,tension:capacity?row.N/capacity.nRd:null,
  shear:capacity?(row.V?row.V/capacity.vRd:0):null,utilization:capacity?row.N/capacity.nRd+(row.V?row.V/capacity.vRd:0):null}));
 return {points,shapeIssue,capacity,reference,results};
}

function description(snapshot,joint,s,result){
 const area=joint.pads.reduce((sum,p)=>sum+(p.y1-p.y0)*(p.z1-p.z0),0);
 const row=table(['Croisement','Y (mm)','Z (mm)','Contact (mm²)','Nₓ,Ed (kN)','Vᵧ,Ed (kN)','Mᶻ,Ed (kN·m)'],[
  [joint.label,fmt(joint.y*1000,2),fmt(joint.z*1000,2),fmt(area,2),fmt(joint.Nx),fmt(joint.Vy),fmt(joint.MzLocal)]]);
 const plates=table(['Filière','Nuance du modèle','Épaisseur de contact (mm)','Perçage'],snapshot.rails.map((rail,i)=>[
  rail.label,rail.grade,fmt(rail.t,2),joint.slotted&&i===1?'Oblong selon Y · '+fmt(s.slotLength,2)+' mm':'Rond']));
 return '<p><strong>'+loadsText(joint)+'</strong></p>'+row+plates+
  '<p>Vue du recouvrement dans le plan Y–Z. Origine au croisement des axes. Les plats en contact sont colorés.</p>'+
  (joint.pads.length?'<div class="form-grid">'+['F1','F2'].map(rail=>'<figure style="margin:0"><figcaption>'+
   rail+' · '+(joint.slotted&&rail==='F2'?'Oblongs verticaux':'Trous ronds')+'</figcaption>'+scheme(joint,result.points,s,rail)+'</figure>').join('')+'</div>':'');
}

function verdict(joint,result){
 const {capacity,reference,results,shapeIssue}=result;
 const proposed=reference?'<p>Vis proposée · <strong>'+esc(reference.product)+'</strong> · ETA-10/0200, annexe 8, p. '+reference.page+
  ' · tI '+fmt(reference.t1,2)+' mm / tII '+fmt(reference.t2,2)+' mm. <a href="'+eta+'">Consulter l’ETA</a></p>':'';
 if(shapeIssue)return proposed+'<p class="cut-warning">'+esc(shapeIssue)+'</p>';
 if(!results)return proposed+'<p class="cut-warning">Bras de levier insuffisant pour reprendre le moment.</p>';
 const head=capacity?
  '<p><strong>'+esc(capacity.product)+'</strong> · N<sub>Rd</sub> '+fmt(capacity.nRd,3)+' kN'+
   (capacity.vRd?' · V<sub>Rd</sub> '+fmt(capacity.vRd,3)+' kN':'')+
   (capacity.manual?' · '+esc(capacity.manual):' · Interaction linéaire selon l’ETA, annexe 2')+'</p>':
  '<p class="cut-warning">'+(joint.slotted?'L’ETA intégrée ne fournit pas de résistance pour cet oblong. Renseigne une résistance documentée pour le montage dilatant.':
   'Aucune vis du tableau intégré ne correspond à cette paire de nuances, épaisseurs et diamètre. Renseigne les résistances documentées d’une autre vis.')+'</p>';
 const rows=results.map((v,i)=>[i+1,fmt(v.N,3),fmt(v.V,3),v.utilization==null?'—':fmt(v.utilization*100,1)+' %',
  v.utilization==null?'Résistance à compléter':v.utilization>1?'Dépassé':'Sous les limites saisies']);
 return proposed+head+table(['Vis','Nₑd (kN)','Vₑd (kN)','Nₑd / Nᵣd + Vₑd / Vᵣd','Comparaison'],rows,row=>row[4]==='Dépassé')+
  '<p>Le cisaillement est réparti entre les vis. La traction combine l’effort normal et le moment repris avec une compression au bord du contact. Les distances saisies, le serrage et la résistance du montage doivent être confirmés pour la fixation retenue.</p>';
}

export function ventileConnectionsReport(model,config={},selected=''){
 const snapshot=connectionSnapshot(model);
 if(!snapshot?.joints.length)return '';
 const worst=snapshot.joints[0],other=snapshot.joints.find(joint=>String(joint.id)===selected&&joint!==worst);
 return reportSection('Connexions des filières',[worst,other].filter(Boolean).map(joint=>{
  const s=settingsFor(config,joint),result=check(snapshot,joint,s);
  return '<h3>'+esc(joint.label)+(joint===worst?' · Liaison la plus sollicitée':'')+'</h3>'+
   description(snapshot,joint,s,result)+table(['Fixation','Z (mm)','Y (mm)'],coords(result.points))+verdict(joint,result);
 }).join(''));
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
   '<div data-connection-coordinates>'+coordinateTable(s,result.points)+'</div>'+
   '<details data-connection-material'+(s.manualReference?' open':'')+'><summary>Nuances certifiées et autre vis</summary><div class="form-grid">'+
   field('grade2','Nuance certifiée F2 / composant I',s.grade2)+field('grade1','Nuance certifiée F1 / composant II',s.grade1)+
   number('gamma','Coefficient γM de l’ETA',s.gamma,'min="1"')+
   field('manualName','Référence de la vis',s.manualName)+field('manualReference','Document justifiant les résistances du montage',s.manualReference)+
   number('manualN','Résistance N Rd (kN par vis)',s.manualN,'min="0.001"')+
   (joint.slotted?'':number('manualV','Résistance V Rd (kN par vis)',s.manualV,'min="0.001"'))+'</div></details>'+
   '<h3>Contrôle des vis à l’ELU</h3><div data-connection-verdict>'+verdict(joint,result)+'</div><p role="status" data-connection-status></p>';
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
   if(input.type==='number'&&!input.value&&!key.startsWith('manual'))return;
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

