import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup} from './personal-notes.mjs';
import {bindCalculationVersions} from './calculation-versions.mjs';

import {esc,fmt,geometryView,printReport,reportButtons,table} from './facade-report.mjs';
import {facadeModel} from './facade-model.mjs';
import {thermalSignature,calculationDependencies,elementValidationContext,plausibilityMarkup,savePlausibility,validationFor} from './plausibility.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';

const elementTypes={window:['Fenêtre','Uw'],door:['Porte','Ud'],facade:['Élément de façade','Ucw']};
const supported=new Set(['Panneau de façade','Verrière']);
const number=value=>value==null||String(value).trim()===''?NaN:Number(value);
const title=e=>[e.name,e.elementName].filter(Boolean).join(' · ');
const options=(items,selected)=>items.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
// SIA 180-C1:2015, annexe F, condensation, humidité intérieure non contrôlée.
const stationSource='SIA 180-C1:2015 · Annexe F';
const stationSourceUrl='https://shop.sia.ch/5578a36d-94b8-4eeb-bdc9-c655159d8f22/F/DownloadAnhang';
const stationData={
 "Adelboden":{altitude:1320,limit:0.61},
 "Aigle":{altitude:381,limit:0.6},
 "Altdorf":{altitude:449,limit:0.6},
 "Basel-Binningen":{altitude:316,limit:0.6},
 "Bern-Liebefeld":{altitude:565,limit:0.6},
 "Buchs-Aarau":{altitude:387,limit:0.61},
 "Chur":{altitude:555,limit:0.61},
 "Davos":{altitude:1590,limit:0.62},
 "Disentis":{altitude:1190,limit:0.61},
 "Engelberg":{altitude:1035,limit:0.62},
 "Genève-Cointrin":{altitude:420,limit:0.59},
 "Glarus":{altitude:515,limit:0.61},
 "Grand-St-Bernard":{altitude:2472,limit:0.62},
 "Güttingen":{altitude:440,limit:0.6},
 "Interlaken":{altitude:580,limit:0.6},
 "La Chaux-de-Fonds":{altitude:1019,limit:0.61},
 "La Frétaz":{altitude:1202,limit:0.61},
 "Locarno-Monti":{altitude:366,limit:0.58},
 "Lugano":{altitude:273,limit:0.58},
 "Luzern":{altitude:456,limit:0.6},
 "Magadino":{altitude:197,limit:0.58},
 "Montana":{altitude:1508,limit:0.61},
 "Neuchâtel":{altitude:485,limit:0.59},
 "Payerne":{altitude:490,limit:0.6},
 "Piotta":{altitude:1007,limit:0.61},
 "Pully":{altitude:461,limit:0.59},
 "Robbia":{altitude:1078,limit:0.6},
 "Rünenberg":{altitude:610,limit:0.61},
 "Samedan":{altitude:1705,limit:0.63},
 "San Bernardino":{altitude:1639,limit:0.62},
 "St. Gallen":{altitude:779,limit:0.61},
 "Schaffhausen":{altitude:437,limit:0.61},
 "Scuol":{altitude:1298,limit:0.61},
 "Sion":{altitude:482,limit:0.6},
 "Ulrichen":{altitude:1345,limit:0.62},
 "Vaduz":{altitude:460,limit:0.61},
 "Wynau":{altitude:422,limit:0.61},
 "Zermatt":{altitude:1638,limit:0.62},
 "Zürich-Kloten":{altitude:425,limit:0.61},
 "Zürich-Meteosuisse":{altitude:556,limit:0.6}
};
export const stationLimits=Object.freeze(Object.fromEntries(Object.entries(stationData).map(([name,data])=>[name,data.limit])));
const exteriorSource='https://shop.sia.ch/6aa99d93-1ff1-44b7-8d2d-9d20cfc51387/F/DownloadAnhang';
const exteriorData={
 'Zürich-Kloten':{temperature:-15.9,humidity:1.14},
 'Zürich-Meteosuisse':{temperature:-14.6,humidity:1.30}
};
const weatherOptions=Object.keys(stationLimits).map(name=>[name,name]);
const weatherField=(label,empty,selected)=>'<label class="field">'+label+'<select name="stationPreset">'+options([['',empty],...weatherOptions],selected??'')+'</select></label>';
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
 return {rows,cells:model.cells,area:model.area,issues:model.issues,diagram,shapes,width:facade.width,height:facade.height};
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

