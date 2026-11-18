
import {esc,fmt,geometryView,printReport,table} from './facade-report.mjs';
import {facadeModel} from './facade-model.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';

const elementTypes={window:['Fenêtre','Uw'],door:['Porte','Ud'],facade:['Élément de façade','Ucw']};
const supported=new Set(['Panneau de façade','Verrière']);
const number=value=>value==null||String(value).trim()===''?NaN:Number(value);
const title=e=>[e.name,e.elementName].filter(Boolean).join(' · ');
const options=(items,selected)=>items.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
// SIA 180-C1:2015, annexe F, condensation, humidité intérieure non contrôlée.
const stationSource='SIA 180-C1:2015 · Annexe F';
const stationSourceUrl='https://shop.sia.ch/5578a36d-94b8-4eeb-bdc9-c655159d8f22/F/DownloadAnhang';
export const stationLimits=Object.freeze({
 "Adelboden":0.61,
 "Aigle":0.6,
 "Altdorf":0.6,
 "Basel-Binningen":0.6,
 "Bern-Liebefeld":0.6,
 "Buchs-Aarau":0.61,
 "Chur":0.61,
 "Davos":0.62,
 "Disentis":0.61,
 "Engelberg":0.62,
 "Genève-Cointrin":0.59,
 "Glarus":0.61,
 "Grand-St-Bernard":0.62,
 "Güttingen":0.6,
 "Interlaken":0.6,
 "La Chaux-de-Fonds":0.61,
 "La Frétaz":0.61,
 "Locarno-Monti":0.58,
 "Lugano":0.58,
 "Luzern":0.6,
 "Magadino":0.58,
 "Montana":0.61,
 "Neuchâtel":0.59,
 "Payerne":0.6,
 "Piotta":0.61,
 "Pully":0.59,
 "Robbia":0.6,
 "Rünenberg":0.61,
 "Samedan":0.63,
 "San Bernardino":0.62,
 "St. Gallen":0.61,
 "Schaffhausen":0.61,
 "Scuol":0.61,
 "Sion":0.6,
 "Ulrichen":0.62,
 "Vaduz":0.61,
 "Wynau":0.61,
 "Zermatt":0.62,
 "Zürich-Kloten":0.61,
 "Zürich-Meteosuisse":0.6
});
const detailFields=[['name','Nom du détail','text'],['source','Logiciel / référence','text']];
const field=(name,label,value,type='number')=>'<label class="field">'+esc(label)+'<input name="'+name+'" type="'+type+'"'+
 (type==='number'?' step="any"':'')+' value="'+esc(value)+'"></label>';

const referenceOptions=[['','Choisir'],['supplier','Fiche fournisseur'],['flixo','FLIXO'],['other','Autre']];
function referenceFor(input,row){
 const existing=String(input.source??row.source??'').trim();
 const type=input.sourceType??(existing.toLowerCase()==='fiche fournisseur'?'supplier':
  existing.toLowerCase()==='flixo'?'flixo':existing?'other':'');
 const comment=input.sourceComment??(type==='other'?existing:'');
 const label=referenceOptions.find(([value])=>value===type)?.[1]??'';
 return {type,comment,text:type==='other'&&comment.trim()?comment.trim():type?label:''};
}
function referenceField(input,row){
 const {type,comment}=referenceFor(input,row);
 return '<label class="field">Référence<select name="sourceType">'+options(referenceOptions,type)+'</select></label>'+
  (type==='other'?field('sourceComment','Commentaire (facultatif)',comment,'text'):'');
}

function fillingU(fill){
 const declared=number(fill?.performances?.values?.ug??fill?.performances?.values?.up??fill?.uValue);
 if(declared>0)return {value:declared,source:fill.performances?.source||'Bibliothèque du projet'};
 if(!fill?.layers?.length)return {};
 const {rsi,rse}=fill.climate??{};
 const resistance=fill.layers.map(layer=>number(layer.r)>0?number(layer.r):number(layer.mm)/1000/number(layer.lambda));
 if(![rsi,rse].every(v=>Number.isFinite(v)&&v>=0)||!resistance.every(v=>Number.isFinite(v)&&v>0))return {};
 return {value:1/(rsi+rse+resistance.reduce((sum,v)=>sum+v,0)),source:'Composition de la bibliothèque · couches et résistances superficielles'};
}

function geometry(project,element){
 const view=geometryView(project,element);
 const facade=view.read.snapshot().facade;
 const model=facadeModel(facade);
 const rows=model.cells.flatMap(cell=>{
  const fill=project.fills.find(ref=>ref.id===cell.fill.ref);
  return [
   {id:'fill:'+cell.id,label:'R'+cell.index+' · '+(fill?.name??'Remplissage'),kind:'fill',referenceGroup:fill?'fill:'+fill.id:null,referenceLabel:fill?.name,area:cell.visibleArea,...fillingU(fill)},
   {id:'edge:'+cell.id,label:'R'+cell.index+' · Jonction au pourtour',kind:'edge',length:2*(cell.width+cell.height)}
  ];
 });
 for(const member of model.components){
  const profile=[...model.posts,...model.beams].find(m=>m.id===member.id);
  const ref=project.profiles.find(item=>item.id===profile?.ref);
  if(member.length>0)rows.push({id:'member:'+member.type+':'+member.id,label:member.tag+' · '+(ref?.name??member.name),
   kind:'member',referenceGroup:ref?'profile:'+ref.id:null,referenceLabel:ref?.name,area:member.face*member.length,length:member.length});
 }
 const diagram=view.form.querySelector('[data-facade-drawing]')?.outerHTML??'';
 const shapes=[
  ...model.cells.flatMap(cell=>[{...cell,key:'fill:'+cell.id,kind:'fill'},{...cell,key:'edge:'+cell.id,kind:'edge'}]),
  ...model.solids.map(solid=>({...solid,key:'member:'+(solid.kind==='post'?'Montant':'Traverse')+':'+solid.owner,kind:'member'}))
 ];
 return {rows,area:model.area,issues:model.issues,diagram,shapes,width:facade.width,height:facade.height};
}

function thermalDiagram(g){
 if(g.issues.length||!g.shapes.length||!(g.width>0&&g.height>0))return '';
 const scale=520/Math.max(g.width,g.height);
 const shapes=g.shapes.map(shape=>{
  const inset=shape.kind==='edge'?Math.min(4,shape.width*scale/8,shape.height*scale/8):0;
  const name=g.rows.find(row=>row.id===shape.key)?.label;
  if(!name)return '';
  return '<rect role="button" tabindex="0" class="thermal-shape thermal-'+shape.kind+'" data-thermal-shape="'+esc(shape.key)+
   '" aria-label="'+esc(name)+'" x="'+(shape.x*scale+inset)+'" y="'+((g.height-shape.y-shape.height)*scale+inset)+
   '" width="'+(shape.width*scale-2*inset)+'" height="'+(shape.height*scale-2*inset)+'"><title>'+esc(name)+'</title></rect>';
 }).join('');
 return '<div class="thermal-interactive"><p>Clique sur un profilé, un remplissage ou un contour pour accéder à sa saisie.</p>'+
  '<svg role="group" aria-label="Élévation thermique interactive" viewBox="-5 -5 '+(g.width*scale+10)+' '+(g.height*scale+10)+'">'+shapes+
  '</svg><p data-thermal-progress role="status"></p><p class="muted">Vert : renseigné · Ambre : à compléter · Pointillés : pourtour.</p></div>';
}

export function thermalBalance(rows,inputs,area,elementType){
 const results=rows.map(row=>{
  const input=inputs[row.id]??{};
  const mode=row.kind==='fill'?'u':row.kind==='member'&&input.mode==='psi'&&['window','door'].includes(elementType)?'':input.mode;
  const value=number(input.value??row.value);
  const quantity=mode==='u'?row.area:row.length;
  const term=mode==='included'&&row.kind==='edge'?0:
   (mode==='u'&&value>0||mode==='psi'&&Number.isFinite(value))&&quantity>0?value*quantity:NaN;
  return {...row,mode,quantity,value,term,source:referenceFor(input,row).text};
 });
 const total=results.reduce((sum,row)=>sum+row.term,0);
 return {rows:results,u:area>0&&results.length&&total>0?total/area:NaN};
}