function condensationTable(detail){
 const result=coldPoint(detail);
 const preset=Object.hasOwn(stationData,detail.stationPreset)?stationData[detail.stationPreset]:null;
 const exterior=Object.hasOwn(exteriorData,detail.stationPreset)?exteriorData[detail.stationPreset]:null;
 const hasResult=Number.isFinite(result.factor)&&Number.isFinite(result.limit)&&result.limit>=0&&result.limit<=1;
 const state=hasResult?(result.factor>=result.limit?'pass':'fail'):'pending';
 const verdict=state==='pass'?'Seuil satisfait':state==='fail'?'Seuil non satisfait':'À compléter';
 const delta=hasResult?result.factor-result.limit:NaN;
 const difference=hasResult?(delta>0?'+':'')+fmt(delta,3):'—';
 const row=(name,value,source='')=>'<tr><th scope="row">'+esc(name)+'</th><td>'+esc(value)+'</td><td>'+source+'</td></tr>';
 const group=label=>'<tr class="condensation-stage"><th colspan="3">'+label+'</th></tr>';
 return '<div class="report-table"><table class="condensation-table"><caption class="sr-only">Données et contrôle de condensation</caption>'+
  '<thead><tr><th scope="col">Paramètre</th><th scope="col">Valeur</th><th scope="col">Origine</th></tr></thead><tbody>'+
  group('1. Climat extérieur')+
  row('Station météo',detail.stationPreset||detail.station||'—',preset?stationSource:'')+
  row('Altitude',preset?fmt(preset.altitude,0)+' m':'—',preset?stationSource:'')+
  (exterior?row('Température extérieure minimale',fmt(exterior.temperature,1)+' °C','<a href="'+exteriorSource+'" target="_blank" rel="noopener">SIA 2028 · Corrigenda du tableau 4</a>')+
   row('Humidité absolue extérieure minimale',fmt(exterior.humidity,2)+' g/m³','Corrigenda du tableau 4'):
   row('Température minimale et humidité absolue','—','Données climatiques détaillées non disponibles'))+
  group('2. Climat intérieur et seuil')+
  row('Température intérieure de référence',preset?'20 °C':'—',preset?stationSource:'')+
  row('Humidité intérieure',preset?'Non contrôlée':'—',preset?stationSource:'')+
  row('Marge sur l’écart de pression de vapeur',preset?'× 1,25':'—',preset?stationSource:'')+
  row('fRsi minimal exigé',fmt(result.limit,3),preset?stationSource:'Seuil de l’étude')+
  group('3. Comparaison')+
  row('fRsi du détail',fmt(result.factor,3),'Valeur saisie')+
  row('Écart au seuil',difference,'fRsi du détail − fRsi minimal')+
  '</tbody></table></div><p class="condensation-verdict" data-state="'+state+'"><strong>'+verdict+'</strong>'+
   (hasResult?' · '+fmt(result.factor,3)+(delta<0?' &lt; ':delta===0?' = ':' &gt; ')+fmt(result.limit,3):'')+'</p>';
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
 const printing=location.hash.split('/')[2]==='imprimer';
 let tab=printing?6:0;
 const tabs=['Données générales','Élément et géométrie','Valeur U de l’élément','Condensation selon SIA 180','Résultats et rapport','Plans et annexes','Contrôle de plausibilité','Notes'];
 const study=()=>records[element.id]??={values:{},details:[]};
 const general=()=>{
  const data=study().general??={number:element.name??'',name:element.elementName??'',location:element.facade??'',type:''};
  if(typeof data.location!=='string'||data.location==='[object Object]')data.location='';
  return data;
 };
 const locationOf=record=>record.facadeLocation??(typeof record.facade==='string'?record.facade:undefined);
 const facadeLocation=()=>locationOf(element)??[...(element.history??[])].reverse().map(locationOf).find(value=>value!=null)??general().location;
 const orientation=()=>Array.isArray(element.orientation)?element.orientation.join(', '):element.orientation;
 const effectiveDetail=detail=>{
  if(detail.stationPreset||!general().stationPreset)return detail;
  const factor=coldPoint(detail).factor;
  return {...detail,stationPreset:general().stationPreset,frsi:Number.isFinite(factor)?factor:detail.frsi};
 };
 const setup=()=>study().setup??={};
 const frameOnly=()=>['window','door'].includes(general().type);
 const strategy=()=>frameOnly()&&setup().method==='psi'?'':setup().method??'';
 const presetMode=row=>row.kind==='fill'||!strategy()?null:
  row.kind==='member'?(strategy()==='psi'?'psi':'u'):strategy()==='psi'?'included':'psi';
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
 function usesGlobal(row,input){
  return Boolean(setup().reference)&&!input.referenceScope;
 }
 function usesShared(row,input){
  if(!groups.has(row.referenceGroup)||input.referenceScope==='detail')return false;
  if(input.referenceScope==='shared')return true;
  return Boolean(sharedReference(row)?.sourceType)&&!Object.hasOwn(input,'sourceType')&&!Object.hasOwn(input,'source');
 }
 function effectiveInputs(){
  return Object.fromEntries(g.rows.map(row=>{
   const input=study().values[row.id]??{};
   const mode=presetMode(row);
   const values=mode?{...input,mode,value:input.presetValues?.[mode]??(input.mode===mode?input.value:undefined)}:input;
   const reference=usesGlobal(row,input)?{sourceType:setup().reference,sourceComment:''}:
    usesShared(row,input)?{sourceType:'',sourceComment:'',...sharedReference(row)}:{};
   return [row.id,{...values,...reference}];
  }));
 }
 function setupMarkup(){
  const strategies=[['','Au cas par cas'],['u','Uf des profilés + ψ des contours']];
  if(!frameOnly())strategies.push(['psi','ψ équivalents des profilés, contours inclus']);
  return '<fieldset data-thermal-setup><legend>Réglages du calcul U</legend><div class="form-grid">'+
   '<label class="field">Référence par défaut<select name="reference">'+options([['','Au cas par cas'],...referenceOptions.slice(1,3)],setup().reference??'')+'</select></label>'+
   '<label class="field">Méthode de calcul<select name="method">'+options(strategies,strategy())+'</select></label></div>'+
   '<p class="muted">En mode ψ équivalent, les coefficients des profilés doivent inclure les pertes des jonctions au pourtour des remplissages.</p></fieldset>';
 }
 function sharedMarkup(){
  if(!groups.size)return '';
  return '<details class="thermal-shared"><summary>Références communes aux éléments identiques</summary>'+
   '<p>Renseigne une référence par type. Les lignes avec une référence détaillée gardent leur propre source.</p>'+
   [...groups].map(([key,group])=>'<fieldset data-thermal-shared="'+esc(key)+'"><legend>'+esc(group.label)+' · '+group.count+' occurrences</legend>'+
    referenceField(sharedReferences()[key]??{},{})+
    (key.startsWith('profile:')?'<div class="row" data-thermal-batch="'+esc(key)+'"><label class="field">Mode commun<select data-batch-mode>'+
     options(strategy()?(strategy()==='psi'?[['psi','ψ (W/(m·K))']]:[['u','Uf (W/(m²·K))']]):frameOnly()?[['u','Uf']]:[['u','Uf (W/(m²·K))'],['psi','ψ (W/(m·K))']],strategy()==='psi'?'psi':'u')+'</select></label>'+
     field('batchValue','Coefficient commun','')+'<button type="button" data-batch-apply>Appliquer aux profils incomplets</button></div>'+
     '<p class="muted">À utiliser pour les occurrences ayant le même coefficient.</p>':'')+
    attachmentBox(sharedKey(key),'Justificatifs communs (PDF ou images)')+'</fieldset>').join('')+'</details>';
 }
 function rowReference(row,input){
  const group=groups.has(row.referenceGroup);
  const shared=usesShared(row,input);
  const selector=group||setup().reference||input.referenceScope?'<label class="field">Portée<select name="referenceScope">'+
   options([['',setup().reference?'Référence par défaut':'Automatique'],...(group?[['shared','Référence commune']]:[]),['detail','Référence détaillée']],input.referenceScope??'')+'</select></label>':'';
  return selector+(usesGlobal(row,input)?'<p>'+esc(referenceFor({sourceType:setup().reference},{}).text)+'</p>'+
   attachmentBox(referenceKey(row.id),'Justificatifs (PDF ou images)'):
   shared?'<p>'+esc(referenceFor(sharedReference(row)??{},{}).text||'Référence commune à compléter')+'</p>':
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
 function openContribution(id){
  const row=[...host.querySelectorAll('[data-thermal-row]')].find(r=>r.dataset.thermalRow===id);
  if(!row)return;
  host.querySelectorAll('.thermal-selected').forEach(el=>el.classList.remove('thermal-selected'));
  row.classList.add('thermal-selected');
  const input=row.querySelector('input[name="value"]')??row.querySelector('select:not(:disabled)');
  input?.focus({preventScroll:true});
  row.scrollIntoView({block:'center',behavior:'smooth'});
 }
 const metric=(row,mode)=>mode==='included'?'—':mode==='u'?fmt(row.area,3)+' m²':mode==='psi'?fmt(row.length,3)+' m':'—';
 function balanceFor(g){
  return thermalBalance(g.rows,effectiveInputs(),g.issues.length?NaN:g.area,general().type);
 }
 function balanceSummary(g,balance,interactive=false){
  const complete=Number.isFinite(balance.u);
  const limit=number(general().uLimit);
  const validLimit=Number.isFinite(limit)&&limit>0;
  const meets=complete&&validLimit&&balance.u<=limit;
  const verdict=validLimit?(complete?(meets?'Exigence satisfaite':'Exigence non satisfaite'):'Contrôle en attente du bilan complet'):'Exigence à renseigner';
  const verdictColor=complete&&validLimit?(meets?'#1e5834':'#8f2420'):'#633f10';
  const missing=balance.rows.filter(row=>!Number.isFinite(row.term));
  return '<div class="thermal-balance" style="padding:12px 16px;border:1px solid #bccdd1;background:#edf3f5;break-inside:avoid">'+
   '<p style="margin:0;font-size:1.2em"><strong>'+uLabel()+' · '+(complete?fmt(balance.u,3)+' W/(m²·K)':'À compléter')+'</strong></p>'+
   '<p>Surface de référence '+fmt(g.area,3)+' m²</p>'+
   '<p style="color:'+verdictColor+'"><strong>'+verdict+'</strong>'+(validLimit?' · Maximum exigé '+fmt(limit,4)+' W/(m²·K)':'')+'</p>'+
   (missing.length?'<p>Contributions à compléter · '+missing.length+'</p><ul>'+missing.map(row=>
    '<li>'+(interactive?'<button type="button" class="compact" data-missing-row="'+esc(row.id)+'">'+esc(row.label)+'</button>':esc(row.label))+
    ' · '+(row.kind==='edge'?'renseigner ψ ou confirmer que la jonction est déjà incluse':row.mode?'renseigner le coefficient':'choisir le mode et renseigner le coefficient')+'</li>').join('')+'</ul>':'')+
   (g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+'</div>';
 }
 function validationContext(){
  if(!Number.isFinite(balanceFor(g).u))return null;
  return {id:element.id,project:project.id,tool:'Thermique',label:title(element),
   href:'#physique-batiment/'+encodeURIComponent(element.id),signature:thermalSignature(study()),
   context:elementValidationContext(element),dependencies:calculationDependencies(project,element)};
 }
 function fillingDetails(){
  if(!g.cells.length)return '<p>Aucun remplissage défini.</p>';
  const balance=balanceFor(g);
  return g.cells.map(cell=>{
   const fill=project.fills.find(record=>record.id===cell.fill.ref);
   const row=balance.rows.find(item=>item.id==='fill:'+cell.id);
   const glazing=fill?.glazing;
   const composition=glazing?(glazing.panes??[]).flatMap((pane,i)=>{
    const gap=glazing.gaps?.[i];
    return [[pane.product||pane.finish||pane.type||'Verre',pane.mm],...(pane.type==='Feuilleté'?
     [['Intercalaire feuilleté',pane.film],[pane.finish||'Verre',pane.second]]:[]),
     ...(i<glazing.count-1&&gap?[[gap.gas||'Lame de gaz',gap.mm]]:[])];
   }):[...(fill?.layers??[])].reverse().map(layer=>[layer.name||'Couche',layer.mm,layer.lambda,layer.r]);
   return '<h3>'+esc(row?.label??'R'+cell.index)+'</h3>'+
    table(['Type','Surface visible (m²)','Épaisseur (mm)','Masse (kg/m²)','U retenu (W/(m²·K))','Référence'],
     [[fill?.kind,fmt(cell.visibleArea,3),fmt(number(fill?.thickness),3),fmt(number(fill?.mass??fill?.glassMass),3),fmt(row?.value,4),row?.source]])+
    (composition.length?table(glazing?['Composition extérieur → intérieur','Épaisseur (mm)']:
     ['Composition extérieur → intérieur','Épaisseur (mm)','λ (W/(m·K))','R déclaré (m²·K/W)'],
     composition.map(([name,...values])=>[name,...values.map(value=>fmt(number(value),4))])):'<p>Composition non renseignée.</p>');
  }).join('');
 }
 function printCondensation(){
  return '<h2>Condensation selon SIA 180</h2>'+(study().details.length?
   study().details.map((detail,i)=>'<h3>'+esc(detail.name||'Détail '+(i+1))+'</h3>'+
    (detail.source?'<p>'+esc(detail.source)+'</p>':'')+condensationTable(effectiveDetail(detail))).join(''):
   '<p>Aucun détail de condensation renseigné.</p>');
 }
 function results(g,interactive=false){
  const balance=balanceFor(g);
  return balanceSummary(g,balance,interactive)+
   table(['Repère','Métré','Coefficient','Contribution (W/K)','Source / justification'],balance.rows.map(row=>[
    row.label,metric(row,row.mode),row.mode==='included'?'Inclus':fmt(row.value,4),fmt(row.term,4),row.source]));
 }
 function render(){
  if(!element){
   host.innerHTML='<section class="panel"><div class="row between"><h2>Études thermiques du projet</h2><a class="button" href="#geometrie">Géométrie des éléments</a></div><ul class="list">'+
    elements.map(e=>'<li class="row between"><div><strong>'+esc(title(e))+'</strong><span class="muted">'+esc(e.kind)+'</span></div><div class="row">'+
    '<a class="button" href="#physique-batiment/'+encodeURIComponent(e.id)+'">'+(records[e.id]?'Ouvrir':'Créer l’étude')+'</a>'+
    (records[e.id]?'<div data-calculation-versions="'+esc(e.id)+'"></div>':'')+'</div></li>').join('')+'</ul><p data-thermal-status role="status"></p></section>';
   for(const container of host.querySelectorAll('[data-calculation-versions]')){
    const id=container.dataset.calculationVersions;
    bindCalculationVersions(host,{container,read:()=>records[id],refresh:render,write:next=>{
     const before=records[id];records[id]=next;
     if(persist())return true;
     records[id]=before;return false;
    }});
   }
   return;
  }
  const data=study();
  let content='';
  if(tab===0){
   const info=general();
   content='<div class="form-grid" data-thermal-general>'+field('number','Numéro',info.number,'text')+field('name','Nom',info.name,'text')+
    '<label class="field">Façade / niveau<input readonly value="'+esc(facadeLocation())+'"></label>'+
    '<label class="field">Orientations<input readonly value="'+esc(orientation())+'"></label>'+
    weatherField('Station météo de référence','Choisir une station',info.stationPreset)+
    '<label class="field">Type d’élément<select name="type">'+options([['','Choisir'],...Object.entries(elementTypes).map(([key,[name,u]])=>[key,name+' · '+u])],info.type)+'</select></label>'+
    field('uLimit','Valeur U maximale exigée (W/(m²·K))',info.uLimit)+'</div>'+
    '<p><button type="button" data-group="elements" data-id="'+esc(element.id)+'">Modifier la fiche de l’élément</button></p>'+
    '<p class="muted">Fenêtres et portes : Uf pour les cadres et ψ pour les jonctions. Façade : Uf ou ψ équivalent justifié pour les profilés.</p>';
  }
  if(tab===1)content='<p>Surface projetée · '+fmt(g.area,3)+' m²</p>'+
   (g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+'<div class="thermal-geometry">'+g.diagram+'</div>';
  if(tab===2)content=setupMarkup()+'<div data-thermal-summary>'+balanceSummary(g,balanceFor(g),true)+'</div>'+thermalDiagram(g)+'<p>'+assumptions+'</p>'+sharedMarkup()+(g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+
   '<div class="report-table"><table><thead><tr><th>Contribution</th><th>Mode</th><th>Métré</th><th>Coefficient</th><th>Source / justification</th></tr></thead><tbody>'+
   g.rows.map(row=>{
    const input=data.values[row.id]??{}, frame=row.kind==='member'&&frameOnly();
    const preset=presetMode(row);
    const choices=frame?methods.member.filter(([key])=>key!=='psi'):methods[row.kind];
    const mode=row.kind==='fill'?'u':preset??(frame&&input.mode==='psi'?'':input.mode??'');
    const value=preset?(input.presetValues?.[preset]??(input.mode===preset?input.value:undefined)):input.value??row.value;
    const coefficient=mode==='psi'?'ψ (W/(m·K))':'U (W/(m²·K))';
    return '<tr data-thermal-row="'+esc(row.id)+'"><th scope="row">'+esc(row.label)+'</th><td><select name="mode" aria-label="Mode · '+esc(row.label)+'"'+(row.kind==='fill'||preset?' disabled':'')+'>'+options(choices,mode)+
     '</select></td><td>'+metric(row,mode)+'</td><td>'+(mode&&mode!=='included'?field('value',coefficient,value):'—')+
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
    weatherField('Station météo du détail',general().stationPreset?'Station de l’étude · '+general().stationPreset:'Choisir une station',d.stationPreset)+
    field('frsi','fRsi calculé',d.frsi??(Number.isFinite(previous.factor)?String(previous.factor):''))+
    '</div><div data-cold-result aria-live="polite"></div>'+
    attachmentBox(detailKey(d.id),'Rapport ou coupe du détail (PDF ou images)')+
    '<button type="button" data-thermal-remove="'+i+'">Retirer le détail</button></fieldset>';
   }).join('')+
   '<button type="button" data-thermal-add>Ajouter un détail</button>';
  }
  if(tab===4)content=results(g);
  if(tab===6)content=plausibilityMarkup(validationContext())+(validationFor(validationContext())?reportButtons('data-thermal-print'):'');
  if(tab===7)content='<div data-tool-notes></div>';
  if(tab===5)content='<div data-thermal-annex></div>';
  host.innerHTML='<p><strong>'+esc(title(element))+'</strong></p>'+
   '<div class="technical-workspace thermal-workspace"><nav aria-label="Étude thermique">'+[0,1,2,3,4,7,5,6].map(i=>
    '<button type="button" data-thermal-tab="'+i+'"'+(i===tab?' aria-current="page"':'')+'>'+tabs[i]+'</button>').join('')+
   '</nav><section class="panel">'+(tab===6&&validationContext()?'':'<h2>'+tabs[tab]+'</h2>')+content+'<p data-thermal-status role="status"></p></section></div>';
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
  mountToolNotes(host.querySelector('[data-tool-notes]'),project,annexKey(),'Physique du bâtiment',title(element));
  const annex=host.querySelector('[data-thermal-annex]');
  if(annex)mountAnnexes(annex,project.id,annexKey(),{heading:''}).catch(error=>{annex.textContent=error.message;});
 }
 function updateDetails(){
  host.querySelectorAll('[data-thermal-detail]').forEach(panel=>{
   const detail=study().details[Number(panel.dataset.thermalDetail)];
   panel.querySelector('[data-cold-result]').innerHTML=condensationTable(effectiveDetail(detail));
  });
 }
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  if(!persist())return;
  const error=savePlausibility(validationContext(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else render();
 };
 host.oninput=event=>{
  const input=event.target,row=input.closest('[data-thermal-row]'),detail=input.closest('[data-thermal-detail]');
  if(input.closest('[data-thermal-attachments]'))return;
  if(input.closest('[data-thermal-batch]'))return;
  if(input.closest('[data-thermal-setup]')){
   setup()[input.name]=input.value;
   persist();
   render();
   host.querySelector('[data-thermal-setup] select[name="'+input.name+'"]')?.focus({preventScroll:true});
   return;
  }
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
   const mode=input.name==='value'?presetMode(g.rows.find(entry=>entry.id===row.dataset.thermalRow)):null;
   if(mode)(item.presetValues??={})[mode]=input.value;
   else item[input.name]=input.value;
   persist();
   if(input.name==='mode'||input.name==='sourceType'||input.name==='referenceScope')render();
   else {host.querySelector('[data-thermal-results]').innerHTML=results(g);host.querySelector('[data-thermal-summary]').innerHTML=balanceSummary(g,balanceFor(g),true);refreshDiagram();}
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
  if(shape&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openContribution(shape.dataset.thermalShape);}
 };
 host.onclick=async event=>{
  const shape=event.target.closest('[data-thermal-shape]');
  if(shape){openContribution(shape.dataset.thermalShape);return;}
  const button=event.target.closest('button');
  if(!button||!element)return;
  if(button.dataset.missingRow){openContribution(button.dataset.missingRow);return;}
  if(button.hasAttribute('data-batch-apply')){
   const group=button.closest('[data-thermal-batch]');
   const mode=group.querySelector('[data-batch-mode]').value;
   const raw=group.querySelector('[name="batchValue"]').value;
   const value=number(raw);
   if(!Number.isFinite(value)||(mode==='u'&&value<=0)){
    host.querySelector('[data-thermal-status]').textContent='Renseigne un coefficient valide.';
    return;
   }
   let count=0;
   for(const row of balanceFor(g).rows){
    if(row.referenceGroup!==group.dataset.thermalBatch||Number.isFinite(row.term))continue;
    const input=study().values[row.id]??={};
    if(presetMode(row))(input.presetValues??={})[mode]=raw;
    else Object.assign(input,{mode,value:raw});
    count++;
   }
   if(count&&!persist())return;
   render();
   host.querySelector('.thermal-shared').open=true;
   host.querySelector('[data-thermal-status]').textContent=count+' profil(s) renseigné(s).';
   return;
  }
  if(button.dataset.thermalTab!=null){tab=Number(button.dataset.thermalTab);render();}
  if(button.hasAttribute('data-thermal-add')){study().details.push({id:crypto.randomUUID()});persist();render();}
  if(button.dataset.thermalRemove!=null){study().details.splice(Number(button.dataset.thermalRemove),1);persist();render();}
  if(button.hasAttribute('data-thermal-print')){
   button.disabled=true;
   try{
    const context=validationContext(),attestation=validationFor(context);
    if(!attestation)throw Error('Attestation de plausibilité requise.');
    const notes=await toolNotesMarkup(project,annexKey(),'Physique du bâtiment',title(element));
    const annex=await annexMarkup(project.id,annexKey(),{chapter:''});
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
     table(['Champ','Valeur'],[['Numéro',info.number],['Nom',info.name],['Façade / niveau',facadeLocation()],['Orientations',orientation()],['Station météo de référence',info.stationPreset],['Type',elementTypes[info.type]?.[0]??'À préciser'],['Maximum exigé (W/(m²·K))',number(info.uLimit)>0?fmt(number(info.uLimit),4):'-']])+
     '<h2>Élément et géométrie</h2>'+g.diagram+
     reportSection(tabs[2],fillingDetails())+reportSection(tabs[3],printCondensation())+reportSection(tabs[4],results(g)+'<p>'+assumptions+'</p>')+
     notes+reportSection(tabs[5],references.join('')+annex)+
     '<h2>Contrôle de plausibilité</h2><p>Attestation enregistrée le '+esc(new Date(attestation.date).toLocaleString('fr-CH',{timeZone:'Europe/Zurich'}))+'</p>',{record:study().calculationVersion?study():element,archive:button.hasAttribute('data-archive-report')?{button,context,validation:attestation}:null});
   }catch(error){const status=host.querySelector('[data-thermal-status]');if(status)status.textContent=error.message;}
   finally{button.disabled=false;}
  }
 };
 render();
 if(printing){
  const button=host.querySelector('[data-thermal-print]');
  if(button)button.click();
  else window.top.postMessage({type:'sottas-overview-print',state:'error',message:'Attestation de plausibilité requise.'},location.origin);
 }
}