export function coldPoint(detail){
 const [ti,te,tsi,legacyLimit]=['ti','te','tsi','limit'].map(key=>number(detail[key]));
 const previousFactor=ti>te&&Number.isFinite(tsi)?(tsi-te)/(ti-te):NaN;
 const direct=Object.hasOwn(detail,'frsi')||Object.hasOwn(detail,'stationPreset');
 const factor=direct?number(detail.frsi):previousFactor;
 const limit=Object.hasOwn(stationLimits,detail.stationPreset)?stationLimits[detail.stationPreset]:direct?NaN:legacyLimit;
 return {factor,limit,status:!Number.isFinite(factor)||!Number.isFinite(limit)||limit<0||limit>1?'À compléter':
  factor>=limit?'Seuil satisfait':'Sous le seuil'};
}

const methods={
 fill:[['u','U · par surface']],
 member:[['','Choisir'],['u','Uf · par surface'],['psi','ψ équivalent du profil · par longueur']],
 edge:[['','Choisir'],['psi','ψ de jonction · par longueur'],['included','Déjà inclus dans un coefficient saisi']]
};
const assumptions='Bilan sur la surface projetée. Les profils sont métrés hors recouvrements aux intersections. Le ψ équivalent d’un profil doit correspondre au métré de cette étude. Pour chaque pourtour, indiquez un ψ moyen justifié ou précisez qu’il est déjà inclus. Les ψ et χ des détails thermiques restent documentaires.';

export function mountThermal(host,project){
 const elements=project.elements.filter(e=>supported.has(e.kind));
 if(!elements.length){host.innerHTML='<section class="panel"><p>Ajoute un panneau de façade ou une verrière dans la géométrie du projet.</p><a href="#geometrie">Ouvrir la géométrie</a></section>';return;}
 const storage='sottas-thermal:'+project.id;
 let records={};
 try{records=JSON.parse(localStorage.getItem(storage)??'{}')??{};}catch{}
 const element=elements.find(e=>encodeURIComponent(e.id)===location.hash.split('/')[1]);
 const g=element?geometry(project,element):null;
 const groups=new Map();
 for(const row of g?.rows??[]){
  if(!row.referenceGroup)continue;
  const group=groups.get(row.referenceGroup)??{label:row.referenceLabel,count:0};
  group.count++;
  groups.set(row.referenceGroup,group);
 }
 for(const [key,group] of groups)if(group.count<2)groups.delete(key);
 let tab=0;
 const tabs=['Données générales','Élément et géométrie','Valeur U de l’élément','Condensation selon SIA 180','Résultats et rapport','Plans et annexes'];
 const study=()=>records[element.id]??={values:{},details:[]};
 const general=()=>study().general??={number:element.name??'',name:element.elementName??'',location:element.facade??'',type:''};
 const uLabel=()=>elementTypes[general().type]?.[1]??'U global';
 const persist=()=>{
  try{localStorage.setItem(storage,JSON.stringify(records));return true;}
  catch{host.querySelector('[data-thermal-status]').textContent='Impossible d’enregistrer cette étude dans le navigateur.';return false;}
 };
 const annexKey=()=>'thermique:'+element.id;
 const referenceKey=id=>annexKey()+':reference:'+id;
 const sharedKey=id=>annexKey()+':reference-commune:'+id;
 const sharedReferences=()=>study().sharedReferences??={};
 const sharedReference=row=>groups.has(row.referenceGroup)?sharedReferences()[row.referenceGroup]:undefined;
 function usesShared(row,input){
  if(!groups.has(row.referenceGroup)||input.referenceScope==='detail')return false;
  if(input.referenceScope==='shared')return true;
  return Boolean(sharedReference(row)?.sourceType)&&!Object.hasOwn(input,'sourceType')&&!Object.hasOwn(input,'source');
 }
 function effectiveInputs(){
  return Object.fromEntries(g.rows.map(row=>{
   const input=study().values[row.id]??{};
   const shared=usesShared(row,input);
   return [row.id,shared?{...input,sourceType:'',sourceComment:'',...sharedReference(row)}:input];
  }));
 }
 function sharedMarkup(){
  if(!groups.size)return '';
  return '<details class="thermal-shared"><summary>Références communes aux éléments identiques</summary>'+
   '<p>Renseigne une référence par type. Les lignes avec une référence détaillée gardent leur propre source.</p>'+
   [...groups].map(([key,group])=>'<fieldset data-thermal-shared="'+esc(key)+'"><legend>'+esc(group.label)+' · '+group.count+' occurrences</legend>'+
    referenceField(sharedReferences()[key]??{},{})+attachmentBox(sharedKey(key),'Justificatifs communs (PDF ou images)')+'</fieldset>').join('')+'</details>';
 }
 function rowReference(row,input){
  const group=groups.has(row.referenceGroup);
  const shared=usesShared(row,input);
  const selector=group?'<label class="field">Portée<select name="referenceScope">'+options([['','Automatique'],['shared','Référence commune'],['detail','Référence détaillée']],input.referenceScope??'')+'</select></label>':'';
  return selector+(shared?'<p>'+esc(referenceFor(sharedReference(row)??{},{}).text||'Référence commune à compléter')+'</p>':
   referenceField(input,row)+attachmentBox(referenceKey(row.id),'Justificatifs (PDF ou images)'));
 }
 const detailKey=id=>annexKey()+':condensation:'+id;
 const attachmentBox=(key,label)=>'<details data-thermal-attachments="'+esc(key)+'"><summary>'+esc(label)+'</summary><div data-reference-content></div></details>';

 function refreshDiagram(){
  const shapes=host.querySelectorAll('[data-thermal-shape]');
  if(!shapes.length)return;
  const balance=thermalBalance(g.rows,effectiveInputs(),g.area,general().type);
  const byId=new Map(balance.rows.map(row=>[row.id,Number.isFinite(row.term)]));
  for(const shape of shapes)shape.dataset.state=byId.get(shape.dataset.thermalShape)?'filled':'missing';
  const done=[...byId.values()].filter(Boolean).length;
  host.querySelector('[data-thermal-progress]').textContent=done+' / '+byId.size+' contributions renseignées';
 }
 function openContribution(shape){
  const id=shape.dataset.thermalShape;
  const row=[...host.querySelectorAll('[data-thermal-row]')].find(r=>r.dataset.thermalRow===id);
  if(!row)return;
  host.querySelectorAll('.thermal-selected').forEach(el=>el.classList.remove('thermal-selected'));
  row.classList.add('thermal-selected');
  const input=row.querySelector('select:not(:disabled), input[name="value"]');
  input?.focus({preventScroll:true});
  row.scrollIntoView({block:'center',behavior:'smooth'});
 }
 const metric=(row,mode)=>mode==='included'?'—':mode==='u'?fmt(row.area,3)+' m²':mode==='psi'?fmt(row.length,3)+' m':'—';
 const detailResults=details=>table(['Détail','Référence','Station / données climatiques','fRsi','Seuil','Résultat'],
  details.map(d=>{
   const result=coldPoint(d);
   const station=d.stationPreset?[d.stationPreset,stationSource]:[d.station,d.climateSource];
   return [d.name||'Détail',d.source,station.filter(Boolean).join(' · '),fmt(result.factor,3),fmt(result.limit,3),result.status];
  }));
 function results(g){
  const balance=thermalBalance(g.rows,effectiveInputs(),g.issues.length?NaN:g.area,general().type);
  return '<p><strong>'+uLabel()+' · '+(Number.isFinite(balance.u)?fmt(balance.u,3)+' W/(m²·K)':'À compléter')+'</strong> · Surface de référence '+fmt(g.area,3)+' m²</p>'+
   (g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+
   table(['Repère','Métré','Coefficient','Contribution (W/K)','Source / justification'],balance.rows.map(row=>[
    row.label,metric(row,row.mode),row.mode==='included'?'Inclus':fmt(row.value,4),fmt(row.term,4),row.source]))+
   '<h3>Condensation selon SIA 180</h3>'+detailResults(study().details);
 }
 function render(){
  if(!element){
   host.innerHTML='<section class="panel"><h2>Éléments du projet</h2><ul class="list">'+elements.map(e=>'<li class="row between"><div><strong>'+esc(title(e))+
    '</strong><span class="muted">'+esc(e.kind)+(records[e.id]?' · Étude enregistrée':'')+'</span></div><a href="#physique-batiment/'+encodeURIComponent(e.id)+'">Ouvrir</a></li>').join('')+'</ul></section>';
   return;
  }
  const data=study();
  let content='';
  if(tab===0){
   const info=general();
   content='<div class="form-grid" data-thermal-general>'+field('number','Numéro',info.number,'text')+field('name','Nom',info.name,'text')+
    field('location','Façade / niveau',info.location,'text')+
    '<label class="field">Type d’élément<select name="type">'+options([['','Choisir'],...Object.entries(elementTypes).map(([key,[name,u]])=>[key,name+' · '+u])],info.type)+'</select></label></div>'+
    '<p class="muted">Fenêtres et portes : Uf pour les cadres et ψ pour les jonctions. Façade : Uf ou ψ équivalent justifié pour les profilés.</p>';
  }
  if(tab===1)content='<p>Surface projetée · '+fmt(g.area,3)+' m²</p>'+
   (g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+'<div class="thermal-geometry">'+g.diagram+'</div>';
  if(tab===2)content=thermalDiagram(g)+'<p>'+assumptions+'</p>'+sharedMarkup()+(g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+
   '<div class="report-table"><table><thead><tr><th>Contribution</th><th>Mode</th><th>Métré</th><th>Coefficient</th><th>Source / justification</th></tr></thead><tbody>'+
   g.rows.map(row=>{
    const input=data.values[row.id]??{},frameOnly=row.kind==='member'&&['window','door'].includes(general().type);
    const choices=frameOnly?methods.member.filter(([key])=>key!=='psi'):methods[row.kind];
    const mode=row.kind==='fill'?'u':frameOnly&&input.mode==='psi'?'':input.mode??'';
    const coefficient=mode==='psi'?'ψ (W/(m·K))':'U (W/(m²·K))';
    return '<tr data-thermal-row="'+esc(row.id)+'"><th scope="row">'+esc(row.label)+'</th><td><select name="mode" aria-label="Mode · '+esc(row.label)+'"'+(row.kind==='fill'?' disabled':'')+'>'+options(choices,mode)+
     '</select></td><td>'+metric(row,mode)+'</td><td>'+(mode&&mode!=='included'?field('value',coefficient,input.value??row.value):'—')+
     '</td><td>'+rowReference(row,input)+'</td></tr>';
   }).join('')+'</tbody></table></div><div data-thermal-results>'+results(g)+'</div>';
  if(tab===3){
   const legacy=data.details.filter(d=>!d.id);
   if(legacy.length){legacy.forEach(d=>{d.id=crypto.randomUUID();});}
   content='<p>Choisis la station de référence et saisis le fRsi issu de la simulation. Les seuils tabulés concernent la condensation avec une humidité intérieure non contrôlée et une température intérieure de 20 °C.</p>'+
   '<p><a href="'+stationSourceUrl+'" target="_blank" rel="noopener">'+stationSource+'</a></p>'+
   data.details.map((d,i)=>{
    const previous=coldPoint(d);
    return '<fieldset data-thermal-detail="'+i+'"><legend>'+esc(d.name||'Détail '+(i+1))+'</legend><div class="form-grid">'+
    detailFields.map(([name,label,type])=>field(name,label,d[name],type)).join('')+
    '<label class="field">Station météo de référence<select name="stationPreset">'+
     options([['','Choisir une station'],...Object.keys(stationLimits).map(name=>[name,name])],d.stationPreset??'')+'</select></label>'+
    field('frsi','fRsi calculé',d.frsi??(Number.isFinite(previous.factor)?String(previous.factor):''))+
    '</div><p data-cold-result></p>'+
    attachmentBox(detailKey(d.id),'Rapport ou coupe du détail (PDF ou images)')+
    '<button type="button" data-thermal-remove="'+i+'">Retirer le détail</button></fieldset>';
   }).join('')+
   '<button type="button" data-thermal-add>Ajouter un détail</button>';
  }
  if(tab===4)content=results(g)+'<button type="button" class="primary" data-thermal-print>Imprimer le rapport</button>';
  if(tab===5)content='<div data-thermal-annex></div>';
  host.innerHTML='<p><a href="#physique-batiment">Tous les éléments</a> · <strong>'+esc(title(element))+'</strong></p>'+
   '<div class="technical-workspace thermal-workspace"><nav aria-label="Étude thermique">'+tabs.map((name,i)=>
    '<button type="button" data-thermal-tab="'+i+'"'+(i===tab?' aria-current="page"':'')+'>'+name+'</button>').join('')+
   '</nav><section class="panel"><h2>'+tabs[tab]+'</h2>'+content+'<p data-thermal-status role="status"></p></section></div>';
  updateDetails();
  refreshDiagram();
  host.querySelectorAll('[data-thermal-attachments]').forEach(details=>{
   details.ontoggle=()=>{
    if(!details.open||details.dataset.mounted)return;
    if(!persist())return;
    details.dataset.mounted='1';
    const destination=details.querySelector('[data-reference-content]');
    mountAnnexes(destination,project.id,details.dataset.thermalAttachments,{heading:'',paste:true}).catch(error=>{
     delete details.dataset.mounted;
     destination.textContent=error.message;
    });
   };
  });
  const annex=host.querySelector('[data-thermal-annex]');
  if(annex)mountAnnexes(annex,project.id,annexKey(),{heading:''}).catch(error=>{annex.textContent=error.message;});
 }
 function updateDetails(){
  host.querySelectorAll('[data-thermal-detail]').forEach(panel=>{
   const result=coldPoint(study().details[Number(panel.dataset.thermalDetail)]);
   panel.querySelector('[data-cold-result]').textContent='fRsi '+fmt(result.factor,3)+' · Seuil '+fmt(result.limit,3)+' · '+result.status;
  });
 }
 host.oninput=event=>{
  const input=event.target,row=input.closest('[data-thermal-row]'),detail=input.closest('[data-thermal-detail]');
  if(input.closest('[data-thermal-attachments]'))return;
  const shared=input.closest('[data-thermal-shared]');
  if(shared){
   const item=sharedReferences()[shared.dataset.thermalShared]??={};
   item[input.name]=input.value;
   persist();
   if(input.name==='sourceType'){render();const group=host.querySelector('.thermal-shared');if(group)group.open=true;}
   else host.querySelector('[data-thermal-results]').innerHTML=results(g);
   return;
  }
  if(input.closest('[data-thermal-general]')){general()[input.name]=input.value;persist();return;}
  if(row){
   const item=study().values[row.dataset.thermalRow]??={};
   if(input.name==='mode'&&item.mode!==input.value){delete item.value;delete item.source;}
   item[input.name]=input.value;
   persist();
   if(input.name==='mode'||input.name==='sourceType'||input.name==='referenceScope')render();
   else {host.querySelector('[data-thermal-results]').innerHTML=results(g);refreshDiagram();}
  }else if(detail){
   const data=study().details[Number(detail.dataset.thermalDetail)];
   if(input.name==='stationPreset'&&!Object.hasOwn(data,'frsi')){
    const previous=coldPoint(data).factor;
    if(Number.isFinite(previous))data.frsi=String(previous);
   }
   data[input.name]=input.value;
   persist();
   updateDetails();
  }
 };
 host.onkeydown=event=>{
  const shape=event.target.closest('[data-thermal-shape]');
  if(shape&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openContribution(shape);}
 };
 host.onclick=async event=>{
  const shape=event.target.closest('[data-thermal-shape]');
  if(shape){openContribution(shape);return;}
  const button=event.target.closest('button');
  if(!button||!element)return;
  if(button.dataset.thermalTab!=null){tab=Number(button.dataset.thermalTab);render();}
  if(button.hasAttribute('data-thermal-add')){study().details.push({id:crypto.randomUUID()});persist();render();}
  if(button.dataset.thermalRemove!=null){study().details.splice(Number(button.dataset.thermalRemove),1);persist();render();}
  if(button.hasAttribute('data-thermal-print')){
   button.disabled=true;
   try{
    const annex=await annexMarkup(project.id,annexKey());
    const documentGroups=[
     ...g.rows.map(row=>[referenceKey(row.id),row.label]),
     ...[...groups].map(([key,group])=>[sharedKey(key),group.label+' · Référence commune']),
     ...study().details.flatMap((detail,i)=>detail.id?[[detailKey(detail.id),detail.name||'Détail '+(i+1)]]:[])
    ];
    const references=await Promise.all(documentGroups.map(async ([key,label])=>{
     const attachments=await annexMarkup(project.id,key);
     return attachments?'<h3>Justificatifs · '+esc(label)+'</h3>'+attachments:'';
    }));
    const info=general();
    printReport(project,'Étude thermique · '+title(element),'<h2>Données générales</h2>'+
     table(['Numéro','Nom','Façade / niveau','Type','Résultat'],[[info.number,info.name,info.location,elementTypes[info.type]?.[0]??'À préciser',uLabel()]])+
     '<h2>Élément et géométrie</h2>'+g.diagram+
     '<h2>Calcul thermique</h2><p>'+assumptions+'</p>'+results(g)+references.join('')+annex,{record:element});
   }catch(error){const status=host.querySelector('[data-thermal-status]');if(status)status.textContent=error.message;}
   finally{button.disabled=false;}
  }
 };
 render();
}

